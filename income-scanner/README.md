# Spread scanner

- `index.html`: scanner page, published as a Claude artifact. Uses the viewer's Alpaca Live MCP (prices, option quotes) and Webull (earnings dates) connectors, read-only.
- `backtest.py prices.csv`: tests whether the 5-check score improves in-the-money call debit spreads.
- `massive_sql.py`: the same test as one SQLite query for a Massive workspace.

The backtest uses spread values at expiration, not historical option quotes.

The page also paper trades silently: on the first market-hours scan of each day it records a Balanced spread for the five top-scoring stocks in the artifact's `db` (`paper` collection, owner only). Nothing is shown until a trade has expired and settled. No orders are sent to any broker.
