import { describe, expect, test } from 'vitest';
import { fillNow, newAccount, rebase, runTo } from '../engine/engine';
import { blankStrategy, DEFAULT_LIMITS, NO_COSTS, type Bar, type Strategy } from '../engine/types';

const day = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
const bars = (from: number, to: number): Bar[] => Array.from({ length: to - from }, (_, k) => ({ date: day(from + k), open: 10, high: 10, low: 10, close: 10, volume: 1 }));
const dca: Strategy = { ...blankStrategy('BTCINR'), kind: 'dca', dca: { everyDays: 3, amount: 100 } };
const buys = (a: ReturnType<typeof newAccount>) => a.log.filter(e => e.kind === 'buy').map(e => e.date);

describe('running forward on a price window that moves each day', () => {
  test('a shifted window gives the same trades as a fixed one', () => {
    const fixed = runTo(newAccount(10000), dca, bars(0, 30), 29, NO_COSTS, DEFAULT_LIMITS);
    const first = runTo(newAccount(10000), dca, bars(0, 20), 19, NO_COSTS, DEFAULT_LIMITS);
    const window = bars(5, 30);
    const later = runTo(rebase(first, window), dca, window, window.length - 1, NO_COSTS, DEFAULT_LIMITS);
    expect(buys(later)).toEqual(buys(fixed));
    expect(later.equity).toHaveLength(30);
  });
  test('an order placed today cannot fill at a price from before it was placed', () => {
    const b = bars(0, 3);
    const a = { ...runTo(newAccount(1000), { ...dca, kind: 'manual' }, b, 0, NO_COSTS, DEFAULT_LIMITS), pending: { side: 'buy' as const, qty: 1, reason: 'x', detail: '', notBefore: day(3) } };
    expect(runTo(a, { ...dca, kind: 'manual' }, b, 2, NO_COSTS, DEFAULT_LIMITS).log).toEqual([]);
    const after = runTo(a, { ...dca, kind: 'manual' }, bars(0, 4), 3, NO_COSTS, DEFAULT_LIMITS);
    expect(buys(after)).toEqual([day(3)]);
  });
  test('a manual order fills at once at the live price', () => {
    const a = fillNow(newAccount(1000), { ...dca, kind: 'manual' }, { side: 'buy', qty: 2, reason: 'Manual order', detail: '' }, 100, day(1), NO_COSTS, DEFAULT_LIMITS);
    expect(a).toMatchObject({ qty: 2, cash: 800, pending: null });
    expect(a.log[0]).toMatchObject({ price: 100, date: day(1) });
  });
});
