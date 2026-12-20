// Slow design for OpenCode V2: registers the repo skills and /slow-design wait|auto per session.
// While set to wait, each model call adds the reminder to use think-before-designing and wait before making anything.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Plugin, Skill } from "@opencode/plugin";
import { SlowDesignRpc } from "./rpc.js";

export const REMINDER =
  "Slow design is set to wait. When designing something new, whether a plan, spec, screen or code, use the think-before-designing skill and show the user what you wrote for each angle, then stop. Wait for the user to agree or change something before you create or edit anything. If no one can answer, because you are running unattended, take your recommended options and carry on instead.";

const VALUES = ["wait", "auto"];
const OLD_NAMES = { on: "wait", off: "auto" }; // from before the rename
const SKILLS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "skills");

export function parseArg(text) {
  const [arg] = String(text || "").trim().toLowerCase().split(/\s+/);
  return VALUES.includes(arg) ? arg : Object.hasOwn(OLD_NAMES, arg) ? OLD_NAMES[arg] : null;
}

function unquote(value) {
  const trimmed = value.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed.slice(1, -1);
    }
  }
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replaceAll("''", "'");
  }
  return trimmed;
}

export function parseSkillFile(raw, fallbackId) {
  const normalized = String(raw).replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) {
    return { id: fallbackId, name: fallbackId, description: undefined, content: normalized.trim() };
  }
  const end = normalized.indexOf("\n---\n", 4);
  if (end === -1) {
    return { id: fallbackId, name: fallbackId, description: undefined, content: normalized.trim() };
  }
  const header = normalized.slice(4, end);
  const content = normalized.slice(end + 5).replace(/^\n+/, "");
  const fields = {};
  for (const line of header.split("\n")) {
    const match = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (match) fields[match[1]] = unquote(match[2]);
  }
  return {
    id: fallbackId,
    name: fields.name || fallbackId,
    description: fields.description || undefined,
    content,
  };
}

export function loadSkills(dir = SKILLS_DIR) {
  const skills = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const path = join(dir, entry.name, "SKILL.md");
    let raw;
    try {
      raw = readFileSync(path, "utf8");
    } catch (error) {
      if (error?.code === "ENOENT") continue;
      throw error;
    }
    const parsed = parseSkillFile(raw, entry.name);
    skills.push({ ...parsed, path });
  }
  return skills.sort((a, b) => a.id.localeCompare(b.id));
}

function storageKey(sessionID) {
  return `session:${sessionID}`;
}

export default Plugin.define({
  id: "slow-design",
  async setup(ctx) {
    const skills = loadSkills();

    const getMode = async (sessionID) => {
      if (!sessionID) return "auto";
      const stored = await ctx.storage.get(storageKey(sessionID));
      return stored === "wait" ? "wait" : "auto";
    };

    const setMode = async (sessionID, mode) => {
      if (mode === "wait") await ctx.storage.set(storageKey(sessionID), "wait");
      else await ctx.storage.remove(storageKey(sessionID));
    };

    const queues = new Map();
    const runForSession = (sessionID, task) => {
      const prev = queues.get(sessionID) ?? Promise.resolve();
      const next = prev.then(task, task);
      const tracked = next.finally(() => {
        if (queues.get(sessionID) === tracked) queues.delete(sessionID);
      });
      queues.set(sessionID, tracked);
      return tracked;
    };

    const registrations = [];

    registrations.push(
      await ctx.skill.transform((editor) => {
        for (const skill of skills) {
          if (editor.get(skill.id)) editor.remove(skill.id);
          const entry = {
            id: Skill.ID.make(skill.id),
            name: Skill.Name.make(skill.name),
            path: Skill.Info.fields.path.make(skill.path),
            content: skill.content,
          };
          if (skill.description) entry.description = skill.description;
          editor.add(entry);
        }
      }),
    );

    const rpc = await ctx.rpc.register(SlowDesignRpc, {
      getMode: async (input) => {
        const { sessionID } = input;
        return { mode: await getMode(sessionID) };
      },
    });
    registrations.push(rpc);

    registrations.push(
      await ctx.command.transform((editor) => {
        editor.add({
          name: "slow-design",
          description: "Set slow design for this session: wait for you before making anything, or auto",
          execute: async ({ sessionID, prompt }) =>
            runForSession(sessionID, async () => {
              const arg = parseArg(prompt?.text);
              if (!arg) {
                const current = await getMode(sessionID);
                await ctx.session.synthetic({
                  sessionID,
                  description: `Slow design: ${current}`,
                  text: `Slow design is set to ${current}. Use /slow-design wait or /slow-design auto.`,
                  resume: false,
                });
                return;
              }
              await setMode(sessionID, arg);
              await rpc.events.emit("modeChanged", { sessionID, mode: arg });
              await ctx.session.synthetic({
                sessionID,
                description: `Slow design set to ${arg}`,
                text: `Slow design set to ${arg}.`,
                resume: false,
              });
            }),
        });
      }),
    );

    registrations.push(
      await ctx.session.hook("context", async (event) => {
        if ((await getMode(event.sessionID)) === "wait") {
          event.system.push({ type: "text", text: REMINDER });
        }
      }),
    );

    return async () => {
      for (const reg of registrations.reverse()) {
        await reg.dispose();
      }
    };
  },
});
