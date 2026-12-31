# AI エディターと開発ハーネス

## 使い方
1. 中継サーバーを起動する: `npm run agent`
   - Claude: 起動する端末で `ANTHROPIC_API_KEY` を設定しておく (モデルは `ANTHROPIC_MODEL`、既定 `claude-opus-5-6`)
   - ローカル: Ollama を起動する (モデルは `OLLAMA_MODEL`、既定 `qwen3:8b`)
2. 別の端末で `npm run dev`
3. 録画を止めると「AI Editor」が出る。指示 → プラン確認 → 「書き出す」

Docker の場合は `docker compose up --build`。鍵は環境変数で渡し、ファイルに書かない。

Claude を選ぶと、指示文・動画の長さと大きさ・明るさの数値・編集プランが外部へ送られる。映像と音声は送らない。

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
| 1-4 | `npm run gate`: 上に加えてビルドと依存監査 | 非ゼロで終了 |
| 5 | `/review-loop`: 仕様・セキュリティ・構成のレビュー担当を並列実行し、直して再実行 (最大3周) | 指摘を修正 |
| 6 | CI: `verify` と Anthropic の security review action | PR が失敗、指摘がコメントされる |

- 5 の準備: `sh scripts/install-claude-harness.sh` で `.claude/` にコピーする
- 6 の security review には GitHub の secret `ANTHROPIC_API_KEY` が必要 (料金がかかる)。未設定なら何もしない
- 取り込んだ公式コマンドと出所は `harness/vendor/` にある

eval の設計は [eval-design.md](eval-design.md)、構成は [architecture.md](architecture.md)。

## 既知の制限
- 書き出しは実時間の再生録画。タブを表示したままにする
- 色調整の書き出しは Canvas の `filter` に対応するブラウザが必要
- テキストの位置は上・中央・下。途中の区間の削除、字幕の自動生成、BGM は未対応
- 手動の「Apply Edits」はプレビューのみ (以前から)
- Rust/WASM クレートはアプリから呼んでいない (以前の読み込み処理は動作していなかったため削除)
- `tests/editor.test.ts` と `tests/editor-overlay.test.ts` は、以前からの緩いモックが原因で型検査の対象外
- 書き出し中にタブを隠すと、書き出しは中止される
