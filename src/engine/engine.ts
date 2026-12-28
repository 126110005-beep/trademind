import { SYMBOLS } from './data';
import { ema, rsi, sma } from './indicators';
import type { Account, Bar, Condition, Costs, Limits, Operand, Order, Strategy } from './types';

const cache = new WeakMap<Bar[], Map<string, number[]>>();
export function series(bars: Bar[], o: Operand): number[] {
  let m = cache.get(bars);
  if (!m) cache.set(bars, (m = new Map()));
  const key = `${o.type}:${o.period ?? ''}:${o.value ?? ''}`;
  let s = m.get(key);
  if (!s) {
    const close = bars.map(b => b.close), vol = bars.map(b => b.volume);
    s = o.type === 'price' ? close : o.type === 'volume' ? vol
      : o.type === 'sma' ? sma(close, o.period ?? 20) : o.type === 'ema' ? ema(close, o.period ?? 20)
      : o.type === 'rsi' ? rsi(close, o.period ?? 14) : o.type === 'avgVolume' ? sma(vol, o.period ?? 20)
      : bars.map(() => o.value ?? 0);
    m.set(key, s);
  }
  return s;
}

export function holds(c: Condition, bars: Bar[], i: number): boolean {
  const l = series(bars, c.left), r = series(bars, c.right);
  if (Number.isNaN(l[i]) || Number.isNaN(r[i])) return false;
  if (c.op === 'above') return l[i] > r[i];
  if (c.op === 'below') return l[i] < r[i];
  if (i === 0 || Number.isNaN(l[i - 1]) || Number.isNaN(r[i - 1])) return false;
  return c.op === 'crossesAbove' ? l[i - 1] <= r[i - 1] && l[i] > r[i] : l[i - 1] >= r[i - 1] && l[i] < r[i];
}

export const operandName = (o: Operand) =>
  o.type === 'price' ? 'price' : o.type === 'value' ? String(o.value) : o.type === 'volume' ? 'volume'
  : o.type === 'rsi' ? `RSI(${o.period ?? 14})` : o.type === 'avgVolume' ? `${o.period ?? 20}-day average volume`
  : `${o.period}-day ${o.type === 'ema' ? 'exponential ' : ''}average`;
const OPS = { above: 'is above', below: 'is below', crossesAbove: 'crossed above', crossesBelow: 'crossed below' };
export const describe = (c: Condition) => `${operandName(c.left)} ${OPS[c.op]} ${operandName(c.right)}`;
const num = (n: number) => +n.toFixed(2);
const explain = (cs: Condition[], bars: Bar[], i: number) =>
  cs.filter(c => holds(c, bars, i)).map(c => `${describe(c)} (${num(series(bars, c.left)[i])} vs ${num(series(bars, c.right)[i])})`).join('; ');

export const fractional = (symbol: string) => !!SYMBOLS[symbol]?.coin;

export function newAccount(cash: number, cursor = -1): Account {
  return { startCash: cash, cash, qty: 0, basis: 0, entryIndex: 0, entryDate: '', cursor, peak: cash, lastEquity: cash, paused: '', pending: null, gridLevel: null, lots: 0, log: [], trades: [], equity: [] };
}

function sell(a: Account, s: Strategy, date: string, raw: number, qty: number, reason: string, detail: string, costs: Costs) {
  const price = raw * (1 - costs.slippagePct / 100);
  const proceeds = qty * price * (1 - (costs.brokeragePct + costs.taxPct) / 100);
  const basis = a.basis * (qty / a.qty);
  a.trades.push({ entryDate: a.entryDate, exitDate: date, entryPrice: basis / qty, exitPrice: price, qty, pnl: proceeds - basis, reason });
  a.cash += proceeds; a.qty -= qty; a.basis -= basis;
  if (a.qty < 1e-8) { a.qty = 0; a.basis = 0; a.lots = 0; }
  a.log.push({ date, kind: 'sell', price, qty, reason, detail, version: s.version });
}

function fill(a: Account, s: Strategy, bar: Bar, i: number, o: Order, costs: Costs, limits: Limits) {
  if (o.side === 'sell') {
    const qty = o.lots && a.lots > o.lots ? (fractional(s.symbol) ? a.qty * o.lots / a.lots : Math.floor(a.qty * o.lots / a.lots)) : Math.min(o.qty ?? a.qty, a.qty);
    if (o.lots) a.lots = Math.max(0, a.lots - o.lots);
    if (qty > 0) sell(a, s, bar.date, bar.open, qty, o.reason, o.detail, costs);
    return;
  }
  const price = bar.open * (1 + costs.slippagePct / 100);
  const unit = price * (1 + (costs.brokeragePct + costs.taxPct) / 100);
  const equity = a.cash + a.qty * bar.open;
  const room = equity * limits.maxPositionPct / 100 - a.qty * bar.open;
  const want = o.qty != null ? o.qty * unit : o.amount ?? equity * s.sizePct / 100;
  const budget = Math.max(0, Math.min(want, a.cash, room));
  const raw = budget / unit;
  const qty = fractional(s.symbol) ? Math.floor(raw * 1e6) / 1e6 : Math.floor(raw + 1e-9);
  if (qty <= 0) {
    a.log.push({ date: bar.date, kind: 'skip', price, qty: 0, reason: 'Order skipped', detail: 'Not enough cash or position room for one unit', version: s.version });
    return;
  }
  if (a.qty === 0) { a.entryIndex = i; a.entryDate = bar.date; }
  a.cash -= qty * unit; a.qty += qty; a.basis += qty * unit;
  if (o.lots) a.lots += o.lots;
  a.log.push({ date: bar.date, kind: 'buy', price, qty, reason: o.reason, detail: o.detail, version: s.version });
}

