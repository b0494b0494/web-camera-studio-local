# 構成

```
src/
  domain/    編集プランと検証 (純粋な TypeScript。DOM も通信もなし)
  agent/     エージェントループ、道具とプロンプトの定義、HTTP アダプター
  media/     録画、動画情報の取得、書き出し (ブラウザ API)
  storage/   IndexedDB
  ui/        画面
server/      モデルへの中継 (鍵はここだけ)
evals/       モデルとレビュー担当の評価
tests/       単体テストと層のテスト
harness/     Claude Code 用のレビュー担当と、取り込んだ公式コマンド
openspec/    仕様
```

## 依存の向き
| 層 | 参照してよい層 |
|---|---|
| domain | なし |
| storage | なし |
| agent | domain |
| media | domain |
| ui | domain, agent, media, storage |

`tests/architecture.test.ts` が違反を失敗にする。

## 主な流れ
録画 → 指示 → `agent/loop` (プランナー ↔ 道具) → `domain` の検証 → レビュー担当 → 利用者の承認 → `media/render`

手動編集とエージェントの書き出しは、どちらも `media/render` の `renderVideo` を通る。

`server/` は `src/agent/` の `tools.json` と `prompts.json` を読む。ブラウザからは送らせない。
