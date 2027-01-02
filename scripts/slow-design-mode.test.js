// Runs the hook and the status line script the way Claude Code does, with a throwaway config folder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = (name) => fileURLToPath(new URL(name, import.meta.url));

function setUp(t, name = "slow design-", extraEnv = {}, promptCommand) {
  const config = mkdtempSync(join(tmpdir(), name));
  t.after(() => rmSync(config, { recursive: true, force: true }));
  const env = { PATH: process.env.PATH, HOME: config, CLAUDE_CONFIG_DIR: config, CLAUDE_PLUGIN_DATA: join(config, "plugins/data/slow-design-slow-down-design"), ...extraEnv };
  const run = (name, input) => execFileSync("sh", [script(name)], { env, input, encoding: "utf8" });
  return {
    prompt: (text, session = "a-1", extra = {}) => {
      const input = JSON.stringify({ session_id: session, hook_event_name: "UserPromptSubmit", prompt: text, ...extra });
      return promptCommand
        ? execFileSync("sh", ["-c", promptCommand], { env, input, encoding: "utf8" })
        : run("slow-design-mode.sh", input);
    },
    preTool: (tool_name, tool_input = {}, extra = {}) =>
      run("slow-design-mode.sh", JSON.stringify({ session_id: "a-1", hook_event_name: "PreToolUse", tool_name, tool_input, ...extra })),
    postTool: (tool_name, tool_response, extra = {}) =>
      run("slow-design-mode.sh", JSON.stringify({ session_id: "a-1", hook_event_name: "PostToolUse", tool_name, tool_response, ...extra })),
    label: (session = "a-1") => run("slow-design-statusline.sh", JSON.stringify({ session_id: session, model: { id: "x" } }, null, 2)),
    run,
    config,
    installLabel: () => {
      const scripts = join(config, "plugins/marketplaces/slow-down-design/scripts");
      mkdirSync(scripts, { recursive: true });
      writeFileSync(join(scripts, "slow-design-statusline.sh"), "");
    },
  };
}

test("Claude's existing prompt hook adds final-reply guidance before edits in auto and wait", (t) => {
  const root = script("../");
  const command = (client) => JSON.parse(readFileSync(
    new URL(`../com.${client}/hooks/hooks.json`, import.meta.url), "utf8",
  )).hooks.UserPromptSubmit[0].hooks[0].command;
  const { prompt, postTool } = setUp(t, "slow design-", { CLAUDE_PLUGIN_ROOT: root }, command("anthropic.claude-code"));
  const turnGuidance = readFileSync(new URL("../skills/think-before-designing/SKILL.md", import.meta.url), "utf8")
    .split("\n## Design decisions this turn\n")[1].trim();
  const context = (output) => JSON.parse(output).hookSpecificOutput.additionalContext;
  const plan = "Write the plan in chat; don't change any files.";
  assert.equal(context(prompt(plan)), turnGuidance);
  assert.equal(prompt("/slow-design wait"), "");
  assert.match(context(prompt(plan)), /^Slow design is set to wait/);
  assert.ok(context(prompt(plan)).endsWith(turnGuidance));
  const precommit = context(postTool("Write", {}));
  assert.match(precommit, /^Files were changed in this session/);
  assert.doesNotMatch(precommit, /Design decisions this turn/);
  const codex = setUp(t, "slow design-", { PLUGIN_ROOT: root, CLAUDE_PLUGIN_ROOT: root }, command("openai.codex"));
  assert.equal(codex.prompt(plan), "");
  assert.equal(prompt(plan, "fresh-child", { agent_id: "sub-1" }), "");
});

test("the label shows only while the session is set to wait", (t) => {
  const { prompt, label } = setUp(t);
  assert.equal(label(), "");
  prompt("/slow-design wait");
  assert.equal(label(), "[SLOW DESIGN]");
  assert.equal(label("b-2"), "");
  prompt("/slow-design auto");
  assert.equal(label(), "");
});

test("the label is empty without a session", (t) => {
  const { run } = setUp(t);
  assert.equal(run("slow-design-statusline.sh", ""), "");
  assert.equal(run("slow-design-statusline.sh", "{}"), "");
});

