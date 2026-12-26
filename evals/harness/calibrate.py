#!/usr/bin/env python3
"""Check the LLM judge against human labels.

  calibrate.py sample <graded iteration>... --n 100 --out DIR
      Picks about n judge verdicts, half PASS and half FAIL as far as the runs allow, spread
      across clients, arms and skills, at most --per-run from one run. Writes DIR/items.json
      (what the labeller sees: no client, arm, model or judge verdict) and DIR/key.json (which
      run and verdict each item stands for; keep it out of the labelling page).

  calibrate.py second DIR --model gemini-4-hydrogen-high [--audit 15] [-j 4]
      A second judge, from another model family, grades the same runs. --model-for picks a
      different one for a client's runs, so no judge grades its own family's work. Writes DIR/review.json:
      the statements where the two judges disagree, plus --audit random ones where they agree,
      and DIR/review-items.json, the labelling items cut down to those statements. A human then
      labels only those, and score weights each audited agreement to stand for all agreements.

  calibrate.py score DIR/key.json labels.json
      labels.json maps item id to {"verdicts": {key: "PASS"|"FAIL"}, "notes": {...}}. Treats the
      human label as right and reports how often the judge catches a failure (true negative
      rate on passes as well), Cohen's kappa, a breakdown by client and arm, and every
      disagreement with its note.
"""
import argparse
import json
import random
from concurrent.futures import ThreadPoolExecutor
import sys
from collections import Counter, defaultdict
from pathlib import Path

import grade

MAX_FILE_CHARS = 8000
MAX_ITEM_CHARS = 200_000  # the labelling page stores each item in a document of at most 256 KiB


def judged(iterations):
    """Every judge verdict in the graded iterations, with what is needed to show it."""
    out = []
    for it in iterations:
        meta = json.loads((it / "run_meta.json").read_text())
        for g in sorted(it.glob("eval-*/*/*/run-*/grading.json")):
            grading = json.loads(g.read_text())
            if grading["error"]:
                continue
            record = json.loads((g.parent / "record.json").read_text())
            for i, r in enumerate(grading["assertion_results"]):
                if r["method"].startswith("judge:"):
                    out.append({"run": g.parent, "skill": meta["skill"], "client": record["client"], "arm": record["arm"],
                                "case": record["case"], "index": i, "text": r["text"], "verdict": r["verdict"], "judge": r["method"][6:]})
    return out


def pick(pool, n, per_run, seed):
    """Alternate between the judge's passes and fails, and within each, round-robin over
    (skill, client, arm), taking at most per_run verdicts from any one run."""
    rng = random.Random(seed)
    buckets = defaultdict(lambda: defaultdict(list))
    for v in pool:
        side = "PASS" if v["verdict"] == "PASS" else "FAIL"
        buckets[side][v["skill"], v["client"], v["arm"]].append(v)
    for side in buckets.values():
        for vs in side.values():
            rng.shuffle(vs)
    taken, per = [], Counter()
    order = {side: sorted(b) for side, b in buckets.items()}
    turn = {side: 0 for side in buckets}
    while len(taken) < n and any(any(b.values()) for b in buckets.values()):
        for side in ("FAIL", "PASS"):
            strata = [s for s in order.get(side, []) if buckets[side][s]]
            if not strata or len(taken) >= n:
                continue
            stratum = strata[turn[side] % len(strata)]
            turn[side] += 1
            vs = buckets[side][stratum]
            while vs:
                v = vs.pop()
                if per[v["run"]] < per_run:
                    per[v["run"]] += 1
                    taken.append(v)
                    break
    return taken


def item_for(run_dir, verdicts, n):
    record = json.loads((run_dir / "record.json").read_text())
    case = next(c for c in json.loads((grade.REPO / "evals" / verdicts[0]["skill"] / "evals.json").read_text())["evals"] if c["id"] == record["case"])
    files = []
    cut = lambda t: t if len(t) <= MAX_FILE_CHARS else t[:MAX_FILE_CHARS] + "\n[... cut ...]"
    for f, body, diff in grade.file_changes(record, run_dir / "outputs", grade.fixture_files(verdicts[0]["skill"], case)):
        text = "(deleted)" if body is None else cut(body) + ("" if diff is None else "\n\n--- changes from the original ---\n" + cut(diff))
        files.append({"name": f, "body": text})
    item = {"order": n, "prompt": case["prompt"], "expected": case.get("expected_output", ""),
            "all_assertions": [{"key": f"a{i + 1}", "text": grade.assertion_text(a)} for i, a in enumerate(case["assertions"])],  # later ones refer back to earlier ones
            "steps": [{"type": k, "text": t} for k, t in grade.blind_steps(record)], "files": files,
            "assertions": [{"key": f"a{v['index'] + 1}", "text": v["text"]} for v in sorted(verdicts, key=lambda v: v["index"])]}
    while len(json.dumps(item)) > MAX_ITEM_CHARS and item["files"]:
        item["files"].pop()
    return item


