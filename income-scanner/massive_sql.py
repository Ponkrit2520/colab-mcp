"""Builds the SQLite query that reruns backtest.py's logic inside a Massive workspace.

Usage: python massive_sql.py {pattern|year|blocks} TICKER...   (tables are named p_<ticker>)
"""
import sys
# META was another security before 2022-06-09; T had a spin-off on 2022-04-11.
START = {"META": 1654660800000, "T": 1649635200000}


def query(kind, tickers, src=None):
    u = src or " UNION ALL ".join(f"SELECT ticker s,t,h,l,c FROM p_{x.lower()} WHERE t>={START.get(x, 0)}" for x in tickers)
    tail = {
        "pattern": "SELECT style,a||b||w||d||v k,count(*) n,sum(win) win,sum(ml) ml,round(sum(val),3) val FROM z GROUP BY 1,2",
        "year": "SELECT style,yr,a+b+w+d+v>=4 hi,count(*) n,sum(win) win,round(sum(val),3) val FROM z GROUP BY 1,2,3",
        "blocks": "SELECT style,count(*) blocks,round(avg(e),5) diff,round(avg(e)/sqrt((avg(e*e)-avg(e)*avg(e))/(count(*)-1)),2) t FROM ("
                  "SELECT style,g/25 b,avg(e) e FROM (SELECT style,g,avg(CASE WHEN a+b+w+d+v>=4 THEN val END)-avg(val) e FROM z GROUP BY 1,2) WHERE e IS NOT NULL GROUP BY 1,2) GROUP BY 1",
    }[kind]
    return f"""WITH u AS ({u}),
p AS (SELECT *,dense_rank() OVER (ORDER BY t)-1 g,row_number() OVER (PARTITION BY s ORDER BY t) i,
 lag(c) OVER (PARTITION BY s ORDER BY t) pc,CAST((t/86400000+3)/7 AS INT) wk FROM u),
lw AS (SELECT s,wk,lag(c) OVER (PARTITION BY s ORDER BY wk) lwc FROM (SELECT s,wk,c,row_number() OVER (PARTITION BY s,wk ORDER BY t DESC) r FROM p) WHERE r=1),
q AS (SELECT p.*,lwc,avg(c) OVER (w ROWS 19 PRECEDING) s20,avg(c) OVER (w ROWS 99 PRECEDING) s100,
 avg(max(h-l,abs(h-pc),abs(l-pc))) OVER (w ROWS 13 PRECEDING) a14,avg(max(h-l,abs(h-pc),abs(l-pc))) OVER (w ROWS 49 PRECEDING) a50,
 avg(max(c-pc,0)) OVER (w ROWS 6 PRECEDING) up,avg(max(pc-c,0)) OVER (w ROWS 6 PRECEDING) dn,
 lead(c,1) OVER w en,lead(c,25) OVER w x24,lead(c,18) OVER w x17,lead(c,11) OVER w x10
 FROM p JOIN lw USING (s,wk) WINDOW w AS (PARTITION BY s ORDER BY t)),
k AS (SELECT s,t,g,strftime('%Y',t/1000,'unixepoch') yr,c>s20 a,c>s100 b,c>lwc w,(up<0.4*(up+dn) AND c>s100) d,a14<a50 v,
 x24/en r1,x17/en r2,x10/en r3 FROM q WHERE i>=100 AND g%5=0),
r AS (SELECT *,'Conservative' style,r1 r,0.925 k FROM k UNION ALL SELECT *,'Balanced',r2,0.9625 FROM k UNION ALL SELECT *,'Aggressive',r3,0.98 FROM k),
z AS (SELECT *,r>=k win,r<=k-0.02 ml,min(1,max(0,(r-k+0.02)/0.02)) val FROM r WHERE r IS NOT NULL)
{tail} ORDER BY 1,2"""


if __name__ == "__main__":
    print(query(sys.argv[1], sys.argv[2:]))
