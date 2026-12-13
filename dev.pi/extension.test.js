import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import slowDesign, { REMINDER, completeArgs, isOn, parseArg } from "./extension.js";

function fakePi() {
  const pi = { commands: {}, handlers: {}, entries: [] };
  pi.registerCommand = (name, spec) => (pi.commands[name] = spec);
  pi.on = (event, fn) => (pi.handlers[event] = fn);
  pi.appendEntry = (customType, data) => pi.entries.push({ type: "custom", customType, data });
  slowDesign(pi);
  return pi;
}

test("parses only on and off", () => {
  assert.equal(parseArg(" On "), "on");
  assert.equal(parseArg("off"), "off");
  assert.equal(parseArg("on on"), "on");
  assert.equal(parseArg("once"), null);
  assert.equal(parseArg(""), null);
});

test("completes on and off", () => {
  assert.deepEqual(completeArgs("o").map((c) => c.value), ["on", "off"]);
  assert.equal(completeArgs("x"), null);
});

test("latest saved setting wins, default off", () => {
  const e = (on) => ({ type: "custom", customType: "slow-design-mode", data: { on } });
  assert.equal(isOn(undefined), false);
  assert.equal(isOn([e(true)]), true);
  assert.equal(isOn([e(true), { type: "message" }, e(false)]), false);
});

test("adds the reminder only while on", async () => {
  const pi = fakePi();
  const sections = {};
  await pi.handlers.before_agent_start({ systemPromptOptions: { sections } });
  assert.equal(sections["slow-design"], undefined);

  await pi.commands["slow-design"].handler("on", {});
  await pi.handlers.before_agent_start({ systemPromptOptions: { sections } });
  assert.match(sections["slow-design"], /think-before-designing/);
  const replaced = await pi.handlers.before_agent_start({ systemPrompt: "base" });
  assert.match(replaced.systemPrompt, /^base\n\nSlow design mode is on/);

  await pi.commands["slow-design"].handler("off", {});
  await pi.handlers.before_agent_start({ systemPromptOptions: { sections } });
  assert.equal(sections["slow-design"], undefined);
  assert.equal(await pi.handlers.before_agent_start({ systemPrompt: "base" }), undefined);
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
