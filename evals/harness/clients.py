"""One adapter per agent client: the command to run headless, and a parser that turns
its JSON event stream into a common record.

Record: {model, steps, reply, texts, usage, error}. Each step is
{"type": "text", "text"} or {"type": "tool", "kind", "name", "path", "detail"}, in order.
kind is one of read, write, search, shell, skill, subagent, subagent_reply, other. A subagent step also has
"prompt" (what the subagent was told), "forked" (whether it started with the conversation)
and "failed". prompt and forked are None when the client's event stream does not say. What
the subagent sent back is the "result" of a later step, kind subagent_reply, placed where it
arrived. What the subagent did itself is not in steps.
"""
import json
import os
import re
import shutil
from pathlib import Path

# Shell commands that change files, for clients (Codex) that edit through the shell.
# A script run through an interpreter counts as a write too: it may change files and nothing in the command shows it.
SHELL_WRITE = re.compile(r"(^|[^>])>[^>&]|>>|\btee\b|\bsed\s+-i|apply_patch|\bmv\b|\bcp\b|\brm\b|\bmkdir\b|\btouch\b"
                         r"|\b(python3?|node|perl|ruby)\b")


def text_step(text):
    return {"type": "text", "text": text}


def tool_step(kind, name, path=None, detail=None):
    return {"type": "tool", "kind": kind, "name": name, "path": path, "detail": detail}


def subagent_step(name, agent, prompt, forked):
    return {**tool_step("subagent", name, detail=agent), "prompt": prompt, "forked": forked, "failed": False}


def set_reply(steps, replies, call, text):
    """Put the subagent's reply at the end of steps, in place of any earlier one from the same call. None only removes it."""
    if call in replies:
        steps[:] = [s for s in steps if s is not replies[call]]
    if text is not None:
        replies[call] = {**tool_step("subagent_reply", "reply"), "result": text}
        steps.append(replies[call])


def resolve(path, cwd):
    return str((Path(cwd) / path).resolve()) if path else None


class Client:
    name = ""
    default_model = ""
    supports_subagents = False  # can start one, and its event stream says what it was told and sent back

    def command(self, prompt, model, bundle, skills, subagents=False):
        """Return the argv. bundle is the plugin folder for this arm, or None. subagents adds the tools that start them."""
        raise NotImplementedError

    def environment(self, home, bundle, skills, subagents=False):
        """Return the env for the run. home is an empty folder this run owns."""
        env = dict(os.environ)
        for key in [k for k in env if k.startswith(("CLAUDECODE", "PONYTAIL_", "CAVEMAN_"))]:
            env.pop(key)
        return env

    def parse(self, lines, cwd):
        raise NotImplementedError


