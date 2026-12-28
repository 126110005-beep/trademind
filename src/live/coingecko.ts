import type { Bar } from '../engine/types';

type Points = [number, number][];
export interface Chart { prices: Points; total_volumes?: Points }
export interface Quote { price: number; at: number }

const BASE = 'https://api.coingecko.com/api/v3';
const DAY = 86_400_000;

/**
 * A point at 00:00 UTC is both the close of one day and the open of the next.
 * Without hourly points a day's high and low can only be its open and close.
 */
export function toDailyBars(daily: Chart, hourly?: Pick<Chart, 'prices'>): Bar[] {
  const midnight = daily.prices.filter(([t]) => t % DAY === 0);
  const volume = new Map(daily.total_volumes);
  const extremes = new Map<number, [number, number]>();
  for (const [t, p] of hourly?.prices ?? []) {
    const day = t - (t % DAY), seen = extremes.get(day);
    extremes.set(day, seen ? [Math.max(seen[0], p), Math.min(seen[1], p)] : [p, p]);
  }
  const bars = midnight.slice(1).flatMap(([end, close], i) => {
    const [start, open] = midnight[i];
    if (end - start !== DAY || !(open > 0) || !(close > 0)) return [];
    const [high, low] = extremes.get(start) ?? [open, close];
    return [{ date: new Date(start).toISOString().slice(0, 10), open, close, high: Math.max(open, close, high), low: Math.min(open, close, low), volume: Math.round(volume.get(end) ?? 0) }];
  });
  if (!bars.length) throw new Error('CoinGecko sent no price history.');
  return bars;
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(BASE + path);
  if (!res.ok) throw new Error(res.status === 429 ? 'CoinGecko’s free limit was reached. Trying again in a few minutes.' : `CoinGecko replied with error ${res.status}.`);
  return res.json();
}

/** A year of daily bars. `complete` is false when the hourly detail for recent highs and lows was refused. */
export async function fetchBars(coin: string): Promise<{ bars: Bar[]; complete: boolean }> {
  const chart = (days: number) => get<Chart>(`/coins/${coin}/market_chart?vs_currency=inr&days=${days}`);
  const year = await chart(365);
  const recent = await chart(90).catch(() => undefined);
  return { bars: toDailyBars(year, recent), complete: !!recent };
}

export async function fetchQuotes(coins: string[]): Promise<Record<string, Quote>> {
  const data = await get<Record<string, { inr: number; last_updated_at: number }>>(`/simple/price?ids=${coins.join(',')}&vs_currencies=inr&include_last_updated_at=true`);
  return Object.fromEntries(Object.entries(data).filter(([, v]) => v.inr > 0).map(([id, v]) => [id, { price: v.inr, at: v.last_updated_at * 1000 }]));
}
