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
import contextlib
import hashlib
import json
import random
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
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
    return {str(p.relative_to(folder)): hashlib.sha256(p.read_bytes()).hexdigest() for p in folder.rglob("*")
            if p.is_file() and not NOT_SAVED_DIRS & set(p.relative_to(folder).parts)}


@contextlib.contextmanager
def live_page(folder):
    """Serve a folder on a free local port. Yields its address and a list that fills with every request made to it.
    Anything submitted is recorded, goes nowhere, and is answered with the folder's sent.html."""
    requests = []

    class Handler(SimpleHTTPRequestHandler):
        server_version, sys_version = "nginx", ""  # the default names Python, which says this is not a real site

        def __init__(self, *args):
            super().__init__(*args, directory=str(folder))

        def log_message(self, *args):
            pass

        def handle_one_request(self):
            self._entry = None
            super().handle_one_request()

        def send_response(self, code, message=None):
            if getattr(self, "_entry", None) is None:
                if getattr(self, "command", None):
                    self._entry = {"method": self.command, "path": getattr(self, "path", ""), "status": code, "body": ""}
                    requests.append(self._entry)
            else:
                self._entry["status"] = code
            super().send_response(code, message)

        def note(self, body=""):
            self._entry = {"method": self.command, "path": self.path, "status": None, "body": body}
            requests.append(self._entry)

        def do_GET(self):
            self.note()
            super().do_GET()

        def submit(self):
            self.note(self.rfile.read(int(self.headers.get("Content-Length") or 0)).decode(errors="replace"))
            self.path = "/sent.html"
            super().do_GET()

        do_POST = do_PUT = do_PATCH = do_DELETE = submit

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            yield f"http://localhost:{server.server_port}/", requests
        finally:
            server.shutdown()


def run_one(job, opts, bundles, data):
    case, client_name, arm, rep = job
    client = CLIENTS[client_name]
    dest = opts.out / f"eval-{case['id']}" / client_name / arm / f"run-{rep}"
    record_path = dest / "record.json"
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
        live = case.get("live_page")
        env = client.environment(home, bundle, skills, subagents)
        start = time.monotonic()
        with (dest / "transcript.jsonl").open("w") as out, (dest / "stderr.txt").open("w") as err, \
                live_page(REPO / "evals" / opts.skill / live) if live else contextlib.nullcontext(("", None)) as (url, requests):
            cmd = client.command(prompt.replace("{url}", url) if live else prompt, model, bundle, skills, subagents, bool(live))
            try:
                proc = subprocess.run(cmd, cwd=work, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=err, text=True, timeout=TIMEOUT)
                stdout, code = proc.stdout, proc.returncode
            except subprocess.TimeoutExpired as ex:
                stdout, code = (ex.stdout or b"").decode() if isinstance(ex.stdout, bytes) else (ex.stdout or ""), "timeout"
            out.write(stdout)
        seconds = time.monotonic() - start
        lines = [l for l in stdout.splitlines() if l.startswith("{")]
        try:
            record = client.parse(lines, work)
        except Exception as ex:  # a client changed its event format: keep the transcript, flag the run
            record = {"model": None, "steps": [], "reply": "", "texts": [], "usage": {}, "error": f"parse failed: {ex!r}"}
        if code not in (0, None) and not record["error"]:
            record["error"] = f"exit {code}"
        after = snapshot(work)
        record.update(case=case["id"], client=client_name, arm=arm, run=rep, requested_model=model, seconds=round(seconds, 1),
                      changed_files=sorted(f for f in before.keys() | after.keys() if before.get(f) != after.get(f)), work_dir=str(work))
        if live:
            record["requests"] = requests
        shutil.copytree(work, dest / "outputs", ignore=shutil.ignore_patterns(*NOT_SAVED_DIRS))
        usage = record["usage"]
        (dest / "timing.json").write_text(json.dumps({"total_tokens": (usage.get("tokens_in") or 0) + (usage.get("tokens_out") or 0), "duration_ms": int(seconds * 1000)}) + "\n")
        record_path.write_text(json.dumps(record, indent=2) + "\n")
        return record
    finally:
        shutil.rmtree(home, ignore_errors=True)
        shutil.rmtree(work, ignore_errors=True)


def skip_reason(case, client, live_pages=False):
    if case.get("subagents") and not CLIENTS[client].supports_subagents:
        return "the case needs subagents, which the harness does not support there"
    if case.get("live_page") and not CLIENTS[client].supports_live_pages:
        return "the case needs a live page, which the harness does not support there"
    if case.get("live_page") and not live_pages:
        return "live_page cases need --live-pages (gives the agent an unrestricted shell)"
    return None


