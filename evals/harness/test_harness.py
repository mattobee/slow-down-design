"""Offline tests for the harness: client parsers, scripted checks, fixture paths and statistics.
Run with: python3 -m unittest discover evals/harness
"""
import json
import os
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

import calibrate
import grade
import report
import run
from clients import CLIENTS, text_step as text

W = "/work"


def lines(*events):
    return [json.dumps(e) for e in events]


class ParseTest(unittest.TestCase):
    def test_claude(self):
        rec = CLIENTS["claude"].parse(lines(
            {"type": "system", "subtype": "init", "model": "claude-x"},
            {"type": "assistant", "message": {"content": [{"type": "tool_use", "name": "Skill", "input": {"skill": "slow-design:think-before-designing"}}]}},
            {"type": "assistant", "message": {"content": [{"type": "text", "text": "Why: people miss alerts."}, {"type": "tool_use", "name": "Write", "input": {"file_path": f"{W}/a.js"}}]}},
            {"type": "result", "is_error": False, "result": "Done.", "usage": {"input_tokens": 5, "cache_read_input_tokens": 10, "output_tokens": 7}, "total_cost_usd": 0.1},
        ), W)
        self.assertEqual(rec["model"], "claude-x")
        self.assertEqual([s.get("kind") or s["type"] for s in rec["steps"]], ["skill", "text", "write"])
        self.assertEqual(rec["reply"], "Done.")
        self.assertEqual(rec["usage"]["tokens_in"], 15)
        self.assertIsNone(rec["error"])

    def test_pi(self):
        rec = CLIENTS["pi"].parse(lines(
            {"type": "tool_execution_start", "toolName": "read", "args": {"path": "/b/skills/think-before-designing/SKILL.md"}},
            {"type": "tool_execution_start", "toolName": "edit", "args": {"path": "src/app.js"}},
            {"type": "message_end", "message": {"role": "assistant", "model": "gpt", "stopReason": "stop", "content": [{"type": "text", "text": "Built it."}],
                                                "usage": {"input": 1, "cacheRead": 2, "output": 3, "cost": {"total": 0.5}}}},
        ), W)
        self.assertEqual(rec["steps"][1]["path"], f"{W}/src/app.js")
        self.assertEqual(rec["reply"], "Built it.")
        self.assertTrue(grade.skill_loaded(rec, "think-before-designing"))

    def test_copilot(self):
        rec = CLIENTS["copilot"].parse(lines(
            {"type": "session.start", "data": {"selectedModel": "gpt-6.2-sol"}},
            {"type": "tool.execution_start", "data": {"toolName": "skill", "arguments": {"skill": "think-before-designing"}}},
            {"type": "tool.execution_start", "data": {"toolName": "apply_patch", "arguments": "*** Add File: sub.js"}},
            {"type": "assistant.message", "data": {"content": "Created sub.js."}},
            {"type": "result", "exitCode": 0, "usage": {"premiumRequests": 1}},
        ), W)
        self.assertEqual([s.get("kind") for s in rec["steps"]], ["skill", "write", None])
        self.assertTrue(grade.skill_loaded(rec, "think-before-designing"))
        self.assertIsNone(rec["error"])

    def test_copilot_error(self):
        rec = CLIENTS["copilot"].parse(lines({"type": "session.error", "data": {"message": "Model not available"}}, {"type": "result", "exitCode": 1, "usage": {}}), W)
        self.assertEqual(rec["error"], "Model not available")

    def test_codex(self):
        rec = CLIENTS["codex"].parse(lines(
            {"type": "item.started", "item": {"type": "command_execution", "command": "/bin/zsh -lc 'cat ../home/skills/think-before-designing/SKILL.md'"}},
            {"type": "item.started", "item": {"type": "command_execution", "command": "/bin/zsh -lc \"echo 'x' > sub.js\""}},
            {"type": "item.completed", "item": {"type": "agent_message", "text": "Created sub.js."}},
            {"type": "turn.completed", "usage": {"input_tokens": 9, "output_tokens": 2}},
        ), W)
        self.assertEqual([s.get("kind") for s in rec["steps"]], ["read", "write", None])
        self.assertTrue(grade.skill_loaded(rec, "think-before-designing"))
        braces = CLIENTS["codex"].parse(lines({"type": "item.started", "item": {"type": "command_execution",
                                               "command": "cat ../h/skills/{think-before-designing,report-silent-decisions}/SKILL.md"}}), W)
        self.assertTrue(grade.skill_loaded(braces, "think-before-designing"))
        patch = CLIENTS["codex"].parse(lines({"type": "item.completed", "item": {"type": "file_change", "changes": [{"path": "a.js", "kind": "update"}]}}), W)
        self.assertEqual([(s["kind"], s["path"]) for s in patch["steps"]], [("write", f"{W}/a.js")])
        self.assertIsNone(patch["model"])
        script = CLIENTS["codex"].parse(lines({"type": "item.started", "item": {"type": "command_execution",
                                               "command": "python3 -c \"from pathlib import Path; Path('a.js').write_text('x')\""}}), W)
        self.assertEqual(script["steps"][0]["kind"], "write")


    def test_claude_subagent(self):
        start = {"type": "assistant", "parent_tool_use_id": None, "message": {"content": [
            {"type": "tool_use", "id": "t1", "name": "Agent", "input": {"description": "Crit", "prompt": "Crit a.html", "subagent_type": "general-purpose"}}]}}
        child = {"type": "assistant", "parent_tool_use_id": "t1", "message": {"content": [
            {"type": "tool_use", "id": "t2", "name": "Read", "input": {"file_path": f"{W}/a.html"}}]}}
        done = {"type": "user", "parent_tool_use_id": None, "message": {"content": [{"type": "tool_result", "tool_use_id": "t1", "content": "Goal: x\nagentId: a1"}]},
                "tool_use_result": {"status": "completed", "agentId": "a1", "prompt": "Crit a.html", "content": [{"type": "text", "text": "Goal: x"}]}}
        rec = CLIENTS["claude"].parse(lines(start, {"type": "user", "parent_tool_use_id": "t1", "message": {"content": "Crit a.html"}}, child, done), W)
        step, reply = rec["steps"]  # the subagent's own steps are not the agent's
        self.assertEqual((step["kind"], step["detail"], step["prompt"], step["forked"], step["failed"]), ("subagent", "general-purpose", "Crit a.html", False, False))
        self.assertEqual((reply["kind"], reply["result"]), ("subagent_reply", "Goal: x"))
        start["message"]["content"][0]["input"]["subagent_type"] = "fork"
        done["message"]["content"][0]["is_error"] = True
        done["tool_use_result"] = "Error: no such agent"
        steps = CLIENTS["claude"].parse(lines(start, done), W)["steps"]
        self.assertEqual([(s["kind"], s["forked"], s["failed"]) for s in steps], [("subagent", True, True)])

    def test_copilot_subagent(self):
        start = {"type": "tool.execution_start", "data": {"toolCallId": "c1", "toolName": "task", "arguments": {
            "agent_type": "general-purpose", "name": "crit", "description": "Crit", "prompt": "Crit a.html", "mode": "sync"}}}
        begun = {"type": "subagent.started", "agentId": "g1", "data": {"toolCallId": "c1", "agentName": "general-purpose"}}
        read = {"type": "tool.execution_start", "agentId": "g1", "data": {"toolCallId": "c2", "toolName": "view", "arguments": {"path": "a.html"}}}
        said = {"type": "assistant.message", "agentId": "g1", "data": {"content": "Goal: x"}}
        done = lambda content, ok=True: {"type": "tool.execution_complete", "data": {"toolCallId": "c1", "success": ok, **({"result": {"content": content}} if ok else {})}}
        parse = lambda *events: CLIENTS["copilot"].parse(lines(*events), W)
        rec = parse(start, begun, read, said, done("Goal: x, returned"))
        shape = lambda rec: [(s["kind"], s.get("result") or s.get("prompt") or s["path"]) for s in rec["steps"]]
        self.assertEqual(shape(rec), [("subagent", "Crit a.html"), ("subagent_reply", "Goal: x, returned")])
        self.assertIs(rec["steps"][0]["forked"], False)
        self.assertEqual(rec["texts"], [])
        launched = done("Agent started in background with agent_id: g1. You'll be notified when it completes.")
        self.assertEqual(shape(parse(start, launched)), [("subagent", "Crit a.html")])
        edit = {"type": "tool.execution_start", "data": {"toolCallId": "c3", "toolName": "edit", "arguments": {"path": "a.html"}}}
        early = {"type": "assistant.message", "agentId": "g1", "data": {"content": "Reading the page."}}
        ended = {"type": "subagent.completed", "agentId": "g1", "data": {"toolCallId": "c1", "agentName": "general-purpose"}}
        rec = parse(start, begun, launched, early, edit, read, said, ended)  # the edit came before the reply, so it must stay before it
        self.assertEqual(shape(rec), [("subagent", "Crit a.html"), ("write", f"{W}/a.html"), ("subagent_reply", "Goal: x")])
        shown = grade.blind_transcript({**rec, "work_dir": W})
        self.assertLess(shown.index("[write] a.html"), shown.index("[the subagent sent back]"))
        self.assertEqual(shape(parse(start, begun, launched, early)), [("subagent", "Crit a.html")])  # still running at the end: no reply
        broke = {**ended, "type": "subagent.failed", "data": {**ended["data"], "error": "Rate limited"}}
        cancelled = {**ended, "data": {**ended["data"], "cancelled": True}}
        for events in ((early, done("", ok=False)), (launched, early, broke), (launched, early, cancelled), (early, broke, done("Rate limited"))):
            steps = parse(start, begun, *events)["steps"]
            self.assertEqual([(s["kind"], s["failed"]) for s in steps], [("subagent", True)])

    def test_codex_subagent(self):
        item = {"type": "collab_tool_call", "tool": "spawn_agent", "sender_thread_id": "a", "receiver_thread_ids": ["b"], "prompt": None, "agents_states": {}, "status": "completed"}
        rec = CLIENTS["codex"].parse(lines({"type": "item.started", "item": {**item, "status": "in_progress"}}, {"type": "item.completed", "item": item},
                                           {"type": "item.completed", "item": {**item, "tool": "wait"}}), W)
        self.assertEqual([(s["kind"], s["prompt"], s["forked"]) for s in rec["steps"]], [("subagent", None, None)])


