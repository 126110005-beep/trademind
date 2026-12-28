import { advanceDays, calendar, equityOf, useStore } from '../store';
import { useFeed } from '../live/feed';
import { Figure, pct, rupees } from './ui';

export function Clock() {
  const { clock } = useStore();
  const ended = clock >= calendar().at(-1)!;
  return (
    <div className="clock">
      <span>Paper market date <b>{clock}</b></span>
      <button onClick={() => advanceDays(1)} disabled={ended}>Next day</button>
      <button onClick={() => advanceDays(5)} disabled={ended}>Next week</button>
      <button onClick={() => advanceDays(21)} disabled={ended}>Next month</button>
      {ended && <span>You have reached the last day of price data.</span>}
    </div>
  );
}

export function Home() {
  const s = useStore();
  useFeed();
  const start = s.deployments.reduce((a, d) => a + d.account.startCash, 0);
  const now = s.deployments.reduce((a, d) => a + equityOf(d), 0);
  const fired = s.alerts.filter(a => a.firedOn);
  return (
    <>
      <h1>Overview</h1>
      <Clock />
      {!s.deployments.length ? (
        <section className="panel"><h2>Nothing is running yet</h2><p>Write a rule in plain words or start from a template, test it, then run it with virtual money.</p><a className="button primary" href="#/app/build">Build a strategy</a></section>
      ) : (
        <>
          <dl className="figures">
            <Figure label="Paper value" value={rupees(Math.round(now))} />
            <Figure label="Profit or loss after costs" value={rupees(Math.round(now - start))} tone={now - start} />
            <Figure label="Return" value={pct((now / start - 1) * 100)} tone={now - start} />
            <Figure label="Running" value={s.deployments.filter(d => !d.account.paused).length + ' of ' + s.deployments.length} />
          </dl>
          <div className="scroll"><table><thead><tr><th>Strategy</th><th>Symbol</th><th>Value</th><th>Return</th><th>Status</th></tr></thead>
            <tbody>{s.deployments.map(d => { const r = (equityOf(d) / d.account.startCash - 1) * 100; return (
              <tr key={d.id}><td><a href="#/app/trade">{d.strategy.name}</a></td><td>{d.strategy.symbol}</td><td>{rupees(Math.round(equityOf(d)))}</td><td className={r >= 0 ? 'gain' : 'loss'}>{pct(r)}</td><td>{d.account.paused || 'Running'}</td></tr>); })}</tbody></table></div>
        </>
      )}
      {fired.length > 0 && <section className="panel"><h2>Alerts that fired</h2><ul>{fired.map(a => <li key={a.id}>{a.symbol} closed {a.op} {rupees(a.value)} on {a.firedOn}</li>)}</ul></section>}
    </>
  );
}
