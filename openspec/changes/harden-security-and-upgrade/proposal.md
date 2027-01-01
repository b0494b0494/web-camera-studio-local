## Why
依存に既知の脆弱性があり (happy-dom, vite/esbuild)、XSS・壊れた本番ビルド・CDN の固定されていない読み込みも見つかった。

## What Changes
- 依存を最新メジャーへ更新し、未使用の preact / preact-hooks を削除する
- Shoelace を CDN から同梱に切り替え、CSP などのヘッダーを設定する
- 利用者の入力を HTML として解釈しない。インラインイベントと `new Function` を削除する
- package-lock.json をコミット対象にし、Docker ビルドを直す

## Capabilities
### New Capabilities
- `app-security`: ブラウザアプリと配信の安全性要件

### Modified Capabilities

## Impact
index.html, src/ui/*, src/media/*, nginx.conf, Dockerfile*, docker-compose.yml, package.json