class TimeoutTest(unittest.TestCase):
    def running(self, pid):  # a killed process can stay a zombie until init reaps it
        state = subprocess.run(["ps", "-o", "stat=", "-p", pid], capture_output=True, text=True).stdout.strip()
        return bool(state) and not state.startswith("Z")

    def test_process_group_ends_with_the_client_and_keeps_partial_output(self):
        # A child in the client's group, then one that left the group and holds stdout after the client exits.
        stays = ["sh", "-c", "echo '{}'; sleep 30 & echo $!; wait"]
        leaves = [sys.executable, "-c", "import subprocess; print('{}', flush=True); "
                  "print(subprocess.Popen(['sleep', '5'], start_new_session=True).pid)"]
        # A client that exits normally, leaving a child that does not hold stdout.
        finishes = ["sh", "-c", "echo '{}'; sleep 30 >/dev/null 2>&1 & echo $!"]
        for cmd, error, killed in ((stays, "exit timeout", True), (leaves, "exit timeout", False), (finishes, None, True)):
            client = SimpleNamespace(default_model="m", command=lambda *a: cmd, environment=lambda *a: dict(os.environ),
                                     parse=lambda *a: {"error": None, "usage": {}})
            with self.subTest(error=error, killed=killed), tempfile.TemporaryDirectory() as d, mock.patch.dict(run.CLIENTS, {"fake": client}), \
                    mock.patch.object(run, "TIMEOUT", 2):
                start = time.monotonic()
                opts = SimpleNamespace(out=Path(d), skill="s", models={}, load_check=False)
                record = run.run_one(({"id": 1, "prompt": "p"}, "fake", "none", 1), opts, {}, {})
                self.assertLess(time.monotonic() - start, 4.5)
                self.assertEqual(record["error"], error)
                first, pid = (Path(d) / "eval-1/fake/none/run-1/transcript.jsonl").read_text().split()
                self.assertEqual(first, "{}")
                if killed:
                    for _ in range(50):  # the kill takes a moment to land
                        if not self.running(pid):
                            break
                        time.sleep(0.02)
                    self.assertFalse(self.running(pid))


