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
const APPROVAL_QUESTION_RE =
  /\b(?:go\s+ahead|proceed|move\s+forward|discuss(?:\s+(?:it|this))?\s+further|or\s+discuss|approve|ready\s+to\s+(?:go\s+ahead|proceed|build|implement|start|edit|create|make)|(?:should|shall)\s+i\s+(?:go\s+ahead|proceed|build|implement|start|edit|create|make))\b/i;
const APPROVAL_OPTION_RE = /\b(?:go\s+ahead\s+as\s+(?:written|proposed|planned)|discuss(?:\s+(?:it|this))?\s+further)\b/i;
const HOLD_ANSWER_RE =
  /^(?:no|nope|nah|not|hold\s+on|hold\s+off|wait|stop|cancel|pause|skip|reject|decline)\b|\b(?:discuss|talk\s+(?:it\s+|this\s+)?through|let'?s\s+talk|(?:don'?t|do\s+not|wouldn'?t|shouldn'?t)\s+(?:go\s+ahead|proceed|edit|write|build|change|make|start)|not\s+(?:yet|ready|now)|hold\s+(?:on|off)|changes?\s+first|rethink|reconsider)\b/i;
const AFFIRMATIVE_ANSWER_RE =
  /^(?:yes|yeah|yep|yup|sure|ok|okay|lgtm|approved?|confirmed?|go\s+ahead|proceed|continue|carry\s+on|move\s+forward|start|build(?:\s+it)?|implement(?:\s+it)?|do\s+it|make\s+it|ship\s+it|looks?\s+good|sounds?\s+good|all\s+good|fine(?:\s+by\s+me)?|good\s+to\s+go)\b|\b(?:go\s+ahead|proceed(?:\s+as\s+(?:written|proposed|planned))?|looks?\s+good|sounds?\s+good|good\s+to\s+go|lgtm|approved?)\b/i;
const SKILLS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "skills");

function isDesignSkillId(raw) {
  const id = String(raw || "").trim().toLowerCase();
  return id === "think-before-designing" || id.endsWith(":think-before-designing") || id.endsWith("/think-before-designing");
}

function hasDesignSkillAttachment(skills) {
  return Array.isArray(skills) && skills.some((item) => isDesignSkillId(item?.id || item?.name));
}

function cleanAnswer(text) {
  return String(text || "").trim().replace(/^\d+\.\s+/, "");
}

function isApprovalQuestion(questionText, options) {
  if (APPROVAL_QUESTION_RE.test(String(questionText || ""))) return true;
  if (!Array.isArray(options)) return false;
  return options.some((opt) => {
    const label = typeof opt === "string" ? opt : opt?.label;
    return typeof label === "string" && APPROVAL_OPTION_RE.test(label);
  });
}

function isHoldAnswer(text) {
  return HOLD_ANSWER_RE.test(cleanAnswer(text));
}

function isAffirmativeAnswer(text) {
  const cleaned = cleanAnswer(text);
  return cleaned.length > 0 && AFFIRMATIVE_ANSWER_RE.test(cleaned);
}

function extractEntryValues(entry) {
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

function shouldDisarmFromQuestion(result, questionsInput) {
  const raw = result?.output?.answers ?? result?.metadata?.answers;
  const questions =
    Array.isArray(questionsInput) && questionsInput.length > 0
      ? questionsInput
      : Array.isArray(result?.output?.questions) && result.output.questions.length > 0
        ? result.output.questions
        : Array.isArray(result?.metadata?.questions) && result.metadata.questions.length > 0
          ? result.metadata.questions
          : null;

  let questionText = "";
  let options = [];
  let values = [];

  if (questions) {
    const lastQ = questions[questions.length - 1];
    if (!lastQ || typeof lastQ !== "object" || typeof lastQ.question !== "string") return false;
    questionText = lastQ.question;
    options = Array.isArray(lastQ.options) ? lastQ.options : [];
    if (Array.isArray(raw)) {
      if (raw.length < questions.length) return false;
      values = extractEntryValues(raw[raw.length - 1]);
    } else if (raw && typeof raw === "object") {
      if (!Object.hasOwn(raw, questionText)) return false;
      values = extractEntryValues(raw[questionText]);
    } else {
      return false;
    }
  } else if (Array.isArray(raw) && raw.length > 0) {
    const last = raw[raw.length - 1];
    if (!last || typeof last !== "object" || typeof last.question !== "string") return false;
    questionText = last.question;
    options = Array.isArray(last.options) ? last.options : [];
    values = extractEntryValues(last);
  } else if (raw && typeof raw === "object") {
    const entries = Object.entries(raw);
    if (entries.length === 0) return false;
    const [qText, val] = entries[entries.length - 1];
    questionText = qText;
    values = extractEntryValues(val);
  } else {
    return false;
  }

  return (
    isApprovalQuestion(questionText, options) &&
    values.length > 0 &&
    values.some(isAffirmativeAnswer) &&
    !values.some(isHoldAnswer)
  );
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
    const pendingQuestions = new Map();
    const rememberQuestion = (sessionID, callID, input) => {
      if (!sessionID || !Array.isArray(input?.questions)) return;
      let calls = pendingQuestions.get(sessionID);
      if (!calls) {
        calls = new Map();
        pendingQuestions.set(sessionID, calls);
      }
      calls.set(callID ?? "_", input.questions);
    };
    const takeQuestion = (sessionID, callID) => {
      const calls = pendingQuestions.get(sessionID);
      if (!calls) return undefined;
      let questions;
      if (callID !== undefined && calls.has(callID)) {
        questions = calls.get(callID);
        calls.delete(callID);
      } else {
        const lastKey = Array.from(calls.keys()).pop();
        if (lastKey !== undefined) {
          questions = calls.get(lastKey);
          calls.delete(lastKey);
        }
      }
      if (calls.size === 0) pendingQuestions.delete(sessionID);
      return questions;
    };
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
                pendingQuestions.delete(sessionID);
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
            pendingQuestions.delete(event.sessionID);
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
          pendingQuestions.delete(event.sessionID);
          return;
        }
        if (isDesignSkillCall(event.tool, event.input)) {
          if (!approved.has(event.sessionID)) armed.add(event.sessionID);
          return;
        }
        const toolName = String(event.tool || "").toLowerCase();
        if (toolName === "question" && armed.has(event.sessionID)) {
          rememberQuestion(event.sessionID, event.callID, event.input);
          return;
        }
        if (armed.has(event.sessionID) && WRITE_TOOLS.has(toolName)) {
          throw new Error(WRITE_GATE_REASON);
        }
      }),
    );

    registrations.push(
      await ctx.tool.hook("execute.after", async (event) => {
        if (String(event?.tool || "").toLowerCase() !== "question") return;
        const remembered = takeQuestion(event?.sessionID, event?.callID);
        if (!event?.sessionID || !armed.has(event.sessionID)) return;
        const questions = event.input?.questions ?? remembered;
        if (event.status === "completed" && shouldDisarmFromQuestion(event.result, questions)) {
          armed.delete(event.sessionID);
          approved.add(event.sessionID);
        }
      }),
    );

    return async () => {
      armed.clear();
      approved.clear();
      pendingPrompts.clear();
      pendingQuestions.clear();
      for (const reg of registrations.reverse()) {
        await reg.dispose();
      }
    };
  },
});
