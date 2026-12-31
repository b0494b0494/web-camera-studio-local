---
description: 多層レビューを通るまで回す (最大3周)
---
1. `npm run gate` を実行する。失敗した層があれば、その層を直してから先に進む。
2. 次のサブエージェントを並列で起動する: spec-reviewer, security-reviewer, architecture-reviewer。
   security-reviewer には harness/vendor/claude-code-security-review/security-review.md の観点と除外基準も渡す。
3. 指摘を1件ずつコードで確かめ、本物だけを直す。直す前に、再現するテストを書けるなら書く。
4. 1 に戻る。指摘がなくなるか、3周したら終える。
5. 直した指摘、直さなかった指摘と理由、未検証の点を報告する。コミットは利用者の確認後。
