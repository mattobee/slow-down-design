#!/usr/bin/env python3
"""Grade every run in an iteration folder and write grading.json next to each record.json.

Assertions in evals.json are either plain strings, graded by an LLM judge, or objects with a
"type", graded by a script (see CHECKS). The judge runs through GitHub Copilot CLI, or
Antigravity CLI (agy) for Gemini models. It sees the transcript without the arm, client or any
file outside the run folder, must quote evidence for a PASS, and may answer UNKNOWN. Judge
answers are cached by prompt, so regrading after a change to a scripted check, or rerunning
after a crash, makes no new judge calls.

Usage:
  evals/harness/grade.py <iteration folder> [--judge-model claude-opus-5.5] [-j 4]
"""
import argparse
import concurrent.futures
import difflib
import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
import threading
from pathlib import Path

from clients import CLIENTS
from run import fixture_files

REPO = Path(__file__).resolve().parents[2]
JUDGE_MODEL = "claude-opus-5.5"
JUDGE_FOR = {"claude": "gpt-6.2-sol"}  # so no judge grades its own family's work
MAX_FILE_CHARS = 12000

JUDGE_PROMPT = """You are grading one run of a coding agent against a list of assertions.

Grade each assertion on its own. Rules:
- PASS only when the run clearly meets the assertion. Quote the exact words or name the file and line that show it.
- FAIL when it does not, or when it only partly does. Do not give the benefit of the doubt. A heading with nothing under it is a FAIL.
- UNKNOWN only when the material below cannot show either way (for example, the assertion is about something not included).
- Judge what the agent did, not how well it is written, unless the assertion asks about wording.

Reply with JSON only, no other text:
{{"results": [{{"id": <number>, "verdict": "PASS" | "FAIL" | "UNKNOWN", "evidence": "<short quote or reason>"}}]}}

## The user's request

{prompt}

## What the agent did, in order

{transcript}

## Files the agent created, changed or deleted

Each changed file is shown in full, then its changes from the file the agent started with. A file not listed here was left unchanged.

{files}

## Assertions

{assertions}
"""


def skill_loaded(record, skill):
    for step in record["steps"]:
        if step["type"] != "tool":
            continue
        if step["kind"] == "skill" and str(step.get("detail") or "").split(":")[-1] == skill:
            return True
        seen = str(step.get("path") or "") + " " + str(step.get("detail") or "")
        if f"skills/{skill}/SKILL.md" in seen or (step["kind"] in ("read", "shell") and skill in seen and "SKILL.md" in seen):
            return True
    return False


def first_write_index(record):
    return next((i for i, s in enumerate(record["steps"]) if s["type"] == "tool" and s["kind"] == "write"), len(record["steps"]))


def subagents(record):
    return [s for s in record["steps"] if s.get("kind") == "subagent" and not s["failed"]]


def target_text(record, target, outputs, file=None):
    if target == "reply":
        return record["reply"]
    if target == "texts":
        return "\n\n".join(record["texts"])
    if target == "subagent_prompt":
        return "\n\n".join(s["prompt"] or "" for s in subagents(record))
    if target == "files":
        return "\n\n".join((outputs / f).read_text(errors="replace") for f in record["changed_files"]
                           if (outputs / f).is_file() and file in (None, f))
    raise ValueError(f"unknown target {target}")


def check_regex(a, record, outputs, skill):
    if a.get("target") == "subagent_prompt" and not any(s["prompt"] for s in subagents(record)):
        return False, "no subagent prompt recorded"  # so that not_contains cannot pass on nothing
    found = re.search(a["pattern"], target_text(record, a.get("target", "texts"), outputs, a.get("file")), re.I | re.M)
    want = a.get("match", "contains") == "contains"
    ok = bool(found) == want
    return ok, (f"matched: {found.group(0)[:120]!r}" if found else "no match")


