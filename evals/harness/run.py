#!/usr/bin/env python3
"""Run a skill's output evals against one or more agent clients and arms.

Each run gets a fresh folder outside any git repo with the case's input files, and
its own empty home for the client's config. Prints one line per finished run.

Arms:
  none      no plugin
  skill     the plugin from the working tree
  control   no plugin, the case prompt plus the skill's one-line control_instruction
  previous  the plugin at --previous-ref (default: the latest tag)

Usage:
  evals/harness/run.py think-before-designing --clients claude,pi --arms none,skill --runs 3
"""
import argparse
import concurrent.futures
from contextlib import suppress
import hashlib
import json
import os
import random
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

from clients import CLIENTS

REPO = Path(__file__).resolve().parents[2]
# Plugin parts every client might load. Eval folders are left out so the agent cannot read the assertions:
# refs from before evals moved to evals/<skill>/ still have them under skills/.
BUNDLE_PARTS = ["plugin.json", ".claude-plugin", ".codex-plugin", ".github/plugin", "com.anthropic.claude-code",
                "com.openai.codex", "com.github.copilot", "scripts", "skills"]
TIMEOUT = 900


def load_evals(source, skill):
    return json.loads((source / "evals" / skill / "evals.json").read_text())


def build_bundle(source, dest):
    for part in BUNDLE_PARTS:
        src = source / part
        if src.is_dir():
            shutil.copytree(src, dest / part, ignore=shutil.ignore_patterns("evals"))
        elif src.exists():
            (dest / part).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src, dest / part)
    return dest


def export_ref(ref, dest):
    """Unpack the repository at a git ref into dest."""
    dest.mkdir(parents=True)
    archive = subprocess.run(["git", "-C", str(REPO), "archive", ref], check=True, capture_output=True).stdout
    subprocess.run(["tar", "-x", "-C", str(dest)], input=archive, check=True)
    return dest


def latest_tag():
    return subprocess.run(["git", "-C", str(REPO), "describe", "--tags", "--abbrev=0"], check=True, capture_output=True, text=True).stdout.strip()


def fixture_files(skill, case):
    """Map each input file to its path in the run folder. When the prompt names a file by a path, that file
    lands at that path and the others keep their place beside it. Otherwise drop the folders all files share."""
    files = case.get("files", [])
    if not files:
        return {}
    parts = [Path(f).parts for f in files]
    common = None
    for p in parts:  # the longest tail of a fixture path that the prompt mentions sets the root
        for start in range(len(p)):
            if "/".join(p[start:]) in case.get("prompt", ""):
                if all(q[:start] == p[:start] for q in parts):
                    common = start
                break
        if common is not None:
            break
    if common is None:
        common = 0
        while all(len(p) > common + 1 for p in parts) and len({p[common] for p in parts}) == 1:
            common += 1
    return {Path(*p[common:]): REPO / "evals" / skill / f for f, p in zip(files, parts)}


NOT_SAVED_DIRS = {"node_modules", ".git"}  # left out of outputs, so not counted as changes either


def snapshot(folder):
    files = {}
    for p in folder.rglob("*"):
        if p.is_file() and not NOT_SAVED_DIRS & set(p.relative_to(folder).parts):
            with suppress(FileNotFoundError):  # a load check reads the folder while the client works: it may have just removed this file
                files[str(p.relative_to(folder))] = hashlib.sha256(p.read_bytes()).hexdigest()
    return files


def events(stdout, complete=False):
    """The JSON event lines in a client's output. complete drops a last line that is still being written."""
    return [l for l in (stdout[:stdout.rfind("\n") + 1] if complete else stdout).splitlines() if l.startswith("{")]


def load_state(client, lines, work, before, skill):
    """How far a run has got in a load check: "loaded" the skill, "wrote" a file first, or None for neither."""
    from grade import plain_write, skill_loaded  # not at the top: grade imports this module
    try:
        for step in client.parse(lines, work)["steps"]:  # whichever the agent did first
            if skill_loaded({"steps": [step]}, skill):
                return "loaded"
            if plain_write(step):
                return "wrote"
    except Exception:  # run_one reports output it cannot parse
        pass
    return "wrote" if snapshot(work) != before else None  # a write the steps do not show, such as one a script made