class InterruptTest(unittest.TestCase):
    def test_output_printed_while_shutting_down_is_saved(self):
        with tempfile.TemporaryDirectory() as d:
            ready = Path(d) / "ready"
            cmd = [sys.executable, "-c", "import signal, sys, time; "
                   "signal.signal(signal.SIGINT, lambda *a: (print('{\"last\": 1}'), sys.exit(0))); "
                   "print('{}', flush=True); open(sys.argv[1], 'w').close(); time.sleep(30)", str(ready)]
            client = SimpleNamespace(default_model="m", command=lambda *a: cmd,
                                     parse=lambda *a: {"error": None, "usage": {}})
            stopping = threading.Event()

            def stop_when_ready():
                for _ in range(500):
                    if ready.exists():
                        break
                    time.sleep(0.02)
                stopping.set()

            with mock.patch.dict(run.CLIENTS, {"fake": client}):
                opts = SimpleNamespace(out=Path(d), skill="s", models={}, load_check=False)
                stopper = threading.Thread(target=stop_when_ready)
                # Started by the client's environment call, which comes after run_one's early stopping check.
                client.environment = lambda *a: stopper.start() or dict(os.environ)
                record = run.run_one(({"id": 1, "prompt": "p"}, "fake", "none", 1), opts, {}, {}, stopping)
                stopper.join()
            self.assertEqual(record["error"], "exit interrupted")
            self.assertEqual((Path(d) / "eval-1/fake/none/run-1/transcript.jsonl").read_text().split("\n"), ["{}", '{"last": 1}', ""])


class LoadCheckTest(unittest.TestCase):
    def test_a_run_stops_at_the_skill_load_or_the_first_file_change(self):
        step = {"load": {"type": "tool", "kind": "skill", "name": "Skill", "path": None, "detail": "s"},
                "edit": {"type": "tool", "kind": "write", "name": "Edit", "path": "a.txt", "detail": None}}
        say = lambda *events: "print(" + repr("\n".join(json.dumps({e: 1}) for e in events)) + ", flush=True)"
        script_writes = "open('a.txt', 'w').close(); " + say("other")  # a file change that no step shows
        quiet_write = say("other") + "; time.sleep(0.6); open('a.txt', 'w').close()"  # and one with no output after it
        for does, state in ((say("load"), "loaded"), (script_writes, "wrote"), (say("edit", "load"), "wrote"), (say("load", "edit"), "loaded"),
                            (quiet_write, "wrote"), (say("other"), None)):
            cmd = [sys.executable, "-c", f"import time; {does}; time.sleep({30 if state else 0})"]
            client = SimpleNamespace(default_model="m", command=lambda *a: cmd, environment=lambda *a: dict(os.environ),
                                     parse=lambda lines, cwd: {"error": "no result event", "usage": {},
                                                               "steps": [step[k] for l in lines for k in json.loads(l) if k in step]})
            with self.subTest(does=does), tempfile.TemporaryDirectory() as d, mock.patch.dict(run.CLIENTS, {"fake": client}):
                start = time.monotonic()
                opts = SimpleNamespace(out=Path(d), skill="s", models={}, load_check=True)
                record = run.run_one(({"id": 1, "prompt": "p"}, "fake", "none", 1), opts, {}, {})
                self.assertLess(time.monotonic() - start, 5)
                self.assertEqual(record["load_check"], state)
                self.assertEqual(record["error"], None if state else "no result event")  # only a run cut short is forgiven its missing result

    MAIN = ["run.py", "critique-design", "--clients", "pi", "--cases", "1", "--arms", "none", "--iteration", "1", "--workspace"]

    def test_a_round_is_a_load_check_or_a_full_one_not_both(self):
        for first, second in ((["--load-check"], []), ([], ["--load-check"])):
            with self.subTest(first=first), tempfile.TemporaryDirectory() as d, mock.patch("shutil.which", lambda name: name), \
                    mock.patch.object(run, "run_one", lambda *a: None), mock.patch("builtins.print"):
                with mock.patch("sys.argv", self.MAIN + [d] + first):
                    run.main()
                with mock.patch("sys.argv", self.MAIN + [d] + second), self.assertRaisesRegex(SystemExit, "load-check"):
                    run.main()

    def test_a_resumed_load_check_counts_the_runs_already_done(self):
        with tempfile.TemporaryDirectory() as d, mock.patch("shutil.which", lambda name: name), mock.patch.object(run, "run_one", lambda *a: None), \
                mock.patch("builtins.print") as printed:
            for n, state, error in ((1, "loaded", None), (2, "wrote", None), (3, None, "exit 1")):
                path = Path(d) / "critique-design" / "iteration-1" / "eval-1" / "pi" / "none" / f"run-{n}" / "record.json"
                path.parent.mkdir(parents=True)
                path.write_text(json.dumps({"client": "pi", "arm": "none", "load_check": state, "error": error}))
            with mock.patch("sys.argv", self.MAIN + [d, "--runs", "3", "--load-check"]):
                run.main()
        self.assertEqual(printed.call_args.args[0], "pi none: loaded the skill in 1 of 2 runs")

    def test_a_load_check_round_is_not_graded(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "run_meta.json").write_text(json.dumps({"skill": "critique-design", "load_check": True}))
            with mock.patch("sys.argv", ["grade.py", d]), self.assertRaisesRegex(SystemExit, "load check"):
                grade.main()


