#!/usr/bin/env python3
"""Check every versioned manifest has the release version, and that none is missing from release-please-config.json.

Prints the version when everything matches. Run from the repository root.
"""
import json
import subprocess
import sys


def load(path):
    with open(path) as f:
        return json.load(f)


listed = [f["path"] for f in load("release-please-config.json")["packages"]["."]["extra-files"]]
expected = load(".release-please-manifest.json")["."]
errors = []

for path in listed:
    version = load(path).get("version")
    if version != expected:
        errors.append(f"{path}: version is {version!r}, expected {expected!r}")

# Eval fixtures have their own versions and are not released.
tracked = subprocess.run(["git", "ls-files", "*.json", ":!evals"], capture_output=True, text=True, check=True).stdout.split()
for path in tracked:
    data = load(path)
    if path not in listed and isinstance(data, dict) and "version" in data:
        errors.append(f"{path}: has a version but is not in release-please-config.json extra-files")

if errors:
    print("\n".join(errors))
    sys.exit(1)
print(expected)
