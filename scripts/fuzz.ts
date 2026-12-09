import { SPEC_LIST, allChars, allForces, createGame, exec, maxMP, processTurn, soldiers, type Game, type Order } from '../src/engine/index';
declare const process: any;

// A desk in a shared chronicle can send the server anything. This writes hostile orders by the thousand, carries out
// each alone, and looks for anything a player should not be able to get: broken numbers, goods or soldiers from
// nowhere, crowns out of another house's treasury.
// Run with: npm run fuzz [rounds]

const rounds = +(process.argv[2] || 6000);
let seed = 12345;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const pick = <T>(a: T[]): T => a[Math.floor(rnd() * a.length)];

const NUMS = [-1e15, -1e6, -1000, -7, -1, -0.5, 0, 0.5, 1, 2, 3, 7, 50, 100, 1000, 1e6, 1e15];
const STRS = ['', '-5', '1e9', 'abc', '__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf', '0', '12345678', '8'.repeat(40), 'pre', 'post', 'food', 'crowns', 'iron', 'militia', 'knights', 'war', 'all'];
const ODD = [null, true, false, [], [0, 0], [-1, -1], [1e9, 1e9], [3, 'x'], {}, { farm: -100, mine: 300 }, { farm: 1e9 }, { food: -500 }, { length: 5 }];

function wealth(g: Game, id: number) {
  const fs = allForces(g).filter(f => f.pos === id);
  return {
    crowns: g.pos[id].crowns, soldiers: fs.reduce((s, f) => s + soldiers(f), 0),
    goods: fs.reduce((s, f) => s + Object.values(f.stock).reduce((a, b) => a + b, 0), 0),
    chars: allChars(g).filter(c => c.pos === id && c.state !== 'dead').length,
    gear: allChars(g).filter(c => c.pos === id).reduce((s, c) => s + c.gear.length + c.spells.length, 0),
    stats: allChars(g).filter(c => c.pos === id).reduce((s, c) => s + c.cmb + c.tac + c.inf + Object.values(c.skills).reduce((a, b) => a + (b || 0), 0), 0),
    forces: fs.length, renown: g.pos[id].renown, pop: fs.reduce((s, f) => s + (f.loc?.pop || 0), 0),
  };
}
function broken(g: Game): string {
  const bad = (v: unknown) => typeof v !== 'number' || !Number.isFinite(v);
  for (const P of g.pos) if (bad(P.crowns) || bad(P.renown)) return `house ${P.name} crowns ${P.crowns} renown ${P.renown}`;
  for (const f of allForces(g)) {
    if (bad(f.x) || bad(f.y) || f.x < 0 || f.y < 0 || f.x >= g.w || f.y >= g.h || f.x % 1 || f.y % 1) return `force ${f.name} at ${f.x},${f.y}`;
    if (!Array.isArray(f.slots) || f.slots.length !== 8) return `force ${f.name} has ${f.slots?.length} slots`;
    for (const t of f.slots) if (t && (bad(t.n) || t.n <= 0 || t.n % 1 || bad(t.lvl) || bad(t.morale))) return `troop in ${f.name}: ${JSON.stringify(t)}`;
    for (const [k, v] of Object.entries(f.stock)) if (bad(v) || v < 0) return `stock ${k}=${v} in ${f.name}`;
    for (const [k, v] of Object.entries(f.wares || {})) if (bad(v) || v < 0) return `wares ${k}=${v} in ${f.name}`;
    if (bad(f.retreat) || bad(f.mp) || bad(f.enc?.max)) return `settings of ${f.name}`;
    if (f.loc) {
      const L = f.loc;
      if (bad(L.pop) || L.pop < 0 || bad(L.tax) || L.tax < 0 || L.tax > 100 || bad(L.rations) || bad(L.walls) || bad(L.prosperity) || bad(L.unrest)) return `holding ${f.name}: pop ${L.pop} tax ${L.tax} rations ${L.rations}`;
      const sum = Object.values(L.alloc).reduce((a, b) => a + b, 0);
      if (Object.values(L.alloc).some(v => bad(v) || v < 0) || sum > 100.5) return `labour of ${f.name}: ${JSON.stringify(L.alloc)}`;
      if (L.market) for (const [k, v] of Object.entries(L.market)) if (bad(v) || v < 0) return `market ${k}=${v} in ${f.name}`;
    }
  }
  for (const c of allChars(g)) {
    if (bad(c.cmb) || bad(c.tac) || bad(c.inf) || bad(c.wounds) || bad(c.acts) || bad(c.mana) || bad(c.favour) || !g.forces[c.force] && c.state !== 'dead') return `character ${c.name}: ${JSON.stringify({ cmb: c.cmb, acts: c.acts, force: c.force, state: c.state })}`;
    if (c.slot % 1 || c.slot < 0 || c.slot > 9) return `character ${c.name} in slot ${c.slot}`;
  }
  return '';
}

const found: Record<string, { n: number; eg: string }> = {};
const note = (kind: string, o: Order, detail: string) => { const k = `${kind} ${o.code}`; (found[k] ||= { n: 0, eg: `${detail} <- ${JSON.stringify(o).slice(0, 260)}` }).n++; };

