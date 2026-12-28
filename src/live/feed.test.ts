import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const day = (i: number) => Date.UTC(2026, 0, 1 + i);
const chart = { prices: [[day(0), 1], [day(1), 2], [day(2), 3]], total_volumes: [] };
let calls: string[] = [];
let refuse = (_url: string) => false;

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ now: day(2) });
  const memory = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v) });
  calls = [];
  vi.stubGlobal('fetch', async (url: string) => {
    calls.push(url);
    if (refuse(url)) throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify(url.includes('simple/price') ? { bitcoin: { inr: 5, last_updated_at: 1 }, ethereum: { inr: 2, last_updated_at: 1 } } : chart));
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const minutes = (n: number) => vi.advanceTimersByTime(n * 60_000);

describe('after CoinGecko refuses a request', () => {
  test('asks for nothing else in that round', async () => {
    refuse = () => true;
    const { refresh } = await import('./feed');
    await refresh();
    expect(calls).toHaveLength(1);
  });
  test('stays quiet for three minutes, then tries again', async () => {
    refuse = () => true;
    const { refresh } = await import('./feed');
    await refresh();
    minutes(2); await refresh();
    expect(calls).toHaveLength(1);
    minutes(1); await refresh();
    expect(calls).toHaveLength(2);
  });
  test('waits longer each time, up to fifteen minutes', async () => {
    refuse = () => true;
    const { refresh } = await import('./feed');
    await refresh();                 // wait 3
    minutes(3); await refresh();     // wait 6
    minutes(5); await refresh();
    expect(calls).toHaveLength(2);
    minutes(1); await refresh();     // wait 12
    minutes(12); await refresh();    // wait 15
    minutes(15); await refresh();
    expect(calls).toHaveLength(5);
  });
  test('a refused hourly request keeps that history and stops before the next coin', async () => {
    refuse = url => url.includes('days=90');
    const { refresh, getFeed } = await import('./feed');
    await refresh();
    expect(getFeed().bars.BTCINR).toHaveLength(2);
    expect(calls.some(u => u.includes('ethereum/market_chart'))).toBe(false);
  });
  test('returns to normal once a round succeeds', async () => {
    refuse = () => true;
    const { refresh, getFeed } = await import('./feed');
    await refresh();
    refuse = () => false;
    minutes(3); await refresh();
    expect(getFeed().error).toBe('');
    expect(Object.keys(getFeed().bars)).toEqual(['BTCINR', 'ETHINR']);
    const before = calls.length;
    minutes(1); await refresh();
    expect(calls.length).toBe(before + 1);
  });
});
