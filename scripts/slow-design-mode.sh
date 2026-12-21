#!/bin/sh
# Prompt and tool hooks for slow design, shared by Claude Code and Codex.
# "/slow-design wait|auto" or "slow design wait|auto" sets a per-session flag. While
# it is set to wait, each prompt tells the agent to use the think-before-designing
# skill and wait for the user before making anything. PreToolUse blocks built-in
# file editing tools in the same turn after think-before-designing is loaded until
# the user answers AskUserQuestion (PostToolUse) or sends the next prompt.

REMINDER="Slow design is set to wait. When designing something new, whether a plan, spec, screen or code, use the think-before-designing skill and show the user what you wrote for each angle, then wait for them to agree or change something before you create or edit anything. If no one can answer, because you are running unattended, take your recommended options and carry on instead."
WRITE_GATE_REASON="Slow design is set to wait. Show the user what you wrote for each think-before-designing angle and wait for their reply before creating or editing anything."

# Parse JSON stdin into 10 newline-separated fields (parser + 9 values) so nested tool_input
# content cannot spoof top-level keys like session_id, tool_name, agent_id or permission_mode.
parse_json() {
  input=$(cat)
  if command -v jq >/dev/null 2>&1; then
    if out=$(printf '%s' "$input" | jq -r '
      if type == "object" then
        def s: if type == "string" then gsub("[\r\n]+"; " ") else "" end;
        def trim: gsub("^[ \t\r\n]+|[ \t\r\n]+$"; "");
        def clean: trim | sub("^[0-9]+\\.\\s+"; "");
        def is_approval_q:
          test("\\b(?:go\\s+ahead|proceed|move\\s+forward|discuss(?:\\s+(?:it|this))?\\s+further|or\\s+discuss|approve|ready\\s+to\\s+(?:go\\s+ahead|proceed|build|implement|start|edit|create|make)|(?:should|shall)\\s+i\\s+(?:go\\s+ahead|proceed|build|implement|start|edit|create|make))\\b"; "i");
        def is_approval_opt:
          test("\\b(?:go\\s+ahead\\s+as\\s+(?:written|proposed|planned)|discuss(?:\\s+(?:it|this))?\\s+further)\\b"; "i");
        def is_hold:
          clean | test("^(?:no|nope|nah|not|hold\\s+on|hold\\s+off|wait|stop|cancel|pause|skip|reject|decline)\\b|\\b(?:discuss|talk\\s+(?:it\\s+|this\\s+)?through|let\\u0027?s\\s+talk|(?:don\\u0027?t|do\\s+not|wouldn\\u0027?t|shouldn\\u0027?t)\\s+(?:go\\s+ahead|proceed|edit|write|build|change|make|start)|not\\s+(?:yet|ready|now)|hold\\s+(?:on|off)|changes?\\s+first|rethink|reconsider)\\b"; "i");
        def is_affirm:
          clean | (length > 0 and test("^(?:yes|yeah|yep|yup|sure|ok|okay|lgtm|approved?|confirmed?|go\\s+ahead|proceed|continue|carry\\s+on|move\\s+forward|start|build(?:\\s+it)?|implement(?:\\s+it)?|do\\s+it|make\\s+it|ship\\s+it|looks?\\s+good|sounds?\\s+good|all\\s+good|fine(?:\\s+by\\s+me)?|good\\s+to\\s+go)\\b|\\b(?:go\\s+ahead|proceed(?:\\s+as\\s+(?:written|proposed|planned))?|looks?\\s+good|sounds?\\s+good|good\\s+to\\s+go|lgtm|approved?)\\b"; "i"));
        def is_approval_question($q; $opts):
          (($q | type) == "string" and ($q | is_approval_q)) or
          (($opts | type) == "array" and ($opts | any(
            (if type == "string" then . elif type == "object" and (.label | type) == "string" then .label else "" end)
            | is_approval_opt
          )));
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
        def final_qa($r; $ti):
          ($r.answers) as $ans |
          (($r.questions | if type == "array" and length > 0 then . else null end)
           // ($ti.questions | if type == "array" and length > 0 then . else null end)) as $qs |
          if $qs != null then
            ($qs[-1]) as $lq |
            if ($lq | type) == "object" and ($lq.question | type) == "string" then
              {
                q: $lq.question,
                opts: ($lq.options // []),
                vals: (
                  if ($ans | type) == "object" then
                    if ($ans | has($lq.question)) then ($ans[$lq.question] | entry_values) else [] end
                  elif ($ans | type) == "array" and ($ans | length) >= ($qs | length) then
                    ($ans[-1] | entry_values)
                  else [] end
                )
              }
            else { q: "", opts: [], vals: [] } end
          elif ($ans | type) == "object" then
            ($ans | to_entries) as $e |
            if ($e | length) > 0 then { q: $e[-1].key, opts: [], vals: ($e[-1].value | entry_values) }
            else { q: "", opts: [], vals: [] } end
          elif ($ans | type) == "array" and ($ans | length) > 0
               and ($ans[-1] | type) == "object"
               and ($ans[-1].question | type) == "string" then
            { q: $ans[-1].question, opts: ($ans[-1].options // []), vals: ($ans[-1] | entry_values) }
          else { q: "", opts: [], vals: [] } end;
        def has_answer:
          (.tool_response | answer_obj) as $r |
          (.tool_input | if type == "object" then . else {} end) as $ti |
          if $r == null or $r.isError == true or $r.is_error == true then ""
          else
            final_qa($r; $ti) as $qa |
            if is_approval_question($qa.q; $qa.opts)
               and ($qa.vals | length) > 0
               and ($qa.vals | any(is_affirm))
               and (($qa.vals | any(is_hold)) | not) then "1" else "" end
          end;
        "jq",
        (.session_id | s),
        (.hook_event_name | s),
        (.prompt | s),
        (.tool_name | s),
        (.permission_mode | s),
        (.agent_id | s),
        ((.tool_input | if type == "object" then .skill else "" end) | s),
        ((.tool_input | if type == "object" then (.file_path // .path) else "" end) | s),
        has_answer
      else empty end
    ' 2>/dev/null) && [ -n "$out" ]; then
      printf '%s\n' "$out"
      return
    fi
  fi
  if command -v python3 >/dev/null 2>&1; then
    if out=$(printf '%s' "$input" | python3 -c '
import json, re, sys
try:
    d = json.load(sys.stdin)
except Exception:
    sys.exit(0)
if not isinstance(d, dict):
    sys.exit(0)
ti = d.get("tool_input") if isinstance(d.get("tool_input"), dict) else {}
def s(v):
    return " ".join(v.splitlines()) if isinstance(v, str) else ""
APPROVAL_Q_RE = re.compile(
    r"\b(?:go\s+ahead|proceed|move\s+forward|discuss(?:\s+(?:it|this))?\s+further|or\s+discuss|approve|ready\s+to\s+(?:go\s+ahead|proceed|build|implement|start|edit|create|make)|(?:should|shall)\s+i\s+(?:go\s+ahead|proceed|build|implement|start|edit|create|make))\b",
    re.IGNORECASE,
)
APPROVAL_OPT_RE = re.compile(
    r"\b(?:go\s+ahead\s+as\s+(?:written|proposed|planned)|discuss(?:\s+(?:it|this))?\s+further)\b",
    re.IGNORECASE,
)
HOLD_RE = re.compile(
    r"^(?:no|nope|nah|not|hold\s+on|hold\s+off|wait|stop|cancel|pause|skip|reject|decline)\b|\b(?:discuss|talk\s+(?:it\s+|this\s+)?through|let\x27?s\s+talk|(?:don\x27?t|do\s+not|wouldn\x27?t|shouldn\x27?t)\s+(?:go\s+ahead|proceed|edit|write|build|change|make|start)|not\s+(?:yet|ready|now)|hold\s+(?:on|off)|changes?\s+first|rethink|reconsider)\b",
    re.IGNORECASE,
)
AFFIRM_RE = re.compile(
    r"^(?:yes|yeah|yep|yup|sure|ok|okay|lgtm|approved?|confirmed?|go\s+ahead|proceed|continue|carry\s+on|move\s+forward|start|build(?:\s+it)?|implement(?:\s+it)?|do\s+it|make\s+it|ship\s+it|looks?\s+good|sounds?\s+good|all\s+good|fine(?:\s+by\s+me)?|good\s+to\s+go)\b|\b(?:go\s+ahead|proceed(?:\s+as\s+(?:written|proposed|planned))?|looks?\s+good|sounds?\s+good|good\s+to\s+go|lgtm|approved?)\b",
    re.IGNORECASE,
)
def clean_answer(v):
    return re.sub(r"^\d+\.\s+", "", v.strip())
def is_approval_question(q, opts):
    if isinstance(q, str) and APPROVAL_Q_RE.search(q):
        return True
    if isinstance(opts, list):
        for opt in opts:
            label = opt if isinstance(opt, str) else opt.get("label") if isinstance(opt, dict) else None
            if isinstance(label, str) and APPROVAL_OPT_RE.search(label):
                return True
    return False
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
def final_qa(r, tool_in):
    ans = r.get("answers")
    qs = r.get("questions") if isinstance(r.get("questions"), list) and r.get("questions") else None
    if qs is None and isinstance(tool_in.get("questions"), list) and tool_in.get("questions"):
        qs = tool_in.get("questions")
    if qs is not None:
        lq = qs[-1]
        if not (isinstance(lq, dict) and isinstance(lq.get("question"), str)):
            return "", [], []
        q = lq["question"]
        opts = lq.get("options") if isinstance(lq.get("options"), list) else []
        if isinstance(ans, dict):
            vals = entry_values(ans[q]) if q in ans else []
        elif isinstance(ans, list) and len(ans) >= len(qs):
            vals = entry_values(ans[-1])
        else:
            vals = []
        return q, opts, vals
    if isinstance(ans, dict) and ans:
        q, val = list(ans.items())[-1]
        return q, [], entry_values(val)
    if isinstance(ans, list) and ans and isinstance(ans[-1], dict) and isinstance(ans[-1].get("question"), str):
        opts = ans[-1].get("options") if isinstance(ans[-1].get("options"), list) else []
        return ans[-1]["question"], opts, entry_values(ans[-1])
    return "", [], []
tr = d.get("tool_response")
if isinstance(tr, str):
    try:
        tr = json.loads(tr)
    except Exception:
        tr = None
if isinstance(tr, dict) and tr.get("isError") is not True and tr.get("is_error") is not True:
    q, opts, vals = final_qa(tr, ti)
    cleaned = [clean_answer(v) for v in vals]
    has_answer = (
        "1"
        if is_approval_question(q, opts)
        and cleaned
        and any(c and AFFIRM_RE.search(c) for c in cleaned)
        and not any(HOLD_RE.search(c) for c in cleaned)
        else ""
    )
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
    ti.get("file_path") or ti.get("path"),
    has_answer,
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
      printf 'sed\n\nPreToolUse\n\n\n\n\n\n\n\n'
      return ;;
    *'"hook_event_name"'*:*'"PostToolUse"'*)
      printf 'sed\n\nPostToolUse\n\n\n\n\n\n\n\n'
      return ;;
  esac
  field() { printf '%s' "$flat" | sed -n "s/.*\"$1\" *: *\"\\([^\"]*\\)\".*/\\1/p"; }
  printf 'sed\n'
  for k in session_id hook_event_name prompt; do
    printf '%s\n' "$(field "$k")"
  done
  printf '\n\n\n\n\n\n'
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

  session=$(printf '%s' "$session" | tr -cd 'A-Za-z0-9_-')
  event=$(printf '%s' "$event" | tr -cd 'A-Za-z')

  if { [ "$event" = "PreToolUse" ] || [ "$event" = "PostToolUse" ]; } && [ "$parser" = "sed" ]; then
    printf 'slow-design: jq or python3 is required for the %s write-gate; skipping check\n' "$event" >&2
    exit 0
  fi
  [ -n "$session" ] || exit 0

  # shortcut: one empty file per session set to wait (plus gate/approved markers), never cleaned up
  dir="${PLUGIN_DATA:-${CLAUDE_PLUGIN_DATA:-${TMPDIR:-/tmp}}}/slow-design"
  flag="$dir/$session"
  gate="$dir/$session.gate"
  approved="$dir/$session.approved"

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
    [ -f "$flag" ] || exit 0
    [ -z "$agent_id" ] || exit 0
    [ -f "$gate" ] || exit 0
    tool_lc=$(printf '%s' "$tool" | tr 'A-Z' 'a-z')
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
  case "$first_token" in
    /think-before-designing) is_direct_skill=1 ;;
    /*:think-before-designing)
      case "${first_token#/}" in
        */*) ;;
        *) is_direct_skill=1 ;;
      esac
      ;;
  esac
  if [ "$is_direct_skill" = "1" ] && [ -f "$flag" ] && [ -z "$agent_id" ] && [ "$perm" != "dontAsk" ]; then
    (mkdir -p "$dir" && touch "$gate") 2>/dev/null || printf 'slow-design: could not arm write-gate (%s)\n' "$gate" >&2
  elif [ -e "$gate" ] && ! rm -f "$gate" 2>/dev/null; then
    printf 'slow-design: could not clear write-gate (%s)\n' "$gate" >&2
  fi
  [ -f "$flag" ] && say "$REMINDER"
  exit 0
}
