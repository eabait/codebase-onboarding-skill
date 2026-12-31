#!/usr/bin/env python3
"""Validate every Mermaid diagram in a generated wiki with the real parser.

Thin wrapper around validate_diagrams.mjs (Node + mermaid + jsdom). The
npm packages are installed once into a dedicated cache directory
(~/.cache/codebase-onboarding/mermaid-check, or $XDG_CACHE_HOME) and
reused on subsequent runs, so validation is fast after the first run.

Usage:
    python scripts/validate_diagrams.py [wiki_dir]   (default: wiki/)

Exit codes:
    0  all diagrams parse
    1  at least one diagram failed to parse — fix it and re-run
    2  validation skipped (node/npm missing, install failed, bad target)
       — proceed, but report the limitation honestly.
"""

import shutil
import subprocess
import sys
from pathlib import Path

MERMAID_VERSION = "11"
JSDOM_PACKAGE = "jsdom"


def cache_dir() -> Path:
    base = Path(__import__("os").environ.get("XDG_CACHE_HOME", Path.home() / ".cache"))
    return base / "codebase-onboarding" / "mermaid-check"


def ensure_packages(workdir: Path, npm: str) -> bool:
    """Install mermaid + jsdom into workdir once; return False on failure."""
    if (workdir / "node_modules" / "mermaid").is_dir():
        return True
    print(f"Installing mermaid@{MERMAID_VERSION} + {JSDOM_PACKAGE} into {workdir} (one-time)...")
    result = subprocess.run(
        [npm, "install", "--prefix", str(workdir), "--no-audit", "--no-fund",
         f"mermaid@{MERMAID_VERSION}", JSDOM_PACKAGE],
        capture_output=True, text=True, timeout=300,
    )
    if result.returncode != 0 or not (workdir / "node_modules" / "mermaid").is_dir():
        print("npm install failed — Mermaid validation skipped.")
        print(result.stderr[-2000:] if result.stderr else "")
        return False
    return True


def main() -> int:
    target = Path(sys.argv[1] if len(sys.argv) > 1 else "wiki")
    if not target.exists():
        print(f"Target not found: {target} — Mermaid validation skipped.")
        return 2

    node = shutil.which("node")
    npm = shutil.which("npm")
    if not node or not npm:
        print("node/npm not found on PATH — Mermaid validation skipped.")
        return 2

    workdir = cache_dir()
    workdir.mkdir(parents=True, exist_ok=True)
    if not ensure_packages(workdir, npm):
        return 2

    # Copy the engine next to node_modules so ESM imports resolve; a fresh
    # copy each run keeps the validator in sync with the skill.
    engine_src = Path(__file__).with_name("validate_diagrams.mjs")
    engine = workdir / "validate_diagrams.mjs"
    shutil.copyfile(engine_src, engine)

    result = subprocess.run(
        [node, str(engine), str(target.resolve())],
        cwd=workdir,
    )
    return result.returncode


if __name__ == "__main__":
    sys.exit(main())
