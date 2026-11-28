// The live demo: one command starts a local chain, deploys the contracts, and serves the page wired to them.
// The page's play / pause / speed drive the replay; its bets are real transactions from anvil account 7 ("you").
// Usage: node serve.mjs [pump|close|calm] [--at <hour>] [--port 5173] [--rpc-port 8545]
//   --at  fast-forward the week to this hour before the page connects (e.g. 54 = day 3, 06:00)
import http from 'node:http';
import fs from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { keccak256, encodePacked, toHex } from 'viem';
import { createDriver, ROOT, YOU_INDEX } from './driver.mjs';

const argv = process.argv.slice(2);
const opt = (name, def) => { const i = argv.indexOf('--' + name); return i >= 0 ? argv[i + 1] : def; };
const which = argv.find((a) => !a.startsWith('--') && !/^\d+$/.test(a)) || 'pump';
const AT = Number(opt('at', 0)), PORT = Number(opt('port', 5173));
const RPC_PORT = Number(opt('rpc-port', 8545)), RPC = `http://127.0.0.1:${RPC_PORT}`;
const HOURS_PER_SEC = { 1: 3, 3: 9 }; // the page's speeds: a day in 8 s at 1x

const rpcUp = () => fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}' }).then(() => true, () => false);
if (await rpcUp()) {
  console.log(`A chain is already running on :${RPC_PORT}. This demo needs a fresh one: stop it (kill $(pgrep -x anvil)) or pass --rpc-port, and run again.`);
  process.exit(1);
}
const anvil = spawn('anvil', ['--port', String(RPC_PORT), '--silent'], { stdio: 'ignore' });
process.on('exit', () => anvil.kill());
process.on('SIGINT', () => process.exit(0));
for (let i = 0; i < 50 && !(await rpcUp()); i++) await new Promise((r) => setTimeout(r, 100));
console.log('Deploying the hook, the market and the pool…');
const dpl = spawnSync('forge', ['script', 'script/DeployDemo.s.sol', '--rpc-url', RPC, '--broadcast'], { cwd: ROOT + 'contracts', encoding: 'utf8' });
if (dpl.status !== 0) { console.log(dpl.stdout, dpl.stderr); process.exit(1); }

const dr = await createDriver({ rpc: RPC, which, log: (l) => l.trim() && console.log(l) });
if (AT > 0) {
  console.log(`Fast-forwarding to hour ${AT}…`);
  while (dr.hour() < AT && (await dr.step()));
}
const drive = { playing: false, speed: 1, busy: false };

// pace the driver: each step is 15 minutes of the week
(async function loop() {
  let next = performance.now();
  for (;;) {
    if (!drive.playing || dr.st.done) { await new Promise((r) => setTimeout(r, 50)); next = performance.now(); continue; }
    drive.busy = true;
    const more = await dr.step().catch((e) => { console.error(e.shortMessage || e.message); drive.playing = false; return true; });
    drive.busy = false;
    if (!more) {
      drive.playing = false;
      for (const r of await dr.claimAll()) if (r.name !== 'you') console.log(`${r.name.padEnd(10)} staked ${dr.fmt$(r.staked)} got back ${dr.fmt$(r.got)}`);
      console.log('Week over.');
      continue;
    }
    next += 250 / HOURS_PER_SEC[drive.speed];
    const now = performance.now();
    if (next < now - 1000) next = now; // the chain is slower than the page's speed: run as fast as it goes
    await new Promise((r) => setTimeout(r, Math.max(0, next - now)));
  }
})();

const config = {
  which, ticker: dr.path.ticker, poolId: dr.pid, dep: dr.dep, start: dr.start, hour: dr.HOUR, tick0: dr.tick0, sign: dr.sign,
  names: dr.names, you: dr.addrs[YOU_INDEX], team: dr.addrs[0], sqrt0: String(dr.sqrt0), usdcIs0: dr.usdcIs0, stateSlot: dr.stateSlot,
  path: dr.path, // the real path the driver follows: the page uses its volumes for swap-fee estimates
  // where your full-range position's liquidity lives in the PoolManager (owner = the LP router, salt = your address),
  // so the page finds it again after a reload
  myPosSlot: keccak256(encodePacked(['bytes32', 'bytes32'], [
    keccak256(encodePacked(['address', 'int24', 'int24', 'bytes32'], [dr.dep.lpRouter, -887220, 887220, toHex(BigInt(dr.addrs[YOU_INDEX]), { size: 32 })])),
    toHex(BigInt(dr.stateSlot) + 6n, { size: 32 }),
  ])),
};
const status = () => ({ h: dr.hour(), playing: drive.playing, speed: drive.speed, done: dr.st.done });
const body = (req) => new Promise((r) => { let s = ''; req.on('data', (c) => (s += c)); req.on('end', () => r(s)); });
const json = (res, o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };

http.createServer(async (req, res) => {
  try {
    if (req.url === '/' || req.url.startsWith('/?')) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(fs.readFileSync(ROOT + 'design/prototype-v6.local.html'));
    }
    if (req.url === '/rpc' && req.method === 'POST') {
      const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: await body(req) });
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(await r.text());
    }
    if (req.url === '/chain/config') return json(res, config);
    if (req.url === '/chain/status') return json(res, status());
    if (req.url === '/chain/drive' && req.method === 'POST') {
      const o = JSON.parse((await body(req)) || '{}');
      if (typeof o.playing === 'boolean') drive.playing = o.playing;
      if (HOURS_PER_SEC[o.speed]) drive.speed = o.speed;
      return json(res, status());
    }
    if (req.url === '/favicon.ico') { res.writeHead(204); return res.end(); }
    res.writeHead(404); res.end();
  } catch (e) { res.writeHead(500); res.end(String(e)); }
}).listen(PORT, '127.0.0.1', () => console.log(`\nLive: http://127.0.0.1:${PORT}  (${dr.path.ticker}, paused at day ${Math.floor(dr.hour() / 24) + 1} ${String(Math.floor(dr.hour() % 24)).padStart(2, '0')}:00; press play on the page)`));
