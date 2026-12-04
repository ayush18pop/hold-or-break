/* Launch a coin on the contracts already deployed. No new Solidity.
   The wallet deploys one FaucetToken (the compiled bytecode), mints the token side, initialises a v4 pool
   with the existing hook (that starts the week), adds full-range liquidity through the existing router,
   and calls market.register. The keeper does not move this coin's price. */
import {
  decodeFunctionResult, encodeAbiParameters, encodeDeployData, encodeFunctionData, getContractAddress, keccak256, pad, parseAbi, toBytes,
} from 'viem';
import type { ChainConfig } from './chain';
import faucet from '@/data/FaucetToken.json';

const FAUCET = parseAbi([
  'constructor(string name_, string symbol_, uint8 decimals_, uint256 cap_)',
  'function mint(address to, uint256 amount)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function symbol() view returns (string)',
  'function balanceOf(address) view returns (uint256)',
]);
const HOOK = parseAbi([
  'function clocks(bytes32) view returns (uint64 start, uint64 tLast, int64 cum, uint8 next, uint64 blockNumber, int24 blockTick)',
  'function dayLength() view returns (uint32)',
  'function getDay(bytes32 id, uint8 d) view returns ((bool opened, bool hasClose, bool hasEnd, int24 openTick, int24 halfWidth, uint160 openSqrtPriceX96, int64 cumClose, int64 cumEnd, uint256 feeGrowth0X128, uint256 feeGrowth1X128, uint256 feeYield))',
  'function spot(bytes32 id) view returns (uint160 sqrtPriceX96, int24 tick)',
]);
const MARKET = parseAbi([
  'function poolKey(bytes32) view returns ((address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks))',
  'function rounds(bytes32 id, uint8 d) view returns (uint256 hold, uint256 brk, uint256 toWinners, uint256 toLPs, int24 avgTick, bool settled, bool broke)',
  'function register((address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks) key)',
]);
const POOL = parseAbi([
  'function initialize((address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks) key, uint160 sqrtPriceX96) returns (int24)',
]);
const LP = parseAbi([
  'function modifyLiquidity((address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks) key, (int24 tickLower, int24 tickUpper, int256 liquidityDelta, bytes32 salt) params, bytes hookData, bool settleUsingBurn, bool takeClaims) payable returns (int256)',
]);

const REGISTERED = keccak256(toBytes('Registered(bytes32)'));
export const FEE = 3000;
export const TICK_SPACING = 60;
const MIN_TICK = -887220;
const MAX_TICK = 887220;
const CAP = 100_000n * 10n ** 18n; // same public mint cap as the shipped launch tokens
const MINT = 1_000_000n * 10n ** 18n; // the launcher is owner, so this is only the pool's token side
const MAX_U = (1n << 256n) - 1n;
const Q96 = 2n ** 96n;

export type PoolKey = { currency0: `0x${string}`; currency1: `0x${string}`; fee: number; tickSpacing: number; hooks: `0x${string}` };

export type UserMarket = {
  which: string; ticker: string; poolId: string; day: number; hod: number;
  phase: 'open' | 'paused' | 'closed' | 'over';
  move?: number; weekMove?: number; inside?: boolean; chance?: number | null;
  hold?: number; brk?: number; payHold?: number; payBreak?: number;
  closesInHours?: number; settlesInHours?: number; lpsPaid: number;
  results: ('held' | 'broke' | null)[]; priceUSD: number;
};

type Eth = { request(a: { method: string; params?: unknown[] }): Promise<unknown>; isRabby?: boolean; isMetaMask?: boolean; isCoinbaseWallet?: boolean };
const provider = () => (globalThis as { ethereum?: Eth }).ethereum;

export function walletLabel() {
  const e = provider();
  if (!e) return 'Wallet';
  if (e.isRabby) return 'Rabby';
  if (e.isCoinbaseWallet) return 'Coinbase';
  if (e.isMetaMask) return 'MetaMask';
  return 'Browser wallet';
}

export async function rpc(url: string, method: string, params: unknown[]) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const j = await r.json();
  if (j.error) throw new Error(j.error.message || 'The chain refused the read.');
  return j.result;
}

async function call(url: string, to: string, data: `0x${string}`) {
  return rpc(url, 'eth_call', [{ to, data }, 'latest']) as Promise<`0x${string}`>;
}

