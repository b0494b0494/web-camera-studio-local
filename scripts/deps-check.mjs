// Fails when a dependency appears that deps-policy.json does not list. Node built-ins only.
//   node scripts/deps-check.mjs                 check the working tree
//   node scripts/deps-check.mjs --base <ref>    also fail if the policy grew since <ref>
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync, readlinkSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const REGISTRY = 'https://registry.npmjs.org/';
const DEP_FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
const CODE_DIRS = ['src', 'server', 'scripts', 'evals', 'tests'];
const HASHED_DIRS = ['harness/vendor', '.agents', '.claude/skills'];
// Package manager files other than npm's. Each one found must be listed (with its hash) in the policy.
const OTHER_MANIFESTS = /^(Cargo\.(toml|lock)|go\.mod|requirements.*\.txt|pyproject\.toml|Gemfile|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|npm-shrinkwrap\.json)$/;
// Build output is skipped, but not a folder of the same name inside the code that is checked.
const CHECKED = /^(src|server|scripts|evals|tests|harness|\.agents|\.claude|\.github)(\/|$)/;
const skipped = (name, parent) => name === 'node_modules' || name === '.git' || ((name === 'dist' || name === 'target') && !CHECKED.test(parent));
const PINNED_IMAGE = /@sha256:[0-9a-f]{64}$/;

function walk(root, dir = '') {
    const path = join(root, dir);
    if (!existsSync(path)) return [];
    return readdirSync(path, { withFileTypes: true }).flatMap(entry => {
        if (skipped(entry.name, dir)) return [];
        const relative = dir ? `${dir}/${entry.name}` : entry.name;
        return entry.isDirectory() ? walk(root, relative) : [relative];
    });
}

/** SHA-256 of a file, or of the target for a symlink, so a retargeted link is noticed. */
export function fingerprint(path) {
    const content = lstatSync(path).isSymbolicLink() ? `link:${readlinkSync(path)}` : readFileSync(path);
    return createHash('sha256').update(content).digest('hex');
}

export function hashedFiles(root) {
    const files = [...HASHED_DIRS.flatMap(dir => walk(root, dir)), ...walk(root).filter(f => OTHER_MANIFESTS.test(f.split('/').pop()))];
    return [...new Set(files)].filter(f => !f.endsWith('.DS_Store')).sort();
}

const packageName = key => key.split('node_modules/').pop();

function checkPackages(root, policy, fail) {
    const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));
    const entries = Object.entries(lock.packages ?? {}).filter(([key]) => key);
    if (entries.length === 0) fail('package-lock.json: no packages found');

    for (const field of DEP_FIELDS) {
        for (const name of Object.keys(manifest[field] ?? {})) {
            if (!policy.direct[field]?.includes(name)) fail(`package.json: ${name} is not an allowed entry of ${field}`);
        }
        for (const name of policy.direct[field] ?? []) {
            if (!manifest[field]?.[name]) fail(`policy: ${name} is listed in direct.${field} but not used, remove it`);
        }
    }
    for (const field of ['overrides', 'bundleDependencies', 'bundledDependencies', 'workspaces']) {
        if (manifest[field]) fail(`package.json: "${field}" is not allowed`);
    }

    if (entries.length > policy.ceiling) fail(`package-lock.json: ${entries.length} packages, ceiling is ${policy.ceiling}`);

    const installScripts = new Set();
    const exceptions = new Set();
    for (const [key, info] of entries) {
        const name = packageName(key);
        if (!policy.packages.includes(name)) fail(`package-lock.json: ${name} is not in the allowed packages`);
        if (info.name && info.name !== name) fail(`package-lock.json: ${name} is an alias of ${info.name}`);
        const tarball = `${REGISTRY}${name}/-/${name.split('/').pop()}-${info.version}.tgz`;
        if (info.resolved !== tarball) fail(`package-lock.json: ${name} does not resolve to ${tarball}`);
        if (!info.integrity?.startsWith('sha512-')) fail(`package-lock.json: ${name} has no sha512 integrity`);
        if (info.hasInstallScript) {
            installScripts.add(name);
            if (!policy.installScripts.includes(name)) fail(`package-lock.json: ${name} has an install script`);
        }
        if (!policy.licenses.includes(info.license)) {
            exceptions.add(name);
            if (policy.licenseExceptions[name] !== info.license) {
                fail(`package-lock.json: ${name} has license ${info.license}, which is not allowed`);
            }
        }
    }

    const present = new Set(entries.map(([key]) => packageName(key)));
    for (const name of policy.packages) if (!present.has(name)) fail(`policy: ${name} is listed in packages but gone, remove it`);
    for (const name of policy.installScripts) if (!installScripts.has(name)) fail(`policy: install script exception ${name} is unused, remove it`);
    for (const name of Object.keys(policy.licenseExceptions)) if (!exceptions.has(name)) fail(`policy: license exception ${name} is unused, remove it`);
}

