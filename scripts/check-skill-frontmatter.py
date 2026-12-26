import json
import re
import sys
from pathlib import Path


def scalar(value):
    # shortcut: single-line scalars only; use a YAML parser if skills need richer frontmatter.
    if value.startswith('"'):
        decoded, end = json.JSONDecoder().raw_decode(value)
    elif value.startswith("'"):
        match = re.match(r"'((?:[^']|'')*)'", value)
        if not match:
            raise ValueError
        decoded, end = match[1].replace("''", "'"), match.end()
    else:
        if not value or value[0] in "#|>&*!{[":
            raise ValueError
        return re.split(r"[ \t]+#", value, maxsplit=1)[0].rstrip(" \t")
    if not re.fullmatch(r"(?:[ \t]+#.*|[ \t]*)", value[end:]):
        raise ValueError
    return decoded


assert scalar('"a \\"b\\"" # c') == 'a "b"' and scalar("'it''s'") == "it's" and scalar("a#b # c") == "a#b"
# YAML keeps other Unicode whitespace, such as a no-break space, as part of the value.
assert scalar("a\xa0#b\xa0") == "a\xa0#b\xa0"

failed = False
for path in sorted(Path("skills").glob("*/SKILL.md")):
    lines = path.read_text(encoding="utf-8").split("\n")
    if not lines or lines[0] != "---" or "---" not in lines[1:]:
        print(f"{path}: missing frontmatter", file=sys.stderr)
        failed = True
        continue
    header = "\n".join(lines[1:lines.index("---", 1)])
    for key in ("name", "description"):
        # Group 2 is every indented or blank line after the key, so a wrapped value cannot pass as a short one.
        matches = re.findall(rf"(?m)^{key}:[ \t]*(.*)((?:\n(?:[ \t].*)?)*)", header)
        try:
            (value, continuation), = matches
            if any(line.strip(" \t")[:1] not in ("", "#") for line in continuation.split("\n")):
                raise ValueError
            value = scalar(value)
        except ValueError:
            message = f"use one single-line {key} string (double quotes use JSON escapes)"
        else:
            if key == "name" and value != path.parent.name:
                message = f"name must match the directory name: {path.parent.name}"
            elif key == "description" and len(value) > 1024:
                message = f"description has {len(value)} characters; the limit is 1024"
            else:
                continue
        print(f"{path}: {message}", file=sys.stderr)
        failed = True

sys.exit(failed)