test("the command alone reports the setting and does not change it", (t) => {
  const { prompt, label } = setUp(t);
  for (const command of ["/slow-design", "/slow-design:slow-design"]) {
    prompt("/slow-design auto");
    assert.match(JSON.parse(prompt(command)).hookSpecificOutput.additionalContext, /currently set to auto/);
    assert.equal(label(), "");
    prompt("/slow-design wait");
    assert.match(JSON.parse(prompt(command)).hookSpecificOutput.additionalContext, /currently set to wait/);
    assert.equal(label(), "[SLOW DESIGN]");
  }
});

test("offers the status line label once, the first time slow design is set to wait", (t) => {
  for (const command of ["/slow-design wait", "slow design wait"]) {
    const { prompt, installLabel } = setUp(t);
    installLabel();
    assert.doesNotMatch(prompt("/slow-design auto"), /status line/);
    const { additionalContext } = JSON.parse(prompt(command)).hookSpecificOutput;
    assert.match(additionalContext, /status line/);
    assert.match(additionalContext, /this project's \.claude\/settings\.local\.json/);
    assert.doesNotMatch(prompt(command, "b-2"), /status line/);
  }
});

test("does not offer the label when it is already set up or not installed", (t) => {
  const { prompt, installLabel, config } = setUp(t);
  assert.equal(prompt("/slow-design wait"), "");
  installLabel();
  const statusLine = (command) => writeFileSync(join(config, "settings.json"), JSON.stringify({ hooks: {}, statusLine: { type: "command", command }, model: "x" }, null, 2));
  statusLine('sh "${HOME}/slow-design-statusline.sh"');
  assert.equal(prompt("/slow-design wait"), "");
  writeFileSync(join(config, "mine.sh"), "sh slow-design-statusline.sh");
  for (const path of ["~/mine.sh", "$HOME/mine.sh", "${HOME}/mine.sh", join(config, "mine.sh")]) {
    statusLine(`bash "${path}"`);
    assert.equal(prompt("/slow-design wait"), "", path);
  }
});

test("a script the status line does not run does not stop the offer", (t) => {
  for (const settings of [undefined, { statusLine: { type: "command", command: "sh ~/.claude/other.sh" } }, { statusLine: { type: "command", command: "sh ~/.local/bin/unused.sh" } }, { permissions: { allow: ["Bash(slow-design-statusline.sh)"] } }]) {
    const { prompt, installLabel, config } = setUp(t);
    installLabel();
    writeFileSync(join(config, "unused.sh"), "# slow-design-statusline.sh");
    if (settings) writeFileSync(join(config, "settings.json"), JSON.stringify(settings));
    assert.match(prompt("/slow-design wait"), /status line/);
  }
});

test("the offer is valid JSON when the config folder has a quote or backslash in its name", (t) => {
  const { prompt, installLabel, config } = setUp(t, 'a"b\\c-');
  installLabel();
  const { additionalContext } = JSON.parse(prompt("/slow-design wait")).hookSpecificOutput;
  assert.ok(additionalContext.includes(join(config, "plugins/marketplaces/slow-down-design/scripts/slow-design-statusline.sh")));
});

test("write-gate blocks file writes in the same turn after think-before-designing loads, then unlocks on the next user prompt", (t) => {
  const { prompt, preTool } = setUp(t);

  // Auto mode never blocks, even after loading think-before-designing.
  assert.equal(preTool("Skill", { skill: "think-before-designing" }), "");
  assert.equal(preTool("Write", { file_path: "src/settings.tsx" }), "");

  // Wait mode does not block non-design tasks where think-before-designing was not loaded.
  prompt("/slow-design wait");
  prompt("Fix the typo in README.md");
  assert.equal(preTool("Read", { file_path: "README.md" }), "");
  assert.equal(preTool("Edit", { file_path: "README.md" }), "");

  // Loading think-before-designing (via Skill or Read) arms the gate for this turn.
  prompt("Build a notifications settings page");
  assert.equal(preTool("Skill", { skill: "slow-design:think-before-designing" }), "");
  assert.equal(preTool("Read", { file_path: "src/app.js" }), "");
  for (const tool of ["Write", "Edit", "MultiEdit", "NotebookEdit"]) {
    const out = JSON.parse(preTool(tool, { file_path: "src/settings.tsx" })).hookSpecificOutput;
    assert.equal(out.hookEventName, "PreToolUse", tool);
    assert.equal(out.permissionDecision, "deny", tool);
    assert.match(out.permissionDecisionReason, /think-before-designing/, tool);
  }

  // Checking status with /slow-design leaves the gate armed.
  prompt("/slow-design");
  assert.equal(JSON.parse(preTool("Write", { file_path: "src/settings.tsx" })).hookSpecificOutput.permissionDecision, "deny");

  // Another session is not affected.
  assert.equal(preTool("Write", { file_path: "src/settings.tsx" }, { session_id: "b-2" }), "");

  // User reply on the next turn unlocks writes.
  prompt("Looks good, go ahead");
  assert.equal(preTool("Write", { file_path: "src/settings.tsx" }), "");

  // Reading a non-skill file under think-before-designing does not arm the gate.
  prompt("Check evals");
  assert.equal(preTool("Read", { file_path: "evals/think-before-designing/evals.json" }), "");
  assert.equal(preTool("Edit", { file_path: "evals/think-before-designing/evals.json" }), "");

  // Reading a think-before-designing reference file on a later design task re-arms the gate.
  prompt("Now add an invite modal");
  assert.equal(preTool("Read", { file_path: "/plugins/slow-down-design/skills/think-before-designing/references/ground.md" }), "");
  assert.equal(JSON.parse(preTool("Edit", { file_path: "src/modal.tsx" })).hookSpecificOutput.permissionDecision, "deny");

  // Reissuing `/slow-design wait` preserves an active gate.
  prompt("/slow-design wait");
  assert.equal(JSON.parse(preTool("Edit", { file_path: "src/modal.tsx" })).hookSpecificOutput.permissionDecision, "deny");

  // Direct slash invocation of think-before-designing arms the gate without a Skill or Read call.
  prompt("/slow-design:think-before-designing add a billing page");
  assert.equal(JSON.parse(preTool("Edit", { file_path: "src/billing.tsx" })).hookSpecificOutput.permissionDecision, "deny");

  // Switching to auto clears the gate immediately.
  prompt("/slow-design auto");
  assert.equal(preTool("Edit", { file_path: "src/billing.tsx" }), "");
});

test("write-gate skips subagents and unattended dontAsk runs", (t) => {
  const { prompt, preTool } = setUp(t);
  prompt("/slow-design wait");
  prompt("Build a settings page");
  preTool("Skill", { skill: "think-before-designing" });

  assert.equal(preTool("Write", { file_path: "src/settings.tsx" }, { agent_id: "sub-1" }), "");
  assert.equal(preTool("Write", { file_path: "src/settings.tsx" }, { permission_mode: "dontAsk" }), "");
  assert.equal(JSON.parse(preTool("Write", { file_path: "src/settings.tsx" }, { permission_mode: "default" })).hookSpecificOutput.permissionDecision, "deny");
});

test("nested JSON objects and strings inside tool_input cannot spoof top-level hook fields on jq or python3", (t) => {
  const which = (cmd) => {
    const res = spawnSync("which", [cmd], { encoding: "utf8" });
    return res.status === 0 ? res.stdout.trim() : "";
  };
  const makePath = (dir, extra) => {
    const bin = join(dir, "bin");
    mkdirSync(bin, { recursive: true });
    for (const cmd of ["sh", "cat", "sed", "tr", "mkdir", "touch", "rm", "grep", ...extra]) {
      const p = which(cmd);
      if (p) symlinkSync(p, join(bin, cmd));
    }
    return bin;
  };

  for (const parser of ["jq", "python3"]) {
    if (!which(parser)) continue;
    const { config } = setUp(t, `slow-design-${parser}-`);
    const bin = makePath(config, [parser]);
    const env = { PATH: bin, HOME: config, CLAUDE_CONFIG_DIR: config, CLAUDE_PLUGIN_DATA: join(config, "data") };
    const run = (obj) =>
      execFileSync("/bin/sh", [script("slow-design-mode.sh")], { env, input: JSON.stringify(obj), encoding: "utf8" });

    run({ session_id: "s1", hook_event_name: "UserPromptSubmit", prompt: "/slow-design wait" });
    run({ session_id: "s1", hook_event_name: "PreToolUse", tool_name: "Skill", tool_input: { skill: "think-before-designing" } });

    const spoof = run({
      session_id: "s1",
      hook_event_name: "PreToolUse",
      tool_name: "Write",
      tool_input: {
        file_path: "src/test.js",
        content: '{"session_id":"other","tool_name":"Read","agent_id":"fake","permission_mode":"dontAsk"}',
        nested: { session_id: "other", tool_name: "Read", agent_id: "fake", permission_mode: "dontAsk" },
      },
    });
    assert.equal(JSON.parse(spoof).hookSpecificOutput.permissionDecision, "deny", parser);

    // Failed, cancelled, or empty AskUserQuestion PostToolUse keeps the gate armed on both parsers.
    for (const [label, toolResponse] of [
      ["error string", "User declined"],
      ["empty answers", { answers: {} }],
      ["whitespace answer", { answers: { "Go ahead?": "   " } }],
      ["cancelled", { cancelled: true, answers: { "Go ahead?": "Yes" } }],
      ["aborted", { aborted: true, answers: { "Go ahead?": "Yes" } }],
      ["isError", { isError: true, answers: { "Go ahead?": "Yes" } }],
    ]) {
      run({
        session_id: "s1",
        hook_event_name: "PostToolUse",
        tool_name: "AskUserQuestion",
        tool_response: toolResponse,
      });
      assert.equal(
        JSON.parse(run({ session_id: "s1", hook_event_name: "PreToolUse", tool_name: "Write", tool_input: { file_path: "src/test.js" } }))
          .hookSpecificOutput.permissionDecision,
        "deny",
        `${parser}: ${label}`,
      );
    }

    // Any non-empty answered AskUserQuestion PostToolUse lifts the gate on both parsers (object or JSON string).
    const response = {
      questions: [{ question: "Which channel?" }],
      answers: { "Which channel?": "Email" },
    };
    run({
      session_id: "s1",
      hook_event_name: "PostToolUse",
      tool_name: "AskUserQuestion",
      tool_response: parser === "jq" ? response : JSON.stringify(response),
    });
    assert.equal(run({ session_id: "s1", hook_event_name: "PreToolUse", tool_name: "Write", tool_input: { file_path: "src/test.js" } }), "", parser);
  }
});

test("PostToolUse on AskUserQuestion lifts the write-gate on real answers and stays armed on failure, cancellation, or subagents", (t) => {
  const { prompt, preTool, postTool } = setUp(t);
  prompt("/slow-design wait");
  prompt("Build a notifications settings page");
  preTool("Skill", { skill: "think-before-designing" });
  assert.equal(JSON.parse(preTool("Edit", { file_path: "src/settings.tsx" })).hookSpecificOutput.permissionDecision, "deny");

  // Error string, empty/whitespace answers, cancelled/aborted/isError responses, and subagents keep the gate armed.
  for (const [resp, extra] of [
    ["User cancelled the prompt", {}],
    [{ questions: [], answers: {} }, {}],
    [{ questions: [], answers: { "Go ahead?": "   " } }, {}],
    [{ cancelled: true, answers: { "Go ahead?": "Yes" } }, {}],
    [{ aborted: true, answers: { "Go ahead?": "Yes" } }, {}],
    [{ isError: true, answers: { "Go ahead?": "Yes" } }, {}],
    [{ is_error: true, answers: { "Go ahead?": "Yes" } }, {}],
    [{ answers: { "Go ahead?": "Yes" } }, { agent_id: "sub-1" }],
  ]) {
    assert.equal(postTool("AskUserQuestion", resp, extra), "");
    assert.equal(JSON.parse(preTool("Edit", { file_path: "src/settings.tsx" })).hookSpecificOutput.permissionDecision, "deny");
  }

  // Non-empty answer lifts the gate in the same turn without inspecting phrasing.
  assert.equal(
    postTool("AskUserQuestion", {
      questions: [{ question: "Which approach?" }],
      answers: { "Which approach?": "Option A" },
    }),
    "",
  );
  assert.equal(preTool("Edit", { file_path: "src/settings.tsx" }), "");

  // Rereading a reference file in the same turn does not re-arm the gate, until the next user prompt starts a new turn.
  assert.equal(preTool("Read", { file_path: "skills/think-before-designing/references/ground.md" }), "");
  assert.equal(preTool("Edit", { file_path: "src/settings.tsx" }), "");

  prompt("Now build billing");
  assert.equal(preTool("Read", { file_path: "skills/think-before-designing/references/ground.md" }), "");
  assert.equal(JSON.parse(preTool("Edit", { file_path: "src/billing.tsx" })).hookSpecificOutput.permissionDecision, "deny");
});

test("without jq or python3, or when parsers fail, UserPromptSubmit still works and PreToolUse falls back cleanly", (t) => {
  const { config } = setUp(t, "slow-design-noparser-");
  const bin = join(config, "bin");
  mkdirSync(bin, { recursive: true });
  for (const cmd of ["sh", "cat", "sed", "tr", "mkdir", "touch", "rm", "grep"]) {
    const res = spawnSync("which", [cmd], { encoding: "utf8" });
    if (res.status === 0 && res.stdout.trim()) symlinkSync(res.stdout.trim(), join(bin, cmd));
  }
  const env = { PATH: bin, HOME: config, CLAUDE_CONFIG_DIR: config, CLAUDE_PLUGIN_DATA: join(config, "data") };
  const runRaw = (obj, customEnv = env) =>
    spawnSync("/bin/sh", [script("slow-design-mode.sh")], { env: customEnv, input: JSON.stringify(obj), encoding: "utf8" });

  assert.equal(runRaw({ session_id: "s1", hook_event_name: "UserPromptSubmit", prompt: "/slow-design wait" }).status, 0);
  const remind = runRaw({ session_id: "s1", hook_event_name: "UserPromptSubmit", prompt: "Build a settings page" });
  assert.equal(remind.status, 0);
  const context = JSON.parse(remind.stdout).hookSpecificOutput.additionalContext;
  assert.match(context, /Slow design is set to wait/);
  assert.match(context, /serious harm to people that's hard to undo, keep the safer existing state, do any separate safe work, and say what you deferred and why/);
  assert.match(context, /For other choices, take your recommended options and carry on/);

  const pre = runRaw({
    session_id: "s1",
    hook_event_name: "PreToolUse",
    tool_name: "Write",
    tool_input: { content: '{"hook_event_name":"UserPromptSubmit"}' },
  });
  assert.equal(pre.status, 0);
  assert.equal(pre.stdout, "");
  assert.match(pre.stderr, /jq or python3 is required/);

  const post = runRaw({
    session_id: "s1",
    hook_event_name: "PostToolUse",
    tool_name: "AskUserQuestion",
    tool_response: { answers: { "Go ahead?": "Yes" } },
  });
  assert.equal(post.status, 0);
  assert.equal(post.stdout, "");
  assert.match(post.stderr, /jq or python3 is required/);

  // Broken jq on PATH falls through to python3 (when available) and otherwise to the prompt-only fallback.
  const brokenBin = join(config, "broken-bin");
  mkdirSync(brokenBin, { recursive: true });
  for (const cmd of ["sh", "cat", "sed", "tr", "mkdir", "touch", "rm", "grep"]) {
    const res = spawnSync("which", [cmd], { encoding: "utf8" });
    if (res.status === 0 && res.stdout.trim()) symlinkSync(res.stdout.trim(), join(brokenBin, cmd));
  }
  const fakeJq = join(brokenBin, "jq");
  writeFileSync(fakeJq, "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  const pyPath = spawnSync("which", ["python3"], { encoding: "utf8" }).stdout.trim();
  if (pyPath) {
    symlinkSync(pyPath, join(brokenBin, "python3"));
    const brokenJqEnv = { ...env, PATH: brokenBin };
    assert.equal(runRaw({ session_id: "s2", hook_event_name: "UserPromptSubmit", prompt: "/slow-design wait" }, brokenJqEnv).status, 0);
    runRaw({ session_id: "s2", hook_event_name: "PreToolUse", tool_name: "Skill", tool_input: { skill: "think-before-designing" } }, brokenJqEnv);
    const blocked = runRaw({ session_id: "s2", hook_event_name: "PreToolUse", tool_name: "Write", tool_input: { file_path: "src/a.js" } }, brokenJqEnv);
    assert.equal(JSON.parse(blocked.stdout).hookSpecificOutput.permissionDecision, "deny");
    rmSync(join(brokenBin, "python3"));
  }
  const fakePy = join(brokenBin, "python3");
  writeFileSync(fakePy, "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  const allBrokenEnv = { ...env, PATH: brokenBin };
  assert.equal(runRaw({ session_id: "s3", hook_event_name: "UserPromptSubmit", prompt: "/slow-design wait" }, allBrokenEnv).status, 0);
  const remindFallback = runRaw({ session_id: "s3", hook_event_name: "UserPromptSubmit", prompt: "Build a page" }, allBrokenEnv);
  assert.match(JSON.parse(remindFallback.stdout).hookSpecificOutput.additionalContext, /Slow design is set to wait/);
});

test("state write failures surface an error instead of confirming success", (t) => {
  const { config } = setUp(t, "slow-design-ro-");
  const blocked = join(config, "not-a-dir");
  writeFileSync(blocked, "");
  const env = { PATH: process.env.PATH, HOME: config, CLAUDE_CONFIG_DIR: config, CLAUDE_PLUGIN_DATA: blocked };
  const runRaw = (prompt) =>
    spawnSync("sh", [script("slow-design-mode.sh")], {
      env,
      input: JSON.stringify({ session_id: "s1", hook_event_name: "UserPromptSubmit", prompt }),
      encoding: "utf8",
    });

  const plain = runRaw("slow design wait");
  assert.equal(plain.status, 0);
  assert.match(plain.stderr, /could not save wait mode/);
  const plainCtx = JSON.parse(plain.stdout).hookSpecificOutput.additionalContext;
  assert.match(plainCtx, /could not update its state/i);
  assert.doesNotMatch(plainCtx, /The user set slow design to wait/);

  const slash = runRaw("/slow-design wait");
  assert.equal(slash.status, 0);
  assert.match(slash.stderr, /could not save wait mode/);
  assert.match(JSON.parse(slash.stdout).hookSpecificOutput.additionalContext, /could not update its state/i);
});

test("shell metacharacters in prompts are not evaluated", (t) => {
  const { prompt, config } = setUp(t);
  const marker = join(config, "pwned");
  prompt("/slow-design wait");
  prompt(`$(touch "${marker}")`);
  assert.throws(() => execFileSync("test", ["-e", marker]));
});

test("reminds about silent decisions once after file edits, and again on prompts about committing, until report-silent-decisions runs", (t) => {
  const { prompt, postTool } = setUp(t);

  // No edit (or errored edit) -> no reminder in auto mode.
  assert.equal(prompt("Commit these changes"), "");
  assert.equal(postTool("Write", { isError: true }, { tool_input: { file_path: "src/app.tsx" } }), "");
  assert.equal(prompt("Commit these changes"), "");

  // Completed edit in auto mode -> immediate same-run PostToolUse reminder (once). After that only a prompt about committing repeats it.
  const firstEditOut = JSON.parse(postTool("Edit", {}, { tool_input: { file_path: "src/app.tsx" } })).hookSpecificOutput;
  assert.equal(firstEditOut.hookEventName, "PostToolUse");
  assert.match(firstEditOut.additionalContext, /report-silent-decisions/);
  assert.equal(postTool("Write", {}, { tool_input: { file_path: "src/app2.tsx" } }), "");
  for (const about of ["Commit", "I committed it, now push", "Open a pull request", "open a merge request", "Open a PR.", "/commit"]) {
    assert.match(JSON.parse(prompt(about)).hookSpecificOutput.additionalContext, /report-silent-decisions/, about);
  }
  // A longer word that only contains one of those words does not repeat it.
  for (const other of ["Fix the committee page", "Rename PushButton", "Improve the April report"]) assert.equal(prompt(other), "", other);

  // Failed Skill load keeps reminder; completed Skill load clears it.
  assert.equal(postTool("Skill", { isError: true }, { tool_input: { skill: "slow-design:report-silent-decisions" } }), "");
  assert.match(JSON.parse(prompt("Open a PR")).hookSpecificOutput.additionalContext, /report-silent-decisions/);
  assert.equal(postTool("Skill", {}, { tool_input: { skill: "slow-design:report-silent-decisions" } }), "");
  assert.equal(prompt("Open a PR"), "");

  // Another edit (including NotebookEdit) re-arms with a fresh PostToolUse note; Read of SKILL.md clears it.
  assert.match(
    JSON.parse(postTool("NotebookEdit", {}, { tool_input: { notebook_path: "notebooks/demo.ipynb" } })).hookSpecificOutput.additionalContext,
    /report-silent-decisions/,
  );
  assert.match(JSON.parse(prompt("Commit")).hookSpecificOutput.additionalContext, /report-silent-decisions/);
  assert.equal(postTool("Read", {}, { tool_input: { file_path: "/plugins/slow-down-design/skills/report-silent-decisions/SKILL.md" } }), "");
  assert.equal(prompt("Commit"), "");

  // Direct slash command clears it immediately; wait mode combines both reminders.
  prompt("/slow-design wait");
  assert.match(
    JSON.parse(postTool("Write", {}, { tool_input: { file_path: "src/modal.tsx" } })).hookSpecificOutput.additionalContext,
    /report-silent-decisions/,
  );
  const combined = JSON.parse(prompt("Commit")).hookSpecificOutput.additionalContext;
  assert.match(combined, /Slow design is set to wait/);
  assert.match(combined, /report-silent-decisions/);
  const afterSlash = JSON.parse(prompt("/slow-design:report-silent-decisions")).hookSpecificOutput.additionalContext;
  assert.match(afterSlash, /Slow design is set to wait/);
  assert.doesNotMatch(afterSlash, /Files were changed in this session/);

  // Subagent edits mark the owning session quietly (no reminder to the subagent),
  // subagent skill loads don't clear it, and delegation completion notifies the parent once.
  prompt("/slow-design auto");
  assert.equal(postTool("Write", {}, { agent_id: "sub-1", tool_input: { file_path: "src/child.tsx" } }), "");
  assert.equal(postTool("Skill", {}, { agent_id: "sub-1", tool_input: { skill: "report-silent-decisions" } }), "");
  const onAgentDone = JSON.parse(postTool("Agent", {}, { tool_input: { prompt: "Edit UI" } })).hookSpecificOutput;
  assert.equal(onAgentDone.hookEventName, "PostToolUse");
  assert.match(onAgentDone.additionalContext, /report-silent-decisions/);
  // A second parent edit or delegation completion does not repeat the same-turn notification.
  assert.equal(postTool("Edit", {}, { tool_input: { file_path: "src/parent.tsx" } }), "");
  assert.equal(postTool("Task", {}, { tool_input: { prompt: "More edits" } }), "");
  assert.match(JSON.parse(prompt("Commit")).hookSpecificOutput.additionalContext, /report-silent-decisions/);
  assert.equal(postTool("Skill", {}, { tool_input: { skill: "report-silent-decisions" } }), "");
  assert.equal(prompt("Commit"), "");

  // If a parent edits after a subagent edit before delegation notification fired, the parent still gets notified once.
  assert.equal(postTool("Write", {}, { agent_id: "sub-2", tool_input: { file_path: "src/child2.tsx" } }), "");
  assert.match(
    JSON.parse(postTool("Edit", {}, { tool_input: { file_path: "src/parent2.tsx" } })).hookSpecificOutput.additionalContext,
    /report-silent-decisions/,
  );
  assert.equal(postTool("Agent", {}, { tool_input: { prompt: "Done" } }), "");
  assert.equal(postTool("Skill", {}, { tool_input: { skill: "report-silent-decisions" } }), "");
  assert.equal(prompt("Commit"), "");

  // A subagent edit the parent has not been told about: the next prompt says it once, whatever it asks.
  assert.equal(postTool("Write", {}, { agent_id: "sub-3", tool_input: { file_path: "src/child3.tsx" } }), "");
  assert.match(JSON.parse(prompt("Explain this file")).hookSpecificOutput.additionalContext, /report-silent-decisions/);
  assert.equal(prompt("Explain this file"), "");
  assert.match(JSON.parse(prompt("Commit")).hookSpecificOutput.additionalContext, /report-silent-decisions/);
  assert.equal(postTool("Skill", {}, { tool_input: { skill: "report-silent-decisions" } }), "");

  // Other sessions stay isolated.
  assert.match(
    JSON.parse(postTool("Edit", {}, { session_id: "other-1", tool_input: { file_path: "src/other.tsx" } })).hookSpecificOutput.additionalContext,
    /report-silent-decisions/,
  );
  assert.equal(prompt("Commit"), "");
});
