// The live service for Unichain Sepolia: runs the keeper in-process and serves the web app.
//   GET  /config[?launch=pump|close|calm]   what the page needs for one launch: addresses, pool, clock, path, names, rpc,
//                                          explorer, faucet, and `launches` (every launch on this deploy)
//   GET  /status   the keepers' state: day, last settle, last tx, healthy or not (top level: the first launch; `launches`: all)
//   POST /faucet   {address}: $1,000 test USDC, 100k of every launch token (adding liquidity needs both) and a little ETH
//   POST /rpc      a read-only JSON-RPC proxy, CORS-open
// Usage: node service.mjs [pump|close|calm]   (no argument: a keeper for every launch)   Env (backend/.env): see .env.example
import http from 'node:http';
import fs from 'node:fs';
import { isAddress, getAddress, parseEther, formatEther } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { createKeepers, NETWORK, ABI } from './keeper.mjs';

const PORT = Number(process.env.PORT || 8787), HOST = process.env.HOST || '0.0.0.0';
const ORIGINS = (process.env.ALLOWED_ORIGINS || 'http://localhost:3000,http://127.0.0.1:3000').split(',').map((s) => s.trim()).filter(Boolean);
const RPC = process.env.RPC_URL || NETWORK.publicRpc;
const FAUCET = { usdc: 1_000n * 10n ** 6n, launch: 100_000n * 10n ** 18n, eth: parseEther(process.env.FAUCET_ETH || '0.001'), ethBelow: parseEther('0.0005') };
// on a local fork the faucet has no limits: the ETH and tokens are free there
const LIMIT = NETWORK.fork ? { perAddressMs: 0, perIpPerDay: Infinity } : { perAddressMs: 12 * 3600_000, perIpPerDay: Number(process.env.FAUCET_PER_IP || 5) };
const STATE_FILE = new URL(NETWORK.fork ? '.faucet-state.fork.json' : '.faucet-state.json', import.meta.url).pathname;

const ks = await createKeepers({ only: process.argv[2] || process.env.KEEPER_PATH || null });
const k = ks[0], byWhich = Object.fromEntries(ks.map((x) => [x.which, x]));
const { dep, pub, send } = k;
const faucetAcct = process.env.FAUCET_KEY ? privateKeyToAccount(process.env.FAUCET_KEY) : k.keeper;

// the faucet signs from its own wallet so visitors never wait behind the keeper's clock; the keeper tops it up
async function topUpFaucet() {
  if (faucetAcct.address === k.keeper.address) return;
  const bal = await pub.getBalance({ address: faucetAcct.address });
  if (bal < parseEther('0.005')) await send(k.keeper, faucetAcct.address, null, null, [], { value: parseEther('0.02') });
}

const launches = ks.map((x) => ({ which: x.which, ticker: x.path.ticker, poolId: x.pid, start: x.start, launch: x.dep.launch }));
const config = (base, which) => {
  const x = byWhich[which] || k;
  return {
    which: x.which, ticker: x.path.ticker, poolId: x.pid, dep: x.dep, start: x.start, hour: x.HOUR, tick0: x.tick0, sign: x.sign,
    names: x.names, team: x.keeper.address, sqrt0: String(x.sqrt0), usdcIs0: x.usdcIs0, stateSlot: x.stateSlot, path: x.path, launches,
    rpc: `${base}/rpc`, chainId: NETWORK.chainId, network: NETWORK.name, publicRpc: NETWORK.publicRpc, explorer: NETWORK.explorer, faucet: `${base}/faucet`,
  };
};
const status = () => {
  const all = Object.fromEntries(ks.map((x) => [x.which, x.status()]));
  return { ...all[k.which], launches: all, healthy: Object.values(all).every((s) => s.healthy) };
};

// the home page: every launch in one read, cached for 2.5 s so many visitors cost the RPC one read
let mk = { at: 0, p: null };
const markets = () => {
  if (mk.p && Date.now() - mk.at < 2500) return mk.p;
  mk = { at: Date.now(), p: Promise.all(ks.map((x) => x.summary())).then((launches) => ({ network: NETWORK.name, chainId: NETWORK.chainId, hour: k.HOUR, launches })) };
  mk.p.catch(() => { mk = { at: 0, p: null }; });
  return mk.p;
};

// rate limits, kept across restarts
let lim = { addr: {}, ip: {} };
try { lim = JSON.parse(fs.readFileSync(STATE_FILE)); } catch { /* first run */ }
const saveLim = () => fs.writeFile(STATE_FILE, JSON.stringify(lim), () => {});
const inFlight = new Set();

