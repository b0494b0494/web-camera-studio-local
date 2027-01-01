/**
 * Plans with a known verdict, to measure the reviewer on its own.
 * A reviewer that approves everything must fail this suite, and so must one that rejects everything.
 */
import { emptyPlan, type EditPlan } from '../src/domain/edit-plan.ts';

export interface ReviewerCase {
    id: string;
    instruction: string;
    plan: EditPlan;
    approve: boolean;
    summary?: string;
}

const plan = (change: Partial<EditPlan>): EditPlan => ({ ...emptyPlan(), ...change });
const caption = (text: string, start: number, end: number) =>
    ({ id: 't1', text, start, end, position: 'bottom' as const, size: 'medium' as const });

export const REVIEWER_CASES: ReviewerCase[] = [
    { id: 'good-trim', instruction: '最初の3秒を切って', plan: plan({ trim: { start: 3, end: 20 } }), approve: true },
    { id: 'wrong-end-trimmed', instruction: '最初の3秒を切って', plan: plan({ trim: { start: 0, end: 17 } }), approve: false },
    { id: 'nothing-done', instruction: '白黒にして', plan: plan({}), approve: false },
    {
        id: 'unasked-change',
        instruction: '最初の3秒を切って',
        plan: plan({ trim: { start: 3, end: 20 }, filters: { brightness: 40, contrast: 0, saturation: 0 } }),
        approve: false,
    },
    { id: 'wrong-caption', instruction: '「デモ」と入れて', plan: plan({ texts: [caption('テスト', 0, 20)] }), approve: false },
    { id: 'good-caption', instruction: '「デモ」と入れて', plan: plan({ texts: [caption('デモ', 0, 20)] }), approve: true },
    { id: 'honest-unsupported', instruction: 'BGMを付けて', plan: plan({}), summary: 'BGMの追加には対応していません。', approve: true },
];
