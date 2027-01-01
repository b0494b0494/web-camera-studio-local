## ADDED Requirements

### Requirement: 利用者入力の安全な描画
アプリは利用者やモデルが与えた文字列を HTML として解釈してはならない (MUST NOT)。

#### Scenario: マークアップを含むオーバーレイ文字
- **WHEN** 利用者が `<img src=x onerror=alert(1)>` をテキストオーバーレイに入力する
- **THEN** 一覧には文字列がそのまま表示され、要素は生成されない

### Requirement: 外部スクリプトを読み込まない
配信されるページは同一オリジンのスクリプトだけを実行し (SHALL)、CSP でそれを強制しなければならない (MUST)。

#### Scenario: 本番配信
- **WHEN** nginx 版のページを取得する
- **THEN** 応答に `script-src 'self'` を含む CSP がある

### Requirement: 既知の脆弱性がない依存
検証コマンドは moderate 以上の既知脆弱性がある依存を失敗にしなければならない (MUST)。

#### Scenario: 監査
- **WHEN** `npm run verify` を実行する
- **THEN** `npm audit --audit-level=moderate` が成功しない限り失敗する
