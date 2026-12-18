# critique-design: iteration-1

Commit `6cf1a7f`, started 2026-12-17T23:25:54+0000. 3 runs per case and arm, 1 cases. Judge: mai-code-2.

## claude (claude-sonnet-5-5)

| Arm | Runs | Pass rate | Cases with every run perfect | Skill loaded | Time | Tokens |
| --- | --- | --- | --- | --- | --- | --- |
| none | 3 | 100% ± 0% | 1 of 1 | 0% | 14s | 23,769 |
| skill | 3 | 100% ± 0% | 1 of 1 | 100% | 15s | 27,705 |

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
| none | 3 | 93% ± 12% | 0 of 1 | 0% | 27s | 25,436 |
| skill | 3 | 93% ± 12% | 0 of 1 | 100% | 27s | 41,349 |

| Comparison | Cases | Mean difference | 95% interval | Better / worse / same |
| --- | --- | --- | --- | --- |
| skill vs none | 1 | +0 points | - | 0 / 0 / 1 |

<details><summary>Per case</summary>

| Case | none | skill |
| --- | --- | --- |
| 6 | 93% | 93% |

</details>

## copilot (gpt-6.2-sol)

| Arm | Runs | Pass rate | Cases with every run perfect | Skill loaded | Time | Tokens |
| --- | --- | --- | --- | --- | --- | --- |
| none | 3 | 100% ± 0% | 1 of 1 | 0% | 17s | - |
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
| none | 3 | 100% ± 0% | 1 of 1 | 0% | 13s | 5,198 |
| skill | 3 | 87% ± 12% | 0 of 1 | 100% | 14s | 14,773 |

| Comparison | Cases | Mean difference | 95% interval | Better / worse / same |
| --- | --- | --- | --- | --- |
| skill vs none | 1 | -13 points | - | 0 / 1 / 0 |

<details><summary>Per case</summary>

| Case | none | skill |
| --- | --- | --- |
| 6 | 100% | 87% |

</details>

## Assertions that did not tell the arms apart

- Case 6, assertion 1: passed in every run of every arm
- Case 6, assertion 3: passed in every run of every arm
- Case 6, assertion 5: passed in every run of every arm

## What this cannot show

- Pass rates depend on the assertions and on the judge. Check the judge against human grades before trusting small differences.
- Each client used one model. Other models may behave differently.
- With few cases the interval is wide. A difference whose interval includes 0 is not established.
