"""Does the 5-check score help an in-the-money call debit spread?

Input: CSV with columns date,symbol,open,high,low,close (split-adjusted, NOT dividend-adjusted).
Usage: python backtest.py prices.csv

No historical option quotes are used. Instead we measure what each spread was worth at
expiration, as a fraction of its width. That average is the most you could pay and break
even, so fair_roi = 1/avg_value - 1 can be compared with the ROI the strategy advertises.

Assumptions: signal at the close, entry at the NEXT close; long strike 2% of spot below the
short strike; held to expiration; no costs. The 4-hour RSI pullback is approximated with a
daily RSI(7) below 40 while price is above its 100-day average. ATR is 14 vs 50 days.
RSI and ATR use simple averages so that massive_sql.py can reproduce them in SQLite.
"""
import sys
import numpy as np
import pandas as pd

STYLES = {  # cushion to short strike, trading days held, advertised ROI (mid), advertised win rate
    "Conservative": (0.075, 24, 0.125, 0.90),
    "Balanced": (0.0375, 17, 0.25, 0.80),
    "Aggressive": (0.02, 10, 0.425, 0.70),
}
WIDTH = 0.02
CHECKS = ["short_trend", "long_trend", "weekly", "snapback", "stabilizing"]


def avg(x, n):
    return x.rolling(n).mean()


def rsi(c, n):
    d = c.diff()
    up, dn = avg(d.clip(lower=0), n), avg(-d.clip(upper=0), n)
    return 100 * up / (up + dn)


def signals(o, h, l, c):
    pc = c.shift()
    tr = pd.DataFrame(np.maximum(h - l, np.maximum((h - pc).abs(), (l - pc).abs())),
                      index=c.index, columns=c.columns)
    s20, s100 = c.rolling(20).mean(), c.rolling(100).mean()
    wk = c.index.to_period("W")
    last_week = c.groupby(wk).last().shift().reindex(wk)
    last_week.index = c.index
    a14, a50 = avg(tr, 14), avg(tr, 50)
    s = {"short_trend": c > s20, "long_trend": c > s100, "weekly": c > last_week,
         "snapback": (rsi(c, 7) < 40) & (c > s100), "stabilizing": a14 < a50}
    valid = s100.notna() & a50.notna() & last_week.notna()
    vol = np.log(c).diff().rolling(20).std() * np.sqrt(252)
    return s, valid, vol


def trades(px, step=5):
    w = {k: px.pivot_table(index="date", columns="symbol", values=k) for k in ["open", "high", "low", "close"]}
    c = w["close"]
    s, valid, vol = signals(w["open"], w["high"], w["low"], c)
    score = sum(s[k].astype(int) for k in CHECKS)
    entry = c.shift(-1)
    pick = np.zeros(len(c), bool)
    pick[::step] = True
    out = []
    for name, (cush, hold, _, _) in STYLES.items():
        r = c.shift(-1 - hold) / entry
        ok = (valid & r.notna() & vol.notna()).to_numpy() & pick[:, None]
        i, j = np.where(ok)
        d = pd.DataFrame({"style": name, "date": c.index[i], "symbol": c.columns[j],
                          "ret": r.to_numpy()[i, j], "vol": vol.to_numpy()[i, j],
                          "score": score.to_numpy()[i, j]})
        for k in CHECKS:
            d[k] = s[k].to_numpy()[i, j]
        short = 1 - cush
        d["value"] = ((d.ret - (short - WIDTH)) / WIDTH).clip(0, 1)
        d["win"] = d.ret >= short
        d["max_loss"] = d.ret <= short - WIDTH
        out.append(d)
    return pd.concat(out, ignore_index=True)


def excess(d, mask):
    """Same-day, same-volatility-tercile excess value; t-stat over 5-week blocks of dates."""
    g = [d.date, d.date.map(lambda x: 0) + d.groupby("date").vol.rank(pct=True).mul(2.999).astype(int)]
    e = (d.value - d.groupby(g).value.transform("mean"))[mask]
    by = e.groupby(d.date[mask]).mean()
    blocks = by.groupby(np.arange(len(by)) // 5).mean()
    return e.mean(), blocks.mean() / (blocks.std() / np.sqrt(len(blocks))) if len(blocks) > 2 else np.nan


def report(t):
    rows = []
    for name, (_, _, roi, target) in STYLES.items():
        d = t[t["style"] == name]
        groups = {"All stocks": pd.Series(True, d.index)}
        groups |= {f"Score {k}": d.score == k for k in range(6)}
        groups["Score 4+"] = d.score >= 4
        groups |= {k: d[k] for k in CHECKS}
        for g, m in groups.items():
            if m.sum() < 30:
                continue
            x = d[m]
            ex, ts = excess(d, m)
            v = x.value.mean()
            rows.append(dict(style=name, group=g, n=len(x), win=x.win.mean(), max_loss=x.max_loss.mean(),
                             avg_value=v, fair_roi=1 / v - 1, ev_at_advertised_roi=v * (1 + roi) - 1,
                             vol=x.vol.mean(), excess_vs_peers=ex, t=ts, target=target))
    return pd.DataFrame(rows)


def yearly(t):
    a = t.assign(year=t.date.dt.year)
    roi = a["style"].map({k: v[2] for k, v in STYLES.items()})
    a["pnl"] = a.value * (1 + roi) - 1
    return (a.groupby(["year", "style"]).pnl.mean().unstack(),
            a[a.score >= 4].groupby(["year", "style"]).pnl.mean().unstack())


if __name__ == "__main__":
    px = pd.read_csv(sys.argv[1], parse_dates=["date"]).rename(columns={"Name": "symbol"})
    t = trades(px)
    pd.set_option("display.width", 200, "display.max_rows", 200, "display.max_columns", 30)
    print(px.symbol.nunique(), "symbols", px.date.min().date(), px.date.max().date())
    print(report(t).round(3).to_string())
    for y in yearly(t):
        print(y.round(3).to_string())