def sample(opts):
    pool = judged(opts.iterations)
    taken = pick(pool, opts.n, opts.per_run, opts.seed)
    by_run = defaultdict(list)
    for v in taken:
        by_run[v["run"]].append(v)
    runs = list(by_run)
    random.Random(opts.seed + 1).shuffle(runs)  # the labeller sees runs in random order
    items, key = [], {}
    for n, run_dir in enumerate(runs, 1):
        item_id = f"r{n:03d}"
        items.append({"id": item_id, **item_for(run_dir, by_run[run_dir], n)})
        key[item_id] = {"run": str(run_dir), **{k: by_run[run_dir][0][k] for k in ("skill", "client", "arm", "case", "judge")},
                        "verdicts": {f"a{v['index'] + 1}": v["verdict"] for v in by_run[run_dir]}}
    opts.out.mkdir(parents=True, exist_ok=True)
    (opts.out / "items.json").write_text(json.dumps(items, indent=1) + "\n")
    (opts.out / "key.json").write_text(json.dumps(key, indent=1) + "\n")
    sides = Counter("PASS" if v["verdict"] == "PASS" else "FAIL" for v in taken)
    print(f"{len(taken)} verdicts from {len(runs)} runs ({sides['PASS']} judge PASS, {sides['FAIL']} judge FAIL) out of {len(pool)} -> {opts.out}")


def second(opts):
    key = json.loads((opts.out / "key.json").read_text())
    items = {i["id"]: i for i in json.loads((opts.out / "items.json").read_text())}
    overrides = dict(m.split("=", 1) for m in opts.model_for)

    for k in key.values():
        if overrides.get(k["client"], opts.model) == k["judge"]:
            raise SystemExit(f"Choose a different second judge for {k['client']}: {k['judge']} was the first judge.")

    def grade_item(item_id):
        k = key[item_id]
        run_dir = Path(k["run"])
        record = json.loads((run_dir / "record.json").read_text())
        case = next(c for c in json.loads((grade.REPO / "evals" / k["skill"] / "evals.json").read_text())["evals"] if c["id"] == record["case"])
        judged = [(i, a) for i, a in enumerate(case["assertions"]) if not (isinstance(a, dict) and "type" in a)]
        model = overrides.get(k["client"], opts.model)
        verdicts = grade.judge_verdicts(case, record, run_dir / "outputs", judged, model, run_dir.parents[3] / "judge-cache", k["skill"])
        return item_id, model, {f"a{i + 1}": ve for (i, _), ve in zip(judged, verdicts)}

    with ThreadPoolExecutor(opts.j) as pool:
        for item_id, model, verdicts in pool.map(grade_item, key):
            key[item_id]["second"] = {a: verdicts.get(a, ("UNKNOWN", ""))[0] for a in key[item_id]["verdicts"]}
            key[item_id]["second_evidence"] = {a: verdicts.get(a, ("", ""))[1] for a in key[item_id]["verdicts"]}
            key[item_id]["second_judge"] = model
    pairs = [(item_id, a) for item_id, k in key.items() for a in k["verdicts"]]
    same = lambda x, y: (x == "PASS") == (y == "PASS")
    disputed = [p for p in pairs if not same(key[p[0]]["verdicts"][p[1]], key[p[0]]["second"][p[1]])]
    agreed = [p for p in pairs if p not in disputed]
    audit = random.Random(opts.seed).sample(agreed, min(opts.audit, len(agreed)))
    review = {"second_judge": sorted({k["second_judge"] for k in key.values()}), "statements": len(pairs), "disputed": [list(p) for p in disputed],
              "agreed": len(agreed), "audit": [list(p) for p in audit]}
    (opts.out / "key.json").write_text(json.dumps(key, indent=1) + "\n")
    (opts.out / "review.json").write_text(json.dumps(review, indent=1) + "\n")
    show = defaultdict(set)
    for item_id, a in disputed + audit:
        show[item_id].add(a)
    def with_judges(i, a):  # the labeller asked to see both judges' verdicts and evidence while labelling
        first = json.loads((Path(key[i]["run"]) / "grading.json").read_text())["assertion_results"][int(a["key"][1:]) - 1]
        return {**a, "judges": [{"verdict": first["verdict"], "evidence": first["evidence"]},
                                {"verdict": key[i]["second"][a["key"]], "evidence": key[i]["second_evidence"][a["key"]]}]}
    cut = [{**items[i], "assertions": [with_judges(i, a) for a in items[i]["assertions"] if a["key"] in show[i]]} for i in sorted(show)]
    (opts.out / "review-items.json").write_text(json.dumps(cut, indent=1) + "\n")
    print(f"judges disagree on {len(disputed)} of {len(pairs)} statements; with {len(audit)} audited agreements, "
          f"{len(disputed) + len(audit)} statements over {len(cut)} runs to label -> {opts.out / 'review-items.json'}")


