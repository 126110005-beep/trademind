import { useEffect, useMemo, useState } from 'react';
import { backtest } from '../engine/backtest';
import { lookaheadCheck, stressTest } from '../engine/checks';
import { barsFor, deploy, getState, isLive, set, useStore } from '../store';
import { useFeed } from '../live/feed';
import { getDraft, problems } from './Build';
import { Chart } from './Chart';
import { Figure, pct, rupees, RuleSummary } from './ui';

export function Backtest() {
  const store = useStore();
  useFeed();
  const [id, setId] = useState('');
  const s = store.saved.find(x => x.id === id) ?? getDraft() ?? store.saved[0];
  const complete = !!s && problems(s).length === 0;
  const bars = complete ? barsFor(s.symbol) : [];
  const ready = complete && bars.length > 1;
  const key = ready ? JSON.stringify({ ...s, name: '', version: 0 }) : '';
  const result = useMemo(() => ready ? backtest(s, bars, store.costs, store.limits, store.cash) : null, [key, store.costs, store.limits, store.cash, bars]);
  // Count distinct rule sets tried on this symbol, to flag over-tuning.
  useEffect(() => {
    if (!ready) return;
    const k = `${s.symbol}|${key}`;
    if (!getState().tries[k]) set({ tries: { ...getState().tries, [k]: 1 } });
  }, [key]);
  const tried = ready ? Object.keys(store.tries).filter(k => k.startsWith(s.symbol + '|')).length : 0;
  const sweep = useMemo(() => ready && s.kind === 'rules' ? [3, 5, 8, 12].map(stopPct => ({ stopPct, ...backtest({ ...s, stopPct }, bars, store.costs, store.limits, store.cash).metrics })) : [], [key, store.costs, store.limits, store.cash, bars]);

  const checks = useMemo(() => ready ? { stress: stressTest(s, bars, store.costs, store.limits, store.cash), ahead: lookaheadCheck(s, bars, store.costs, store.limits, store.cash) } : null, [key, store.costs, store.limits, store.cash, bars]);

  const picker = store.saved.length > 0 && <label>Strategy<select value={s?.id ?? ''} onChange={e => setId(e.target.value)}>{getDraft() && !store.saved.some(x => x.id === getDraft()!.id) && <option value={getDraft()!.id}>Unsaved draft</option>}{store.saved.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>;
  if (complete && !ready) return <><h1>Backtest</h1>{picker}<section className="panel"><p>Loading real prices for {s.symbol}. If this does not finish, check the message at the bottom of the page.</p></section></>;
  if (!result) return <><h1>Backtest</h1>{picker}<section className="panel"><p>Build or open a complete strategy first.</p><a className="button primary" href="#/app/build">Build a strategy</a></section></>;

  const m = result.metrics, dates = bars.map(b => b.date);
  const holdLine = bars.map(b => store.cash * b.close / bars[0].close);
  const index = new Map(dates.map((d, i) => [d, i]));
  const marks = result.account.log.filter(e => e.kind === 'buy' || e.kind === 'sell').map(e => ({ i: index.get(e.date)!, kind: e.kind as 'buy' | 'sell' }));
  return (
    <>
      <h1>Backtest: {s.name}</h1>
      {picker}
      <dl className="figures">
        <Figure label="This strategy" value={pct(m.returnPct)} tone={m.returnPct} />
        <Figure label="Buy and hold" value={pct(m.buyHoldPct)} tone={m.buyHoldPct} />
        <Figure label="Worst fall" value={`${m.maxDrawdownPct.toFixed(1)}%`} />
        <Figure label="Closed trades" value={m.trades} />
        <Figure label="Winning trades" value={`${m.winRatePct.toFixed(0)}%`} />
        <Figure label="Longest losing run" value={m.losingStreak} />
      </dl>
      {[...result.warnings, ...(isLive(s.symbol) ? ['Real prices, about one year of history. Highs and lows older than 90 days are estimated, so stops may look better than they were. Indian tax on crypto is not included.'] : []), ...(tried > 5 ? [`You have tried ${tried} rule sets on ${s.symbol}. The best one may only fit this past data.`] : [])].map(w => <p className="notice" key={w}>{w}</p>)}
      <section className="panel">
        <h2>Value of {rupees(store.cash)} over time</h2>
        <Chart dates={dates} split={Math.floor(bars.length * 0.7)} marks={marks} lines={[{ name: 'Strategy', values: result.account.equity.map(e => e.value), color: '#3B4FD0' }, { name: 'Buy and hold', values: holdLine, color: '#C26A00' }]} />
        <p>In the most recent 30%: strategy {pct(m.holdoutPct)}, buy and hold {pct(m.holdoutBuyHoldPct)}. Costs included: brokerage {store.costs.brokeragePct}%, taxes and charges {store.costs.taxPct}%, slippage {store.costs.slippagePct}% per order.</p>
        <button className="primary" onClick={() => { deploy(s, store.cash); location.hash = '#/app/trade'; }}>Start paper trading with {rupees(store.cash)}</button>
      </section>
      <div className="split">
        <section className="panel"><h2>Rules tested</h2><RuleSummary s={s} /></section>
        {sweep.length > 0 && <section className="panel"><h2>Compare stop losses</h2><div className="scroll"><table><thead><tr><th>Stop</th><th>Whole period</th><th>Recent 30%</th><th>Worst fall</th></tr></thead><tbody>{sweep.map(r => <tr key={r.stopPct}><td>{r.stopPct}%</td><td>{pct(r.returnPct)}</td><td>{pct(r.holdoutPct)}</td><td>{r.maxDrawdownPct.toFixed(1)}%</td></tr>)}</tbody></table></div></section>}
      </div>
      {checks && <section className="panel">
        <h2>Stress test</h2>
        <p>{checks.stress.verdict}</p>
        <div className="scroll"><table><thead><tr><th>Version</th><th>Return</th><th>Worst fall</th><th>Closed trades</th></tr></thead>
          <tbody>{checks.stress.rows.map(r => <tr key={r.label}><td>{r.label}</td><td className={r.returnPct >= 0 ? 'gain' : 'loss'}>{pct(r.returnPct)}</td><td>{r.maxDrawdownPct.toFixed(1)}%</td><td>{r.trades}</td></tr>)}</tbody></table></div>
        <h2>Look-ahead check</h2>
        <p className={checks.ahead.passed ? '' : 'notice'} role={checks.ahead.passed ? undefined : 'alert'}>
          {checks.ahead.passed ? `Passed: hiding or changing later prices left earlier orders and values the same, at ${checks.ahead.points} dates.` : `Failed: results before ${checks.ahead.firstDifference} changed when later prices changed. Do not trust this backtest.`}
        </p>
        <p className="empty">This checks how rules are run. It cannot tell whether the price history itself is accurate.</p>
      </section>}
      <section className="panel">
        <h2>Trades</h2>
        {!result.account.trades.length ? <p className="empty">No position was closed in this period.</p> :
          <div className="scroll"><table><thead><tr><th>Bought</th><th>Sold</th><th>Qty</th><th>Profit or loss</th><th>Why sold</th></tr></thead><tbody>{[...result.account.trades].reverse().map((t, i) => <tr key={i}><td>{t.entryDate}</td><td>{t.exitDate}</td><td>{+t.qty.toFixed(6)}</td><td className={t.pnl >= 0 ? 'gain' : 'loss'}>{rupees(Math.round(t.pnl))}</td><td>{t.reason}</td></tr>)}</tbody></table></div>}
      </section>
    </>
  );
}
