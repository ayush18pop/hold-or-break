// Replay a real launch week through the real contracts on a local chain, as fast as it goes, and print the week.
// Usage: anvil; (cd ../contracts && forge script script/DeployDemo.s.sol --rpc-url http://127.0.0.1:8545 --broadcast); node replay.mjs [pump|close|calm]
import { createDriver } from './driver.mjs';

const which = process.argv[2] || 'pump';
const t0 = Date.now();
const dr = await createDriver({ rpc: process.env.RPC_URL, which, log: (l) => console.log(l) }).catch((e) => { console.error(e.shortMessage || e.message); process.exit(1); });
try {
  while (await dr.step());
  const { st, fmt$ } = dr;
  console.log(`\n${st.bets} bets placed; ${st.paused} betting hours paused (price outside the band).`);
  console.log(`LPs were paid ${fmt$(st.lpPaid.reduce((a, v) => a + v, 0n))} through donate() this week.`);
  console.log(`The donations added ${st.donations.map((x) => (x * 100).toFixed(2) + '%').join(', ')} to days 2-7's fee yield.\n`);
  let staked = 0n, got = 0n;
  for (const r of await dr.claimAll()) {
    staked += r.staked; got += r.got;
    console.log(`${r.name.padEnd(10)} staked ${fmt$(r.staked).padStart(8)}  got back ${fmt$(r.got).padStart(8)}  net ${(r.got >= r.staked ? '+' : '−') + fmt$(r.got >= r.staked ? r.got - r.staked : r.staked - r.got)}`);
  }
  console.log(`\nStaked ${fmt$(staked)} = paid back ${fmt$(got)} + LPs ${fmt$(st.lpPaid.reduce((a, v) => a + v, 0n))}. Market balance left: ${fmt$(await dr.marketBalance())}`);
  console.log(`(${Math.round((Date.now() - t0) / 1000)} s)`);
} catch (e) { console.error(e.shortMessage || e.message); process.exit(1); }
