import { newAccount, runTo } from './engine';
import { historyWarning } from './history';
import type { Account, Bar, Costs, Limits, Strategy } from './types';

export interface Metrics { returnPct: number; buyHoldPct: number; maxDrawdownPct: number; trades: number; winRatePct: number; losingStreak: number; holdoutPct: number; holdoutBuyHoldPct: number }

export function maxDrawdown(values: number[]) {
  let peak = -Infinity, worst = 0;
  for (const v of values) { peak = Math.max(peak, v); worst = Math.max(worst, (1 - v / peak) * 100); }
  return worst;
}

export function backtest(s: Strategy, bars: Bar[], costs: Costs, limits: Limits, cash: number) {
  const account: Account = runTo(newAccount(cash), s, bars, bars.length - 1, costs, limits);
  const last = account.equity.at(-1)!.value;
  const drag = 1 + (costs.slippagePct + costs.brokeragePct + costs.taxPct) / 100;
  const hold = (from: number) => (bars.at(-1)!.close / (bars[from].close * drag) - 1) * 100;
  const split = Math.floor(bars.length * 0.7);
  let streak = 0, losingStreak = 0;
  for (const t of account.trades) { streak = t.pnl < 0 ? streak + 1 : 0; losingStreak = Math.max(losingStreak, streak); }
  const n = account.trades.length;
  const metrics: Metrics = {
    returnPct: (last / cash - 1) * 100,
    buyHoldPct: hold(0),
    maxDrawdownPct: maxDrawdown(account.equity.map(e => e.value)),
    trades: n,
    winRatePct: n ? account.trades.filter(t => t.pnl > 0).length / n * 100 : 0,
    losingStreak,
    holdoutPct: (last / account.equity[split].value - 1) * 100,
    holdoutBuyHoldPct: hold(split),
  };
  const warnings: string[] = [];
  if (n < 30) warnings.push(`Only ${n} closed trades. With fewer than 30, the result may be luck.`);
  if (metrics.returnPct < metrics.buyHoldPct) warnings.push('Buying and holding did better over this period.');
  if (metrics.returnPct > 0 && metrics.holdoutPct < 0) warnings.push('It lost money in the most recent 30% of the period.');
  if (account.paused) warnings.push(`A risk limit paused new entries: ${account.paused}.`);
  const short = historyWarning(bars);
  if (short) warnings.push(short);
  return { account, metrics, warnings, finalEquity: last };
}
