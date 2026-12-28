import { useState } from 'react';
import { series } from '../engine/engine';
import { asOf, barsFor, indexAt, set, symbols, useStore } from '../store';
import { useFeed } from '../live/feed';
import { pct, rupees } from './ui';

export function Screener() {
  const s = useStore();
  useFeed();
  const [filter, setFilter] = useState('all');
  const [symbol, setSymbol] = useState('ORBIX');
  const [op, setOp] = useState<'above' | 'below'>('above');
  const [value, setValue] = useState('');
  const rows = symbols().flatMap(sym => {
    const bars = barsFor(sym), i = indexAt(bars, asOf(sym));
    if (i < 1) return [];
    const at = (type: 'sma' | 'rsi' | 'avgVolume', period: number) => series(bars, { type, period })[i];
    return [{ sym, close: bars[i].close, day: (bars[i].close / bars[i - 1].close - 1) * 100, month: (bars[i].close / bars[Math.max(0, i - 21)].close - 1) * 100, rsi: at('rsi', 14), up: at('sma', 20) > at('sma', 50), volume: bars[i].volume / at('avgVolume', 20) }];
  }).filter(r => filter === 'all' || (filter === 'up' && r.up) || (filter === 'low' && r.rsi < 35) || (filter === 'high' && r.rsi > 65) || (filter === 'busy' && r.volume > 1.5));
  return (
    <>
      <h1>Screener and alerts</h1>
      <section className="panel">
        <p>These are measurements, not recommendations. Invented symbols are as of {s.clock}; BTCINR and ETHINR as of the last finished day.</p>
        <label>Show<select value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All symbols</option><option value="up">20-day average above 50-day</option><option value="low">RSI under 35</option><option value="high">RSI over 65</option><option value="busy">Volume 1.5 times usual</option></select></label>
        {!rows.length ? <p className="empty">No symbol matches on this date.</p> :
          <div className="scroll"><table><thead><tr><th>Symbol</th><th>Close</th><th>Day</th><th>Month</th><th>RSI</th><th>Trend</th><th>Volume</th></tr></thead>
            <tbody>{rows.map(r => <tr key={r.sym}><td>{r.sym}</td><td>{rupees(+r.close.toFixed(2))}</td><td className={r.day >= 0 ? 'gain' : 'loss'}>{pct(r.day)}</td><td className={r.month >= 0 ? 'gain' : 'loss'}>{pct(r.month)}</td><td>{r.rsi.toFixed(0)}</td><td>{r.up ? 'Rising' : 'Falling'}</td><td>{r.volume.toFixed(1)}×</td></tr>)}</tbody></table></div>}
      </section>
      <section className="panel">
        <h2>Price alerts</h2>
        <form className="row" onSubmit={e => { e.preventDefault(); if (+value > 0) { set({ alerts: [...s.alerts, { id: String(Date.now()), symbol, op, value: +value }] }); setValue(''); } }}>
          <label>Symbol<select value={symbol} onChange={e => setSymbol(e.target.value)}>{symbols().map(x => <option key={x}>{x}</option>)}</select></label>
          <label>Closes<select value={op} onChange={e => setOp(e.target.value as 'above' | 'below')}><option value="above">above</option><option value="below">below</option></select></label>
          <label>Price<input type="number" required min={0} step="any" value={value} onChange={e => setValue(e.target.value)} /></label>
          <button className="primary">Add alert</button>
        </form>
        <ul className="list">{s.alerts.map(a => <li key={a.id}><span>{a.symbol} closes {a.op} {rupees(a.value)}: {a.firedOn ? `fired ${a.firedOn}` : 'waiting'}</span><button className="quiet" onClick={() => set({ alerts: s.alerts.filter(x => x.id !== a.id) })}>Delete</button></li>)}</ul>
      </section>
    </>
  );
}