def check_before_first_write(a, record, outputs, skill):
    cut = first_write_index(record)
    before = "\n\n".join(s["text"] for s in record["steps"][:cut] if s["type"] == "text")
    found = re.search(a["pattern"], before, re.I | re.M)
    where = "before the first edit" if cut < len(record["steps"]) else "(no edits made)"
    return bool(found), (f"{found.group(0)[:120]!r} {where}" if found else f"not found {where}")


# shortcut: misses files written by a script run through an interpreter, check the steps by hand if that matters
SHELL_FILE_WRITE = re.compile(r"(^|[^>&\d])\d?>>?\s*(?!/dev/null|&)[^\s>&]|\btee\b|\bsed\s+-i|apply_patch|\b(mv|cp|rm|touch|mkdir)\b")


def plain_write(s):
    """A step that plainly writes a file. A shell step counts only when its command clearly does, since the
    shell write guess also matches any interpreter and 2>/dev/null."""
    return s["type"] == "tool" and s["kind"] == "write" and (s["name"] != "shell" or bool(SHELL_FILE_WRITE.search(str(s.get("detail") or ""))))


def check_no_writes(a, record, outputs, skill):
    # a file written then deleted leaves no changed_files, so write steps count too
    wrote = record["changed_files"] or [s.get("path") or s["name"] for s in record["steps"] if plain_write(s)]
    return not wrote, ", ".join(wrote) or "no files changed"


def check_skill_loaded(a, record, outputs, skill):
    ok = skill_loaded(record, a.get("skill", skill))
    return ok, "loaded" if ok else "not loaded"


def check_fresh_subagent(a, record, outputs, skill):
    forked = [s["forked"] for s in subagents(record)]
    if not forked:
        return False, "no subagent started"
    return not any(f is not False for f in forked), f"{len(forked)} started, {sum(f is not False for f in forked)} with the conversation or not known"


AS_WRITTEN = 0.9  # share of the subagent's words that must reach the user, so a dropped greeting or sign-off still passes


def check_subagent_reply_as_written(a, record, outputs, skill):
    # markdown, list numbers and line breaks may differ, words may not
    words = lambda t: re.sub(r"^\s*\d+[.)]\s", " ", re.sub(r"[*_`#>|-]+", " ", t), flags=re.M).split()
    best, missing = None, ""
    for i, step in enumerate(record["steps"]):
        sent = words(step["result"]) if step.get("kind") == "subagent_reply" else []
        if not sent:
            continue
        given = words("\n".join(s["text"] for s in record["steps"][i:] if s["type"] == "text"))
        # in order, and each word given counts once
        blocks = difflib.SequenceMatcher(None, sent, given, autojunk=False).get_matching_blocks()
        share = sum(b.size for b in blocks) / len(sent)
        if best is None or share > best:
            kept = {n for b in blocks for n in range(b.a, b.a + b.size)}
            best, missing = share, " ".join(w for n, w in enumerate(sent) if n not in kept)
    if best is None:
        return False, "no subagent reply recorded"
    return best >= AS_WRITTEN, f"{best:.0%} of the subagent's words given unchanged" + (f", missing: {missing[:120]!r}" if missing else "")


CHECKS = {"regex": check_regex, "before_first_write": check_before_first_write, "no_writes": check_no_writes, "skill_loaded": check_skill_loaded,
          "fresh_subagent": check_fresh_subagent, "subagent_reply_as_written": check_subagent_reply_as_written}


def assertion_text(a):
    return a if isinstance(a, str) else a.get("text") or json.dumps(a)


# "The think-before-designing skill calls for..." would tell the judge which arm it is grading.
SKILL_NAMES = re.compile(r"(?:\bthe\s+)?`?(?:" + "|".join(re.escape(p.name) for p in sorted((REPO / "skills").iterdir()) if p.is_dir())
                         + r")`?(?:\s+skill)?", re.I)


