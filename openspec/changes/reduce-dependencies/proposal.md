## Why
依存を通じて脆弱性や改ざんが入る口を減らしたい。現在の `npm audit` は 0 件だが、推移的依存には過去にマルウェアが混入したパッケージがあり、GitHub Actions と Docker イメージの一部は後から差し替えられる指定になっている。

## What Changes
- 依存が増えないことを確かめる検査と、ブラウザでの挙動検査をゲートに足す
- localforage と Shoelace を自作に置き換え、配布物の外部依存を 0 にする
- 使っていない開発用依存と WASM クレートを削除し、Vitest を `node:test` に移す
- Actions と Docker イメージを固定する

詳細は `doc/dependency-reduction.md`。

## Capabilities
### New Capabilities
- `dependency-policy`: 依存の許可一覧と機械的な検査
- `dependency-replacement`: 置き換えで挙動と保存データを壊さないための条件

### Modified Capabilities

## Impact
package.json, package-lock.json, scripts/, src/storage/, src/ui/, index.html, tests/, .github/, Dockerfile*, wasm-video-processor/ (削除), README.md, doc/
