import { describe, it, expect } from 'vitest';
import { shards, summarize, type ShardRow } from '../evals/shards.ts';

const rows = (): ShardRow[] => shards('all').map(s => ({ ...s, category: 'trim', pass: true, ms: 1000, failures: [] }));

describe('eval shards', () => {
    it('passes when every shard reported and passed', () => {
        expect(summarize(shards('all'), rows()).ok).toBe(true);
    });

    it('can run only the named cases', () => {
        expect(shards('all', 'trim-head, monochrome').map(s => s.id)).toEqual(['trim-head', 'monochrome']);
        expect(() => shards('all', 'nope')).toThrow('unknown case');
    });

    it('fails and names a shard that never reported', () => {
        const [first, ...rest] = rows();
        const result = summarize(shards('all'), rest);
        expect(result.ok).toBe(false);
        expect(result.lines).toContain(`MISSING ${first.suite} ${first.id}`);
    });

    it('counts holdout cases without naming them', () => {
        const all = rows();
        const held = all.find(r => r.holdout)!;
        held.pass = false;
        const text = summarize(shards('all'), all).lines.join('\n');
        expect(text).toContain('holdout:');
        expect(text).not.toContain(held.id);
    });
});
