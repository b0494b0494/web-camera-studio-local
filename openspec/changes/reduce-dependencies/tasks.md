## 0. 利用者の確認
- [x] 0.1 設計の承認
- [x] 0.2 ライセンス例外と P4、P5 の実施可否

## 1. P0 ハーネス
- [x] 1.1 `deps-policy.json`、`scripts/deps-check.mjs`、違反 fixture のテスト
- [x] 1.2 `gate.mjs` に L0 を追加
- [x] 1.3 `scripts/browser-check.mjs` と、現行実装に対する挙動テスト
- [x] 1.4 Actions の SHA 固定、イメージの digest 固定、Dependabot
- [x] 1.5 `.npmrc` の `min-release-age`

## 2. P1 未使用の削除
- [x] 2.1 `@vitest/ui`、testing-library 2 つを削除
- [x] 2.2 `wasm-video-processor/` と関連する script、README の記述を削除

## 3. P2 保存
- [x] 3.1 IndexedDB の実装、両方向の互換テスト
- [x] 3.2 localforage を削除し、上限を下げる

## 4. P3 画面
- [x] 4.1 部品を標準の HTML に置き換え、`innerHTML` の組み立てを DOM API にする
- [x] 4.2 アイコンを取り込み、Shoelace と `copy-icons.mjs` を削除
- [x] 4.3 前後の画面を利用者に確認

## 5. P4 テスト実行
- 5.1 見送り (2027-01-01、利用者の判断)。Vitest を残す。理由は `doc/dependency-reduction.md` の 11 章

## 6. P5 任意
- [ ] 6.1 DOM テストを L5 に移し、happy-dom を削除
