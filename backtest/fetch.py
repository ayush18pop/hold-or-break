"""Fetch first-week hourly candles for new-token Uniswap pools on Base (GeckoTerminal public API)."""
import json, time, sys, os, urllib.request, urllib.error
from datetime import datetime, timezone

OUT = sys.argv[1]
API = "https://api.geckoterminal.com/api/v2"
MAJORS = {"WETH","ETH","USDC","USDT","DAI","CBBTC","CBETH","WSTETH","EURC","USDS","USDBC","WBTC","AERO","VIRTUAL","ZORA","DEGEN","BRETT","TOSHI","USD₮0","USDE","SUSDE","EZETH","RETH","WEETH","TBTC","LBTC","GHO","CRVUSD"}
START = datetime(2026, 3, 1, tzinfo=timezone.utc)
END = datetime(2026, 11, 14, tzinfo=timezone.utc)

def get(path):
    for attempt in range(6):
        try:
            req = urllib.request.Request(API + path, headers={"Accept": "application/json", "User-Agent": "research-script"})
            with urllib.request.urlopen(req, timeout=30) as r:
                time.sleep(2.6)
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(15 * (attempt + 1)); continue
            if e.code in (401, 403, 404):
                return None
            raise
        except Exception:
            time.sleep(5)
    return None

pools = []
for dex in ["uniswap-v4-base", "uniswap-v3-base"]:
    for page in range(1, 11):
        d = get(f"/networks/base/dexes/{dex}/pools?page={page}")
        if not d or not d.get("data"): break
        for p in d["data"]:
            a = p["attributes"]
            created = datetime.fromisoformat(a["pool_created_at"].replace("Z", "+00:00"))
            name = a["name"]
            base_sym = name.split(" / ")[0].strip().upper()
            if base_sym in MAJORS: continue
            if not (START <= created <= END): continue
            pools.append({"dex": dex, "address": a["address"], "name": name, "created": a["pool_created_at"],
                          "reserve_usd": float(a.get("reserve_in_usd") or 0)})
print("candidate pools:", len(pools), file=sys.stderr)

done = []
for p in pools:
    created = datetime.fromisoformat(p["created"].replace("Z", "+00:00"))
    before = int(created.timestamp()) + 8 * 86400
    d = get(f"/networks/base/pools/{p['address']}/ohlcv/hour?aggregate=1&before_timestamp={before}&limit=200&currency=usd&token=base")
    if not d: continue
    rows = d["data"]["attributes"]["ohlcv_list"]
    p["ohlcv"] = sorted(rows)
    done.append(p)
    print(len(done), p["name"], len(rows), file=sys.stderr)

json.dump(done, open(OUT, "w"))
print("saved", len(done), file=sys.stderr)
