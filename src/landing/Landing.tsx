import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { createScene } from './scene';
import { useScrollProgress } from './useScrollProgress';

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
const RULES = [['Symbol', 'ORBIX'], ['Buy when', '20-day average crosses above 50-day'], ['Sell when', 'it crosses back below'], ['Each buy uses', '20% of capital'], ['Stop loss', '5% below buy price']];
const LOG = [['Mon', 'Entry rule', '20-day average 212.6 crossed above 50-day 212.4'], ['Tue', 'Bought 93', 'Filled at the next open, ₹214.50'], ['Fri', 'Held', 'No exit rule fired'], ['Wed', 'Stop loss', 'Day low reached the stop, sold 93']];

/** An item's own progress starts at `at` within its section. */
const at = (n: number) => ({ '--at': n }) as CSSProperties;

const Words = ({ text }: { text: string }) => <>{text.split(' ').map((w, i) => <span className="word" key={i}><span style={{ animationDelay: `${i * 70}ms` }}>{w}</span> </span>)}</>;

function Chapter({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="chapter" data-pin>
      <div className="pin">
        <h2>{title}</h2>
        <p>{text}</p>
        {children}
      </div>
    </section>
  );
}

export default function Landing() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const root = useRef<HTMLDivElement>(null);
  useScrollProgress(root);
  useEffect(() => {
    try { return createScene(canvas.current!, matchMedia('(prefers-reduced-motion: reduce)').matches); }
    catch { canvas.current!.hidden = true; } // No WebGL: the page still reads in full.
  }, []);
  return (
    <div className="landing" ref={root}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="progress" aria-hidden="true" />
      <header><span className="brand">TradeMind</span><a className="button" href="#/app/home">Open the practice desk</a></header>
      <main>
        <section className="hero">
          <h1><Words text="Rehearse the trade before it costs you" /></h1>
          <p>Describe a strategy in plain words, test it on past prices with costs included, and run it with virtual money.</p>
          <a className="button primary" href="#/app/build">Build your first strategy</a>
          <p className="small">Free to use in your browser. Paper trading only.</p>
        </section>

        <Chapter title="Say what you mean" text="Type the idea the way you would say it. You get exact rules to check, and a question wherever something is missing.">
          <div className="demo">
            <p className="sentence">“Buy ORBIX when the 20-day average crosses above the 50-day, sell on the reverse, 20% of capital, 5% stop loss.”</p>
            <dl>{RULES.map(([k, v], i) => <div className="step" style={at(0.15 + i * 0.13)} key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          </div>
        </Chapter>

        <Chapter title="Test it against doing nothing" text="Every backtest draws buying and holding beside your result, after charges.">
          <figure className="demo">
            <svg viewBox="0 0 400 180" role="img" aria-label="Illustration of a strategy line and a buy and hold line">
              <path className="draw hold" pathLength={1} d="M0 140 L40 122 L75 135 L115 96 L150 110 L190 160 L235 130 L270 140 L305 84 L345 66 L400 30" />
              <path className="draw mine" pathLength={1} d="M0 140 L40 130 L75 130 L115 112 L150 106 L190 106 L235 106 L270 112 L305 96 L345 80 L400 68" />
            </svg>
            <figcaption><span className="key mine">Your rules</span><span className="key hold">Buy and hold</span>Illustration, not a result</figcaption>
          </figure>
        </Chapter>

        <Chapter title="Decide where it stops" text="Set a stop loss, a largest position and a loss limit. When a limit is hit, new entries pause until you say otherwise.">
          <figure className="demo">
            <svg viewBox="0 0 400 160" role="img" aria-label="Illustration of a price falling to a stop loss level">
              <line className="floor" x1="0" y1="118" x2="400" y2="118" />
              <path className="draw mine" pathLength={1} d="M0 60 L45 44 L90 52 L135 30 L175 58 L215 50 L260 84 L300 74 L345 118" />
              <circle className="step" style={at(0.82)} cx="345" cy="118" r="8" />
            </svg>
            <figcaption><span className="step badge" style={at(0.85)}>Stop loss reached: sold, and paused</span></figcaption>
          </figure>
        </Chapter>

        <Chapter title="Read why it traded" text="Each order is logged with the rule that fired and the numbers it saw.">
          <ol className="demo log">{LOG.map(([day, what, why], i) => <li className="step" style={at(0.1 + i * 0.2)} key={day}><b>{day}</b><span>{what}</span><small>{why}</small></li>)}</ol>
        </Chapter>

        <section className="wide" data-pin>
          <div className="pin">
            <h2>What is on the desk</h2>
            <dl className="track">{FEATURES.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          </div>
        </section>

        <section className="closing" data-pin>
          <div className="pin">
            <h2>What it will not do</h2>
            <p>It does not place real orders, pick stocks for you or promise returns. Bitcoin and Ether use real prices from CoinGecko; the sample companies are invented.</p>
            <a className="button primary" href="#/app/home">Open the practice desk</a>
          </div>
        </section>
      </main>
      <footer>TradeMind is a practice tool and does not give investment advice. <span className="legal-links"><a href="#/privacy">Privacy</a> <a href="#/terms">Terms</a> <a href="#/risk">Risk notice</a></span></footer>
    </div>
  );
}
