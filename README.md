# TradeMind

**Describe a trading strategy in plain words, test it on past prices, then practise it with virtual money.**

[Open the live site](https://trademind-puce.vercel.app)

![Landing page with 3D candlesticks](docs/images/home.png)

TradeMind is a practice desk, not a broker: no real orders and no investment advice. It runs in the browser
and is built to be honest about results. Every backtest includes costs, sits beside simply buying and holding,
and says so when there are too few trades to trust.

| Build a strategy | Test it |
|---|---|
| ![A sentence turned into exact rules](docs/images/build.png) | ![A backtest with its warnings](docs/images/backtest.png) |

*The pictures use invented sample prices.*

**Built with** React 19, TypeScript, Vite, Three.js, Supabase and Vitest (76 tests).

## Run

    npm install
    npm run dev      # http://localhost:5173
    npm test
    npm run build    # static site in dist/

## What works

Plain-language and visual strategy builder, templates, backtesting with costs and buy-and-hold,
stop-loss comparison, cost and settings stress test, look-ahead check, paper trading (rules, scheduled buys, price grid, manual orders), risk limits,
stop-everything, decision log, screener, price alerts, CSV price import, export, backup and restore.

## Not included

Real orders, live stock data (see below), email or push alerts, payments.
The plain-language builder is a pattern reader, not an AI model: it understands the common phrasings only.
Alerts and strategies run only when the paper market date is advanced in the app.

## Live data

BTCINR and ETHINR come from CoinGecko's free keyless API, fetched by each visitor's browser, with the required credit.
The free limit is low, and selling the product may need a paid plan: check CoinGecko's API terms.
NSE stocks are deliberately left out: SEBI's advisory of 4 November 2024 covers paper trading on listed companies' prices.

## Before selling

- Built-in prices are generated. Real data needs a licence that allows showing it to your users.
- Sample symbol names are invented but have not been checked against exchange listings or trademarks.
- Check the name "TradeMind" for trademarks.
- Have a lawyer review the draft privacy, terms and risk pages in `src/Legal.tsx`.
- Live trading in India needs SEBI and exchange checks first (see docs/superpowers/specs).
- Set up email sending (see Services).
- Dependencies (React, Three.js: MIT; fonts: OFL) allow commercial use; ship their licence notices.

## Services

- GitHub: `126110005-beep/trademind` (private)
- Vercel: project `trademind`. Pushes to `main` publish the live site; other branches make previews.
- Supabase: project `trademind` (Mumbai). Copy `.env.example` to `.env.local`, or run `vercel env pull`.

Sign-in is by emailed link. Signed-in users' data is saved to the `user_state` table (schema in `supabase/migrations`), and each user can only reach their own row.

Account deletion runs in the `delete-account` Edge Function (`supabase/functions`).

Set up in the Supabase dashboard:

1. Authentication > URL Configuration: set Site URL to the live address, and add the live address and `http://localhost:5173/**` as redirect URLs.
2. Authentication > SMTP: add your own email sender. Without it, sign-in emails only reach members of your Supabase organisation, a few per hour.
