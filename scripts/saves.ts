import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from '../server/server';

// Tries this version of the game on chronicles that are already being played, before a server is brought up to it.
//   npm run test:saves -- DATA_FOLDER
// It works on a copy and never writes to the folder it is given. For every running chronicle it opens each desk, and looks
// whether the world, the orders on the desk, and the hour of the courier are still what they were. Then an assistant sits
// down at the desk, and last the courier rides once.

const from = path.resolve(process.argv[2] || process.env.REALM_DATA || 'data');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lewilyn-saves-'));
fs.cpSync(from, dir, { recursive: true });
const sha = (s: string) => createHash('sha256').update(s).digest('hex'), read = (f: string) => fs.readFileSync(path.join(dir, f), 'utf8');
let failed = 0;
const ok = (cond: unknown, what: string) => { console.log(`  ${cond ? 'ok  ' : 'FAIL'}  ${what}`); if (!cond) failed++; };

async function main() {
  // the keys of the seats are kept only as hashes, so the copy is given keys of its own
  const metas = fs.readdirSync(dir).filter(f => f.endsWith('.meta.json')).map(f => ({ f, m: JSON.parse(read(f)) })).filter(x => x.m.status === 'running' && !x.m.fault);
  for (const { f, m } of metas) {
    m.seats.forEach((s: any, i: number) => { s.key = sha(`${m.id}-${i}`); });
    if (m.cadenceH > 0 && m.nextAt <= Date.now()) m.paused = true;
    fs.writeFileSync(path.join(dir, f), JSON.stringify(m));
  }
  const srv = createServer({ dir, quiet: true }), base = `http://127.0.0.1:${await srv.listen(0, '127.0.0.1')}`;
  const call = async (method: string, url: string, key?: string, body?: unknown) => {
    const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { code: r.status, data: await r.json().catch(() => null) as any };
  };
  for (const { m } of metas) {
    const world = `${m.id}.game.json`, before = read(world), live = m.seats.map((s: any, i: number) => ({ s, i })).filter((x: any) => !x.s.regent && x.s.pos >= 0);
    console.log(`${m.name}: month ${JSON.parse(before).turn}, ${m.seats.length} ${m.seats.length === 1 ? 'player' : 'players'}, ${Math.round(before.length / 1024)} KB`);
    const doors: string[] = [];
    for (const { s, i } of live) {
      const key = `${m.id}-${i}`, full = await call('GET', `/api/games/${m.id}/full`, key);
      ok(full.code === 200, `desk ${i + 1} opens`); if (full.code !== 200) continue;
      ok(JSON.stringify(full.data.desk.orders) === JSON.stringify(s.orders), `its ${s.orders.length} orders are as they were`);
      ok(full.data.view.nextAt === m.nextAt, 'the courier rides at the same hour');
    }
    ok(read(world) === before, 'opening the desks changes nothing in the world');
    for (const { i } of live) {
      const key = `${m.id}-${i}`, aide = (await call('POST', `/api/games/${m.id}/assistant`, key, { action: 'issue' })).data?.token; if (!aide) continue;
      doors.push(aide); let slow = 0, bad = '';
      const tool = async (name: string, args = {}) => { const t = Date.now(), r = await call('POST', `/mcp/${m.id}.${aide}`, undefined, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }); slow = Math.max(slow, Date.now() - t); if (r.code !== 200 || !r.data?.result || r.data.result.isError) bad ||= `${name}: ${JSON.stringify(r.data?.result?.content ?? r.data?.error).slice(0, 200)}`; };
      await tool('sit_down', { way: 'brief' });
      for (const chapter of ['past', 'course', 'host', 'people', 'land', 'seal']) await tool('turn_to', { chapter });
      await tool('fill_in');
      ok(!bad, `an assistant can sit down at desk ${i + 1} (slowest answer ${slow} ms)${bad && `: ${bad}`}`);
    }
    ok(read(world) === before, 'and changes nothing in the world either');
    const host = m.seats.findIndex((s: any) => s.host), turn = JSON.parse(before).turn;
    if (host >= 0) { const t = Date.now(), r = await call('POST', `/api/games/${m.id}/host`, `${m.id}-${host}`, { action: 'ride' }); ok(r.code === 200 && JSON.parse(read(world)).turn === turn + 1, `the courier can ride (${Date.now() - t} ms)`); }
  }
  console.log(metas.length ? (failed ? `${failed} checks failed` : `${metas.length} chronicles tried, all well`) : 'no running chronicles in that folder');
  await srv.close(); fs.rmSync(dir, { recursive: true, force: true });
  if (failed) process.exit(1);
}
main().catch(e => { console.error(e); process.exit(1); });
