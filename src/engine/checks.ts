import { backtest } from './backtest';
import { historyWarning } from './history';
import type { Bar, Costs, Limits, Strategy } from './types';

export { historyWarning };
type Run = typeof backtest;

/**
 * Cut the history at several dates, and separately scramble everything after each date.
 * A backtest that only uses the past gives the same orders and values up to that date.
 */
export function lookaheadCheck(s: Strategy, bars: Bar[], costs: Costs, limits: Limits, cash: number, run: Run = backtest) {
  const seen = (b: Bar[], until: string) => {
    const { account } = run(s, b, costs, limits, cash);
    return [...account.log.filter(e => e.date <= until).map(e => `${e.date} ${e.kind} ${e.qty} ${e.price}`), ...account.equity.filter(e => e.date <= until).map(e => `${e.date} value ${e.value}`)];
  };
  const cuts = [0.2, 0.4, 0.55, 0.7, 0.85].map(f => Math.floor(bars.length * f)).filter(k => k > 1);
  for (const k of cuts) {
    const until = bars[k].date;
    const full = seen(bars, until);
    const scrambled = bars.map((b, i) => i <= k ? b : { ...b, open: b.open * 3, high: b.high * 4, low: b.low * 2, close: b.close * 3.5, volume: b.volume * 5 });
    for (const other of [seen(bars.slice(0, k + 1), until), seen(scrambled, until)]) {
      const at = Array.from({ length: Math.max(full.length, other.length) }).findIndex((_, i) => full[i] !== other[i]);
      if (at >= 0) return { passed: false, points: cuts.length, firstDifference: (full[at] ?? other[at]).slice(0, 10) };
    }
  }
  return { passed: true, points: cuts.length, firstDifference: '' };
}

/** The same strategy under worse costs and slightly different settings. */
export function stressTest(s: Strategy, bars: Bar[], costs: Costs, limits: Limits, cash: number) {
  const variants: [string, Strategy, Costs][] = [['Your settings', s, costs]];
  const times = (n: number): Costs => ({ brokeragePct: costs.brokeragePct * n, taxPct: costs.taxPct * n, slippagePct: costs.slippagePct * n });
  variants.push(['Costs doubled', s, times(2)], ['Costs tripled', s, times(3)]);

  const change = (label: string, edit: (copy: Strategy) => void) => {
    const copy = structuredClone(s);
    edit(copy);
    if (JSON.stringify(copy) !== JSON.stringify(s)) variants.push([label, copy, costs]);
  };
  const operands = (x: Strategy) => [...x.entry, ...x.exit].flatMap(c => [c.left, c.right]);
  for (const [word, f] of [['shorter', 0.8], ['longer', 1.2]] as const)
    change(`Averages 20% ${word}`, x => operands(x).forEach(o => { if (o.period) o.period = Math.max(2, Math.round(o.period * f)); }));
  for (const [word, step] of [['lower', -5], ['higher', 5]] as const)
    change(`Thresholds 5 ${word}`, x => [...x.entry, ...x.exit].forEach(c => { if (c.left.type === 'rsi' && c.right.type === 'value') c.right.value! += step; }));
  for (const [word, f] of [['tighter', 0.8], ['wider', 1.2]] as const)
    change(`Stop 20% ${word}`, x => { if (x.stopPct) x.stopPct = +(x.stopPct * f).toFixed(2); });
  for (const [word, step] of [['fewer', -2], ['more', 2]] as const)
    change(`2 ${word} grid steps`, x => { if (x.grid) x.grid.levels = Math.max(2, x.grid.levels + step); });
  for (const [word, f] of [['more often', 0.8], ['less often', 1.2]] as const)
    change(`Buying ${word}`, x => { if (x.dca) x.dca.everyDays = Math.max(1, Math.round(x.dca.everyDays * f)); });

  const rows = variants.map(([label, strategy, c]) => {
    const { metrics: m } = backtest(strategy, bars, c, limits, cash);
    return { label, returnPct: m.returnPct, maxDrawdownPct: m.maxDrawdownPct, trades: m.trades };
  });
  const verdict = verdictFor(rows);
  return { rows, verdict };
}

/** A return that shows as 0.0% is not counted as a gain. */
export function verdictFor(rows: { label: string; returnPct: number }[]): string {
  const gains = (r: { returnPct: number }) => r.returnPct >= 0.05;
  if (!gains(rows[0])) return 'It does not gain with your settings, before any stress.';
  const weak = rows.slice(1).filter(r => !gains(r)).map(r => r.label.toLowerCase());
  return weak.length ? `It stops gaining with: ${weak.join(', ')}. The gain may depend on luck or cheap trading.`
    : `It still gains in all ${rows.length - 1} harder versions. That does not promise future gains.`;
}
