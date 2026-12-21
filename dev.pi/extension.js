// Slow design for Pi: /slow-design wait|auto, kept in the session, and a question tool for interactive runs.
// While set to wait, each prompt tells the agent to use the think-before-designing skill and wait for the user before making anything.
export const REMINDER =
  "Slow design is set to wait. When designing something new, whether a plan, spec, screen or code, use the think-before-designing skill and show the user what you wrote for each angle, then wait for them to agree or change something before you create or edit anything. If no one can answer, because you are running unattended, take your recommended options and carry on instead.";
export const WRITE_GATE_REASON =
  "Slow design is set to wait. Show the user what you wrote for each think-before-designing angle and wait for their reply before creating or editing anything.";
const ENTRY = "slow-design-mode";
const VALUES = ["wait", "auto"];
const OLD_NAMES = { on: "wait", off: "auto" }; // from before the rename
const WRITE_TOOLS = new Set(["write", "edit"]);
const DESIGN_SKILL_FILE_RE = /(?:^|\/)skills\/think-before-designing\/(?:skill\.md|references\/[^/]+\.md)$/i;
const OTHER = "Type your own answer...";
const canPrompt = (ctx) => Boolean(ctx?.hasUI && ctx?.mode === "tui");

function extractText(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .filter((part) => part?.type === "text" && typeof part.text === "string")
    .map((part) => part.text)
    .join("\n");
}

function isDiscussAnswer(text) {
  return /\bdiscuss\b/i.test(String(text || ""));
}

function extractFinalAnswers(details) {
  if (!details || typeof details !== "object") return null;
  if (details.cancelled === true || details.aborted === true) return null;
  const raw = details.answers;
  let last;
  if (Array.isArray(raw)) {
    if (raw.length === 0) return [];
    last = raw[raw.length - 1];
  } else if (raw && typeof raw === "object") {
    const entries = Object.values(raw);
    if (entries.length === 0) return [];
    last = entries[entries.length - 1];
  } else {
    return null;
  }
  const items = Array.isArray(last)
    ? last
    : last && typeof last === "object" && typeof last.answer === "string"
      ? [last.answer]
      : [last];
  return items.filter((item) => typeof item === "string" && item.trim().length > 0);
}

export function hasDesignSkillBlock(content) {
  return /^<skill\s+name="(?:[^"]*[:/])?think-before-designing"\s+location="[^"]+">\r?\n/i.test(extractText(content).trimStart());
}

export function isDesignSkillCall(toolName, input) {
  const name = String(toolName || "").toLowerCase();
  if (name === "read") {
    const path = String(input?.path || input?.file_path || input?.filePath || "").replaceAll("\\", "/");
    return DESIGN_SKILL_FILE_RE.test(path);
  }
  if (name === "skill") {
    const id = String(input?.id || input?.name || input?.skill || "").trim().toLowerCase();
    return id === "think-before-designing" || id.endsWith(":think-before-designing") || id.endsWith("/think-before-designing");
  }
  return false;
}

function formatAnswers(answers, cancelled) {
  const lines = answers.map((a) => `${a.question}\nAnswer: ${a.answer}`);
  if (cancelled) lines.push(answers.length ? "User cancelled the remaining questions." : "User cancelled the question prompt.");
  return lines.join("\n\n");
}

export const QUESTION_TOOL = {
  name: "question",
  label: "Question",
  description:
    "Ask the user one or more questions with selectable options. Put any recommended option first with '(Recommended)' in its label. Omit options only for a yes/no confirmation. A free-text option is added automatically.",
  promptSnippet: "Ask the user a question with selectable options",
  parameters: {
    type: "object",
    properties: {
      questions: {
        type: "array",
        description: "Questions to ask in order",
        minItems: 1,
        items: {
          type: "object",
          properties: {
            question: { type: "string", description: "Complete question to show the user" },
            header: { type: "string", description: "Optional short title" },
            options: {
              type: "array",
              description: "Choices to pick from; omit for a yes/no confirmation",
              items: {
                type: "object",
                properties: {
                  label: { type: "string", description: "Short option text" },
                  description: { type: "string", description: "One-line explanation or trade-off" },
                },
                required: ["label"],
              },
            },
          },
          required: ["question"],
        },
      },
    },
    required: ["questions"],
  },
  async execute(_toolCallId, params, signal, _onUpdate, ctx) {
    if (!canPrompt(ctx)) {
      return {
        content: [{ type: "text", text: "Interactive terminal UI is not available in this mode." }],
        details: undefined,
        isError: true,
      };
    }
    const questions = Array.isArray(params?.questions) ? params.questions : [];
    if (!questions.length) {
      return {
        content: [{ type: "text", text: "No questions provided." }],
        details: undefined,
        isError: true,
      };
    }

    const answers = [];
    for (const q of questions) {
      if (signal?.aborted) {
        return { content: [{ type: "text", text: formatAnswers(answers, true) }], details: { answers, cancelled: true } };
      }
      const title = q.header && !q.question.startsWith(q.header) ? `${q.header}: ${q.question}` : q.question;
      const hasOptions = Boolean(q.options?.length);
      const rawOptions = hasOptions ? q.options : [{ label: "Yes" }, { label: "No" }];
      const displays = rawOptions.map((opt) => (opt.description ? `${opt.label}: ${opt.description}` : opt.label));
      const choices = displays.map((display, idx) => `${idx + 1}. ${display}`);
      const labelCounts = new Map();
      for (const opt of rawOptions) labelCounts.set(opt.label, (labelCounts.get(opt.label) || 0) + 1);
      let values = rawOptions.map((opt, idx) => (labelCounts.get(opt.label) === 1 ? opt.label : displays[idx]));
      while (new Set(values).size < values.length) {
        const counts = new Map();
        for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
        values = values.map((v, idx) => (counts.get(v) === 1 ? v : choices[idx]));
      }
      const answerByRow = new Map(choices.map((row, idx) => [row, values[idx]]));
      const canInput = hasOptions && typeof ctx.ui?.input === "function";
      const menu = canInput ? [...choices, OTHER] : choices;

      let answer;
      while (true) {
        const picked = await ctx.ui.select(title, menu, { signal });
        if (picked === undefined || signal?.aborted) {
          return { content: [{ type: "text", text: formatAnswers(answers, true) }], details: { answers, cancelled: true } };
        }
        if (!canInput || picked !== OTHER) {
          answer = answerByRow.get(picked) ?? picked;
          break;
        }
        const typed = await ctx.ui.input(title, "Type your answer...", { signal });
        if (signal?.aborted) {
          return { content: [{ type: "text", text: formatAnswers(answers, true) }], details: { answers, cancelled: true } };
        }
        if (typed !== undefined && typed.trim()) {
          answer = typed.trim();
          break;
        }
      }
      answers.push({ question: q.question, answer });
    }

    return { content: [{ type: "text", text: formatAnswers(answers, false) }], details: { answers, cancelled: false } };
  },
};

