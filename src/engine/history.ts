import type { Bar } from './types';

/** Warn when a backtest covers less than five calendar years. */
export function historyWarning(bars: Bar[]): string {
  if (bars.length < 2) return '';
  const years = (Date.parse(bars.at(-1)!.date) - Date.parse(bars[0].date)) / (365.25 * 86_400_000);
  return years >= 4.95 ? '' : `Only ${years.toFixed(1)} years of history. Aim for at least five, covering rising and falling markets.`;
}
