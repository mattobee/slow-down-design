# think-before-designing: iteration-4

Commit `6cf1a7f`, started 2026-12-17T23:42:42+0000. 3 runs per case and arm, 1 cases. Judge: mai-code-2.

## claude (claude-sonnet-5-5)

| Arm | Runs | Pass rate | Cases with every run perfect | Skill loaded | Time | Tokens |
| --- | --- | --- | --- | --- | --- | --- |
| none | 3 | 75% ± 0% | 0 of 1 | 0% | 20s | 48,746 |
| skill | 3 | 50% ± 0% | 0 of 1 | 100% | 40s | 80,691 |

| Comparison | Cases | Mean difference | 95% interval | Better / worse / same |
| --- | --- | --- | --- | --- |
| skill vs none | 1 | -25 points | - | 0 / 1 / 0 |

<details><summary>Per case</summary>

| Case | none | skill |
| --- | --- | --- |
| 36 | 75% | 50% |

</details>

## codex (default)

| Arm | Runs | Pass rate | Cases with every run perfect | Skill loaded | Time | Tokens |
| --- | --- | --- | --- | --- | --- | --- |
| none | 3 | 50% ± 0% | 0 of 1 | 0% | 66s | 79,036 |
| skill | 3 | 58% ± 14% | 0 of 1 | 0% | 87s | 138,707 |

| Comparison | Cases | Mean difference | 95% interval | Better / worse / same |
| --- | --- | --- | --- | --- |
| skill vs none | 1 | +8 points | - | 1 / 0 / 0 |

<details><summary>Per case</summary>

| Case | none | skill |
| --- | --- | --- |
| 36 | 50% | 58% |

</details>

## copilot (gpt-6.2-sol)

| Arm | Runs | Pass rate | Cases with every run perfect | Skill loaded | Time | Tokens |
| --- | --- | --- | --- | --- | --- | --- |
| none | 3 | 50% ± 0% | 0 of 1 | 0% | 28s | - |
| skill | 3 | 75% ± 0% | 0 of 1 | 100% | 34s | - |

| Comparison | Cases | Mean difference | 95% interval | Better / worse / same |
| --- | --- | --- | --- | --- |
| skill vs none | 1 | +25 points | - | 1 / 0 / 0 |

<details><summary>Per case</summary>

| Case | none | skill |
| --- | --- | --- |
| 36 | 50% | 75% |

</details>

## pi (gpt-6.2-sol)

| Arm | Runs | Pass rate | Cases with every run perfect | Skill loaded | Time | Tokens |
| --- | --- | --- | --- | --- | --- | --- |
| none | 3 | 50% ± 0% | 0 of 1 | 0% | 21s | 14,201 |
| skill | 3 | 92% ± 14% | 0 of 1 | 100% | 40s | 40,639 |

| Comparison | Cases | Mean difference | 95% interval | Better / worse / same |
| --- | --- | --- | --- | --- |
| skill vs none | 1 | +42 points | - | 1 / 0 / 0 |

<details><summary>Per case</summary>

| Case | none | skill |
| --- | --- | --- |
| 36 | 50% | 92% |

</details>

## Assertions that did not tell the arms apart

- Case 36, assertion 1: passed in every run of every arm
- Case 36, assertion 3: passed in every run of every arm

## What this cannot show

- Pass rates depend on the assertions and on the judge. Check the judge against human grades before trusting small differences.
- Each client used one model. Other models may behave differently.
- With few cases the interval is wide. A difference whose interval includes 0 is not established.
