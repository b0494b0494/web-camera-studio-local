## 1. 依存
- [x] 1.1 preact / preact-hooks を削除し、開発依存を最新にする
- [x] 1.2 package-lock.json をコミット対象にする
## 2. アプリ
- [x] 2.1 XSS を直し、インラインイベントと new Function を削除する
- [x] 2.2 Shoelace を同梱し、sl-option に直す
- [x] 2.3 停止直後の録画データ欠落と処理中フラグの不具合を直す
## 3. 配信
- [x] 3.1 nginx のヘッダー、Dockerfile、compose を直す
- [ ] 3.2 Docker ビルドの確認