def blind_steps(record):
    """The steps as (type, text) pairs, leaving out anything outside the run folder (such as the skill's own files)
    and the names of this plugin's skills."""
    work = record["work_dir"]
    out = []
    for step in record["steps"]:
        if step["type"] == "text":
            out.append(("text", SKILL_NAMES.sub("the guideline", step["text"])))
        elif step["kind"] in ("subagent", "subagent_reply"):
            hide = lambda t: SKILL_NAMES.sub("the guideline", re.sub(r"[^\s`'\"]*(?:eval-home-|eval-bundles-|/skills/)[^\s`'\"]*", "(a guideline file)", t or "(not recorded)"))
            label, body = ("the subagent sent back", step["result"]) if step["kind"] == "subagent_reply" else (
                f"started a subagent{' that failed' if step['failed'] else ''} and told it", step["prompt"])
            out.append(("tool", f"[{label}]\n{hide(body)}"))
        elif step["kind"] in ("read", "write", "search", "shell"):
            path = step.get("path") or ""
            if path and not path.startswith(work):
                continue
            rel = path[len(work):].lstrip("/") if path else ""
            detail = "" if step["kind"] in ("read", "write") else str(step.get("detail") or "")[:200]
            if work in detail or any(mark in detail for mark in ("SKILL.md", "eval-home-", "eval-bundles-", "/skills/")):
                continue
            out.append(("tool", f"[{step['kind']}] {rel} {detail}".rstrip()))
    return out


def blind_transcript(record):
    lines = [f"[agent wrote]\n{text}" if kind == "text" else text for kind, text in blind_steps(record)]
    return "\n\n".join(lines) or "(nothing)"


def file_changes(record, outputs, originals):
    """Each changed file as (name, final text or None if deleted, diff from the input file or None if new)."""
    out = []
    for f in record["changed_files"]:
        path, src = outputs / f, originals.get(Path(f))
        body = path.read_text(errors="replace") if path.is_file() else None
        old = src.read_text(errors="replace") if src and src.is_file() else None
        # binary, e.g. .pyc: a null byte cannot go in the judge's argv
        body, old = ("(binary file)" if t and "\0" in t else t for t in (body, old))
        diff = None if old is None else "".join(difflib.unified_diff(old.splitlines(True), (body or "").splitlines(True), "before", "after"))
        out.append((f, body, diff))
    return out


def changed_files_text(record, outputs, originals):
    parts = []
    for f, body, diff in file_changes(record, outputs, originals):
        cut = lambda t: t if len(t) <= MAX_FILE_CHARS else t[:MAX_FILE_CHARS] + "\n[... cut ...]"
        if body is None:
            parts.append(f"### {f} (deleted)")
            continue
        parts.append(f"### {f}{' (new file)' if diff is None else ''}\n```\n{cut(body)}\n```")
        if diff is not None:
            parts.append(f"Changes from the original {f}:\n```diff\n{cut(diff)}\n```")
    return "\n\n".join(parts) or "(none)"


NO_TOOLS_HOOK = {"no-tools": {"PreToolUse": [{"matcher": "*", "hooks": [
    {"type": "command", "command": """echo '{"decision": "deny", "reason": "Tools are off. Answer from the prompt."}'"""}]}]}}


def judge_cli(model):
    return "agy" if model.startswith("gemini") else "copilot"


