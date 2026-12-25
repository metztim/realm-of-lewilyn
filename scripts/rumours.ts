// Lets worlds run and listens to what the travellers say: that a rumour's ring always holds the true place, that no
// desk is ever sent the truth behind one, that the words read well, and that the twenty-sided die is an honest one.
import { createGame, createWorld, processTurn, viewFor, needOf, throwDie, humans, atTheDoor, SCENES, type Game } from '../src/engine/index';
declare const process: any;
let bad = 0; const fail = (t: string) => { bad++; console.log('WRONG:', t); };
const kinds: Record<string, number> = {}, state: Record<string, number> = {}, perMonth: number[] = [], sample: string[] = [];
let lies = 0, all = 0, late = 0, open = 0;

function live(g: Game, months: number, who: string) {
  for (let t = 0; t < months && !g.over; t++) {
    if (t) processTurn(g);
    for (const P of humans(g)) {
      const fresh = (P.rumours || []).filter(r => r.heard === (t ? g.turn - 1 : g.turn)); perMonth[fresh.length] = (perMonth[fresh.length] || 0) + 1;
      for (const r of P.rumours || []) {
        const T = g.tales?.find(x => x.told[P.id] === r.id);
        if (!T) { if (!r.state) fail(`${who} month ${t}: an open rumour (${r.k}) has lost the tale behind it`); continue; }
        if (Math.hypot(T.x - r.x, T.y - r.y) > r.r + 1) fail(`${who} month ${t}: the ring of ${r.k} at ${r.x},${r.y} (${r.r}) does not hold ${T.x},${T.y}`);
        if (r.trust < 1 || r.trust > 3 || r.r < 0 || r.r > 7) fail(`${who}: odd trust or ring in ${JSON.stringify(r)}`);
        if (/undefined|NaN|null|\[object/.test(r.t + r.by)) fail(`${who}: ${r.t}`);
      }
      for (const r of fresh) { const T = g.tales!.find(x => x.told[P.id] === r.id)!; all++; if (T?.lie) lies++; if (r.ago) late++; kinds[r.k] = (kinds[r.k] || 0) + 1; if (sample.length < 400) sample.push(`${r.trust} ${r.k.padEnd(7)} ${r.t}`); }
      for (const r of P.rumours || []) if (r.state && r.since === g.turn - 1) state[r.state] = (state[r.state] || 0) + 1; else if (!r.state && t === months - 1) open++;
      const seen = JSON.stringify(viewFor(g, P.id)); if (/"tales"/.test(seen) || /"lie"/.test(seen)) fail(`${who}: the desk was sent the truth`);
      const back = JSON.parse(JSON.stringify(g)) as Game; if (!back.pos[P.id].rumours) fail('a save lost its rumours');
    }
  }
}
for (const [arch, seed] of [['warden', 3], ['captain', 11], ['company', 5]] as const) live(createGame({ seed, name: 't', house: 'Ear', faction: 1 + (seed % 4), arch, cadenceH: 0, maxTurns: 40 }), 26, `closed ${arch}`);
for (const [arch, seed] of [['warden', 21], ['hero', 8], ['captain', 4], ['company', 17]] as const) live(createWorld({ seed, name: 't', cadenceH: 0, founder: { house: 'Ear', faction: 1 + (seed % 4), arch, player: 'p' } as any }), 26, `world ${arch}`);

// the die: every face about as often, and a chance in a hundred kept to within half a face
const g = createGame({ seed: 9, name: 'd', house: 'Dice', faction: 1, arch: 'company', cadenceH: 0, maxTurns: 12 }), c = Object.values(g.chars).find(x => x.pos === g.player)!, faces = new Array(21).fill(0);
for (const chance of [5, 20, 35, 50, 65, 80, 95]) { let ok = 0; const N = 20000; for (let i = 0; i < N; i++) { const r = throwDie(g, c, chance, 'test'); faces[r.d]++; if (r.ok) ok++; } const got = 100 * ok / N, want = 100 * (21 - needOf(chance)) / 20; if (Math.abs(got - want) > 1.6 || Math.abs(want - chance) > 2.6) fail(`a chance of ${chance} came out as ${got.toFixed(1)}`); }
if (faces[0] || faces.slice(1).some(n => Math.abs(n - 7000) > 420)) fail('the die is loaded: ' + faces.slice(1).join(' '));

// every chance meeting, every answer to it, and both ways it can go
const met: Record<string, number> = {}, ends: string[] = []; let calls = 0, months = 0;
for (const arch of ['warden', 'captain', 'company', 'hero']) for (const seed of [2, 6, 12]) {
  const w = createWorld({ seed, name: 't', cadenceH: 0, founder: { house: 'Door', faction: 1 + (seed % 4), arch, player: 'p' } as any });
  for (let t = 0; t < 14; t++) {
    const P = w.pos[w.player], D = atTheDoor(w, P); months++;
    if (P.meeting && !D && P.alive) fail(`${arch}: a meeting (${P.meeting.k}) that nobody can see`);
    if (D) {
      calls++; met[D.k] = (met[D.k] || 0) + 1; if (/[{}]|undefined|NaN/.test(D.t + D.title + D.name)) fail(`${D.k}: ${D.t}`);
      for (const a of D.answers) { if (a.by && (!a.who || !(a.odds! >= 5 && a.odds! <= 95))) fail(`${D.k}: nobody for “${a.l}”`); }
      // try each answer on a copy, a few times over
      for (const a of D.answers) for (let i = 0; i < 3; i++) {
        const c = JSON.parse(JSON.stringify(w)) as Game, Q = c.pos[P.id]; c.rng = i * 977 + t; const before = Q.crowns;
        Q.orders.push({ uid: c.nextId++, code: 'B21', who: 0, p: { answer: a.i } }); processTurn(c);
        const r = Q.reports[Q.reports.length - 1], line = r.sections.flatMap(s => s.entries).find(e => e.k === 'p' && e.t.startsWith(D.title + ':')) as { t: string } | undefined;
        if (!line && !a.dear) fail(`${D.k}: “${a.l}” left no line in the report`); if (line && /[{}]|undefined|NaN/.test(line.t)) fail(line.t); if (line) ends.push(line.t);
        if (Q.meeting?.turn !== undefined && Q.meeting.turn !== c.turn) fail(`${D.k}: yesterday’s caller is still at the door`); void before;
        if (a.by && !a.dear && r.rolls?.length !== 1) fail(`${D.k}: “${a.l}” threw ${r.rolls?.length || 0} dice`);
      }
    }
    processTurn(w);
  }
}
for (const k of Object.keys(SCENES)) if (!met[k]) console.log(`(not met this time: ${k})`);
if (process.argv.includes('--ends')) console.log([...new Set(ends)].sort().join('\n'));

if (process.argv.includes('--words')) console.log([...new Set(sample)].sort().join('\n'));
console.log(`rumours ${all}, made up ${(100 * lies / all).toFixed(0)}%, already old when heard ${(100 * late / all).toFixed(0)}%, proved ${state.true || 0} true and ${state.false || 0} false, ${open} still open at the end`);
console.log(`heard in a month: ${perMonth.map((n, i) => `${i}: ${n || 0}`).join(', ')}`);
console.log(Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '));
console.log(`meetings in ${calls} of ${months} months, ${Object.keys(met).length} kinds of ${Object.keys(SCENES).length}, ${new Set(ends).size} different endings read`);
console.log(bad ? `${bad} wrong` : 'all well'); if (bad) process.exit(1);
