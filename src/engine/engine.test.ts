import { describe, expect, test } from 'vitest';
import { backtest } from './backtest';
import { parseStrategy } from './parse';
import { rsi, sma } from './indicators';
import { generateBars, parseCsv } from './data';
import { newAccount, step, runTo } from './engine';
import { blankStrategy, DEFAULT_LIMITS, NO_COSTS, type Bar, type Strategy } from './types';

const bars = (closes: number[], patch: Record<number, Partial<Bar>> = {}): Bar[] =>
  closes.map((c, i) => ({ date: `2026-01-${String(i + 1).padStart(2, '0')}`, open: c, high: c, low: c, close: c, volume: 1000, ...patch[i] }));
const above = (v: number) => ({ left: { type: 'price' as const }, op: 'above' as const, right: { type: 'value' as const, value: v } });
const below = (v: number) => ({ left: { type: 'price' as const }, op: 'below' as const, right: { type: 'value' as const, value: v } });
const rules = (p: Partial<Strategy>): Strategy => ({ ...blankStrategy('TEST'), sizePct: 100, entry: [above(10)], exit: [below(10)], ...p });
const open = { ...DEFAULT_LIMITS, maxDrawdownPct: 100, dailyLossPct: 100 };

describe('indicators', () => {
  test('sma is undefined until it has a full window', () => {
    expect(sma([1, 2, 3, 4], 3)).toEqual([NaN, NaN, 2, 3]);
  });
  test('rsi is 100 when prices only rise', () => {
    expect(rsi([1, 2, 3, 4, 5], 3)[4]).toBe(100);
  });
});

describe('engine', () => {
  test('a signal at one close fills at the next open', () => {
    const r = backtest(rules({}), bars([9, 11, 12, 13], { 2: { open: 12 } }), NO_COSTS, open, 1200);
    expect(r.account.log.find(e => e.kind === 'buy')).toMatchObject({ date: '2026-01-03', price: 12, qty: 100 });
  });
  test('slippage and fees reduce the result', () => {
    const b = bars([9, 11, 11, 9, 9]);
    const free = backtest(rules({}), b, NO_COSTS, open, 1100);
    const paid = backtest(rules({}), b, { brokeragePct: 0.1, taxPct: 0.1, slippagePct: 0.5 }, open, 1100);
    expect(paid.finalEquity).toBeLessThan(free.finalEquity);
    expect(paid.account.cash).toBeGreaterThanOrEqual(0);
  });
  test('stop loss fills at the stop price', () => {
    const r = backtest(rules({ exit: [], stopPct: 10 }), bars([9, 11, 100, 100], { 2: { open: 100 }, 3: { open: 100, low: 80 } }), NO_COSTS, open, 1000);
    expect(r.account.trades[0]).toMatchObject({ exitPrice: 90, reason: 'Stop loss' });
  });
  test('a gap below the stop fills at the open, not the stop', () => {
    const r = backtest(rules({ exit: [], stopPct: 10 }), bars([9, 11, 100, 70], { 2: { open: 100 }, 3: { open: 70, low: 70 } }), NO_COSTS, open, 1000);
    expect(r.account.trades[0].exitPrice).toBe(70);
  });
  test('drawdown limit pauses the strategy and blocks new entries', () => {
    const r = backtest(rules({ exit: [below(10)] }), bars([11, 11, 9, 9, 11, 11]), NO_COSTS, { ...open, maxDrawdownPct: 5 }, 1100);
    expect(r.account.paused).toContain('drawdown');
    expect(r.account.log.filter(e => e.kind === 'buy')).toHaveLength(1);
  });
  test('position size is capped by the account limit', () => {
    const r = backtest(rules({}), bars([9, 11, 10, 10]), NO_COSTS, { ...open, maxPositionPct: 50 }, 1000);
    expect(r.account.qty).toBe(50);
  });
  test('dca buys on a fixed schedule', () => {
    const r = backtest(rules({ kind: 'dca', dca: { everyDays: 2, amount: 100 } }), bars([10, 10, 10, 10, 10, 10]), NO_COSTS, open, 1000);
    expect(r.account.log.filter(e => e.kind === 'buy')).toHaveLength(3);
  });
  test('grid buys on a fall and sells on the recovery', () => {
    const r = backtest(rules({ kind: 'grid', grid: { lower: 80, upper: 120, levels: 4 } }), bars([100, 89, 89, 101, 101]), NO_COSTS, open, 1000);
    expect(r.account.log.map(e => e.kind).filter(k => k !== 'pause')).toEqual(['buy', 'sell']);
  });
  test('running day by day gives the same result as a backtest', () => {
    const b = generateBars('NIFTYBEES', 300);
    const s = rules({ entry: [{ left: { type: 'sma', period: 10 }, op: 'crossesAbove', right: { type: 'sma', period: 30 } }], exit: [{ left: { type: 'sma', period: 10 }, op: 'crossesBelow', right: { type: 'sma', period: 30 } }] });
    const whole = backtest(s, b, NO_COSTS, open, 100000).account;
    const a = runTo(runTo(newAccount(100000), s, b, 150, NO_COSTS, open), s, b, 299, NO_COSTS, open);
    expect(a.log).toEqual(whole.log);
    expect(step(a, s, b, 299, NO_COSTS, open)).toEqual(a);
  });
});

