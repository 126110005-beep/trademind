import { describe, expect, test, vi } from 'vitest';
import { fetchBars, toDailyBars } from './coingecko';

const t = (s: string) => Date.parse(s + 'Z');
const daily = {
  prices: [[t('2026-01-01T00:00:00'), 100], [t('2026-01-02T00:00:00'), 110], [t('2026-01-03T00:00:00'), 90], [t('2026-01-03T09:00:00'), 95]] as [number, number][],
  total_volumes: [[t('2026-01-01T00:00:00'), 1], [t('2026-01-02T00:00:00'), 2], [t('2026-01-03T00:00:00'), 3], [t('2026-01-03T09:00:00'), 4]] as [number, number][],
};

describe('daily bars from CoinGecko points', () => {
  test('a day runs from one midnight price to the next', () => {
    expect(toDailyBars(daily)[0]).toEqual({ date: '2026-01-01', open: 100, high: 110, low: 100, close: 110, volume: 2 });
  });
  test('leaves out today, which is not finished', () => {
    expect(toDailyBars(daily).map(b => b.date)).toEqual(['2026-01-01', '2026-01-02']);
  });
  test('uses hourly prices to find the true high and low', () => {
    const hourly = { prices: [[t('2026-01-02T05:00:00'), 140], [t('2026-01-02T17:00:00'), 60], [t('2026-01-03T01:00:00'), 500]] as [number, number][] };
    expect(toDailyBars(daily, hourly)[1]).toMatchObject({ high: 140, low: 60, open: 110, close: 90 });
  });
  test('rejects a reply with no usable prices', () => {
    expect(() => toDailyBars({ prices: [], total_volumes: [] })).toThrow(/no price/i);
  });
});

describe('when the free limit refuses a request', () => {
  test('keeps the year of history and says the recent detail is missing', async () => {
    vi.stubGlobal('fetch', async (url: string) => { if (url.includes('days=90')) throw new TypeError('Failed to fetch'); return new Response(JSON.stringify(daily)); });
    const result = await fetchBars('bitcoin');
    vi.unstubAllGlobals();
    expect(result.bars).toHaveLength(2);
    expect(result.complete).toBe(false);
  });
});
