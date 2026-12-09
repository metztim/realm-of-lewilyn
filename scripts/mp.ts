import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from '../server/server';
import { SPEC_LIST, findPath, ownForces, ownLocs, type Game, type Order } from '../src/engine/index';
import type { Full, GameInfo, Joined, Letter, Status } from '../src/net/protocol';

// Plays shared chronicles against a real server over HTTP, with a clock the test controls.
// Run with: npm run test:mp

let clock = Date.UTC(2027, 0, 4, 12, 0, 0);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sealed-mp-'));
let srv = createServer({ dir, quiet: true, now: () => clock });
let base = '';
let failed = 0, passed = 0;
const ok = (cond: unknown, what: string) => { if (cond) passed++; else { failed++; console.log('FAIL:', what); } };

async function call<T = any>(method: string, url: string, token?: string, body?: unknown): Promise<{ code: number; data: T }> {
  const r = await fetch(base + url, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined });
  const text = await r.text(); let data: any = null;
  try { data = JSON.parse(text); } catch { data = { text }; }
  return { code: r.status, data: data as T };
}
const full = async (id: string, token: string) => (await call<Full>('GET', `/api/games/${id}/full`, token)).data;

/** A believable month of orders for a house, written from its own view. */
function someOrders(g: Game): Order[] {
  const P = g.pos[g.player], out: Order[] = []; let uid = 1;
  for (const L of ownLocs(g, P.id)) out.push({ uid: uid++, code: 'P1', who: L.id, p: { alloc: { ...L.loc!.alloc } } });
  for (const f of ownForces(g, P.id)) if (f.type === 'field') {
    const r = findPath(g, f.x, f.y, Math.min(g.w - 1, f.x + 3), f.y, P.explored);
    if (r?.path) out.push({ uid: uid++, code: 'V1', who: f.id, p: { path: r.path, mode: 'march' } });
  }
  return out;
}

/** Nothing in a view may give away what the house has not seen. */
function checkView(v: Game, truth: Game, who: string) {
  const P = v.pos[v.player], T = truth.pos[v.player];
  ok(v.seed === 0 && v.rng === 0, `${who}: the seed and the dice are kept back`);
  ok(v.pos.every(q => q.id === P.id || (q.crowns === 0 && q.orders.length === 0 && q.explored.length === 0 && Object.keys(q.seen).length === 0 && q.reports.length === 0 && Object.keys(q.vote).length === 0)), `${who}: other houses show no treasury, orders, votes, or reports`);
  const foreign = Object.values(v.forces).filter(f => f.pos !== P.id);
  ok(foreign.every(f => Object.keys(f.stock).length === 0 && f.slots.filter(Boolean).length <= 1 && (T.seen[f.id] || truth.seats.includes(f.id) || Object.values(v.chars).some(c => c.pos === P.id && c.force === f.id))), `${who}: foreign forces are only the sighted ones, without their stores`);
  ok(foreign.every(f => !f.loc || (f.loc.tax === 0 && f.loc.works.length === 0 && f.loc.steward === 0)), `${who}: foreign holdings keep their books closed`);
  ok(Object.values(v.forces).length < Object.values(truth.forces).length, `${who}: the view holds fewer forces than the world`);
  const shown = v.map.filter((p, i) => T.explored[i] ? false : (p.t !== 'plains' || p.fert !== 0 || p.road !== 0 || p.river !== 0)).length;
  ok(shown === 0, `${who}: unexplored land is blank`);
  ok(Object.values(v.chars).every(c => c.pos === P.id || v.forces[c.force]), `${who}: only characters with a known place are shown`);
  const s = JSON.stringify(v);
  ok(!/"rng":[1-9]|"seed":[1-9]/.test(s), `${who}: no seed in the wire text`);
}

