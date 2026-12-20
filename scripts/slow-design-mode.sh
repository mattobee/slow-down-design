#!/bin/sh
# Prompt hook for slow design, shared by Claude Code and Codex.
# "/slow-design wait|auto" or "slow design wait|auto" sets a per-session flag. While
# it is set to wait, each prompt tells the agent to use the think-before-designing
# skill and wait for the user before making anything.
input=$(tr -d '\n')
field() { printf '%s' "$input" | sed -n "s/.*\"$1\" *: *\"\\([^\"]*\\)\".*/\\1/p"; }
session=$(field session_id | tr -cd 'A-Za-z0-9_-')
event=$(field hook_event_name | tr -cd 'A-Za-z')
prompt=$(field prompt | tr 'A-Z' 'a-z' | sed 's/[[:space:].!]*$//')
[ -n "$session" ] || exit 0

# shortcut: one empty file per session set to wait, never cleaned up
dir="${PLUGIN_DATA:-${CLAUDE_PLUGIN_DATA:-${TMPDIR:-/tmp}}}/slow-design"
flag="$dir/$session"

say() {
  text=$(printf '%s' "$1" | tr '[:cntrl:]' ' ' | sed 's/[\\"]/\\&/g') # a path in it may hold a quote or backslash
  printf '{"hookSpecificOutput":{"hookEventName":"%s","additionalContext":"%s"}}\n' "${event:-UserPromptSubmit}" "$text"
}

# Once per person, the first time they set wait in Claude Code: have Claude offer the status line label.
# A plugin cannot set a status line itself. The marketplace folder keeps its path when the plugin updates.
offer=""
offer_label() {
  config="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
  label="$config/plugins/marketplaces/slow-down-design/scripts/slow-design-statusline.sh"
  [ -n "$CLAUDE_PLUGIN_DATA" ] && [ -f "$label" ] && [ ! -f "$dir/.label-offered" ] || return 0
  # Already set up: the status line command runs the label script, or a script in the config folder that does
  command=$(tr -d '\n' 2>/dev/null <"$config/settings.json" | sed -nE 's/.*"statusLine"[[:space:]]*:[[:space:]]*\{[^{}]*"command"[[:space:]]*:[[:space:]]*"(([^"\\]|\\.)*)".*/\1/p')
  case "$command" in *slow-design-statusline*) return 0 ;; esac
  for script in "$config"/*.sh; do
    home_path=${script#"$HOME"}
    case "$command" in
      *"$script"* | *"~$home_path"* | *"\$HOME$home_path"* | *"\${HOME}$home_path"*) grep -qs slow-design-statusline "$script" && return 0 ;;
    esac
  done
  touch "$dir/.label-offered"
  offer="After confirming, ask the user one question: would they like [SLOW DESIGN] in their status line while slow design is set to wait? Change nothing unless they say yes. If they do, first look for a statusLine in this project's .claude/settings.local.json and .claude/settings.json (not counting $config/settings.json). If there is one, it takes priority over the user's own: change nothing, and tell them which file sets it and that the label would not show in this project. Otherwise, when $config/settings.json has no statusLine, add one of type command that runs this script with sh, quoting its path for the shell: $label. When it has one, keep what it shows and add the label: call that script from the existing one, or from a small wrapper script, and give every script that reads standard input the same input. Change no other settings."
}

# "on" and "off" are the names from before the rename
case "$prompt" in
  "/slow-design wait" | "/slow-design:slow-design wait" | "/slow-design on" | "/slow-design:slow-design on")
    mkdir -p "$dir" && touch "$flag" && offer_label
    [ -n "$offer" ] && say "$offer"; exit 0 ;;
  "/slow-design auto" | "/slow-design:slow-design auto" | "/slow-design off" | "/slow-design:slow-design off")
    rm -f "$flag"; exit 0 ;;
  "/slow-design" | "/slow-design:slow-design")
    mode=auto; [ -f "$flag" ] && mode=wait
    say "Slow design is currently set to $mode."; exit 0 ;;
  "slow design wait" | "slow design on") mkdir -p "$dir" && touch "$flag" && offer_label
    say "The user set slow design to wait. Confirm it in one line and do nothing else.${offer:+ $offer}"; exit 0 ;;
  "slow design auto" | "slow design off") rm -f "$flag"
    say "The user set slow design to auto. Confirm it in one line and do nothing else."; exit 0 ;;
esac

[ -f "$flag" ] && say "Slow design is set to wait. When designing something new, whether a plan, spec, screen or code, use the think-before-designing skill and show the user what you wrote for each angle, then stop. Wait for the user to agree or change something before you create or edit anything. If no one can answer, because you are running unattended, take your recommended options and carry on instead."
exit 0
