## ADDED Requirements

### Requirement: 依存は許可一覧を超えない
ゲートは、許可一覧にない直接依存、推移的依存、取り込みコードがあるとき失敗しなければならない (MUST)。

#### Scenario: 依存の追加
- **WHEN** 許可一覧にないパッケージが `package-lock.json` に現れる
- **THEN** ゲートは最初の層で非ゼロ終了し、名前を表示する

#### Scenario: 一覧の拡大
- **WHEN** PR が基準ブランチより許可一覧か上限を増やす
- **THEN** CI は失敗する

### Requirement: 外部参照は固定する
workflow の Action はコミット SHA で、コンテナイメージは digest で指定しなければならない (MUST)。

#### Scenario: タグ指定
- **WHEN** `uses:` や `FROM` がタグだけを指定する
- **THEN** 検査は失敗する

### Requirement: 検査は空振りしない
検査は、対象ファイルを読めないときに失敗し、規則ごとに違反例で失敗することをテストしなければならない (MUST)。

#### Scenario: lock がない
- **WHEN** `package-lock.json` を読めない
- **THEN** 検査は非ゼロ終了する
