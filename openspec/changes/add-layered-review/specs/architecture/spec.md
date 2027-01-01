## ADDED Requirements

### Requirement: 依存の向き
`domain` は他の層を参照してはならず (MUST NOT)、各層は定めた層だけを参照しなければならない (MUST)。

#### Scenario: 違反の検出
- **WHEN** `domain` のファイルが `ui` を import する
- **THEN** テストが失敗する

### Requirement: 書き出し経路の一本化
手動編集とエージェント編集は同じ書き出し処理を使わなければならない (MUST)。

#### Scenario: 手動トリム
- **WHEN** 利用者が「Apply Trim」を押す
- **THEN** 音声を含めて同じレンダラーで書き出される
