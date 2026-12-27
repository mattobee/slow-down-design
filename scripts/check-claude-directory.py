"""Check the Claude directory submission from the repository root."""
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import unquote, urlsplit

edition = Path("claude-directory")
manifest = Path(".claude-plugin/plugin.json")
icon = Path(".claude-plugin/icon.png")
names = ("critique-design", "report-silent-decisions", "think-before-designing")
copies = {icon: Path("assets/icon.png"), Path("LICENSE"): Path("LICENSE")}
for name in names:
    skill = Path("skills") / name
    copies[skill / "SKILL.md"] = skill / "SKILL.md"
    copies.update((ref, ref) for ref in skill.glob("references/**/*.md"))

expected = set(copies) | {manifest, Path("README.md")}


def check(condition, message):
    if not condition:
        raise SystemExit(message)


entries = subprocess.check_output(
    ["git", "ls-files", "--stage", "-z", "--", str(edition)], text=True
).split("\0")
tracked = set()
for entry in filter(None, entries):
    metadata, path = entry.split("\t", 1)
    mode, _, stage = metadata.split()
    check(mode == "100644" and stage == "0", f"{path}: expected a regular non-executable file")
    tracked.add(Path(path).relative_to(edition))

check(not edition.is_symlink() and edition.is_dir(), f"{edition}: expected a directory")
files = set()
for path in edition.rglob("*"):
    check(not path.is_symlink(), f"{path}: symlinks are not allowed")
    if not path.is_dir():
        check(path.is_file() and not path.stat().st_mode & 0o111, f"{path}: expected a non-executable file")
        files.add(path.relative_to(edition))

for label, paths in (("tracked", tracked), ("on disk", files)):
    check(paths == expected,
          f"{edition} ({label}): missing {sorted(expected - paths)}, unexpected {sorted(paths - expected)}")

for path, source in copies.items():
    check(source.is_file() and (edition / path).read_bytes() == source.read_bytes(),
          f"{edition / path}: copy does not match {source}")

data = json.loads((edition / manifest).read_text(encoding="utf-8"))
check(data.keys() == {"name", "displayName", "version", "description", "author", "icon",
                      "keywords", "supportUrl", "repository", "homepage"},
      f"{edition / manifest}: unexpected or missing manifest fields")
check(data["name"] == "slow-design-directory" and data["icon"] == f"./{icon.as_posix()}",
      f"{edition / manifest}: wrong edition name or icon")

targets = {(edition / path).resolve() for path in expected}
for path in sorted(expected - {manifest, icon}):
    text = (edition / path).read_text(encoding="utf-8")
    check("\x00" not in text, f"{path}: expected text")
    if path.name == "SKILL.md":
        frontmatter = text.split("---\n", 2)
        check(len(frontmatter) == 3 and not frontmatter[0], f"{path}: missing skill frontmatter")
        fields = [line.partition(": ") for line in frontmatter[1].splitlines() if line.strip()]
        check(sorted(key for key, _, _ in fields) == ["description", "license", "name"]
              and all(value.strip() for _, _, value in fields), f"{path}: unexpected skill metadata")
    check(not re.search(r"!`|^[ \t]*(?:`{3,}|~{3,})[ \t]*(?:!|(?:bash|sh|shell|zsh)\b)", text, re.M),
          f"{path}: shell instructions are not allowed")
    # Check the inline Markdown links used by the bundled skills and README.
    for link in re.findall(r"\]\(<?([^\s)>]+)", text):
        target = urlsplit(link)
        if target.scheme == "https":
            continue
        resolved = (edition / path.parent / unquote(target.path)).resolve()
        check(not target.scheme and not target.netloc and (not target.path or resolved in targets),
              f"{path}: link must resolve inside the edition: {link}")
