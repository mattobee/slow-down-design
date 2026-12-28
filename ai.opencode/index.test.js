import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { registerHooks } from "node:module";

// Stub @opencode/plugin and @opencode/plugin/rpc so unit tests run with node --test and no dependencies.
const pluginStub = `data:text/javascript,${encodeURIComponent(`
export const Plugin = { define: (def) => def };
export const Skill = {
  ID: { make: (v) => v },
  Name: { make: (v) => v },
  Info: { fields: { path: { make: (v) => v } } },
};
`)}`;
const rpcStub = `data:text/javascript,${encodeURIComponent(`
export const Rpc = { define: (def) => def };
`)}`;

const tuiStub = `data:text/javascript,${encodeURIComponent(`
export const Plugin = { define: (def) => def };
`)}`;
const solidStub = `data:text/javascript,${encodeURIComponent(`
let active = null;
export function createSignal(init) {
  let value = init;
  const subs = new Set();
  const read = () => {
    if (active) subs.add(active);
    return value;
  };
  const write = (next) => {
    value = typeof next === "function" ? next(value) : next;
    for (const run of [...subs]) {
      subs.delete(run);
      run();
    }
  };
  return [read, write];
}
export function createEffect(fn) {
  const run = () => {
    const prev = active;
    active = run;
    try {
      fn();
    } finally {
      active = prev;
    }
  };
  run();
}
export function Show(props) {
  return () => (props.when ? props.children : null);
}
`)}`;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@opencode/plugin") return { url: pluginStub, shortCircuit: true };
    if (specifier === "@opencode/plugin/rpc") return { url: rpcStub, shortCircuit: true };
    if (specifier === "@opencode/plugin/tui") return { url: tuiStub, shortCircuit: true };
    if (specifier === "solid-js") return { url: solidStub, shortCircuit: true };
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith("/ai.opencode/tui.jsx")) {
      // Compile Solid JSX tags to getter-backed Show(...) calls without altering the expressions or label.
      const raw = readFileSync(new URL(url), "utf8");
      const source = raw.replace(
        /<Show\s+when=\{([^}]+)\}>\s*<text\s+fg=\{([^}]+)\}>([^<]+)<\/text>\s*<\/Show>/,
        (_, whenExpr, fgExpr, label) =>
          `Show({ get when() { return ${whenExpr}; }, get children() { return { tag: "text", fg: ${fgExpr}, text: ${JSON.stringify(label)} }; } })`,
      );
      if (source === raw) throw new Error("tui.jsx JSX did not match expected Solid elements");
      return { format: "module", source, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

const { createSignal } = await import("solid-js");
const { default: plugin, REMINDER, WRITE_GATE_REASON, SILENT_DECISIONS_REMINDER, loadSkills, parseArg, parseSkillFile } = await import("./index.js");
const { default: tuiPlugin } = await import("./tui.jsx");

const turnGuidance = readFileSync(new URL("../skills/think-before-designing/SKILL.md", import.meta.url), "utf8")
  .split("\n## Design decisions this turn\n")[1].trim();

function makeCtx(store = new Map()) {
  const skills = new Map();
  const commands = {};
  const hooks = {};
  const toolHooks = {};
  const synthetic = [];
  const emitted = [];
  let rpcImpl;

  const editor = {
    list: () => [...skills.values()],
    get: (id) => skills.get(id),
    add: (s) => skills.set(s.id, s),
    remove: (id) => skills.delete(id),
  };

  const ctx = {
    storage: {
      get: async (k) => store.get(k),
      set: async (k, v) => void store.set(k, v),
      remove: async (k) => void store.delete(k),
    },
    skill: {
      transform: async (fn) => {
        fn(editor);
        return { dispose: async () => {} };
      },
    },
    command: {
      transform: async (fn) => {
        fn({ add: (def) => (commands[def.name] = def) });
        return { dispose: async () => {} };
      },
    },
    rpc: {
      register: async (_def, impl) => {
        rpcImpl = impl;
        return {
          events: { emit: async (name, data) => emitted.push({ name, data }) },
          dispose: async () => {},
        };
      },
    },
    session: {
      hook: async (name, fn) => {
        hooks[name] = fn;
        return { dispose: async () => {} };
      },
      synthetic: async (msg) => {
        synthetic.push(msg);
      },
    },
    tool: {
      hook: async (name, fn) => {
        toolHooks[name] = fn;
        return { dispose: async () => {} };
      },
    },
  };

  return { ctx, store, skills, commands, hooks, toolHooks, synthetic, emitted, getRpc: () => rpcImpl };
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

test("parses SKILL.md frontmatter and body", () => {
  const parsed = parseSkillFile('---\nname: "Demo"\ndescription: "Does \\"things\\""\nlicense: MIT\n---\n\n# Body\nHello', "demo");
  assert.equal(parsed.id, "demo");
  assert.equal(parsed.name, "Demo");
  assert.equal(parsed.description, 'Does "things"');
  assert.equal(parsed.content, "# Body\nHello");

  const single = parseSkillFile("---\nname: 'It''s demo'\ndescription: 'Hi'\n---\nBody", "demo");
  assert.equal(single.name, "It's demo");
  assert.equal(single.description, "Hi");

  const bare = parseSkillFile("# Just body\n", "bare");
  assert.equal(bare.id, "bare");
  assert.equal(bare.name, "bare");
  assert.equal(bare.description, undefined);
  assert.equal(bare.content, "# Just body");
});

test("loads skills from disk and skips folders without SKILL.md", () => {
  const root = mkdtempSync(join(tmpdir(), "slow-design-skills-"));
  try {
    mkdirSync(join(root, "alpha"));
    writeFileSync(join(root, "alpha", "SKILL.md"), "---\nname: alpha\ndescription: Alpha skill\n---\nAlpha body\n");
    mkdirSync(join(root, "empty"));
    writeFileSync(join(root, "README.md"), "ignore me");
    const loaded = loadSkills(root);
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].id, "alpha");
    assert.equal(loaded[0].description, "Alpha skill");
    assert.equal(loaded[0].path, join(root, "alpha", "SKILL.md"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("registers all repo skills with their real SKILL.md paths", async () => {
  const env = makeCtx();
  await plugin.setup(env.ctx);
  assert.deepEqual([...env.skills.keys()], ["critique-design", "report-silent-decisions", "think-before-designing"]);
  for (const skill of env.skills.values()) {
    assert.ok(skill.description, `${skill.id} should have a description`);
    assert.ok(skill.content.length > 0, `${skill.id} should have body content`);
    assert.ok(skill.path.endsWith(`/skills/${skill.id}/SKILL.md`), `${skill.id} path should point to SKILL.md`);
  }
});

test("keeps an existing project skill with the same ID", async () => {
  const env = makeCtx();
  const existing = {
    id: "think-before-designing",
    name: "think-before-designing",
    description: "Project override",
    path: "/project/.opencode/skills/think-before-designing/SKILL.md",
    content: "Custom project instructions",
  };
  env.skills.set(existing.id, existing);

  await plugin.setup(env.ctx);
  assert.deepEqual(env.skills.get("think-before-designing"), existing);
  assert.ok(env.skills.has("critique-design"));
  assert.ok(env.skills.has("report-silent-decisions"));
});

test("adds final-reply guidance before tools run, and the wait reminder only in wait mode", async () => {
  const env = makeCtx();
  const cleanup = await plugin.setup(env.ctx);

  const eventA1 = { sessionID: "ses-a", system: [] };
  await env.hooks.context(eventA1);
  assert.deepEqual(eventA1.system.map((part) => part.text), [turnGuidance]);

  await env.commands["slow-design"].execute({ sessionID: "ses-a", prompt: { text: "wait" } });
  assert.deepEqual(await env.getRpc().getMode({ sessionID: "ses-a" }), { mode: "wait" });
  assert.deepEqual(await env.getRpc().getMode({ sessionID: "ses-b" }), { mode: "auto" });
  assert.deepEqual(env.emitted.at(-1), { name: "modeChanged", data: { sessionID: "ses-a", mode: "wait" } });
  assert.equal(env.synthetic.at(-1).resume, false);

  const eventA2 = { sessionID: "ses-a", system: [] };
  await env.hooks.context(eventA2);
  assert.deepEqual(eventA2.system.map((part) => part.text), [REMINDER, turnGuidance]);

  const eventB = { sessionID: "ses-b", system: [] };
  await env.hooks.context(eventB);
  assert.deepEqual(eventB.system.map((part) => part.text), [turnGuidance]);

  await env.commands["slow-design"].execute({ sessionID: "ses-a", prompt: { text: "auto" } });
  assert.deepEqual(await env.getRpc().getMode({ sessionID: "ses-a" }), { mode: "auto" });
  assert.deepEqual(env.emitted.at(-1), { name: "modeChanged", data: { sessionID: "ses-a", mode: "auto" } });
  assert.equal(env.store.has("session:ses-a"), false);

  const eventA3 = { sessionID: "ses-a", system: [] };
  await env.hooks.context(eventA3);
  assert.deepEqual(eventA3.system.map((part) => part.text), [turnGuidance]);

  await cleanup();
});

test("empty or unknown argument changes nothing and reports current mode", async () => {
  const env = makeCtx();
  await plugin.setup(env.ctx);

  await env.commands["slow-design"].execute({ sessionID: "ses-a", prompt: { text: "once" } });
  assert.equal(env.store.size, 0);
  assert.equal(env.emitted.length, 0);
  assert.match(env.synthetic.at(-1).text, /set to auto/i);
  assert.equal(env.synthetic.at(-1).resume, false);

  await env.commands["slow-design"].execute({ sessionID: "ses-a", prompt: { text: "on" } });
  await env.commands["slow-design"].execute({ sessionID: "ses-a", prompt: { text: "" } });
  assert.match(env.synthetic.at(-1).text, /set to wait/i);
});

test("serializes concurrent commands for the same session", async () => {
  const env = makeCtx();
  let releaseFirst;
  let firstStarted;
  const started = new Promise((r) => (firstStarted = r));
  const origSet = env.ctx.storage.set;
  let calls = 0;
  env.ctx.storage.set = async (k, v) => {
    calls += 1;
    if (calls === 1) {
      firstStarted();
      await new Promise((r) => (releaseFirst = r));
    }
    return origSet(k, v);
  };

  await plugin.setup(env.ctx);
  const cmd1 = env.commands["slow-design"].execute({ sessionID: "ses-a", prompt: { text: "wait" } });
  await started;
  const cmd2 = env.commands["slow-design"].execute({ sessionID: "ses-a", prompt: { text: "auto" } });
  releaseFirst();
  await Promise.all([cmd1, cmd2]);

  assert.deepEqual(await env.getRpc().getMode({ sessionID: "ses-a" }), { mode: "auto" });
  assert.deepEqual(
    env.emitted.map((e) => e.data.mode),
    ["wait", "auto"],
  );
  assert.deepEqual(
    env.synthetic.map((m) => m.text),
    ["Slow design set to wait.", "Slow design set to auto."],
  );
});

test("failed command rejects cleanly and leaves the session queue working", async () => {
  const env = makeCtx();
  const unhandled = [];
  const onUnhandled = (err) => unhandled.push(err);
  process.on("unhandledRejection", onUnhandled);
  try {
    const origSet = env.ctx.storage.set;
    let fail = true;
    env.ctx.storage.set = async (k, v) => {
      if (fail) {
        fail = false;
        throw new Error("disk full");
      }
      return origSet(k, v);
    };

    await plugin.setup(env.ctx);
    await assert.rejects(
      () => env.commands["slow-design"].execute({ sessionID: "ses-a", prompt: { text: "wait" } }),
      /disk full/,
    );
    await env.commands["slow-design"].execute({ sessionID: "ses-a", prompt: { text: "wait" } });
    assert.deepEqual(await env.getRpc().getMode({ sessionID: "ses-a" }), { mode: "wait" });
    await new Promise((r) => setImmediate(r));
    assert.equal(unhandled.length, 0);
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
});

test("tui tracks slot input.sessionID across switches and server.connected, and gates toasts by active route", async () => {
  const serverModes = { "ses-a": "wait", "ses-b": "auto" };
  const fetched = [];
  let onModeChanged;
  let onConnected;
  let renderSlot;
  let stopped = 0;
  const toasts = [];
  const [route, setRoute] = createSignal({ type: "session", sessionID: "ses-b" });
  const [promptSession, setPromptSession] = createSignal("ses-a");

  const cleanup = tuiPlugin.setup({
    client: {
      rpc: () => ({
        getMode: async ({ sessionID }) => {
          fetched.push(sessionID);
          return { mode: serverModes[sessionID] };
        },
        events: {
          on: (_event, cb) => {
            onModeChanged = cb;
            return () => (stopped += 1);
          },
        },
      }),
    },
    data: {
      on: (event, cb) => {
        if (event === "server.connected") onConnected = cb;
        return () => (stopped += 1);
      },
    },
    theme: { text: { base: "#fff" } },
    ui: {
      router: { current: route },
      toast: { show: (t) => toasts.push(t) },
      slot: ({ render }) => {
        renderSlot = render;
        return () => (stopped += 1);
      },
    },
  });

  // Mount once for ses-a even while the active route is ses-b.
  const readFooter = renderSlot({
    get sessionID() {
      return promptSession();
    },
  });
  assert.equal(readFooter(), null);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(fetched, ["ses-a"]);
  assert.deepEqual(readFooter(), { tag: "text", fg: "#fff", text: "Slow Design" });

  // Off-route event updates silently; active-route event shows a toast.
  onModeChanged({ data: { sessionID: "ses-a", mode: "auto" } });
  assert.equal(toasts.length, 0);
  assert.equal(readFooter(), null);

  onModeChanged({ data: { sessionID: "ses-b", mode: "wait" } });
  assert.equal(toasts.length, 1);

  // Switching the prompt's session refreshes the mounted footer automatically.
  setPromptSession("ses-b");
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(fetched, ["ses-a", "ses-b"]);
  assert.equal(readFooter(), null);

  // Switching back after a missed change refetches the prompt's session.
  serverModes["ses-a"] = "wait";
  setRoute({ type: "session", sessionID: "ses-a" });
  setPromptSession("ses-a");
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(fetched, ["ses-a", "ses-b", "ses-a"]);
  assert.deepEqual(readFooter(), { tag: "text", fg: "#fff", text: "Slow Design" });

  // Missed mode change while disconnected is picked up on server.connected.
  serverModes["ses-a"] = "auto";
  onConnected();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(fetched, ["ses-a", "ses-b", "ses-a", "ses-a"]);
  assert.equal(readFooter(), null);

  cleanup();
  assert.equal(stopped, 3);
});

test("write-gate blocks file writes in the same turn after think-before-designing loads, then unlocks on delivered reply", async () => {
  const env = makeCtx();
  await plugin.setup(env.ctx);
  const before = (tool, input = {}, sessionID = "ses-a") => env.toolHooks["execute.before"]({ sessionID, tool, input });
  const deliver = (messages, sessionID = "ses-a") => env.hooks.context({ sessionID, system: [], messages });

  // Auto mode never blocks.
  await before("skill", { id: "think-before-designing" });
  await before("write", { path: "src/settings.tsx" });

  // Wait mode lets non-design tasks (including reading evals files) edit freely.
  await env.commands["slow-design"].execute({ sessionID: "ses-a", prompt: { text: "wait" } });
  await env.hooks.prompt({ sessionID: "ses-a", messageID: "m1", prompt: { text: "Fix typo" }, delivery: "steer" });
  await deliver([{ id: "m1", role: "user" }]);
  await before("read", { path: "README.md" });
  await before("read", { path: "evals/think-before-designing/evals.json" });
  await before("edit", { path: "README.md" });

  // Loading think-before-designing arms the gate for this session only, including native `patch`.
  await env.hooks.prompt({ sessionID: "ses-a", messageID: "m2", prompt: { text: "Build settings page" }, delivery: "steer" });
  await deliver([{ id: "m1", role: "user" }, { id: "m2", role: "user" }]);
  await before("skill", { id: "think-before-designing" });
  await before("read", { path: "src/app.js" });
  for (const tool of ["write", "edit", "patch", "apply_patch", "multiedit"]) {
    await assert.rejects(() => before(tool, { path: "src/settings.tsx" }), new RegExp(WRITE_GATE_REASON));
  }

  // Other sessions (including subagent child sessions) are unaffected.
  await before("patch", { patchText: "" }, "ses-child");

  // Status check and reissuing `/slow-design wait` do not clear an active gate.
  await env.commands["slow-design"].execute({ sessionID: "ses-a", prompt: { text: "" } });
  await env.commands["slow-design"].execute({ sessionID: "ses-a", prompt: { text: "wait" } });
  await assert.rejects(() => before("write", { path: "src/settings.tsx" }), new RegExp(WRITE_GATE_REASON));

  // Queuing a follow-up prompt does NOT unlock writes before that message is delivered to the model.
  await env.hooks.prompt({ sessionID: "ses-a", messageID: "m3", prompt: { text: "Looks good, go ahead" }, delivery: "queue" });
  await deliver([{ id: "m1", role: "user" }, { id: "m2", role: "user" }]);
  await assert.rejects(() => before("patch", { patchText: "" }), new RegExp(WRITE_GATE_REASON));

  // Delivering the queued reply unlocks writes.
  await deliver([{ id: "m1", role: "user" }, { id: "m2", role: "user" }, { id: "m3", role: "user" }]);
  await before("patch", { patchText: "" });

  // A mixed steering batch (design-skill attachment followed by plain text) still arms the gate on delivery.
  await env.hooks.prompt({
    sessionID: "ses-a",
    messageID: "m4",
    prompt: { text: "Design an invite modal", skills: [{ id: "think-before-designing" }] },
    delivery: "steer",
  });
  await env.hooks.prompt({
    sessionID: "ses-a",
    messageID: "m4b",
    prompt: { text: "Also check mobile" },
    delivery: "steer",
  });
  await deliver([{ id: "m4", role: "user" }, { id: "m4b", role: "user" }]);
  await assert.rejects(() => before("write", { path: "src/modal.tsx" }), new RegExp(WRITE_GATE_REASON));

  // Reading a think-before-designing file directly re-arms the gate; switching to auto clears it.
  await env.hooks.prompt({ sessionID: "ses-a", messageID: "m5", prompt: { text: "Go ahead" }, delivery: "steer" });
  await deliver([{ id: "m5", role: "user" }]);
  await before("read", { path: "skills/think-before-designing/references/ground.md" });
  await assert.rejects(() => before("edit", { path: "src/modal.tsx" }), new RegExp(WRITE_GATE_REASON));
  await env.commands["slow-design"].execute({ sessionID: "ses-a", prompt: { text: "auto" } });
  await before("edit", { path: "src/modal.tsx" });
});

test("write-gate lifts when question tool completes with answers and stays armed on dismissal or empty answers", async () => {
  const env = makeCtx();
  await plugin.setup(env.ctx);
  const before = (tool, input = {}, sessionID = "ses-a") => env.toolHooks["execute.before"]({ sessionID, tool, input });
  const after = (event) => env.toolHooks["execute.after"](event);

  await env.commands["slow-design"].execute({ sessionID: "ses-a", prompt: { text: "wait" } });
  await before("skill", { id: "think-before-designing" });
  await assert.rejects(() => before("edit", { path: "src/settings.tsx" }), new RegExp(WRITE_GATE_REASON));

  // Dismissed, failed, cancelled, or empty question calls keep the gate armed.
  await after({ sessionID: "ses-a", tool: "question", status: "error", error: new Error("The user dismissed this question") });
  await assert.rejects(() => before("edit", { path: "src/settings.tsx" }), new RegExp(WRITE_GATE_REASON));

  for (const result of [
    { output: { answers: [] } },
    { output: { answers: [[]] } },
    { output: { answers: [["   "]] } },
    { output: { cancelled: true, answers: [["Option A"]] } },
    { metadata: { aborted: true, answers: [["Option A"]] } },
  ]) {
    await after({ sessionID: "ses-a", tool: "question", status: "completed", result });
    await assert.rejects(() => before("edit", { path: "src/settings.tsx" }), new RegExp(WRITE_GATE_REASON));
  }

  // Answering a question in another session does not clear this session's gate.
  await after({
    sessionID: "ses-other",
    tool: "question",
    status: "completed",
    result: { output: { answers: [["Option A"]] } },
  });
  await assert.rejects(() => before("edit", { path: "src/settings.tsx" }), new RegExp(WRITE_GATE_REASON));

  // Any non-empty answer lifts the gate without inspecting phrasing.
  await after({
    sessionID: "ses-a",
    tool: "question",
    status: "completed",
    result: { output: { answers: [["Option A"]] } },
  });
  await before("edit", { path: "src/settings.tsx" });

  // Rereading a skill reference in the same turn does not revoke approval, but a new turn resets it.
  await before("read", { path: "skills/think-before-designing/references/ground.md" });
  await before("edit", { path: "src/settings.tsx" });

  await env.hooks.prompt({ sessionID: "ses-a", messageID: "m-next", prompt: { text: "Now add billing" }, delivery: "steer" });
  await env.hooks.context({ sessionID: "ses-a", system: [], messages: [{ id: "m-next", role: "user" }] });
  await before("skill", { id: "think-before-designing" });
  await assert.rejects(() => before("edit", { path: "src/billing.tsx" }), new RegExp(WRITE_GATE_REASON));
});

test("sends the same reminder and write-gate reason as the Claude Code and Codex hook", () => {
  const hook = readFileSync(new URL("../scripts/slow-design-mode.sh", import.meta.url), "utf8");
  assert.ok(hook.includes(REMINDER));
  assert.ok(hook.includes(WRITE_GATE_REASON));
  assert.ok(hook.includes(SILENT_DECISIONS_REMINDER));
});

test("reminds about silent decisions after file edits until report-silent-decisions runs, and skips subagents", async () => {
  const env = makeCtx();
  const sessions = {
    "ses-a": { id: "ses-a" },
    "ses-b": { id: "ses-b" },
    "ses-child": { id: "ses-child", parentID: "ses-a" },
  };
  env.ctx.session.get = async ({ sessionID }) => sessions[sessionID];

  await plugin.setup(env.ctx);
  const after = (tool, input = {}, status = "completed", sessionID = "ses-a") =>
    env.toolHooks["execute.after"]({ sessionID, tool, input, status, result: {} });
  const getSystem = async (sessionID = "ses-a", messages = []) => {
    const system = [];
    await env.hooks.context({ sessionID, system, messages });
    return system.map((p) => p.text).filter((text) => text !== turnGuidance);
  };

  // No edit (or errored edit) -> no reminder.
  assert.deepEqual(await getSystem(), []);
  await after("write", { path: "src/app.tsx" }, "error");
  assert.deepEqual(await getSystem(), []);

  // Completed edit in auto mode -> reminder present for this session only.
  await after("edit", { path: "src/app.tsx" });
  assert.deepEqual(await getSystem("ses-a"), [SILENT_DECISIONS_REMINDER]);
  assert.deepEqual(await getSystem("ses-b"), []);

  // Failed skill load keeps the reminder; completed skill load clears it.
  await after("skill", { id: "report-silent-decisions" }, "error");
  assert.deepEqual(await getSystem(), [SILENT_DECISIONS_REMINDER]);
  await after("skill", { id: "report-silent-decisions" });
  assert.deepEqual(await getSystem(), []);

  // Another edit re-arms; reading SKILL.md clears it.
  await after("patch", { patchText: "" });
  assert.deepEqual(await getSystem(), [SILENT_DECISIONS_REMINDER]);
  await after("read", { path: "skills/report-silent-decisions/SKILL.md" });
  assert.deepEqual(await getSystem(), []);

  // Works alongside wait mode, and prompt attachment clears it on delivery.
  await env.commands["slow-design"].execute({ sessionID: "ses-a", prompt: { text: "wait" } });
  await after("write", { path: "src/modal.tsx" });
  assert.deepEqual(await getSystem(), [REMINDER, SILENT_DECISIONS_REMINDER]);
  await env.hooks.prompt({
    sessionID: "ses-a",
    messageID: "m-dec",
    prompt: { text: "Report decisions", skills: [{ id: "report-silent-decisions" }] },
  });
  assert.deepEqual(await getSystem("ses-a", [{ id: "m-dec", role: "user" }]), [REMINDER]);

  // Switching wait -> auto -> wait drops stale queued design skill attachments.
  await env.hooks.prompt({
    sessionID: "ses-a",
    messageID: "m-stale",
    prompt: { text: "Design something", skills: [{ id: "think-before-designing" }] },
  });
  await env.commands["slow-design"].execute({ sessionID: "ses-a", prompt: { text: "auto" } });
  await env.commands["slow-design"].execute({ sessionID: "ses-a", prompt: { text: "wait" } });
  await getSystem("ses-a", [{ id: "m-stale", role: "user" }]);
  await env.toolHooks["execute.before"]({ sessionID: "ses-a", tool: "edit", input: { path: "src/ok.tsx" } });

  // Subagent edits mark the parent session dirty without reminding the child session.
  await env.commands["slow-design"].execute({ sessionID: "ses-a", prompt: { text: "auto" } });
  await after("write", { path: "src/child.tsx" }, "completed", "ses-child");
  const childContext = { sessionID: "ses-child", system: [], messages: [] };
  await env.hooks.context(childContext);
  assert.deepEqual(childContext.system, []);
  assert.deepEqual(await getSystem("ses-a"), [SILENT_DECISIONS_REMINDER]);
  // A child loading report-silent-decisions does not clear the parent's dirty flag.
  await after("skill", { id: "report-silent-decisions" }, "completed", "ses-child");
  assert.deepEqual(await getSystem("ses-a"), [SILENT_DECISIONS_REMINDER]);

  // Dirty state survives a plugin/server restart via ctx.storage.
  const reloaded = makeCtx(env.store);
  await plugin.setup(reloaded.ctx);
  const reloadedSystem = [];
  await reloaded.hooks.context({ sessionID: "ses-a", system: reloadedSystem, messages: [] });
  assert.deepEqual(reloadedSystem.map((p) => p.text), [SILENT_DECISIONS_REMINDER, turnGuidance]);
});
