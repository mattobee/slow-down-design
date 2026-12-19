# Judge calibration

`harness/calibrate.py` checks the LLM judge against human labels. Do this before trusting small differences between arms, and again after changing the judge or its instructions.

```bash
python3 evals/harness/calibrate.py sample <graded iteration>... --out ../slow-down-design-workspace/harness/calibration-1
python3 evals/harness/calibrate.py second ../slow-down-design-workspace/harness/calibration-1 --model claude-opus-5.5 --model-for claude=gpt-6.2-sol
python3 evals/harness/calibrate.py score ../slow-down-design-workspace/harness/calibration-1/key.json labels.json
```

`sample` picks about 100 judge verdicts, half PASS and half FAIL, spread across skills, clients and arms.

`second` has a second judge grade the same runs. Use `--model-for` to give it a different model for any client from its own family, so it never grades its own family's work. It then picks the statements for you to label: every one where the two judges disagree, plus a random sample of the ones where they agree.

`score` weights that sample to stand for all the agreements. It reports how often each judge catches a failure, how often it passes good work, and Cohen's kappa.

The labelling shows you both judges' verdicts, so a human label isn't fully independent of them.

The default judges, `claude-opus-5.5` and `gpt-6.2-sol` for Claude Code's runs, agreed with the human labels on 98% of 100 statements (kappa 0.96). `gemini-4-hydrogen-high`, through Antigravity CLI, agreed on 91% of the 64 statements it graded before its quota ran out (kappa 0.80). All its mistakes were failing good work.