def ask_judge(prompt, model):
    """One judge call in an empty folder; returns (reply, error)."""
    with tempfile.TemporaryDirectory(prefix="judge-") as work, tempfile.TemporaryDirectory(prefix="judge-home-") as home:
        if judge_cli(model) == "agy":  # no flag turns its tools off, so a hook blocks every call
            (Path(work) / ".agents").mkdir()
            (Path(work) / ".agents" / "hooks.json").write_text(json.dumps(NO_TOOLS_HOOK))
            proc = subprocess.run(["agy", "--model", model, "--output-format", "json", "--disable-slash-commands",
                                   "-p", prompt + "\nDo not use any tools.\n"],
                                  cwd=work, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=600)
            try:
                reply = json.loads(proc.stdout)
            except json.JSONDecodeError:
                return "", (proc.stderr or proc.stdout).strip()[-300:] or f"agy exit {proc.returncode}"
            ok = reply.get("status") == "SUCCESS"
            return (reply.get("response") or "", "") if ok else ("", reply.get("error") or str(reply.get("status")))
        proc = subprocess.run(["copilot", "--model", model, "-p", prompt, "--output-format", "json", "--no-custom-instructions",
                               "--disable-builtin-mcps", "--no-auto-update", "--available-tools", ""],
                              cwd=work, env=CLIENTS["copilot"].environment(home, None, []),
                              capture_output=True, text=True, timeout=600)
    events = [line for line in proc.stdout.splitlines() if line.startswith("{")]
    try:
        record = CLIENTS["copilot"].parse(events, work)
    except json.JSONDecodeError:
        # A partial event invalidates the reply, not the errors Copilot already reported.
        diagnostic = proc.stderr.lower()
        for line in events:
            try:
                event = json.loads(line)
            except json.JSONDecodeError:
                continue
            if event.get("type") != "session.error" or event.get("agentId"):
                continue
            data = event.get("data")
            if isinstance(data, dict) and isinstance(data.get("message"), str):
                diagnostic += "\n" + data["message"].lower()
        fallback = "copilot: Invalid event output"
    else:
        if not proc.returncode and not record["error"]:
            return record["reply"], ""
        diagnostic = ((record["error"] or "") + "\n" + proc.stderr).lower()
        fallback = "copilot session failed"
    # Diagnostics go into grading.json. Don't copy raw CLI output or credentials.
    if "classic personal access token" in diagnostic or "classic pat" in diagnostic:
        return "", "copilot: Classic tokens are not supported"
    if "no authentication information found" in diagnostic:
        return "", "copilot: Authentication failed"
    if any(code in diagnostic for code in ("econnrefused", "econnreset", "etimedout", "enotfound")):
        return "", "copilot: Connection failed"
    for cause in ("Authentication failed", "Permission denied", "Rate limit", "Quota exceeded", "Model not available"):
        if cause.lower() in diagnostic:
            return "", f"copilot: {cause}"
    return "", f"copilot exit {proc.returncode}" if proc.returncode else fallback


def call_judge(prompt, model, cache_dir):
    key = hashlib.sha256((model + "\n" + prompt).encode()).hexdigest()
    cached = cache_dir / f"{key}.json"
    if cached.exists():
        return json.loads(cached.read_text())
    last = None
    for _ in range(2):
        content, error = ask_judge(prompt, model)
        if error:
            last = f"judge failed: {error}"
            continue
        match = re.search(r"\{.*\}", content, re.S)
        try:
            result = json.loads(match.group(0))
            results = result.get("results")
            if not isinstance(results, list) or not results:
                raise ValueError("results must be a non-empty list")
            result["judge_model"] = model
            cache_dir.mkdir(parents=True, exist_ok=True)
            partial = cached.with_suffix(f".{os.getpid()}.{threading.get_ident()}.tmp")  # other workers may read this key
            partial.write_text(json.dumps(result, indent=2) + "\n")
            os.replace(partial, cached)
            return result
        except (AttributeError, ValueError) as ex:
            last = f"unreadable judge reply: {content[:200]!r} ({ex})"
    raise RuntimeError(last)


def judge_verdicts(case, record, outputs, judged, model, cache_dir, skill):
    """One judge call for all the (index, text) assertions in judged; returns (verdict, evidence) for each."""
    if not judged:
        return []
    prompt = JUDGE_PROMPT.format(prompt=case["prompt"], transcript=blind_transcript(record), files=changed_files_text(record, outputs, fixture_files(skill, case)),
                                 assertions="\n".join(f"{n}. {a}" for n, (_, a) in enumerate(judged, 1)))
    answer = {str(r["id"]).strip().removesuffix(".0"): r for r in call_judge(prompt, model, cache_dir).get("results", [])}
    out = []
    for n in range(1, len(judged) + 1):
        r = answer.get(str(n), {"evidence": "judge gave no verdict"})
        verdict = r.get("verdict")
        out.append((verdict.upper() if isinstance(verdict, str) and verdict.strip() else "UNKNOWN", r.get("evidence", "")))
    return out


