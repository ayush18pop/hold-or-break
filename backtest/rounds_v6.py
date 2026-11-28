"""Hold or Break v6 rules, tested on real launch weeks (hourly candles from fetch.py).
Rules: 7 daily rounds. Today's band is fixed at 00:00 from YESTERDAY's fee yield (floor 0.5%,
day 1 uses 2%). Bets only while the price is inside the band. Bets close at 18:00.
The day settles on the average price of its final 6 hours vs the day's opening price.
Fee yield per day = day's volume x fee tier / pool size today (rough, as in analyze.py).
Usage: python3 -I rounds_v6.py <launches.json>
"""
import json, sys, math, re
FLOOR, DAY1, W = 0.005, 0.02, 6
def band(f):
    a = 1 - f; s = math.sqrt(1 - a * a); return (((1 - s) / a) ** 2, ((1 + s) / a) ** 2)
def hourly(p):
    o = sorted(p["ohlcv"]); t0 = o[0][0]; byh = {round((x[0] - t0) / 3600): x for x in o}; c, v, last = [], [], o[0][4]
    for h in range(169):
        x = byh.get(h)
        if x: last = x[4]
        c.append(last); v.append(x[5] if x else 0)
    return c, v
data = json.load(open(sys.argv[1])); rows = []
for p in data:
    o = p.get("ohlcv") or []
    if len(o) < 48 or p.get("reserve_usd", 0) < 10_000: continue
    if sorted(o)[-1][0] < sorted(o)[0][0] + 6 * 86400: continue
    c, v = hourly(p)
    if sum(v) < 50_000 or min(c) <= 0: continue
    m = re.search(r"([\d.]+)%", p["name"]); rate = float(m.group(1)) / 100 if m else 0.003
    days = []
    for d in range(7):
        s, e = d * 24, d * 24 + 24; p0 = c[s]
        f = DAY1 if d == 0 else max(FLOOR, min(sum(v[s - 24:s]) * rate / p["reserve_usd"], 0.2))
        lo, hi = band(f)
        avg = math.exp(sum(math.log(c[h] / p0) for h in range(e - W, e)) / W)
        ins = [lo <= c[h] / p0 <= hi for h in range(s, s + 18)]
        days.append(dict(broke=not lo <= avg <= hi, up=avg > hi, ins=ins, lo=lo, hi=hi))
    rows.append((p["name"], days))
D = [d for _, ds in rows for d in ds]; n = len(D); b = sum(d["broke"] for d in D)
inside = [(d["broke"]) for d in D for i in d["ins"] if i]; outside = [(d["broke"]) for d in D for i in d["ins"] if not i]
print(f"launches {len(rows)}, rounds {n}, broke {b} = {b/n:.0%} (up {sum(d['up'] for d in D)}, down {sum(d['broke'] and not d['up'] for d in D)})")
print("broke per day:", " ".join(f"d{k+1}:{sum(ds[k]['broke'] for _, ds in rows)}/{len(rows)}" for k in range(7)))
print(f"Break bet placed while INSIDE wins {sum(inside)/len(inside):.0%}  (n={len(inside)} bet-hours)")
print(f"Break bet placed while OUTSIDE wins {sum(outside)/max(len(outside),1):.0%}  (n={len(outside)})  <- why bets are suspended outside")
print(f"market open {len(inside)/(len(inside)+len(outside)):.0%} of betting hours; launches with at least one break day {sum(any(d['broke'] for d in ds) for _, ds in rows)}/{len(rows)}")
print(f"median band width: {sorted(d['hi'] for d in D)[n//2]:.2f}x / {sorted(d['lo'] for d in D)[n//2]:.2f}x")
print("strip per launch (H/B):"); [print(" ", nm[:22].ljust(22), "".join("B" if d["broke"] else "." for d in ds)) for nm, ds in rows]
