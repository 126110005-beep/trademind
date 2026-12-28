import { useEffect, useRef } from 'react';
import { createScene } from './scene';

const FEATURES: [string, string][] = [
  ['Plain-language builder', 'Type a rule, then check and edit what it became.'],
  ['Visual rule editor', 'Averages, RSI, price and volume, combined with and or or.'],
  ['Templates', 'Trend, dip, breakout, weekly investing and price grid.'],
  ['Backtesting', 'Costs and slippage included, set beside buy and hold.'],
  ['Stop-loss comparison', 'See several settings at once, including on recent data.'],
  ['Paper trading', 'Automatic strategies or orders you place by hand.'],
  ['Risk limits', 'Position size, daily loss, total fall and a stop-all button.'],
  ['Screener and alerts', 'Filter symbols and watch for price levels.'],
  ['Your own data', 'Import price files, export strategies, logs and backups.'],
];

export default function Landing() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    try { return createScene(canvas.current!, matchMedia('(prefers-reduced-motion: reduce)').matches); }
    catch { canvas.current!.hidden = true; } // No WebGL: the page still reads in full.
  }, []);
  return (
    <div className="landing">
      <canvas ref={canvas} aria-hidden="true" />
      <header><span className="brand">TradeMind</span><a className="button" href="#/app/home">Open the practice desk</a></header>
      <main>
        <section className="hero">
          <h1>Rehearse the trade before it costs you</h1>
          <p>Describe a strategy in plain words, test it on past prices with costs included, and run it with virtual money.</p>
          <a className="button primary" href="#/app/build">Build your first strategy</a>
          <p className="small">Free to use in your browser. Paper trading only.</p>
        </section>
        <section>
          <h2>Say what you mean</h2>
          <p>“Buy when the 20-day average crosses above the 50-day, sell on the reverse.” You get exact rules to check, and a question wherever something is missing.</p>
        </section>
        <section>
          <h2>Test it against doing nothing</h2>
          <p>Every backtest shows buying and holding beside your result, after charges. The most recent months are reported separately, so a lucky fit is easier to spot.</p>
        </section>
        <section>
          <h2>Decide where it stops</h2>
          <p>Set a stop loss, a largest position and a loss limit. When a limit is hit, new entries pause until you say otherwise.</p>
        </section>
        <section>
          <h2>Read why it traded</h2>
          <p>Each order is logged with the rule that fired and the numbers it saw. The same rules on the same prices give the same result.</p>
        </section>
        <section className="wide">
          <h2>What is on the desk</h2>
          <dl>{FEATURES.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        </section>
        <section>
          <h2>What it will not do</h2>
          <p>It does not place real orders, pick stocks for you or promise returns. Built-in companies and prices are invented.</p>
          <a className="button primary" href="#/app/home">Open the practice desk</a>
        </section>
      </main>
      <footer>TradeMind is a practice tool and does not give investment advice. <span className="legal-links"><a href="#/privacy">Privacy</a> <a href="#/terms">Terms</a> <a href="#/risk">Risk notice</a></span></footer>
    </div>
  );
}