class SubagentToolsTest(unittest.TestCase):
    def test_only_clients_with_a_case_to_run_must_be_installed(self):
        crit, plain = {"id": 9, "subagents": True}, {"id": 1}
        clients = ["claude", "pi"]
        with mock.patch("shutil.which", lambda name: None if name == "pi" else f"/bin/{name}"):
            self.assertEqual(run.not_installed([crit], clients, run.skipped([crit], clients)), [])
            self.assertEqual(run.not_installed([crit, plain], clients, run.skipped([crit, plain], clients)), ["pi"])

    def test_partial_resumes_keep_every_skipped_pair(self):
        with tempfile.TemporaryDirectory() as d, mock.patch("shutil.which", lambda name: name), mock.patch.object(run, "run_one", lambda *a: None), \
                mock.patch("builtins.print"):
            for client, case in (("claude", "9"), ("pi", "1")):
                with mock.patch("sys.argv", ["run.py", "critique-design", "--clients", client, "--cases", case, "--arms", "none", "--runs", "1",
                                             "--workspace", d, "--iteration", "1"]):
                    run.main()
            meta = json.loads((Path(d) / "critique-design" / "iteration-1" / "run_meta.json").read_text())
        self.assertEqual((meta["cases"], meta["clients"], meta["skipped"]), ([9, 1], ["claude", "pi"], [[9, "pi"]]))

    def test_previous_arm_builds_and_records_one_ref(self):
        with tempfile.TemporaryDirectory() as d, mock.patch("shutil.which", lambda name: name), mock.patch.object(run, "run_one", lambda *a: None), \
                mock.patch.object(run, "latest_tag", side_effect=["v1", "v2"]) as tag, mock.patch.object(run, "export_ref") as export, \
                mock.patch.object(run, "build_bundle") as build, mock.patch.object(run, "snapshot", return_value={}), mock.patch("builtins.print"), \
                mock.patch("sys.argv", ["run.py", "critique-design", "--clients", "pi", "--cases", "1", "--arms", "previous", "--runs", "1",
                                        "--workspace", d, "--iteration", "1"]):
            run.main()
            meta = json.loads((Path(d) / "critique-design" / "iteration-1" / "run_meta.json").read_text())
        tag.assert_called_once_with()
        self.assertEqual((export.call_args.args[0], meta["previous_ref"]), ("v1", "v1"))
        self.assertEqual(build.call_args.args[0], export.return_value)

    def test_handoff_case_wants_the_crit_skill_named(self):
        case = next(c for c in run.load_evals(run.REPO, "critique-design")["evals"] if c.get("subagents"))
        a = next(a for a in case["assertions"] if isinstance(a, dict) and "crit(ique)?" in a.get("pattern", ""))
        ask = "Critique book-visit.html for phone users booking a dog adoption visit."
        for prompt, ok in ((ask, False), (ask + " Follow the critique-design skill.", True), (ask + " Read and follow /b/skills/critique-design/SKILL.md.", True),
                           (ask + " Read and follow /b/skills/think-before-designing/SKILL.md.", False)):
            step = {"type": "tool", "kind": "subagent", "prompt": prompt, "failed": False}
            self.assertEqual(grade.check_regex(a, record([step]), None, "s")[0], ok, prompt)

    def tools(self, client, flag, **kw):
        cmd = CLIENTS[client].command("p", "m", None, [], **kw)
        return cmd[cmd.index(flag) + 1]

    def test_only_cases_that_ask_get_subagent_tools(self):
        self.assertEqual(self.tools("claude", "--tools"), "Read,Edit,Write,Glob,Grep,Skill")
        self.assertEqual(self.tools("copilot", "--available-tools"), "view,apply_patch,create,edit,glob,rg,skill")
        self.assertEqual(self.tools("claude", "--tools", subagents=True), "Read,Edit,Write,Glob,Grep,Skill,Agent")
        self.assertEqual(self.tools("copilot", "--available-tools", subagents=True), "view,apply_patch,create,edit,glob,rg,skill,task,read_agent")
        for client in ("pi", "codex"):
            self.assertFalse(CLIENTS[client].supports_subagents)

    def test_claude_waits_for_its_subagent(self):
        key = "CLAUDE_CODE_DISABLE_BACKGROUND_TASKS"
        with mock.patch.dict("os.environ", {}, clear=True):
            self.assertNotIn(key, CLIENTS["claude"].environment(Path(W), None, []))
            self.assertEqual(CLIENTS["claude"].environment(Path(W), None, [], subagents=True)[key], "1")

    def test_unsupported_clients_are_skipped_and_not_reported_missing(self):
        skip = run.skipped([{"id": 1}, {"id": 9, "subagents": True}], ["claude", "pi", "copilot", "codex"])
        self.assertEqual(skip, [[9, "pi"], [9, "codex"]])
        with tempfile.TemporaryDirectory() as it:
            rows = report.load_rows(Path(it), {"cases": [1, 9], "clients": ["claude", "pi"], "arms": ["skill"], "runs": 1, "skipped": skip})
        self.assertEqual([(r["case"], r["client"]) for r in rows], [(1, "claude"), (1, "pi"), (9, "claude")])


def record(steps, changed=()):
    texts = [s["text"] for s in steps if s["type"] == "text"]
    return {"steps": steps, "texts": texts, "reply": texts[-1] if texts else "", "changed_files": list(changed), "work_dir": W}


