## Why
エージェントと開発を進めるとき、変更のたびに自動で検査され、結果が返る仕組みが必要。

## What Changes
- `npm run verify` (型・テスト・eval・監査) と CI
- Claude Code の hooks とレビュー用サブエージェント
- eval のケースと採点器

## Capabilities
### New Capabilities
- `dev-harness`: 開発時の自動検査

### Modified Capabilities

## Impact
.claude/settings.json, harness/, .github/workflows/ci.yml, evals/, scripts/