async function faucet(address, ip) {
  if (!isAddress(address)) return [400, { ok: false, error: 'not an address' }];
  const a = getAddress(address), now = Date.now();
  const last = lim.addr[a.toLowerCase()];
  if (last && now - last < LIMIT.perAddressMs && LIMIT.perAddressMs) return [429, { ok: false, error: `this address was funded ${Math.round((now - last) / 60000)} min ago; try again in ${Math.ceil((LIMIT.perAddressMs - (now - last)) / 3600_000)} h` }];
  const hits = (lim.ip[ip] || []).filter((t) => now - t < 86400_000);
  if (hits.length >= LIMIT.perIpPerDay) return [429, { ok: false, error: 'too many faucet requests from this network today' }];
  if (inFlight.has(a)) return [429, { ok: false, error: 'already sending to this address' }];
  inFlight.add(a);
  try {
    // the tokens' public mint is capped at exactly these amounts, so the faucet wallet needs no token balance
    const usdc = await send(faucetAcct, dep.usdc, ABI.ERC20, 'mint', [a, FAUCET.usdc], { estimate: true });
    const tokens = {};
    for (const x of ks) tokens[x.path.ticker] = (await send(faucetAcct, x.dep.launch, ABI.ERC20, 'mint', [a, FAUCET.launch], { estimate: true })).transactionHash;
    const launch = { transactionHash: tokens[k.path.ticker] };
    let eth = null;
    if ((await pub.getBalance({ address: a })) < FAUCET.ethBelow) eth = await send(faucetAcct, a, null, null, [], { value: FAUCET.eth });
    lim.addr[a.toLowerCase()] = now;
    lim.ip[ip] = [...hits, now];
    saveLim();
    topUpFaucet().catch(() => {});
    return [200, { ok: true, address: a, usdc: '1000', launch: '100000', tokens: Object.keys(tokens), eth: eth ? formatEther(FAUCET.eth) : '0',
      txs: { usdc: usdc.transactionHash, launch: launch.transactionHash, eth: eth?.transactionHash ?? null, tokens } }];
  } catch (e) {
    return [502, { ok: false, error: e.shortMessage || e.message }];
  } finally { inFlight.delete(a); }
}

// read-only JSON-RPC: what the page needs to read the chain; writes go through the visitor's wallet
const READ_METHODS = new Set(['eth_chainId', 'eth_blockNumber', 'eth_call', 'eth_getLogs', 'eth_getStorageAt', 'eth_getBalance', 'eth_getCode',
  'eth_getBlockByNumber', 'eth_getBlockByHash', 'eth_getTransactionReceipt', 'eth_getTransactionByHash', 'eth_gasPrice', 'eth_estimateGas',
  'eth_getTransactionCount', 'eth_maxPriorityFeePerGas', 'eth_feeHistory', 'net_version']);
async function rpcProxy(text) {
  let msg; try { msg = JSON.parse(text); } catch { return [400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } }]; }
  const list = Array.isArray(msg) ? msg : [msg];
  if (list.length > 50) return [400, { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'batch too large' } }];
  const bad = list.find((m) => !READ_METHODS.has(m?.method));
  if (bad) return [403, { jsonrpc: '2.0', id: bad?.id ?? null, error: { code: -32601, message: `method not allowed here: ${bad?.method}` } }];
  const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: text });
  return [r.status, await r.text()];
}

const body = (req) => new Promise((resolve, reject) => {
  let s = '';
  req.on('data', (c) => { s += c; if (s.length > 1e6) { reject(new Error('body too large')); req.destroy(); } });
  req.on('end', () => resolve(s));
});
function cors(req, res, open) {
  const o = req.headers.origin;
  if (open || ORIGINS.includes('*')) res.setHeader('access-control-allow-origin', '*');
  else if (o && ORIGINS.includes(o)) { res.setHeader('access-control-allow-origin', o); res.setHeader('vary', 'origin'); }
  res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
  res.setHeader('access-control-allow-headers', 'content-type');
}
const reply = (res, code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(typeof o === 'string' ? o : JSON.stringify(o)); };
const baseUrl = (req) => process.env.PUBLIC_URL?.replace(/\/$/, '') || `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers['x-forwarded-host'] || req.headers.host}`;
const clientIp = (req) => (process.env.TRUST_PROXY ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : '') || req.socket.remoteAddress || '?';

http.createServer(async (req, res) => {
  const [url, qs] = (req.url || '/').split('?');
  cors(req, res, url === '/rpc');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  try {
    if (url === '/config' && req.method === 'GET') return reply(res, 200, config(baseUrl(req), new URLSearchParams(qs || '').get('launch')));
    if (url === '/status' && req.method === 'GET') return reply(res, 200, status());
    if (url === '/markets' && req.method === 'GET') return reply(res, 200, await markets());
    if (url === '/faucet' && req.method === 'POST') {
      const o = JSON.parse((await body(req)) || '{}');
      const [code, out] = await faucet(String(o.address || ''), clientIp(req));
      return reply(res, code, out);
    }
    if (url === '/rpc' && req.method === 'POST') { const [code, out] = await rpcProxy(await body(req)); return reply(res, code, out); }
    if (url === '/' && req.method === 'GET') return reply(res, 200, { service: 'hold-or-break', network: NETWORK.name, endpoints: ['GET /markets', 'GET /config', 'GET /status', 'POST /faucet', 'POST /rpc'] });
    reply(res, 404, { error: 'not found' });
  } catch (e) { reply(res, 500, { error: e.message }); }
}).listen(PORT, HOST, () => console.log(`Service on http://${HOST}:${PORT}  (allowed origins: ${ORIGINS.join(', ')}; faucet wallet ${faucetAcct.address})`));

topUpFaucet().catch((e) => console.log('faucet top-up:', e.shortMessage || e.message));
if (process.env.KEEPER !== '0') for (const x of ks) x.run().catch((e) => console.error(`keeper ${x.which} stopped:`, e));
process.on('SIGINT', () => { ks.forEach((x) => x.stop()); process.exit(0); });
process.on('SIGTERM', () => { ks.forEach((x) => x.stop()); process.exit(0); });