const bases: string[] = [];
for (const [s, arch, turns] of [[3, 'warden', 4], [8, 'captain', 9], [5, 'company', 14]] as [number, string, number][]) {
  const g = createGame({ seed: s, name: 'fuzz', house: 'Fuzz', faction: 1 + (s % 4), arch, cadenceH: 0, maxTurns: 60 });
  g.pos[g.player].regent = true;
  for (let i = 0; i < turns; i++) { g.pos[g.player].regent = true; processTurn(g); }
  g.pos[g.player].crowns += 3000;
  bases.push(JSON.stringify(g));
}

let thrown = 0;
for (let i = 0; i < rounds; i++) {
  const g = JSON.parse(pick(bases)) as Game, me = g.player;
  const ids = { mineF: allForces(g).filter(f => f.pos === me).map(f => f.id), theirF: allForces(g).filter(f => f.pos !== me).map(f => f.id), mineC: allChars(g).filter(c => c.pos === me).map(c => c.id), theirC: allChars(g).filter(c => c.pos !== me).map(c => c.id) };
  const anyId = () => pick([pick(ids.mineF), pick(ids.theirF), pick(ids.mineC), pick(ids.theirC), 0, 1, -1, 999999, me]);
  const spec = pick(SPEC_LIST);
  const who = rnd() < 0.75 ? (spec.sponsor === 'char' ? pick(ids.mineC) : spec.sponsor === 'pos' ? 0 : pick(ids.mineF)) : anyId();
  const o: Order = { uid: 1, code: spec.code, who, p: {} };
  const value = (q?: (typeof spec.params)[number]): unknown => {
    const r = rnd();
    if (q?.opts && r < 0.45) { try { const list = q.opts(g, o); if (list.length) return pick(list).v; } catch { /* a view may lack what the option list wants */ } }
    if (r < 0.6) return pick(NUMS);
    if (r < 0.72) return anyId();
    if (r < 0.88) return pick(STRS);
    if (r < 0.94) return pick(ODD);
    return q?.def;
  };
  for (const q of spec.params) if (rnd() < 0.9) o.p[q.key] = value(q);
  for (const k of ['when', 'n', 'slot', 'to', 'target', 'char', 'path', 'alloc', 'spot', 'good', 'kind', 'item', 'spell', 'faction', 'crowns', 'price', 'mode']) if (rnd() < 0.08) o.p[k] = value();
  if (spec.params.some(q => q.type === 'path') && rnd() < 0.5) o.p.path = Array.from({ length: Math.floor(rnd() * 12) }, () => Math.floor(rnd() * 10)).join('');

  for (const c of allChars(g)) c.acts = 3;
  for (const f of allForces(g)) { f.moved = false; f.milDone = false; f.mp = f.type === 'field' ? maxMP(g, f) : 0; }
  g.cur = { [me]: { turn: g.turn, date: '', sections: [] } };
  const others = g.pos.map(p => p.crowns), before = wealth(g, me), order = JSON.parse(JSON.stringify(o)) as Order;
  try { exec(g, me, order); } catch (e: any) { thrown++; note('THROWN', o, String(e?.message || e)); continue; }
  const text = JSON.stringify(g.cur[me]);
  if (/garbled/.test(text)) note('garbled', o, text.match(/garbled[^"]{0,120}/)?.[0] || '');
  if (/NaN|undefined|Infinity|\[object/.test(text)) note('BAD TEXT', o, text.match(/.{0,80}(NaN|undefined|Infinity|\[object).{0,40}/)?.[0] || '');
  const b = broken(g); if (b) note('BROKEN', o, b);
  const after = wealth(g, me);
  const paid = before.crowns - after.crowns;
  if (after.crowns > before.crowns) note('crowns up', o, `+${after.crowns - before.crowns}`);
  if (after.soldiers > before.soldiers && paid <= 0) note('soldiers up, nothing paid', o, `+${after.soldiers - before.soldiers}`);
  if (after.goods > before.goods + 0.5 && paid <= 0) note('goods up, nothing paid', o, `+${Math.round(after.goods - before.goods)}`);
  if (after.chars > before.chars && paid <= 0) note('characters up, nothing paid', o, `+${after.chars - before.chars}`);
  if (after.gear > before.gear && paid <= 0) note('gear up, nothing paid', o, `+${after.gear - before.gear}`);
  if (after.stats > before.stats) note('skills up', o, `+${after.stats - before.stats}`);
  if (after.forces > before.forces + 1) note('forces up', o, `+${after.forces - before.forces}`);
  if (after.renown > before.renown) note('renown up', o, `+${after.renown - before.renown}`);
  if (after.pop > before.pop) note('people up', o, `+${after.pop - before.pop}`);
  g.pos.forEach((p, k) => { if (k !== me && p.crowns < others[k]) note('ANOTHER TREASURY DOWN', o, `${p.name} ${p.crowns - others[k]}`); });
}

const keys = Object.keys(found).sort();
for (const k of keys) console.log(`${String(found[k].n).padStart(5)}  ${k}\n         ${found[k].eg}`);
console.log(`${rounds} hostile orders carried out, ${thrown} threw past the order desk, ${keys.filter(k => /^(BROKEN|THROWN|BAD TEXT|ANOTHER)/.test(k)).length} kinds of real damage`);
