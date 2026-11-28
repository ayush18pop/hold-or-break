"""Hold-or-Break backtest on real Base launch weeks.
Hold wins if a full-range LP beat simply holding over the first 7 days: IL + fee yield >= 0.
"""
import json, sys, math, re, statistics as st

data = json.load(open(sys.argv[1]))
TAX = float(sys.argv[2]) if len(sys.argv) > 2 else 0.05   # assumed average extra launch-day fee
WEEK, TWAP_H = 7 * 86400, 6 * 3600

rows = []
for p in data:
    c = p.get("ohlcv") or []
    if len(c) < 48 or p["reserve_usd"] < 10_000: continue
    t0 = c[0][0]
    win = [x for x in c if t0 <= x[0] <= t0 + WEEK]
    if not win or win[-1][0] < t0 + WEEK - 86400: continue          # need data near the end of the week
    p0 = win[0][4]
    tail = [x[4] for x in win if x[0] >= t0 + WEEK - TWAP_H] or [win[-1][4]]
    pend = sum(tail) / len(tail)
    if p0 <= 0 or pend <= 0: continue
    r = pend / p0
    il = 2 * math.sqrt(r) / (1 + r) - 1
    m = re.search(r"([\d.]+)%", p["name"])
    rate = float(m.group(1)) / 100 if m else 0.003
    vol7 = sum(x[5] for x in win)
    vol1 = sum(x[5] for x in win if x[0] < t0 + 86400)
    if vol7 < 50_000: continue
    tvl = p["reserve_usd"]
    fee = min(vol7 * rate / tvl, 0.5)
    rows.append(dict(name=p["name"], r=r, il=il, fee=fee, net=il + fee, tax=vol1 * TAX / tvl, created=p["created"][:10]))

n = len(rows)
broke = [x for x in rows if x["net"] < 0]
broke_nofee = [x for x in rows if x["il"] < -1e-9]
print(f"launches analysed: {n}")
print(f"BREAK (LPs lost vs holding, with fees): {len(broke)}/{n} = {len(broke)/n:.0%}")
print(f"median LP loss vs holding in broken launches: {st.median([x['net'] for x in broke]):.1%}" if broke else "")
print(f"median price move in week 1 (end/start): {st.median([x['r'] for x in rows]):.2f}x")
print(f"share that dropped >50%: {sum(x['r']<0.5 for x in rows)/n:.0%}, rose >2x: {sum(x['r']>2 for x in rows)/n:.0%}")
lost = sum(-x["net"] for x in broke)                      # total LP shortfall per $1 of liquidity, summed
pot = sum(x["tax"] for x in rows)                         # Hold pot from a {TAX:.0%} day-1 tax, per $1 liquidity
pot_broke = sum(x["tax"] for x in broke)
print(f"day-1 tax at {TAX:.0%}: median Hold pot = ${st.median([x['tax'] for x in rows])*1000:.0f} per $1k of liquidity")
print(f"in broken launches the pot covers {pot_broke/lost:.0%} of LP losses (aggregate)")
print(f"median per-launch cover: {st.median([min(x['tax']/-x['net'],9) for x in broke]):.0%}" if broke else "")
json.dump(rows, open(sys.argv[1].replace(".json", "_results.json"), "w"), indent=1)