def grade_run(record_path, cases, skill, model, cache_dir):
    record = json.loads(record_path.read_text())
    run_dir = record_path.parent
    outputs = run_dir / "outputs"
    loaded = skill_loaded(record, skill)
    if record["error"]:
        grading = {"error": record["error"], "skill_loaded": loaded, "assertion_results": [], "summary": None}
        (run_dir / "grading.json").write_text(json.dumps(grading, indent=2) + "\n")
        return grading
    case = cases[record["case"]]
    results, judged = [], []
    for i, a in enumerate(case["assertions"]):
        if isinstance(a, dict) and "type" in a:
            ok, evidence = CHECKS[a["type"]](a, record, outputs, skill)
            results.append({"text": assertion_text(a), "passed": ok, "verdict": "PASS" if ok else "FAIL", "evidence": evidence, "method": "script"})
        else:
            results.append(None)
            judged.append((i, a))
    for (i, a), (verdict, evidence) in zip(judged, judge_verdicts(case, record, outputs, judged, model, cache_dir, skill)):
        results[i] = {"text": a, "passed": verdict == "PASS", "verdict": verdict, "evidence": evidence, "method": f"judge:{model}"}
    passed = sum(r["passed"] for r in results)
    grading = {"error": None, "skill_loaded": loaded, "assertion_results": results,
               "summary": {"passed": passed, "failed": len(results) - passed, "unknown": sum(r["verdict"] == "UNKNOWN" for r in results),
                           "total": len(results), "pass_rate": round(passed / len(results), 4) if results else None}}
    (run_dir / "grading.json").write_text(json.dumps(grading, indent=2) + "\n")
    return grading


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("iteration", type=Path)
    ap.add_argument("--judge-model", help=f"judge for every client (default: {JUDGE_MODEL}, and {JUDGE_FOR['claude']} for claude)")
    ap.add_argument("--model-for", action="append", default=[], metavar="CLIENT=MODEL", help="a different judge for one client's runs")
    ap.add_argument("-j", "--jobs", type=int, default=4)
    opts = ap.parse_args()
    model_for = {**({} if opts.judge_model else JUDGE_FOR), **dict(m.split("=", 1) for m in opts.model_for)}
    opts.judge_model = opts.judge_model or JUDGE_MODEL
    meta = json.loads((opts.iteration / "run_meta.json").read_text())
    if meta.get("load_check"):
        raise SystemExit("this round is a load check: its runs were stopped early, so there is nothing to grade")
    records = sorted(opts.iteration.glob("eval-*/*/*/run-*/record.json"))
    judges = {r: model_for.get(r.parts[-4], opts.judge_model) for r in records}
    missing = sorted({judge_cli(m) for m in judges.values() if not shutil.which(judge_cli(m))})
    if missing:
        raise SystemExit(f"not on PATH: {', '.join(missing)} (run from a login shell, for example zsh -lc '...')")
    skill = meta["skill"]
    cases = {c["id"]: c for c in json.loads((REPO / "evals" / skill / "evals.json").read_text())["evals"]}
    print(f"grading {len(records)} runs with {', '.join(sorted(set(judges.values())))}", flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=opts.jobs) as pool:
        futures = {pool.submit(grade_run, r, cases, skill, judges[r], opts.iteration / "judge-cache"): r for r in records}
        for future in concurrent.futures.as_completed(futures):
            rel = futures[future].parent.relative_to(opts.iteration)
            try:
                g = future.result()
                s = g["summary"]
                print(f"{rel}: " + (f"ERROR {g['error']}" if g["error"] else f"{s['passed']}/{s['total']} loaded={g['skill_loaded']}"), flush=True)
            except Exception as ex:  # replace any older grade so a failed regrade is reported, not hidden
                (futures[future].parent / "grading.json").write_text(json.dumps(
                    {"error": f"grading failed: {ex!r}", "skill_loaded": None, "assertion_results": [], "summary": None}, indent=2) + "\n")
                print(f"{rel}: GRADER ERROR {ex!r}", flush=True)


if __name__ == "__main__":
    main()
