#!/usr/bin/env bash
# web-deck skill installer (macOS / Linux / Git Bash)
# Usage: curl -fsSL https://raw.githubusercontent.com/RZX00/web-deck/main/install.sh | bash
set -euo pipefail

REPO="https://codeload.github.com/RZX00/web-deck/tar.gz/refs/heads/main"
SKILL_TARGETS=(
  "$HOME/.claude/skills/web-deck"
  "$HOME/.agents/skills/web-deck"
  "$HOME/.cursor/skills/web-deck"
  "$HOME/.gemini/config/skills/web-deck"
)

if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/skills/web-deck/SKILL.md" ]; then
  SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  CLEANUP=""
else
  SRC="$(mktemp -d)"
  CLEANUP="$SRC"
  echo "Downloading web-deck..."
  curl -fsSL "$REPO" | tar -xz -C "$SRC" --strip-components=1
fi

cleanup() {
  if [ -n "$CLEANUP" ]; then
    rm -rf "$CLEANUP"
  fi
}
trap cleanup EXIT

if [ ! -f "$SRC/skills/web-deck/SKILL.md" ] || [ ! -f "$SRC/skills/web-deck/resources/starter-engine/engine/deck.js" ]; then
  echo "web-deck: archive did not contain skills/web-deck/SKILL.md and starter-engine." >&2
  exit 1
fi

echo "Installing the web-deck skill..."
for dir in "${SKILL_TARGETS[@]}"; do
  rm -rf "$dir"
  mkdir -p "$(dirname "$dir")"
  cp -R "$SRC/skills/web-deck" "$dir"
  echo "  skill -> $dir"
done

echo "Done. Start a new session (or run /reload-skills in Claude Code), copy resources/starter-engine/ into your deck workspace, and run npm install."