def kappa(pairs, w=None):
    w = w or [1.0] * len(pairs)
    n = sum(w)
    if not n:
        return None
    agree = sum(x for (h, j), x in zip(pairs, w) if h == j) / n
    hp = sum(x for (h, _), x in zip(pairs, w) if h == "PASS") / n
    jp = sum(x for (_, j), x in zip(pairs, w) if j == "PASS") / n
    chance = hp * jp + (1 - hp) * (1 - jp)
    return None if chance == 1 else (agree - chance) / (1 - chance)


def rates(pairs, w=None):
    """Human label first, judge second. Weights let an audited sample stand for a larger group."""
    w = w or [1.0] * len(pairs)
    share = lambda keep, cond: (sum(x for p, x in zip(pairs, w) if cond(p) and keep(p)) / d) if (d := sum(x for p, x in zip(pairs, w) if cond(p))) else None
    return {"labels": len(pairs), "human_fail": sum(h == "FAIL" for h, _ in pairs), "human_pass": sum(h == "PASS" for h, _ in pairs),
            "catches_failures": share(lambda p: p[1] == "FAIL", lambda p: p[0] == "FAIL"),
            "passes_good_output": share(lambda p: p[1] == "PASS", lambda p: p[0] == "PASS"),
            "agreement": share(lambda p: p[0] == p[1], lambda p: True), "kappa": kappa(pairs, w)}


def score(opts):
    key = json.loads(opts.key.read_text())
    labels = json.loads(opts.labels.read_text())
    review_path = opts.key.parent / "review.json"
    review = json.loads(review_path.read_text()) if review_path.exists() else None
    if review:  # only disputes and an audit of agreements were labelled; each audited agreement stands for agreed / audited
        weight = {tuple(p): 1.0 for p in review["disputed"]}
        weight.update({tuple(p): review["agreed"] / len(review["audit"]) for p in review["audit"]})
    judges = ["verdicts"] + (["second"] if review else [])
    out = {"labelled": 0, "of": sum(len(k["verdicts"]) for k in key.values()), "judges": {}}
    for field in judges:
        pairs, w, groups, disagree = [], [], defaultdict(lambda: ([], [])), []
        for item_id, k in key.items():
            human = (labels.get(item_id) or {}).get("verdicts", {})
            notes = (labels.get(item_id) or {}).get("notes", {})
            for akey, judge_verdict in k[field].items():
                h = human.get(akey)
                x = weight.get((item_id, akey)) if review else 1.0
                if h not in ("PASS", "FAIL") or not x:
                    continue
                j = "PASS" if judge_verdict == "PASS" else "FAIL"
                pairs.append((h, j)); w.append(x)
                for g in (k["skill"], k["client"], k["arm"]):
                    groups[g][0].append((h, j)); groups[g][1].append(x)
                if h != j:
                    disagree.append({"item": item_id, "assertion": akey, "human": h, "judge": judge_verdict, "note": notes.get(akey, ""),
                                     **{x: k[x] for x in ("skill", "client", "arm", "case", "run")}})
        if not pairs:
            sys.exit("no labels yet")
        name = " / ".join(sorted({k["judge" if field == "verdicts" else "second_judge"] for k in key.values()}))
        out["labelled"] = len(pairs)
        out["judges"][name] = {"overall": rates(pairs, w), "groups": {g: rates(*v) for g, v in sorted(groups.items())}, "disagreements": disagree}
    if review:
        out["note"] = (f"Judges agreed on {review['agreed']} of {review['statements']}; humans labelled all {len(review['disputed'])} disputes "
                       f"and {len(review['audit'])} audited agreements, weighted to stand for the rest. Rates estimate the full sample. "
                       "The labeller saw both judges' verdicts, so agreement with them is likely overstated.")
    print(json.dumps(out, indent=1))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("sample")
    s.add_argument("iterations", type=Path, nargs="+")
    s.add_argument("--n", type=int, default=100)
    s.add_argument("--per-run", type=int, default=3)
    s.add_argument("--seed", type=int, default=0)
    s.add_argument("--out", type=Path, required=True)
    t = sub.add_parser("second")
    t.add_argument("out", type=Path)
    t.add_argument("--model", required=True)
    t.add_argument("--model-for", action="append", default=[], metavar="CLIENT=MODEL")
    t.add_argument("--audit", type=int, default=15)
    t.add_argument("--seed", type=int, default=0)
    t.add_argument("-j", type=int, default=4)
    c = sub.add_parser("score")
    c.add_argument("key", type=Path)
    c.add_argument("labels", type=Path)
    opts = ap.parse_args()
    {"sample": sample, "second": second, "score": score}[opts.cmd](opts)


if __name__ == "__main__":
    main()
