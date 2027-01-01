---
description: 実モデル (ローカル Ollama、無料) の eval を、通るか打ち切られるまで直して回す
---
1. `npm run eval:loop` を実行する。回数と停止条件はスクリプトが決める。
2. 終了コードで分ける。
   - 0: holdout まで通過。`git diff` と点数の推移を報告して終える。
   - 1: `evals/results/loop-report.md` を eval-analyst に分析させ、原因を1つ選んで直し、1 に戻る。
   - 2: 打ち切り。点数の推移と残った失敗を報告し、利用者に判断を仰ぐ。`--reset` を勝手に使わない。
   - 3: 環境の問題。表示された手順を利用者に伝える。ダウンロードは確認してから行う。
3. 直してよいのは `src/agent/prompts.json`、`src/agent/tools.json` の説明、`src/domain` の検証器だけ。
   ケース、採点器、合格基準、停止条件は変えない。holdout の中身を見て直さない。
4. 1回の修正のたびに `npm run gate` を通す。コミットは利用者の確認後。
