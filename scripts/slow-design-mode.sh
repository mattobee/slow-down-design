#!/bin/sh
# Prompt and tool hooks for slow design, shared by Claude Code and Codex.
# "/slow-design wait|auto" or "slow design wait|auto" sets a per-session flag. While
# it is set to wait, each prompt tells the agent to use the think-before-designing
# skill and wait for the user before making anything. PreToolUse blocks built-in
# file editing tools in the same turn after think-before-designing is loaded until
# the user answers AskUserQuestion (PostToolUse) or sends the next prompt.

REMINDER="Slow design is set to wait. When designing something new, whether a plan, spec, screen or code, use the think-before-designing skill and show the user what you wrote for each angle, then wait for them to agree or change something before you create or edit anything. If no one can answer, follow the skill's unattended fallback. For an unresolved choice that could credibly cause serious harm to people that's hard to undo, keep the safer existing state, do any separate safe work, and say what you deferred and why. For other choices, take your recommended options and carry on as the skill directs."
WRITE_GATE_REASON="Slow design is set to wait. Show the user what you wrote for each think-before-designing angle and wait for their reply before creating or editing anything."
SILENT_DECISIONS_REMINDER="Files were changed in this session. Before committing or opening a pull request, load the report-silent-decisions skill to list the choices made without human involvement, formatted so it can drop straight into a pull request description. The skill skips output silently if only internal engineering changed or every choice was specified."

TURN_DECISIONS_GUIDANCE="When the turn's work is done, end your reply with the Markdown heading “Design decisions this turn” and one short, specific bullet per material design or product choice settled this turn, even in chat-only work. Combine duplicates. Credit who chose, including choices the user made or explicitly approved this turn. Don't invent attribution or reasons, or treat approval as verification. Beyond naming the choice, skip details already given above; give a reason only if new and needed. Exclude fixed requirements and constraints, open options, recommendations not taken, earlier choices, critique or no-op work, routine implementation, internal engineering and exact instructions leaving no choice. Omit the section if empty. Keep required preflight and wait replies in place. Don't make this an approval step or repeat the separate report-silent-decisions report."

