import { useEffect, useState } from 'react';
import { set, storageError, stopEverything, syncLive, useStore } from '../store';
import { startFeed, useFeed } from '../live/feed';
import { Credit } from '../live/Credit';
import { Home } from './Home';
import { Build } from './Build';
import { Backtest } from './Backtest';
import { Screener } from './Screener';
import { Trade } from './Trade';
import { Settings } from './Settings';
import { Account } from './Account';
import { useSync } from '../sync/sync';

const PAGES = [['home', 'Overview'], ['build', 'Build'], ['backtest', 'Backtest'], ['trade', 'Paper trading'], ['screener', 'Screener and alerts'], ['settings', 'Settings'], ['account', 'Account']] as const;

export function Shell({ page }: { page: string }) {
  const s = useStore();
  const sync = useSync();
  const feed = useFeed();
  useEffect(startFeed, []);
  useEffect(syncLive, [feed, s.deployments, s.alerts]);
  const [stopping, setStopping] = useState(false);
  const Page = { home: Home, build: Build, backtest: Backtest, trade: Trade, screener: Screener, settings: Settings, account: Account }[page] ?? Home;
  return (
    <div className="app">
      <header>
        <a className="brand" href="#/">TradeMind</a>
        <nav aria-label="Main">{PAGES.map(([id, label]) => <a key={id} href={`#/app/${id}`} aria-current={page === id ? 'page' : undefined}>{label}</a>)}</nav>
        <button className="danger" onClick={() => setStopping(true)}>Stop everything</button>
      </header>
      <p className="banner">Paper trading only: no real money. BTCINR and ETHINR use real prices; other symbols are invented samples.</p>
      {storageError && <p className="notice" role="alert">Your browser would not save the last change. Free some storage or download a backup in Settings.</p>}
      {sync.phase === 'conflict' && page !== 'account' && <p className="notice" role="alert">Syncing is paused until you choose which data to keep. <a href="#/app/account">Choose now</a></p>}
      {s.halted && <p className="notice" role="alert">{s.halted} <button onClick={() => set({ halted: '' })}>Dismiss</button></p>}
      {stopping && (
        <div className="notice" role="alertdialog" aria-label="Stop everything">
          <p>This pauses every strategy and cancels waiting orders. Do you also want to sell all open paper positions?</p>
          <button className="danger" autoFocus onClick={() => { stopEverything(true); setStopping(false); }}>Stop and sell all</button>
          <button onClick={() => { stopEverything(false); setStopping(false); }}>Stop, keep positions</button>
          <button className="quiet" onClick={() => setStopping(false)}>Cancel</button>
        </div>
      )}
      <main key={page}>
        {!s.accepted && page !== 'account' ? (
          <section className="panel narrow">
            <h1>Before you start</h1>
            <p>TradeMind is a practice tool. It does not give investment advice or recommend anything to buy. A strategy that did well on past or sample prices can lose money in a real market.</p>
            <button className="primary" onClick={() => set({ accepted: true })}>I understand</button>
          </section>
        ) : <Page />}
      </main>
      <Credit />
      <footer className="legal-links"><a href="#/privacy">Privacy</a> <a href="#/terms">Terms</a> <a href="#/risk">Risk notice</a></footer>
    </div>
  );
}
