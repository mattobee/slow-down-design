#!/bin/sh
# Prompt hook for slow design mode, shared by Claude Code and Codex.
# "/slow-design on|off" (Claude Code) or "slow design on|off" (Codex) sets a
# per-session flag. While it is set, each prompt gets a reminder to use the
# think-before-designing skill.
input=$(tr -d '\n')
session=$(printf '%s' "$input" | sed -n 's/.*"session_id" *: *"\([A-Za-z0-9_-]*\)".*/\1/p')
prompt=$(printf '%s' "$input" | sed -n 's/.*"prompt" *: *"\([^"]*\)".*/\1/p' | tr 'A-Z' 'a-z')
[ -n "$session" ] || exit 0

# shortcut: one empty file per session that turned the mode on, never cleaned up
dir="${PLUGIN_DATA:-${CLAUDE_PLUGIN_DATA:-${TMPDIR:-/tmp}}}/slow-design"
flag="$dir/$session"

case "$prompt" in
  "/slow-design on"* | "/slow-design:slow-design on"*) mkdir -p "$dir" && touch "$flag"; exit 0 ;;
  "/slow-design off"* | "/slow-design:slow-design off"*) rm -f "$flag"; exit 0 ;;
  "slow design on"*) mkdir -p "$dir" && touch "$flag"
    echo "The user turned slow design mode on. Confirm it in one line and do nothing else."; exit 0 ;;
  "slow design off"*) rm -f "$flag"
    echo "The user turned slow design mode off. Confirm it in one line and do nothing else."; exit 0 ;;
esac

[ -f "$flag" ] && echo "Slow design mode is on. When designing something new, whether a plan, spec, screen or code, use the think-before-designing skill and send its checks before you create or edit anything."
exit 0
