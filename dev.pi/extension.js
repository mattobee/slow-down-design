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
const APPROVAL_QUESTION_RE =
  /\b(?:go\s+ahead|proceed|move\s+forward|discuss(?:\s+(?:it|this))?\s+further|or\s+discuss|approve|ready\s+to\s+(?:go\s+ahead|proceed|build|implement|start|edit|create|make)|(?:should|shall)\s+i\s+(?:go\s+ahead|proceed|build|implement|start|edit|create|make))\b/i;
const APPROVAL_OPTION_RE = /\b(?:go\s+ahead\s+as\s+(?:written|proposed|planned)|discuss(?:\s+(?:it|this))?\s+further)\b/i;
const HOLD_ANSWER_RE =
  /^(?:no|nope|nah|not|hold\s+on|hold\s+off|wait|stop|cancel|pause|skip|reject|decline)\b|\b(?:discuss|talk\s+(?:it\s+|this\s+)?through|let'?s\s+talk|(?:don'?t|do\s+not|wouldn'?t|shouldn'?t)\s+(?:go\s+ahead|proceed|edit|write|build|change|make|start)|not\s+(?:yet|ready|now)|hold\s+(?:on|off)|changes?\s+first|rethink|reconsider)\b/i;
const AFFIRMATIVE_ANSWER_RE =
  /^(?:yes|yeah|yep|yup|sure|ok|okay|lgtm|approved?|confirmed?|go\s+ahead|proceed|continue|carry\s+on|move\s+forward|start|build(?:\s+it)?|implement(?:\s+it)?|do\s+it|make\s+it|ship\s+it|looks?\s+good|sounds?\s+good|all\s+good|fine(?:\s+by\s+me)?|good\s+to\s+go)\b|\b(?:go\s+ahead|proceed(?:\s+as\s+(?:written|proposed|planned))?|looks?\s+good|sounds?\s+good|good\s+to\s+go|lgtm|approved?)\b/i;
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

function shouldDisarmFromQuestion(details, input) {
  if (!details || typeof details !== "object") return false;
  if (details.cancelled === true || details.aborted === true) return false;
  const raw = details.answers;
  const questions =
    Array.isArray(input?.questions) && input.questions.length > 0
      ? input.questions
      : Array.isArray(details.questions) && details.questions.length > 0
        ? details.questions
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
  let inUserBatch = false;

  const showStatus = (ctx) => ctx?.ui?.setStatus?.("slow-design", on ? "Slow Design" : undefined);
  const restore = (ctx) => {
    const sessions = ctx?.sessionManager;
    on = isOn(sessions?.getBranch?.() || sessions?.getEntries?.());
    armed = false;
    approved = false;
    inUserBatch = false;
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
        inUserBatch = false;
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
  pi.on("turn_start", async () => {
    inUserBatch = false;
  });
  pi.on("turn_end", async () => {
    inUserBatch = false;
  });

  // Reset once per delivered user-message batch (not when a follow-up is merely queued),
  // and accumulate /skill:think-before-designing detections across all user messages in that batch.
  pi.on("message_start", async (event, ctx) => {
    const role = event?.message?.role;
    if (role === "assistant") {
      inUserBatch = false;
      return;
    }
    if (role !== "user") return;
    if (!inUserBatch) {
      inUserBatch = true;
      approved = false;
      armed = false;
    }
    if (on && canPrompt(ctx) && hasDesignSkillBlock(event.message.content)) {
      armed = true;
    }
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
    inUserBatch = false;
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
    inUserBatch = false;
    if (!armed || String(event?.toolName || "").toLowerCase() !== QUESTION_TOOL.name) return;
    if (event.isError) return;
    if (shouldDisarmFromQuestion(event.details, event.input)) {
      armed = false;
      approved = true;
    }
  });
}
