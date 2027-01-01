## Why
「最初の3秒を切って少し明るく」のように言葉で編集できるようにする。

## What Changes
- 編集プラン (トリム・色調整・テキスト) を道具呼び出しで組み立てるエージェント
- 検証器と、独立した文脈で判定するレビュー用サブエージェントのフィードバックループ
- ローカルの Ollama につなぐ中継サーバー (有料 API は使わない)
- プランを1回で書き出すレンダラー

## Capabilities
### New Capabilities
- `agentic-editing`: 言葉による編集

### Modified Capabilities

## Impact
src/agent/*, src/domain/*, src/media/render.ts, server/*, index.html。指示も映像も外部へ送らない。