/** $1 per token. The token has 18 decimals and test USDC has 6, so one token is 1e12 raw units of USDC.
 *  Uniswap's price is currency1/currency0. sqrtPriceX96 = sqrt(that price) × 2^96. */
export function sqrtPrice1USD(launchIs0: boolean) {
  const scale = 10n ** 6n;
  return launchIs0 ? Q96 / scale : Q96 * scale;
}

/** Full-range liquidity at the $1 start.
 *  `usdc` is the test-USDC leg the wallet actually sends (6 decimals). The token leg is the same number of tokens,
 *  because a full-range position at this price splits the value in half and half. L = usdcRaw × 10^6. */
export function liquidityFor(usdc: number) {
  const raw = BigInt(Math.round(usdc * 1e6));
  return raw * 1_000_000n;
}
/** Human amounts deposited at the $1 start: equal value on each side. */
export function depositSides(usdc: number) {
  const n = Math.max(0, usdc);
  return { usdc: n, token: n };
}

export function poolIdOf(key: PoolKey) {
  return keccak256(encodeAbiParameters(
    [{ type: 'address' }, { type: 'address' }, { type: 'uint24' }, { type: 'int24' }, { type: 'address' }],
    [key.currency0, key.currency1, key.fee, key.tickSpacing, key.hooks],
  ));
}

export function stateSlotOf(poolId: `0x${string}`) {
  return keccak256(encodeAbiParameters([{ type: 'bytes32' }, { type: 'uint256' }], [poolId, 6n]));
}

async function send(url: string, from: string, tx: { to?: `0x${string}`; data: `0x${string}` }) {
  const e = provider();
  if (!e) throw Object.assign(new Error('No wallet in this browser. Install Rabby or MetaMask, then come back.'), { code: 'nowallet' });
  let gas: string | undefined;
  try {
    const est = await rpc(url, 'eth_estimateGas', [{ from, ...tx }]) as string;
    gas = '0x' + ((BigInt(est) * 13n) / 10n + 80_000n).toString(16);
  } catch { /* a create can fail estimation; the wallet estimates instead */ }
  let hash: string;
  try {
    hash = await e.request({ method: 'eth_sendTransaction', params: [{ from, ...tx, ...(gas ? { gas } : {}) }] }) as string;
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 4001) throw Object.assign(new Error('You cancelled it in your wallet.'), { code: 4001 });
    throw err;
  }
  for (let i = 0; i < 90; i++) {
    const rc = await rpc(url, 'eth_getTransactionReceipt', [hash]) as { status?: string; contractAddress?: string } | null;
    if (rc) {
      if (rc.status !== '0x1') throw new Error('The transaction reverted.');
      return rc;
    }
    await new Promise(r => setTimeout(r, 1000));
  }
  throw new Error('The transaction is still pending. Check the wallet, then open the coin from Home.');
}

export async function usdcBalance(url: string, usdc: string, who: string) {
  const data = encodeFunctionData({ abi: FAUCET, functionName: 'balanceOf', args: [who as `0x${string}`] });
  const raw = await call(url, usdc, data);
  return Number(decodeFunctionResult({ abi: FAUCET, functionName: 'balanceOf', data: raw })) / 1e6;
}

