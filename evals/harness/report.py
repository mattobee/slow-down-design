#!/usr/bin/env python3
"""Summarise a graded iteration: per-client scores for each arm, paired comparisons, and which
assertions tell the arms apart. Writes benchmark.json and report.md into the iteration folder.

Numbers are reported per client and never pooled across clients. A comparison between two arms
pairs them case by case, so a hard case counts against both. The 95% interval comes from
resampling cases (bootstrap), because runs and assertions within one case are not independent.

Usage:
  evals/harness/report.py <iteration folder> [--publish]
"""
import argparse
import json
import random
import statistics
import time
from collections import defaultdict
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
COMPARISONS = [("skill", "none"), ("skill", "control"), ("skill", "previous"), ("control", "none")]


def missing_row(case, client, arm, run, error):
    return {"case": case, "client": client, "arm": arm, "run": run, "model": None, "error": error, "loaded": None,
            "seconds": None, "tokens": None, "pass_rate": None, "unknown": 0, "results": []}


def load_rows(iteration, meta):
    """One row per run the iteration should have, so runs that failed, stopped or were never graded are reported."""
    rows = []
    for case in meta["cases"]:
        for client in meta["clients"]:
            if [case, client] in meta.get("skipped", []):  # the client cannot run this case
                continue
            for arm in meta["arms"]:
                for run in range(1, meta["runs"] + 1):
                    d = iteration / f"eval-{case}" / client / arm / f"run-{run}"
                    if not (d / "record.json").exists():
                        rows.append(missing_row(case, client, arm, run, "no result: the run failed to start or was stopped"))
                    elif not (d / "grading.json").exists():
                        rows.append(missing_row(case, client, arm, run, "not graded"))
                    elif (d / "grading.json").stat().st_mtime < (d / "record.json").stat().st_mtime:
                        rows.append(missing_row(case, client, arm, run, "graded before the run was redone: grade it again"))
                    else:
                        rows.append(load_row(d))
    return rows


def load_row(run_dir):
    record = json.loads((run_dir / "record.json").read_text())
    grading = json.loads((run_dir / "grading.json").read_text())
    usage = record["usage"]
    return {"case": record["case"], "client": record["client"], "arm": record["arm"], "run": record["run"],
            "model": record.get("model") or record.get("requested_model"), "error": grading["error"],
            "loaded": grading["skill_loaded"], "seconds": record["seconds"],
            "tokens": (usage.get("tokens_in") or 0) + (usage.get("tokens_out") or 0) if "tokens_in" in usage else None,
            "pass_rate": grading["summary"]["pass_rate"] if grading["summary"] else None,
            "unknown": grading["summary"]["unknown"] if grading["summary"] else 0,
            "results": [r["passed"] for r in grading["assertion_results"]]}


def mean(xs):
    return statistics.fmean(xs) if xs else None


def sd(xs):
    return statistics.stdev(xs) if len(xs) > 1 else 0.0


def bootstrap_ci(diffs, n=10000, seed=0):
    if len(diffs) < 2:
        return None
    rng = random.Random(seed)
    means = sorted(statistics.fmean(rng.choices(diffs, k=len(diffs))) for _ in range(n))
    return means[int(0.025 * n)], means[int(0.975 * n) - 1]


def pct(x):
    return "-" if x is None else f"{x * 100:.0f}%"


