import { useState } from 'react';
import { blankStrategy } from '../engine/types';
import { deploy, download, equityOf, isLive, orderNow, priceOf, removeDeployment, symbols, updateDeployment, useStore } from '../store';
import { Chart } from './Chart';
import { Clock } from './Home';
import { Figure, LogTable, pct, rupees, RuleSummary } from './ui';

export function Trade() {
  const s = useStore();
  const [open, setOpen] = useState('');
  const [symbol, setSymbol] = useState('ORBIX');
  const [qty, setQty] = useState(10);
  const d = s.deployments.find(x => x.id === open) ?? s.deployments.at(-1);
  const price = d ? priceOf(d.strategy.symbol) ?? 0 : 0;
  const live = !!d && isLive(d.strategy.symbol);

  const order = (side: 'buy' | 'sell') => d && live ? orderNow(d.id, side, qty) : d && updateDeployment(d.id, x => ({ ...x, account: { ...x.account, pending: { side, qty, reason: 'Manual order', detail: `Placed by you on ${s.clock}` } } }));
  const csv = () => d && download(`${d.strategy.name} log.csv`, ['date,action,qty,price,why,version', ...d.account.log.map(e => [e.date, e.reason, e.qty, e.price.toFixed(2), `"${e.detail.replace(/"/g, '""')}"`, e.version].join(','))].join('\n'));

  return (
    <>
      <h1>Paper trading</h1>
      <Clock />
      <section className="panel">
        <h2>Trade by hand</h2>
        <div className="row">
          <label>Symbol<select value={symbol} onChange={e => setSymbol(e.target.value)}>{symbols().map(x => <option key={x}>{x}</option>)}</select></label>
          <button onClick={() => { deploy({ ...blankStrategy(symbol), name: `${symbol} by hand`, kind: 'manual' }, s.cash); setOpen(''); }}>Open a practice account with {rupees(s.cash)}</button>
        </div>
      </section>
      {!d ? <p className="empty">No paper accounts yet. Open one above, or <a href="#/app/build">build a strategy</a> to run automatically.</p> : <>
        <label>Account<select value={d.id} onChange={e => setOpen(e.target.value)}>{s.deployments.map(x => <option key={x.id} value={x.id}>{x.strategy.name} ({x.strategy.symbol})</option>)}</select></label>
        <dl className="figures">
          <Figure label="Value" value={rupees(Math.round(equityOf(d)))} />
          <Figure label="Return after costs" value={pct((equityOf(d) / d.account.startCash - 1) * 100)} tone={equityOf(d) - d.account.startCash} />
          <Figure label="Holding" value={d.account.qty ? `${+d.account.qty.toFixed(6)} at ${rupees(+(d.account.basis / d.account.qty).toFixed(2))}` : 'Nothing'} />
          <Figure label="Cash" value={rupees(Math.round(d.account.cash))} />
          <Figure label={live ? 'Live price' : 'Latest close'} value={rupees(+price.toFixed(2))} />
          <Figure label="Market days run" value={d.account.equity.length} />
        </dl>
        {live && <p className="notice">This account uses real prices, so it moves in real time. The market date buttons above do not change it. Rules run once each day closes (00:00 UTC, 5:30 am India).</p>}
        {d.account.paused && <p className="notice">Paused: {d.account.paused}. Stop losses still apply. <button onClick={() => updateDeployment(d.id, x => ({ ...x, account: { ...x.account, paused: '', peak: equityOf(x), lastEquity: equityOf(x) } }))}>Resume</button></p>}
        {d.account.pending && <p className="notice" role="status">A {d.account.pending.side} order will fill at the next day's opening price.</p>}
        <section className="panel">
          {d.strategy.kind === 'manual' && <div className="row">
            <label>Quantity<input type="number" min={0} step="any" value={qty} onChange={e => setQty(Math.max(0, +e.target.value))} /></label>
            <button className="primary" disabled={!qty || !!d.account.paused || (live && !price)} onClick={() => order('buy')}>{live ? 'Buy at live price' : 'Buy at next open'}</button>
            <button disabled={!qty || !d.account.qty || (live && !price)} onClick={() => order('sell')}>{live ? 'Sell at live price' : 'Sell at next open'}</button>
          </div>}
          <Chart dates={d.account.equity.map(e => e.date)} lines={[{ name: 'Account value', values: d.account.equity.map(e => e.value), color: '#3B4FD0' }]} />
          <RuleSummary s={d.strategy} />
          {!d.account.paused && <button onClick={() => updateDeployment(d.id, x => ({ ...x, account: { ...x.account, paused: 'Paused by you', pending: x.account.pending?.side === 'buy' ? null : x.account.pending } }))}>Pause</button>}
          <button className="quiet" onClick={() => { if (confirm(`Delete "${d.strategy.name}" and its decision log? This cannot be undone.`)) removeDeployment(d.id); }}>Delete account</button>
        </section>
        <section className="panel"><h2>Decision log</h2><button onClick={csv} disabled={!d.account.log.length}>Download log</button><LogTable log={d.account.log} /></section>
      </>}
    </>
  );
}
