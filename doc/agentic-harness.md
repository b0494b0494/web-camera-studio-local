# AI エディターと開発ハーネス

## 使い方
1. 中継サーバーを起動する: `npm run agent`
   - Ollama を起動する (無料、ローカル。モデルは `OLLAMA_MODEL`、既定 `qwen3:8b`)
2. 別の端末で `npm run dev`
3. 録画を止めると「AI Editor」が出る。指示 → プラン確認 → 「書き出す」

Docker の場合は `docker compose up --build`。

指示も映像も外部へ送らない。有料の API は使わない。

## アプリ内の仕組み
指示 → プランナー (道具呼び出し) → 検証器 → レビュー用サブエージェント → 利用者の承認 → 書き出し

- 道具入力はすべて検証し、エラーはモデルに返す
- 上限: 8 ターン、道具 30 回、差し戻し 2 回
- レビューは別の文脈で行う。回答がなければ承認扱いにしない

## 開発ハーネス (多層のレビューループ)
| 層 | 仕組み | 失敗したとき |
|---|---|---|
| 0 | TS 編集後の型検査 (hook) | エラーがエージェントに返る |
| 1-3 | 終了前の `gate --quick`: 型、層、テスト、eval (hook) | 直すまで終われない (1回) |
| 1-4 | `npm run gate`: 依存ポリシーと上の検査に加えてビルドと依存監査。CI はブラウザ検査も (`doc/dependency-reduction.md`) | 非ゼロで終了 |
| 5 | `/review-loop`: 仕様・セキュリティ・構成のレビュー担当を並列実行し、直して再実行 (最大3周) | 指摘を修正 |
| 6 | CI: `verify` | PR が失敗 |

- 5 の準備: `sh scripts/install-claude-harness.sh` で `.claude/` にコピーする
- 取り込んだ公式コマンドと出所は `harness/vendor/` にある

eval の設計は [eval-design.md](eval-design.md)、構成は [architecture.md](architecture.md)。

## 既知の制限
- 書き出しは実時間の再生録画。タブを表示したままにする
- 色調整の書き出しは Canvas の `filter` に対応するブラウザが必要
- テキストの位置は上・中央・下。途中の区間の削除、字幕の自動生成、BGM は未対応
- 手動の「Apply Edits」はプレビューのみ (以前から)
- 使っていなかった Rust/WASM クレートは削除した (`doc/dependency-reduction.md` の P1)
- `tests/editor.test.ts` と `tests/editor-overlay.test.ts` は、以前からの緩いモックが原因で型検査の対象外
- 書き出し中にタブを隠すと、書き出しは中止される