/** Deploy, initialise, seed both sides, register. Returns the new pool id. */
export async function launchCoin(cfg: ChainConfig, from: string, name: string, symbol: string, usdc: number, onStep?: (s: string) => void) {
  const url = cfg.rpc;
  if (!url) throw new Error('No chain to launch on.');
  const dep = cfg.dep;
  const tokenData = encodeDeployData({
    abi: FAUCET,
    bytecode: faucet.bytecode as `0x${string}`,
    args: [name, symbol, 18, CAP],
  });
  const nonce = BigInt(await rpc(url, 'eth_getTransactionCount', [from, 'pending']));
  const predicted = getContractAddress({ from: from as `0x${string}`, nonce });
  onStep?.(`Deploying ${symbol}`);
  await send(url, from, { data: tokenData });
  const token = predicted;
  const launchIs0 = token.toLowerCase() < dep.usdc.toLowerCase();
  const key: PoolKey = {
    currency0: (launchIs0 ? token : dep.usdc) as `0x${string}`,
    currency1: (launchIs0 ? dep.usdc : token) as `0x${string}`,
    fee: FEE,
    tickSpacing: TICK_SPACING,
    hooks: dep.hook as `0x${string}`,
  };
  const tokenRaw = BigInt(Math.ceil(usdc)) * 10n ** 18n + 10n ** 18n;
  onStep?.(`Minting ${symbol} for the token side`);
  await send(url, from, { to: token, data: encodeFunctionData({ abi: FAUCET, functionName: 'mint', args: [from as `0x${string}`, tokenRaw] }) });
  const approveRouter = encodeFunctionData({ abi: FAUCET, functionName: 'approve', args: [dep.lpRouter as `0x${string}`, MAX_U] });
  onStep?.('Approving test USDC and the new token');
  await send(url, from, { to: dep.usdc as `0x${string}`, data: approveRouter });
  await send(url, from, { to: token, data: approveRouter });
  onStep?.('Opening the pool at $1');
  await send(url, from, {
    to: dep.poolManager as `0x${string}`,
    data: encodeFunctionData({ abi: POOL, functionName: 'initialize', args: [key, sqrtPrice1USD(launchIs0)] }),
  });
  const salt = pad(from as `0x${string}`);
  onStep?.(`Depositing ${usdc} test USDC and ${usdc} ${symbol}`);
  await send(url, from, {
    to: dep.lpRouter as `0x${string}`,
    data: encodeFunctionData({
      abi: LP, functionName: 'modifyLiquidity',
      args: [key, { tickLower: MIN_TICK, tickUpper: MAX_TICK, liquidityDelta: liquidityFor(usdc), salt }, '0x', false, false],
    }),
  });
  onStep?.('Registering the pool');
  await send(url, from, {
    to: dep.market as `0x${string}`,
    data: encodeFunctionData({ abi: MARKET, functionName: 'register', args: [key] }),
  });
  return poolIdOf(key);
}

async function readKey(url: string, market: string, id: `0x${string}`): Promise<PoolKey> {
  const data = encodeFunctionData({ abi: MARKET, functionName: 'poolKey', args: [id] });
  const raw = await call(url, market, data);
  return decodeFunctionResult({ abi: MARKET, functionName: 'poolKey', data: raw }) as PoolKey;
}

/** A ChainConfig for a pool that is not one of the three keeper launches. */
export async function configForPool(base: ChainConfig, poolId: `0x${string}`): Promise<ChainConfig> {
  const url = base.rpc;
  if (!url) throw new Error('No chain.');
  const dep = base.dep;
  const key = await readKey(url, dep.market, poolId);
  if (key.currency0 === '0x0000000000000000000000000000000000000000') throw new Error('Unknown pool.');
  const usdc = dep.usdc.toLowerCase();
  const launch = key.currency0.toLowerCase() === usdc ? key.currency1 : key.currency0;
  const launchIs0 = launch.toLowerCase() === key.currency0.toLowerCase();
  const [clockRaw, dayRaw, symRaw, lenRaw] = await Promise.all([
    call(url, dep.hook, encodeFunctionData({ abi: HOOK, functionName: 'clocks', args: [poolId] })),
    call(url, dep.hook, encodeFunctionData({ abi: HOOK, functionName: 'getDay', args: [poolId, 0] })),
    call(url, launch, encodeFunctionData({ abi: FAUCET, functionName: 'symbol', args: [] })),
    call(url, dep.hook, encodeFunctionData({ abi: HOOK, functionName: 'dayLength', args: [] })),
  ]);
  const clock = decodeFunctionResult({ abi: HOOK, functionName: 'clocks', data: clockRaw });
  const day0 = decodeFunctionResult({ abi: HOOK, functionName: 'getDay', data: dayRaw });
  const symbol = decodeFunctionResult({ abi: FAUCET, functionName: 'symbol', data: symRaw }) as string;
  const dayLen = Number(decodeFunctionResult({ abi: HOOK, functionName: 'dayLength', data: lenRaw }));
  return {
    ...base,
    which: poolId,
    ticker: symbol,
    poolId,
    start: Number(clock[0]),
    hour: dayLen / 24,
    tick0: Number(day0.openTick),
    sign: launchIs0 ? 1 : -1,
    sqrt0: day0.openSqrtPriceX96.toString(),
    usdcIs0: !launchIs0,
    stateSlot: stateSlotOf(poolId),
    path: undefined,
    dep: { ...dep, currency0: key.currency0, currency1: key.currency1, launch },
  };
}

const foundIds = new Set<string>();
let logCursor = 0;
/** Pools registered on the market that the backend's three launches do not already list.
 *  The RPC allows about 1,000 blocks per eth_getLogs, so each call walks a few windows and always includes the latest one. */
