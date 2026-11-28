"""The Read table: for each moment of a day, match on what a trader can see, and count how often days like that broke.
Signals (same rules as rounds_v6.py):
  yesterday: 'launch' (day 1), 'broke', 'held'
  awake now: price is past halfway to an edge, OR the hourly moves so far add up to a quarter of the band width or more
  outside: the price is outside the band at that hour (bets paused), any yesterday
  window: 00-06, 06-12, 12-18 (bets close at 18:00)
A day counts once per cell if it was in that state, inside the band, at any hour of that window.
Usage: python3 -I read_table.py <launches.json>   -> prints the table and writes read_table.json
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
data = json.load(open(sys.argv[1])); cells = {}; days = 0
for p in data:
    o = p.get("ohlcv") or []; R = float(p.get("reserve_usd") or 0)
    if len(o) < 48 or R < 10_000: continue
    if sorted(o)[-1][0] < sorted(o)[0][0] + 6 * 86400: continue
    c, v = hourly(p)
    if sum(v) < 50_000 or min(c) <= 0: continue
    m = re.search(r"([\d.]+)%", p["name"]); rate = float(m.group(1)) / 100 if m else 0.003
    prev = None
    for d in range(7):
        s, e = d * 24, d * 24 + 24; p0 = c[s]; days += 1
        f = DAY1 if d == 0 else max(FLOOR, min(sum(v[s - 24:s]) * rate / R, 0.2))
        lo, hi = band(f); llo, lhi = math.log(lo), math.log(hi)
        avg = math.exp(sum(math.log(c[h] / p0) for h in range(e - W, e)) / W)
        broke = not lo <= avg <= hi
        y = 'launch' if d == 0 else ('broke' if prev else 'held')
        seen = set()
        for L in range(0, 18):
            now = math.log(c[s + L] / p0)
            if not llo <= now <= lhi:
                seen.add((L // 6, 'out', None)); continue
            edge = max(now / lhi, now / llo)
            swing = sum(abs(math.log(c[h + 1] / c[h])) for h in range(s, s + L)) / (lhi - llo)
            awake = edge >= .5 or swing >= .25
            seen.add((L // 6, y, awake))
        for k in seen:
            a = cells.setdefault(k, [0, 0]); a[0] += broke; a[1] += 1
        prev = broke
print(f"{days} days")
out = {}
for w in range(3):
    for y in ('launch', 'broke', 'held'):
        for aw in (True, False):
            b, n = cells.get((w, y, aw), [0, 0])
            print(f"  {['00-06','06-12','12-18'][w]} yesterday {y:<6} {'awake' if aw else 'calm '}  broke {b:>2}/{n:<3} {b/n if n else 0:>4.0%}")
            out[f"{w}|{y}|{int(aw)}"] = [b, n]
    b, n = cells.get((w, 'out', None), [0, 0]); out[f"{w}|out"] = [b, n]
    print(f"  {['00-06','06-12','12-18'][w]} outside the band now      broke {b:>2}/{n:<3} {b/n if n else 0:>4.0%}")
json.dump(out, open("read_table.json", "w"))
