#!/bin/sh
# Prompt hook for slow design mode, shared by Claude Code and Codex.
# "/slow-design on|off" or "slow design on|off" sets a per-session flag. While it
# is set, each prompt tells the agent to use the think-before-designing skill and
# wait for the user after its checks.
input=$(tr -d '\n')
field() { printf '%s' "$input" | sed -n "s/.*\"$1\" *: *\"\\([^\"]*\\)\".*/\\1/p"; }
session=$(field session_id | tr -cd 'A-Za-z0-9_-')
event=$(field hook_event_name | tr -cd 'A-Za-z')
prompt=$(field prompt | tr 'A-Z' 'a-z' | sed 's/[[:space:].!]*$//')
[ -n "$session" ] || exit 0

# shortcut: one empty file per session that turned the mode on, never cleaned up
dir="${PLUGIN_DATA:-${CLAUDE_PLUGIN_DATA:-${TMPDIR:-/tmp}}}/slow-design"
flag="$dir/$session"

say() {
  printf '{"hookSpecificOutput":{"hookEventName":"%s","additionalContext":"%s"}}\n' "${event:-UserPromptSubmit}" "$1"
}

case "$prompt" in
  "/slow-design on" | "/slow-design:slow-design on") mkdir -p "$dir" && touch "$flag"; exit 0 ;;
  "/slow-design off" | "/slow-design:slow-design off") rm -f "$flag"; exit 0 ;;
  "slow design on") mkdir -p "$dir" && touch "$flag"
    say "The user turned slow design mode on. Confirm it in one line and do nothing else."; exit 0 ;;
  "slow design off") rm -f "$flag"
    say "The user turned slow design mode off. Confirm it in one line and do nothing else."; exit 0 ;;
esac

[ -f "$flag" ] && say "Slow design mode is on. When designing something new, whether a plan, spec, screen or code, use the think-before-designing skill and show the user the results of its checks, then stop. Wait for the user to agree or change something before you create or edit anything. If no one can answer, because you are running unattended, take your recommended options and carry on instead."
exit 0
