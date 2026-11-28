// What happened on Unichain Sepolia this week, read straight from the chain's logs (not the keeper's memory).
// Usage: node week-report.mjs
import fs from 'node:fs';
import { parseAbiItem } from 'viem';
import { clients, ROOT } from './keeper.mjs';

const dep = JSON.parse(fs.readFileSync(ROOT + 'contracts/deployments/unichain-sepolia.json'));
const { pub } = clients();
const to = await pub.getBlockNumber();
const ev = {
  Bet: parseAbiItem('event Bet(bytes32 indexed id, uint8 indexed day, address indexed who, uint8 side, uint256 amount)'),
  Settled: parseAbiItem('event Settled(bytes32 indexed id, uint8 indexed day, bool broke, int24 avgTick, uint256 hold, uint256 brk, uint256 toLPs)'),
  Claimed: parseAbiItem('event Claimed(bytes32 indexed id, uint8 indexed day, address indexed who, uint256 amount)'),
};
const swap = parseAbiItem('event Swap(bytes32 indexed id, address indexed sender, int128 amount0, int128 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick, uint24 fee)');
const out = { Bet: [], Settled: [], Claimed: [], Swap: 0 };
// the public RPC refuses wide ranges: read 1,000 blocks at a time
for (let b = BigInt(dep.block); b <= to; b += 1000n) {
  const e = b + 999n > to ? to : b + 999n;
  for (const [n, event] of Object.entries(ev)) out[n].push(...(await pub.getLogs({ address: dep.market, event, fromBlock: b, toBlock: e })));
  out.Swap += (await pub.getLogs({ address: dep.poolManager, event: swap, args: { id: dep.poolId }, fromBlock: b, toBlock: e })).length;
}
const $ = (raw) => '$' + (Number(raw) / 1e6).toLocaleString('en-US', { maximumFractionDigits: 0 });
const team = dep.team.toLowerCase();
const wallets = new Set(out.Bet.map((l) => l.args.who.toLowerCase()));
console.log(`Pool ${dep.poolId.slice(0, 10)}…, blocks ${dep.block}..${to}`);
console.log(`Bets: ${out.Bet.length} (${out.Bet.filter((l) => l.args.who.toLowerCase() !== team).length} from the crowd, the rest the team's sponsorship), ${wallets.size} wallets`);
console.log(`Settled: ${out.Settled.length} days: ${out.Settled.sort((a, b) => a.args.day - b.args.day).map((l) => `D${l.args.day + 1} ${l.args.broke ? 'BROKE' : 'held'}`).join(', ')}`);
console.log(`Claims: ${out.Claimed.length}, ${$(out.Claimed.reduce((a, l) => a + l.args.amount, 0n))} paid out; LPs got ${$(out.Settled.reduce((a, l) => a + l.args.toLPs, 0n))} through donate()`);
console.log(`Pool swaps (price moves and fee top-ups): ${out.Swap}`);