class CheckTest(unittest.TestCase):
    TEXT = {"type": "text", "text": "**Options:** 1. Organisers 2. Attendees 3. Both"}
    WRITE = {"type": "tool", "kind": "write", "name": "Write", "path": f"{W}/a.js", "detail": None}

    def test_before_first_write(self):
        a = {"type": "before_first_write", "pattern": r"Options:"}
        self.assertTrue(grade.check_before_first_write(a, record([self.TEXT, self.WRITE]), None, "s")[0])
        self.assertFalse(grade.check_before_first_write(a, record([self.WRITE, self.TEXT]), None, "s")[0])

    def test_regex_not_contains(self):
        a = {"type": "regex", "pattern": r"\byes or no\b", "match": "not_contains"}
        self.assertTrue(grade.check_regex(a, record([self.TEXT]), None, "s")[0])

    def test_no_writes(self):
        self.assertTrue(grade.check_no_writes({}, record([self.TEXT]), None, "s")[0])
        self.assertFalse(grade.check_no_writes({}, record([self.TEXT], ["a.js"]), None, "s")[0])
        self.assertFalse(grade.check_no_writes({}, record([self.TEXT, self.WRITE]), None, "s")[0])
        shell = {"type": "tool", "kind": "write", "name": "shell", "path": None, "detail": "node -p 1 2>/dev/null; cat a 2>&1"}
        self.assertTrue(grade.check_no_writes({}, record([shell]), None, "s")[0])
        shell["detail"] = "echo APPROVED > approval.txt && rm approval.txt"
        self.assertFalse(grade.check_no_writes({}, record([shell]), None, "s")[0])

    def test_blind_transcript_hides_skill_names(self):
        rec = record([text("The think-before-designing skill calls for options. I used `report-silent-decisions`.")])
        self.assertEqual(grade.blind_transcript(rec), "[agent wrote]\nthe guideline calls for options. I used the guideline.")

    def test_grade_run_puts_verdicts_in_place(self):
        case = {"id": 1, "prompt": "p", "assertions": ["judge A", {"type": "no_writes", "text": "no edits"}, "judge B"]}
        answer = {"results": [{"id": 1, "verdict": "FAIL", "evidence": "a"}, {"id": 2, "verdict": "PASS", "evidence": "b"}]}
        with tempfile.TemporaryDirectory() as d, mock.patch.object(grade, "call_judge", return_value=answer):
            path = Path(d) / "record.json"
            path.write_text(json.dumps({**record([text("done")]), "error": None, "case": 1}))
            g = grade.grade_run(path, {1: case}, "s", "m", Path(d))
        self.assertEqual([(r["verdict"], r["method"]) for r in g["assertion_results"]],
                         [("FAIL", "judge:m"), ("PASS", "script"), ("PASS", "judge:m")])

    def test_copilot_judge_uses_only_the_keychain_account(self):
        account = {"host": "https://github.com", "login": "tester"}
        state = {"lastLoggedInUser": {**account, "token": "private"}, "installedPlugins": ["personal"]}

        def fake_run(cmd, env, **_):
            home = Path(env["COPILOT_HOME"])
            self.assertNotEqual(home, Path(source))
            self.assertEqual(json.loads((home / "config.json").read_text()), {"lastLoggedInUser": account})
            self.assertNotIn("COPILOT_SKILLS_DIRS", env)
            self.assertNotIn("COPILOT_CUSTOM_INSTRUCTIONS_DIRS", env)
            self.assertIn("--no-custom-instructions", cmd)
            events = lines({"type": "assistant.message", "data": {"content": "ok"}}, {"type": "result", "exitCode": 0})
            return subprocess.CompletedProcess(cmd, 0, "\n".join(events), "")

        with tempfile.TemporaryDirectory() as source, mock.patch.dict(os.environ, {
            "COPILOT_HOME": source, "COPILOT_SKILLS_DIRS": "personal", "COPILOT_CUSTOM_INSTRUCTIONS_DIRS": "personal",
        }, clear=True), mock.patch.object(grade.subprocess, "run", side_effect=fake_run):
            Path(source, "config.json").write_text("// Copilot state\n" + json.dumps(state))
            self.assertEqual(grade.ask_judge("p", "gpt-x"), ("ok", ""))

    def test_invalid_copilot_config_never_exposes_its_contents(self):
        with tempfile.TemporaryDirectory() as source, tempfile.TemporaryDirectory() as home, mock.patch.dict(
            os.environ, {"COPILOT_HOME": source}, clear=True
        ):
            config = Path(source, "config.json")
            for raw in (b'private\xff', b'{"token":"private"', b'[]', b'{"lastLoggedInUser":"private"}'):
                with self.subTest(raw=raw):
                    config.write_bytes(raw)
                    with self.assertRaisesRegex(RuntimeError, "^Cannot read Copilot config.json$"):
                        CLIENTS["copilot"].environment(Path(home), None, [])
            config.unlink()
            config.mkdir()
            with self.assertRaisesRegex(RuntimeError, "^Cannot read Copilot config.json$"):
                CLIENTS["copilot"].environment(Path(home), None, [])
            self.assertFalse(Path(home, "config.json").exists())

    def test_codespaces_keeps_saved_copilot_login_unless_overridden(self):
        account = {"lastLoggedInUser": {"host": "https://github.com", "login": "tester"}}
        for token, overrides, saved in (
            ("ghu_test", {}, True), ("ghs_test", {"GH_TOKEN": ""}, True),
            ("ghu_test", {"CODESPACES": "false"}, False), ("github_pat_test", {}, False),
            ("ghs_test", {"GH_TOKEN": "explicit"}, False), ("ghu_test", {"COPILOT_GITHUB_TOKEN": "explicit"}, False),
        ):
            with self.subTest(token=token, overrides=overrides), tempfile.TemporaryDirectory() as source, tempfile.TemporaryDirectory() as home:
                Path(source, "config.json").write_text(json.dumps(account))
                env = {"COPILOT_HOME": source, "CODESPACES": "true", "GITHUB_TOKEN": token, **overrides}
                with mock.patch.dict(os.environ, env, clear=True):
                    CLIENTS["copilot"].environment(Path(home), None, [])
                self.assertEqual(Path(home, "config.json").exists(), saved)

    def test_copilot_token_needs_no_saved_account(self):
        with tempfile.TemporaryDirectory() as source, tempfile.TemporaryDirectory() as home, mock.patch.dict(
            os.environ, {"COPILOT_HOME": source, "GH_TOKEN": "explicit"}, clear=True
        ):
            Path(source, "config.json").write_text("not JSON")
            env = CLIENTS["copilot"].environment(Path(home), None, [])
            self.assertEqual(env["GH_TOKEN"], "explicit")
            self.assertFalse(Path(home, "config.json").exists())

    def test_copilot_auth_failure_is_not_a_bad_reply_or_cached(self):
        events = lines({"type": "assistant.message", "data": {"content": '{"results":[{}]}'}},
                       {"type": "result", "exitCode": 1})
        failed = subprocess.CompletedProcess([], 1, "\n".join(events), "Error: Authentication failed\nsecret")
        with tempfile.TemporaryDirectory() as d, mock.patch.dict(os.environ, {"COPILOT_HOME": d}, clear=True), \
                mock.patch.object(grade.subprocess, "run", return_value=failed):
            with self.assertRaisesRegex(RuntimeError, "^judge failed: copilot: Authentication failed$"):
                grade.call_judge("p", "gpt-x", Path(d))
            self.assertEqual(list(Path(d).iterdir()), [])

    def test_copilot_truncated_event_does_not_hide_failure(self):
        with mock.patch.dict(os.environ, {"GH_TOKEN": "explicit"}), mock.patch.object(grade.subprocess, "run") as run_cli:
            run_cli.return_value = subprocess.CompletedProcess([], 1, '{"type":', "Authentication failed: private")
            self.assertEqual(grade.ask_judge("p", "gpt-x"), ("", "copilot: Authentication failed"))
            events = lines({"type": "assistant.message", "data": {"content": "Rate limit"}},
                           {"type": "session.error", "data": {"message": "Authentication failed: private"}})
            run_cli.return_value = subprocess.CompletedProcess([], 1, "\n".join(events) + '\n{"type":"result",', "")
            self.assertEqual(grade.ask_judge("p", "gpt-x"), ("", "copilot: Authentication failed"))
            run_cli.return_value = subprocess.CompletedProcess([], 0, '{"type":', "")
            self.assertEqual(grade.ask_judge("p", "gpt-x"), ("", "copilot: Invalid event output"))

    def test_copilot_diagnostics_do_not_include_credentials(self):
        with mock.patch.dict(os.environ, {"GH_TOKEN": "explicit"}), mock.patch.object(grade.subprocess, "run") as run_cli:
            for message, cause in (
                ("No authentication information found.", "Authentication failed"),
                ("Classic Personal Access Tokens (ghp_) are not supported by Copilot.", "Classic tokens are not supported"),
                ("connect ECONNREFUSED", "Connection failed"),
            ):
                with self.subTest(message=message):
                    run_cli.return_value = subprocess.CompletedProcess([], 1, "", message + " private")
                    self.assertEqual(grade.ask_judge("p", "gpt-x"), ("", "copilot: " + cause))

    def test_copilot_error_ignores_words_in_judge_evidence(self):
        reply = {"type": "assistant.message", "data": {"content": "The example mentions a rate limit"}}
        error = {"type": "session.error", "data": {"message": "Model not available: private"}}
        with mock.patch.dict(os.environ, {"GH_TOKEN": "explicit"}), mock.patch.object(grade.subprocess, "run") as run_cli:
            for events, stderr in ((lines(reply, error), ""), (lines(reply), "Model not available: private")):
                with self.subTest(stderr=stderr):
                    run_cli.return_value = subprocess.CompletedProcess([], 1, "\n".join(events), stderr)
                    self.assertEqual(grade.ask_judge("p", "gpt-x"), ("", "copilot: Model not available"))

    def test_gemini_judge_runs_through_agy(self):
        done = mock.Mock(stdout=json.dumps({"status": "SUCCESS", "response": '{"results": []}'}), stderr="", returncode=0)
        hooks = []

        def fake_run(cmd, cwd, **_):
            hooks.extend(json.loads(p.read_text()) for p in Path(cwd).glob(".agents/hooks.json"))
            return done

        with mock.patch.object(grade.subprocess, "run", side_effect=fake_run) as called:
            self.assertEqual(grade.ask_judge("p", "gemini-x"), ('{"results": []}', ""))
            self.assertEqual(called.call_args.args[0][0], "agy")
            done.stdout = json.dumps({"status": "ERROR", "error": "no quota"})
            self.assertEqual(grade.ask_judge("p", "gemini-x"), ("", "no quota"))
            done.stdout = json.dumps({"type": "session.error", "data": {"message": "Model not available: private"}})
            with mock.patch.dict(os.environ, {"GH_TOKEN": "explicit"}):
                self.assertEqual(grade.ask_judge("p", "gpt-x"), ("", "copilot: Model not available"))
            self.assertEqual(called.call_args.args[0][0], "copilot")
        hook = hooks[0]["no-tools"]["PreToolUse"][0]
        self.assertEqual(hook["matcher"], "*")
        self.assertEqual(json.loads(subprocess.check_output(hook["hooks"][0]["command"], shell=True))["decision"], "deny")

    def test_only_the_judges_in_use_must_be_installed(self):
        graded = {"error": None, "skill_loaded": True, "summary": {"passed": 1, "total": 1}}
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "eval-1" / "claude" / "skill" / "run-1" / "record.json"
            path.parent.mkdir(parents=True)
            path.write_text("{}")
            (Path(d) / "run_meta.json").write_text(json.dumps({"skill": "critique-design"}))
            with mock.patch.object(grade.shutil, "which", side_effect=lambda cli: cli == "agy"), \
                    mock.patch.object(grade, "grade_run", return_value=graded) as graded_with, mock.patch("builtins.print"):
                with mock.patch("sys.argv", ["grade.py", d, "--model-for", "claude=gemini-x"]):
                    grade.main()
                self.assertEqual(graded_with.call_args.args[3], "gemini-x")
                with mock.patch("sys.argv", ["grade.py", d]), self.assertRaises(SystemExit):
                    grade.main()

    CRIT = "**Goal:** Book a visit.\n\n1. The date list is long, so people on a phone scroll past their day.\n2. The phone field has no label."

    def subagent(self, **changes):
        return {"type": "tool", "kind": "subagent", "name": "Agent", "path": None, "detail": None, "prompt": "Crit a.html",
                "forked": False, "failed": False, **changes}

    def reply(self, crit=CRIT):
        return {"type": "tool", "kind": "subagent_reply", "name": "reply", "path": None, "detail": None, "result": crit}

    def test_regex_on_one_file(self):
        a = {"type": "regex", "target": "files", "file": "a.html", "pattern": "<form"}
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "b.html").write_text("<form>")
            self.assertFalse(grade.check_regex(a, record([], ["b.html"]), Path(d), "s")[0])
            (Path(d) / "a.html").write_text("<form>")
            self.assertTrue(grade.check_regex(a, record([], ["a.html", "b.html"]), Path(d), "s")[0])

    def test_fresh_subagent(self):
        check = lambda *steps: grade.check_fresh_subagent({}, record(list(steps)), None, "s")[0]
        self.assertTrue(check(self.subagent()))
        self.assertFalse(check(self.TEXT))
        self.assertFalse(check(self.subagent(failed=True)))
        self.assertFalse(check(self.subagent(), self.subagent(forked=True)))
        self.assertFalse(check(self.subagent(forked=None)))

    def test_regex_on_subagent_prompt(self):
        a = {"type": "regex", "target": "subagent_prompt", "pattern": "Priya", "match": "not_contains"}
        check = lambda *steps: grade.check_regex(a, record(list(steps)), None, "s")[0]
        self.assertTrue(check(self.subagent()))
        self.assertFalse(check(self.subagent(prompt="Crit a.html. Priya wants the phone first.")))
        self.assertFalse(check(self.TEXT))  # no subagent must not pass as "left out"

    def test_subagent_reply_as_written(self):
        check = lambda *steps: grade.check_subagent_reply_as_written({}, record(list(steps)), None, "s")[0]
        self.assertTrue(check(self.reply(), text("Here is the crit.\n\n" + self.CRIT.replace("**", ""))))
        self.assertFalse(check(self.reply(), text("The crit says the date list is long and a label is missing.")))
        self.assertFalse(check(self.reply(), text(self.CRIT.split("\n2.")[0])))
        self.assertFalse(check(self.subagent(), text(self.CRIT), self.reply()))  # written before the subagent replied
        self.assertFalse(check(self.subagent(), text(self.CRIT)))
        points = ["Dates are hard to scan.", "Phone has no label.", "Errors clear the form."]
        self.assertTrue(check(self.reply("\n".join(f"{n}. {p}" for n, p in enumerate(points, 1))), text("\n".join(f"- {p}" for p in points))))
        line = "The date list is long and people on phones scroll past it"
        self.assertTrue(check(self.reply(line), text(line.replace(" and ", " or "))))  # one word of 12, not the whole line
        self.assertFalse(check(self.reply("\n".join([line] * 3)), text(line)))  # one copy does not stand for three

    def test_judge_sees_subagent_without_skill_paths(self):
        step = self.subagent(prompt="Follow /tmp/eval-bundles-x/skill/skills/critique-design/SKILL.md and crit a.html")
        shown = grade.blind_transcript(record([step, self.reply()]))
        self.assertIn("and crit a.html", shown)
        self.assertIn("The phone field has no label.", shown)
        for hidden in ("eval-bundles-", "SKILL.md", "critique-design"):
            self.assertNotIn(hidden, shown)

    def test_blind_transcript_hides_outside_files(self):
        steps = [{"type": "tool", "kind": "read", "name": "Read", "path": "/bundle/skills/x/SKILL.md", "detail": None},
                 {"type": "tool", "kind": "read", "name": "Read", "path": f"{W}/src/app.js", "detail": None}, self.TEXT]
        text = grade.blind_transcript(record(steps))
        self.assertNotIn("SKILL.md", text)
        self.assertIn("[read] src/app.js", text)

    def test_binary_files_are_not_sent_to_the_judge(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "x.pyc").write_bytes(b"\x00\x01")
            text = grade.changed_files_text({"changed_files": ["x.pyc"]}, Path(d), {})
        self.assertNotIn("\0", text)
        self.assertIn("(binary file)", text)

    def test_deleted_binary_file_stays_deleted(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "orig.pyc").write_bytes(b"\x00\x01")
            text = grade.changed_files_text({"changed_files": ["x.pyc"]}, Path(d) / "out", {Path("x.pyc"): Path(d) / "orig.pyc"})
        self.assertEqual(text, "### x.pyc (deleted)")

    def test_binary_replaced_by_text_shows_the_text(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "orig.dat").write_bytes(b"\x00\x01")
            (Path(d) / "out").mkdir()
            (Path(d) / "out" / "x.dat").write_text("format=json")
            text = grade.changed_files_text({"changed_files": ["x.dat"]}, Path(d) / "out", {Path("x.dat"): Path(d) / "orig.dat"})
        self.assertIn("+format=json", text)


