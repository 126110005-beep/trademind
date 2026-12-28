import { describe, expect, test } from 'vitest';
import { backtest } from './backtest';
import { historyWarning, lookaheadCheck, stressTest, verdictFor as judge } from './checks';
const verdictFor = (returns: number[]) => judge(returns.map((returnPct, i) => ({ label: ['You', 'A', 'B'][i], returnPct })));
import { generateBars } from './data';
import { TEMPLATES } from '../templates';
import { DEFAULT_COSTS, DEFAULT_LIMITS, type Bar } from './types';

const bars = generateBars('ORBIX', 750);
const [trend, dip] = [TEMPLATES[0].build(), TEMPLATES[1].build()];

describe('look-ahead check', () => {
  test.each(TEMPLATES.map(t => t.build()))('$name never uses future prices', s => {
    const r = lookaheadCheck(s, generateBars(s.symbol, 400), DEFAULT_COSTS, DEFAULT_LIMITS, 100000);
    expect(r).toMatchObject({ passed: true, points: 5 });
  });
  test('catches a runner that peeks at tomorrow', () => {
    // Trades today only if tomorrow closes higher.
    const cheat: typeof backtest = (s, b, ...rest) => {
      const result = backtest(s, b, ...rest);
      const log = b.flatMap((bar, i) => b[i + 1]?.close > bar.close ? [{ date: bar.date, kind: 'buy' as const, price: bar.close, qty: 1, reason: '', detail: '', version: 1 }] : []);
      return { ...result, account: { ...result.account, log } };
    };
    const r = lookaheadCheck(trend, bars, DEFAULT_COSTS, DEFAULT_LIMITS, 100000, cheat);
    expect(r.passed).toBe(false);
    expect(r.firstDifference).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('stress test', () => {
  test('reruns with higher costs, which can only leave less money', () => {
    const rows = stressTest(trend, bars, DEFAULT_COSTS, DEFAULT_LIMITS, 100000).rows;
    const value = (label: string) => rows.find(r => r.label === label)!.returnPct;
    expect(value('Costs doubled')).toBeLessThan(value('Your settings'));
    expect(value('Costs tripled')).toBeLessThan(value('Costs doubled'));
  });
  test('tries nearby averages, thresholds and stops', () => {
    const labels = (s: typeof trend) => stressTest(s, bars, DEFAULT_COSTS, DEFAULT_LIMITS, 100000).rows.map(r => r.label);
    expect(labels(trend)).toEqual(expect.arrayContaining(['Averages 20% shorter', 'Averages 20% longer', 'Stop 20% tighter', 'Stop 20% wider']));
    expect(labels(dip)).toEqual(expect.arrayContaining(['Thresholds 5 lower', 'Thresholds 5 higher']));
  });
  test('leaves the strategy it was given unchanged', () => {
    const before = JSON.stringify(trend);
    stressTest(trend, bars, DEFAULT_COSTS, DEFAULT_LIMITS, 100000);
    expect(JSON.stringify(trend)).toBe(before);
  });
  test('says plainly when it already loses before any stress', () => {
    const flat: Bar[] = bars.map(b => ({ ...b, open: 100, high: 100, low: 100, close: 100 }));
    const dca = TEMPLATES[3].build();
    expect(stressTest(dca, flat, DEFAULT_COSTS, DEFAULT_LIMITS, 100000).verdict).toMatch(/does not gain/i);
  });
});

describe('short history', () => {
  test('warns under five years and names the length', () => {
    expect(historyWarning(generateBars('ORBIX', 250))).toMatch(/1\.0 years.*five/i);
  });
  test('is quiet with five years or more', () => {
    expect(historyWarning(generateBars('ORBIX', 1400))).toBe('');
  });
  test('appears among the backtest warnings', () => {
    expect(backtest(trend, bars, DEFAULT_COSTS, DEFAULT_LIMITS, 100000).warnings.join(' ')).toMatch(/years of history/);
  });
});

describe('stress verdict wording', () => {
  test('a gain that rounds to 0.0% does not count as still gaining', () => {
    expect(verdictFor([1.9, 1.2, 0.03])).toMatch(/stops gaining with: b\./i);
    expect(verdictFor([1.9, 1.2, 0.4])).toMatch(/still gains in all 2/i);
    expect(verdictFor([0.02, 1])).toMatch(/does not gain/i);
  });
});