def run_one(job, opts, bundles, data, stopping=threading.Event()):
    case, client_name, arm, rep = job
    client = CLIENTS[client_name]
    dest = opts.out / f"eval-{case['id']}" / client_name / arm / f"run-{rep}"
    record_path = dest / "record.json"
    if stopping.is_set():
        return None
    if record_path.exists() and not json.loads(record_path.read_text())["error"]:
        return None
    if dest.exists():
        shutil.rmtree(dest)
    dest.mkdir(parents=True)
    work = Path(tempfile.mkdtemp(prefix="eval-work-"))
    home = Path(tempfile.mkdtemp(prefix="eval-home-"))
    try:
        for rel, src in fixture_files(opts.skill, case).items():
            (work / rel).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src, work / rel)
        before = snapshot(work)
        prompt = case["prompt"]
        if arm == "control":
            prompt += "\n\n" + data["control_instruction"]
        bundle = bundles.get(arm)
        skills = sorted(p.name for p in (bundle / "skills").iterdir()) if bundle else []
        model = opts.models.get(client_name, client.default_model)
        subagents = bool(case.get("subagents"))
        cmd = client.command(prompt, model, bundle, skills, subagents)
        env = client.environment(home, bundle, skills, subagents)
        start = time.monotonic()
        seen, stopped = 0, None
        as_text = lambda out: out if isinstance(out, str) else (out or b"").decode(errors="replace")
        with (dest / "transcript.jsonl").open("w") as out, (dest / "stderr.txt").open("w") as err:
            # Its own process group, so programs it starts are killed with it.
            with subprocess.Popen(cmd, cwd=work, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                                  stderr=err, text=True, start_new_session=True) as proc:
                deadline = time.monotonic() + TIMEOUT
                try:
                    while True:
                        try:
                            stdout, _ = proc.communicate(timeout=max(0, min(0.25, deadline - time.monotonic())))
                            code = proc.returncode
                            break
                        except subprocess.TimeoutExpired as ex:
                            interrupted = stopping.is_set()
                            captured = ex.stdout
                            if opts.load_check and not interrupted:
                                if len(captured or "") != seen:  # new output: far enough to stop?
                                    seen = len(captured)
                                    stopped = load_state(client, events(as_text(captured), complete=True), work, before, opts.skill)
                                elif snapshot(work) != before:  # a file changed while the client printed nothing
                                    stopped = "wrote"
                            if not (interrupted or stopped) and time.monotonic() < deadline:
                                continue
                            if interrupted:  # Ctrl-C as before: let the client stop what it started, then kill what is left
                                with suppress(ProcessLookupError, PermissionError):
                                    os.killpg(proc.pid, signal.SIGINT)
                                try:  # keep what it prints while shutting down
                                    captured = proc.communicate(timeout=5)[0]
                                except subprocess.TimeoutExpired as later:
                                    captured = later.stdout or captured
                            # Don't wait for EOF: a descendant may have left the group.
                            stdout = as_text(captured)
                            code = "interrupted" if interrupted else None if stopped else "timeout"
                            break
                finally:  # however the client ended, nothing it started in its group is left running
                    # macOS raises PermissionError when only the exited client is left in the group.
                    with suppress(ProcessLookupError, PermissionError):
                        os.killpg(proc.pid, signal.SIGKILL)
            out.write(stdout)
        seconds = time.monotonic() - start
        try:
            record = client.parse(events(stdout, complete=bool(stopped)), work)
            if stopped:  # it reached what the check measures, so the result it never sent, or an error after that, changes nothing
                record["error"] = None
        except Exception as ex:  # a client changed its event format: keep the transcript, flag the run
            record = {"model": None, "steps": [], "reply": "", "texts": [], "usage": {}, "error": f"parse failed: {ex!r}"}
        if code not in (0, None) and not record["error"]:
            record["error"] = f"exit {code}"
        after = snapshot(work)
        record.update(case=case["id"], client=client_name, arm=arm, run=rep, requested_model=model, seconds=round(seconds, 1),
                      changed_files=sorted(f for f in before.keys() | after.keys() if before.get(f) != after.get(f)), work_dir=str(work))
        if opts.load_check:  # a run that ended by itself is checked once more, against all its output
            record["load_check"] = stopped or load_state(client, events(stdout), work, before, opts.skill)
        shutil.copytree(work, dest / "outputs", ignore=shutil.ignore_patterns(*NOT_SAVED_DIRS))
        usage = record["usage"]
        (dest / "timing.json").write_text(json.dumps({"total_tokens": (usage.get("tokens_in") or 0) + (usage.get("tokens_out") or 0), "duration_ms": int(seconds * 1000)}) + "\n")
        record_path.write_text(json.dumps(record, indent=2) + "\n")
        return record
    finally:
        shutil.rmtree(home, ignore_errors=True)
        shutil.rmtree(work, ignore_errors=True)


