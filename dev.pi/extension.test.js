import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import slowDesign, { QUESTION_TOOL, REMINDER, completeArgs, isOn, parseArg } from "./extension.js";

function fakePi(existingTools = []) {
  const pi = { commands: {}, handlers: {}, entries: [], tools: {} };
  for (const tool of existingTools) pi.tools[tool.name] = tool;
  pi.registerCommand = (name, spec) => (pi.commands[name] = spec);
  pi.registerTool = (spec) => (pi.tools[spec.name] = spec);
  pi.getAllTools = () => Object.values(pi.tools);
  pi.on = (event, fn) => (pi.handlers[event] = fn);
  pi.appendEntry = (customType, data) => pi.entries.push({ type: "custom", customType, data });
  slowDesign(pi);
  return pi;
}

test("parses wait and auto, and the old on and off", () => {
  assert.equal(parseArg(" Wait "), "wait");
  assert.equal(parseArg("auto"), "auto");
  assert.equal(parseArg("wait wait"), "wait");
  assert.equal(parseArg("on"), "wait");
  assert.equal(parseArg("off"), "auto");
  assert.equal(parseArg("once"), null);
  assert.equal(parseArg(""), null);
  assert.equal(parseArg("constructor"), null);
  assert.equal(parseArg("__proto__"), null);
});

test("completes wait and auto", () => {
  assert.deepEqual(completeArgs("").map((c) => c.value), ["wait", "auto"]);
  assert.deepEqual(completeArgs("a").map((c) => c.value), ["auto"]);
  assert.equal(completeArgs("x"), null);
});

test("latest saved setting wins, default auto", () => {
  const e = (on) => ({ type: "custom", customType: "slow-design-mode", data: { on } });
  assert.equal(isOn(undefined), false);
  assert.equal(isOn([e(true)]), true);
  assert.equal(isOn([e(true), { type: "message" }, e(false)]), false);
});

test("adds the reminder only while set to wait", async () => {
  const pi = fakePi();
  const sections = {};
  await pi.handlers.before_agent_start({ systemPromptOptions: { sections } });
  assert.equal(sections["slow-design"], undefined);

  await pi.commands["slow-design"].handler("wait", {});
  await pi.handlers.before_agent_start({ systemPromptOptions: { sections } });
  assert.match(sections["slow-design"], /think-before-designing/);
  const replaced = await pi.handlers.before_agent_start({ systemPrompt: "base" });
  assert.match(replaced.systemPrompt, /^base\n\nSlow design is set to wait/);

  await pi.commands["slow-design"].handler("auto", {});
  await pi.handlers.before_agent_start({ systemPromptOptions: { sections } });
  assert.equal(sections["slow-design"], undefined);
  assert.equal(await pi.handlers.before_agent_start({ systemPrompt: "base" }), undefined);
});

test("shows the status label only while set to wait", async () => {
  const pi = fakePi();
  const calls = [];
  const ctx = { ui: { setStatus: (key, text) => calls.push([key, text]) } };

  await pi.commands["slow-design"].handler("wait", ctx);
  await pi.commands["slow-design"].handler("auto", ctx);

  assert.deepEqual(calls, [
    ["slow-design", "Slow Design"],
    ["slow-design", undefined],
  ]);
});

test("an unknown argument changes nothing", async () => {
  const pi = fakePi();
  await pi.commands["slow-design"].handler("once", {});
  assert.equal(pi.entries.length, 0);
});

test("restores the mode from the session", async () => {
  const pi = fakePi();
  const ctx = { sessionManager: { getBranch: () => [{ type: "custom", customType: "slow-design-mode", data: { on: true } }] } };
  await pi.handlers.session_start({}, ctx);
  const sections = {};
  await pi.handlers.before_agent_start({ systemPromptOptions: { sections } });
  assert.ok(sections["slow-design"]);
});

test("sends the same reminder as the Claude Code and Codex hook", () => {
  const hook = readFileSync(new URL("../scripts/slow-design-mode.sh", import.meta.url), "utf8");
  assert.ok(hook.includes(REMINDER));
});

test("registers the question tool only in TUI mode when no question tool exists", async () => {
  const headless = fakePi();
  await headless.handlers.session_start({}, { mode: "print", hasUI: false });
  assert.equal(headless.tools.question, undefined);

  const rpc = fakePi();
  await rpc.handlers.session_start({}, { mode: "rpc", hasUI: true });
  assert.equal(rpc.tools.question, undefined);

  const interactive = fakePi();
  await interactive.handlers.session_start({}, { mode: "tui", hasUI: true });
  assert.equal(interactive.tools.question, QUESTION_TOOL);

  const existing = { name: "question" };
  const withExisting = fakePi([existing]);
  await withExisting.handlers.session_start({}, { mode: "tui", hasUI: true });
  assert.equal(withExisting.tools.question, existing);
});

test("question tool fails without blocking outside TUI mode", async () => {
  for (const ctx of [
    { mode: "print", hasUI: false },
    { mode: "rpc", hasUI: true },
  ]) {
    let called = false;
    const res = await QUESTION_TOOL.execute(
      "call-1",
      { questions: [{ question: "Go ahead?", options: [{ label: "Yes" }, { label: "No" }] }] },
      undefined,
      undefined,
      { ...ctx, ui: { select: async () => ((called = true), "1. Yes") } },
    );
    assert.equal(called, false);
    assert.equal(res.isError, true);
    assert.match(res.content[0].text, /not available/i);
  }
});

