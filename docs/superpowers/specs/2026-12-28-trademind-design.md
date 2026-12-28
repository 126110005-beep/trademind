# TradeMind: feature spec (draft for review)

Date: 28 December 2026. Status: not yet approved.

## 1. Intent

A web app where a retail trader describes a strategy in plain language, sees it as exact rules, tests it honestly, and runs it on paper with hard loss limits and a record of every decision.

The bet is that trust, not promised returns, is the gap. This comes from a desk comparison of existing products and has not been tested with users.

## 2. Assumptions to confirm

These were chosen for this draft. Changing any of the first three changes the design.

| # | Assumption | Why |
|---|---|---|
| A1 | India first: NSE cash equities and ETFs | Clear algo rules; narrow enough to build |
| A2 | Version 1 is paper trading only, no real orders | Avoids broker and exchange approvals until the product is proven |
| A3 | The AI writes rules; it never decides or places trades | Repeatable, testable and explainable |
| A4 | Web app that works on a phone; no native app | One codebase |
| A5 | Users are beginners to intermediates who do not code | Matches the plain-language promise |

## 3. Approaches

| Approach | For | Against |
|---|---|---|
| **A. AI compiles plain language into rules; a fixed engine runs them (chosen for this draft)** | Same input gives same result; backtestable; every trade has a reason | Less flexible than a free agent |
| B. AI agent decides each trade | Impressive; handles news and nuance | Not reliably repeatable or backtestable; higher running cost; hard to explain |
| C. Marketplace of ready-made strategies | Fast start for users | Likely to need exchange and research-analyst registration; invites return claims |

## 4. Goals, non-goals, anti-goals

**Goals**
- A new user gets from a sentence to a running paper strategy in under 10 minutes.
- Every backtest shows results after costs, next to buy-and-hold.
- Every paper order can be traced to the rule and price data that caused it.

**Non-goals for version 1:** real money, futures and options, crypto, intraday trading, strategy sharing, copy trading. Version 1 uses daily bars only.

**Anti-goals** (any of these means failure, even if it works)
- Showing or implying expected or assured returns.
- Recommending what to buy.
- A backtest that looks better than real trading could have been.

## 5. Features

### F1. Accounts
Email or Google sign-in. A short risk acknowledgement before the first strategy. Users can export and delete their data.

### F2. Strategy builder
- User types, for example: "Buy NIFTYBEES when the 20-day average crosses above the 50-day, sell on the reverse, put in 20% of capital."
- The app returns editable rule cards: instruments, entry, exit, position size, limits.
- Anything missing or ambiguous is asked about, never silently filled. A stop-loss or exit is required.
- Requests for tips ("which stock will go up?") are declined.
- The same rules can be built by hand without the AI.

**Done when:** every saved strategy passes a strict rule format, and the user has confirmed the rule cards.

Version 1 rule vocabulary: price, volume, simple and exponential moving averages, RSI, crossovers, above/below, and/or, percentage stop-loss and target, time-based exit.

### F3. Backtest
- Includes brokerage, taxes, exchange charges and slippage, each visible and editable.
- A signal on one day's close fills at the next day's open, plus slippage.
- Prices adjusted for splits and bonuses; delisted symbols included where data allows, and a warning where not.
- Shows return, buy-and-hold over the same period, maximum drawdown, trade count, win rate and longest losing streak.
- Holds out the most recent 30% of the period and reports it separately.
- Warns on fewer than 30 trades, or after repeated tweaking against the same period.

**Done when:** a known strategy on fixed test data matches hand-calculated trades and costs exactly.

### F4. Paper trading
- Virtual capital, chosen by the user.
- Runs on market days without the user being online; respects exchange holidays.
- Uses the same engine as the backtest.
- Must run for 20 trading days before it can ever be marked ready for live trading (phase 2).

### F5. Risk controls
- Limits per strategy and per account: maximum position size, daily loss, total drawdown, orders per day.
- Breaching a limit pauses the strategy and notifies the user. It does not resume by itself.
- Pausing stops new entries. Open paper positions are kept and their stop-losses still apply.
- One "Stop everything" button on every screen: it cancels pending orders, pauses every strategy, and asks whether to also close open paper positions.
- Missing or stale price data means no order, plus an alert.

### F6. Decision log
Each event records time, strategy version, the data seen, the rule that fired, the simulated order and fill. Entries cannot be edited. Each has a one-sentence plain-language explanation generated from the recorded values. Editing a strategy creates a new version.

### F7. Dashboard and alerts
Running strategies, positions, profit and loss after costs, comparison with buy-and-hold, limit status. Alerts by email and in the app.

## 6. Screens

1. Home: running strategies, alerts, Stop everything.
2. Build: text box beside rule cards.
3. Backtest report: chart, figures, warnings, trade list.
4. Strategy detail: positions, decision log, limits, pause.
5. Settings: notifications, default limits, data export.

Every screen needs loading, empty, error and stale-data states, and a visible "Paper trading: no real money" label.

## 7. Technical shape (recommendation, builder may adjust)

| Part | Choice |
|---|---|
| Web app | Next.js and TypeScript |
| Database and sign-in | Supabase Postgres with row-level security |
| Strategy engine | One pure, deterministic module shared by backtest and paper trading |
| Runner | Scheduled worker on market days; each strategy and bar processed at most once |
| AI | A language model returns rules in a validated format only; it has no access to order functions |
| Market data | Behind an interface so the provider can be swapped |

The main records are user, strategy, strategy version, backtest run, order, position, limit and log entry.

## 8. Phase 2: live trading (not part of version 1)

Do not start until these are checked against SEBI circulars, NSE standards and the chosen broker's terms. Current understanding comes mainly from secondary sources:

- Algo providers serving others appear to need exchange empanelment.
- Orders need exchange identifiers, and API access needs a static IP and two-factor login.
- Daily broker re-login may be required, which limits "fully hands-off" running.
- Start with one broker. TradeMind never holds funds, and any broker key must not allow withdrawals.

## 9. Open risks

| Risk | Response |
|---|---|
| Market data licence may forbid showing NSE data to users, or cost too much | Settle before building; this can block version 1 |
| Paper trading may count as something regulated, or need delayed data | Get legal advice before public launch |
| AI turns a sentence into the wrong rule | User confirms rule cards; test set of sentences with expected rules |
| Users trust a good backtest too much | Held-out period, buy-and-hold comparison, warnings |
| Little demand for paper-only | Interview 10 traders before building |

## 10. Success measures for version 1

- Half of new users complete a backtest in their first session.
- A quarter have a paper strategy still running after two weeks.
- No paper order without a matching log entry.

## 11. Suggested build order

1. Rule format and engine with tests.
2. Data source and backtest report.
3. Manual rule builder, then the plain-language layer.
4. Paper runner, limits and log.
5. Dashboard, alerts and sign-up.
