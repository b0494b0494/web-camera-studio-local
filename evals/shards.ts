// Splits a real-model run into one job per case, and puts the results back together.
import { CASES } from './cases.ts';
import { byCategory, gate, type Row } from './metrics.ts';
import { REVIEWER_CASES } from './reviewer-cases.ts';

export interface Shard { suite: 'planner' | 'reviewer'; id: string; holdout: boolean }
export interface ShardRow extends Row { suite: Shard['suite']; holdout: boolean; ms: number; failures: string[] }

/** `only` is a comma-separated list of case ids; it wins over the scope. */
export function shards(scope: 'one' | 'all', only = ''): Shard[] {
    const all: Shard[] = [
        ...CASES.map(c => ({ suite: 'planner' as const, id: c.id, holdout: Boolean(c.holdout) })),
        ...REVIEWER_CASES.map(c => ({ suite: 'reviewer' as const, id: c.id, holdout: false })),
    ];
    const ids = only.split(',').map(id => id.trim()).filter(Boolean);
    if (!ids.length) return scope === 'one' ? all.slice(0, 1) : all;
    const unknown = ids.filter(id => !all.some(s => s.id === id));
    if (unknown.length) throw new Error(`unknown case: ${unknown.join(', ')}`);
    return all.filter(s => ids.includes(s.id));
}

/** A job that timed out or never got a reply is reported as missing, not dropped. */
export function summarize(expected: Shard[], rows: ShardRow[], minPass = 0.8) {
    const missing = expected.filter(s => !rows.some(r => r.suite === s.suite && r.id === s.id));
    const lines = missing.map(s => `MISSING ${s.suite} ${s.id}`);
    let ok = missing.length === 0;
    for (const suite of ['planner', 'reviewer'] as const) {
        const mine = rows.filter(r => r.suite === suite);
        if (!mine.length) continue;
        // Holdout failures stay hidden so that nobody tunes against them.
        for (const r of mine.filter(r => !r.holdout)) {
            lines.push(`${r.pass ? 'PASS' : 'FAIL'} ${suite} ${r.id} (${Math.round(r.ms / 1000)}s)${r.pass ? '' : `  ${r.failures.join(' | ')}`}`);
        }
        const holdout = mine.filter(r => r.holdout);
        if (holdout.length) lines.push(`holdout: ${holdout.filter(r => r.pass).length}/${holdout.length} passed`);
        const reasons = gate(mine, minPass);
        ok &&= reasons.length === 0;
        lines.push(`${suite}: ${Object.entries(byCategory(mine)).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(', ')}`);
        lines.push(...reasons.map(reason => `FAILED ${suite}: ${reason}`));
    }
    return { ok, lines };
}
