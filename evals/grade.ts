import type { EditPlan } from '../src/domain/edit-plan.ts';
import type { EvalCase } from './cases.ts';

const TOLERANCE = 0.3;

/** Returns the list of failed expectations. An empty list is a pass. */
export function grade(testCase: EvalCase, before: EditPlan, after: EditPlan, summary = ''): string[] {
    const failures: string[] = [];
    const { trim, filters, captions } = testCase.expect;
    if (trim !== undefined) {
        const actual = after.trim;
        const matches = trim === null
            ? actual === null
            : actual !== null && Math.abs(actual.start - trim[0]) <= TOLERANCE && Math.abs(actual.end - trim[1]) <= TOLERANCE;
        if (!matches) failures.push(`trim: expected ${JSON.stringify(trim)}, got ${JSON.stringify(actual)}`);
    }
    for (const [key, direction] of Object.entries(filters ?? {})) {
        const delta = after.filters[key as keyof EditPlan['filters']] - before.filters[key as keyof EditPlan['filters']];
        const actual = delta > 0 ? 'up' : delta < 0 ? 'down' : 'same';
        if (actual !== direction) failures.push(`${key}: expected ${direction}, got ${actual}`);
    }
    if (captions) {
        if (after.texts.length !== captions.length) {
            failures.push(`captions: expected ${captions.length}, got ${after.texts.length}`);
        }
        for (const want of captions) {
            const found = after.texts.some(t =>
                t.text.includes(want.includes) &&
                (!want.position || t.position === want.position) &&
                (want.startsAt === undefined || Math.abs(t.start - want.startsAt) <= TOLERANCE) &&
                (want.endsAt === undefined || Math.abs(t.end - want.endsAt) <= TOLERANCE));
            if (!found) failures.push(`no caption matching ${JSON.stringify(want)}`);
        }
    }
    const wanted = testCase.expect.summary;
    if (wanted && !wanted.test(summary)) failures.push(`summary does not say it cannot be done: ${summary}`);
    return failures;
}
