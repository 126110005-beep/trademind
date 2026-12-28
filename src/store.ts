import { useSyncExternalStore } from 'react';
import { generateBars, SYMBOLS } from './engine/data';
import { closeAll, fillNow, newAccount, rebase, runTo } from './engine/engine';
import { getFeed } from './live/feed';
import { renameOldSymbols } from './engine/rename';
import { DEFAULT_COSTS, DEFAULT_LIMITS, type Account, type Bar, type Costs, type Limits, type Strategy } from './engine/types';

export interface Deployment { id: string; strategy: Strategy; account: Account }
export interface Alert { id: string; symbol: string; op: 'above' | 'below'; value: number; firedOn?: string }
export interface State {
  accepted: boolean; clock: string; cash: number; costs: Costs; limits: Limits;
  saved: Strategy[]; deployments: Deployment[]; alerts: Alert[]; imported: Record<string, Bar[]>;
  peak: number; halted: string; tries: Record<string, number>;
}

const KEY = 'trademind.v1';
const samples = new Map<string, Bar[]>();
export const sample = (s: string) => samples.get(s) ?? (samples.set(s, generateBars(s)), samples.get(s)!);
const fresh = (): State => ({
  accepted: false, clock: sample('ORBIX')[600].date, cash: 100000, costs: DEFAULT_COSTS, limits: DEFAULT_LIMITS,
  saved: [], deployments: [], alerts: [], imported: {}, peak: 0, halted: '', tries: {},
});

function load(): State {
  try { return renameOldSymbols({ ...fresh(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }); }
  catch { return fresh(); }
}
let state = load();
export let storageError = false;
const listeners = new Set<() => void>();
export const getState = () => state;
/** True while applying changes worked out from new prices, which should not count as the user's edits. */
export let deriving = false;

/** Bring live paper accounts and alerts up to date with the latest real prices. */
export function syncLive() {
  let changed = false;
  const deployments = state.deployments.map(d => {
    const bars = barsFor(d.strategy.symbol);
    if (!isLive(d.strategy.symbol) || !bars.length) return d;
    const aligned = rebase(d.account, bars);
    const account = runTo(aligned, d.strategy, bars, bars.length - 1, state.costs, state.limits);
    if (account === aligned) return d;
    changed = true;
    return { ...d, account };
  });
  const alerts = state.alerts.map(a => {
    const price = getFeed().quotes[a.symbol]?.price;
    if (a.firedOn || !isLive(a.symbol) || !price || !(a.op === 'above' ? price > a.value : price < a.value)) return a;
    changed = true;
    return { ...a, firedOn: today() };
  });
  if (!changed) return;
  deriving = true;
  try { set({ deployments, alerts }); } finally { deriving = false; }
}

export function orderNow(id: string, side: 'buy' | 'sell', qty: number) {
  updateDeployment(id, d => {
    const price = getFeed().quotes[d.strategy.symbol]?.price;
    if (!price) return d;
    return { ...d, account: fillNow(d.account, d.strategy, { side, qty, reason: 'Manual order', detail: 'Placed by you at the live price' }, price, today(), state.costs, state.limits) };
  });
}

export function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(state)); storageError = false; }
  catch { storageError = true; }
  listeners.forEach(f => f());
}
export const subscribe = (f: () => void) => (listeners.add(f), () => void listeners.delete(f));
export const useStore = () => useSyncExternalStore(subscribe, getState);

export const isLive = (symbol: string) => !!SYMBOLS[symbol]?.live && !state.imported[symbol];
// A live symbol never falls back to generated prices: no data means an empty list.
export const barsFor = (symbol: string): Bar[] => state.imported[symbol] ?? (SYMBOLS[symbol]?.live ? getFeed().bars[symbol] ?? [] : sample(symbol));
export const symbols = () => [...new Set([...Object.keys(SYMBOLS).filter(s => !isLive(s) || barsFor(s).length), ...Object.keys(state.imported)])];
/** The date a symbol's prices run to: real time for live symbols, the practice clock otherwise. */
export const asOf = (symbol: string) => isLive(symbol) ? barsFor(symbol).at(-1)?.date ?? '' : state.clock;
export const priceOf = (symbol: string) => (isLive(symbol) && getFeed().quotes[symbol]?.price) || barsFor(symbol)[indexAt(barsFor(symbol), asOf(symbol))]?.close;
const today = () => new Date().toISOString().slice(0, 10);
export const indexAt = (bars: Bar[], date: string) => {
  let lo = 0, hi = bars.length - 1, found = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (bars[mid].date <= date) { found = mid; lo = mid + 1; } else hi = mid - 1; }
  return found;
};
export const calendar = () => [...new Set(symbols().filter(s => !isLive(s)).flatMap(s => barsFor(s).map(b => b.date)))].sort();
export const equityOf = (d: Deployment) => {
  const quote = isLive(d.strategy.symbol) ? getFeed().quotes[d.strategy.symbol] : undefined;
  return quote ? d.account.cash + d.account.qty * quote.price : d.account.equity.at(-1)?.value ?? d.account.startCash;
};

