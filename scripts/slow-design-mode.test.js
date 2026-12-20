// Runs the hook and the status line script the way Claude Code does, with a throwaway config folder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = (name) => fileURLToPath(new URL(name, import.meta.url));

function setUp(t, name = "slow design-") {
  const config = mkdtempSync(join(tmpdir(), name));
  t.after(() => rmSync(config, { recursive: true, force: true }));
  const env = { PATH: process.env.PATH, HOME: config, CLAUDE_CONFIG_DIR: config, CLAUDE_PLUGIN_DATA: join(config, "plugins/data/slow-design-slow-down-design") };
  const run = (name, input) => execFileSync("sh", [script(name)], { env, input, encoding: "utf8" });
  return {
    prompt: (text, session = "a-1") => run("slow-design-mode.sh", JSON.stringify({ session_id: session, hook_event_name: "UserPromptSubmit", prompt: text })),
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
