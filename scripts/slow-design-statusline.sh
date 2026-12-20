#!/bin/sh
# Status line label for Claude Code: prints [SLOW DESIGN] while this session is set to wait,
# and nothing on auto. Claude Code passes the session as JSON on standard input.
# The flag is the one slow-design-mode.sh writes to the plugin's data folder.
session=$(tr -d '\n' | sed -n 's/.*"session_id" *: *"\([^"]*\)".*/\1/p' | tr -cd 'A-Za-z0-9_-')
[ -n "$session" ] || exit 0

# The folder is slow-design-<marketplace>, or slow-design-inline with --plugin-dir
for flag in "${CLAUDE_CONFIG_DIR:-$HOME/.claude}"/plugins/data/slow-design-*/slow-design/"$session"; do
  [ -f "$flag" ] && { printf '[SLOW DESIGN]'; break; }
done
exit 0