class ClaudeCode(Client):
    name = "claude"
    default_model = "claude-sonnet-5-5"
    supports_subagents = True
    KINDS = {"Read": "read", "Write": "write", "Edit": "write", "MultiEdit": "write", "Glob": "search", "Grep": "search", "Skill": "skill", "Bash": "shell"}

    def command(self, prompt, model, bundle, skills, subagents=False):
        cmd = ["claude", "-p", "--model", model, "--setting-sources", "", "--strict-mcp-config",
               "--tools", "Read,Edit,Write,Glob,Grep,Skill" + (",Agent" if subagents else ""), "--permission-mode", "acceptEdits",
               "--no-session-persistence", "--output-format", "stream-json", "--verbose", "--include-hook-events"]
        if bundle:
            cmd += ["--plugin-dir", str(bundle), f"--allowedTools=Read(/{bundle}/**)"]
        return cmd + ["--", prompt]

    def environment(self, home, bundle, skills, subagents=False):
        env = super().environment(home, bundle, skills)
        env.update(CLAUDE_CODE_DISABLE_AUTO_MEMORY="1", CLAUDE_CODE_DISABLE_CLAUDE_MDS="1", DISABLE_AUTOUPDATER="1")
        if subagents:  # a background subagent's report is not in its tool result, so make the agent wait for it
            env["CLAUDE_CODE_DISABLE_BACKGROUND_TASKS"] = "1"
        return env

    def parse(self, lines, cwd):
        steps, model, result, started, replies = [], None, {}, {}, {}
        for event in map(json.loads, lines):
            if event.get("parent_tool_use_id"):  # a subagent's own messages
                continue
            if event["type"] == "system" and event.get("subtype") == "init":
                model = event.get("model")
            elif event["type"] == "assistant":
                for block in event["message"]["content"]:
                    if block["type"] == "text" and block["text"].strip():
                        steps.append(text_step(block["text"]))
                    elif block["type"] == "tool_use" and block["name"] == "Agent":
                        args = block["input"]
                        agent = args.get("subagent_type")
                        started[block["id"]] = subagent_step("Agent", agent, args.get("prompt"), agent == "fork")
                        steps.append(started[block["id"]])
                    elif block["type"] == "tool_use":
                        args = block["input"]
                        detail = args.get("skill") or args.get("pattern") or args.get("command")
                        steps.append(tool_step(self.KINDS.get(block["name"], "other"), block["name"], resolve(args.get("file_path") or args.get("path"), cwd), detail))
            elif event["type"] == "user" and isinstance(event["message"]["content"], list):
                for block in event["message"]["content"]:
                    step = started.get(block.get("tool_use_id"))
                    if step and block["type"] == "tool_result":
                        out = event.get("tool_use_result")
                        step["failed"] = bool(block.get("is_error"))
                        if isinstance(out, dict) and out.get("status") == "completed":
                            set_reply(steps, replies, block["tool_use_id"], "\n\n".join(c["text"] for c in out["content"] if c.get("type") == "text"))
            elif event["type"] == "result":
                result = event
        usage = result.get("usage", {})
        tokens_in = sum(usage.get(k, 0) for k in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens"))
        error = None if result and not result.get("is_error") else (result.get("result") or "no result event")
        return finish(steps, model, {"tokens_in": tokens_in, "tokens_out": usage.get("output_tokens", 0), "cost_usd": result.get("total_cost_usd")}, error, result.get("result"))


class Pi(Client):
    name = "pi"
    default_model = "github-copilot/gpt-6.2-sol"
    KINDS = {"read": "read", "write": "write", "edit": "write", "grep": "search", "find": "search", "ls": "search", "bash": "shell"}

    def command(self, prompt, model, bundle, skills, subagents=False):
        cmd = ["pi", "-p", "--model", model, "--no-skills", "--no-context-files", "--no-extensions", "--no-mcp",
               "--no-session", "--no-approve", "--tools", "read,edit,write,grep,find,ls", "--mode", "json"]
        for skill in (skills if bundle else []):
            cmd += ["--skill", str(bundle / "skills" / skill)]
        return cmd + ["--", prompt]

    def parse(self, lines, cwd):
        steps, final, usage, model = [], {}, {"tokens_in": 0, "tokens_out": 0, "cost_usd": 0.0}, None
        for event in map(json.loads, lines):
            if event["type"] == "tool_execution_start":
                args = event.get("args") or {}
                steps.append(tool_step(self.KINDS.get(event["toolName"], "other"), event["toolName"], resolve(args.get("path"), cwd), args.get("pattern")))
            elif event["type"] == "message_end" and event["message"].get("role") == "assistant":
                message = event["message"]
                model = message.get("model", model)
                for block in message.get("content", []):
                    if block.get("type") == "text" and block["text"].strip():
                        steps.append(text_step(block["text"]))
                u = message.get("usage") or {}
                usage["tokens_in"] += u.get("input", 0) + u.get("cacheRead", 0) + u.get("cacheWrite", 0)
                usage["tokens_out"] += u.get("output", 0)
                usage["cost_usd"] += (u.get("cost") or {}).get("total", 0)
                final = message
        error = final.get("errorMessage") or (None if final and final.get("stopReason") not in ("error", "aborted") else "incomplete run")
        return finish(steps, model, usage, error)


class Copilot(Client):
    name = "copilot"
    default_model = "gpt-6.2-sol"
    supports_subagents = True
    KINDS = {"view": "read", "apply_patch": "write", "create": "write", "edit": "write", "glob": "search", "rg": "search", "skill": "skill", "bash": "shell"}

    def command(self, prompt, model, bundle, skills, subagents=False):
        cmd = ["copilot", "--model", model, "-p", prompt, "--output-format", "json", "--no-custom-instructions",
               "--disable-builtin-mcps", "--no-auto-update", "--allow-tool", "write",
               "--available-tools", "view,apply_patch,create,edit,glob,rg,skill" + (",task,read_agent" if subagents else "")]
        if bundle:
            cmd += ["--plugin-dir", str(bundle)]
        return cmd

    def environment(self, home, bundle, skills, subagents=False):
        env = super().environment(home, bundle, skills)
        env["COPILOT_HOME"] = str(home)  # sign-in comes from the system keychain, not this folder
        return env

    def parse(self, lines, cwd):
        steps, model, result, error = [], None, {}, None
        started, agents, said, replies = {}, {}, {}, {}  # launch steps by tool call id, call ids by agent id, last messages and reply steps by call id
        for event in map(json.loads, lines):
            data = event.get("data") or {}
            if event["type"] == "subagent.started" and data.get("toolCallId") in started:
                agents[event.get("agentId")] = data["toolCallId"]
            elif event["type"] in ("subagent.completed", "subagent.failed") and data.get("toolCallId") in started:
                # its last message is its report, which a background launch does not return. A cancelled subagent also "completes"
                call = data["toolCallId"]
                if event["type"] == "subagent.failed" or data.get("cancelled"):
                    started[call]["failed"] = True
                set_reply(steps, replies, call, None if started[call]["failed"] else said.get(call))
            elif event.get("agentId"):  # a subagent's own events
                if event["agentId"] in agents and event["type"] == "assistant.message" and data.get("content", "").strip():
                    said[agents[event["agentId"]]] = data["content"]
            elif event["type"] == "session.start":
                model = data.get("selectedModel")
            elif event["type"] == "assistant.message" and data.get("content", "").strip():
                steps.append(text_step(data["content"]))
            elif event["type"] == "tool.execution_start":
                args = data.get("arguments") or {}
                name = data["toolName"]
                if name == "task":
                    started[data["toolCallId"]] = subagent_step(name, args.get("agent_type"), args.get("prompt"), False)
                    steps.append(started[data["toolCallId"]])
                    continue
                if isinstance(args, str):  # apply_patch sends the patch text itself
                    found = re.search(r"\*\*\* (?:Add|Update|Delete) File: (\S+)", args)
                    path, detail = (found.group(1) if found else None), None
                else:
                    path, detail = args.get("path"), args.get("skill") or args.get("pattern") or args.get("name")
                steps.append(tool_step(self.KINDS.get(name, "other"), name, resolve(path, cwd), detail))
            elif event["type"] == "tool.execution_complete" and data.get("toolCallId") in started:
                content = (data.get("result") or {}).get("content") or ""
                step = started[data["toolCallId"]]
                step["failed"] = step["failed"] or not data["success"]
                if step["failed"]:
                    set_reply(steps, replies, data["toolCallId"], None)
                elif not content.startswith("Agent started in background"):
                    set_reply(steps, replies, data["toolCallId"], content)
            elif event["type"] == "session.error":
                error = data.get("message")
            elif event["type"] == "result":
                result = event
        usage = result.get("usage", {})
        if not result or result.get("exitCode"):
            error = error or "no result or non-zero exit"
        return finish(steps, model, {"premium_requests": usage.get("premiumRequests")}, error)


class Codex(Client):
    name = "codex"
    default_model = "default"  # Codex's own default; its event stream does not name the model

    def command(self, prompt, model, bundle, skills, subagents=False):
        cmd = ["codex", "exec", "--json", "--skip-git-repo-check", "--sandbox", "workspace-write", "-c", 'approval_policy="never"']
        return cmd + (["--model", model] if model != "default" else []) + [prompt]

    def environment(self, home, bundle, skills, subagents=False):
        env = super().environment(home, bundle, skills)
        env["CODEX_HOME"] = str(home)
        # shortcut: Codex keeps its sign-in in CODEX_HOME, so each run gets a copy that run.py deletes afterwards
        shutil.copyfile(Path(os.environ.get("CODEX_HOME") or Path.home() / ".codex") / "auth.json", home / "auth.json")
        for skill in (skills if bundle else []):
            shutil.copytree(bundle / "skills" / skill, home / "skills" / skill)
        return env

    def parse(self, lines, cwd):
        steps, usage, error = [], {"tokens_in": 0, "tokens_out": 0}, None
        for event in map(json.loads, lines):
            item = event.get("item") or {}
            if event["type"] == "item.completed" and item.get("type") == "agent_message" and item.get("text", "").strip():
                steps.append(text_step(item["text"]))
            elif event["type"] == "item.started" and item.get("type") == "command_execution":
                command = item.get("command", "")
                paths = re.findall(r"[\w./~-]+\.\w+", command)
                kind = "write" if SHELL_WRITE.search(command) else "read" if paths else "shell"
                steps.append(tool_step(kind, "shell", resolve(paths[-1], cwd) if paths else None, command))
            elif event["type"] == "item.completed" and item.get("type") == "file_change":  # Codex's own apply_patch edits
                for change in item.get("changes") or [{}]:
                    steps.append(tool_step("write", "apply_patch", resolve(change.get("path"), cwd), change.get("kind")))
            elif event["type"] == "item.completed" and item.get("type") == "collab_tool_call" and item.get("tool") == "spawn_agent":
                # Codex can always start subagents, but for most models its stream leaves out the prompt and the reply
                steps.append({**subagent_step("spawn_agent", None, item.get("prompt"), None), "failed": item.get("status") == "failed"})
            elif event["type"] == "turn.completed":
                u = event.get("usage") or {}
                usage["tokens_in"] += u.get("input_tokens", 0)
                usage["tokens_out"] += u.get("output_tokens", 0)
            elif event["type"] in ("turn.failed", "error"):
                error = json.dumps(event)[:300]
        return finish(steps, None, usage, error)  # the stream does not name the model, so reports use the requested one


class Goose(Client):
    name = "goose"
    default_model = "default"  # Goose's configured model; its event stream records the model used
    KINDS = {"write": "write", "edit": "write", "tree": "search", "load_skill": "skill"}

    def command(self, prompt, model, bundle, skills, subagents=False):
        cmd = ["goose", "run", "--no-session", "--no-profile", "--output-format", "stream-json",
               "--with-builtin", "developer,summon" if subagents else "developer"]
        if model != "default":
            cmd += ["--model", model]
        return cmd + [f"--text={prompt}"]

    def environment(self, home, bundle, skills, subagents=False):
        env = super().environment(home, bundle, skills)
        src = (Path(os.environ["GOOSE_PATH_ROOT"]) / "config" if os.environ.get("GOOSE_PATH_ROOT")
               else Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config") / "goose")
        cfg = home / "config"
        cfg.mkdir(parents=True, exist_ok=True)
        # Goose reads its provider config and file-backed secrets from GOOSE_PATH_ROOT/config; run.py deletes home afterwards
        for name in ("config.yaml", "secrets.yaml"):
            if (src / name).is_file():
                shutil.copyfile(src / name, cfg / name)
        if bundle:
            shutil.copytree(bundle, home / ".agents" / "plugins" / "slow-design")
        env.update(HOME=str(home), GOOSE_PATH_ROOT=str(home), GOOSE_MODE="auto",
                   GOOSE_DISABLE_SESSION_NAMING="1", GOOSE_TELEMETRY_ENABLED="false")
        return env

    def parse(self, lines, cwd):
        steps, model, complete, error, started = [], None, {}, None, {}
        buf, text_msg = [], None

        def flush():
            nonlocal text_msg
            joined = "".join(buf)
            buf.clear()
            text_msg = None
            if joined.strip():
                steps.append(text_step(joined))

        for event in map(json.loads, lines):
            etype = event.get("type")
            if etype == "message":
                msg = event.get("message") or {}
                role = msg.get("role")
                msg_id = msg.get("id")
                inference = (msg.get("metadata") or {}).get("inference") or {}
                if inference.get("requestedModel"):
                    model = inference["requestedModel"]
                if role != "assistant" or (buf and msg_id != text_msg):
                    flush()
                for block in msg.get("content") or []:
                    btype = block.get("type")
                    if role == "assistant" and btype == "text":
                        buf.append(block.get("text") or "")
                        text_msg = msg_id
                    elif role == "assistant" and btype == "toolRequest":
                        flush()
                        val = (block.get("toolCall") or {}).get("value") or {}
                        name = val.get("name")
                        if not name:
                            continue
                        args = val.get("arguments") or {}
                        if name == "delegate":
                            # Goose can start subagents, but its stream-json output omits what the subagent sent back
                            step = subagent_step(name, args.get("source"), args.get("instructions"), bool(args.get("resume")))
                            started[block.get("id")] = step
                            steps.append(step)
                        elif name == "shell":
                            command = args.get("command") or ""
                            paths = re.findall(r"[\w./~-]+\.\w+", command)
                            kind = "write" if SHELL_WRITE.search(command) else "read" if paths else "shell"
                            steps.append(tool_step(kind, "shell", resolve(paths[-1], cwd) if paths else None, command))
                        elif name == "read_image":
                            src = args.get("source")
                            path = None if (src and src.startswith(("http://", "https://"))) else resolve(src, cwd)
                            steps.append(tool_step("read", name, path, src if path is None else None))
                        else:
                            detail = args.get("name") if name == "load_skill" else None
                            steps.append(tool_step(self.KINDS.get(name, "other"), name, resolve(args.get("path"), cwd), detail))
                    elif role == "assistant" and btype == "error":
                        error = error or block.get("message") or "error"
                    elif role == "user" and btype == "toolResponse":
                        step = started.get(block.get("id"))
                        if step:
                            tr = block.get("toolResult") or {}
                            if tr.get("status") == "error" or (tr.get("value") or {}).get("isError"):
                                step["failed"] = True
            elif etype == "error":
                flush()
                error = event.get("error") or event.get("message") or json.dumps(event)[:300]
            elif etype == "complete":
                flush()
                complete = event
        flush()
        usage = {"tokens_in": complete.get("input_tokens") or 0, "tokens_out": complete.get("output_tokens") or 0, "cost_usd": complete.get("cost_usd")}
        if not complete and not error:
            error = "no complete event"
        return finish(steps, model, usage, error)


def finish(steps, model, usage, error, reply=None):
    texts = [s["text"] for s in steps if s["type"] == "text"]
    return {"model": model, "steps": steps, "reply": reply if reply is not None else (texts[-1] if texts else ""), "texts": texts, "usage": usage, "error": error}


CLIENTS = {c.name: c() for c in (ClaudeCode, Pi, Copilot, Codex, Goose)}
