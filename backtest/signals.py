"""What can a trader see before 18:00 that predicts a Break day? Same rules as rounds_v6.py.
For every day where the price is inside the band at the look hour, bucket the day by a signal
and print the share of those days that broke. Usage: python3 -I signals.py <launches.json> [look_hour]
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
L = int(sys.argv[2]) if len(sys.argv) > 2 else 12
data = json.load(open(sys.argv[1])); rows = []
for p in data:
    o = p.get("ohlcv") or []; R = float(p.get("reserve_usd") or 0)
    if len(o) < 48 or R < 10_000: continue
    if sorted(o)[-1][0] < sorted(o)[0][0] + 6 * 86400: continue
    c, v = hourly(p)
    if sum(v) < 50_000 or min(c) <= 0: continue
    m = re.search(r"([\d.]+)%", p["name"]); rate = float(m.group(1)) / 100 if m else 0.003
    prev = None
    for d in range(7):
        s, e = d * 24, d * 24 + 24; p0 = c[s]
        f = DAY1 if d == 0 else max(FLOOR, min(sum(v[s - 24:s]) * rate / R, 0.2))
        lo, hi = band(f); llo, lhi = math.log(lo), math.log(hi)
        avg = math.exp(sum(math.log(c[h] / p0) for h in range(e - W, e)) / W)
        broke = not lo <= avg <= hi
        now = math.log(c[s + L] / p0)
        inside = llo <= now <= lhi
        # how much of the band the price has already used: max excursion toward an edge, as a share of that edge
        used = max(max(math.log(c[h] / p0) / lhi for h in range(s, s + L + 1)), max(math.log(c[h] / p0) / llo for h in range(s, s + L + 1)))
        edge = max(now / lhi, now / llo)  # where it sits right now, 0 = open, 1 = on the edge
        # morning swings: hourly log moves, summed
        swing = sum(abs(math.log(c[h + 1] / c[h])) for h in range(s, s + L)) / (lhi - llo)
        vol_vs_y = (sum(v[s:s + L]) / max(sum(v[s - 24:s - 24 + L]), 1)) if d else None
        row = dict(d=d, broke=broke, inside=inside, used=used, edge=edge, swing=swing, vy=vol_vs_y, prev=prev)
        rows.append(row); prev = broke
I = [r for r in rows if r["inside"]]
base = sum(r["broke"] for r in I) / len(I)
print(f"look hour {L:02d}:00. days inside the band then: {len(I)}, broke later: {sum(r['broke'] for r in I)} = {base:.0%}")
def show(name, key, cuts):
    print(f"\n{name}")
    for lo_, hi_, lab in cuts:
        g = [r for r in I if r[key] is not None and lo_ <= r[key] < hi_]
        if g: print(f"  {lab:<28} broke {sum(r['broke'] for r in g):>3}/{len(g):<4} = {sum(r['broke'] for r in g)/len(g):>4.0%}")
show("Where the price sits now (share of the way to the nearest edge)", "edge", [(-9, .25, "near the open (<25%)"), (.25, .5, "25-50%"), (.5, .75, "50-75%"), (.75, 1.01, "close to the edge (>75%)")])
show("Furthest it has been today (share of the edge)", "used", [(-9, .5, "<50%"), (.5, .8, "50-80%"), (.8, 9, ">80% (touched or nearly)")])
show("How choppy the morning was (total hourly moves / band width)", "swing", [(0, .25, "calm"), (.25, .5, "some"), (.5, 1, "choppy"), (1, 99, "very choppy")])
show("Volume so far vs yesterday same hours", "vy", [(0, .5, "under half"), (.5, 1.5, "about the same"), (1.5, 1e9, "1.5x or more")])
print("\nDay of the week"); [print(f"  day {k+1}: broke {sum(r['broke'] for r in I if r['d']==k)}/{sum(1 for r in I if r['d']==k)}") for k in range(7)]
print("\nYesterday"); [print(f"  yesterday {'broke' if k else 'held '}: broke {sum(r['broke'] for r in I if r['prev']==k)}/{sum(1 for r in I if r['prev']==k)}") for k in (True, False)]
both = [r for r in I if r["edge"] >= .5 and r["swing"] >= .5]
print(f"\nCombined: past halfway to an edge AND a choppy morning: broke {sum(r['broke'] for r in both)}/{len(both)}")
quiet = [r for r in I if r["edge"] < .25 and r["swing"] < .25]
print(f"Combined: near the open AND a calm morning: broke {sum(r['broke'] for r in quiet)}/{len(quiet)}")