describe('metrics', () => {
  test('reports buy and hold over the same period', () => {
    const r = backtest(rules({}), bars([10, 10, 15, 20]), NO_COSTS, open, 1000);
    expect(r.metrics.buyHoldPct).toBeCloseTo(100);
  });
  test('warns when there are too few trades', () => {
    const r = backtest(rules({}), bars([9, 11, 9, 9]), NO_COSTS, open, 1000);
    expect(r.warnings.join(' ')).toMatch(/fewer than 30/i);
  });
});

describe('plain-language builder', () => {
  test('understands moving average crossover with size and stop', () => {
    const { strategy, questions } = parseStrategy('Buy NIFTYBEES when the 20-day average crosses above the 50-day, sell on the reverse, put in 20% of capital with a 5% stop loss');
    expect(questions).toEqual([]);
    expect(strategy).toMatchObject({ symbol: 'NIFTYBEES', sizePct: 20, stopPct: 5 });
    expect(strategy!.entry[0]).toEqual({ left: { type: 'sma', period: 20 }, op: 'crossesAbove', right: { type: 'sma', period: 50 } });
    expect(strategy!.exit[0].op).toBe('crossesBelow');
  });
  test('understands rsi thresholds', () => {
    const { strategy } = parseStrategy('buy BTC when RSI is below 30, sell when RSI is above 70, use 10% of capital');
    expect(strategy!.entry[0]).toEqual({ left: { type: 'rsi', period: 14 }, op: 'below', right: { type: 'value', value: 30 } });
    expect(strategy!.exit[0].right).toEqual({ type: 'value', value: 70 });
  });
  test('asks instead of guessing what is missing', () => {
    const { questions } = parseStrategy('buy when RSI is below 30');
    expect(questions.join(' ')).toMatch(/which symbol/i);
    expect(questions.join(' ')).toMatch(/exit|stop/i);
    expect(questions.join(' ')).toMatch(/capital/i);
  });
  test('declines requests for tips', () => {
    expect(parseStrategy('which stock will go up tomorrow?').questions[0]).toMatch(/can.t recommend/i);
  });
});

describe('data', () => {
  test('sample data is repeatable and well formed', () => {
    const a = generateBars('BTC', 100);
    expect(a).toEqual(generateBars('BTC', 100));
    expect(a.every(b => b.low <= Math.min(b.open, b.close) && b.high >= Math.max(b.open, b.close))).toBe(true);
  });
  test('reads a csv and rejects a bad row', () => {
    expect(parseCsv('date,open,high,low,close,volume\n2026-01-02,1,2,1,2,5\n2026-01-01,1,2,1,2,5')[0].date).toBe('2026-01-01');
    expect(() => parseCsv('date,open,high,low,close,volume\n2026-01-01,1,x,1,2,5')).toThrow(/row 2/i);
  });
});