def summarise(rows):
    ok = [r for r in rows if not r["error"]]
    by = defaultdict(list)  # (client, arm, case) -> rows
    for r in ok:
        by[r["client"], r["arm"], r["case"]].append(r)
    clients = sorted({r["client"] for r in rows})
    arms = [a for a in ("none", "control", "previous", "skill") if any(r["arm"] == a for r in rows)]
    cases = sorted({r["case"] for r in rows})
    out = {"clients": {}, "errors": [{k: r[k] for k in ("case", "client", "arm", "run", "error")} for r in rows if r["error"]]}
    for client in clients:
        c = {"model": next((r["model"] for r in rows if r["client"] == client and r["model"]), None), "arms": {}, "comparisons": [], "cases": {}}
        for arm in arms:
            runs = [r for r in ok if r["client"] == client and r["arm"] == arm]
            if not runs:
                continue
            case_means = [mean([r["pass_rate"] for r in by[client, arm, k]]) for k in cases if by[client, arm, k]]
            c["arms"][arm] = {"runs": len(runs), "pass_rate": {"mean": mean([r["pass_rate"] for r in runs]), "stddev": sd([r["pass_rate"] for r in runs])},
                              "case_mean": mean(case_means),
                              "all_runs_perfect": sum(all(r["pass_rate"] == 1 for r in by[client, arm, k]) for k in cases if by[client, arm, k]),
                              "cases": sum(1 for k in cases if by[client, arm, k]),
                              "skill_loaded": mean([float(r["loaded"]) for r in runs]),
                              "time_seconds": {"mean": mean([r["seconds"] for r in runs]), "stddev": sd([r["seconds"] for r in runs])},
                              "tokens": {"mean": mean([r["tokens"] for r in runs if r["tokens"] is not None]), "stddev": sd([r["tokens"] for r in runs if r["tokens"] is not None])},
                              "unknown_verdicts": sum(r["unknown"] for r in runs)}
        for a, b in COMPARISONS:
            if a not in c["arms"] or b not in c["arms"]:
                continue
            diffs = [mean([r["pass_rate"] for r in by[client, a, k]]) - mean([r["pass_rate"] for r in by[client, b, k]])
                     for k in cases if by[client, a, k] and by[client, b, k]]
            if not diffs:  # no case where both arms have a finished run
                continue
            c["comparisons"].append({"arms": [a, b], "cases": len(diffs), "mean_diff": mean(diffs), "ci95": bootstrap_ci(diffs),
                                     "better": sum(d > 0 for d in diffs), "worse": sum(d < 0 for d in diffs), "same": sum(d == 0 for d in diffs)})
        for k in cases:
            c["cases"][k] = {arm: mean([r["pass_rate"] for r in by[client, arm, k]]) for arm in arms if by[client, arm, k]}
        out["clients"][client] = c
    # Assertions that pass, or fail, in every run of every arm tell the arms nothing.
    per = defaultdict(lambda: defaultdict(list))  # (case, index) -> arm -> passes
    for r in ok:
        for i, passed in enumerate(r["results"]):
            per[r["case"], i][r["arm"]].append(passed)
    flat = []
    for (k, i), arm_results in sorted(per.items()):
        rates = {arm: mean([float(p) for p in v]) for arm, v in arm_results.items()}
        if len(rates) > 1 and all(v == 1 for v in rates.values()):
            flat.append({"case": k, "assertion": i + 1, "always": "pass"})
        elif len(rates) > 1 and all(v == 0 for v in rates.values()):
            flat.append({"case": k, "assertion": i + 1, "always": "fail"})
    out["non_discriminating"] = flat
    return out


