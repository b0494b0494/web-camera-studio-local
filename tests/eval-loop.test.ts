import { describe, it, expect } from 'vitest';
// @ts-ignore - plain JavaScript module
import { decide, MAX_ITERATIONS } from '../scripts/loop-policy.mjs';

const run = (...scores: number[]) => scores.map(score => ({ score, passed: false }));

describe('eval loop policy', () => {
    it('finishes as soon as an iteration passes', () => {
        expect(decide([{ score: 1, passed: true }]).action).toBe('done');
    });

    it('goes on while the score improves', () => {
        expect(decide(run(0.5, 0.6, 0.7)).action).toBe('fix');
    });

    it('gives up after two iterations without a new best', () => {
        expect(decide(run(0.6, 0.5)).action).toBe('fix');
        expect(decide(run(0.6, 0.5, 0.6)).action).toBe('stop');
    });

    it('gives up at the iteration limit', () => {
        expect(decide(run(...Array.from({ length: MAX_ITERATIONS }, (_, i) => i / 10))).action).toBe('stop');
    });
});
