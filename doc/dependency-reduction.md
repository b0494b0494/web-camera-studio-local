# 依存削減の設計

状態: **設計は承認済み。P0 から P3 を実装した (7 から 10 章)。P4 は見送った (11 章)。** 2 章の棚卸しは P0 前の時点。
対象: `main` の `f0d7989`。調査日: 2027-01-01。

## 1. 結論

- 利用者に配る依存 (Shoelace と localforage、計 21 パッケージ) は自作に置き換え、0 にする。
- 開発ツールは使っていないものを消し、Vitest は Node 組み込みの `node:test` に移す。
- Vite、TypeScript、nginx、Node、公式の GitHub Actions は残す。自作すると危険が増える。
- 減らす前に、依存が増えないことと挙動が変わらないことを機械で確かめる仕組みを入れる。
- パッケージ数は 148 から 73 になる (任意の段階まで進めると 66)。

現在の `npm audit` は 0 件。今ある穴をふさぐ作業ではなく、**今後の侵害や脆弱性が入り込む口を減らす**作業である。自作コードには自作のバグが入るので、置き換える量には上限を置く (4.4)。

## 2. 棚卸し

### 2.1 配布物に入る npm 依存 (dependencies)

| 依存 | 使い方 | パッケージ数 | リスク | 方針 |
|---|---|---|---|---|
| `@shoelace-style/shoelace` 2.20.1 (MIT) | ボタン、スライダー、選択、タブ、カード、アイコンなど 12 部品 | 18 | 推移的依存の `@ctrl/tinycolor` は 4.1.1 と 4.1.2 にマルウェアが混入した ([GHSA-qjqf-7j6f-82c4](https://github.com/advisories/GHSA-qjqf-7j6f-82c4))。使用中の 4.3.3 は対象外。最終公開は 2025-03 で、後継は Web Awesome | **自作** (HTML 標準の部品と CSS、小さなタブ制御)。アイコンは使う約 14 個の SVG だけを MIT の表記付きで取り込む |
| `localforage` 1.10.0 (**Apache-2.0**) | IndexedDB の保存、読み出し、一覧、削除 | 3 | 最終公開は 2022-06。使う機能は一部だけ | **自作** (IndexedDB を直接使う。120 行以内) |

どちらも既知の脆弱性は 0 件。

### 2.2 開発用の npm 依存 (devDependencies)

「過去の勧告」は npm の勧告データで、過去の全版を対象にした勧告の数 (重複を除く)。現在の固定版はどれも対象外。

| 依存 | 使い方 | 過去の勧告 | 方針 |
|---|---|---|---|
| `@vitest/ui` | `test:ui` だけ | 中 1 (Vitest 側にも UI サーバーの重大な勧告がある) | **削除** |
| `@testing-library/jest-dom` | 読み込むだけで、専用の matcher は未使用 | 0 | **削除** |
| `@testing-library/dom` | `cleanup` を import するだけで、呼んでいない | 0 | **削除** |
| `vitest` | テスト 11 ファイル | 重大 2、中 1 | **`node:test` に移行** (Node 組み込み) |
| `happy-dom` | DOM を使うテスト | 重大 3、高 4、中 1 | **当面残す**。重大な勧告は主に信頼できない HTML やスクリプトを読む場合で、ここでは自分のコードしか読まない。任意の段階で削除 |
| `vite` | 開発サーバーとビルド | 重大 1 を含む 31 | **残す**。開発サーバーは `127.0.0.1` だけに公開する |
| `typescript` (Apache-2.0) | 型検査 | 0 | **残す**。型検査器は自作できない |
| `@types/node` (MIT) | 型定義のみ | 調べていない (実行コードがない) | **残す** |

推移的依存のインストールスクリプトは `fsevents` だけ。CI と Docker は `npm ci --ignore-scripts` を使っている。

### 2.3 GitHub Actions

| Action | 現状 | 方針 |
|---|---|---|
| `actions/checkout`, `actions/setup-node` | `@v4` (タグは後から付け替えられる) | **残す**。コミット SHA で固定 |
| `actions/upload-artifact`, `actions/download-artifact` | SHA で固定済み | **残す** |

4 つとも GitHub 公式。GitHub はランナー自体で信頼しているので、自作しても信頼先は減らない。権限は `contents: read` のみで適切。

### 2.4 Docker イメージ

| イメージ | 使う場所 | 方針 |
|---|---|---|
| `node:26-alpine` | `Dockerfile`, `Dockerfile.agent`, `Dockerfile.dev` | **残す**。digest で固定 |
| `nginx:stable-alpine` | `Dockerfile` | **残す**。digest で固定。静的配信の自作はパストラバーサルなどを招く |
| `ollama/ollama:0.40.26` | `eval-real.yml` | **残す**。digest で固定 |

固定すると修正も止まるので、Dependabot (公開リポジトリは無料) で週 1 回の更新 PR を受ける。

### 2.5 取り込んだコードと指示ファイル

| 対象 | 内容 | 方針 |
|---|---|---|
| `harness/vendor/claude-code-security-review/` | MIT、コミット固定の Markdown | **残す**。実行コードではない。ハッシュを記録 |
| `.agents/skills/` (`.claude/skills/` はリンク) | OpenSpec の指示ファイル | **残す**。エージェントが従う文章なので、ハッシュを記録して変更に気付けるようにする |

### 2.6 その他

| 対象 | 方針 |
|---|---|
| `wasm-video-processor/` (`wasm-bindgen`, `web-sys`, `js-sys`。`Cargo.lock` なし) | **削除**。アプリから呼んでいない |
| Node、npm、git、ブラウザ、Ollama 本体、モデル、OpenSpec CLI | リポジトリ外の実行環境。対象外 |

### 2.7 ライセンス (相談事項)

- Apache-2.0: `localforage` (置き換えで消える)、`typescript` とその実行ファイル、`aria-query`、`expect-type`、`detect-libc`。
- MPL-2.0: `lightningcss` (Vite が使う。12 パッケージ)。MIT でも Apache-2.0 でもない。

どれも開発時だけのもので配布物には入らない (置き換え後)。現状を例外として一覧に書き、新しく増えたら失敗させる。

## 3. 残すものと理由 (自作が危険な部分)

| 部分 | 任せる先 | 理由 |
|---|---|---|
| 暗号、ハッシュ、乱数 | `node:crypto`、Web Crypto | 自作は誤りに気付けない。保存 ID の `Math.random` は `crypto.randomUUID` にする |
| HTML の無害化 | 自作しない。`textContent` と DOM API で組み立てる | 無害化は抜けが出やすい。`editor.ts` の `innerHTML` も置き換えのときに DOM API にする |
| 動画と音声の圧縮、解析 | ブラウザの `MediaRecorder` など | 解析の自作はメモリ安全と互換性の問題を招く |
| HTTP、TLS、静的配信 | nginx、Node | 実績が必要 |
| バンドル、型検査、HTML/CSS 解析 | Vite、TypeScript、ブラウザ | 複雑な解析 |

## 4. ハーネス

### 4.1 層

| 層 | 内容 | 状態 | 実行場所 |
|---|---|---|---|
| L0 依存ポリシー | `scripts/deps-check.mjs`。Node 標準だけで書く | 新規 | 手元と CI (数秒) |
| L1 型 | `npm run check` | 既存 | 手元と CI |
| L2 構造と単体テスト | `npm run test:run` | 既存 | 手元と CI |
| L3 台本 eval | `eval`, `eval:reviewer` | 既存 | 手元と CI |
| L4 ビルドと監査 | `build`, `audit`。CI では `npm audit signatures` も | 拡張 | CI (手元は任意) |
| L5 ブラウザ検査 | `scripts/browser-check.mjs` | 新規 | CI |
| L6 レビュー | サブエージェント 3 種と人の確認 | 既存を利用 | 手元 |

`gate.mjs` は L0 から順に実行し、最初の失敗で止まる。`--quick` は L0 から L3。実モデルの eval はエージェントのコードを変えないので回さない。

### 4.2 L0: 依存が増えないことの検査

正は `deps-policy.json`。名前の許可一覧と上限を持つ。版は `package-lock.json` が持つので、版の更新だけでは変わらない。

1. `package.json` の直接依存と、lock の全パッケージ名が許可一覧の中にある。
2. lock のパッケージ数が上限以下。削減のたびに上限を下げる。
3. lock の取得元が `registry.npmjs.org` で、`integrity` がある。
4. インストールスクリプトとライセンスの例外は、名前を挙げたものだけ。
5. `src/` と `server/` の import は、相対、`node:`、許可一覧のどれか。最終形では外部 import 0。
6. `index.html` と `src/` が外部の URL からコードや様式を読まない。
7. workflow の `uses:` は 40 桁の SHA。`FROM`、`image:`、`docker run` のイメージは `@sha256:` 付き。
8. workflow と Dockerfile に `npx`、`npm install`、`curl | sh` がない。
9. `harness/vendor/` と `.agents/skills/` のハッシュが記録と一致する。
10. `Cargo.toml` などの別のパッケージ管理ファイルがない (削除後)。
11. PR では、許可一覧と上限を基準ブランチと比べ、増えていたら失敗する。正当に増やすときは、この手順が赤いまま人が確認して取り込む (テストは先に全部走る)。

検査自体のテスト: 規則ごとに「違反すると失敗する」fixture を置く。何も読めなかった場合も失敗にする。

**限界:** 検査や一覧そのものを書き換えれば通る。`deps-policy.json`、`deps-check.mjs`、`gate.mjs`、`.github/` の変更は PR の説明で明示し、人が確認する。ブランチ保護と CODEOWNERS の設定は利用者の判断。

### 4.3 挙動が変わらないことの検査

手順は **先にテストを書き、旧実装で通してから、置き換えて同じテストを通す**。

- **保存 (localforage の置き換え)**
  - 契約: 保存、取得、一覧 (新しい順)、削除、全削除、Blob の中身と型が一致。
  - 互換: 旧実装で作ったデータを新実装で読める。新実装で作ったデータを旧実装で読める (戻せること)。
  - 形式: DB `WebCameraStudio`、ストア `web-camera-studio-recordings`、キーは ID。版を指定せずに開き、ストアがないときだけ作る。
- **画面 (Shoelace の置き換え)**
  - 要素の `id` を変えず、クリック、スライダー、選択、チェック、タブ、無効化の挙動を確かめる。
  - キーボードで操作でき、ラベルがある。
- **共通 (L5)**
  - コンソールエラー 0、CSP 違反 0、自分のサーバー以外への通信 0。

L5 は CI ランナーに入っている Chrome を、Node 組み込みの WebSocket (DevTools Protocol) で操作する。Playwright などは足さない。カメラは Chrome の偽デバイスを使う。手元の Mac では必須にしない。

テストを書き換えるときは、テスト数を減らさず、期待値を弱めない。変えてよいのは要素の作り方とモックだけ。

### 4.4 レビューのループと停止条件

1 段階を 1 PR にする。

1. `npm run gate -- --quick` を通す。
2. `spec-reviewer`, `security-reviewer`, `architecture-reviewer` で確認し、指摘はコードで確かめて直す。
3. CI (L0 から L5) を通す。CI の完了はポーリングしない。
4. 利用者に `git status` と差分を見せ、確認してから add と commit。

次のどれかで**止めて利用者に相談する**。

- レビュー 3 周で指摘が残る。
- 同じ層が、直しても 2 回続けて失敗する。
- 保存データの互換テストが失敗する。
- 新しい依存が必要になる。ライセンスの判断が必要になる。
- 自作コードが上限を超える (保存 120 行、画面の TypeScript 150 行、追加 CSS 300 行)。
- 無害化、暗号、複雑な解析を自作しないと進めない。

## 5. 移行計画

| 段階 | 内容 | 終了条件 | パッケージ数 |
|---|---|---|---|
| P0 | L0、L5、現行実装への挙動テスト、SHA と digest の固定、Dependabot、`min-release-age` | 依存を変えずに全層が通る | 148 |
| P1 | `@vitest/ui`、testing-library 2 つ、WASM クレートを削除 | テスト数が同じで全層が通る | 114 |
| P2 | localforage を自作に | 互換テストが両方向で通る | 111 |
| P3 | Shoelace を自作に。`copy-icons.mjs` も削除 | L5 が通り、配布物の外部依存 0 | 93 |
| P4 | Vitest を `node:test` に | テスト数が同じ。`tsc` の対象に全テストが入る | 73 |
| P5 (任意) | DOM テストを L5 に移し、`happy-dom` を削除 | 確認項目の対応表に抜けがない | 66 |

各段階は PR を戻せば元に戻る。P2 はデータ形式を変えないので、戻しても録画は残る。

### P0 の注意

- `.npmrc` の `min-release-age=7` は、公開から 7 日未満の版を入れない設定 (手元の npm 11.21.3 にある。CI と Docker の npm が対応するかは実装時に確認)。緊急の修正版を入れるときは一時的に外す。
- `.npmrc` に `ignore-scripts=true` を P3 より前に書かない。`prebuild` も動かなくなり、アイコンがコピーされない。

### 採らない案

**Vite もやめて 24 パッケージにする。** P3 の後は `src/` に外部 import がないので、`tsc` の出力をそのまま配れる。ただし開発サーバー、CSS と JSON の読み込み、キャッシュ用のファイル名を自作することになる。開発サーバーの自作はパス処理の危険があり、お勧めしない。

## 6. 設計時点の未確認の点

- 設計だけで、テストもビルドも実行していない。確認したのは `npm audit` (lock のみ) と勧告データ。
- CI ランナーの Chrome で L5 が動くかは P0 で確かめる。
- `vi.mock` などの移行量は P4 の前に数える。
- GitHub の設定 (ブランチ保護、Dependabot alerts) は見ていない。

## 7. P0 の実装メモ

- 実行: `npm run gate` (L0 から L4)、`npm run gate -- --browser` (L5 も。Chrome が必要)。
- 許可一覧は `deps-policy.json`。依存を削ったら一覧と上限も下げる (残っていると失敗する)。
- L5 は手元の Chrome で 12 項目が通った。保存先の名前変更、CSP の強化、文字列を HTML として入れる変更の 3 つは失敗することを確かめた。
- GitHub Actions 上でも通った (PR #6)。
- L5 が確かめないこと: 画像オーバーレイ、トリムのハンドルのドラッグ、選択肢をキーボードや画面操作で選ぶこと、画面の見た目。

## 8. P1 の実装メモ

- `@vitest/ui`、`@testing-library/dom`、`@testing-library/jest-dom` と `wasm-video-processor/` を削除した。
- パッケージ数は 148 から 114。残る依存の版は変えていない。テスト数は 103 のまま。

## 9. P2 の実装メモ

- `localforage` を `src/storage/record-store.ts` (87 行、上限 120 行) に置き換えた。パッケージ数は 114 から 111。
- データベース名、ストア名、キーの持ち方は同じで、版を指定せずに開く。
- `VideoStorage` は保存先を引数で受け取る。単体テストはメモリ上の実装を使い、IndexedDB の実装は L5 が実際の Chrome で確かめる。
- 保存 ID の乱数は `crypto.randomUUID` にした。
- 旧版 (`234eba6`) と新版が互いの録画を読めることを、PR #11 の CI で両方をビルドして確かめた (旧→新→旧)。確認用のコードはコミット `7c646d1` にある。

## 10. P3 の実装メモ

- Shoelace を HTML 標準の部品、CSS、タブの制御 (`src/ui/tabs.ts`) に置き換えた。パッケージ数は 111 から 93。配布物の外部依存は 0。
- **設計との違い:** アイコンは Bootstrap Icons を取り込まず、単純な図形を自分で描いた (`src/ui/icons.css`)。取り込むコードとライセンス表記が増えないため。
- 画面の文字列は HTML として組み立てない。`escapeHtml` は使う場所がなくなったので削除した。
- `copy-icons.mjs` と `public/shoelace/` は削除した。
- 単体テストは要素の作り方だけを変え、期待値は変えていない。

## 11. P4 は見送り (2027-01-01)

利用者の判断で、テスト基盤は Vitest のままにする。冒頭の方針と 2 章、5 章の P4 の記述は実施しない。

- 理由: Vitest は広く使われている道具。開発時だけ使い、配布物に入らない。見送りの時点で `main` の CI の `npm audit` は通っている。
- 受け入れる点: 過去に重大な勧告があった (2 章の表)。パッケージ数は 93 のまま (73 にはならない)。
- 備え: 許可一覧 (L0)、`npm audit` (L4)、Dependabot は続ける。
- 見直すきっかけ: Vitest に、このリポジトリの使い方で影響を受ける勧告が出て、更新で直らないとき。
- P5 (happy-dom の削除) は任意のまま、未着手。
