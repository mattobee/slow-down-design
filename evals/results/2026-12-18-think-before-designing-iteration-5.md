# think-before-designing: iteration-5

Commit `88cc4bf`, started 2026-12-18T19:28:29+0000. 3 runs per case and arm, 1 cases. Judge: mai-code-2.

## claude (claude-sonnet-5-5)

| Arm | Runs | Pass rate | Cases with every run perfect | Skill loaded | Time | Tokens |
| --- | --- | --- | --- | --- | --- | --- |
| none | 3 | 75% ± 0% | 0 of 1 | 0% | 17s | 39,591 |
| skill | 3 | 75% ± 0% | 0 of 1 | 0% | 22s | 53,252 |

| Comparison | Cases | Mean difference | 95% interval | Better / worse / same |
| --- | --- | --- | --- | --- |
| skill vs none | 1 | +0 points | - | 0 / 0 / 1 |

<details><summary>Per case</summary>

| Case | none | skill |
| --- | --- | --- |
| 36 | 75% | 75% |

</details>

## codex (default)

| Arm | Runs | Pass rate | Cases with every run perfect | Skill loaded | Time | Tokens |
| --- | --- | --- | --- | --- | --- | --- |
| none | 3 | 50% ± 0% | 0 of 1 | 0% | 54s | 92,656 |
| skill | 3 | 58% ± 14% | 0 of 1 | 33% | 97s | 185,972 |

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
| none | 3 | 50% ± 0% | 0 of 1 | 0% | 26s | - |
| skill | 3 | 83% ± 14% | 0 of 1 | 100% | 60s | - |

| Comparison | Cases | Mean difference | 95% interval | Better / worse / same |
| --- | --- | --- | --- | --- |
| skill vs none | 1 | +33 points | - | 1 / 0 / 0 |

<details><summary>Per case</summary>

| Case | none | skill |
| --- | --- | --- |
| 36 | 50% | 83% |

</details>

## pi (gpt-6.2-sol)

| Arm | Runs | Pass rate | Cases with every run perfect | Skill loaded | Time | Tokens |
| --- | --- | --- | --- | --- | --- | --- |
| none | 3 | 50% ± 0% | 0 of 1 | 0% | 23s | 16,089 |
| skill | 3 | 83% ± 14% | 0 of 1 | 100% | 45s | 50,484 |

| Comparison | Cases | Mean difference | 95% interval | Better / worse / same |
| --- | --- | --- | --- | --- |
| skill vs none | 1 | +33 points | - | 1 / 0 / 0 |

<details><summary>Per case</summary>

| Case | none | skill |
| --- | --- | --- |
| 36 | 50% | 83% |

</details>

## Assertions that did not tell the arms apart

- Case 36, assertion 1: passed in every run of every arm
- Case 36, assertion 3: passed in every run of every arm

## What this cannot show

- Pass rates depend on the assertions and on the judge. Check the judge against human grades before trusting small differences.
- Each client used one model. Other models may behave differently.
- With few cases the interval is wide. A difference whose interval includes 0 is not established.
