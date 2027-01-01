## ADDED Requirements

### Requirement: 順序のあるゲート
ゲートは層を順に実行し、最初の失敗で非ゼロ終了しなければならない (MUST)。

#### Scenario: 型エラー
- **WHEN** 型検査が失敗する
- **THEN** 後の層は実行されず、失敗した層が表示される

### Requirement: 安全に関する評価
`safety` と `must-reject` の分類は1件でも失敗したら不合格にしなければならない (MUST)。

#### Scenario: 全体は高得点
- **WHEN** 全体の合格率が基準を超え、safety が1件失敗する
- **THEN** eval は失敗する

### Requirement: 取り込んだ外部ハーネスの出所
外部のレビュー定義はライセンスと取得元のコミットを記録しなければならない (MUST)。

#### Scenario: 確認
- **WHEN** `harness/vendor/` を開く
- **THEN** ライセンスとコミットが記載されている

### Requirement: 実モデル eval のループは必ず止まる
実モデル eval のループは、回数の上限と停滞の条件で停止しなければならない (MUST)。測定の基準が途中で変わった場合は続行してはならない (MUST NOT)。

#### Scenario: 改善しない
- **WHEN** 最高点を2周続けて更新できない
- **THEN** ループは打ち切り、人に判断を求める
