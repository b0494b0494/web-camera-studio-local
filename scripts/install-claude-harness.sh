#!/bin/sh
# Copies the reviewer subagents and the /review-loop command into .claude/.
set -eu
cd "$(dirname "$0")/.."
mkdir -p .claude/agents .claude/commands
cp harness/claude/agents/*.md .claude/agents/
cp harness/claude/commands/*.md .claude/commands/
echo "Installed. Restart Claude Code, then run /review-loop."
