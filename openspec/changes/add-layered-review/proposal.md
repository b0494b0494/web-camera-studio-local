## Why
処理が画面のコードに混ざり、書き出しが二重になっていた。レビューと評価を複数の層で繰り返せるようにする。

## What Changes
- src を domain / agent / media / storage / ui に分け、依存の向きをテストで固定する
- 書き出しを1本にまとめる
- 層ごとのゲート、レビュー担当、Anthropic の security review コマンド (MIT) を取り込む (有料の CI 実行はしない)
- eval に分類、holdout、ベースライン、レビュー担当の評価を追加する

## Capabilities
### New Capabilities
- `architecture`: 層と依存の要件
- `review-loop`: 多層レビューと評価の要件

### Modified Capabilities

## Impact
src/ 全体の移動、evals/, harness/, scripts/, .github/workflows/
