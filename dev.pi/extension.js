// Slow design for Pi: /slow-design wait|auto, kept in the session.
// While set to wait, each prompt tells the agent to use the think-before-designing skill and wait for the user before making anything.
export const REMINDER =
  "Slow design is set to wait. When designing something new, whether a plan, spec, screen or code, use the think-before-designing skill and show the user what you wrote for each angle, then stop. Wait for the user to agree or change something before you create or edit anything. If no one can answer, because you are running unattended, take your recommended options and carry on instead.";
const ENTRY = "slow-design-mode";
const VALUES = ["wait", "auto"];
const OLD_NAMES = { on: "wait", off: "auto" }; // from before the rename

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
  pi.on("session_start", async (_event, ctx) => restore(ctx));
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
