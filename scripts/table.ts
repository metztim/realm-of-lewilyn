import fs from 'node:fs';
import path from 'node:path';
import { createServer } from '../server/server';
import type { AideInfo, Joined } from '../src/net/protocol';

// Sets a practice table on this computer: a chronicle of its own with a few months behind it, the game in a browser, and
// an assistant's address for the same desk. It keeps its own port and folder, so it touches no other server or chronicle.
//   PORT        the port to listen on (5190)
//   REALM_DATA  where the practice chronicle is kept (./data/table)
//   HOUSE, ARCH, SEED, MONTHS   what to open when there is no practice chronicle yet
// Run with: npm run table            carries on with the last practice chronicle
//           npm run table -- fresh   opens a new one

const port = +(process.env.PORT || 5190), dir = path.resolve(process.env.REALM_DATA || 'data/table'), keys = path.join(dir, 'table.json');
interface Keys { id: string; seat: string; aide: string }
const srv = createServer({ dir, dist: path.resolve('dist') });
const base = `http://localhost:${port}`;

async function call<T>(method: string, url: string, token?: string, body?: unknown): Promise<T> {
  const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!r.ok) throw new Error(`${method} ${url}: ${r.status} ${await r.text()}`);
  return r.json() as Promise<T>;
}
const ask = (k: Keys, name: string, args = {}) => call(`POST`, `/mcp/${k.id}.${k.aide}`, undefined, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });

async function open(): Promise<Keys> {
  const j = await call<Joined>('POST', '/api/games', undefined, {
    name: 'A practice chronicle', cadenceH: 0, maxTurns: 36, early: true, hour: 21, tzOffset: 0, seed: +(process.env.SEED || 412),
    player: 'You', house: process.env.HOUSE || 'Brackwater', faction: 1, arch: process.env.ARCH || 'captain',
  });
  await call('POST', `/api/games/${j.id}/host`, j.token, { action: 'start' });
  const a = await call<AideInfo>('POST', `/api/games/${j.id}/assistant`, j.token, { action: 'issue' });
  const k = { id: j.id, seat: j.token, aide: a.token! };
  // the council runs the first months, so there is news to talk about
  for (let i = 0; i < +(process.env.MONTHS || 2); i++) { await ask(k, 'fill_in'); await ask(k, 'seal_orders', { sealed: true }); }
  fs.writeFileSync(keys, JSON.stringify(k), { mode: 0o600 });
  return k;
}

async function main() {
  await srv.listen(port, '127.0.0.1');
  let k: Keys | null = null;
  if (!process.argv.includes('fresh')) { try { k = JSON.parse(fs.readFileSync(keys, 'utf8')); if (!srv.rooms.has(k!.id)) k = null; } catch { /* no practice chronicle yet */ } }
  k ||= await open();
  const door = `${base}/mcp/${k.id}.${k.aide}`;
  console.log(`
A practice table is set. It has nothing to do with any other chronicle.

1. Open the game, and put it beside your assistant:
   ${base}/#seat=${k.id}.${k.seat}

2. Give the assistant its address:
   Claude Code   claude mcp add --transport http lewilyn-table "${door}"
   Codex         codex mcp add lewilyn-table --url "${door}"

3. Say to it: Let's play the month.

Press Ctrl+C to clear the table. The chronicle is kept in ${dir}.`);
}
main().catch(e => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { srv.close().then(() => process.exit(0)); setTimeout(() => process.exit(0), 1500).unref(); });
