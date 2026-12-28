import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import slowDesign, { QUESTION_TOOL, REMINDER, WRITE_GATE_REASON, SILENT_DECISIONS_REMINDER, completeArgs, isOn, parseArg } from "./extension.js";

const turnGuidance = readFileSync(new URL("../skills/think-before-designing/SKILL.md", import.meta.url), "utf8")
  .split("\n## Design decisions this turn\n")[1].trim();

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

test("adds final-reply guidance before tools run, and the wait reminder only in wait mode", async () => {
  const pi = fakePi();
  const sections = {};
  await pi.handlers.before_agent_start({ systemPromptOptions: { sections } });
  assert.deepEqual(sections, { "slow-design-turn-decisions": turnGuidance });

  await pi.commands["slow-design"].handler("wait", {});
  await pi.handlers.before_agent_start({ systemPromptOptions: { sections } });
  assert.match(sections["slow-design"], /think-before-designing/);
  const replaced = await pi.handlers.before_agent_start({ systemPrompt: "base" });
  assert.equal(replaced.systemPrompt, `base\n\n${REMINDER}\n\n${turnGuidance}`);

  await pi.commands["slow-design"].handler("auto", {});
  await pi.handlers.before_agent_start({ systemPromptOptions: { sections } });
  assert.deepEqual(sections, { "slow-design-turn-decisions": turnGuidance });
  assert.equal((await pi.handlers.before_agent_start({ systemPrompt: "base" })).systemPrompt, `base\n\n${turnGuidance}`);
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

test("write-gate blocks file writes in the same turn after think-before-designing loads, then unlocks when reply is delivered", async () => {
  const pi = fakePi();
  const uiCtx = { mode: "tui", hasUI: true };
  const deliverUser = (content) => pi.handlers.message_start({ type: "message_start", message: { role: "user", content } }, uiCtx);

  // Auto mode never blocks, even with an expanded /skill:think-before-designing prompt or read.
  await deliverUser('<skill name="think-before-designing" location="/pkg/SKILL.md">\nbody\n</skill>\n\nBuild settings');
  await pi.handlers.tool_call({ toolName: "read", input: { path: "skills/think-before-designing/SKILL.md" } }, uiCtx);
  assert.equal(await pi.handlers.tool_call({ toolName: "write", input: { path: "src/settings.tsx" } }, uiCtx), undefined);

  // Wait mode allows non-design edits, including reading evals files under think-before-designing.
  await pi.commands["slow-design"].handler("wait", uiCtx);
  await deliverUser("Fix the typo in README.md");
  await pi.handlers.tool_call({ toolName: "read", input: { path: "README.md" } }, uiCtx);
  await pi.handlers.tool_call({ toolName: "read", input: { path: "evals/think-before-designing/evals.json" } }, uiCtx);
  assert.equal(await pi.handlers.tool_call({ toolName: "edit", input: { path: "README.md" } }, uiCtx), undefined);

  // Reading think-before-designing arms the gate for this turn.
  await deliverUser("Build a settings page");
  assert.equal(
    await pi.handlers.tool_call({ toolName: "read", input: { path: "/pkg/skills/think-before-designing/SKILL.md" } }, uiCtx),
    undefined,
  );
  assert.equal(await pi.handlers.tool_call({ toolName: "read", input: { path: "src/app.js" } }, uiCtx), undefined);
  for (const toolName of ["write", "edit"]) {
    assert.deepEqual(await pi.handlers.tool_call({ toolName, input: { path: "src/settings.tsx" } }, uiCtx), {
      block: true,
      reason: WRITE_GATE_REASON,
    });
  }

  // Custom extension messages, assistant turns, status checks, and reissuing `/slow-design wait` do not clear the gate.
  await pi.handlers.message_start({ type: "message_start", message: { role: "custom", content: "note" } }, uiCtx);
  await pi.handlers.message_start({ type: "message_start", message: { role: "assistant", content: [] } }, uiCtx);
  await pi.commands["slow-design"].handler("", uiCtx);
  await pi.commands["slow-design"].handler("wait", uiCtx);
  assert.equal((await pi.handlers.tool_call({ toolName: "write", input: { path: "src/settings.tsx" } }, uiCtx))?.block, true);

  // A queued follow-up (before message_start delivers it) leaves the gate armed; delivery unlocks writes.
  assert.equal(pi.handlers.input, undefined);
  assert.equal((await pi.handlers.tool_call({ toolName: "write", input: { path: "src/settings.tsx" } }, uiCtx))?.block, true);
  await deliverUser([{ type: "text", text: "Looks good, go ahead" }]);
  assert.equal(await pi.handlers.tool_call({ toolName: "write", input: { path: "src/settings.tsx" } }, uiCtx), undefined);

  // Expanding /skill:think-before-designing directly in a user prompt arms the gate without a read tool call,
  // even when followed by a plain steering note in the same delivered batch.
  await pi.handlers.turn_start?.({}, uiCtx);
  await deliverUser([
    { type: "text", text: '<skill name="think-before-designing" location="/pkg/SKILL.md">\nbody\n</skill>\n\nAdd an invite modal' },
  ]);
  await deliverUser([{ type: "text", text: "Also check mobile" }]);
  assert.equal((await pi.handlers.tool_call({ toolName: "edit", input: { path: "src/modal.tsx" } }, uiCtx))?.block, true);

  // Delivering a steering or follow-up user message in a later batch clears the gate.
  await pi.handlers.turn_start?.({}, uiCtx);
  await deliverUser([{ type: "text", text: "go ahead" }]);
  assert.equal(await pi.handlers.tool_call({ toolName: "edit", input: { path: "src/modal.tsx" } }, uiCtx), undefined);

  // Reverse mixed batch (plain note followed by expanded design skill) also arms the gate.
  await pi.handlers.turn_start?.({}, uiCtx);
  await deliverUser("Quick context");
  await deliverUser('<skill name="think-before-designing" location="/pkg/SKILL.md">\nbody\n</skill>\n\nAdd billing');
  assert.equal((await pi.handlers.tool_call({ toolName: "edit", input: { path: "src/billing.tsx" } }, uiCtx))?.block, true);
  await pi.handlers.message_start({ type: "message_start", message: { role: "assistant", content: [] } }, uiCtx);
  await deliverUser("go ahead");
  assert.equal(await pi.handlers.tool_call({ toolName: "edit", input: { path: "src/billing.tsx" } }, uiCtx), undefined);

  // Switching to auto or restoring a session resets the gate.
  await pi.handlers.tool_call({ toolName: "read", input: { path: "skills/think-before-designing/SKILL.md" } }, uiCtx);
  await pi.handlers.session_start({}, { sessionManager: { getBranch: () => [{ type: "custom", customType: "slow-design-mode", data: { on: true } }] } });
  assert.equal(await pi.handlers.tool_call({ toolName: "write", input: { path: "src/modal.tsx" } }, uiCtx), undefined);

  await pi.handlers.tool_call({ toolName: "read", input: { path: "skills/think-before-designing/SKILL.md" } }, uiCtx);
  await pi.commands["slow-design"].handler("auto", uiCtx);
  assert.equal(await pi.handlers.tool_call({ toolName: "write", input: { path: "src/modal.tsx" } }, uiCtx), undefined);
});

test("write-gate skips non-TUI runs including print and RPC modes", async () => {
  for (const ctx of [
    { mode: "print", hasUI: false },
    { mode: "rpc", hasUI: true },
  ]) {
    const pi = fakePi();
    await pi.commands["slow-design"].handler("wait", ctx);
    await pi.handlers.message_start(
      {
        type: "message_start",
        message: { role: "user", content: '<skill name="think-before-designing" location="/pkg/SKILL.md">\nbody\n</skill>\n\nBuild it' },
      },
      ctx,
    );
    await pi.handlers.tool_call({ toolName: "read", input: { path: "skills/think-before-designing/SKILL.md" } }, ctx);
    assert.equal(await pi.handlers.tool_call({ toolName: "write", input: { path: "src/settings.tsx" } }, ctx), undefined);
  }
});

test("keeps the wait reminder aligned with the Claude Code and Codex hook and the Copilot command", () => {
  const hook = readFileSync(new URL("../scripts/slow-design-mode.sh", import.meta.url), "utf8");
  assert.ok(hook.includes(REMINDER));
  assert.ok(hook.includes(WRITE_GATE_REASON));
  assert.ok(hook.includes(SILENT_DECISIONS_REMINDER));
  const copilot = readFileSync(new URL("../com.github.copilot/commands/slow-design.md", import.meta.url), "utf8");
  const unattended = REMINDER.match(/If no one can answer[^\n]*/)?.[0];
  assert.ok(unattended);
  assert.equal(copilot.match(/If no one can answer[^\n]*/)?.[0], unattended);
});

test("reminds about silent decisions after file edits until report-silent-decisions runs", async () => {
  const pi = fakePi();
  const uiCtx = { mode: "tui", hasUI: true };
  const readSections = async () => {
    const sections = {};
    await pi.handlers.before_agent_start({ systemPromptOptions: { sections } });
    return sections;
  };

  // No edit (or errored edit) -> no reminder.
  assert.equal((await readSections())["slow-design-decisions"], undefined);
  assert.equal((await pi.handlers.before_agent_start({ systemPrompt: "base" })).systemPrompt, `base\n\n${turnGuidance}`);
  await pi.handlers.tool_result({ type: "tool_result", toolName: "write", input: { path: "src/a.js" }, isError: true });
  assert.equal((await readSections())["slow-design-decisions"], undefined);

  // Completed edit in auto mode -> immediate same-run tool-result note (once), plus before_agent_start reminder.
  const firstEdit = await pi.handlers.tool_result({
    type: "tool_result",
    toolName: "edit",
    input: { path: "src/a.js" },
    content: [{ type: "text", text: "Edited src/a.js" }],
    isError: false,
  });
  assert.deepEqual(firstEdit, {
    content: [
      { type: "text", text: "Edited src/a.js" },
      { type: "text", text: SILENT_DECISIONS_REMINDER },
    ],
  });
  // A second edit while already dirty does not repeat the tool-result note.
  const secondEdit = await pi.handlers.tool_result({
    type: "tool_result",
    toolName: "write",
    input: { path: "src/a2.js" },
    content: [{ type: "text", text: "Wrote src/a2.js" }],
    isError: false,
  });
  assert.equal(secondEdit, undefined);
  assert.equal((await readSections())["slow-design-decisions"], SILENT_DECISIONS_REMINDER);
  assert.equal((await pi.handlers.before_agent_start({ systemPrompt: "base" })).systemPrompt, `base\n\n${SILENT_DECISIONS_REMINDER}\n\n${turnGuidance}`);

  // Failed read keeps reminder; completed read clears it.
  await pi.handlers.tool_result({ type: "tool_result", toolName: "read", input: { path: "skills/report-silent-decisions/SKILL.md" }, isError: true });
  assert.equal((await readSections())["slow-design-decisions"], SILENT_DECISIONS_REMINDER);
  await pi.handlers.tool_result({ type: "tool_result", toolName: "read", input: { path: "skills/report-silent-decisions/SKILL.md" }, isError: false });
  assert.equal((await readSections())["slow-design-decisions"], undefined);

  // Another edit re-arms (with same-run note again) alongside wait mode; expanded skill block clears it.
  await pi.commands["slow-design"].handler("wait", uiCtx);
  const afterClearEdit = await pi.handlers.tool_result({
    type: "tool_result",
    toolName: "write",
    input: { path: "src/b.js" },
    content: [{ type: "text", text: "Wrote src/b.js" }],
    isError: false,
  });
  assert.equal(afterClearEdit.content.at(-1).text, SILENT_DECISIONS_REMINDER);
  assert.deepEqual(await readSections(), { "slow-design": REMINDER, "slow-design-decisions": SILENT_DECISIONS_REMINDER, "slow-design-turn-decisions": turnGuidance });
  assert.equal(
    (await pi.handlers.before_agent_start({ systemPrompt: "base" })).systemPrompt,
    `base\n\n${REMINDER}\n\n${SILENT_DECISIONS_REMINDER}\n\n${turnGuidance}`,
  );
  await pi.handlers.message_start(
    {
      type: "message_start",
      message: { role: "user", content: '<skill name="report-silent-decisions" location="/pkg/SKILL.md">\nbody\n</skill>\n\nCheck' },
    },
    uiCtx,
  );
  assert.deepEqual(await readSections(), { "slow-design": REMINDER, "slow-design-turn-decisions": turnGuidance });

  // Session restore preserves dirty state on /resume and resets on /new.
  await pi.handlers.tool_result({ type: "tool_result", toolName: "edit", input: { path: "src/c.js" }, content: [], isError: false });
  const saved = [...pi.entries];
  await pi.handlers.session_start({}, { ...uiCtx, sessionManager: { getBranch: () => [] } });
  assert.equal((await readSections())["slow-design-decisions"], undefined);
  await pi.handlers.session_start({}, { ...uiCtx, sessionManager: { getBranch: () => saved } });
  assert.equal((await readSections())["slow-design-decisions"], SILENT_DECISIONS_REMINDER);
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

test("write-gate lifts after question tool completes with answers and stays armed on cancel or error", async () => {
  const pi = fakePi();
  const uiCtx = { mode: "tui", hasUI: true };
  await pi.handlers.session_start({}, uiCtx);
  await pi.commands["slow-design"].handler("wait", uiCtx);

  const runQuestion = async (params, ctx) => {
    const res = await pi.tools.question.execute("call-q", params, undefined, undefined, ctx);
    await pi.handlers.tool_result({
      type: "tool_result",
      toolName: "question",
      input: params,
      content: res.content,
      details: res.details,
      isError: Boolean(res.isError),
    });
    return res;
  };

  // Load skill -> edits blocked.
  await pi.handlers.tool_call({ toolName: "read", input: { path: "skills/think-before-designing/SKILL.md" } }, uiCtx);
  assert.equal((await pi.handlers.tool_call({ toolName: "edit", input: { path: "src/settings.tsx" } }, uiCtx))?.block, true);

  // Error (empty questions) keeps the gate armed.
  await runQuestion({ questions: [] }, { mode: "tui", hasUI: true, ui: { select: async () => "1. Yes" } });
  assert.equal((await pi.handlers.tool_call({ toolName: "edit", input: { path: "src/settings.tsx" } }, uiCtx))?.block, true);

  // User presses Escape on the first question -> stays armed.
  await runQuestion(
    { questions: [{ question: "Go ahead?", options: [{ label: "Go ahead" }, { label: "Discuss" }] }] },
    { mode: "tui", hasUI: true, ui: { select: async () => undefined } },
  );
  assert.equal((await pi.handlers.tool_call({ toolName: "edit", input: { path: "src/settings.tsx" } }, uiCtx))?.block, true);

  // Partial cancel (answers first, presses Escape on second) -> stays armed.
  const partialPicks = ["1. Option A", undefined];
  await runQuestion(
    {
      questions: [
        { question: "First?", options: [{ label: "Option A" }, { label: "Option B" }] },
        { question: "Second?", options: [{ label: "Go ahead" }, { label: "Discuss" }] },
      ],
    },
    { mode: "tui", hasUI: true, ui: { select: async () => partialPicks.shift() } },
  );
  assert.equal((await pi.handlers.tool_call({ toolName: "edit", input: { path: "src/settings.tsx" } }, uiCtx))?.block, true);

  // Completed non-cancelled picker lifts the gate without inspecting phrasing.
  await runQuestion(
    { questions: [{ question: "Which channel?", options: [{ label: "Email" }, { label: "Slack" }] }] },
    { mode: "tui", hasUI: true, ui: { select: async () => "1. Email" } },
  );
  assert.equal(await pi.handlers.tool_call({ toolName: "edit", input: { path: "src/settings.tsx" } }, uiCtx), undefined);

  // Rereading a reference file in the same turn does not re-arm the gate, until the next user message starts a new turn.
  await pi.handlers.tool_call({ toolName: "read", input: { path: "skills/think-before-designing/references/ground.md" } }, uiCtx);
  assert.equal(await pi.handlers.tool_call({ toolName: "edit", input: { path: "src/settings.tsx" } }, uiCtx), undefined);

  await pi.handlers.message_start({ type: "message_start", message: { role: "user", content: "Now add billing" } }, uiCtx);
  await pi.handlers.tool_call({ toolName: "read", input: { path: "skills/think-before-designing/SKILL.md" } }, uiCtx);
  assert.equal((await pi.handlers.tool_call({ toolName: "edit", input: { path: "src/billing.tsx" } }, uiCtx))?.block, true);
});

test("write-gate handles a third-party question tool via tool_result", async () => {
  const pi = fakePi([{ name: "question" }]);
  const uiCtx = { mode: "tui", hasUI: true };
  await pi.handlers.session_start({}, uiCtx);
  await pi.commands["slow-design"].handler("wait", uiCtx);
  await pi.handlers.tool_call({ toolName: "read", input: { path: "skills/think-before-designing/SKILL.md" } }, uiCtx);

  await pi.handlers.tool_result({ type: "tool_result", toolName: "question", content: [{ type: "text", text: "failed" }], isError: true });
  assert.equal((await pi.handlers.tool_call({ toolName: "write", input: { path: "src/a.js" } }, uiCtx))?.block, true);

  // Unstructured text without details (e.g. a cancellation message) must not unlock edits.
  await pi.handlers.tool_result({
    type: "tool_result",
    toolName: "question",
    content: [{ type: "text", text: "User cancelled the question prompt." }],
    isError: false,
  });
  assert.equal((await pi.handlers.tool_call({ toolName: "write", input: { path: "src/a.js" } }, uiCtx))?.block, true);

  await pi.handlers.tool_result({
    type: "tool_result",
    toolName: "question",
    content: [{ type: "text", text: "cancelled" }],
    details: { cancelled: true, answers: ["Option A"] },
    isError: false,
  });
  assert.equal((await pi.handlers.tool_call({ toolName: "write", input: { path: "src/a.js" } }, uiCtx))?.block, true);

  // Empty answers keep the gate armed.
  await pi.handlers.tool_result({
    type: "tool_result",
    toolName: "question",
    content: [{ type: "text", text: "" }],
    details: { answers: ["   "] },
    isError: false,
  });
  assert.equal((await pi.handlers.tool_call({ toolName: "write", input: { path: "src/a.js" } }, uiCtx))?.block, true);

  // Non-empty answer in structured details unlocks.
  await pi.handlers.tool_result({
    type: "tool_result",
    toolName: "question",
    content: [{ type: "text", text: "Answer: Option A" }],
    details: { answers: ["Option A"] },
    isError: false,
  });
  assert.equal(await pi.handlers.tool_call({ toolName: "write", input: { path: "src/a.js" } }, uiCtx), undefined);
});