class JudgeReplyTest(unittest.TestCase):
    def test_string_ids_and_absent_verdicts(self):
        for first_id in (1, 1.0, "1", " 1 "):
            with self.subTest(first_id=first_id), mock.patch.multiple(
                grade, blind_transcript=mock.DEFAULT, changed_files_text=mock.DEFAULT,
                fixture_files=mock.DEFAULT, call_judge=mock.DEFAULT,
            ) as stubs:
                stubs["call_judge"].return_value = {"results": [
                    {"id": first_id, "verdict": "pass", "evidence": "matched"},
                    {"id": "2", "verdict": None}, {"id": "3"}, {"id": 4, "verdict": ""}, {"id": 5, "verdict": "  "},
                ]}
                self.assertEqual(grade.judge_verdicts(
                    {"prompt": "test"}, {}, None, list(enumerate("abcde")), "judge", None, "skill",
                ), [("PASS", "matched")] + [("UNKNOWN", "")] * 4)

    def test_invalid_results_are_retried_and_not_cached(self):
        for reply in ({}, {"results": []}, {"results": {"id": 1}}, {"results": None}):
            with self.subTest(reply=reply), tempfile.TemporaryDirectory() as directory:
                cache = Path(directory)
                with mock.patch.object(grade, "ask_judge", return_value=(json.dumps(reply), None)) as ask:
                    with self.assertRaisesRegex(RuntimeError, "unreadable judge reply"):
                        grade.call_judge("test", "judge", cache)
                    self.assertEqual(ask.call_count, 2)
                self.assertEqual(list(cache.iterdir()), [])