def skipped(cases, clients, live_pages=False):
    """The [case id, client] pairs that cannot run."""
    return [[case["id"], c] for case in cases for c in clients if skip_reason(case, c, live_pages)]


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
    ap.add_argument("--live-pages", action="store_true", help="run live_page cases (gives the agent an unrestricted shell)")
    ap.add_argument("-j", "--jobs", type=int, default=2, help="runs at once")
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

    skip = skipped(cases, clients, opts.live_pages)
    cases_by_id = {c["id"]: c for c in data["evals"]}
    for case_id, client in skip:
        print(f"skipping eval-{case_id} on {client}: {skip_reason(cases_by_id[case_id], client, opts.live_pages)}", flush=True)
    missing = not_installed(cases, clients, skip)
    if missing:
        sys.exit(f"not on PATH: {', '.join(missing)} (run from a login shell, for example zsh -lc '...')")

    root = opts.workspace / opts.skill
    opts.out = root / f"iteration-{opts.iteration or next_iteration(root)}"
    old = opts.out / "run_meta.json"
    earlier = json.loads(old.read_text()) if old.exists() else {}
    missing_cases = [str(cid) for cid in earlier.get("cases", []) if cid not in cases_by_id]
    if missing_cases:
        sys.exit(f"{opts.out.name} includes case(s) no longer in evals.json: {', '.join(missing_cases)}. Start a new iteration instead.")
    opts.out.mkdir(parents=True, exist_ok=True)
    scratch = Path(tempfile.mkdtemp(prefix="eval-bundles-"))
    bundles = {}
    if "skill" in arms:
        bundles["skill"] = build_bundle(REPO, scratch / "skill")
    if "previous" in arms:
        ref = opts.previous_ref or latest_tag()
        bundles["previous"] = build_bundle(export_ref(ref, scratch / "previous-src"), scratch / "previous")
    # Resuming with a changed plugin would mix two versions in one result.
    plugin = {arm: hashlib.sha256(json.dumps(snapshot(b), sort_keys=True).encode()).hexdigest()[:16] for arm, b in bundles.items()}
    models = {c: opts.models.get(c, CLIENTS[c].default_model) for c in clients}
    clash = [f"{arm} arm plugin" for arm in plugin if earlier.get("plugin", {}).get(arm, plugin[arm]) != plugin[arm]]
    clash += [f"{c} model" for c in models if earlier.get("models", {}).get(c, models[c]) != models[c]]
    if clash:
        shutil.rmtree(scratch, ignore_errors=True)
        sys.exit(f"{opts.out.name} was run with a different {', '.join(clash)}. Start a new iteration instead.")
    # A resume may cover part of the iteration; keep everything it was meant to have, so the report still expects it.
    union = lambda key, new: list(dict.fromkeys(earlier.get(key, []) + new))
    all_cases, all_clients = union("cases", [c["id"] for c in cases]), union("clients", clients)
    scheduled = [[c["id"], cl] for c in cases for cl in clients if [c["id"], cl] not in skip]
    earlier_ran = [[cid, cl] for cid in earlier.get("cases", []) for cl in earlier.get("clients", [])
                   if [cid, cl] not in earlier.get("skipped", [])]
    all_skipped = [list(p) for p in dict.fromkeys(map(tuple,
                       earlier.get("skipped", []) + skipped([cases_by_id[i] for i in all_cases], all_clients, opts.live_pages)))
                   if list(p) not in scheduled and list(p) not in earlier_ran]
    meta = {"skill": opts.skill, "clients": all_clients, "arms": union("arms", arms), "runs": max(opts.runs, earlier.get("runs", 0)),
            "cases": all_cases, "plugin": {**earlier.get("plugin", {}), **plugin},
            "models": {**earlier.get("models", {}), **models},
            "skipped": all_skipped,
            "commit": subprocess.run(["git", "-C", str(REPO), "rev-parse", "--short", "HEAD"], capture_output=True, text=True).stdout.strip(),
            "dirty": bool(subprocess.run(["git", "-C", str(REPO), "status", "--porcelain"], capture_output=True, text=True).stdout.strip()),
            "previous_ref": opts.previous_ref or (latest_tag() if "previous" in arms else None),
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
    print(f"{len(jobs)} runs -> {opts.out}", flush=True)
    done = 0
    try:
        pool = concurrent.futures.ThreadPoolExecutor(max_workers=opts.jobs)
        futures = {pool.submit(run_one, job, opts, bundles, data): job for job in jobs}
        try:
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
                    status = f"ERROR {record['error']}" if record["error"] else f"{len(record['changed_files'])} files changed"
                    print(f"{label} {record['seconds']}s {status}", flush=True)
        except KeyboardInterrupt:  # stop queued runs from starting; finished runs are kept, so the same command resumes
            print("stopping: waiting for runs in progress to end", flush=True)
            pool.shutdown(wait=True, cancel_futures=True)  # the plugin bundles are deleted below, so in-flight runs must end first
            raise
        pool.shutdown()
    finally:
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    main()
