// A living world, run for some years with newcomers settling along the way. Checks that nothing breaks as it grows.
import { createWorld, processTurn, settle, welcome, viewFor, ownLocs, ownForces, ownChars, allForces, soldiers, findPath, regionOf, humans } from '../src/engine/index';
declare const process: any;
const seed = +(process.argv[2] || 11), turns = +(process.argv[3] || 48), joins = +(process.argv[4] || 6), verbose = process.argv.includes('-v');
let fails = 0; const ok = (c: any, m: string) => { if (!c) { fails++; console.log('FAIL', m); } };
const g = createWorld({ seed, name: 'world', cadenceH: 0, founder: { house: 'Founder', faction: 1, arch: 'hero', player: 'A' } });
const me = g.player; g.pos[me].regent = true;
ok(g.world && g.world.regions.length === 4, 'four regions at the start');
ok(g.pos[me].arch === 'hero' && !g.pos[me].home && ownChars(g, me).length === 4, 'the founder leads a band of four with no hall');
ok(g.pos[me].reports.length === 1, 'the founder has a first report');
console.log(`start: map ${g.w}x${g.h}, regions ${g.world!.regions.map(r => r.name).join(', ')}, houses ${g.pos.length - 2}, forces ${allForces(g).length}`);
const t0 = Date.now(); let slow = 0;
const archs = ['warden', 'captain', 'company', 'hero'];
for (let t = 1; t <= turns; t++) {
  if (joins && t % Math.max(2, Math.floor(turns / (joins + 1))) === 0 && g.world!.regions.length < 4 + joins) {
    const n = g.world!.regions.length, before = JSON.stringify(allForces(g).map(f => [f.id, f.x, f.y]));
    const id = settle(g, { house: `Settler${n}`, faction: 1 + (n % 4), arch: archs[n % 4], player: `P${n}` });
    ok(id > 0 && g.pos[id].kind === 'player', `settler ${n} got a house`);
    welcome(g, id); g.pos[id].regent = true;
    ok(g.pos[id].reports.length === 1 && g.pos[id].reports[0].briefing, `settler ${n} got a first report`);
    ok(JSON.stringify(allForces(g).filter(f => f.id < 0 || before.includes(`[${f.id},`)).map(f => [f.id, f.x, f.y])) === before, `nothing moved when region ${n} was added`);
    ok(g.map.length === g.w * g.h && g.pos.every(p => p.id <= 1 || p.explored.length === g.w * g.h), `maps resized for region ${n}`);
    const at = g.forces[g.pos[id].home] || ownForces(g, id)[0], seat = g.forces[g.seats[0]];
    ok(!!findPath(g, at.x, at.y, seat.x, seat.y), `settler ${n} can walk to the first Seat`);
    const v = viewFor(g, id);
    ok(v.map.filter((p, i) => g.pos[id].explored[i]).length < 200, `settler ${n} sees only a corner (${v.map.filter((p, i) => g.pos[id].explored[i]).length} provinces)`);
    ok(Object.keys(g.pos[id].known || {}).length > 5, `settler ${n} knows some lore`);
  }
  const s = Date.now(); processTurn(g); slow = Math.max(slow, Date.now() - s);
  const bad = JSON.stringify(g).match(/NaN|Infinity/); if (bad) { ok(false, `bad value ${bad[0]} at turn ${g.turn}`); break; }
  for (const f of allForces(g)) { ok(f.x >= 0 && f.y >= 0 && f.x < g.w && f.y < g.h && !g.map[f.y * g.w + f.x].v, `force ${f.name} is on the map`); if (f.type !== 'lair' && g.map[f.y * g.w + f.x].t === 'water') ok(false, `force ${f.name} is in the water`); }
  if (verbose) for (const sct of g.pos[me].reports[g.pos[me].reports.length - 1].sections) if (['tidings', 'contests', 'reckoning'].includes(sct.id)) for (const e of sct.entries) console.log(`  [${t}] ${sct.id}:`, e.k === 'tbl' ? e.rows.map(r => r.join(' | ')).join(' // ') : (e as any).t);
}
ok(!g.over, 'a living world does not end');
ok(g.turn === turns + 1, 'every turn ran');
const W = g.world!;
ok(W.annals.some(a => a.turn > 0), 'a year was reckoned');
ok((g.contests || []).length > 0 || W.annals.some(a => a.lines.some(l => /closed/.test(l))), 'contests were held');
ok(humans(g).every(p => p.reports.some(r => r.sections.some(s => s.id === 'reckoning'))) || turns < 12, 'every desk read a reckoning');
ok(humans(g).some(p => p.reports.some(r => (r.events || []).length > 0)), 'reports carry events for playback');
const alive = g.pos.filter(p => p.id > 1 && p.alive).length;
console.log(`end: turn ${g.turn}, map ${g.w}x${g.h}, regions ${W.regions.length}, houses ${g.pos.length - 2} (${alive} alive), forces ${allForces(g).length}, seats ${g.seats.length}, relics ${Object.keys(W.items).length}`);
console.log(`contests: ${(g.contests || []).map(c => `${c.kind}${c.done ? (c.done.winner ? ' won by ' + g.pos[c.done.winner].name : ' no victor') : ' running, ' + Object.keys(c.entrants).length + ' pledged'}`).join('; ')}`);
for (const P of humans(g)) console.log(`${P.name.padEnd(16)} ${P.arch.padEnd(8)} ${P.alive ? 'alive' : 'DEAD '} locs ${ownLocs(g, P.id).length} chars ${ownChars(g, P.id).filter(c => c.state === 'ok').length} sol ${ownForces(g, P.id).reduce((s, f) => s + soldiers(f), 0)} crowns ${P.crowns} renown ${P.renown} known ${Object.keys(P.known || {}).length} region ${regionOf(g, (ownForces(g, P.id)[0] || { x: 0 }).x, (ownForces(g, P.id)[0] || { y: 0 }).y)?.name}`);
for (const a of W.annals.slice(-2)) console.log(`annals ${a.year}:`, a.lines.slice(0, 6).join(' | '));
console.log(`wars ${Object.keys(g.war).join(' ') || 'none'} | ${Date.now() - t0} ms, slowest turn ${slow} ms, save ${Math.round(JSON.stringify(g).length / 1024)} KB, a view ${Math.round(JSON.stringify(viewFor(g, me)).length / 1024)} KB`);
console.log(fails ? `${fails} FAILED` : 'all checks passed');
process.exit(fails ? 1 : 0);