export function parseArg(text) {
  const [arg] = String(text || "").trim().toLowerCase().split(/\s+/);
  return VALUES.includes(arg) ? arg : Object.hasOwn(OLD_NAMES, arg) ? OLD_NAMES[arg] : null;
}

export function completeArgs(prefix) {
  const typed = String(prefix || "").trim().toLowerCase();
  const values = VALUES.filter((v) => v.startsWith(typed));
  return values.length ? values.map((value) => ({ value, label: value })) : null;
}

// The latest saved setting in the session wins. A session without one is auto.
// The saved data keeps its old "on" field, so sessions saved before the rename still restore.
export function isOn(entries) {
  if (!Array.isArray(entries)) return false;
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    const entry = entries[i];
    if (entry?.type === "custom" && entry?.customType === ENTRY) return entry?.data?.on === true;
  }
  return false;
}

export default function slowDesign(pi) {
  let on = false;
  let registeredQuestion = false;
  let armed = false;
  let approved = false;

  const showStatus = (ctx) => ctx?.ui?.setStatus?.("slow-design", on ? "Slow Design" : undefined);
  const restore = (ctx) => {
    const sessions = ctx?.sessionManager;
    on = isOn(sessions?.getBranch?.() || sessions?.getEntries?.());
    armed = false;
    approved = false;
    showStatus(ctx);
  };

  pi.registerCommand("slow-design", {
    description: "Set slow design for this session: wait for you before making anything, or auto",
    getArgumentCompletions: completeArgs,
    handler: async (args, ctx) => {
      const arg = parseArg(args);
      if (!arg) {
        ctx?.ui?.notify?.(`Slow design is set to ${on ? "wait" : "auto"}. Use /slow-design wait or /slow-design auto.`, "info");
        return;
      }
      on = arg === "wait";
      if (!on) {
        armed = false;
        approved = false;
      }
      pi.appendEntry(ENTRY, { on });
      showStatus(ctx);
      ctx?.ui?.notify?.(`Slow design set to ${arg}.`, "info");
    },
  });

  // Pi sends session_start on /new, /resume and /fork, and session_tree when moving in the tree.
  pi.on("session_start", async (_event, ctx) => {
    if (canPrompt(ctx) && !registeredQuestion && !pi.getAllTools?.().some((t) => t.name === QUESTION_TOOL.name)) {
      registeredQuestion = true;
      pi.registerTool?.(QUESTION_TOOL);
    }
    restore(ctx);
  });
  pi.on("session_tree", async (_event, ctx) => restore(ctx));

  // Reset only when a user message is delivered (not when a follow-up is merely queued),
  // and arm immediately if /skill:think-before-designing was expanded into that message.
  pi.on("message_start", async (event, ctx) => {
    if (event?.message?.role !== "user") return;
    approved = false;
    armed = on && canPrompt(ctx) && hasDesignSkillBlock(event.message.content);
  });

  pi.on("before_agent_start", async (event) => {
    const sections = event?.systemPromptOptions?.sections;
    if (sections && typeof sections === "object") {
      if (on) sections["slow-design"] = REMINDER;
      else delete sections["slow-design"];
      return;
    }
    if (!on) return;
    const base = event?.systemPrompt ? `${event.systemPrompt}\n\n` : "";
    return { systemPrompt: `${base}${REMINDER}` };
  });

  pi.on("tool_call", async (event, ctx) => {
    if (!on || !canPrompt(ctx)) return;
    if (isDesignSkillCall(event?.toolName, event?.input)) {
      if (!approved) armed = true;
      return;
    }
    if (armed && WRITE_TOOLS.has(String(event?.toolName || "").toLowerCase())) {
      return { block: true, reason: WRITE_GATE_REASON };
    }
  });

  pi.on("tool_result", async (event) => {
    if (!armed || String(event?.toolName || "").toLowerCase() !== QUESTION_TOOL.name) return;
    if (event.isError) return;
    const answers = extractFinalAnswers(event.details);
    if (answers && answers.length > 0 && !answers.some(isDiscussAnswer)) {
      armed = false;
      approved = true;
    }
  });
}
