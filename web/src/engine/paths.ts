/* Today's price path for every pool on the home page, read straight from the chain (no backend change):
   the PoolManager's Swap logs give the tick after each swap, hook.getDay gives the day's open tick and half-width.
   One batched eth_getLogs covers every pool; later calls only read the new blocks. */
import type { ChainConfig } from './chain';
import { configForPool, rpc } from './launch';

const SWAP = '0x40e9cecb9f5f1f1c5b9c97dec2917b7ee92e57ba5563708daca94dd84ad7112f';
const GET_DAY = '0xfce4b751';
const WINDOW = 900; // this RPC refuses eth_getLogs ranges over 1,000 blocks
const BACK = 8; // windows read on the first call: about 7,200 blocks of history

export type DayPath = { day: number; pts: [number, number][]; lo: number; hi: number };

type Pool = { sign: number; start: number; hour: number; day: number; open: number; hw: number; ticks: [number, number][] };
const pools = new Map<string, Pool>();
let cursor = 0;

const w32 = (v: string | number) => (typeof v === 'string' ? v.replace(/^0x/, '').padStart(64, '0') : BigInt.asUintN(256, BigInt(v)).toString(16).padStart(64, '0'));
const words = (h: string) => { h = (h || '0x').replace(/^0x/, ''); const o: bigint[] = []; for (let i = 0; i + 64 <= h.length; i += 64) o.push(BigInt('0x' + h.slice(i, i + 64))); return o; };
const i256 = (x: bigint) => Number(BigInt.asIntN(256, x));

async function pool(cfg: ChainConfig, id: string): Promise<Pool> {
  const key = id.toLowerCase();
  let p = pools.get(key);
  if (!p) {
    const c = await configForPool(cfg, id as `0x${string}`);
    p = { sign: c.sign, start: c.start, hour: c.hour, day: -1, open: 0, hw: 0, ticks: [] };
    pools.set(key, p);
  }
  return p;
}

/** Today's path for each pool, as [hour of day, price ÷ today's open] every 15 minutes up to now, with today's band.
 *  `day` and `hod` come from the game server's read of chain time (a local fork's clock is not the wall clock). */
export async function dayPaths(cfg: ChainConfig, items: { id: string; day: number; hod: number }[]): Promise<Record<string, DayPath>> {
  const url = cfg.rpc;
  if (!url || !items.length) return {};
  const ids = items.map(i => i.id);
  const at = new Map(items.map(i => [i.id, i]));
  const ps = await Promise.all(ids.map(id => pool(cfg, id).then(p => [id, p] as const)));
  const latest = parseInt(await rpc(url, 'eth_blockNumber', []), 16);
  const origin = Number(cfg.dep.block || 0);

  // today's open and band, read again when a pool's day changes
  await Promise.all(ps.map(async ([id, p]) => {
    const d = Math.min(6, Math.max(0, at.get(id)!.day));
    if (d === p.day) return;
    const x = words(await rpc(url, 'eth_call', [{ to: cfg.dep.hook, data: GET_DAY + w32(id) + w32(d) }, 'latest']) as string);
    if (x[0] !== 1n) return; // the day hasn't opened on chain yet
    p.day = d; p.open = i256(x[3]); p.hw = i256(x[4]);
  }));

  // the swaps since the last read (first read: the last few windows)
  const from = cursor ? cursor + 1 : Math.max(origin, latest - WINDOW * BACK);
  const topics = [SWAP, ids.map(id => id.toLowerCase())];
  for (let a = from; a <= latest; a += WINDOW) {
    const b = Math.min(latest, a + WINDOW - 1);
    const logs = await rpc(url, 'eth_getLogs', [{ address: cfg.dep.poolManager, topics, fromBlock: '0x' + a.toString(16), toBlock: '0x' + b.toString(16) }]) as { topics: string[]; data: string; blockNumber: string; blockTimestamp?: string }[];
    const need = [...new Set(logs.filter(l => !l.blockTimestamp).map(l => l.blockNumber))].slice(0, 200);
    const times: Record<string, number> = {};
    await Promise.all(need.map(async n => { const blk = await rpc(url, 'eth_getBlockByNumber', [n, false]) as { timestamp: string }; times[n] = parseInt(blk.timestamp, 16); }));
    for (const l of logs) {
      const p = pools.get(l.topics[1].toLowerCase());
      const ts = l.blockTimestamp ? parseInt(l.blockTimestamp, 16) : times[l.blockNumber];
      if (p && ts) p.ticks.push([ts, i256(words(l.data)[4])]); // Swap data: amount0, amount1, sqrtPriceX96, liquidity, tick, fee
    }
  }
  cursor = latest;

  const out: Record<string, DayPath> = {};
  for (const [id, p] of ps) {
    if (p.day < 0) continue;
    const t0 = p.start + p.day * 24 * p.hour;
    p.ticks = p.ticks.filter(([ts]) => ts >= t0).sort((a, b) => a[0] - b[0]);
    const hNow = Math.min(24, Math.max(0, at.get(id)!.hod)), move = (tick: number) => 1.0001 ** (p.sign * (tick - p.open));
    const pts: [number, number][] = [[0, 1]];
    let k = 0, last = 1;
    for (let h = 0.25; h <= hNow + 1e-9; h += 0.25) {
      while (k < p.ticks.length && (p.ticks[k][0] - t0) / p.hour <= h) { last = move(p.ticks[k][1]); k++; }
      pts.push([h, last]);
    }
    while (k < p.ticks.length) { last = move(p.ticks[k][1]); k++; }
    if (hNow > pts[pts.length - 1][0]) pts.push([hNow, last]);
    out[id] = { day: p.day, pts, lo: 1.0001 ** -p.hw, hi: 1.0001 ** p.hw };
  }
  return out;
}
