## Why
「最初の3秒を切って少し明るく」のように言葉で編集できるようにする。

## What Changes
- 編集プラン (トリム・色調整・テキスト) を道具呼び出しで組み立てるエージェント
- 検証器と、独立した文脈で判定するレビュー用サブエージェントのフィードバックループ
- Claude API と Ollama を切り替えるローカル中継サーバー
- プランを1回で書き出すレンダラー

## Capabilities
### New Capabilities
- `agentic-editing`: 言葉による編集

### Modified Capabilities

## Impact
src/js/agent/*, src/js/render.ts, server/*, index.html。Claude を選ぶと指示文・動画の長さや大きさ・明るさの統計が外部へ送られる。映像と音声は送らない。