async function main() {
  const port = await srv.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${port}`;

  // ---------------------------------------------------------------- the lobby
  const mk = { name: 'The long winter', cadenceH: 168, maxTurns: 24, early: false, hour: 4, tzOffset: -420, word: 'heron', seed: 4242, player: 'Ada', house: 'Aldermere', faction: 1, arch: 'warden' };
  const a = (await call<Joined>('POST', '/api/games', undefined, mk)).data;
  ok(a.id && a.token, 'the host opens a lobby');
  const id = a.id;
  ok((await call('POST', `/api/games/${id}/join`, undefined, { player: 'Bo', house: 'Brackwater', faction: 1, arch: 'captain', word: 'wrong' })).code === 403, 'a wrong word is refused');
  const b = (await call<Joined>('POST', `/api/games/${id}/join`, undefined, { player: 'Bo', house: 'Brackwater', faction: 1, arch: 'captain', word: 'heron' })).data;
  ok((await call('POST', `/api/games/${id}/join`, undefined, { player: 'Cy', house: 'brackwater', faction: 2, arch: 'company', word: 'heron' })).code === 409, 'a house name can be taken once');
  const c = (await call<Joined>('POST', `/api/games/${id}/join`, undefined, { player: 'Cy', house: 'Tolland', faction: 3, arch: 'company', word: 'heron' })).data;
  ok((await call('POST', `/api/games/${id}/host`, b.token, { action: 'start' })).code === 403, 'only the host opens the chronicle');
  ok((await full(id, b.token)).view === null, 'no view before the chronicle opens');
  ok((await call('POST', `/api/games/${id}/host`, a.token, { action: 'start' })).code === 200, 'the host opens the chronicle');

  const room = srv.rooms.get(id)!;
  let truth = room.game!;
  const list = (await call<GameInfo[]>('GET', '/api/games')).data;
  ok(list.length === 1 && list[0].status === 'running' && list[0].seats.length === 3 && list[0].open.length === 9, 'the list shows three desks and nine houses free to take');
  ok(!JSON.stringify(list).includes(a.token) && !/"key"/.test(JSON.stringify(list)), 'the list gives away no keys');

  // ---------------------------------------------------------------- views
  let fa = await full(id, a.token), fb = await full(id, b.token), fc = await full(id, c.token);
  for (const [f, who] of [[fa, 'Ada'], [fb, 'Bo'], [fc, 'Cy']] as [Full, string][]) checkView(f.view!, truth, who);
  ok(fa.view!.pos[fa.you].name === 'House Aldermere' && fb.view!.pos[fb.you].name === 'House Brackwater' && fc.view!.pos[fc.you].arch === 'company', 'each desk gets its own house');
  ok(fa.view!.pos[fa.you].reports.length === 1 && fa.view!.pos[fa.you].reports[0].turn === 0, 'each desk has the opening report');
  ok(fa.info.nextAt > clock && fa.info.nextAt - clock <= 7 * 86400000 && new Date(fa.info.nextAt + 7 * 3600000).getUTCHours() === 4, 'the first courier leaves at four in the host’s own time, within the week');
  ok((await call('GET', `/api/games/${id}/full`, 'not-a-key')).code === 401, 'a wrong key opens nothing');

  // ---------------------------------------------------------------- orders
  const oa = someOrders(fa.view!), ob = someOrders(fb.view!);
  const theft: Order = { uid: 99, code: 'P1', who: ownLocs(truth, fb.you)[0].id, p: { alloc: { farm: 0, mine: 0, wood: 0, quarry: 0, craft: 0, smith: 0, armour: 0, herd: 0, labour: 0 } } };
  const junk = [{ uid: 100, code: 'NOPE', who: 1, p: {} }, null, 7, { uid: 101, code: 'P1', who: 1, p: { big: 'x'.repeat(5000) } }];
  let st = await call<Status>('PUT', `/api/games/${id}/desk`, a.token, { turn: 1, orders: [...oa, theft, ...junk], sealed: true, spent: { 1: 600 }, budgetMin: 30 });
  ok(st.code === 200 && st.data.info.seats.find(s => s.player === 'Ada')!.sealed, 'a desk can seal');
  ok(srv.rooms.get(id)!.meta.seats[0].orders.length === oa.length + 1, 'orders that are not orders are dropped at the door');
  ok((await call('PUT', `/api/games/${id}/desk`, b.token, { turn: 7, orders: ob })).code === 409, 'orders for the wrong month are refused');
  await call('PUT', `/api/games/${id}/desk`, b.token, { turn: 1, orders: ob, sealed: false });
  ok((await full(id, a.token)).desk.orders.length === oa.length + 1 && (await full(id, a.token)).view!.spent[1] === 600, 'a desk gets its own drafts and candle back');
  ok((await full(id, b.token)).info.turn === 1, 'sealing does not hurry a courier that keeps its hour');
  const allocBefore = JSON.stringify(ownLocs(truth, fb.you)[0].loc!.alloc);

  clock = fa.info.nextAt + 1000; srv.tick();
  truth = srv.rooms.get(id)!.game!;
  fa = await full(id, a.token); fb = await full(id, b.token); fc = await full(id, c.token);
  ok(fa.info.turn === 2 && fa.view!.turn === 2, 'the courier rides at its hour');
  ok(fa.desk.orders.length === 0 && !fa.desk.sealed, 'the desk is cleared for the new month');
  ok(fb.view!.pos[fb.you].reports.length === 2 && fc.view!.pos[fc.you].reports.length === 2, 'every desk gets a report, sealed or not');
  ok(ownLocs(truth, fb.you)[0].loc!.alloc.farm > 0 && JSON.parse(allocBefore).farm > 0, 'an order for another house’s holding changes nothing');
  ok(JSON.stringify(fa.view!.pos[fa.you].reports[1]).includes('no such force of yours'), 'and the report says the order failed');
  ok(JSON.stringify(fa.view!.pos[fa.you].reports[1]) !== JSON.stringify(fb.view!.pos[fb.you].reports[1]), 'reports differ from house to house');
  ok(fa.info.seats.find(s => s.player === 'Cy')!.missed === 1 && fa.info.seats.find(s => s.player === 'Bo')!.missed === 0, 'a desk that wrote nothing is counted as missed');
  ok(fa.info.nextAt - clock > 6 * 86400000 && fa.info.nextAt - clock <= 7 * 86400000, 'the next courier is a week on');
  for (const [f, who] of [[fa, 'Ada'], [fb, 'Bo'], [fc, 'Cy']] as [Full, string][]) checkView(f.view!, truth, who + ' after a turn');
  // allies share sightings: Ada and Bo are of one faction
  const boHome = ownLocs(truth, fb.you)[0];
  ok(!!fa.view!.pos[fa.you].seen[boHome.id], 'houses of one faction see what the other sees');

  // ---------------------------------------------------------------- letters
  ok((await call('POST', `/api/games/${id}/mail`, a.token, { scope: 'house', to: [fc.you], text: 'Peace until spring?' })).code === 200, 'a letter can be sent');
  await call('POST', `/api/games/${id}/mail`, a.token, { scope: 'faction', text: 'Lanterns, march east.' });
  await call('POST', `/api/games/${id}/mail`, c.token, { scope: 'all', text: 'Tolland buys iron.' });
  ok((await call('POST', `/api/games/${id}/mail`, a.token, { scope: 'house', to: [2 + 9], text: 'To a house nobody plays' })).code === 400, 'letters go only to houses with a player');
  const ma = (await call<Letter[]>('GET', `/api/games/${id}/mail`, a.token)).data, mb = (await call<Letter[]>('GET', `/api/games/${id}/mail`, b.token)).data, mc = (await call<Letter[]>('GET', `/api/games/${id}/mail`, c.token)).data;
  ok(ma.length === 3 && mb.length === 2 && mc.length === 2, 'each desk reads only its own mail');
  ok(mb.every(l => l.text !== 'Peace until spring?') && mc.every(l => l.text !== 'Lanterns, march east.'), 'private and faction letters stay private');

  // ---------------------------------------------------------------- a newcomer, a leaver
  const free = fa.info.open.find(h => h.faction === 2)!;
  const d = (await call<Joined>('POST', `/api/games/${id}/join`, undefined, { player: 'Di', pos: free.pos, word: 'heron' })).data;
  let fd = await full(id, d.token);
  ok(fd.you === free.pos && fd.view!.pos[fd.you].kind === 'player' && fd.view!.pos[fd.you].reports.length === 1, 'a newcomer takes over a house the computer ran, with a briefing');
  ok(fd.info.open.length === 8 && fd.info.seats.length === 4, 'that house is no longer free');
  ok((await call('POST', `/api/games/${id}/join`, undefined, { player: 'Ed', pos: free.pos, word: 'heron' })).code === 409, 'a house can be taken once');
  checkView(fd.view!, srv.rooms.get(id)!.game!, 'Di');
  ok((await call('POST', `/api/games/${id}/leave`, c.token)).code === 200 && (await call('GET', `/api/games/${id}/status`, c.token)).code === 401, 'a player can leave, and the key dies with the seat');
  ok(srv.rooms.get(id)!.game!.pos[fc.you].kind === 'ai', 'the house goes back to its stewards');

  // ---------------------------------------------------------------- absence, host powers, and coming back after a restart
  for (let i = 0; i < 3; i++) { clock = srv.rooms.get(id)!.meta.nextAt + 1000; srv.tick(); }
  let s2 = (await call<Status>('GET', `/api/games/${id}/status`, a.token)).data;
  ok(s2.info.turn === 5 && s2.info.seats.find(s => s.player === 'Bo')!.missed === 3, 'three silent months are counted');
  ok((await call('POST', `/api/games/${id}/host`, b.token, { action: 'ride' })).code === 403, 'only the host can send the courier early');
  ok((await call<Status>('POST', `/api/games/${id}/host`, a.token, { action: 'ride' })).data.info.turn === 6, 'the host can send the courier early');
  await call('POST', `/api/games/${id}/host`, a.token, { action: 'pause' });
  clock = srv.rooms.get(id)!.meta.nextAt + 1000; srv.tick();
  ok((await call<Status>('GET', `/api/games/${id}/status`, a.token)).data.info.turn === 6, 'a paused chronicle does not move');
  await call('POST', `/api/games/${id}/host`, a.token, { action: 'resume' });
  ok(srv.rooms.get(id)!.meta.nextAt > clock, 'resuming sets a fresh hour');
  ok((await call<Status>('POST', `/api/games/${id}/host`, a.token, { action: 'remove', pos: fb.you })).data.info.seats.length === 2, 'the host can give an absent house back to its stewards');

  await srv.close();
  srv = createServer({ dir, quiet: true, now: () => clock });
  base = `http://127.0.0.1:${await srv.listen(0, '127.0.0.1')}`;
  fa = await full(id, a.token);
  ok(fa.info.turn === 6 && fa.view!.pos[fa.you].reports.length === 6 && fa.mail.length === 3, 'after a restart the chronicle, the reports, and the letters are all there');

  // ---------------------------------------------------------------- hostile post
  ok((await call('POST', '/api/games', undefined, '{not json')).code === 400, 'a garbled message is refused');
  ok((await call('PUT', `/api/games/${id}/desk`, a.token, { turn: 6, orders: 'x'.repeat(600 * 1024) })).code === 413, 'an oversized message is refused');
  ok((await call('GET', '/api/games/ZZZZZZ')).code === 404, 'an unknown chronicle is not found');
  ok((await call('GET', '/api/../../etc/passwd')).code >= 400, 'the server keeps to its own shelves');

  // ---------------------------------------------------------------- an untimed chronicle played to its end
  const u = (await call<Joined>('POST', '/api/games', undefined, { ...mk, name: 'Quick', cadenceH: 0, word: '', seed: 77, house: 'Pendry' })).data;
  const v = (await call<Joined>('POST', `/api/games/${u.id}/join`, undefined, { player: 'Vi', house: 'Strand', faction: 4, arch: 'captain' })).data;
  await call('POST', `/api/games/${u.id}/host`, u.token, { action: 'start' });
  let turns = 0, leaks = 0;
  for (;;) {
    const fu = await full(u.id, u.token), fv = await full(u.id, v.token);
    if (fu.info.status === 'over') { ok(!!fu.view!.over && fu.view!.pos[fu.you].reports.some(r => JSON.stringify(r).includes('ends the chronicle with')), 'the chronicle closes with a verdict for each house'); break; }
    if (turns % 6 === 0) { const before = failed; checkView(fu.view!, srv.rooms.get(u.id)!.game!, `Quick turn ${fu.info.turn}`); checkView(fv.view!, srv.rooms.get(u.id)!.game!, `Quick turn ${fu.info.turn}`); leaks += failed - before; }
    const t = fu.info.turn;
    const r1 = await call<Status>('PUT', `/api/games/${u.id}/desk`, u.token, { turn: t, orders: someOrders(fu.view!), sealed: true });
    if (turns === 0) ok(r1.data.info.turn === t, 'an untimed courier waits for the last desk');
    const r2 = await call<Status>('PUT', `/api/games/${u.id}/desk`, v.token, { turn: t, orders: fv.view!.pos[fv.you].alive ? someOrders(fv.view!) : [], sealed: true });
    if (r2.data.info.turn !== t + 1 && r2.data.info.status !== 'over') { ok(false, `the untimed courier did not ride on turn ${t} (${JSON.stringify(r2.data).slice(0, 200)})`); break; }
    if (++turns > 30) { ok(false, 'the chronicle never closed'); break; }
  }
  ok(turns >= 3 && leaks === 0, `an untimed chronicle ran ${turns} months to its end without a leak`);
  ok(SPEC_LIST.length > 50, 'the order list is whole');

  await srv.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`${passed} checks passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
