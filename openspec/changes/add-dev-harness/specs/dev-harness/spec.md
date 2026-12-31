## ADDED Requirements

### Requirement: 一括検証
リポジトリは型検査・テスト・eval・依存監査を1つのコマンドで実行できなければならない (MUST)。

#### Scenario: 失敗の伝播
- **WHEN** いずれかの検査が失敗する
- **THEN** コマンドは非ゼロで終了する

### Requirement: eval の合格基準
eval は指定した合格率を下回ると失敗しなければならない (MUST)。

#### Scenario: 台本モデル
- **WHEN** `npm run eval` をキーなしで実行する
- **THEN** 台本の応答でハーネスを検査し、実モデルの品質ではないことを明記する

### Requirement: 編集後のフィードバック
Claude Code の hooks は TypeScript の編集後に型エラーをエージェントへ返すものとする (SHALL)。

#### Scenario: 型エラー
- **WHEN** 型エラーを含む編集をする
- **THEN** hook が終了コード 2 でエラー内容を返す