/** Mutates the account by processing one day. */
function advance(a: Account, s: Strategy, bars: Bar[], i: number, costs: Costs, limits: Limits) {
  const bar = bars[i];
  if (a.pending && !(a.pending.notBefore && bar.date < a.pending.notBefore)) { const o = a.pending; a.pending = null; fill(a, s, bar, i, o, costs, limits); }

  // Stop is checked before target: if one day touches both, assume the worse.
  if (a.qty > 0) {
    const avg = a.basis / a.qty;
    const stop = s.stopPct ? avg * (1 - s.stopPct / 100) : 0;
    const target = s.targetPct ? avg * (1 + s.targetPct / 100) : Infinity;
    if (stop && bar.low <= stop) sell(a, s, bar.date, Math.min(bar.open, stop), a.qty, 'Stop loss', `Day low ${num(bar.low)} reached the stop at ${num(stop)}`, costs);
    else if (bar.high >= target) sell(a, s, bar.date, Math.max(bar.open, target), a.qty, 'Target', `Day high ${num(bar.high)} reached the target at ${num(target)}`, costs);
  }

  const equity = a.cash + a.qty * bar.close;
  a.equity.push({ date: bar.date, value: equity });
  a.peak = Math.max(a.peak, equity);
  const fall = (1 - equity / a.peak) * 100, day = (1 - equity / a.lastEquity) * 100;
  a.lastEquity = equity;
  if (!a.paused && (fall >= limits.maxDrawdownPct || day >= limits.dailyLossPct)) {
    a.paused = fall >= limits.maxDrawdownPct ? `Total drawdown reached ${num(fall)}%` : `Daily loss reached ${num(day)}%`;
    a.log.push({ date: bar.date, kind: 'pause', price: bar.close, qty: 0, reason: 'Risk limit', detail: a.paused, version: s.version });
  }

  const test = (cs: Condition[], mode: 'all' | 'any') => cs.length > 0 && (mode === 'all' ? cs.every(c => holds(c, bars, i)) : cs.some(c => holds(c, bars, i)));
  if (s.kind === 'rules') {
    if (a.qty === 0) {
      if (!a.paused && test(s.entry, s.entryMode)) a.pending = { side: 'buy', reason: 'Entry rule', detail: explain(s.entry, bars, i) };
    } else if (test(s.exit, s.exitMode)) a.pending = { side: 'sell', reason: 'Exit rule', detail: explain(s.exit, bars, i) };
    else if (s.maxHoldDays && i - a.entryIndex >= s.maxHoldDays) a.pending = { side: 'sell', reason: 'Time exit', detail: `Held for ${s.maxHoldDays} days` };
  } else if (s.kind === 'dca' && s.dca) {
    // Counted from the account's first day, so it does not depend on where the price history starts.
    if (!a.paused && (a.equity.length - 1) % s.dca.everyDays === 0) a.pending = { side: 'buy', amount: s.dca.amount, reason: 'Scheduled buy', detail: `Every ${s.dca.everyDays} days` };
  } else if (s.kind === 'grid' && s.grid) {
    const { lower, upper, levels } = s.grid;
    const level = Math.max(0, Math.min(levels, Math.floor((bar.close - lower) / (upper - lower) * levels)));
    if (a.gridLevel != null) {
      const moved = level - a.gridLevel;
      if (moved < 0 && !a.paused) a.pending = { side: 'buy', lots: -moved, amount: -moved * equity * s.sizePct / 100 / levels, reason: 'Grid buy', detail: `Price fell to ${num(bar.close)}` };
      if (moved > 0 && a.lots > 0) a.pending = { side: 'sell', lots: Math.min(moved, a.lots), reason: 'Grid sell', detail: `Price rose to ${num(bar.close)}` };
    }
    a.gridLevel = level;
  }
  a.cursor = i;
}

const clone = (a: Account): Account => ({ ...a, log: [...a.log], trades: [...a.trades], equity: [...a.equity] });

export function runTo(a: Account, s: Strategy, bars: Bar[], to: number, costs: Costs, limits: Limits): Account {
  const end = Math.min(to, bars.length - 1);
  if (end <= a.cursor) return a;
  const next = clone(a);
  for (let i = next.cursor + 1; i <= end; i++) advance(next, s, bars, i, costs, limits);
  return next;
}
export const step = runTo;

/** Line an account up with price history whose start has moved, matching by date. */
export function rebase(a: Account, bars: Bar[]): Account {
  const last = a.equity.at(-1)?.date;
  if (!last) return a;
  let cursor = bars.length - 1;
  while (cursor >= 0 && bars[cursor].date > last) cursor--;
  const held = a.equity.filter(e => e.date >= a.entryDate).length;
  return { ...a, cursor, entryIndex: a.qty ? cursor - held + 1 : a.entryIndex };
}

/** Fill a manual order immediately at a live price. */
export function fillNow(a: Account, s: Strategy, order: Order, price: number, date: string, costs: Costs, limits: Limits): Account {
  const next = clone(a);
  next.pending = null;
  fill(next, s, { date, open: price, high: price, low: price, close: price, volume: 0 }, next.cursor + 1, order, costs, limits);
  return next;
}

/** Sell everything at the latest close and drop queued orders. */
export function closeAll(a: Account, s: Strategy, bar: Bar, costs: Costs): Account {
  const next = clone(a);
  next.pending = null;
  if (next.qty > 0) sell(next, s, bar.date, bar.close, next.qty, 'Stop everything', 'Closed by you', costs);
  return next;
}
