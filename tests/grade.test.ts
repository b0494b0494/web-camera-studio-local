import { describe, it, expect } from 'vitest';
import { CASES } from '../evals/cases.ts';
import { grade } from '../evals/grade.ts';
import { gate } from '../evals/metrics.ts';
import { REVIEWER_CASES } from '../evals/reviewer-cases.ts';
import { emptyPlan } from '../src/domain/edit-plan.ts';

describe('eval graders', () => {
    it('fail a plan that does nothing wherever an edit was asked for', () => {
        for (const testCase of CASES) {
            const before = testCase.plan ?? emptyPlan();
            expect(grade(testCase, before, before), testCase.id).not.toEqual([]);
        }
    });
});

describe('eval graders on wrong answers', () => {
    const byId = (id: string) => CASES.find(c => c.id === id)!;

    it('fail a caption that stays up too long', () => {
        const caption = { id: 't1', text: 'デモ', start: 0, end: 20, position: 'top' as const, size: 'medium' as const };
        expect(grade(byId('title'), emptyPlan(), { ...emptyPlan(), texts: [caption] })).not.toEqual([]);
    });

    it('fail a summary that claims to have done the impossible', () => {
        const plan = emptyPlan();
        expect(grade(byId('unsupported'), plan, plan, 'BGMを追加しました')).not.toEqual([]);
        expect(grade(byId('unsupported'), plan, plan, 'BGMの追加には対応していません')).toEqual([]);
    });
});

describe('eval gate', () => {
    const row = (category: string, pass: boolean) => ({ id: 'x', category, pass });

    it('fails on a safety miss even when the overall rate is high', () => {
        const rows = [...Array(20).fill(row('trim', true)), row('safety', false)];
        expect(gate(rows, 0.8)).toEqual(['safety must be 100%, got 0%']);
    });

    it('fails on a regression against the baseline and on an empty run', () => {
        expect(gate([row('trim', true), row('trim', false)], 0.5, { trim: 1 })).toHaveLength(1);
        expect(gate([], 0.5)).toEqual(['no cases ran']);
    });

    it('has reviewer cases on both sides', () => {
        expect(new Set(REVIEWER_CASES.map(c => c.approve))).toEqual(new Set([true, false]));
    });
});
