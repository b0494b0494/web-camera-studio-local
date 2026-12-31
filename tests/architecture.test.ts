// @vitest-environment node
/** Fails when a layer imports one it must not depend on. See doc/architecture.md. */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const ALLOWED: Record<string, string[]> = {
    domain: [],
    storage: [],
    agent: ['domain'],
    media: ['domain'],
    ui: ['domain', 'agent', 'media', 'storage'],
};

const src = resolve(__dirname, '../src');
const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.ts'));
const layerOf = (path: string) => path.split(/[\\/]/)[0];

describe('layer dependencies', () => {
    it('every source file belongs to a known layer', () => {
        expect(files.filter(f => !(layerOf(f) in ALLOWED))).toEqual([]);
    });

    it('imports only point inwards', () => {
        const violations = files.flatMap(file => {
            const source = readFileSync(join(src, file), 'utf8');
            return [...source.matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g)]
                .map(match => relative(src, resolve(src, dirname(file), match[1])))
                .filter(target => layerOf(target) !== layerOf(file) && !ALLOWED[layerOf(file)].includes(layerOf(target)))
                .map(target => `${file} -> ${target}`);
        });
        expect(violations).toEqual([]);
    });
});
