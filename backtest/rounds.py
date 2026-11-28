"""Round-length backtest for Hold or Break v6.
For each real launch path (hourly, first 168 h) and a round length L:
- band per round from that round's fee yield (week fee yield split by hourly volume)
- settle on the average of the final W hours vs the round's opening price
- 'dead time': share of the round after the live verdict last flipped
- 'locked Break bet': a Break bet placed at a random hour while the price is inside the band
Usage: python3 -I rounds.py ../design/raw-paths.json
"""
import json, sys, math, statistics as st
IL = lambda r: 2 * math.sqrt(r) / (1 + r) - 1
def band(f):
    a = 1 - f
    if a >= 1: return (1, 1)
    s = math.sqrt(1 - a * a); return (((1 - s) / a) ** 2, ((1 + s) / a) ** 2)
paths = json.load(open(sys.argv[1]))
def series(p):
    o = p["ohlcv"]; t0 = o[0][0]; byh = {round((x[0] - t0) / 3600): x for x in o}
    c, v, last = [], [], o[0][4]
    for h in range(169):
        x = byh.get(h)
        if x: last = x[4]
        c.append(last); v.append(x[5] if x else 0)
    return c, v
for L, W in [(168, 6), (24, 2), (12, 1), (6, 1)]:
    rounds = brk = 0; dead = []; bets = wins = 0; perday = {}
    for p in paths:
        c, v = series(p); fee = min(p["fee"], 0.10); V = sum(v) or 1
        for s in range(0, 168 - L + 1, L):
            p0 = c[s]; e = s + L
            def state(h):  # inside band at hour h (spot, fees so far this round)
                f = fee * sum(v[s:h + 1]) / V; lo, hi = band(f); r = c[h] / p0; return lo <= r <= hi
            f = fee * sum(v[s:e]) / V; lo, hi = band(f)
            avg = math.exp(sum(math.log(c[h] / p0) for h in range(e - W, e)) / W)
            broke = not (lo <= avg <= hi)
            rounds += 1; brk += broke; perday.setdefault(s // 24 + 1, []).append(broke)
            verdict = [not state(h) for h in range(s, e)]  # True = Break if it ended now
            last = max([i for i in range(1, L) if verdict[i] != verdict[i - 1]], default=0)
            dead.append(1 - last / L)
            for h in range(s, e - W):  # Break bets allowed only while inside the band
                if state(h): bets += 1; wins += broke
    pd = " ".join(f"d{d}:{sum(x)}/{len(x)}" for d, x in sorted(perday.items()))
    print(f"L={L:>3}h W={W}h rounds={rounds} broke={brk/rounds:.0%} median dead={st.median(dead):.0%} "
          f"inside-only Break bets win={wins/max(bets,1):.0%}  {pd}")
