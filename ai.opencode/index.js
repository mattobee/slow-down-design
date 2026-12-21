// Slow design for OpenCode V2: registers the repo skills and /slow-design wait|auto per session.
// While set to wait, each model call adds the reminder to use think-before-designing and wait before making anything.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Plugin, Skill } from "@opencode/plugin";
import { SlowDesignRpc } from "./rpc.js";

export const REMINDER =
  "Slow design is set to wait. When designing something new, whether a plan, spec, screen or code, use the think-before-designing skill and show the user what you wrote for each angle, then wait for them to agree or change something before you create or edit anything. If no one can answer, because you are running unattended, take your recommended options and carry on instead.";
export const WRITE_GATE_REASON =
  "Slow design is set to wait. Show the user what you wrote for each think-before-designing angle and wait for their reply before creating or editing anything.";

const VALUES = ["wait", "auto"];
const OLD_NAMES = { on: "wait", off: "auto" }; // from before the rename
const WRITE_TOOLS = new Set(["write", "edit", "patch", "apply_patch", "multiedit"]);
const DESIGN_SKILL_FILE_RE = /(?:^|\/)skills\/think-before-designing\/(?:skill\.md|references\/[^/]+\.md)$/i;
const SKILLS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "skills");

function isDesignSkillId(raw) {
  const id = String(raw || "").trim().toLowerCase();
  return id === "think-before-designing" || id.endsWith(":think-before-designing") || id.endsWith("/think-before-designing");
}

function hasDesignSkillAttachment(skills) {
  return Array.isArray(skills) && skills.some((item) => isDesignSkillId(item?.id || item?.name));
}

function extractAnswerValues(entry) {
  const items =
    typeof entry === "string"
      ? [entry]
      : Array.isArray(entry)
        ? entry
        : entry && typeof entry === "object" && typeof entry.answer === "string"
          ? [entry.answer]
          : [];
  return items.filter((item) => typeof item === "string" && item.trim().length > 0);
}

function hasQuestionAnswer(result) {
  if (
    result?.output?.cancelled === true ||
    result?.output?.aborted === true ||
    result?.metadata?.cancelled === true ||
    result?.metadata?.aborted === true
  ) {
    return false;
  }
  const raw = result?.output?.answers ?? result?.metadata?.answers;
  const entries = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? Object.values(raw) : [];
  return entries.some((entry) => extractAnswerValues(entry).length > 0);
}

export function isDesignSkillCall(tool, input) {
  const name = String(tool || "").toLowerCase();
  if (name === "skill") {
    return isDesignSkillId(input?.id || input?.name || input?.skill);
  }
  if (name === "read") {
    const path = String(input?.path || input?.filePath || input?.file_path || "").replaceAll("\\", "/");
    return DESIGN_SKILL_FILE_RE.test(path);
  }
  return false;
}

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
    const armed = new Set();
    const approved = new Set();
    const pendingPrompts = new Map();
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
          if (editor.get(skill.id)) continue;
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
              if (arg !== "wait") {
                armed.delete(sessionID);
                approved.delete(sessionID);
                pendingPrompts.delete(sessionID);
              }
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
        const mode = await getMode(event.sessionID);
        const pending = pendingPrompts.get(event.sessionID);
        if (pending?.size && Array.isArray(event.messages)) {
          let deliveredAny = false;
          let deliveredDesignSkill = false;
          for (const msg of event.messages) {
            if (msg?.id && pending.has(msg.id)) {
              deliveredAny = true;
              deliveredDesignSkill = deliveredDesignSkill || pending.get(msg.id);
              pending.delete(msg.id);
            }
          }
          if (pending.size === 0) pendingPrompts.delete(event.sessionID);
          if (deliveredAny) {
            approved.delete(event.sessionID);
            if (mode === "wait" && deliveredDesignSkill) armed.add(event.sessionID);
            else armed.delete(event.sessionID);
          }
        }
        if (mode === "wait") {
          event.system.push({ type: "text", text: REMINDER });
        }
      }),
    );

    registrations.push(
      await ctx.session.hook("prompt", async (event) => {
        if (!event?.sessionID || !event?.messageID) return;
        if ((await getMode(event.sessionID)) !== "wait") return;
        let pending = pendingPrompts.get(event.sessionID);
        if (!pending) {
          pending = new Map();
          pendingPrompts.set(event.sessionID, pending);
        }
        pending.set(event.messageID, hasDesignSkillAttachment(event.prompt?.skills));
      }),
    );

    // shortcut: OpenCode V2 server plugins cannot distinguish headless `opencode run` on the shared server,
    // though new headless sessions and subagent child sessions start in auto mode.
    registrations.push(
      await ctx.tool.hook("execute.before", async (event) => {
        if (!event?.sessionID) return;
        if ((await getMode(event.sessionID)) !== "wait") {
          armed.delete(event.sessionID);
          approved.delete(event.sessionID);
          pendingPrompts.delete(event.sessionID);
          return;
        }
        if (isDesignSkillCall(event.tool, event.input)) {
          if (!approved.has(event.sessionID)) armed.add(event.sessionID);
          return;
        }
        if (armed.has(event.sessionID) && WRITE_TOOLS.has(String(event.tool || "").toLowerCase())) {
          throw new Error(WRITE_GATE_REASON);
        }
      }),
    );

    registrations.push(
      await ctx.tool.hook("execute.after", async (event) => {
        if (!event?.sessionID || !armed.has(event.sessionID)) return;
        if (String(event.tool || "").toLowerCase() !== "question") return;
        if (event.status === "completed" && hasQuestionAnswer(event.result)) {
          armed.delete(event.sessionID);
          approved.add(event.sessionID);
        }
      }),
    );

    return async () => {
      armed.clear();
      approved.clear();
      pendingPrompts.clear();
      for (const reg of registrations.reverse()) {
        await reg.dispose();
      }
    };
  },
});