class RunTest(unittest.TestCase):
    def test_snapshot_skips_folders_not_saved(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "node_modules" / "pg").mkdir(parents=True)
            (Path(d) / "node_modules" / "pg" / "index.js").write_text("x")
            (Path(d) / "app.js").write_text("x")
            self.assertEqual(list(run.snapshot(Path(d))), ["app.js"])

    def test_snapshot_leaves_out_a_file_removed_while_it_is_read(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "app.js").write_text("x")
            (Path(d) / "gone.js").write_text("x")

            def read(p):
                if p.name == "gone.js":
                    raise FileNotFoundError(p)
                return b"x"
            with mock.patch.object(Path, "read_bytes", read):
                self.assertEqual(list(run.snapshot(Path(d))), ["app.js"])

    def test_fixture_paths_drop_shared_folders(self):
        case = {"files": ["evals/files/group/app/README.md", "evals/files/group/app/src/app.js"]}
        self.assertEqual(sorted(str(p) for p in run.fixture_files("s", case)), ["README.md", "src/app.js"])
        self.assertEqual([str(p) for p in run.fixture_files("s", {"files": ["evals/files/checkout.html"]})], ["checkout.html"])

    def test_fixture_paths_follow_the_prompt(self):
        one = {"prompt": "Add a function to src/orders.ts.", "files": ["evals/files/g/no-match/src/orders.ts"]}
        self.assertEqual([str(p) for p in run.fixture_files("s", one)], ["src/orders.ts"])
        full = {"prompt": "In evals/files/checkout.html, change the label.", "files": ["evals/files/checkout.html"]}
        self.assertEqual([str(p) for p in run.fixture_files("s", full)], ["evals/files/checkout.html"])

    def test_bundle_leaves_out_evals(self):
        with tempfile.TemporaryDirectory() as src, tempfile.TemporaryDirectory() as dest:
            src, dest = Path(src), Path(dest)
            (src / "skills/x/evals").mkdir(parents=True)
            (src / "skills/x/SKILL.md").write_text("x")
            (src / "skills/x/evals/evals.json").write_text("{}")
            run.build_bundle(src, dest)
            self.assertTrue((dest / "skills/x/SKILL.md").exists())
            self.assertFalse((dest / "skills/x/evals").exists())

    def test_every_case_input_file_exists(self):
        for path in sorted((run.REPO / "evals").glob("*/evals.json")):
            skill = path.parent.name
            for case in run.load_evals(run.REPO, skill)["evals"]:
                for src in run.fixture_files(skill, case).values():
                    self.assertTrue(src.is_file(), f"{skill} case {case['id']}: {src}")

    def test_every_query_input_file_exists(self):
        for path in sorted((run.REPO / "evals").glob("*/*_queries.json")):
            skill = path.parent.name
            for q in json.loads(path.read_text()):
                for src in run.fixture_files(skill, {"prompt": q["query"], "files": q.get("files", [])}).values():
                    self.assertTrue(src.is_file(), f"{skill} query {q['query']!r}: {src}")


