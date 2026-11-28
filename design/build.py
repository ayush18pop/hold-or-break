"""Build the prototype: inject real launch price paths into prototype.src.html.
Usage: python3 -I build.py <paths.json>
Fee yield per launch = volume x fee tier / pool size (today's), capped at 10% because today's pool size understates launch-week liquidity.
"""
import json, sys, os
here = os.path.dirname(os.path.abspath(__file__))
paths = {p["name"]: p for p in json.load(open(sys.argv[1]))}
PICK = [  # key, pool name, ticker, quote, seed
    ("pump", "PANGEA / ETH", "PANGEA", "ETH", 7),
    ("close", "AXIS / USDC 0.05%", "AXIS", "USDC", 11),
    ("calm", "vAPI / ETH", "vAPI", "ETH", 3),
]
data = {}
read = json.load(open(os.path.join(here, "..", "backtest", "read_table.json")))  # from backtest/read_table.py
for key, name, tick, quote, seed in PICK:
    p = paths[name]
    o = p["ohlcv"]; t0 = o[0][0]; byh = {round((x[0] - t0) / 3600): x for x in o}
    closes, vols, last = [], [], o[0][4]
    for h in range(169):
        x = byh.get(h)
        if x: last = x[4]
        closes.append(round(last, 12)); vols.append(round(x[5], 2) if x else 0)
    data[key] = dict(ticker=tick, quote=quote, closes=closes, vols=vols, fTotal=round(min(p["fee"], 0.10), 4), seed=seed, created=p["created"][:10], pool=p["addr"])
for name in ("prototype", "prototype-v6"):
    sp = os.path.join(here, name + ".src.html")
    if not os.path.exists(sp): continue
    src = open(sp).read().replace("__DATA__", json.dumps(data, separators=(",", ":"))).replace("__READ__", json.dumps(read, separators=(",", ":")))
    open(os.path.join(here, name + ".html"), "w").write(src)
    open(os.path.join(here, name + ".local.html"), "w").write('<!doctype html>\n<html lang="en">\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n' + src)
json.dump(data, open(os.path.join(here, "launch-paths.json"), "w"))
for k, d in data.items():
    print(k, d["ticker"], "end", round(d["closes"][-1] / d["closes"][0], 2), "fee", d["fTotal"])
