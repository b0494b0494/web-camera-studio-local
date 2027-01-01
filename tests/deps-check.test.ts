// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { check, fingerprint, growth } from '../scripts/deps-check.mjs';

const SHA = 'a'.repeat(40);
const DIGEST = `@sha256:${'b'.repeat(64)}`;
// Assembled at run time so the checker does not read these fixtures as real imports of this file.
const importOf = (spec: string) => `${'imp'}ort x ${'fr'}om '${spec}';\n`;

const entry = (name: string, extra: object = {}) => ({
    version: '1.0.0',
    resolved: `https://registry.npmjs.org/${name}/-/${name}-1.0.0.tgz`,
    integrity: 'sha512-x',
    license: 'MIT',
    ...extra,
});

const json = (value: unknown) => JSON.stringify(value);
const manifest = (extra: object = {}) => json({ dependencies: { good: '1' }, scripts: {}, ...extra });
const lock = (packages: Record<string, object>) => json({ packages: { '': {}, ...packages } });

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach(root => rmSync(root, { recursive: true, force: true })));

function run(changes: Record<string, string> = {}, policyChanges: object = {}) {
    const root = mkdtempSync(join(tmpdir(), 'deps-'));
    roots.push(root);
    const files: Record<string, string> = {
        'package.json': manifest(),
        'package-lock.json': lock({ 'node_modules/good': entry('good') }),
        'src/a.ts': importOf('good'),
        'index.html': '<script type="module" src="/src/a.ts"></script>',
        '.github/workflows/ci.yml': `steps:\n  - uses: actions/checkout@${SHA} # v4\n`,
        'Dockerfile': `FROM node${DIGEST} AS build\nFROM nginx${DIGEST}\nCOPY --from=build /a /a\n`,
        'harness/vendor/note.md': 'vendored',
        ...changes,
    };
    for (const [file, content] of Object.entries(files)) {
        mkdirSync(dirname(join(root, file)), { recursive: true });
        writeFileSync(join(root, file), content);
    }
    const policy = {
        ceiling: 1,
        direct: { dependencies: ['good'] },
        imports: { src: ['good'] },
        licenses: ['MIT'],
        licenseExceptions: {},
        installScripts: [],
        packages: ['good'],
        files: { 'harness/vendor/note.md': fingerprint(join(root, 'harness/vendor/note.md')) },
        ...policyChanges,
    };
    return check(root, policy).join('\n');
}

const withEvil = (extra: object = {}) => lock({ 'node_modules/good': entry('good'), 'node_modules/evil': entry('evil', extra) });
const only = (extra: object) => ({ 'package-lock.json': lock({ 'node_modules/good': entry('good', extra) }) });

describe('dependency policy check', () => {
    it('accepts a tree that matches the policy', () => {
        expect(run()).toBe('');
    });

    it.each<[string, Record<string, string>, RegExp]>([
        ['a new direct dependency', { 'package.json': manifest({ devDependencies: { evil: '1' } }) }, /evil is not an allowed entry/],
        ['overrides', { 'package.json': manifest({ overrides: {} }) }, /"overrides" is not allowed/],
        ['a new transitive package', { 'package-lock.json': withEvil() }, /evil is not in the allowed packages/],
        ['more packages than the ceiling', { 'package-lock.json': withEvil() }, /ceiling is 1/],
        ['an alias', only({ name: 'evil' }), /alias of evil/],
        ['another registry', only({ resolved: 'https://example.com/good.tgz' }), /does not resolve to/],
        ['a missing integrity', only({ integrity: undefined }), /no sha512 integrity/],
        ['an install script', only({ hasInstallScript: true }), /has an install script/],
        ['a new license', only({ license: 'GPL-3.0' }), /license GPL-3\.0/],
        ['an unlisted module', { 'src/a.ts': importOf('evil/sub') }, /import of evil\/sub is not allowed/],
        ['an import allowed elsewhere only', { 'server/a.mjs': importOf('good') }, /not allowed in server/],
        ['a build-output name inside src', { 'src/dist/b.ts': importOf('evil') }, /import of evil is not allowed/],
        ['a computed module path', { 'src/b.ts': `${'imp'}ort(path);` }, /computed path/],
        ['a remote script', { 'index.html': '<script src="https://cdn.example/x.js"></script>' }, /another host/],
        ['a tagged action', { '.github/workflows/ci.yml': 'steps:\n  - uses: actions/checkout@v4\n' }, /commit SHA/],
        ['a tagged image', { 'Dockerfile': 'FROM node:26\n' }, /node:26 is not pinned/],
        ['a tagged compose image', { 'docker-compose.yml': 'services:\n  a:\n    image: nginx:1\n' }, /nginx:1 is not pinned/],
        ['a tagged docker run', { '.github/workflows/ci.yml': 'steps:\n  - run: docker run -d \\\n      ollama/ollama:1\n' }, /not pinned by digest/],
        ['an unpinned download', { 'Dockerfile': `FROM node${DIGEST}\nRUN npm install left\n` }, /unpinned code/],
        ['a new instruction file', { '.agents/new.md': 'x' }, /\.agents\/new\.md: not listed/],
        ['another package manager', { 'Cargo.toml': '' }, /Cargo\.toml: not listed/],
    ])('rejects %s', (_, changes, message) => {
        expect(run(changes)).toMatch(message);
    });

    it('rejects a changed hash and stale entries', () => {
        expect(run({}, { files: { 'harness/vendor/note.md': 'old' } })).toMatch(/differs from the recorded hash/);
        expect(run({}, { packages: ['good', 'gone'] })).toMatch(/gone is listed in packages but gone/);
        expect(run({}, { installScripts: ['gone'] })).toMatch(/unused/);
    });

    it('does not pass when there is nothing to read', () => {
        expect(() => check(join(tmpdir(), 'deps-does-not-exist'), {})).toThrow();
        expect(run({ 'package-lock.json': lock({}) })).toMatch(/no packages found/);
    });

    it('reports every way the policy can grow, and nothing when it shrinks', () => {
        const base = JSON.parse(readFileSync(resolve(__dirname, '../deps-policy.json'), 'utf8'));
        const grown = structuredClone(base);
        grown.ceiling += 1;
        grown.packages.push('evil');
        grown.direct.dependencies.push('evil');
        grown.imports.server.push('evil');
        grown.licenses.push('GPL-3.0');
        grown.licenseExceptions.evil = 'GPL-3.0';
        grown.installScripts.push('evil');
        grown.files.evil = 'x';
        expect(growth(base, grown)).toHaveLength(8);
        expect(growth(grown, base)).toEqual([]);
    });
});
