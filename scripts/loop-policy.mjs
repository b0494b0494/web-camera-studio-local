// When the eval loop goes on, finishes or gives up. Pure, so it can be tested.
export const MAX_ITERATIONS = 5;
export const MAX_STALLS = 2;

/** `history` holds one { passed, score } per finished iteration, oldest first. */
export function decide(history) {
    const last = history.at(-1);
    if (last.passed) return { action: 'done', reason: 'the dev split and the reviewer suite pass' };
    if (history.length >= MAX_ITERATIONS) return { action: 'stop', reason: `reached ${MAX_ITERATIONS} iterations` };
    let best = -1;
    let stalls = 0;
    for (const { score } of history) {
        stalls = score > best ? 0 : stalls + 1;
        best = Math.max(best, score);
    }
    if (stalls >= MAX_STALLS) return { action: 'stop', reason: `no improvement in ${MAX_STALLS} iterations` };
    return { action: 'fix', reason: 'fix the failures, then run again' };
}
