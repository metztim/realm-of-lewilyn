import { createGame, processTurn, ownLocs, ownForces, soldiers, allForces, FACTIONS, factionScore } from '../src/engine/index';
declare const process: any;
const seed = +(process.argv[2] || 7), turns = +(process.argv[3] || 60), verbose = process.argv.includes('-v');
const g = createGame({ seed, name: 'sim', house: 'Testing', faction: 1, arch: 'warden', cadenceH: 0, maxTurns: turns });
g.pos[g.player].regent = true; g.pos[g.player].persona = 'builder';
const t0 = Date.now();
const land = g.map.filter(p => p.t !== 'water').length;
console.log(`map ${g.w}x${g.h}, land ${land}, forces ${allForces(g).length}, chars ${Object.keys(g.chars).length}`);
const terr: Record<string, number> = {}; for (const p of g.map) terr[p.t] = (terr[p.t] || 0) + 1; console.log(terr);
while (!g.over && g.turn <= turns) {
  processTurn(g); const r = g.pos[g.player].reports[g.pos[g.player].reports.length - 1];
  const bad = JSON.stringify(g).match(/NaN|null,"n"|Infinity/);
  if (bad) { console.log('BAD VALUE', bad[0], 'turn', g.turn); break; }
  for (const f of allForces(g)) for (const t of f.slots) if (t && (!(t.n > 0) || !isFinite(t.morale))) { console.log('bad troop', f.name, t); }
  if (verbose || g.turn % 10 === 1 || g.over) {
    console.log(`--- after turn ${g.turn - 1}`);
    for (const P of g.pos.filter(p => p.id > 1)) console.log(`${P.name.padEnd(18)} f${P.faction} ${P.persona.padEnd(9)} ${P.alive ? '' : 'DEAD '}locs ${ownLocs(g, P.id).length} sol ${ownForces(g, P.id).reduce((s, f) => s + soldiers(f), 0)} crowns ${P.crowns} inc ${P.income} ren ${P.renown} pop ${ownLocs(g, P.id).reduce((s, l) => s + l.loc!.pop, 0)}`);
    console.log('wars', Object.keys(g.war).join(' ') || 'none', '| seats', g.seats.map(s => g.pos[g.forces[s].pos].faction).join(''), '| score', [1, 2, 3, 4, 5].map(f => FACTIONS[f].short + ' ' + factionScore(g, f)).join(', '));
    if (verbose) for (const s of r.sections) if (s.id === 'tidings') for (const e of s.entries) if (e.k === 'p') console.log('  *', e.t);
  }
}
console.log(g.over?.text || 'not over', `| ${Date.now() - t0} ms, save ${Math.round(JSON.stringify(g).length / 1024)} KB`);
if (process.argv.includes('-r')) { const r = g.pos[g.player].reports[+(process.argv[process.argv.indexOf('-r') + 1])]; for (const s of r.sections) { console.log('\n## ' + s.title); for (const e of s.entries) console.log(e.k === 'tbl' ? [e.head.join(' | '), ...e.rows.map(x => x.join(' | '))].join('\n') : e.k === 'h' ? '### ' + e.t : e.t); } }
console.log('deeds', Object.entries(g.deeds).map(([k, v]) => `${k}:${v.length}`).join(' '));
console.log('lairs left', allForces(g).filter(f => f.type === 'lair').length);