export async function userMarkets(base: ChainConfig, known: Set<string>): Promise<UserMarket[]> {
  const url = base.rpc;
  if (!url) return [];
  const latest = parseInt(await rpc(url, 'eth_blockNumber', []), 16);
  const origin = Number(base.dep.block || latest);
  if (!logCursor || logCursor < origin) logCursor = origin;
  const windows: [number, number][] = [];
  let walk = logCursor;
  for (let i = 0; i < 6 && walk < latest; i++) {
    const to = Math.min(latest, walk + 900);
    windows.push([walk, to]);
    walk = to + 1;
  }
  const tail = Math.max(origin, latest - 900);
  if (!windows.some(([a, b]) => a <= tail && b >= latest)) windows.push([tail, latest]);
  let walked = logCursor;
  for (const [from, to] of windows) {
    try {
      const logs = await rpc(url, 'eth_getLogs', [{ address: base.dep.market, topics: [REGISTERED], fromBlock: '0x' + from.toString(16), toBlock: '0x' + to.toString(16) }]) as { topics?: string[] }[];
      for (const l of logs) { const id = (l.topics?.[1] || '').toLowerCase(); if (id) foundIds.add(id); }
      if (to + 1 > walked && from >= logCursor) walked = to + 1;
    } catch { break; }
  }
  logCursor = walked;
  const ids = [...foundIds].filter(id => !known.has(id)) as `0x${string}`[];
  const out: UserMarket[] = [];
  for (const id of ids.slice(0, 12)) {
    try { out.push(await oneMarket(base, id)); } catch { /* a log we cannot read stays off the grid */ }
  }
  return out;
}

async function oneMarket(base: ChainConfig, id: `0x${string}`): Promise<UserMarket> {
  const url = base.rpc!;
  const cfg = await configForPool(base, id);
  const now = Math.floor(Date.now() / 1000);
  const dayLen = cfg.hour * 24;
  const elapsed = Math.max(0, now - cfg.start);
  const day = Math.min(7, Math.floor(elapsed / dayLen));
  const hod = day >= 7 ? 24 : (elapsed - day * dayLen) / cfg.hour;
  const spotRaw = await call(url, cfg.dep.hook, encodeFunctionData({ abi: HOOK, functionName: 'spot', args: [id] }));
  const spot = decodeFunctionResult({ abi: HOOK, functionName: 'spot', data: spotRaw });
  const sqrt = Number(spot[0]) / 2 ** 96;
  const P = sqrt * sqrt;
  const priceUSD = cfg.usdcIs0 ? 1e12 / P : P * 1e12;
  const tick = Number(spot[1]);
  if (day >= 7) {
    const weekMove = 1.0001 ** (cfg.sign * (tick - cfg.tick0));
    return { which: id, ticker: cfg.ticker, poolId: id, day: 7, hod: 24, phase: 'over', weekMove, lpsPaid: 0, results: Array(7).fill(null), priceUSD };
  }
  const [dayRaw, roundRaw] = await Promise.all([
    call(url, cfg.dep.hook, encodeFunctionData({ abi: HOOK, functionName: 'getDay', args: [id, day] })),
    call(url, cfg.dep.market, encodeFunctionData({ abi: MARKET, functionName: 'rounds', args: [id, day] })),
  ]);
  const d = decodeFunctionResult({ abi: HOOK, functionName: 'getDay', data: dayRaw });
  const r = decodeFunctionResult({ abi: MARKET, functionName: 'rounds', data: roundRaw });
  const open = Number(d.openTick), hw = Number(d.halfWidth), inside = Math.abs(tick - open) <= hw;
  const hold = Number(r[0]) / 1e6, brk = Number(r[1]) / 1e6;
  const phase = hod >= 18 ? 'closed' : inside ? 'open' : 'paused';
  return {
    which: id, ticker: cfg.ticker, poolId: id, day, hod, phase, inside, chance: null,
    move: 1.0001 ** (cfg.sign * (tick - open)),
    hold, brk, payHold: 1 + (0.7 * brk) / (hold + 10), payBreak: 1 + (0.7 * hold) / (brk + 10),
    closesInHours: Math.max(0, 18 - hod), settlesInHours: Math.max(0, 24 - hod),
    lpsPaid: Number(r[3]) / 1e6, results: [], priceUSD,
  };
}
