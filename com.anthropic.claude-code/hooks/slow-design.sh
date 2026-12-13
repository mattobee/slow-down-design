#!/bin/sh
# UserPromptSubmit hook: /slow-design on|off sets a per-session flag; while it is set,
# each prompt gets a reminder to use the slow-down-design skill.
input=$(cat)
session=$(printf '%s' "$input" | sed -n 's/.*"session_id" *: *"\([A-Za-z0-9_-]*\)".*/\1/p')
prompt=$(printf '%s' "$input" | sed -n 's/.*"prompt" *: *"\([^"]*\)".*/\1/p')
[ -n "$session" ] || exit 0

# shortcut: one empty file per session that turned the mode on, never cleaned up
dir="${CLAUDE_PLUGIN_DATA:-${TMPDIR:-/tmp}}/slow-design"
flag="$dir/$session"

case "$prompt" in
  "/slow-design on"* | "/slow-design:slow-design on"*) mkdir -p "$dir" && touch "$flag"; exit 0 ;;
  "/slow-design off"* | "/slow-design:slow-design off"*) rm -f "$flag"; exit 0 ;;
esac

[ -f "$flag" ] && echo "Slow design mode is on. When designing something new, whether a plan, spec, screen or code, use the slow-down-design skill and send its checks before you create or edit anything."
exit 0
