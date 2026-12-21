// Slow design for Pi: /slow-design wait|auto, kept in the session, and a question tool for interactive runs.
// While set to wait, each prompt tells the agent to use the think-before-designing skill and wait for the user before making anything.
export const REMINDER =
  "Slow design is set to wait. When designing something new, whether a plan, spec, screen or code, use the think-before-designing skill and show the user what you wrote for each angle, then wait for them to agree or change something before you create or edit anything. If no one can answer, because you are running unattended, take your recommended options and carry on instead.";
const ENTRY = "slow-design-mode";
const VALUES = ["wait", "auto"];
const OLD_NAMES = { on: "wait", off: "auto" }; // from before the rename
const OTHER = "Type your own answer...";
const canPrompt = (ctx) => Boolean(ctx?.hasUI && ctx?.mode === "tui");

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
        return { content: [{ type: "text", text: formatAnswers(answers, true) }], details: undefined };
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
          return { content: [{ type: "text", text: formatAnswers(answers, true) }], details: undefined };
        }
        if (!canInput || picked !== OTHER) {
          answer = answerByRow.get(picked) ?? picked;
          break;
        }
        const typed = await ctx.ui.input(title, "Type your answer...", { signal });
        if (signal?.aborted) {
          return { content: [{ type: "text", text: formatAnswers(answers, true) }], details: undefined };
        }
        if (typed !== undefined && typed.trim()) {
          answer = typed.trim();
          break;
        }
      }
      answers.push({ question: q.question, answer });
    }

    return { content: [{ type: "text", text: formatAnswers(answers, false) }], details: undefined };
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

  const showStatus = (ctx) => ctx?.ui?.setStatus?.("slow-design", on ? "slow design: wait" : undefined);
  const restore = (ctx) => {
    const sessions = ctx?.sessionManager;
    on = isOn(sessions?.getBranch?.() || sessions?.getEntries?.());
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
}
