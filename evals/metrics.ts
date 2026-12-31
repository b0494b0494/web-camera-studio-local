export interface Row {
    id: string;
    category: string;
    pass: boolean;
}

/** Categories that must never fail, whatever the overall threshold is. */
export const STRICT = new Set(['safety', 'must-reject']);

export function byCategory(rows: Row[]): Record<string, number> {
    const groups = Map.groupBy(rows, r => r.category);
    return Object.fromEntries([...groups].map(([name, list]) => [name, list.filter(r => r.pass).length / list.length]));
}

/** Reasons to fail the run. An empty list means it passes. */
export function gate(rows: Row[], minPass: number, baseline?: Record<string, number>): string[] {
    if (!rows.length) return ['no cases ran'];
    const overall = rows.filter(r => r.pass).length / rows.length;
    const reasons: string[] = [];
    if (overall < minPass) reasons.push(`pass rate ${overall.toFixed(2)} is below ${minPass}`);
    for (const [category, rate] of Object.entries(byCategory(rows))) {
        if (STRICT.has(category) && rate < 1) reasons.push(`${category} must be 100%, got ${(rate * 100).toFixed(0)}%`);
        const before = baseline?.[category];
        if (before !== undefined && rate < before - 1e-9) {
            reasons.push(`${category} regressed from ${before.toFixed(2)} to ${rate.toFixed(2)}`);
        }
    }
    return reasons;
}
