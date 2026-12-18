# critique-design: iteration-2

Commit `88cc4bf`, started 2026-12-18T19:28:29+0000. 3 runs per case and arm, 1 cases. Judge: mai-code-2.

## claude (claude-sonnet-5-5)

| Arm | Runs | Pass rate | Cases with every run perfect | Skill loaded | Time | Tokens |
| --- | --- | --- | --- | --- | --- | --- |
| none | 3 | 100% ± 0% | 1 of 1 | 0% | 19s | 21,634 |
| skill | 3 | 100% ± 0% | 1 of 1 | 100% | 23s | 34,689 |

| Comparison | Cases | Mean difference | 95% interval | Better / worse / same |
| --- | --- | --- | --- | --- |
| skill vs none | 1 | +0 points | - | 0 / 0 / 1 |

<details><summary>Per case</summary>

| Case | none | skill |
| --- | --- | --- |
| 6 | 100% | 100% |

</details>

## codex (default)

| Arm | Runs | Pass rate | Cases with every run perfect | Skill loaded | Time | Tokens |
| --- | --- | --- | --- | --- | --- | --- |
| none | 3 | 87% ± 12% | 0 of 1 | 0% | 26s | 29,658 |
| skill | 3 | 93% ± 12% | 0 of 1 | 100% | 21s | 41,419 |

| Comparison | Cases | Mean difference | 95% interval | Better / worse / same |
| --- | --- | --- | --- | --- |
| skill vs none | 1 | +7 points | - | 1 / 0 / 0 |

<details><summary>Per case</summary>

| Case | none | skill |
| --- | --- | --- |
| 6 | 87% | 93% |

</details>

## copilot (gpt-6.2-sol)

| Arm | Runs | Pass rate | Cases with every run perfect | Skill loaded | Time | Tokens |
| --- | --- | --- | --- | --- | --- | --- |
| none | 3 | 100% ± 0% | 1 of 1 | 0% | 14s | - |
| skill | 3 | 100% ± 0% | 1 of 1 | 100% | 16s | - |

| Comparison | Cases | Mean difference | 95% interval | Better / worse / same |
| --- | --- | --- | --- | --- |
| skill vs none | 1 | +0 points | - | 0 / 0 / 1 |

<details><summary>Per case</summary>

| Case | none | skill |
| --- | --- | --- |
| 6 | 100% | 100% |

</details>

## pi (gpt-6.2-sol)

| Arm | Runs | Pass rate | Cases with every run perfect | Skill loaded | Time | Tokens |
| --- | --- | --- | --- | --- | --- | --- |
| none | 3 | 93% ± 12% | 0 of 1 | 0% | 12s | 4,374 |
| skill | 3 | 100% ± 0% | 1 of 1 | 100% | 14s | 14,904 |

| Comparison | Cases | Mean difference | 95% interval | Better / worse / same |
| --- | --- | --- | --- | --- |
| skill vs none | 1 | +7 points | - | 1 / 0 / 0 |

<details><summary>Per case</summary>

| Case | none | skill |
| --- | --- | --- |
| 6 | 93% | 100% |

</details>

## Assertions that did not tell the arms apart

- Case 6, assertion 1: passed in every run of every arm
- Case 6, assertion 3: passed in every run of every arm
- Case 6, assertion 4: passed in every run of every arm
- Case 6, assertion 5: passed in every run of every arm

## What this cannot show

- Pass rates depend on the assertions and on the judge. Check the judge against human grades before trusting small differences.
- Each client used one model. Other models may behave differently.
- With few cases the interval is wide. A difference whose interval includes 0 is not established.