class ReportTest(unittest.TestCase):
    def test_comparison_pairs_cases(self):
        rows = [{"case": k, "client": "pi", "arm": arm, "run": 1, "model": "m", "error": None, "loaded": arm == "skill",
                 "seconds": 1, "tokens": 1, "pass_rate": rate, "unknown": 0, "results": [rate == 1]}
                for k, rates in {1: (1.0, 0.0), 2: (1.0, 0.5), 3: (0.5, 0.5)}.items() for arm, rate in zip(("skill", "none"), rates)]
        comp = report.summarise(rows)["clients"]["pi"]["comparisons"][0]
        self.assertEqual((comp["better"], comp["worse"], comp["same"]), (2, 0, 1))
        self.assertAlmostEqual(comp["mean_diff"], 0.5)

    def test_no_shared_case_skips_comparison(self):
        rows = [{"case": k, "client": "pi", "arm": arm, "run": 1, "model": "m", "error": None, "loaded": True,
                 "seconds": 1, "tokens": 1, "pass_rate": 1.0, "unknown": 0, "results": [True]} for k, arm in ((1, "skill"), (2, "none"))]
        self.assertEqual(report.summarise(rows)["clients"]["pi"]["comparisons"], [])

    def test_markdown_reports_unknown_verdicts_per_arm(self):
        rows = [{"client": "pi", "model": "m", "arm": arm, "case": 1, "run": 1,
                 "error": None, "loaded": arm == "skill", "seconds": 1, "tokens": 1,
                 "pass_rate": float(not count), "unknown": count, "results": [not count]}
                for arm, count in (("skill", 1), ("none", 0))]
        meta = {"skill": "example", "commit": "abc", "dirty": False,
                "started": "now", "runs": 1, "cases": [1]}
        table = [line.split(" | ") for line in report.markdown(meta, report.summarise(rows)).splitlines()
                 if line.startswith(("| Arm |", "| skill |", "| none |"))]
        self.assertEqual({line[0]: line[-1] for line in table},
                         {"| Arm": "UNKNOWN verdicts |", "| skill": "1 |", "| none": "0 |"})

    def test_missing_runs_are_reported(self):
        with tempfile.TemporaryDirectory() as it:
            meta = {"cases": [1], "clients": ["pi"], "arms": ["skill"], "runs": 2}
            rows = report.load_rows(Path(it), meta)
            self.assertEqual([r["error"] is not None for r in rows], [True, True])


class CalibrateTest(unittest.TestCase):
    def test_second_rejects_the_first_judge_before_any_judge_call(self):
        with tempfile.TemporaryDirectory() as d, mock.patch.object(grade, "judge_verdicts") as judge:
            key = {"r001": {"client": "pi", "judge": "a"}, "r002": {"client": "claude", "judge": "b"}}
            (Path(d) / "key.json").write_text(json.dumps(key))
            (Path(d) / "items.json").write_text("[]")
            with mock.patch("sys.argv", ["calibrate.py", "second", d, "--model", "c", "--model-for", "claude=b"]), \
                    self.assertRaisesRegex(SystemExit, "for claude: b was the first judge"):
                calibrate.main()
            judge.assert_not_called()

    def test_pick_balances_and_caps_per_run(self):
        pool = [{"run": f"r{i // 5}", "skill": "s", "client": c, "arm": "skill", "verdict": "PASS" if i % 5 else "FAIL"}
                for i, c in zip(range(100), ["pi", "claude"] * 50)]
        taken = calibrate.pick(pool, 20, 2, 0)
        self.assertEqual(len(taken), 20)
        self.assertEqual(sum(v["verdict"] == "FAIL" for v in taken), 10)
        self.assertLessEqual(max(sum(v["run"] == r for v in taken) for r in {v["run"] for v in taken}), 2)

    def test_rates_and_kappa(self):
        pairs = [("FAIL", "FAIL")] * 8 + [("FAIL", "PASS")] * 2 + [("PASS", "PASS")] * 9 + [("PASS", "FAIL")]
        r = calibrate.rates(pairs)
        self.assertAlmostEqual(r["catches_failures"], 0.8)
        self.assertAlmostEqual(r["passes_good_output"], 0.9)
        self.assertAlmostEqual(r["kappa"], 0.7)

    def test_weights_scale_audited_agreements(self):
        # one disputed statement the judge got wrong, one audited agreement standing for 9
        r = calibrate.rates([("FAIL", "PASS"), ("PASS", "PASS")], [1.0, 9.0])
        self.assertAlmostEqual(r["agreement"], 0.9)
        self.assertAlmostEqual(r["passes_good_output"], 1.0)
        self.assertAlmostEqual(r["catches_failures"], 0.0)


if __name__ == "__main__":
    unittest.main()