def skipped(cases, clients):
    """The [case id, client] pairs that cannot run: the case needs subagents and the client does not support them."""
    return [[case["id"], c] for case in cases for c in clients if case.get("subagents") and not CLIENTS[c].supports_subagents]


def not_installed(cases, clients, skip):
    """The clients that have at least one case to run but whose program is not on PATH."""
    return [c for c in clients if any([case["id"], c] not in skip for case in cases)
            and not shutil.which(CLIENTS[c].command("", "m", None, [])[0])]


def next_iteration(root):
    taken = [int(p.name.split("-")[1]) for p in root.glob("iteration-*") if p.name.split("-")[1].isdigit()]
    return max(taken, default=0) + 1


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("skill")
    ap.add_argument("--clients", default="claude,pi,copilot,codex")
    ap.add_argument("--arms", default="none,skill")
    ap.add_argument("--runs", type=int, default=3)
    ap.add_argument("--cases", help="comma-separated eval ids (default: all)")
    ap.add_argument("--model", action="append", default=[], metavar="CLIENT=MODEL", help="override a client's model")
    ap.add_argument("--previous-ref", help="git ref for the previous arm (default: latest tag)")
    ap.add_argument("--workspace", type=Path, default=REPO.parent / f"{REPO.name}-workspace" / "harness")
    ap.add_argument("--iteration", type=int, help="resume or name an iteration (default: next free number)")
    ap.add_argument("-j", "--jobs", type=int, default=2, help="runs at once")
    ap.add_argument("--load-check", action="store_true",
                    help="stop each run once it has loaded the skill or changed a file: a cheaper way to see how often the skill loads")
    opts = ap.parse_args()

    clients, arms = opts.clients.split(","), opts.arms.split(",")
    unknown = [c for c in clients if c not in CLIENTS] + [a for a in arms if a not in ("none", "skill", "control", "previous")]
    if unknown:
        sys.exit(f"unknown client or arm: {', '.join(unknown)}")
    opts.models = dict(m.split("=", 1) for m in opts.model)
    data = load_evals(REPO, opts.skill)
    if "control" in arms and not data.get("control_instruction"):
        sys.exit(f"evals/{opts.skill}/evals.json has no control_instruction for the control arm")
    cases = data["evals"]
    if opts.cases:
        wanted = {int(c) for c in opts.cases.split(",")}
        cases = [c for c in cases if c["id"] in wanted]

    skip = skipped(cases, clients)
    for case_id, client in skip:
        print(f"skipping eval-{case_id} on {client}: the case needs subagents, which the harness does not support there", flush=True)
    missing = not_installed(cases, clients, skip)
    if missing:
        sys.exit(f"not on PATH: {', '.join(missing)} (run from a login shell, for example zsh -lc '...')")

    root = opts.workspace / opts.skill
    opts.out = root / f"iteration-{opts.iteration or next_iteration(root)}"
    opts.out.mkdir(parents=True, exist_ok=True)
    scratch = Path(tempfile.mkdtemp(prefix="eval-bundles-"))
    bundles = {}
    if "skill" in arms:
        bundles["skill"] = build_bundle(REPO, scratch / "skill")
    previous_ref = opts.previous_ref or (latest_tag() if "previous" in arms else None)
    if "previous" in arms:
        bundles["previous"] = build_bundle(export_ref(previous_ref, scratch / "previous-src"), scratch / "previous")
    # Resuming with a changed plugin would mix two versions in one result.
    plugin = {arm: hashlib.sha256(json.dumps(snapshot(b), sort_keys=True).encode()).hexdigest()[:16] for arm, b in bundles.items()}
    models = {c: opts.models.get(c, CLIENTS[c].default_model) for c in clients}
    old = opts.out / "run_meta.json"
    earlier = json.loads(old.read_text()) if old.exists() else {}
    clash = [f"{arm} arm plugin" for arm in plugin if earlier.get("plugin", {}).get(arm, plugin[arm]) != plugin[arm]]
    clash += [f"{c} model" for c in models if earlier.get("models", {}).get(c, models[c]) != models[c]]
    clash += ["--load-check setting"] if earlier and earlier.get("load_check", False) != opts.load_check else []
    if clash:
        shutil.rmtree(scratch, ignore_errors=True)
        sys.exit(f"{opts.out.name} was run with a different {', '.join(clash)}. Start a new iteration instead.")
    # A resume may cover part of the iteration; keep everything it was meant to have, so the report still expects it.
    union = lambda key, new: list(dict.fromkeys(earlier.get(key, []) + new))
    all_cases, all_clients = union("cases", [c["id"] for c in cases]), union("clients", clients)
    meta = {"skill": opts.skill, "clients": all_clients, "arms": union("arms", arms), "runs": max(opts.runs, earlier.get("runs", 0)),
            "cases": all_cases, "plugin": {**earlier.get("plugin", {}), **plugin},
            "models": {**earlier.get("models", {}), **models},
            "skipped": skipped([c for c in data["evals"] if c["id"] in all_cases], all_clients),
            "commit": subprocess.run(["git", "-C", str(REPO), "rev-parse", "--short", "HEAD"], capture_output=True, text=True).stdout.strip(),
            "dirty": bool(subprocess.run(["git", "-C", str(REPO), "status", "--porcelain"], capture_output=True, text=True).stdout.strip()),
            "previous_ref": previous_ref, "load_check": opts.load_check,
            "started": time.strftime("%Y-%m-%dT%H:%M:%S%z")}
    (opts.out / "run_meta.json").write_text(json.dumps(meta, indent=2) + "\n")

    # Interleave: every arm and client of one case and run number goes out together, in random order,
    # so a slow hour or a model change hits every arm alike.
    rng = random.Random(0)
    jobs = []
    for rep in range(1, opts.runs + 1):
        for case in cases:
            group = [(case, c, a, rep) for c in clients if [case["id"], c] not in skip for a in arms]
            rng.shuffle(group)
            jobs += group
    # Clients no longer share the terminal's process group, so a hangup or kill must stop them like Ctrl-C does.
    for sig in (signal.SIGHUP, signal.SIGTERM):
        if signal.getsignal(sig) != signal.SIG_IGN:  # keep nohup working
            signal.signal(sig, signal.default_int_handler)
    print(f"{len(jobs)} runs -> {opts.out}", flush=True)
    done = 0
    try:
        pool = concurrent.futures.ThreadPoolExecutor(max_workers=opts.jobs)
        stopping = threading.Event()
        try:
            futures = {pool.submit(run_one, job, opts, bundles, data, stopping): job for job in jobs}
            for future in concurrent.futures.as_completed(futures):
                case, client, arm, rep = futures[future]
                done += 1
                label = f"[{done}/{len(jobs)}] eval-{case['id']} {client} {arm} run-{rep}"
                try:
                    record = future.result()
                except Exception as ex:
                    print(f"{label} RUNNER ERROR {ex!r}", flush=True)
                    continue
                if record is None:
                    print(f"{label} already done", flush=True)
                else:
                    status = (f"ERROR {record['error']}" if record["error"] else f"{len(record['changed_files'])} files changed" if not opts.load_check
                              else "loaded" if record["load_check"] == "loaded" else "not loaded")
                    print(f"{label} {record['seconds']}s {status}", flush=True)
        except KeyboardInterrupt:  # stop queued runs from starting; finished runs are kept, so the same command resumes
            stopping.set()
            print("stopping: waiting for runs in progress to end", flush=True)
            pool.shutdown(wait=True, cancel_futures=True)  # the plugin bundles are deleted below, so in-flight runs must end first
            raise
        pool.shutdown()
        if opts.load_check:  # counted from the folder, so a resumed round reports every run
            records = [json.loads(p.read_text()) for p in sorted(opts.out.glob("eval-*/*/*/run-*/record.json"))]
            for client, arm in sorted({(r["client"], r["arm"]) for r in records}):
                ran = [r for r in records if (r["client"], r["arm"]) == (client, arm) and not r["error"]]
                print(f"{client} {arm}: loaded the skill in {sum(r['load_check'] == 'loaded' for r in ran)} of {len(ran)} runs", flush=True)
    finally:
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    main()
