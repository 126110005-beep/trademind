import { useSyncExternalStore } from 'react';
import { SYMBOLS } from '../engine/data';
import type { Bar } from '../engine/types';
import { fetchBars, fetchQuotes, type Quote } from './coingecko';

interface Feed { bars: Record<string, Bar[]>; fetched: Record<string, number>; quotes: Record<string, Quote>; error: string }

const KEY = 'trademind.live';
const HOUR = 3_600_000;
export const LIVE = Object.entries(SYMBOLS).flatMap(([symbol, s]) => s.live ? [{ symbol, coin: s.live }] : []);

/** Cached history is kept for at most a day, as CoinGecko's terms ask, and is never synced to an account. */
function cached(): Feed {
  const empty: Feed = { bars: {}, fetched: {}, quotes: {}, error: '' };
  try {
    const saved: Feed = { ...empty, ...JSON.parse(localStorage.getItem(KEY) ?? '{}'), error: '' };
    for (const s of Object.keys(saved.bars)) if (Date.now() - saved.fetched[s] > 24 * HOUR) delete saved.bars[s];
    saved.quotes = {};
    return saved;
  } catch { return empty; }
}
let feed = cached();
const listeners = new Set<() => void>();
function update(patch: Partial<Feed>) {
  feed = { ...feed, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(feed)); } catch { /* storage full: prices are fetched again next time */ }
  listeners.forEach(f => f());
}
export const getFeed = () => feed;
export const useFeed = () => useSyncExternalStore(f => (listeners.add(f), () => void listeners.delete(f)), getFeed);

let busy = false;
/** Fetch the current price, and the history when it is stale or a new day has started. */
export async function refresh() {
  if (busy) return;
  busy = true;
  let error = '';
  // A refused request usually arrives as a TypeError, because the reply lacks the browser's permission header.
  const note = (e: unknown) => { error = e instanceof TypeError ? 'Live prices are unavailable: the free limit or your connection. Retrying within a minute.' : (e as Error).message; };
  try {
    try {
      const quotes = await fetchQuotes(LIVE.map(l => l.coin));
      update({ quotes: Object.fromEntries(LIVE.flatMap(l => quotes[l.coin] ? [[l.symbol, quotes[l.coin]]] : [])) });
    } catch (e) { note(e); }
    const yesterday = new Date(Date.now() - 24 * HOUR).toISOString().slice(0, 10);
    for (const { symbol, coin } of LIVE) {
      const age = Date.now() - (feed.fetched[symbol] ?? 0), last = feed.bars[symbol]?.at(-1)?.date ?? '';
      if (age < (last >= yesterday ? 6 * HOUR : HOUR / 12)) continue;
      try {
        const { bars, complete } = await fetchBars(coin);
        // Incomplete history is used now and fetched again in about five minutes.
        update({ bars: { ...feed.bars, [symbol]: bars }, fetched: { ...feed.fetched, [symbol]: Date.now() - (complete ? 0 : 6 * HOUR - HOUR / 12) } });
      } catch (e) { note(e); }
    }
    update({ error });
  } finally { busy = false; }
}

/** Refresh now and then once a minute while the tab is visible. */
export function startFeed() {
  const tick = () => { if (document.visibilityState === 'visible') void refresh(); };
  tick();
  const timer = setInterval(tick, 60_000);
  document.addEventListener('visibilitychange', tick);
  return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
}