export function deploy(strategy: Strategy, cash: number) {
  const bars = barsFor(strategy.symbol), at = indexAt(bars, asOf(strategy.symbol)); // -1 when prices start after the paper date
  // Read today's close so a signal can fill at tomorrow's open.
  const account = runTo(newAccount(cash, at - 1), strategy, bars, at, state.costs, state.limits);
  // Today's open has already happened, so a live order waits for tomorrow's.
  if (isLive(strategy.symbol) && account.pending) account.pending.notBefore = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  set({ deployments: [...state.deployments, { id: Math.random().toString(36).slice(2, 9), strategy: structuredClone(strategy), account }], peak: state.peak + cash });
}

export function updateDeployment(id: string, change: (d: Deployment) => Deployment) {
  set({ deployments: state.deployments.map(d => d.id === id ? change(d) : d) });
}

export function removeDeployment(id: string) {
  const d = state.deployments.find(x => x.id === id);
  if (d) set({ deployments: state.deployments.filter(x => x.id !== id), peak: Math.max(0, state.peak - d.account.startCash) });
}

/** Move the paper market forward and run every deployment on the new days. */
export function advanceDays(days: number) {
  const dates = calendar();
  let next = state;
  for (let n = 0; n < days; n++) {
    const clock = dates.find(d => d > next.clock);
    if (!clock) break;
    const deployments = next.deployments.map(d => {
      if (isLive(d.strategy.symbol)) return d;
      const bars = barsFor(d.strategy.symbol);
      return { ...d, account: runTo(d.account, d.strategy, bars, indexAt(bars, clock), next.costs, next.limits) };
    });
    const alerts = next.alerts.map(a => {
      if (isLive(a.symbol)) return a;
      const bars = barsFor(a.symbol), c = bars[indexAt(bars, clock)]?.close;
      return !a.firedOn && c != null && (a.op === 'above' ? c > a.value : c < a.value) ? { ...a, firedOn: clock } : a;
    });
    const total = deployments.reduce((sum, d) => sum + equityOf(d), 0);
    const peak = Math.max(next.peak, total);
    let halted = next.halted;
    if (!halted && peak && (1 - total / peak) * 100 >= next.limits.maxDrawdownPct) {
      halted = `All paper money fell ${((1 - total / peak) * 100).toFixed(1)}% from its high, so new entries are paused.`;
      deployments.forEach((d, i) => { deployments[i] = { ...d, account: { ...d.account, paused: d.account.paused || 'Account limit', pending: d.account.pending?.side === 'buy' ? null : d.account.pending } }; });
    }
    next = { ...next, clock, deployments, alerts, peak, halted };
  }
  set(next);
}

export function stopEverything(closePositions: boolean) {
  set({
    deployments: state.deployments.map(d => {
      const bars = barsFor(d.strategy.symbol), found = bars[indexAt(bars, asOf(d.strategy.symbol))];
      const bar = found && isLive(d.strategy.symbol) ? { ...found, date: today(), close: priceOf(d.strategy.symbol) } : found;
      let account: Account = { ...d.account, paused: 'Stopped by you', pending: null };
      if (closePositions && bar) account = closeAll(account, d.strategy, bar, state.costs);
      if (account.equity.length && bar) account = { ...account, equity: [...account.equity.slice(0, -1), { date: account.equity.at(-1)!.date, value: account.cash + account.qty * bar.close }] };
      return { ...d, account };
    }),
  });
}

export const resetAll = () => set(fresh());

export function restore(text: string) {
  const data = JSON.parse(text);
  if (!Array.isArray(data?.deployments) || !Array.isArray(data?.saved) || typeof data?.clock !== 'string') throw new Error('This file is not a TradeMind backup.');
  set(renameOldSymbols({ ...fresh(), ...data }));
}

export function download(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text]));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}
