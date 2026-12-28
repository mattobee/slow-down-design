// Slow design for Pi: /slow-design wait|auto, kept in the session, and a question tool for interactive runs.
// While set to wait, each prompt tells the agent to use the think-before-designing skill and wait for the user before making anything.
export const REMINDER =
  "Slow design is set to wait. When designing something new, whether a plan, spec, screen or code, use the think-before-designing skill and show the user what you wrote for each angle, then wait for them to agree or change something before you create or edit anything. If no one can answer, follow the skill's unattended fallback. For an unresolved choice that could credibly cause serious harm to people that's hard to undo, keep the safer existing state, do any separate safe work, and say what you deferred and why. For other choices, take your recommended options and carry on as the skill directs.";
export const WRITE_GATE_REASON =
  "Slow design is set to wait. Show the user what you wrote for each think-before-designing angle and wait for their reply before creating or editing anything.";
export const SILENT_DECISIONS_REMINDER =
  "Files were changed in this session. Before committing or opening a pull request, load the report-silent-decisions skill to list the choices made without human involvement, formatted so it can drop straight into a pull request description. The skill skips output silently if only internal engineering changed or every choice was specified.";
const ENTRY = "slow-design-mode";
const TURN_DECISIONS_GUIDANCE =
  "When you finish the work for the turn, end your reply to the user with a Markdown heading “Design decisions this turn” and one short bullet per material design or product choice made or settled in this user turn, even if you only wrote a plan or spec in chat. Name the specific choice and combine duplicates. Apart from naming the choice, don't repeat details or reasons already given above. Give a reason only if it's new and needed to understand the choice. Say who chose: credit a choice the user made or explicitly approved this turn, but don't invent their reasons or treat approval as verification. Leave out requirements and constraints the prompt gives as fixed, open options, recommendations not taken, earlier choices, critique or no-op work, routine implementation, internal engineering and exact instructions that left no choice. If nothing qualifies, omit the section. Leave required preflight and wait replies where they are. Don't use this as an approval step or repeat the separate report-silent-decisions report.";

const DIRTY_ENTRY = "slow-design-dirty";
const VALUES = ["wait", "auto"];
const OLD_NAMES = { on: "wait", off: "auto" }; // from before the rename
const WRITE_TOOLS = new Set(["write", "edit"]);
const DESIGN_SKILL_FILE_RE = /(?:^|\/)skills\/think-before-designing\/(?:skill\.md|references\/[^/]+\.md)$/i;
const DECISIONS_SKILL_FILE_RE = /(?:^|\/)skills\/report-silent-decisions\/skill\.md$/i;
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

function hasQuestionAnswer(details) {
  if (!details || typeof details !== "object") return false;
  if (details.cancelled === true || details.aborted === true) return false;
  const raw = details.answers;
  const entries = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? Object.values(raw) : [];
  return entries.some((entry) => extractAnswerValues(entry).length > 0);
}

export function hasDesignSkillBlock(content) {
  return /^<skill\s+name="(?:[^"]*[:/])?think-before-designing"\s+location="[^"]+">\r?\n/i.test(extractText(content).trimStart());
}

export function hasDecisionsSkillBlock(content) {
  return /^<skill\s+name="(?:[^"]*[:/])?report-silent-decisions"\s+location="[^"]+">\r?\n/i.test(extractText(content).trimStart());
}

function isSkillCall(toolName, input, target, fileRe) {
  const name = String(toolName || "").toLowerCase();
  if (name === "read") {
    return fileRe.test(String(input?.path || input?.file_path || input?.filePath || "").replaceAll("\\", "/"));
  }
  if (name === "skill") {
    const id = String(input?.id || input?.name || input?.skill || "").trim().toLowerCase();
    return id === target || id.endsWith(`:${target}`) || id.endsWith(`/${target}`);
  }
  return false;
}

export function isDesignSkillCall(toolName, input) {
  return isSkillCall(toolName, input, "think-before-designing", DESIGN_SKILL_FILE_RE);
}

export function isDecisionsSkillCall(toolName, input) {
  return isSkillCall(toolName, input, "report-silent-decisions", DECISIONS_SKILL_FILE_RE);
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

export function isDirty(entries) {
  for (let i = (entries?.length || 0) - 1; i >= 0; i--) {
    const entry = entries[i];
    if (entry?.type === "custom" && entry?.customType === DIRTY_ENTRY) return entry?.data?.dirty === true;
  }
  return false;
}

export default function slowDesign(pi) {
  let on = false;
  let registeredQuestion = false;
  let armed = false;
  let approved = false;
  let dirty = false;
  let inUserBatch = false;

  const setDirty = (next) => {
    if (dirty === next) return;
    dirty = next;
    pi.appendEntry?.(DIRTY_ENTRY, { dirty });
  };
  const showStatus = (ctx) => ctx?.ui?.setStatus?.("slow-design", on ? "Slow Design" : undefined);
  const restore = (ctx) => {
    const sessions = ctx?.sessionManager;
    const entries = sessions?.getBranch?.() || sessions?.getEntries?.();
    on = isOn(entries);
    dirty = isDirty(entries);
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
    if (hasDecisionsSkillBlock(event.message.content)) {
      setDirty(false);
    }
  });

  pi.on("before_agent_start", async (event) => {
    const sections = event?.systemPromptOptions?.sections;
    if (sections && typeof sections === "object") {
      if (on) sections["slow-design"] = REMINDER;
      else delete sections["slow-design"];
      if (dirty) sections["slow-design-decisions"] = SILENT_DECISIONS_REMINDER;
      else delete sections["slow-design-decisions"];
      sections["slow-design-turn-decisions"] = TURN_DECISIONS_GUIDANCE;
      return;
    }
    const notes = [on ? REMINDER : null, dirty ? SILENT_DECISIONS_REMINDER : null, TURN_DECISIONS_GUIDANCE].filter(Boolean);
    const base = event?.systemPrompt ? `${event.systemPrompt}\n\n` : "";
    return { systemPrompt: `${base}${notes.join("\n\n")}` };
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
    const toolName = String(event?.toolName || "").toLowerCase();
    if (!event?.isError) {
      if (isDecisionsSkillCall(event?.toolName, event?.input)) {
        setDirty(false);
      } else if (WRITE_TOOLS.has(toolName)) {
        const wasDirty = dirty;
        setDirty(true);
        if (!wasDirty) {
          const content = Array.isArray(event?.content) ? [...event.content] : [];
          content.push({ type: "text", text: SILENT_DECISIONS_REMINDER });
          return event?.structuredContent !== undefined
            ? { content, structuredContent: event.structuredContent }
            : { content };
        }
      }
    }
    if (!armed || toolName !== QUESTION_TOOL.name) return;
    if (event.isError) return;
    if (hasQuestionAnswer(event.details)) {
      armed = false;
      approved = true;
    }
  });
}