function checkSources(root, policy, fail) {
    // Errs on the side of failing: a match inside a comment or string counts too.
    const specifier = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)(['"`])([^'"`\n]+)\1/g;
    const remote = /(?:\b(?:src|href)\s*=\s*|@import\s+(?:url\()?|\burl\(\s*|\bfrom\s+|\bimport\s*\(?\s*|\bfetch\(\s*|\bWorker\(\s*)["'`]?\s*(?:https?:)?\/\/[\w[]/i;
    let scanned = 0;
    for (const dir of CODE_DIRS) {
        for (const file of walk(root, dir).filter(f => /\.(m|c)?(j|t)sx?$/.test(f))) {
            scanned++;
            const source = readFileSync(join(root, file), 'utf8');
            for (const [, , spec] of source.matchAll(specifier)) {
                if (/^(\.{1,2}\/|\/|node:)/.test(spec)) continue;
                const name = spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/');
                if (!policy.imports[dir]?.includes(name)) fail(`${file}: import of ${spec} is not allowed in ${dir}/`);
            }
            if ((dir === 'src' || dir === 'server') && /\bimport\s*\(\s*(?!['"])/.test(source)) {
                fail(`${file}: dynamic import of a computed path`);
            }
        }
    }
    if (scanned === 0) fail('no source files found');

    for (const file of ['index.html', ...walk(root, 'src'), ...walk(root, 'public').filter(f => !f.endsWith('.svg'))]) {
        if (existsSync(join(root, file)) && remote.test(readFileSync(join(root, file), 'utf8'))) {
            fail(`${file}: loads code or style from another host`);
        }
    }
}

function checkPins(root, fail) {
    const read = file => readFileSync(join(root, file), 'utf8').replace(/\\\r?\n/g, ' ').split('\n').filter(l => !/^\s*#/.test(l));
    const files = walk(root);
    const workflows = walk(root, '.github').filter(f => /\.ya?ml$/.test(f) && !f.endsWith('dependabot.yml'));
    const dockerfiles = files.filter(f => /(^|\/)Dockerfile[^/]*$|\.Dockerfile$/.test(f));
    const composes = files.filter(f => /(^|\/)(docker-)?compose[^/]*\.ya?ml$/.test(f));
    if (!workflows.some(f => f.startsWith('.github/workflows/'))) fail('.github/workflows: no workflow found');

    for (const file of workflows) {
        for (const line of read(file)) {
            const uses = line.match(/^\s*(?:-\s*)?uses:\s*["']?([^\s"'#]+)/)?.[1];
            if (uses && !uses.startsWith('./') && !/@[0-9a-f]{40}$/.test(uses)) fail(`${file}: ${uses} is not pinned to a commit SHA`);
            if (/\bdocker\s+(run|pull|create)\b/.test(line) && !/@sha256:[0-9a-f]{64}\b/.test(line)) {
                fail(`${file}: container image is not pinned by digest: ${line.trim()}`);
            }
        }
    }
    for (const file of [...workflows, ...composes]) {
        for (const line of read(file)) {
            const image = line.match(/^\s*(?:-\s*)?(?:image|container):\s*["']?([^\s"'#]+)/)?.[1];
            if (image && !PINNED_IMAGE.test(image)) fail(`${file}: ${image} is not pinned by digest`);
        }
    }
    for (const file of dockerfiles) {
        const stages = new Set(['scratch']);
        for (const line of read(file)) {
            const from = line.match(/^\s*FROM\s+(?:--\S+\s+)*(\S+)(?:\s+AS\s+(\S+))?/i);
            const copied = line.match(/--from=(\S+)/)?.[1];
            for (const image of [from?.[1], copied]) {
                if (image && !stages.has(image) && !PINNED_IMAGE.test(image)) fail(`${file}: ${image} is not pinned by digest`);
            }
            if (from?.[2]) stages.add(from[2]);
        }
    }

    const scripts = Object.values(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).scripts ?? {});
    const commands = [...[...workflows, ...dockerfiles].flatMap(f => read(f).map(line => [f, line])), ...scripts.map(s => ['package.json', s])];
    for (const [file, line] of commands) {
        if (/\bnpx\b|\bnpm\s+(install|i|add|exec)\b|\b(curl|wget)\b.*\|\s*(ba)?sh\b/.test(line)) {
            fail(`${file}: fetches unpinned code: ${line.trim()}`);
        }
    }
}

function checkFiles(root, policy, fail) {
    const files = hashedFiles(root);
    for (const file of files) {
        if (!(file in policy.files)) fail(`${file}: not listed in policy files`);
        else if (policy.files[file] !== fingerprint(join(root, file))) fail(`${file}: content differs from the recorded hash`);
    }
    for (const file of Object.keys(policy.files)) if (!files.includes(file)) fail(`policy: ${file} is recorded but gone, remove it`);
}

/** Returns one message per violation; empty means the tree matches the policy. */
export function check(root, policy) {
    const violations = [];
    const fail = message => violations.push(message);
    checkPackages(root, policy, fail);
    checkSources(root, policy, fail);
    checkPins(root, fail);
    checkFiles(root, policy, fail);
    return [...new Set(violations)];
}

/** What `next` allows that `base` did not. A changed hash is not growth; a new file is. */
export function growth(base, next) {
    const added = (label, before = [], after = []) => after.filter(x => !before.includes(x)).map(x => `${label}: ${x}`);
    const keyed = field => new Set([...Object.keys(base[field] ?? {}), ...Object.keys(next[field] ?? {})]);
    return [
        ...(next.ceiling > base.ceiling ? [`ceiling: ${base.ceiling} -> ${next.ceiling}`] : []),
        ...added('packages', base.packages, next.packages),
        ...added('installScripts', base.installScripts, next.installScripts),
        ...added('licenses', base.licenses, next.licenses),
        ...added('licenseExceptions', Object.entries(base.licenseExceptions).map(String), Object.entries(next.licenseExceptions).map(String)),
        ...added('files', Object.keys(base.files), Object.keys(next.files)),
        ...[...keyed('direct')].flatMap(k => added(`direct.${k}`, base.direct[k], next.direct[k])),
        ...[...keyed('imports')].flatMap(k => added(`imports.${k}`, base.imports[k], next.imports[k])),
    ];
}

function policyAt(ref) {
    const git = args => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    git(['rev-parse', '--verify', `${ref}^{commit}`]); // an unknown ref must fail, not pass
    if (!git(['ls-tree', '--name-only', ref, '--', 'deps-policy.json']).trim()) return null;
    return JSON.parse(git(['show', `${ref}:deps-policy.json`]));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    const { values } = parseArgs({ options: { base: { type: 'string' } } });
    const policy = JSON.parse(readFileSync('deps-policy.json', 'utf8'));
    const violations = check('.', policy);
    if (values.base !== undefined) {
        const base = policyAt(values.base);
        if (base) violations.push(...growth(base, policy).map(x => `policy grew since ${values.base}: ${x}`));
        else console.log(`${values.base} has no deps-policy.json yet; nothing to compare`);
    }
    if (violations.length) {
        console.error(violations.join('\n'));
        process.exit(1);
    }
    console.log('dependencies match deps-policy.json');
}