test("question tool asks selectable options, colliding displays, custom answers, and yes/no confirmations", async () => {
  const seen = [];
  const selectAnswers = [
    "1. Scheduled alert (Recommended): Daily check via mailer",
    "2. Email: Weekly digest",
    "Type your own answer...",
    "Type your own answer...",
    "1. Yes",
  ];
  const inputAnswers = [undefined, "  Discuss notifications first  "];
  const ctx = {
    mode: "tui",
    hasUI: true,
    ui: {
      select: async (title, options) => {
        seen.push({ method: "select", title, options });
        return selectAnswers.shift();
      },
      input: async (title) => {
        seen.push({ method: "input", title });
        return inputAnswers.shift();
      },
    },
  };

  const res = await QUESTION_TOOL.execute(
    "call-2",
    {
      questions: [
        {
          header: "Approach",
          question: "Which approach should we take?",
          options: [
            { label: "Scheduled alert (Recommended)", description: "Daily check via mailer" },
            { label: "Admin dashboard page", description: "New route and view" },
            { label: "Change nothing", description: "No new code" },
          ],
        },
        {
          question: "Which channel?",
          options: [
            { label: "Email", description: "Weekly digest" },
            { label: "Email: Weekly digest" },
          ],
        },
        {
          question: "Go ahead as written, or discuss it further?",
          options: [{ label: "Go ahead as written (Recommended)" }, { label: "Discuss it further" }],
        },
        {
          question: "Keep existing mailer?",
        },
      ],
    },
    undefined,
    undefined,
    ctx,
  );

  assert.equal(res.isError, undefined);
  assert.equal(seen[0].title, "Approach: Which approach should we take?");
  assert.deepEqual(seen[0].options, [
    "1. Scheduled alert (Recommended): Daily check via mailer",
    "2. Admin dashboard page: New route and view",
    "3. Change nothing: No new code",
    "Type your own answer...",
  ]);
  assert.deepEqual(seen[1].options, [
    "1. Email: Weekly digest",
    "2. Email: Weekly digest",
    "Type your own answer...",
  ]);
  assert.deepEqual(seen[6].options, ["1. Yes", "2. No"]);
  // Empty/cancelled custom input returns to the option list, then accepts typed text.
  assert.deepEqual(
    seen.map((s) => s.method),
    ["select", "select", "select", "input", "select", "input", "select"],
  );
  assert.equal(
    res.content[0].text,
    [
      "Which approach should we take?\nAnswer: Scheduled alert (Recommended)",
      "Which channel?\nAnswer: Email: Weekly digest",
      "Go ahead as written, or discuss it further?\nAnswer: Discuss notifications first",
      "Keep existing mailer?\nAnswer: Yes",
    ].join("\n\n"),
  );
});

test("question tool falls back to numbered rows when a unique label collides with another option's label: description", async () => {
  const options = [
    { label: "Email", description: "Weekly digest" },
    { label: "Email", description: "Immediate alerts" },
    { label: "Email: Weekly digest", description: "Use a separate provider" },
  ];
  const picks = [
    "1. Email: Weekly digest",
    "2. Email: Immediate alerts",
    "3. Email: Weekly digest: Use a separate provider",
  ];
  const res = await QUESTION_TOOL.execute(
    "call-collision",
    {
      questions: [
        { question: "First pick?", options },
        { question: "Second pick?", options },
        { question: "Third pick?", options },
      ],
    },
    undefined,
    undefined,
    { mode: "tui", hasUI: true, ui: { select: async () => picks.shift() } },
  );

  assert.equal(
    res.content[0].text,
    [
      "First pick?\nAnswer: 1. Email: Weekly digest",
      "Second pick?\nAnswer: Email: Immediate alerts",
      "Third pick?\nAnswer: 3. Email: Weekly digest: Use a separate provider",
    ].join("\n\n"),
  );
});

test("question tool reports cancellation cleanly on both yes/no and option prompts", async () => {
  let yesNoCalls = 0;
  const cancelledFirst = await QUESTION_TOOL.execute(
    "call-3",
    {
      questions: [
        { question: "Keep existing mailer?" },
        { question: "Second?", options: [{ label: "Go ahead" }, { label: "Stop" }] },
      ],
    },
    undefined,
    undefined,
    {
      mode: "tui",
      hasUI: true,
      ui: {
        select: async () => {
          yesNoCalls += 1;
          return undefined;
        },
      },
    },
  );
  assert.equal(yesNoCalls, 1);
  assert.equal(cancelledFirst.content[0].text, "User cancelled the question prompt.");

  const answers = ["1. Option A", undefined];
  const cancelledSecond = await QUESTION_TOOL.execute(
    "call-4",
    {
      questions: [
        { question: "First?", options: [{ label: "Option A" }, { label: "Option B" }] },
        { question: "Second?", options: [{ label: "Go ahead" }, { label: "Stop" }] },
      ],
    },
    undefined,
    undefined,
    { mode: "tui", hasUI: true, ui: { select: async () => answers.shift() } },
  );
  assert.equal(cancelledSecond.isError, undefined);
  assert.match(cancelledSecond.content[0].text, /First\?\nAnswer: Option A/);
  assert.match(cancelledSecond.content[0].text, /User cancelled the remaining questions\./);
});
