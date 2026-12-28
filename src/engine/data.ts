import type { Bar } from './types';

// Invented names for generated prices. `seed` fixes each price series, so renaming never changes saved results.
export const SYMBOLS: Record<string, { name: string; start: number; vol: number; seed: string; coin?: boolean; live?: string }> = {
  ORBIX: { name: 'Orbix index fund (invented)', start: 220, vol: 0.009, seed: 'NIFTYBEES' },
  VELTARA: { name: 'Veltara Energy (invented)', start: 1300, vol: 0.015, seed: 'RELIANCE' },
  KOVIQ: { name: 'Koviq Systems (invented)', start: 3400, vol: 0.014, seed: 'TCS' },
  ZUNARA: { name: 'Zunara Software (invented)', start: 1500, vol: 0.016, seed: 'INFY' },
  PLIVEX: { name: 'Plivex Bank (invented)', start: 820, vol: 0.013, seed: 'HDFCBANK' },
  BYTRA: { name: 'Bytra coin (invented)', start: 4200000, vol: 0.032, seed: 'BTC', coin: true },
  ZEPHI: { name: 'Zephi coin (invented)', start: 210000, vol: 0.04, seed: 'ETH', coin: true },
  // Real prices, fetched from CoinGecko. `live` is its id for the coin.
  BTCINR: { name: 'Bitcoin (real price)', start: 0, vol: 0, seed: 'BTCINR', coin: true, live: 'bitcoin' },
  ETHINR: { name: 'Ether (real price)', start: 0, vol: 0, seed: 'ETHINR', coin: true, live: 'ethereum' },
};

function random(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Synthetic weekday bars. Repeatable per symbol, and not real market prices. */
export function generateBars(symbol: string, count = 750): Bar[] {
  const { start, vol, seed } = SYMBOLS[symbol] ?? { start: 100, vol: 0.015, seed: symbol };
  const r = random(seed);
  const dates: string[] = [];
  for (let d = new Date('2026-12-24T00:00:00Z'); dates.length < count; d.setUTCDate(d.getUTCDate() - 1))
    if (d.getUTCDay() % 6 !== 0) dates.unshift(d.toISOString().slice(0, 10));
  let price = start, drift = 0;
  return dates.map((date, i) => {
    if (i % 60 === 0) drift = (r() - 0.47) * vol * 0.35;
    const open = price * (1 + (r() - 0.5) * vol * 0.6);
    const close = open * (1 + drift + (r() + r() + r() - 1.5) * vol * 1.6);
    const high = Math.max(open, close) * (1 + r() * vol * 0.6);
    const low = Math.min(open, close) * (1 - r() * vol * 0.6);
    price = close;
    return { date, open, high, low, close, volume: Math.round(100000 * (0.5 + r() + (r() > 0.95 ? 2 : 0))) };
  });
}

export function parseCsv(text: string): Bar[] {
  const lines = text.trim().split(/\r?\n/);
  const head = lines[0].toLowerCase().split(',').map(h => h.trim());
  const cols = ['date', 'open', 'high', 'low', 'close', 'volume'].map(n => {
    const i = head.indexOf(n);
    if (i < 0) throw new Error(`The first row needs a "${n}" column.`);
    return i;
  });
  const bars = lines.slice(1).map((line, row) => {
    const cell = line.split(',').map(c => c.trim());
    const [open, high, low, close, volume] = cols.slice(1).map(i => Number(cell[i]));
    const date = cell[cols[0]];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || ![open, high, low, close].every(n => n > 0) || !(volume >= 0))
      throw new Error(`Row ${row + 2} is not valid. Use YYYY-MM-DD and positive numbers.`);
    return { date, open, high, low, close, volume };
  });
  if (bars.length < 2) throw new Error('The file needs at least two rows of prices.');
  return bars.sort((a, b) => a.date.localeCompare(b.date));
}