# Parse JSON stdin into 11 newline-separated fields (parser + 10 values) so nested tool_input
# content cannot spoof top-level keys like session_id, tool_name, agent_id or permission_mode.
parse_json() {
  input=$(cat)
  if command -v jq >/dev/null 2>&1; then
    if out=$(printf '%s' "$input" | jq -r '
      if type == "object" then
        def s: if type == "string" then gsub("[\r\n]+"; " ") else "" end;
        def trim: gsub("^[ \t\r\n]+|[ \t\r\n]+$"; "");
        def answer_obj:
          if type == "object" then .
          elif type == "string" then (try fromjson catch null | if type == "object" then . else null end)
          else null end;
        def entry_values:
          if type == "string" then [.]
          elif type == "array" then [.[] | select(type == "string")]
          elif type == "object" and (.answer | type) == "string" then [.answer]
          else [] end
          | map(trim | select(length > 0));
        def has_answer:
          (.tool_response | answer_obj) as $r |
          if $r == null or $r.isError == true or $r.is_error == true
             or $r.cancelled == true or $r.aborted == true then ""
          elif ($r.answers | type) == "object" or ($r.answers | type) == "array" then
            if ([$r.answers[] | entry_values[]] | length) > 0 then "1" else "" end
          else "" end;
        def is_tool_error:
          (.tool_response | answer_obj) as $r |
          if $r != null and ($r.isError == true or $r.is_error == true) then "1" else "" end;
        "jq",
        (.session_id | s),
        (.hook_event_name | s),
        (.prompt | s),
        (.tool_name | s),
        (.permission_mode | s),
        (.agent_id | s),
        ((.tool_input | if type == "object" then .skill else "" end) | s),
        ((.tool_input | if type == "object" then (.file_path // .path // .notebook_path) else "" end) | s),
        has_answer,
        is_tool_error
      else empty end
    ' 2>/dev/null) && [ -n "$out" ]; then
      printf '%s\n' "$out"
      return
    fi
  fi
  if command -v python3 >/dev/null 2>&1; then
    if out=$(printf '%s' "$input" | python3 -c '
import json, sys
try:
    d = json.load(sys.stdin)
except Exception:
    sys.exit(0)
if not isinstance(d, dict):
    sys.exit(0)
ti = d.get("tool_input") if isinstance(d.get("tool_input"), dict) else {}
def s(v):
    return " ".join(v.splitlines()) if isinstance(v, str) else ""
def entry_values(v):
    if isinstance(v, str):
        items = [v]
    elif isinstance(v, list):
        items = [x for x in v if isinstance(x, str)]
    elif isinstance(v, dict) and isinstance(v.get("answer"), str):
        items = [v["answer"]]
    else:
        items = []
    return [x.strip() for x in items if x.strip()]
tr = d.get("tool_response")
if isinstance(tr, str):
    try:
        tr = json.loads(tr)
    except Exception:
        tr = None
is_tool_error = "1" if isinstance(tr, dict) and (tr.get("isError") is True or tr.get("is_error") is True) else ""
if (
    isinstance(tr, dict)
    and tr.get("isError") is not True
    and tr.get("is_error") is not True
    and tr.get("cancelled") is not True
    and tr.get("aborted") is not True
):
    ans = tr.get("answers")
    entries = list(ans.values()) if isinstance(ans, dict) else ans if isinstance(ans, list) else []
    has_answer = "1" if any(entry_values(v) for v in entries) else ""
else:
    has_answer = ""
print("python3")
for v in (
    d.get("session_id"),
    d.get("hook_event_name"),
    d.get("prompt"),
    d.get("tool_name"),
    d.get("permission_mode"),
    d.get("agent_id"),
    ti.get("skill"),
    ti.get("file_path") or ti.get("path") or ti.get("notebook_path"),
    has_answer,
    is_tool_error,
):
    print(s(v))
' 2>/dev/null) && [ -n "$out" ]; then
      printf '%s\n' "$out"
      return
    fi
  fi
  # Fallback when neither jq nor python3 succeeded: only used for flat UserPromptSubmit payloads.
  flat=$(printf '%s' "$input" | tr -d '\n')
  case "$flat" in
    *'"hook_event_name"'*:*'"PreToolUse"'*)
      printf 'sed\n\nPreToolUse\n\n\n\n\n\n\n\n\n'
      return ;;
    *'"hook_event_name"'*:*'"PostToolUse"'*)
      printf 'sed\n\nPostToolUse\n\n\n\n\n\n\n\n\n'
      return ;;
  esac
  field() { printf '%s' "$flat" | sed -n "s/.*\"$1\" *: *\"\\([^\"]*\\)\".*/\\1/p"; }
  printf 'sed\n'
  for k in session_id hook_event_name prompt; do
    printf '%s\n' "$(field "$k")"
  done
  printf '\n\n\n\n\n\n\n'
}

parse_json | {
  IFS= read -r parser
  IFS= read -r session
  IFS= read -r event
  IFS= read -r raw_prompt
  IFS= read -r tool
  IFS= read -r perm
  IFS= read -r agent_id
  IFS= read -r skill
  IFS= read -r file_path
  IFS= read -r has_answer
  IFS= read -r is_tool_error

  session=$(printf '%s' "$session" | tr -cd 'A-Za-z0-9_-')
  event=$(printf '%s' "$event" | tr -cd 'A-Za-z')

  if { [ "$event" = "PreToolUse" ] || [ "$event" = "PostToolUse" ]; } && [ "$parser" = "sed" ]; then
    printf 'slow-design: jq or python3 is required for the %s write-gate; skipping check\n' "$event" >&2
    exit 0
  fi
  [ -n "$session" ] || exit 0

  # shortcut: one empty file per session set to wait (plus gate/approved/dirty markers), never cleaned up
  dir="${PLUGIN_DATA:-${CLAUDE_PLUGIN_DATA:-${TMPDIR:-/tmp}}}/slow-design"
  flag="$dir/$session"
  gate="$dir/$session.gate"
  approved="$dir/$session.approved"
  dirty="$dir/$session.dirty"
  notified="$dir/$session.dirty-notified"

  escape_json() {
    printf '%s' "$1" | tr '[:cntrl:]' ' ' | sed 's/[\\"]/\\&/g'
  }

  say() {
    text=$(escape_json "$1") # a path in it may hold a quote or backslash
    printf '{"hookSpecificOutput":{"hookEventName":"%s","additionalContext":"%s"}}\n' "${event:-UserPromptSubmit}" "$text"
  }

  deny() {
    text=$(escape_json "$1")
    printf '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"%s"}}\n' "$text"
  }

  fail_state() {
    printf 'slow-design: %s (%s)\n' "$1" "$dir" >&2
    say "Slow design could not update its state in $dir ($1). Tell the user this failed and do not confirm the change."
    exit 0
  }

  if [ "$event" = "PreToolUse" ]; then
    [ -f "$flag" ] || exit 0
    # Subagents and unattended dontAsk runs should not pause waiting for a reply.
    # shortcut: arms only when think-before-designing is loaded/read this turn; a model that skips the skill is not gated
    # shortcut: Claude Code -p without dontAsk cannot be distinguished from interactive runs here
    [ -z "$agent_id" ] || exit 0
    [ "$perm" != "dontAsk" ] || exit 0

    tool_lc=$(printf '%s' "$tool" | tr 'A-Z' 'a-z')
    case "$tool_lc" in
      skill)
        skill_lc=$(printf '%s' "$skill" | tr 'A-Z' 'a-z')
        case "$skill_lc" in
          think-before-designing | *:think-before-designing | */think-before-designing)
            if [ ! -f "$approved" ]; then
              (mkdir -p "$dir" && touch "$gate") 2>/dev/null || printf 'slow-design: could not arm write-gate (%s)\n' "$gate" >&2
            fi
            ;;
        esac
        ;;
      read)
        norm_path=$(printf '%s' "$file_path" | tr '\\' '/' | tr 'A-Z' 'a-z')
        is_skill_file=0
        case "$norm_path" in
          skills/think-before-designing/skill.md | */skills/think-before-designing/skill.md)
            is_skill_file=1 ;;
          skills/think-before-designing/references/*.md | */skills/think-before-designing/references/*.md)
            ref_file=${norm_path##*/references/}
            case "$ref_file" in
              */*) ;;
              *.md) is_skill_file=1 ;;
            esac
            ;;
        esac
        if [ "$is_skill_file" = "1" ] && [ ! -f "$approved" ]; then
          (mkdir -p "$dir" && touch "$gate") 2>/dev/null || printf 'slow-design: could not arm write-gate (%s)\n' "$gate" >&2
        fi
        ;;
      write | edit | multiedit | notebookedit)
        [ -f "$gate" ] && deny "$WRITE_GATE_REASON" ;;
    esac
    exit 0
  fi

  if [ "$event" = "PostToolUse" ]; then
    tool_lc=$(printf '%s' "$tool" | tr 'A-Z' 'a-z')
    if [ "$is_tool_error" != "1" ]; then
      case "$tool_lc" in
        skill)
          if [ -z "$agent_id" ]; then
            skill_lc=$(printf '%s' "$skill" | tr 'A-Z' 'a-z')
            case "$skill_lc" in
              report-silent-decisions | *:report-silent-decisions | */report-silent-decisions)
                rm -f "$dirty" "$notified" 2>/dev/null || printf 'slow-design: could not clear dirty marker (%s)\n' "$dirty" >&2 ;;
            esac
          fi
          ;;
        read)
          if [ -z "$agent_id" ]; then
            norm_path=$(printf '%s' "$file_path" | tr '\\' '/' | tr 'A-Z' 'a-z')
            case "$norm_path" in
              skills/report-silent-decisions/skill.md | */skills/report-silent-decisions/skill.md)
                rm -f "$dirty" "$notified" 2>/dev/null || printf 'slow-design: could not clear dirty marker (%s)\n' "$dirty" >&2 ;;
            esac
          fi
          ;;
        write | edit | multiedit | notebookedit)
          if (mkdir -p "$dir" && touch "$dirty") 2>/dev/null; then
            if [ -z "$agent_id" ] && [ ! -f "$notified" ]; then
              touch "$notified" 2>/dev/null || printf 'slow-design: could not mark dirty notified (%s)\n' "$notified" >&2
              say "$SILENT_DECISIONS_REMINDER"
            fi
          else
            printf 'slow-design: could not mark dirty (%s)\n' "$dirty" >&2
          fi
          ;;
      esac
    fi
    if [ -z "$agent_id" ] && [ -f "$dirty" ] && [ ! -f "$notified" ]; then
      case "$tool_lc" in
        agent | task)
          touch "$notified" 2>/dev/null || printf 'slow-design: could not mark dirty notified (%s)\n' "$notified" >&2
          say "$SILENT_DECISIONS_REMINDER"
          ;;
      esac
    fi
    [ -z "$agent_id" ] || exit 0
    [ -f "$flag" ] || exit 0
    [ -f "$gate" ] || exit 0
    if [ "$tool_lc" = "askuserquestion" ] && [ "$has_answer" = "1" ]; then
      if ! rm -f "$gate" 2>/dev/null; then
        printf 'slow-design: could not clear write-gate (%s)\n' "$gate" >&2
      elif ! (mkdir -p "$dir" && touch "$approved") 2>/dev/null; then
        printf 'slow-design: could not mark write-gate approved (%s)\n' "$approved" >&2
      fi
    fi
    exit 0
  fi

  prompt=$(printf '%s' "$raw_prompt" | tr 'A-Z' 'a-z' | sed 's/[[:space:].!]*$//')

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
    touch "$dir/.label-offered" 2>/dev/null || return 0
    offer="After confirming, ask the user one question: would they like [SLOW DESIGN] in their status line while slow design is set to wait? Change nothing unless they say yes. If they do, first look for a statusLine in this project's .claude/settings.local.json and .claude/settings.json (not counting $config/settings.json). If there is one, it takes priority over the user's own: change nothing, and tell them which file sets it and that the label would not show in this project. Otherwise, when $config/settings.json has no statusLine, add one of type command that runs this script with sh, quoting its path for the shell: $label. When it has one, keep what it shows and add the label: call that script from the existing one, or from a small wrapper script, and give every script that reads standard input the same input. Change no other settings."
  }

  # "on" and "off" are the names from before the rename
  case "$prompt" in
    "/slow-design wait" | "/slow-design:slow-design wait" | "/slow-design on" | "/slow-design:slow-design on")
      (mkdir -p "$dir" && touch "$flag") 2>/dev/null || fail_state "could not save wait mode"
      offer_label
      [ -n "$offer" ] && say "$offer"; exit 0 ;;
    "/slow-design auto" | "/slow-design:slow-design auto" | "/slow-design off" | "/slow-design:slow-design off")
      rm -f "$flag" "$gate" "$approved" 2>/dev/null || fail_state "could not switch to auto mode"
      exit 0 ;;
    "/slow-design" | "/slow-design:slow-design")
      mode=auto; [ -f "$flag" ] && mode=wait
      say "Slow design is currently set to $mode."; exit 0 ;;
    "slow design wait" | "slow design on")
      (mkdir -p "$dir" && touch "$flag") 2>/dev/null || fail_state "could not save wait mode"
      offer_label
      say "The user set slow design to wait. Confirm it in one line and do nothing else.${offer:+ $offer}"; exit 0 ;;
    "slow design auto" | "slow design off")
      rm -f "$flag" "$gate" "$approved" 2>/dev/null || fail_state "could not switch to auto mode"
      say "The user set slow design to auto. Confirm it in one line and do nothing else."; exit 0 ;;
  esac

  # A new user prompt starts a fresh turn: clear prior approval, then arm if the user
  # invoked think-before-designing directly or clear any gate from the previous turn.
  if [ -e "$approved" ] && ! rm -f "$approved" 2>/dev/null; then
    printf 'slow-design: could not clear approval marker (%s)\n' "$approved" >&2
  fi
  first_token=$(printf '%s' "$prompt" | sed 's/^[[:space:]]*//; s/[[:space:]].*$//')
  is_direct_skill=0
  is_direct_decisions=0
  case "$first_token" in
    /think-before-designing) is_direct_skill=1 ;;
    /*:think-before-designing)
      case "${first_token#/}" in
        */*) ;;
        *) is_direct_skill=1 ;;
      esac
      ;;
    /report-silent-decisions) is_direct_decisions=1 ;;
    /*:report-silent-decisions)
      case "${first_token#/}" in
        */*) ;;
        *) is_direct_decisions=1 ;;
      esac
      ;;
  esac
  if [ "$is_direct_decisions" = "1" ] && { [ -e "$dirty" ] || [ -e "$notified" ]; }; then
    rm -f "$dirty" "$notified" 2>/dev/null || printf 'slow-design: could not clear dirty marker (%s)\n' "$dirty" >&2
  fi
  if [ "$is_direct_skill" = "1" ] && [ -f "$flag" ] && [ -z "$agent_id" ] && [ "$perm" != "dontAsk" ]; then
    (mkdir -p "$dir" && touch "$gate") 2>/dev/null || printf 'slow-design: could not arm write-gate (%s)\n' "$gate" >&2
  elif [ -e "$gate" ] && ! rm -f "$gate" 2>/dev/null; then
    printf 'slow-design: could not clear write-gate (%s)\n' "$gate" >&2
  fi
  notes=""
  [ -f "$flag" ] && notes="$REMINDER"
  if [ -f "$dirty" ] && [ -z "$agent_id" ]; then
    # Said once when the files changed. Each copy stays in the conversation, so repeat it only on a prompt about committing.
    # shortcut: English words only, so other languages get the one note; match the commit command itself if that matters
    if [ ! -f "$notified" ] || printf '%s' "$prompt" | grep -Eq '(^|[^a-z0-9])(commit(s|ted|ting)?|push(es|ed|ing)?|pull request|merge request|pr)([^a-z0-9]|$)'; then
      touch "$notified" 2>/dev/null || printf 'slow-design: could not mark dirty notified (%s)\n' "$notified" >&2
      notes="${notes:+$notes }$SILENT_DECISIONS_REMINDER"
    fi
  fi
  if [ "$event" = "UserPromptSubmit" ] && [ "${1:-}" = "claude" ] && [ -z "$agent_id" ]; then
    notes="${notes:+$notes }$TURN_DECISIONS_GUIDANCE"
  fi
  [ -n "$notes" ] && say "$notes"
  exit 0
}