def markdown(meta, summary, rows):
    lines = [f"# {meta['skill']}: {Path(meta.get('iteration', '')).name or 'eval run'}", "",
             f"Commit `{meta['commit']}`{' with uncommitted changes' if meta['dirty'] else ''}, started {meta['started']}. "
             f"{meta['runs']} runs per case and arm, {len(meta['cases'])} cases. Judge: {meta.get('judge_model', 'see grading.json')}.", ""]
    for client, c in summary["clients"].items():
        lines += [f"## {client} ({c['model']})", "", "| Arm | Runs | Pass rate | Cases with every run perfect | Skill loaded | Time | Tokens |", "| --- | --- | --- | --- | --- | --- | --- |"]
        for arm, a in c["arms"].items():
            lines.append(f"| {arm} | {a['runs']} | {pct(a['pass_rate']['mean'])} ± {pct(a['pass_rate']['stddev'])} | {a['all_runs_perfect']} of {a['cases']} | "
                         f"{pct(a['skill_loaded'])} | {a['time_seconds']['mean']:.0f}s | {'-' if a['tokens']['mean'] is None else format(a['tokens']['mean'], ',.0f')} |")
        if c["comparisons"]:
            lines += ["", "| Comparison | Cases | Mean difference | 95% interval | Better / worse / same |", "| --- | --- | --- | --- | --- |"]
            for comp in c["comparisons"]:
                ci = comp["ci95"]
                lines.append(f"| {comp['arms'][0]} vs {comp['arms'][1]} | {comp['cases']} | {comp['mean_diff'] * 100:+.0f} points | "
                             f"{'-' if not ci else f'{ci[0] * 100:+.0f} to {ci[1] * 100:+.0f}'} | {comp['better']} / {comp['worse']} / {comp['same']} |")
        lines += ["", "<details><summary>Per case</summary>", "", "| Case | " + " | ".join(c["arms"]) + " |", "| --- |" + " --- |" * len(c["arms"])]
        for k, v in c["cases"].items():
            lines.append(f"| {k} | " + " | ".join(pct(v.get(arm)) for arm in c["arms"]) + " |")
        lines += ["", "</details>", ""]
    if summary["non_discriminating"]:
        lines += ["## Assertions that did not tell the arms apart", ""]
        lines += [f"- Case {f['case']}, assertion {f['assertion']}: {f['always']}ed in every run of every arm" for f in summary["non_discriminating"]]
        lines.append("")
    if summary["errors"]:
        lines += ["## Runs left out", "", f"{len(summary['errors'])} runs errored and are not in the numbers above:", ""]
        lines += [f"- eval-{e['case']} {e['client']} {e['arm']} run-{e['run']}: {e['error']}" for e in summary["errors"]]
        lines.append("")
    lines += ["## What this cannot show", "",
              "- Pass rates depend on the assertions and on the judge. Check the judge against human grades before trusting small differences.",
              "- Each client used one model. Other models may behave differently.",
              "- With few cases the interval is wide. A difference whose interval includes 0 is not established.", ""]
    return "\n".join(lines)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("iteration", type=Path)
    ap.add_argument("--publish", action="store_true", help="also copy report.md and the graded rows into evals/results/")
    opts = ap.parse_args()
    meta = json.loads((opts.iteration / "run_meta.json").read_text())
    meta.pop("pinned_cases", None)  # keep private prompts and fixture contents out of published results
    meta.pop("control_instruction", None)
    meta["iteration"] = opts.iteration.name  # a full path would publish the local home folder
    judge = {r.get("method") for g in opts.iteration.glob("eval-*/*/*/run-*/grading.json") for r in json.loads(g.read_text())["assertion_results"]}
    meta["judge_model"] = ", ".join(sorted(m.split(":", 1)[1] for m in judge if m and m.startswith("judge:"))) or "none"
    rows = load_rows(opts.iteration, meta)
    summary = summarise(rows)
    (opts.iteration / "benchmark.json").write_text(json.dumps({"meta": meta, **summary}, indent=2) + "\n")
    report = markdown(meta, summary, rows)
    (opts.iteration / "report.md").write_text(report)
    print(report)
    if opts.publish:
        name = f"{time.strftime('%Y-%m-%d')}-{meta['skill']}-{opts.iteration.name}"
        results = REPO / "evals" / "results"
        (results / "data").mkdir(parents=True, exist_ok=True)
        (results / f"{name}.md").write_text(report)
        (results / "data" / f"{name}.json").write_text(json.dumps({"meta": meta, "summary": summary, "rows": rows}, indent=2) + "\n")
        print(f"published evals/results/{name}.md")


if __name__ == "__main__":
    main()
