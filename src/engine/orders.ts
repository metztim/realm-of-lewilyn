import type { Game, Order, Position, Character, Force, Troop } from './types';
import { FREE, WILD } from './types';
import { TROOPS, GOODS, ITEMS, SPELLS, GUILDS, STATNAME, JOBLIST, JOBS, MONSTERS, DEEDS, TERRAIN, RACES, LOCKIND, FACTIONS } from './data';
import {
  rnd, ri, pick, clamp, dist, inb, prov, moveCost, forcesAt, siteAt, locAt, charsIn, captivesIn, commander, soldiers, stat, forceStr, friendly, hostile, warKey, fac,
  add, stockWeight, capacity, maxMP, newForce, say, sayE, tide, oddsWord, fmt, reveal, seenOf, renown, feat, flee, removeForce, fname, cname, pname, coord, DIRS, DIRNAME,
  ownForces, ownLocs, ownChars, allForces, allChars, isWinter, forceKind, tally, ev, tideNear, deedLimit, throwDie,
} from './util';
import { askOdds, askedOut, news, tale, TALES } from './rumour';
import { answer, atTheDoor } from './meeting';
import { duel, pledge, openContests, callContest, knows } from './contests';
import { battle, type BattleResult } from './combat';
import { claim } from './deeds';
import { troop } from './worldgen';

export interface Opt { v: any; l: string }
export interface Param { key: string; label: string; type: 'choice' | 'num' | 'text' | 'path' | 'alloc' | 'spot'; opts?: (g: Game, o: Order) => Opt[]; def?: any; min?: number; max?: number; show?: (o: Order) => boolean; hint?: string; /** A choice whose values are not whole numbers. */ frac?: boolean }
export interface Ctx { P: Position; c?: Character; f: Force }
export interface Spec { /** Only a house of this kind may give the order. */ only?: 'hero'; code: string; name: string; phase: 'basic' | 'act' | 'mil' | 'move' | 'prod'; sponsor: 'char' | 'force' | 'field' | 'loc' | 'pos'; acts?: number; params: Param[]; help: string; odds?: (g: Game, o: Order) => number | null; run: (g: Game, o: Order, X: Ctx) => string | void }

// ---------- option helpers (used by the order desk and by validation) ----------
const SF = (g: Game, o: Order): Force | undefined => g.forces[o.who] || g.forces[g.chars[o.who]?.force];
const OWNER = (g: Game, o: Order): number => g.forces[o.who]?.pos ?? g.chars[o.who]?.pos ?? g.player;
const fo = (f: Force): Opt => ({ v: f.id, l: `${f.name} (F${f.id}, ${forceKind(f).toLowerCase()})` });
const co = (c: Character): Opt => ({ v: c.id, l: `${c.name} (C${c.id}, ${c.role})` });
const here = (g: Game, o: Order, pred: (f: Force) => boolean): Force[] => { const f = SF(g, o); return f ? forcesAt(g, f.x, f.y).filter(x => pred(x)) : []; };
const friendsHere = (g: Game, o: Order) => here(g, o, x => x.id !== SF(g, o)!.id && x.type !== 'lair' && friendly(g, OWNER(g, o), x.pos)).map(fo);
const ownHere = (g: Game, o: Order, self = false) => here(g, o, x => (self || x.id !== o.who) && x.pos === OWNER(g, o)).map(fo);
const othersHere = (g: Game, o: Order, type?: string) => here(g, o, x => x.pos !== OWNER(g, o) && (!type || x.type === type)).map(fo);
const slotOpts = (f?: Force): Opt[] => f ? f.slots.map((t, i) => ({ v: i + 1, l: `Slot ${i + 1}: ${t ? `${t.n} ${TROOPS[t.kind].name} (level ${t.lvl})` : 'empty'}` })) : [];
const charsHere = (g: Game, o: Order, pred: (c: Character) => boolean) => { const f = SF(g, o); if (!f) return []; const ids = new Set(forcesAt(g, f.x, f.y).map(x => x.id)); return allChars(g).filter(c => ids.has(c.force) && pred(c)).map(co); };
const WHEN: Param = { key: 'when', label: 'When', type: 'choice', def: 'pre', opts: () => [{ v: 'pre', l: 'Before movement' }, { v: 'post', l: 'After movement' }] };
const WHEN_POST: Param = { ...WHEN, def: 'post' };

export function putTroops(f: Force, t: Troop, slot = 0): boolean {
  let i = slot > 0 && (!f.slots[slot - 1] || (f.slots[slot - 1]!.kind === t.kind && f.slots[slot - 1]!.race === t.race)) ? slot - 1 : f.slots.findIndex(s => s && s.kind === t.kind && s.race === t.race);
  if (i < 0) i = f.slots.findIndex(s => !s);
  if (i < 0) return false;
  const s = f.slots[i];
  if (!s) f.slots[i] = { ...t };
  else { const n = s.n + t.n; s.lvl = Math.max(1, Math.round((s.lvl * s.n + t.lvl * t.n) / n)); s.morale = (s.morale * s.n + t.morale * t.n) / n; s.n = n; }
  return true;
}

// ---------- war and peace ----------
export function declareWar(g: Game, fa: number, fb: number, why: string) {
  if (fa === fb || fa < 1 || fb < 1 || fa > 4 || fb > 4 || g.war[warKey(fa, fb)]) return;
  g.war[warKey(fa, fb)] = g.turn; delete g.peaceSince[warKey(fa, fb)];
  tide(g, `WAR. ${FACTIONS[fa].name} and ${FACTIONS[fb].name} are at war. ${why}`);
  for (const p of g.pos) for (const q of g.pos) if (p.faction === fa && q.faction === fb) { p.regard[q.id] = Math.min(p.regard[q.id] ?? 0, -30); q.regard[p.id] = Math.min(q.regard[p.id] ?? 0, -30); }
}
export function makePeace(g: Game, fa: number, fb: number) {
  if (!g.war[warKey(fa, fb)]) return;
  delete g.war[warKey(fa, fb)]; g.peaceSince[warKey(fa, fb)] = g.turn;
  tide(g, `PEACE. ${FACTIONS[fa].name} and ${FACTIONS[fb].name} have laid down their quarrel.`);
}

// ---------- battles and their aftermath ----------
function reportBattle(g: Game, r: BattleResult, a: Force, d: Force) {
  for (const pos of new Set([a.pos, d.pos])) for (const e of r.entries) sayE(g, pos, 'battles', e);
  for (const c of r.dead) { c.feats.died = g.turn; say(g, c.pos, 'chars', `${cname(c)} was slain in battle.`, 'bad', `C${c.id}`); if (c.main) news(g, `${c.name}, head of ${pname(g, c.pos)}, has fallen in battle.`, { k: 'death', x: a.x, y: a.y, a: c.pos, name: c.name }); }
  const W = r.atkWon ? r.aChars : r.dChars, loserPos = r.atkWon ? d.pos : a.pos;
  for (const c of W) { feat(c, 'wins'); if (fac(g, loserPos) === 5) feat(c, 'ashwins'); }
  tally(g, a.pos, 'slain', r.dLoss); tally(g, d.pos, 'slain', r.aLoss);
  if (fac(g, d.pos) === 5) tally(g, a.pos, 'ashslain', r.dLoss); if (fac(g, a.pos) === 5) tally(g, d.pos, 'ashslain', r.aLoss);
  const what = `${a.name} of ${pname(g, a.pos)} ${r.atkWon ? 'beat' : 'was beaten by'} ${d.name}${d.pos > 1 ? ' of ' + pname(g, d.pos) : ''}`;
  if (d.type !== 'lair' && a.pos > 1 && r.aLoss + r.dLoss >= 25) tale(g, { k: 'battle', x: a.x, y: a.y, a: r.atkWon ? a.pos : d.pos, b: loserPos, n: r.aLoss + r.dLoss, told: Object.fromEntries([a.pos, d.pos].map(p => [p, 0])) });
  for (const id of witnesses(g, a.x, a.y, 3, [a.pos, d.pos])) ev(g, id, { k: 'battle', x: a.x, y: a.y, t: what, won: id === a.pos ? r.atkWon : id === d.pos ? !r.atkWon : r.atkWon });
}
/** The houses with a living hand at the desk that could see something happen at a place: the parties, and any with a banner near. */
function witnesses(g: Game, x: number, y: number, r: number, parties: number[] = []): number[] {
  const out = new Set<number>();
  if (!g.cur) return [];
  for (const p of parties) if (g.cur[p]) out.add(p);
  for (const f of allForces(g)) if (g.cur[f.pos] && dist(f.x, f.y, x, y) <= r) out.add(f.pos);
  return [...out];
}
function retreatForce(g: Game, f: Force) {
  if (f.type !== 'field') return;
  const home = g.forces[g.pos[f.pos].home];
  let best: number[] | null = null, bd = Infinity;
  for (const [dx, dy] of DIRS) {
    const x = f.x + dx, y = f.y + dy;
    if (!inb(g, x, y) || prov(g, x, y).t === 'water') continue;
    if (forcesAt(g, x, y).some(o => hostile(g, f.pos, o.pos) && soldiers(o) > 0)) continue;
    const d = home ? dist(x, y, home.x, home.y) + rnd(g) * 0.5 : rnd(g);
    if (d < bd) { bd = d; best = [x, y]; }
  }
  if (best) { f.x = best[0]; f.y = best[1]; }
  f.mp = 0; f.mil = '';
}
function captureChars(g: Game, loser: Force, winner: Force, chance = 0.5) {
  const wk = g.pos[winner.pos].kind;
  for (const c of charsIn(g, loser.id)) {
    if (c.pos <= 1) continue;
    if ((wk === 'player' || wk === 'ai') && winner.pos !== c.pos && (c.wounds >= 40 || loser.type === 'location') && rnd(g) < chance) {
      c.state = 'captive'; c.force = winner.id; c.slot = 0;
      say(g, c.pos, 'chars', `${cname(c)} was taken captive by ${pname(g, winner.pos)}.`, 'bad', `C${c.id}`);
      say(g, winner.pos, 'chars', `${fname(winner)} took ${cname(c)} of ${pname(g, c.pos)} captive.`, 'good');
    }
  }
}
function loot(g: Game, from: Force, to: Force, share: number): string {
  const got: string[] = [];
  let room = capacity(g, to) - stockWeight(to);
  for (const [k, n] of Object.entries(from.stock)) {
    let m = Math.floor(n * share); if (m <= 0) continue;
    if (k === 'crowns') { g.pos[to.pos].crowns += m; add(from.stock, k, -m); got.push(`${fmt(m)} crowns`); continue; }
    if (to.type === 'field' && k !== 'horses' && !ITEMS[k]) m = Math.max(0, Math.min(m, Math.floor(room)));
    if (m <= 0) continue;
    add(from.stock, k, -m); add(to.stock, k, m); room -= m; got.push(`${fmt(m)} ${(GOODS[k]?.name || ITEMS[k]?.name || k).toLowerCase()}`);
  }
  return got.join(', ');
}
export function cleanup(g: Game) {
  for (const f of allForces(g)) if (f.type === 'field' && soldiers(f) === 0 && !allChars(g).some(c => c.force === f.id && c.state !== 'dead')) {
    const L = locAt(g, f.x, f.y);
    if (L && L.pos === f.pos) for (const [k, n] of Object.entries(f.stock)) add(L.stock, k, n);
    removeForce(g, f);
  }
}
export function engageField(g: Game, a: Force, d: Force, surprise = false): boolean {
  const p = prov(g, a.x, a.y), L = locAt(g, a.x, a.y);
  const r = battle(g, a, d, { kind: 'field', place: L ? `${L.name} (${coord(a.x, a.y)})` : coord(a.x, a.y), terrain: p.t, surprise: surprise || a.mode === 'veil' });
  reportBattle(g, r, a, d);
  const W = r.atkWon ? a : d, Z = r.atkWon ? d : a;
  renown(g, null, W.pos, clamp(Math.round((r.atkWon ? r.dLoss : r.aLoss) / 40), 1, 8));
  if (g.pos[d.pos].regard[a.pos] !== undefined) g.pos[d.pos].regard[a.pos] -= 15;
  if (Z.type === 'field') {
    captureChars(g, Z, W);
    if (W.type === 'field' || W.type === 'location') { const got = loot(g, Z, W, 0.6); if (got) say(g, W.pos, 'forces', `${fname(W)} took from the beaten enemy: ${got}.`, 'good', `F${W.id}`); }
    if (soldiers(Z) === 0 && !charsIn(g, Z.id).length) removeForce(g, Z); else retreatForce(g, Z);
  }
  return r.atkWon;
}

export function takeLocation(g: Game, L: Force, newPos: number, how: 'storm' | 'sway' | 'revolt') {
  const old = L.pos, loc = L.loc!;
  for (const c of allChars(g)) if (c.force === L.id && c.pos === old && c.state === 'ok' && old > 1) {
    if (how === 'storm' && rnd(g) < 0.4 && newPos > 1) { c.state = 'captive'; c.slot = 0; say(g, old, 'chars', `${cname(c)} was taken captive in the fall of ${L.name}.`, 'bad', `C${c.id}`); say(g, newPos, 'chars', `${cname(c)} of ${pname(g, old)} was taken captive in ${L.name}.`, 'good'); }
    else { L.pos = newPos; flee(g, c); L.pos = old; }
  }
  for (const c of captivesIn(g, L.id)) if (friendly(g, c.pos, newPos)) { L.pos = newPos; flee(g, c); say(g, c.pos, 'chars', `${cname(c)} was freed from captivity in ${L.name}.`, 'good', `C${c.id}`); }
  L.pos = newPos; loc.steward = 0; loc.sway = {}; loc.held = 0; loc.siege = 0;
  if (how === 'storm') { for (let i = 0; i < 8; i++) L.slots[i] = null; loc.unrest = clamp(loc.unrest + 30, 0, 100); loc.prosperity -= 25; loc.pop = Math.round(loc.pop * 0.92); }
  const O = g.pos[old];
  if (old > 1) {
    if (O.home === L.id) { const alt = ownLocs(g, old)[0]; O.home = alt ? alt.id : 0; const take = Math.round(O.crowns * 0.25); O.crowns -= take; if (newPos > 1) g.pos[newPos].crowns += take; }
    if (O.regard[newPos] !== undefined) O.regard[newPos] -= 40;
    say(g, old, 'holdings', `${L.name} is lost to ${pname(g, newPos)}.`, 'bad');
  }
  if (newPos > 1 && !g.forces[g.pos[newPos].home]) g.pos[newPos].home = L.id;
  const verb = how === 'storm' ? 'has fallen to' : how === 'sway' ? 'has sworn itself to' : 'has risen and declared for';
  // Who holds a Seat decides a closed chronicle, and the heralds ride through the night with it. Everything else travels as fast as a cart.
  const cry = `${loc.seat ? 'The Seat of ' : ''}${L.name} ${verb} ${pname(g, newPos)}.`;
  if (loc.seat && !g.world) tide(g, cry); else if (loc.seat || loc.kind === 'town' || loc.kind === 'castle' || old > 1) news(g, cry, { k: 'fall', x: L.x, y: L.y, f: L.id, a: newPos, b: old, name: L.name });
  for (const id of witnesses(g, L.x, L.y, 3, [old, newPos])) ev(g, id, { k: 'mark', x: L.x, y: L.y, t: `${L.name} ${verb} ${pname(g, newPos)}`, tone: id === newPos ? 'good' : id === old ? 'bad' : 'info' });
}

function assault(g: Game, f: Force, L: Force, mode: 'conquer' | 'sack', garrison: number): string | void {
  const P = g.pos[f.pos];
  if (friendly(g, f.pos, L.pos)) return '!you cannot attack a friend';
  if (mode === 'conquer' && P.arch === 'hero') return '!a band keeps no walls. It can sack a holding, but not hold one';
  if (soldiers(f) === 0 && soldiers(L) > 30) return '!a party without soldiers cannot storm a garrisoned holding';
  if (L.pos > 1 && !hostile(g, f.pos, L.pos)) declareWar(g, P.faction, fac(g, L.pos), `${P.name} attacked ${L.name} without a declaration.`);
  for (const o of forcesAt(g, f.x, f.y)) if (o.type === 'field' && o.mil === 'patrol' && o.pos !== f.pos && (o.guard === L.id || (soldiers(o) > 0 && friendly(g, o.pos, L.pos))) && g.forces[o.id] && g.forces[f.id]) {
    if (engageField(g, o, f)) { say(g, f.pos, 'forces', `${fname(f)} was intercepted before ${L.name} by ${o.name} and driven off.`, 'bad', `F${f.id}`); return; }
  }
  if (!g.forces[f.id]) return;
  const loc = L.loc!, walls = Math.max(0, loc.walls - loc.breach), oldPos = L.pos;
  const r = battle(g, f, L, { kind: 'assault', walls, place: `${L.name} (${coord(L.x, L.y)})`, terrain: prov(g, L.x, L.y).t });
  reportBattle(g, r, f, L);
  if (g.pos[oldPos].regard[f.pos] !== undefined) g.pos[oldPos].regard[f.pos] -= 30;
  if (!r.atkWon) { loc.prosperity -= 5; say(g, f.pos, 'forces', `${fname(f)} failed to carry ${L.name}.`, 'bad', `F${f.id}`); say(g, oldPos, 'holdings', `${L.name} beat off an assault by ${pname(g, f.pos)}.`, 'good'); if (soldiers(f) === 0 && !charsIn(g, f.id).length) removeForce(g, f); return; }
  for (const c of r.aChars) if (loc.walls >= 3) feat(c, 'walls');
  renown(g, null, f.pos, loc.seat ? 20 : loc.kind === 'hamlet' ? 2 : 6);
  if (mode === 'sack') {
    const got = loot(g, L, f, 0.5), coin = Math.round(loc.pop * 0.25);
    P.crowns += coin; loc.pop = Math.round(loc.pop * 0.85); loc.prosperity -= 40; loc.unrest = clamp(loc.unrest + 20, 0, 100);
    say(g, f.pos, 'forces', `${fname(f)} sacked ${L.name}: ${fmt(coin)} crowns${got ? ', ' + got : ''}.`, 'good', `F${f.id}`);
    say(g, oldPos, 'holdings', `${L.name} was sacked by ${pname(g, f.pos)}.`, 'bad');
    news(g, `${L.name} has been sacked by ${pname(g, f.pos)}.`, { k: 'sack', x: L.x, y: L.y, f: L.id, a: f.pos, b: oldPos, name: L.name });
    for (const q of g.pos) if (q.kind === 'ai' && q.faction !== 5 && q.regard[f.pos] !== undefined) q.regard[f.pos] -= 3;
    return;
  }
  takeLocation(g, L, f.pos, 'storm');
  say(g, f.pos, 'forces', `${fname(f)} has taken ${L.name}. Its people are sullen; garrison it and appoint a steward.`, 'good', `F${f.id}`);
  const gi = garrison - 1;
  if (gi >= 0 && f.slots[gi]) { L.slots[0] = f.slots[gi]; f.slots[gi] = null; }
}

function encounter(g: Game, f: Force): 'go' | 'stop' {
  for (const o of forcesAt(g, f.x, f.y)) {
    if (!g.forces[f.id]) return 'stop';
    if (o.type !== 'field' || o.pos === f.pos || !g.forces[o.id] || !hostile(g, f.pos, o.pos) || f.mode === 'veil') continue;
    const sf = forceStr(g, f), so = forceStr(g, o);
    if (f.enc.resp === 'attack' && so <= (sf * f.enc.max) / 100 && soldiers(f) + charsIn(g, f.id).length > 0) {
      if (!engageField(g, f, o)) return 'stop';
      f.mp -= 10; continue;
    }
    const wants = o.mil === 'patrol' || o.enc.resp === 'attack';
    if (wants && sf <= (so * (o.mil === 'patrol' ? 150 : o.enc.max)) / 100 && !((f.mode === 'stealth' || f.enc.resp === 'evade') && rnd(g) < 0.5)) {
      if (engageField(g, o, f)) return 'stop';
      f.mp -= 10; continue;
    }
    if (o.enc.resp === 'block' && sf <= so * 10 && soldiers(o) > 0 && !(f.enc.resp === 'evade' && rnd(g) < 0.5)) {
      say(g, f.pos, 'forces', `${fname(f)} was blocked at ${coord(f.x, f.y)} by ${o.name} of ${pname(g, o.pos)} and halted.`, 'bad', `F${f.id}`);
      say(g, o.pos, 'forces', `${fname(o)} blocked ${f.name} of ${pname(g, f.pos)} at ${coord(f.x, f.y)}.`, 'info', `F${o.id}`);
      return 'stop';
    }
  }
  return g.forces[f.id] ? 'go' : 'stop';
}
export const sightR = (g: Game, f: Force) => 1 + (charsIn(g, f.id).some(c => stat(c, 'wood') >= 4) ? 1 : 0) + Math.max(0, ...charsIn(g, f.id).map(c => stat(c, 'sight')));

export function march(g: Game, f: Force, path: string, mode: string): string | void {
  if (f.type !== 'field') return '!only field forces can march';
  if (!path) return '!no route was given';
  if (f.mode !== 'veil') f.mode = mode === 'forced' || mode === 'stealth' ? mode : 'march';
  let mp = maxMP(g, f) * (mode === 'forced' ? 1.3 : mode === 'stealth' ? 0.7 : 1);
  if (stockWeight(f) > capacity(g, f)) { mp *= 0.5; say(g, f.pos, 'forces', `${fname(f)} is overburdened and moves at half pace.`, 'bad', `F${f.id}`); }
  if (f.mil === 'siege') f.mil = '';
  if (mode === 'forced') for (const t of f.slots) if (t) t.morale = Math.max(40, t.morale - 5);
  f.mp = mp;
  const sx = f.x, sy = f.y; let steps = 0, why = '';
  const r = sightR(g, f);
  for (const ch of path) {
    const k = +ch - 1; if (!(k >= 0 && k < 8)) break;
    const nx = f.x + DIRS[k][0], ny = f.y + DIRS[k][1];
    if (!inb(g, nx, ny) || prov(g, nx, ny).t === 'water') { why = 'the way is barred by water'; break; }
    const c = moveCost(g, f.x, f.y, nx, ny);
    if (c > f.mp + 0.01) { why = 'the month ran out'; break; }
    f.x = nx; f.y = ny; f.mp -= c; f.moved = true; steps++;
    reveal(g, f.pos, nx, ny, r, 1);
    if (encounter(g, f) === 'stop') { why = 'it met an enemy'; break; }
  }
  if (steps && g.cur) {
    const pts: number[][] = [[sx, sy]]; { let x = sx, y = sy; for (const ch of path.slice(0, steps)) { x += DIRS[+ch - 1][0]; y += DIRS[+ch - 1][1]; pts.push([x, y]); } }
    ev(g, f.pos, { k: 'march', name: f.name, own: true, pts });
    if (f.mode !== 'veil' && !(f.mode === 'stealth' && rnd(g) < 0.5)) {
      const eyes = allForces(g).filter(o => o.pos !== f.pos && g.cur![o.pos]);
      for (const id of new Set(eyes.map(o => o.pos))) {
        const mine = eyes.filter(o => o.pos === id), seen = pts.filter(p => mine.some(o => dist(o.x, o.y, p[0], p[1]) <= 2));
        if (seen.length > 1) ev(g, id, { k: 'march', name: `${f.name} of ${pname(g, f.pos)}`, own: false, pts: seen });
      }
    }
  }
  if (!g.forces[f.id]) return;
  const L = siteAt(g, f.x, f.y);
  say(g, f.pos, 'forces', `${fname(f)} ${mode === 'forced' ? 'force-marched' : mode === 'stealth' ? 'moved by stealth' : 'marched'} ${steps} province${steps === 1 ? '' : 's'} from ${coord(sx, sy)} to ${coord(f.x, f.y)} (${TERRAIN[prov(g, f.x, f.y).t].name.toLowerCase()}${L && g.pos[f.pos].seen[L.id] || (L && L.pos === f.pos) ? ', at ' + L.name : ''})${steps < path.length ? `, short of its goal because ${why || 'the route ended'}` : ''}.`, steps < path.length ? 'info' : undefined, `F${f.id}`);
}

// ---------- covert work ----------
function guardOf(g: Game, t: Force): number { const L = t.loc; return Math.min(20, soldiers(t) / 40) + (L ? L.walls * 3 + (L.guilds.find(x => x.kind === 'den')?.lvl || 0) * 8 : 0); }
function covertOdds(g: Game, o: Order, base = 35, key = 'target'): number | null {
  const c = g.chars[o.who], t = g.forces[+o.p[key]] || (g.chars[+o.p.char] && g.forces[g.chars[+o.p.char].force]);
  if (!c || !t) return null;
  return clamp(Math.round(base + stat(c, 'shadow') * 6 - guardOf(g, t)), 3, 95);
}
function covertTry(g: Game, c: Character, t: Force, chance: number, what: string): boolean {
  const r = throwDie(g, c, chance, `${what} at ${t.name}`);
  if (r.ok) { feat(c, 'covert'); return true; }
  if (r.d === 1 || r.d <= r.need - 7) {
    const tk = g.pos[t.pos].kind;
    if ((tk === 'ai' || tk === 'player') && rnd(g) < 0.5 && t.type !== 'lair') { c.state = 'captive'; c.force = t.id; c.slot = 0; say(g, c.pos, 'chars', `${cname(c)} was caught trying to ${what} at ${t.name} and is held captive there.`, 'bad', `C${c.id}`); say(g, t.pos, 'chars', `Your guards at ${t.name} caught ${c.name} of ${pname(g, c.pos)} in the act. The spy is in your cells.`, 'good'); }
    else { c.wounds = Math.min(95, c.wounds + 30); say(g, c.pos, 'chars', `${cname(c)} was discovered trying to ${what} at ${t.name} and cut a way out, wounded.`, 'bad', `C${c.id}`); say(g, t.pos, 'chars', `An intruder was driven off at ${t.name}.`, 'info'); }
    if (g.pos[t.pos].regard[c.pos] !== undefined) g.pos[t.pos].regard[c.pos] -= 20;
  } else say(g, c.pos, 'chars', `${cname(c)} could not ${what} at ${t.name}, but was not seen.`, 'info', `C${c.id}`);
  return false;
}

function study(g: Game, c: Character, what: string, gain: number): string {
  const cur = what === 'cmb' ? c.cmb : what === 'tac' ? c.tac : what === 'inf' ? c.inf : (c.skills as any)[what] || 0;
  if (cur >= 15) return 'has nothing more to learn there';
  c.xp[what] = (c.xp[what] || 0) + gain;
  const need = 60 + 30 * cur;
  if (c.xp[what] >= need) {
    c.xp[what] -= need;
    if (what === 'cmb') c.cmb++; else if (what === 'tac') c.tac++; else if (what === 'inf') c.inf++; else (c.skills as any)[what] = cur + 1;
    return `rises to ${STATNAME[what]} ${cur + 1}`;
  }
  return `studies ${STATNAME[what]} (${Math.round((c.xp[what] / need) * 100)}% of the way to ${cur + 1})`;
}
const guildHere = (g: Game, f: Force, kind: string) => { const L = locAt(g, f.x, f.y); const gd = L?.loc!.guilds.find(x => x.kind === kind); return L && gd && !hostile(g, f.pos, L.pos) ? { L, lvl: gd.lvl } : null; };
const ransomOf = (c: Character) => 100 + c.renown * 8 + (c.cmb + c.tac + c.inf) * 10;
const workCost: Record<string, (lvl: number) => { crowns: number; timber: number; stone: number; need: number }> = {
  walls: l => ({ crowns: 0, timber: 0, stone: 60 * (l + 1), need: 120 * (l + 1) }),
  guild: () => ({ crowns: 500, timber: 60, stone: 40, need: 200 }),
  up: l => ({ crowns: 500 * l, timber: 40 * l, stone: 40 * l, need: 200 * l }),
  market: () => ({ crowns: 350, timber: 40, stone: 0, need: 120 }),
};
function startWork(g: Game, X: Ctx, kind: string, base: string, lvl: number): string | void {
  const L = X.f.loc!; const c = workCost[base](lvl);
  if (L.works.length >= 3) return '!the labourers already have three works in hand';
  if (L.works.some(w => w.kind === kind)) return '!that work is already in hand';
  if (X.P.crowns < c.crowns) return `!it needs ${c.crowns} crowns`;
  if ((X.f.stock.timber || 0) < c.timber || (X.f.stock.stone || 0) < c.stone) return `!it needs ${c.timber} timber and ${c.stone} stone in the holding`;
  X.P.crowns -= c.crowns; add(X.f.stock, 'timber', -c.timber); add(X.f.stock, 'stone', -c.stone);
  L.works.push({ kind, need: c.need, done: 0 });
  say(g, X.P.id, 'holdings', `${X.f.name}: work begins (${workName(kind)}). It needs ${c.need} days of labour.`, 'info');
}
export const workName = (k: string) => k === 'walls' ? 'raise the walls a level' : k === 'market' ? 'lay out a marketplace' : k.startsWith('guild:') ? `found a ${GUILDS[k.slice(6)].name.toLowerCase()}` : `enlarge the ${GUILDS[k.slice(3)].name.toLowerCase()}`;
export const marketPrice = (L: Force, k: string) => { const base = GOODS[k]?.price ?? ITEMS[k]?.price ?? 5; if (ITEMS[k]) return base; const target = k === 'food' ? L.loc!.pop : 30 + L.loc!.pop / 60; return base * clamp(Math.pow((target + 10) / ((L.loc!.market?.[k] || 0) + 10), 0.6), 0.4, 3); };
const bestCommerce = (g: Game, f: Force) => Math.max(0, ...charsIn(g, f.id).map(c => stat(c, 'commerce')));
const marketHere = (g: Game, f: Force) => { const L = locAt(g, f.x, f.y); return L && L.loc!.market && !hostile(g, f.pos, L.pos) && !L.loc!.siege ? L : null; };
const tradeKeys = (L?: Force | null) => L ? Object.keys(L.loc!.market!).filter(k => (L.loc!.market![k] || 0) >= 1) : [];
const label = (k: string) => GOODS[k]?.name || ITEMS[k]?.name || (k === 'wares' ? 'Wares' : k === 'crowns' ? 'Crowns' : k);

const S: Spec[] = [
  // ======================= BASIC =======================
  { code: 'B1', name: 'Assign to battle slot', phase: 'basic', sponsor: 'char', help: 'Places a character in one of the eight battle slots of the force they are in, or in slot 9 as overall commander. Slots 1 to 5 are the front line, 6 to 8 the reserve. A leader lends Tactics to the soldiers in the slot and fights beside them.',
    params: [{ key: 'slot', label: 'Slot', type: 'choice', def: 9, opts: () => [{ v: 0, l: 'Unassigned (does not fight)' }, ...[1, 2, 3, 4, 5].map(i => ({ v: i, l: `Slot ${i} (front line)` })), ...[6, 7, 8].map(i => ({ v: i, l: `Slot ${i} (reserve)` })), { v: 9, l: 'Slot 9 (overall commander)' }] }],
    run(g, o, { c, f, P }) { const s = +o.p.slot; if (!(s >= 0 && s <= 9)) return '!no such slot'; if (f.pos !== P.id) return '!that character is not in a force of yours'; if (s > 0) for (const d of charsIn(g, f.id)) if (d.slot === s && d !== c) d.slot = 0; c!.slot = s; } },
  { code: 'B2', name: 'Appoint steward', phase: 'basic', sponsor: 'char', help: 'Makes the character steward of your holding in this province. A steward’s Stewardship raises production and their Influence keeps unrest down. The steward must stay in the holding.',
    params: [],
    run(g, o, { c, f, P }) { const L = locAt(g, f.x, f.y); if (!L || L.pos !== P.id) return '!there is no holding of yours here'; c!.force = L.id; c!.slot = 0; L.loc!.steward = c!.id; say(g, P.id, 'chars', `${cname(c!)} takes up the stewardship of ${L.name}.`, 'info', `C${c!.id}`); } },
  { code: 'B3', name: 'Join another force', phase: 'basic', sponsor: 'char', help: 'Moves the character into another friendly force in the same province.',
    params: [{ key: 'to', label: 'Into', type: 'choice', opts: (g, o) => here(g, o, x => x.id !== g.chars[o.who]?.force && x.type !== 'lair' && friendly(g, OWNER(g, o), x.pos)).map(fo) }],
    run(g, o, { c, f, P }) { const to = g.forces[+o.p.to]; if (!to || to.x !== f.x || to.y !== f.y || !friendly(g, P.id, to.pos) || to.type === 'lair') return '!no such friendly force here'; c!.force = to.id; c!.slot = 0; } },
  { code: 'B4', name: 'Transfer soldiers', phase: 'basic', sponsor: 'force', help: 'Moves soldiers from one slot to another force of yours (or an ally’s) in the same province. Soldiers of the same kind merge and average their level and morale.',
    params: [{ key: 'slot', label: 'From slot', type: 'choice', opts: (g, o) => slotOpts(g.forces[o.who]).filter(x => !x.l.endsWith('empty')) }, { key: 'to', label: 'To force', type: 'choice', opts: friendsHere }, { key: 'n', label: 'How many (0 = all)', type: 'num', def: 0, min: 0 }, { key: 'toSlot', label: 'Into slot', hint: '0 means the first slot that fits.', type: 'num', def: 0, min: 0, max: 8 }],
    run(g, o, { f, P }) { const i = +o.p.slot - 1, t = f.slots[i]; if (!t) return '!that slot is empty'; const to = g.forces[+o.p.to]; if (!to || to.id === f.id || to.x !== f.x || to.y !== f.y || !friendly(g, P.id, to.pos) || to.type === 'lair') return '!no such friendly force here'; const n = Math.min(+o.p.n || t.n, t.n); if (!putTroops(to, { ...t, n }, +o.p.toSlot || 0)) return 'the receiving force has no slot free'; t.n -= n; if (t.n <= 0) f.slots[i] = null; } },
  { code: 'B5', name: 'Transfer goods', phase: 'basic', sponsor: 'force', help: 'Moves food, materials, arms, items, or wares to another friendly force in the same province. A field force can carry 4 loads per soldier, 25 per character, and 12 per spare horse.',
    params: [{ key: 'to', label: 'To force', type: 'choice', opts: friendsHere }, { key: 'good', label: 'What', type: 'choice', opts: (g, o) => { const f = g.forces[o.who]; return f ? [...Object.keys(f.stock).filter(k => k !== 'crowns').map(k => ({ v: k, l: `${label(k)} (${fmt(f.stock[k])})` })), ...(Object.keys(f.wares).length ? [{ v: 'wares', l: `Wares (${fmt(Object.values(f.wares).reduce((a, b) => a + b, 0))})` }] : [])] : []; } }, { key: 'n', label: 'How much (0 = all)', type: 'num', def: 0, min: 0 }],
    run(g, o, { f, P }) {
      const to = g.forces[+o.p.to]; if (!to || to.id === f.id || to.x !== f.x || to.y !== f.y || !friendly(g, P.id, to.pos) || to.type === 'lair') return '!no such friendly force here';
      const k = String(o.p.good); const room = capacity(g, to) - stockWeight(to);
      if (k === 'wares') { const tot = Object.values(f.wares).reduce((a, b) => a + b, 0); const n = Math.min(+o.p.n || tot, tot, Math.max(0, room)); if (n <= 0) return 'nothing could be moved'; const fr = n / tot; for (const [og, m] of Object.entries(f.wares)) { const x = Math.floor(m * fr); f.wares[og] -= x; if (f.wares[og] <= 0) delete f.wares[og]; to.wares[og] = (to.wares[og] || 0) + x; } return; }
      let n = Math.min(+o.p.n || f.stock[k] || 0, f.stock[k] || 0); if (k !== 'horses' && !ITEMS[k]) n = Math.min(n, Math.max(0, Math.floor(room)));
      if (n <= 0) return 'nothing could be moved (is the receiving force able to carry it?)';
      add(f.stock, k, -n); add(to.stock, k, n);
    } },
  { code: 'B6', name: 'Form a new force', phase: 'basic', sponsor: 'char', help: 'The character leaves their force and raises a new banner in the same province, as its commander. Transfer soldiers, goods, and other characters into it with later orders this turn.',
    params: [{ key: 'name', label: 'Name of the force', type: 'text', def: 'New company' }],
    run(g, o, { c, f, P }) { if (ownForces(g, P.id).filter(x => x.type === 'field').length >= 10) return '!you already field ten forces'; const nf = newForce(g, { name: String(o.p.name || 'New company').slice(0, 30), pos: P.id, x: f.x, y: f.y, type: 'field' }); c!.force = nf.id; c!.slot = 9; say(g, P.id, 'forces', `${cname(c!)} raises a new banner: ${fname(nf)}.`, 'info', `F${nf.id}`); } },
  { code: 'B8', name: 'Set retreat threshold', phase: 'basic', sponsor: 'force', help: 'The share of its strength a force will lose before it withdraws in good order. Low values save lives and lose battles. Holdings never retreat.',
    params: [{ key: 'pct', label: 'Withdraw at loss (%)', type: 'num', def: 40, min: 10, max: 90 }],
    run(g, o, { f }) { if (f.type !== 'field') return '!holdings fight to the end'; f.retreat = clamp(+o.p.pct || 40, 10, 90); } },
  { code: 'B9', name: 'Standing encounter orders', phase: 'basic', sponsor: 'field', help: 'What a field force does when it meets a hostile force on the march, or when one marches into it. These orders stand until you change them. Attack: fall on hostile forces no stronger than the limit. Block: bar the way without offering battle. Evade: try to slip past.',
    params: [{ key: 'resp', label: 'Response', type: 'choice', def: 'ignore', opts: () => [{ v: 'ignore', l: 'Ignore' }, { v: 'attack', l: 'Attack' }, { v: 'block', l: 'Block the way' }, { v: 'evade', l: 'Evade' }] }, { key: 'max', label: 'Up to strength (%)', hint: 'Only forces up to this share of your own strength are attacked or blocked.', type: 'num', def: 80, min: 10, max: 400 }],
    run(g, o, { f }) { f.enc = { resp: String(o.p.resp || 'ignore'), max: clamp(+o.p.max || 80, 10, 400) }; } },
  { code: 'B10', name: 'Equip or unequip', phase: 'basic', sponsor: 'char', help: 'Takes an item from the stock of the character’s force and wears it, or returns a worn item to stock. One weapon, one armour, one mount, two trinkets.',
    params: [{ key: 'item', label: 'Item', type: 'choice', opts: (g, o) => { const c = g.chars[o.who], f = c && g.forces[c.force]; return c && f ? [...Object.keys(f.stock).filter(k => ITEMS[k]).map(k => ({ v: k, l: `Wear ${ITEMS[k].name} (${ITEMS[k].desc})` })), ...c.gear.map(k => ({ v: 'un:' + k, l: `Take off ${ITEMS[k].name}` }))] : []; } }],
    run(g, o, { c, f, P }) { const it = String(o.p.item); if (f.pos !== P.id) return '!not in a force of yours'; if (it.startsWith('un:')) { const k = c!.gear.indexOf(it.slice(3)); if (k < 0) return '!not worn'; c!.gear.splice(k, 1); add(f.stock, it.slice(3), 1); return; } if (!ITEMS[it] || !(f.stock[it] > 0)) return '!no such item in the stock of this force'; const sl = ITEMS[it].slot, worn = c!.gear.filter(x => ITEMS[x].slot === sl); if (worn.length >= (sl === 'trinket' ? 2 : 1)) { c!.gear.splice(c!.gear.indexOf(worn[0]), 1); add(f.stock, worn[0], 1); } add(f.stock, it, -1); c!.gear.push(it); } },
  { code: 'B11', name: 'Ready a battle spell', phase: 'basic', sponsor: 'char', help: 'Chooses the battle spell or prayer the character will cast at the start of any battle they fight in, if they have the mana or favour.',
    params: [{ key: 'spell', label: 'Spell', type: 'choice', opts: (g, o) => [{ v: '', l: 'None' }, ...(g.chars[o.who]?.spells || []).filter(s => SPELLS[s].kind === 'battle').map(s => ({ v: s, l: `${SPELLS[s].name} (${SPELLS[s].cost} ${SPELLS[s].school === 'arcana' ? 'mana' : 'favour'})` }))] }],
    run(g, o, { c }) { const s = String(o.p.spell || ''); if (s && (!c!.spells.includes(s) || SPELLS[s].kind !== 'battle')) return '!not a battle spell this character knows'; c!.battleSpell = s; } },
  { code: 'B12', name: 'Vote in the faction council', phase: 'basic', sponsor: 'pos', help: 'Your faction decides war and peace together. Each house’s vote is weighed by its renown. Your vote stands until you change it. Allies lean your way when they hold you in high regard.',
    params: [{ key: 'faction', label: 'Concerning', type: 'choice', opts: g => [1, 2, 3, 4].filter(f => f !== g.pos[g.player].faction).map(f => ({ v: f, l: FACTIONS[f].name })) }, { key: 'vote', label: 'Your vote', type: 'choice', def: 'war', opts: () => [{ v: 'war', l: 'For war' }, { v: 'peace', l: 'For peace' }, { v: 'abstain', l: 'Abstain' }] }],
    run(g, o, { P }) { const f = +o.p.faction; if (!(f >= 1 && f <= 4) || f === P.faction) return '!no such faction'; const v = o.p.vote === 'war' ? 'war' : o.p.vote === 'peace' ? 'peace' : 'abstain'; P.vote[f] = v === 'war' ? 1 : v === 'peace' ? -1 : 0; say(g, P.id, 'council', `Your vote is entered: ${v === 'abstain' ? 'you abstain' : 'for ' + v} concerning ${FACTIONS[f].name}.`, 'info'); } },
  { code: 'B13', name: 'Send a gift of crowns', phase: 'basic', sponsor: 'pos', help: 'Sends crowns to another house. Gifts raise its regard for you, which sways council votes and makes parley easier.',
    params: [{ key: 'to', label: 'To', type: 'choice', opts: g => g.pos.filter(p => p.id > 1 && p.id !== g.player && p.alive && p.faction !== 5).map(p => ({ v: p.id, l: `${p.name} (${FACTIONS[p.faction].short})` })) }, { key: 'n', label: 'Crowns', type: 'num', def: 100, min: 10 }],
    run(g, o, { P }) { const q = g.pos[+o.p.to]; const n = Math.floor(+o.p.n || 0); if (!q || q.id <= 1 || q.id === P.id || q.faction === 5) return '!no such house'; if (n <= 0 || P.crowns < n) return '!you have not the crowns'; P.crowns -= n; q.crowns += n; if (q.regard[P.id] !== undefined) q.regard[P.id] = Math.min(100, q.regard[P.id] + Math.min(30, n / 20)); say(g, P.id, 'council', `${fmt(n)} crowns were sent to ${q.name}. Their regard for you is now ${Math.round(q.regard[P.id] ?? 0)}.`, 'info'); say(g, q.id, 'council', `${P.name} sent you a gift of ${fmt(n)} crowns.`, 'good'); } },
  { code: 'B14', name: 'Release a captive', phase: 'basic', sponsor: 'pos', help: 'Frees a captive you hold. Their house thinks better of you.',
    params: [{ key: 'char', label: 'Captive', type: 'choice', opts: g => allChars(g).filter(c => c.state === 'captive' && g.forces[c.force]?.pos === g.player).map(co) }],
    run(g, o, { P }) { const c = g.chars[+o.p.char]; if (!c || c.state !== 'captive' || g.forces[c.force]?.pos !== P.id) return '!you hold no such captive'; flee(g, c); const q = g.pos[c.pos]; if (q.regard[P.id] !== undefined) q.regard[P.id] = Math.min(100, q.regard[P.id] + 15); say(g, c.pos, 'chars', `${cname(c)} was released by ${P.name}.`, 'good', `C${c.id}`); } },
  { code: 'B15', name: 'Execute a captive', phase: 'basic', sponsor: 'pos', help: 'Puts a captive to death. Their house will not forgive it, and the Realm thinks less of you.',
    params: [{ key: 'char', label: 'Captive', type: 'choice', opts: g => allChars(g).filter(c => c.state === 'captive' && g.forces[c.force]?.pos === g.player).map(co) }],
    run(g, o, { P }) { const c = g.chars[+o.p.char]; if (!c || c.state !== 'captive' || g.forces[c.force]?.pos !== P.id) return '!you hold no such captive'; c.state = 'dead'; c.feats.died = g.turn; P.renown = Math.max(0, P.renown - 5); for (const q of g.pos) if (q.regard[P.id] !== undefined) q.regard[P.id] -= q.id === c.pos ? 40 : 5; say(g, c.pos, 'chars', `${cname(c)} was put to death by ${P.name}.`, 'bad', `C${c.id}`); { const at = g.forces[c.force]; news(g, `${P.name} has put the captive ${c.name} of ${pname(g, c.pos)} to death.`, { k: 'death', x: at.x, y: at.y, a: c.pos, b: P.id, name: c.name }); } } },
  { code: 'B16', name: 'Pay a ransom', phase: 'basic', sponsor: 'pos', help: 'Buys back one of your characters from captivity. The price follows their renown and ability.',
    params: [{ key: 'char', label: 'Captive', type: 'choice', opts: g => allChars(g).filter(c => c.state === 'captive' && c.pos === g.player).map(c => ({ v: c.id, l: `${c.name} (C${c.id}), ${ransomOf(c)} crowns` })) }],
    run(g, o, { P }) { const c = g.chars[+o.p.char]; if (!c || c.state !== 'captive' || c.pos !== P.id) return '!no such captive of yours'; const holder = g.forces[c.force]?.pos ?? 0, cost = ransomOf(c) * (fac(g, holder) === 5 ? 2 : 1); if (P.crowns < cost) return `!the ransom is ${cost} crowns`; P.crowns -= cost; g.pos[holder].crowns += cost; flee(g, c); say(g, P.id, 'chars', `${cname(c)} was ransomed for ${cost} crowns and has come home.`, 'good', `C${c.id}`); } },
  { code: 'B21', name: 'Answer at the door', phase: 'basic', sponsor: 'pos', help: 'Somebody is at the gate or on the road and wants an answer before the month is out. Each answer falls to the one of your people best fitted for it. If you give none, they go away again.',
    params: [{ key: 'answer', label: 'Your answer', type: 'choice', opts: g => (atTheDoor(g, g.pos[g.player])?.answers || []).filter(a => !a.dear).map(a => ({ v: a.i, l: a.l })) }],
    odds: (g, o) => atTheDoor(g, g.pos[g.player])?.answers[+o.p.answer]?.odds ?? null,
    run(g, o, { P }) { return answer(g, P, +o.p.answer); } },
  { code: 'B17', name: 'Rename a force', phase: 'basic', sponsor: 'field', help: 'Gives a field force a new name.',
    params: [{ key: 'name', label: 'New name', type: 'text' }],
    run(g, o, { f }) { const n = String(o.p.name || '').trim().slice(0, 30); if (!n) return '!no name given'; f.name = n; } },
  { code: 'B18', name: 'Dismiss soldiers', phase: 'basic', sponsor: 'force', help: 'Disbands the soldiers in a slot. At a holding of yours they return to the population and their arms to the store.',
    params: [{ key: 'slot', label: 'Slot', type: 'choice', opts: (g, o) => slotOpts(g.forces[o.who]).filter(x => !x.l.endsWith('empty')) }],
    run(g, o, { f, P }) { const i = +o.p.slot - 1, t = f.slots[i]; if (!t) return '!that slot is empty'; const L = locAt(g, f.x, f.y); if (L && L.pos === P.id) { L.loc!.pop += t.n; for (const [k, q] of Object.entries(TROOPS[t.kind].gear)) add(L.stock, k, t.n * q); } f.slots[i] = null; } },
  // ======================= ENGINEERING =======================
  { code: 'E1', name: 'Raise the walls', phase: 'basic', sponsor: 'loc', help: 'Queues a new level of walls. Costs stone at once and labour over time; set labourers in the production orders. Each level adds 30% to the defence of the garrison. Maximum level 8.',
    params: [], run(g, o, X) { const L = X.f.loc!; if (L.walls >= 8) return '!the walls can rise no higher'; return startWork(g, X, 'walls', 'walls', L.walls); } },
  { code: 'E2', name: 'Found a guild', phase: 'basic', sponsor: 'loc', help: 'Founds a guild in the holding: 500 crowns, 60 timber, 40 stone, and 200 days of labour. Guilds teach skills and spells, unlock troop types, and strengthen the holding.',
    params: [{ key: 'kind', label: 'Guild', type: 'choice', opts: (g, o) => Object.entries(GUILDS).filter(([k]) => !g.forces[o.who]?.loc?.guilds.some(x => x.kind === k)).map(([k, v]) => ({ v: k, l: `${v.name}: ${v.desc}` })) }],
    run(g, o, X) { const k = String(o.p.kind); if (!GUILDS[k]) return '!no such guild'; if (X.f.loc!.guilds.some(x => x.kind === k)) return '!that guild already stands here'; return startWork(g, X, 'guild:' + k, 'guild', 0); } },
  { code: 'E3', name: 'Enlarge a guild', phase: 'basic', sponsor: 'loc', help: 'Raises a guild one level (maximum 3). A larger guild teaches faster and teaches higher spells.',
    params: [{ key: 'kind', label: 'Guild', type: 'choice', opts: (g, o) => (g.forces[o.who]?.loc?.guilds || []).filter(x => x.lvl < 3).map(x => ({ v: x.kind, l: `${GUILDS[x.kind].name} (level ${x.lvl})` })) }],
    run(g, o, X) { const gd = X.f.loc!.guilds.find(x => x.kind === o.p.kind); if (!gd) return '!no such guild here'; if (gd.lvl >= 3) return '!it is as large as a guild can be'; return startWork(g, X, 'up:' + gd.kind, 'up', gd.lvl); } },
  { code: 'E4', name: 'Lay out a marketplace', phase: 'basic', sponsor: 'loc', help: 'Builds a marketplace: 350 crowns, 40 timber, 120 days of labour. A market buys and sells goods and takes wares from distant places at a premium.',
    params: [], run(g, o, X) { if (X.f.loc!.market) return '!there is a market here already'; return startWork(g, X, 'market', 'market', 0); } },
  { code: 'E5', name: 'Abandon a work', phase: 'basic', sponsor: 'loc', help: 'Drops a building work from the queue. Materials already spent are lost.',
    params: [{ key: 'i', label: 'Work', type: 'choice', opts: (g, o) => (g.forces[o.who]?.loc?.works || []).map((w, i) => ({ v: i, l: workName(w.kind) })) }],
    run(g, o, X) { const L = X.f.loc!; if (!L.works[+o.p.i]) return '!no such work'; L.works.splice(+o.p.i, 1); } },
  // ======================= CHARACTER ACTIONS =======================
  { code: 'C1', name: 'Study', phase: 'act', sponsor: 'char', acts: 1, help: 'The character works at an attribute or skill. A guild that teaches it in the same province speeds the work greatly (a small fee is due in another house’s guild).',
    params: [{ key: 'what', label: 'Study', type: 'choice', opts: (g, o) => Object.entries(STATNAME).map(([k, v]) => { const c = g.chars[o.who], f = c && g.forces[c.force]; const gd = f && Object.entries(GUILDS).find(([gk, G]) => G.teaches.includes(k) && guildHere(g, f, gk)); return { v: k, l: `${v} (now ${c ? stat(c, k) : 0})${gd ? ', taught here' : ''}` }; }) }, WHEN],
    run(g, o, { c, f, P }) { const w = String(o.p.what); if (!STATNAME[w]) return '!no such study'; let gain = 35, note = ''; for (const [gk, G] of Object.entries(GUILDS)) if (G.teaches.includes(w)) { const h = guildHere(g, f, gk); if (h) { const fee = h.L.pos === P.id ? 0 : 15 * h.lvl; if (P.crowns >= fee) { P.crowns -= fee; if (h.L.pos > 1) g.pos[h.L.pos].crowns += fee; gain = Math.max(gain, 35 + 30 * h.lvl); note = ` at the ${G.name.toLowerCase()} of ${h.L.name}`; } } } say(g, P.id, 'chars', `${cname(c!)} ${study(g, c!, w, gain)}${note}.`, undefined, `C${c!.id}`); } },
  { code: 'C2', name: 'Muster soldiers', phase: 'act', sponsor: 'char', acts: 1, help: 'Raises soldiers from the population of your holding in this province. One action raises up to 20 plus 15 per point of Tactics. Arms come from the holding’s store, and each recruit takes a crown of bounty. Knights need a Knights’ hall; Wardens need a Rangers’ lodge.',
    params: [{ key: 'kind', label: 'Troop type', type: 'choice', opts: () => ['militia', 'spearmen', 'swordsmen', 'archers', 'riders', 'knights', 'wardens'].map(k => ({ v: k, l: `${TROOPS[k].name}: ${Object.keys(TROOPS[k].gear).map(label).join(', ').toLowerCase() || 'no arms needed'}` })) }, { key: 'n', label: 'How many', hint: '0 means as many as possible.', type: 'num', def: 0, min: 0 }, { key: 'into', label: 'Into force', type: 'choice', opts: (g, o) => ownHere(g, o, true) }, WHEN],
    run(g, o, { c, f, P }) {
      const L = locAt(g, f.x, f.y); if (!L || L.pos !== P.id) return '!soldiers can only be mustered at a holding of yours';
      const kind = String(o.p.kind), T = TROOPS[kind]; if (!T || T.monster || ['guards', 'wisps', 'raiders'].includes(kind) && P.faction !== 5) return '!no such troop type';
      if (T.needs && !L.loc!.guilds.some(x => x.kind === T.needs)) return `!${T.name} need a ${GUILDS[T.needs].name.toLowerCase()} in the holding`;
      const to = g.forces[+o.p.into] || L; if (to.pos !== P.id || to.x !== f.x || to.y !== f.y) return '!the receiving force must be yours and here';
      let n = Math.min(+o.p.n || 99999, 20 + stat(c!, 'tac') * 15, Math.floor(L.loc!.pop * 0.9) - 150, Math.floor(P.crowns));
      for (const [k, q] of Object.entries(T.gear)) n = Math.min(n, Math.floor((L.stock[k] || 0) / q));
      if (n <= 0) return 'no recruits could be raised (check population, arms in the store, and crowns)';
      if (!putTroops(to, troop(L.loc!.race, kind, n, 1))) return 'the receiving force has no slot free';
      for (const [k, q] of Object.entries(T.gear)) add(L.stock, k, -n * q);
      L.loc!.pop -= n; P.crowns -= n;
      say(g, P.id, 'chars', `${cname(c!)} mustered ${n} ${T.name.toLowerCase()} at ${L.name} into ${to.name}.`, 'good', `C${c!.id}`);
    } },
  { code: 'C3', name: 'Drill soldiers', phase: 'act', sponsor: 'char', acts: 1, help: 'Drills the soldiers in one slot of a force in this province. A trainer can bring soldiers up to level 2 plus two-thirds of their Tactics (at most 10).',
    params: [{ key: 'force', label: 'Force', type: 'choice', opts: (g, o) => ownHere(g, o, true) }, { key: 'slot', label: 'Slot', type: 'choice', opts: (g, o) => slotOpts(g.forces[+o.p.force] || SF(g, o)).filter(x => !x.l.endsWith('empty')) }, WHEN],
    run(g, o, { c, f, P }) { const tf = g.forces[+o.p.force] || f; if (tf.pos !== P.id || tf.x !== f.x || tf.y !== f.y) return '!that force is not yours or not here'; const t = tf.slots[+o.p.slot - 1]; if (!t) return '!that slot is empty'; const cap = Math.min(10, 2 + Math.floor(stat(c!, 'tac') / 1.5)); if (t.lvl >= cap) return `${c!.name} can teach these soldiers nothing more (their limit is level ${cap})`; t.xp += 45 + stat(c!, 'tac') * 6; let up = ''; if (t.xp >= 100) { t.xp -= 100; t.lvl++; up = `, who reach level ${t.lvl}`; } say(g, P.id, 'chars', `${cname(c!)} drilled the ${TROOPS[t.kind].name.toLowerCase()} of ${tf.name}${up}.`, undefined, `C${c!.id}`); } },
  { code: 'C4', name: 'Public works', phase: 'act', sponsor: 'char', acts: 1, help: 'The character spends crowns on roads, wells, and courts in your holding here. Prosperity rises by 3 plus their Stewardship, and unrest eases. Prosperity multiplies everything the holding produces.',
    params: [WHEN],
    run(g, o, { c, f, P }) { const L = locAt(g, f.x, f.y); if (!L || L.pos !== P.id) return '!there is no holding of yours here'; const cost = Math.round(60 + L.loc!.pop / 25); if (P.crowns < cost) return `!the works would cost ${cost} crowns`; P.crowns -= cost; const up = 3 + stat(c!, 'steward'); L.loc!.prosperity = Math.min(200, L.loc!.prosperity + up); L.loc!.unrest = Math.max(0, L.loc!.unrest - 4); study(g, c!, 'steward', 12); say(g, P.id, 'chars', `${cname(c!)} spent ${cost} crowns on public works in ${L.name}. Prosperity +${up} (now ${Math.round(L.loc!.prosperity)}).`, undefined, `C${c!.id}`); } },
  { code: 'C5', name: 'Pray at a shrine', phase: 'act', sponsor: 'char', acts: 1, help: 'A character with Faith prays at a shrine in this province and gains favour, which powers prayers. Praying at three different shrines is the Pilgrim’s deed.',
    params: [WHEN],
    run(g, o, { c, f, P }) { const fa = stat(c!, 'faith'); if (fa < 1) return '!this character has no Faith'; const h = guildHere(g, f, 'shrine'); if (!h) return '!there is no shrine open to you here'; const cap = fa * 3 + 6; c!.favour = Math.min(cap, c!.favour + fa * 2 + h.lvl * 3); if (!c!.feats['sh' + h.L.id]) { c!.feats['sh' + h.L.id] = 1; feat(c!, 'shrines'); } say(g, P.id, 'chars', `${cname(c!)} prayed at the shrine of ${h.L.name}. Favour ${Math.round(c!.favour)} of ${cap}.`, undefined, `C${c!.id}`); } },
  { code: 'C6', name: 'Cast a spell or prayer', phase: 'act', sponsor: 'char', acts: 1, help: 'Casts a ritual spell (mana) or prayer (favour) the character knows. Battle spells are not cast by order; ready them with B11.',
    params: [{ key: 'spell', label: 'Spell', type: 'choice', opts: (g, o) => (g.chars[o.who]?.spells || []).filter(s => SPELLS[s].kind === 'ritual').map(s => ({ v: s, l: `${SPELLS[s].name} (${SPELLS[s].cost} ${SPELLS[s].school === 'arcana' ? 'mana' : 'favour'}): ${SPELLS[s].desc}` })) },
      { key: 'char', label: 'On character', type: 'choice', show: o => SPELLS[o.p.spell]?.target === 'char', opts: (g, o) => o.p.spell === 'revive' ? allChars(g).filter(c => c.pos === OWNER(g, o) && c.state === 'dead' && g.turn - (c.feats.died || 0) <= 12).map(co) : charsHere(g, o, c => c.state === 'ok') },
      { key: 'target', label: 'On holding', type: 'choice', show: o => SPELLS[o.p.spell]?.target === 'loc', opts: (g, o) => here(g, o, x => x.type === 'location').map(fo) },
      { key: 'spot', label: 'Province', type: 'spot', show: o => SPELLS[o.p.spell]?.target === 'spot' }, WHEN],
    run(g, o, { c, f, P }) {
      const id = String(o.p.spell), sp = SPELLS[id]; if (!sp || sp.kind !== 'ritual' || !c!.spells.includes(id)) return '!not a ritual this character knows';
      const pool = sp.school === 'arcana' ? 'mana' : 'favour', lv = stat(c!, sp.school);
      if (lv < sp.lvl) return `!it needs ${STATNAME[sp.school]} ${sp.lvl}`; if (c![pool] < sp.cost) return `${c!.name} has not the ${pool} (${sp.cost} needed, ${Math.round(c![pool])} held)`;
      const tc = g.chars[+o.p.char], tl = g.forces[+o.p.target]; const [sx, sy] = Array.isArray(o.p.spot) ? o.p.spot : [-1, -1];
      const ref = `C${c!.id}`; let msg = '';
      const sameProv = (x?: Force) => x && x.x === f.x && x.y === f.y;
      if (sp.target === 'char' && id !== 'revive' && (!tc || tc.state !== 'ok' || !sameProv(g.forces[tc.force]))) return '!the target is not in this province';
      if (sp.target === 'loc' && (!tl || !tl.loc || !sameProv(tl))) return '!there is no such holding here';
      if (sp.target === 'spot' && !inb(g, sx, sy)) return '!no province was named';
      if (id === 'farsight') { reveal(g, P.id, sx, sy, 2, 2); const seen = allForces(g).filter(x => dist(x.x, x.y, sx, sy) <= 2 && x.pos !== P.id && P.seen[x.id]); msg = `gazed upon ${coord(sx, sy)} and saw ${seen.length ? seen.map(x => `${x.name} (${forceKind(x).toLowerCase()}${soldiers(x) ? ', about ' + P.seen[x.id].size + ' strong' : ''}) at ${coord(x.x, x.y)}`).join('; ') : 'no forces or holdings'}`; }
      else if (id === 'readsoul') msg = `read ${tc.name}: ${tc.role} of ${pname(g, tc.pos)}; Combat ${stat(tc, 'cmb')}, Tactics ${stat(tc, 'tac')}, Influence ${stat(tc, 'inf')}; ${Object.keys(tc.skills).map(k => `${STATNAME[k]} ${stat(tc, k)}`).join(', ') || 'no skills'}; wounds ${Math.round(tc.wounds)}%${tc.pos === FREE ? `; would serve for ${tc.fee} crowns` : ''}`;
      else if (id === 'mend' || id === 'heal') { tc.wounds = Math.max(0, tc.wounds - (id === 'mend' ? 35 : 50)); msg = `healed ${tc.name} (wounds now ${Math.round(tc.wounds)}%)`; if (tc.pos !== P.id) say(g, tc.pos, 'chars', `${cname(tc)} was healed by ${c!.name} of ${P.name}.`, 'good', `C${tc.id}`); }
      else if (id === 'unseen') { const p = prov(g, f.x, f.y), m = 4 + lv * 3; add(f.stock, 'iron', p.iron * m); add(f.stock, 'timber', p.timber * m); add(f.stock, 'stone', p.stone * m); msg = `set unseen hands to work: ${p.iron * m} iron, ${p.timber * m} timber, ${p.stone * m} stone`; }
      else if (id === 'veil') { if (f.type !== 'field') return '!only a field force can be veiled'; f.mode = 'veil'; msg = `drew a veil over ${f.name}`; }
      else if (id === 'wisps') { const i = f.slots.findIndex(s => !s); if (i < 0) return 'there is no empty slot for the wisps'; f.slots[i] = troop('beast', 'wisps', 20 + lv * 8, 4); msg = `bound ${20 + lv * 8} wisps into slot ${i + 1} of ${f.name}`; }
      else if (id === 'windwalk') { if (f.type !== 'field' || soldiers(f) > 0) return '!only a party without soldiers can windwalk'; if (dist(f.x, f.y, sx, sy) > 12 || !P.explored[sy * g.w + sx] || prov(g, sx, sy).t === 'water') return 'the winds will not carry the party there (twelve provinces at most, to explored land)'; f.x = sx; f.y = sy; f.moved = true; reveal(g, P.id, sx, sy, 1, 1); msg = `carried ${f.name} on the wind to ${coord(sx, sy)}`; }
      else if (id === 'quake') { tl.loc!.breach = Math.min(tl.loc!.walls, tl.loc!.breach + 2); msg = `shook the walls of ${tl.name} (effective level now ${tl.loc!.walls - tl.loc!.breach})`; say(g, tl.pos, 'holdings', `The earth shook beneath ${tl.name} and its walls are breached.`, 'bad'); }
      else if (id === 'sanctify') { tl.loc!.unrest = Math.max(0, tl.loc!.unrest - 25); tl.loc!.prosperity += 5; msg = `sanctified ${tl.name} (unrest now ${Math.round(tl.loc!.unrest)})`; }
      else if (id === 'bounty') { tl.loc!.bounty = g.turn; msg = `called a bounty on the fields of ${tl.name}`; }
      else if (id === 'revive') { if (!tc || tc.pos !== P.id || tc.state !== 'dead' || g.turn - (tc.feats.died || 0) > 12) return '!there is no one of yours to call back'; if (!guildHere(g, f, 'shrine')) return '!it must be done at a shrine'; tc.state = 'ok'; tc.wounds = 60; tc.force = f.id; tc.slot = 0; msg = `called ${tc.name} back from death`; news(g, `It is said that ${tc.name} of ${P.name}, who was dead, walks again.`, { k: 'risen', x: f.x, y: f.y, a: P.id, name: tc.name }); }
      c![pool] -= sp.cost; study(g, c!, sp.school, 10);
      say(g, P.id, 'chars', `${cname(c!)} cast ${sp.name} and ${msg}.`, 'info', ref);
    } },
  { code: 'C7', name: 'Learn a spell', phase: 'act', sponsor: 'char', acts: 1, help: 'Learns a spell at a Mages’ lodge or a prayer at a Shrine in this province. A level 1 guild teaches up to spell level 4, level 2 up to 7, level 3 everything. Costs 30 crowns per spell level.',
    params: [{ key: 'spell', label: 'Spell', type: 'choice', opts: (g, o) => { const c = g.chars[o.who], f = c && g.forces[c.force]; if (!f) return []; return Object.entries(SPELLS).filter(([k, s]) => { const h = guildHere(g, f, s.school === 'arcana' ? 'lodge' : 'shrine'); return h && s.lvl <= 1 + 3 * h.lvl && !c.spells.includes(k); }).map(([k, s]) => ({ v: k, l: `${s.name} (${STATNAME[s.school]} ${s.lvl}${stat(c, s.school) < s.lvl ? ', beyond this character' : ''}, ${30 * s.lvl} crowns)` })); } }, WHEN],
    run(g, o, { c, f, P }) { const id = String(o.p.spell), sp = SPELLS[id]; if (!sp) return '!no such spell'; if (c!.spells.includes(id)) return '!already known'; const h = guildHere(g, f, sp.school === 'arcana' ? 'lodge' : 'shrine'); if (!h || sp.lvl > 1 + 3 * h.lvl) return '!no guild here teaches it'; if (stat(c!, sp.school) < sp.lvl) return `!it needs ${STATNAME[sp.school]} ${sp.lvl}`; const cost = 30 * sp.lvl; if (P.crowns < cost) return `!the teaching costs ${cost} crowns`; P.crowns -= cost; c!.spells.push(id); say(g, P.id, 'chars', `${cname(c!)} learned ${sp.name} at ${h.L.name}.`, 'good', `C${c!.id}`); } },
  { code: 'C8', name: 'Recruit a wanderer', phase: 'act', sponsor: 'char', acts: 1, help: 'Tries to take a masterless character in this province into your service. Influence helps; great talents are harder to win. The hiring fee is paid only on success.',
    params: [{ key: 'char', label: 'Wanderer', type: 'choice', opts: (g, o) => charsHere(g, o, c => c.pos === FREE).map(x => ({ v: x.v, l: `${x.l}, ${g.chars[x.v].fee} crowns` })) }, WHEN],
    odds: (g, o) => { const c = g.chars[o.who], t = g.chars[+o.p.char]; return c && t ? clamp(Math.round(35 + stat(c, 'inf') * 6 - t.fee / 12), 5, 95) : null; },
    run(g, o, { c, f, P }) { const t = g.chars[+o.p.char]; if (!t || t.pos !== FREE || t.state !== 'ok' || g.forces[t.force]?.x !== f.x || g.forces[t.force]?.y !== f.y) return '!no such wanderer here'; if (ownChars(g, P.id).length >= 14) return '!your household can keep no more than fourteen characters'; if (P.crowns < t.fee) return `!the fee is ${t.fee} crowns`; const ch = clamp(35 + stat(c!, 'inf') * 6 - t.fee / 12, 5, 95); if (!throwDie(g, c!, ch, `win ${t.name} to your service`).ok) { say(g, P.id, 'chars', `${cname(c!)} could not win ${t.name} the ${t.role.toLowerCase()} to your service.`, 'info', `C${c!.id}`); return; } P.crowns -= t.fee; t.pos = P.id; t.force = f.id; t.slot = 0; t.acts = 0; say(g, P.id, 'chars', `${cname(c!)} won ${cname(t)}, a ${t.role.toLowerCase()}, to your service for ${t.fee} crowns.`, 'good', `C${c!.id}`); } },
  { code: 'C9', name: 'Sway a free holding', phase: 'act', sponsor: 'char', acts: 1, help: 'Works on the elders of a free holding in this province. Each attempt adds Influence times three (plus Lore) to your standing there. When it passes the holding’s resistance, the place swears to you, garrison and all. Seats are very hard to sway.',
    params: [{ key: 'target', label: 'Holding', type: 'choice', opts: (g, o) => here(g, o, x => x.type === 'location' && x.pos === FREE).map(fo) }, WHEN],
    run(g, o, { c, f, P }) { const L = g.forces[+o.p.target]; if (L?.loc && L.pos === P.id) return; /* somebody before them has talked the elders round */ if (!L || !L.loc || L.pos !== FREE || L.x !== f.x || L.y !== f.y) return '!there is no free holding here'; if (P.arch === 'hero') return '!a band keeps no walls, and the elders will not swear to one'; const need = swayNeed(L); const v = (L.loc.sway[P.id] = (L.loc.sway[P.id] || 0) + stat(c!, 'inf') * 3 + stat(c!, 'lore')); study(g, c!, 'inf', 10); if (v >= need) { takeLocation(g, L, P.id, 'sway'); feat(c!, 'swayed'); renown(g, c!, P.id, 5); say(g, P.id, 'chars', `${cname(c!)} has brought ${L.name} under your banner without a blow struck.`, 'good', `C${c!.id}`); } else say(g, P.id, 'chars', `${cname(c!)} spoke with the elders of ${L.name}. Your standing there is ${Math.round(v)} of the ${need} needed.`, undefined, `C${c!.id}`); } },
  { code: 'C10', name: 'Parley', phase: 'act', sponsor: 'char', acts: 1, help: 'The character treats with another house whose holding or force is in this province. Their regard for you rises with the envoy’s Influence.',
    params: [{ key: 'pos', label: 'House', type: 'choice', opts: (g, o) => [...new Set(here(g, o, x => x.pos > 1 && x.pos !== OWNER(g, o) && fac(g, x.pos) !== 5).map(x => x.pos))].map(p => ({ v: p, l: g.pos[p].name })) }, WHEN],
    run(g, o, { c, f, P }) { const q = g.pos[+o.p.pos]; if (!q || q.id <= 1 || q.faction === 5 || !forcesAt(g, f.x, f.y).some(x => x.pos === q.id)) return '!that house has no one here to treat with'; const up = 4 + stat(c!, 'inf') * 1.5; q.regard[P.id] = Math.min(100, (q.regard[P.id] || 0) + up); study(g, c!, 'inf', 10); say(g, P.id, 'chars', `${cname(c!)} treated with ${q.name}. Their regard for you is now ${Math.round(q.regard[P.id])}.`, undefined, `C${c!.id}`); } },
  { code: 'C11', name: 'Spy', phase: 'act', sponsor: 'char', acts: 1, help: 'Shadowcraft. Brings back a full account of a force or holding in this province: soldiers by slot, stores, characters, walls.',
    params: [{ key: 'target', label: 'Target', type: 'choice', opts: (g, o) => othersHere(g, o) }, WHEN], odds: (g, o) => covertOdds(g, o, 50),
    run(g, o, { c, f, P }) { const t = g.forces[+o.p.target]; if (!t || t.x !== f.x || t.y !== f.y || t.pos === P.id) return '!no such target here'; if (!covertTry(g, c!, t, covertOdds(g, o, 50)!, 'spy')) return; P.seen[t.id] = seenOf(g, t, true); const cs = allChars(g).filter(x => x.force === t.id && x.state !== 'dead'); say(g, P.id, 'chars', `${cname(c!)} spied on ${t.name}.`, 'good', `C${c!.id}`); sayE(g, P.id, 'chars', { k: 'tbl', head: [`${t.name}`, ''], rows: [...t.slots.map((s, i) => [`Slot ${i + 1}`, s ? `${s.n} ${TROOPS[s.kind].name}, level ${s.lvl}, morale ${Math.round(s.morale)}` : 'empty']), ...(t.loc ? [['Walls', `${t.loc.walls}${t.loc.breach ? ` (breached to ${t.loc.walls - t.loc.breach})` : ''}`], ['People', `${fmt(t.loc.pop)} ${RACES[t.loc.race].folk}, unrest ${Math.round(t.loc.unrest)}, prosperity ${Math.round(t.loc.prosperity)}`]] : []), ['Stores', Object.entries(t.stock).map(([k, n]) => `${label(k)} ${fmt(n)}`).join(', ') || 'none'], ['Characters', cs.map(x => `${x.name} (${x.role}${x.state === 'captive' ? ', captive' : ''})`).join(', ') || 'none seen']] }); } },
  { code: 'C12', name: 'Sabotage walls', phase: 'act', sponsor: 'char', acts: 1, help: 'Shadowcraft or Engineering. Opens a breach in the walls of a holding in this province, lowering their effective level by one until labourers repair it.',
    params: [{ key: 'target', label: 'Holding', type: 'choice', opts: (g, o) => othersHere(g, o, 'location') }, WHEN], odds: (g, o) => { const c = g.chars[o.who]; const b = covertOdds(g, o, 30); return b === null ? null : clamp(b + (c ? stat(c, 'engineer') * 3 : 0), 3, 95); },
    run(g, o, { c, f, P }) { const t = g.forces[+o.p.target]; if (!t || !t.loc || t.x !== f.x || t.y !== f.y || t.pos === P.id) return '!no such holding here'; if (t.loc.walls - t.loc.breach <= 0) return '!it has no walls left to breach'; if (!covertTry(g, c!, t, clamp(covertOdds(g, o, 30)! + stat(c!, 'engineer') * 3, 3, 95), 'breach the walls')) return; t.loc.breach++; say(g, P.id, 'chars', `${cname(c!)} opened a breach in the walls of ${t.name} (effective level now ${t.loc.walls - t.loc.breach}).`, 'good', `C${c!.id}`); say(g, t.pos, 'holdings', `A stretch of the walls of ${t.name} has been undermined.`, 'bad'); } },
  { code: 'C13', name: 'Sow unrest', phase: 'act', sponsor: 'char', acts: 1, help: 'Shadowcraft and Lore. Spreads rumour and grievance in a holding in this province. Enough unrest and a holding revolts against its lord.',
    params: [{ key: 'target', label: 'Holding', type: 'choice', opts: (g, o) => othersHere(g, o, 'location') }, WHEN], odds: (g, o) => covertOdds(g, o, 45),
    run(g, o, { c, f, P }) { const t = g.forces[+o.p.target]; if (!t || !t.loc || t.x !== f.x || t.y !== f.y || t.pos === P.id) return '!no such holding here'; if (!covertTry(g, c!, t, covertOdds(g, o, 45)!, 'stir the people')) return; const up = 8 + stat(c!, 'shadow') * 1.5 + stat(c!, 'lore'); t.loc.unrest = clamp(t.loc.unrest + up, 0, 100); say(g, P.id, 'chars', `${cname(c!)} set tongues wagging in ${t.name}. Unrest there is now about ${Math.round(t.loc.unrest / 5) * 5}.`, 'good', `C${c!.id}`); } },
  { code: 'C14', name: 'Steal', phase: 'act', sponsor: 'char', acts: 1, help: 'Shadowcraft. Lifts crowns from the treasury of a holding in this province, and now and then an item of worth.',
    params: [{ key: 'target', label: 'Target', type: 'choice', opts: (g, o) => othersHere(g, o) }, WHEN], odds: (g, o) => covertOdds(g, o, 35),
    run(g, o, { c, f, P }) { const t = g.forces[+o.p.target]; if (!t || t.type === 'lair' || t.x !== f.x || t.y !== f.y || t.pos === P.id) return '!no such target here'; if (!covertTry(g, c!, t, covertOdds(g, o, 35)!, 'steal')) return; const Q = g.pos[t.pos]; let n = Math.round(Math.min(stat(c!, 'shadow') * 40, t.pos > 1 ? Q.crowns * 0.08 : (t.loc ? t.loc.pop * 0.05 : 20))); if (t.pos > 1) Q.crowns -= n; P.crowns += n; let extra = ''; const it = Object.keys(t.stock).find(k => ITEMS[k]); if (it && rnd(g) < 0.3) { add(t.stock, it, -1); add(f.stock, it, 1); extra = ` and a ${ITEMS[it].name.toLowerCase()}`; } say(g, P.id, 'chars', `${cname(c!)} stole ${fmt(n)} crowns${extra} from ${t.name}.`, 'good', `C${c!.id}`); if (t.pos > 1) say(g, t.pos, 'holdings', `Thieves took ${fmt(n)} crowns from ${t.name}.`, 'bad'); } },
  { code: 'C15', name: 'Assassinate', phase: 'act', sponsor: 'char', acts: 1, help: 'Shadowcraft. An attempt on the life of a character in this province. Strong fighters and guarded holdings are hard marks, and failure is often fatal.',
    params: [{ key: 'char', label: 'Mark', type: 'choice', opts: (g, o) => charsHere(g, o, c => c.pos !== OWNER(g, o) && c.state === 'ok') }, WHEN],
    odds: (g, o) => { const c = g.chars[o.who], t = g.chars[+o.p.char]; const b = covertOdds(g, o, 30, 'x'); return c && t && b !== null ? clamp(b + stat(c, 'cmb') - stat(t, 'cmb') * 3, 3, 90) : null; },
    run(g, o, { c, f, P }) { const t = g.chars[+o.p.char], tf = t && g.forces[t.force]; if (!t || t.state !== 'ok' || !tf || tf.x !== f.x || tf.y !== f.y || friendly(g, P.id, t.pos)) return '!no such mark here'; const ch = clamp(30 + stat(c!, 'shadow') * 6 - guardOf(g, tf) + stat(c!, 'cmb') - stat(t, 'cmb') * 3, 3, 90); if (g.pos[t.pos].regard[P.id] !== undefined) g.pos[t.pos].regard[P.id] -= 30; if (!covertTry(g, c!, tf, ch, `kill ${t.name}`)) return; t.wounds = Math.min(100, t.wounds + 50 + ri(g, 0, 60)); if (t.wounds >= 100) { t.state = 'dead'; t.slot = 0; t.feats.died = g.turn; renown(g, c!, P.id, 3); say(g, P.id, 'chars', `${cname(c!)} killed ${t.name} of ${pname(g, t.pos)}.`, 'good', `C${c!.id}`); say(g, t.pos, 'chars', `${cname(t)} was murdered at ${tf.name}.`, 'bad', `C${t.id}`); if (t.main) news(g, `${t.name}, head of ${pname(g, t.pos)}, has been murdered.`, { k: 'death', x: f.x, y: f.y, a: t.pos, name: t.name }); } else { say(g, P.id, 'chars', `${cname(c!)} struck ${t.name} down but did not finish the work (wounds ${Math.round(t.wounds)}%).`, 'info', `C${c!.id}`); say(g, t.pos, 'chars', `${cname(t)} survived an attempt on their life at ${tf.name}, badly hurt.`, 'bad', `C${t.id}`); } } },
  { code: 'C16', name: 'Rescue a captive', phase: 'act', sponsor: 'char', acts: 1, help: 'Shadowcraft. Breaks a friendly captive out of a force or holding in this province.',
    params: [{ key: 'char', label: 'Captive', type: 'choice', opts: (g, o) => charsHere(g, o, c => c.state === 'captive' && friendly(g, c.pos, OWNER(g, o))).filter(x => g.chars[x.v].state === 'captive') }, WHEN],
    odds: (g, o) => covertOdds(g, o, 35, 'x'),
    run(g, o, { c, f, P }) { const t = g.chars[+o.p.char], tf = t && g.forces[t.force]; if (!t || t.state !== 'captive' || !tf || tf.x !== f.x || tf.y !== f.y) return '!no such captive is held here'; if (!covertTry(g, c!, tf, clamp(35 + stat(c!, 'shadow') * 6 - guardOf(g, tf), 3, 95), `free ${t.name}`)) return; t.state = 'ok'; t.force = f.id; t.slot = 0; feat(c!, 'rescues'); renown(g, c!, P.id, 4); say(g, P.id, 'chars', `${cname(c!)} brought ${cname(t)} out of the cells of ${tf.name}.`, 'good', `C${c!.id}`); if (t.pos !== P.id) say(g, t.pos, 'chars', `${cname(t)} was rescued by ${c!.name} of ${P.name}.`, 'good', `C${t.id}`); } },
  { code: 'C17', name: 'Claim a deed', phase: 'act', sponsor: 'char', acts: 1, help: 'Asks the heralds to enter a deed in the rolls. A deed is granted in full or refused, and the action is spent either way. Each deed can be claimed by only so many, so do not wait once the terms are met.',
    params: [{ key: 'deed', label: 'Deed', type: 'choice', opts: (g, o) => DEEDS.filter(d => (g.deeds[d.id] || []).length < deedLimit(g, d) && knows(g, g.pos[OWNER(g, o)], `d:${d.id}`)).map(d => ({ v: d.id, l: `${d.name}: ${d.desc}` })) }, WHEN],
    run(g, o, { c }) { return claim(g, c!, String(o.p.deed)); } },
  { code: 'C18', name: 'Rest and heal', phase: 'act', sponsor: 'char', acts: 1, help: 'The character rests: wounds fall by 25, or by 50 if the force carries a healing draught (one is used). A shrine in the province adds 10.',
    params: [WHEN],
    run(g, o, { c, f, P }) { let h = 25; if (f.pos === P.id && (f.stock.draughts || 0) >= 1) { add(f.stock, 'draughts', -1); h = 50; } if (guildHere(g, f, 'shrine')) h += 10; c!.wounds = Math.max(0, c!.wounds - h); say(g, P.id, 'chars', `${cname(c!)} rested. Wounds now ${Math.round(c!.wounds)}%.`, undefined, `C${c!.id}`); } },
  { code: 'C19', name: 'Brew healing draughts', phase: 'act', sponsor: 'char', acts: 1, help: 'Woodcraft 3 or more. Makes one draught per two points of Woodcraft and adds them to the force’s stock.',
    params: [WHEN],
    run(g, o, { c, f, P }) { const w = stat(c!, 'wood'); if (w < 3) return '!it needs Woodcraft 3'; const n = Math.floor(w / 2); add(f.stock, 'draughts', n); study(g, c!, 'wood', 10); say(g, P.id, 'chars', `${cname(c!)} brewed ${n} healing draughts.`, undefined, `C${c!.id}`); } },
  { code: 'C20', name: 'Seek legends', phase: 'act', sponsor: 'char', acts: 1, help: 'Lore. In any settlement, the character listens for tales of lairs, ruins, and what sleeps in them. Uncovering five legends is part of the Loremaster’s deed.',
    params: [WHEN], odds: (g, o) => { const c = g.chars[o.who]; return c ? clamp(25 + stat(c, 'lore') * 9, 5, 95) : null; },
    run(g, o, { c, f, P }) { if (!locAt(g, f.x, f.y)) return '!legends are heard where people gather; go to a settlement'; const lo = stat(c!, 'lore'); if (lo < 1) return '!this character has no Lore'; study(g, c!, 'lore', 12); if (!throwDie(g, c!, clamp(25 + lo * 9, 5, 95), 'find the truth in a legend').ok) { say(g, P.id, 'chars', `${cname(c!)} heard nothing but old songs.`, undefined, `C${c!.id}`); return; } const un = allForces(g).filter(x => x.type === 'lair' && !P.seen[x.id]).sort((a, b) => dist(a.x, a.y, f.x, f.y) - dist(b.x, b.y, f.x, f.y))[0]; feat(c!, 'legends'); if (!un) { say(g, P.id, 'chars', `${cname(c!)} heard tales, but none that your maps do not already hold.`, undefined, `C${c!.id}`); return; } P.seen[un.id] = seenOf(g, un, true); const M = MONSTERS[un.lair!.monster]; say(g, P.id, 'chars', `${cname(c!)} heard a legend: ${un.name} lies at ${coord(un.x, un.y)}. It is said to hold ${TROOPS[M.troop].name.toLowerCase()}${un.lair!.relic ? ' and something of great worth' : ''}. The danger is ${['slight', 'slight', 'real', 'grave', 'mortal'][M.tier]}.`, 'good', `C${c!.id}`); } },
  { code: 'C21', name: 'Survey the land', phase: 'act', sponsor: 'char', acts: 1, help: 'Woodcraft or Engineering. Maps this province and its neighbours exactly, reports their soil and ores, and finds any lair within two provinces.',
    params: [WHEN],
    run(g, o, { c, f, P }) { if (stat(c!, 'wood') + stat(c!, 'engineer') < 1) return '!it needs Woodcraft or Engineering'; reveal(g, P.id, f.x, f.y, 2, 2); const rows: (string | number)[][] = []; for (let y = f.y - 1; y <= f.y + 1; y++) for (let x = f.x - 1; x <= f.x + 1; x++) if (inb(g, x, y) && prov(g, x, y).t !== 'water') { const p = prov(g, x, y); rows.push([coord(x, y), TERRAIN[p.t].name, p.fert.toFixed(2), p.iron, p.timber, p.stone, p.gems || '']); } say(g, P.id, 'chars', `${cname(c!)} surveyed the land about ${coord(f.x, f.y)}.`, undefined, `C${c!.id}`); sayE(g, P.id, 'chars', { k: 'tbl', head: ['Province', 'Land', 'Fertility', 'Iron', 'Timber', 'Stone', 'Gems'], rows }); } },
  // ----- market (no action cost) -----
  { code: 'K1', name: 'Buy at market', phase: 'act', sponsor: 'force', help: 'Buys goods at the marketplace in this province and loads them into the force. Prices rise as the market empties. A character with Commerce in the force gets better prices.',
    params: [{ key: 'good', label: 'What', type: 'choice', opts: (g, o) => { const f = SF(g, o), L = f && marketHere(g, f); return L ? tradeKeys(L).map(k => ({ v: k, l: `${label(k)}: ${fmt(L.loc!.market![k])} on offer at about ${(marketPrice(L, k) * 1.1).toFixed(1)} crowns` })) : []; } }, { key: 'n', label: 'How many', type: 'num', def: 10, min: 1 }, WHEN],
    run(g, o, { f, P }) { const L = marketHere(g, f); if (!L) return '!there is no market open to you here'; const k = String(o.p.good), M = L.loc!.market!; if (!GOODS[k] && !ITEMS[k]) return '!the market does not sell that'; let n = Math.min(Math.floor(+o.p.n || 0), Math.floor(M[k] || 0)); if (n <= 0) return 'the market has none to sell'; const unit = marketPrice(L, k) * 1.1 * (1 - Math.min(0.3, bestCommerce(g, f) * 0.03)); n = Math.min(n, Math.floor(P.crowns / unit)); if (n <= 0) return 'you have not the crowns'; const cost = Math.round(unit * n); P.crowns -= cost; if (L.pos > 1 && L.pos !== P.id) g.pos[L.pos].crowns += Math.round(cost * 0.1); M[k] -= n; add(f.stock, k, n); say(g, P.id, 'forces', `${fname(f)} bought ${fmt(n)} ${label(k).toLowerCase()} at ${L.name} for ${fmt(cost)} crowns.`, undefined, `F${f.id}`); } },
  { code: 'K2', name: 'Sell at market', phase: 'act', sponsor: 'force', help: 'Sells goods from the force’s stock at the marketplace in this province. Prices fall as the market fills.',
    params: [{ key: 'good', label: 'What', type: 'choice', opts: (g, o) => { const f = SF(g, o), L = f && marketHere(g, f); return f && L ? Object.keys(f.stock).filter(k => GOODS[k] || ITEMS[k]?.price).map(k => ({ v: k, l: `${label(k)} (${fmt(f.stock[k])} held), about ${(marketPrice(L, k) * 0.8).toFixed(1)} crowns each` })) : []; } }, { key: 'n', label: 'How many (0 = all)', type: 'num', def: 0, min: 0 }, WHEN],
    run(g, o, { f, P }) { const L = marketHere(g, f); if (!L) return '!there is no market open to you here'; const k = String(o.p.good), M = L.loc!.market!; if (!GOODS[k] && !ITEMS[k]?.price) return '!the market will not take that'; const n = Math.min(Math.floor(+o.p.n || f.stock[k] || 0), Math.floor(f.stock[k] || 0)); if (n <= 0) return '!nothing of that kind to sell'; const unit = marketPrice(L, k) * 0.8 * (1 + Math.min(0.3, bestCommerce(g, f) * 0.03)); const gain = Math.round(unit * n * (n > 200 ? 0.8 : 1)); P.crowns += gain; tally(g, P.id, 'trade', gain); M[k] = (M[k] || 0) + n; add(f.stock, k, -n); say(g, P.id, 'forces', `${fname(f)} sold ${fmt(n)} ${label(k).toLowerCase()} at ${L.name} for ${fmt(gain)} crowns.`, undefined, `F${f.id}`); } },
  { code: 'K3', name: 'Sell wares', phase: 'act', sponsor: 'force', help: 'Sells craftsmen’s wares at the marketplace in this province. Wares are worth 4 crowns at home and up to three times that far away (the premium grows with distance from where they were made). A market takes only so many wares a month.',
    params: [WHEN],
    run(g, o, { f, P }) { const L = marketHere(g, f); if (!L) return '!there is no market open to you here'; let room = Math.floor(L.loc!.pop / 4) - L.loc!.waresSold, sold = 0, gain = 0; const com = 1 + Math.min(0.4, bestCommerce(g, f) * 0.04); for (const [og, n] of Object.entries(f.wares)) { const src = g.forces[+og]; const d = src ? dist(src.x, src.y, L.x, L.y) : 8; const m = Math.min(n, Math.max(0, room)); if (m <= 0) continue; gain += m * 4 * Math.min(3, 1 + d / 7) * com; room -= m; sold += m; f.wares[og] -= m; if (f.wares[og] <= 0) delete f.wares[og]; } if (!sold) return 'no wares were sold (none carried, or the market is glutted this month)'; L.loc!.waresSold += sold; P.crowns += Math.round(gain); tally(g, P.id, 'trade', Math.round(gain)); for (const c of charsIn(g, f.id)) if (stat(c, 'commerce') > 0) study(g, c, 'commerce', 6); say(g, P.id, 'forces', `${fname(f)} sold ${fmt(sold)} wares at ${L.name} for ${fmt(gain)} crowns.`, 'good', `F${f.id}`); } },
  // ----- contests, bounties, and single combat -----
  { code: 'B19', name: 'Pledge to a contest', phase: 'basic', sponsor: 'pos', help: 'Enters your house in a contest the heralds or another house have proclaimed. The fee joins the purse. From the month you pledge, what your house does is counted; when the contest ends, the purse is shared among the first three. Nobody has to pledge to anything.',
    params: [{ key: 'contest', label: 'Contest', type: 'choice', opts: (g, o) => openContests(g, OWNER(g, o)).map(c => ({ v: c.id, l: `${c.name}: fee ${c.fee}, purse ${fmt(c.purse)}` })) }],
    run(g, o, { P }) { return pledge(g, P, (g.contests || []).find(c => c.id === +o.p.contest)); } },
  { code: 'B20', name: 'Proclaim a contest', phase: 'basic', sponsor: 'pos', help: 'Your house puts up a purse and has the heralds proclaim a contest about one of your holdings or forces, open to every house with a banner within sixteen provinces. It runs six months (a tourney, three). You may pledge to your own contest like anyone else.',
    params: [{ key: 'kind', label: 'Kind', type: 'choice', def: 'hunt', opts: () => [{ v: 'hunt', l: 'A hunt: lairs and ruins cleared' }, { v: 'tourney', l: 'A tourney: champions in the lists' }, { v: 'fair', l: 'A fair: crowns earned at market' }, { v: 'crusade', l: 'A crusade: Ashen soldiers slain' }, { v: 'wager', l: 'A wager: renown gained' }] },
      { key: 'at', label: 'Held at', type: 'choice', opts: (g, o) => ownForces(g, OWNER(g, o)).map(fo) }, { key: 'purse', label: 'Purse (crowns)', type: 'num', def: 300, min: 200, max: 20000 }],
    run(g, o, { P }) { const at = g.forces[+o.p.at]; if (!at || at.pos !== P.id) return '!name one of your own holdings or forces'; const kind = String(o.p.kind); if (!['hunt', 'tourney', 'fair', 'crusade', 'wager'].includes(kind)) return '!no such kind of contest'; const purse = +o.p.purse || 0; if (purse < 200) return '!the heralds will not cry a purse under 200 crowns'; if (P.crowns < purse) return `!you have not ${purse} crowns`; if ((g.contests || []).filter(c => !c.done && c.by === P.id).length >= 1) return '!your house already has a contest running'; P.crowns -= purse; const c = callContest(g, kind as any, at, { by: P.id, purse, fee: Math.round(purse / 10), r: g.world ? 16 : 0 }); say(g, P.id, 'contests', `The heralds have proclaimed ${c.name} in your name, with a purse of ${fmt(purse)} crowns.`, 'good'); } },
  { code: 'C22', name: 'Take a bounty', phase: 'act', sponsor: 'char', acts: 1, help: 'In a free or friendly settlement, a character of a party without soldiers asks the elders what troubles the country. They name the nearest lair within twelve provinces, mark it on your map, and promise crowns for clearing it. A house holds one bounty at a time; taking a new one gives up the old.',
    params: [WHEN],
    run(g, o, { c, f, P }) { const L = locAt(g, f.x, f.y); if (!L || hostile(g, P.id, L.pos)) return '!bounties are posted where people gather; go to a settlement that is not your enemy’s'; if (soldiers(f) > 0) return '!the elders post bounties for bands, not for armies'; const t = allForces(g).filter(x => x.type === 'lair' && dist(x.x, x.y, L.x, L.y) <= 12 && x.id !== P.quest?.lair).sort((a, b) => dist(a.x, a.y, L.x, L.y) - dist(b.x, b.y, L.x, L.y))[0]; if (!t) return 'the elders know of nothing that troubles the country hereabouts'; const crowns = Math.round((120 + t.lair!.tier * 140 + Math.min(300, L.loc!.pop / 20)) * (1 + stat(c!, 'inf') * 0.02)); P.quest = { lair: t.id, from: L.id, crowns }; P.seen[t.id] = seenOf(g, t, true); const M = MONSTERS[t.lair!.monster]; say(g, P.id, 'chars', `${cname(c!)} took a bounty from the elders of ${L.name}: ${fmt(crowns)} crowns for clearing ${t.name} at ${coord(t.x, t.y)}, where ${TROOPS[M.troop].name.toLowerCase()} are said to den.`, 'good', `C${c!.id}`); } },
  { code: 'C23', name: 'Challenge to single combat', phase: 'act', sponsor: 'char', acts: 1, help: 'Calls out a character of another house, or a masterless one, in this province. They fight until one yields; nobody dies of it, and it is no act of war. The victor gains renown, the more for beating a better fighter. A character behind walls may decline a stronger challenger.',
    params: [{ key: 'char', label: 'Opponent', type: 'choice', opts: (g, o) => charsHere(g, o, c => c.pos !== OWNER(g, o) && c.state === 'ok') }, WHEN],
    odds: (g, o) => { const c = g.chars[o.who], t = g.chars[+o.p.char]; return c && t ? clamp(Math.round(50 + (stat(c, 'cmb') - stat(t, 'cmb')) * 9 - (c.wounds - t.wounds) * 0.4), 5, 95) : null; },
    run(g, o, { c, f, P }) { const t = g.chars[+o.p.char], tf = t && g.forces[t.force]; if (!t || !tf || t.state !== 'ok' || t.pos === P.id || tf.x !== f.x || tf.y !== f.y || tf.type === 'lair') return '!no such opponent is here'; if (c!.wounds >= 60) return '!too badly hurt to fight'; if (tf.type === 'location' && stat(t, 'cmb') < stat(c!, 'cmb') && rnd(g) < 0.5) { say(g, P.id, 'chars', `${cname(c!)} called out ${t.name} before the gate of ${tf.name}. ${t.name} did not come down.`, 'info', `C${c!.id}`); if (t.pos > 1) say(g, t.pos, 'chars', `${c!.name} of ${P.name} challenged ${cname(t)} at ${tf.name}, who kept to the walls.`, 'info', `C${t.id}`); return; } const better = stat(t, 'cmb') - stat(c!, 'cmb'); const r = duel(g, c!, t); const won = r.winner === c; feat(r.winner, 'duels'); tally(g, r.winner.pos, 'duels'); renown(g, r.winner, r.winner.pos, clamp(3 + (won ? better : -better), 1, 10)); study(g, c!, 'cmb', 12); study(g, t, 'cmb', 12); say(g, P.id, 'chars', `${cname(c!)} fought ${t.name}${t.pos > 1 ? ' of ' + pname(g, t.pos) : ''} in single combat at ${coord(f.x, f.y)} and ${won ? 'won' : 'lost'} in ${r.rounds} passes. Wounds now ${Math.round(c!.wounds)}%.`, won ? 'good' : 'bad', `C${c!.id}`); if (t.pos > 1) say(g, t.pos, 'chars', `${cname(t)} was challenged by ${c!.name} of ${P.name} and ${won ? 'lost' : 'won'}. Wounds now ${Math.round(t.wounds)}%.`, won ? 'bad' : 'good', `C${t.id}`); } },
  { code: 'C26', name: 'Ask after a rumour', phase: 'act', sponsor: 'char', acts: 1, help: 'In any settlement that is not your enemy’s, the character buys drinks and asks until someone knows. If it goes well the house learns whether a rumour is true, and a true one goes onto the map. Lore helps most, then Shadowcraft and Influence.',
    params: [{ key: 'rumour', label: 'Rumour', type: 'choice', opts: (g, o) => (g.pos[OWNER(g, o)].rumours || []).filter(r => !r.state).map(r => ({ v: r.id, l: `${TALES[r.k].title}, about ${coord(r.x, r.y)}` })) }, WHEN],
    odds: (g, o) => askOdds(g, o.who, g.pos[OWNER(g, o)].rumours?.find(r => r.id === +o.p.rumour)),
    run(g, o, { c, f, P }) {
      const r = P.rumours?.find(x => x.id === +o.p.rumour && !x.state); if (!r) return '!there is no such rumour left to ask about';
      const L = locAt(g, f.x, f.y); if (!L || hostile(g, P.id, L.pos)) return '!rumours are asked after where people gather; go to a settlement that is not your enemy’s';
      const it = throwDie(g, c!, askOdds(g, c!.id, r)!, 'get to the bottom of a rumour'), ref = `C${c!.id}`; study(g, c!, 'lore', 8);
      if (!it.ok) { say(g, P.id, 'chars', `${cname(c!)} asked all over ${L.name} about what ${r.by} said, and heard it told four new ways.`, undefined, ref); return; }
      const found = askedOut(g, P, r); if (!found) return 'nobody remembers anything about it now';
      say(g, P.id, 'chars', found.lie ? `${cname(c!)} asked at ${L.name} until it was sure. “${r.t}” That was only talk.` : `${cname(c!)} asked at ${L.name} until it was sure. It is true, and the place is ${found.f ? `${found.f.name}, ` : ''}at ${coord(r.x, r.y)}: “${r.t}”`, found.lie ? 'info' : 'good', ref);
    } },
  { code: 'M12', name: 'Take service', only: 'hero', phase: 'mil', sponsor: 'field', help: 'A band without a hall hires out to a settlement in this province for the month. It is paid by the size of the place and the band’s skill at arms, it eats at the settlement’s table, and it stands in the gate if the place is attacked.',
    params: [WHEN_POST],
    run(g, o, { f, P }) { const L = locAt(g, f.x, f.y); if (!L || hostile(g, P.id, L.pos) || L.pos === P.id) return '!there is no settlement here that would hire you'; if (f.moved) return 'a band that has been on the road all month finds the gate shut and the hiring done'; const arms = charsIn(g, f.id).reduce((s, c) => s + stat(c, 'cmb'), 0); const pay = Math.round(clamp(20 + L.loc!.pop / 60 + arms * 5, 40, 420)); P.crowns += pay; f.mil = 'patrol'; f.guard = L.id; for (const c of charsIn(g, f.id)) c.wounds = Math.max(0, c.wounds - 10); if (L.pos > 1 && g.pos[L.pos].regard[P.id] !== undefined) g.pos[L.pos].regard[P.id] += 4; say(g, P.id, 'forces', `${fname(f)} took service with ${L.name} for the month and was paid ${fmt(pay)} crowns.`, 'good', `F${f.id}`); } },
  // ======================= MILITARY =======================
  { code: 'M0', name: 'Stand to', phase: 'mil', sponsor: 'force', help: 'The force rests in place. Morale recovers.', params: [WHEN_POST],
    run(g, o, { f }) { for (const t of f.slots) if (t) t.morale = Math.min(110, t.morale + 6); } },
  { code: 'M1', name: 'Conquer a holding', phase: 'mil', sponsor: 'field', help: 'Storms a holding in this province and, if the garrison breaks, takes it for your house. Walls add 30% per level to the defence and stop cavalry charges. Attacking a house you are at peace with means war between your factions. You may name a slot to leave behind as the new garrison.',
    params: [{ key: 'target', label: 'Holding', type: 'choice', opts: (g, o) => here(g, o, x => x.type === 'location' && !friendly(g, OWNER(g, o), x.pos)).map(fo) }, { key: 'garrison', label: 'Leave as garrison', type: 'choice', def: 0, opts: (g, o) => [{ v: 0, l: 'No one' }, ...slotOpts(g.forces[o.who]).filter(x => !x.l.endsWith('empty'))] }, WHEN_POST],
    run(g, o, { f }) { const L = g.forces[+o.p.target]; if (!L || !L.loc || L.x !== f.x || L.y !== f.y) return '!there is no such holding in this province'; return assault(g, f, L, 'conquer', +o.p.garrison || 0); } },
  { code: 'M2', name: 'Sack a holding', phase: 'mil', sponsor: 'field', help: 'Storms a holding in this province to plunder it. If the garrison breaks you carry off half its stores and a levy of crowns, and leave it poorer and angrier. The holding does not change hands.',
    params: [{ key: 'target', label: 'Holding', type: 'choice', opts: (g, o) => here(g, o, x => x.type === 'location' && !friendly(g, OWNER(g, o), x.pos)).map(fo) }, WHEN_POST],
    run(g, o, { f }) { const L = g.forces[+o.p.target]; if (!L || !L.loc || L.x !== f.x || L.y !== f.y) return '!there is no such holding in this province'; return assault(g, f, L, 'sack', 0); } },
  { code: 'M3', name: 'Attack a force', phase: 'mil', sponsor: 'force', help: 'Attacks a field force in this province. The loser is driven off, may lose characters to capture, and leaves most of its baggage. Attacking a force you are at peace with means war.',
    params: [{ key: 'target', label: 'Force', type: 'choice', opts: (g, o) => here(g, o, x => x.type === 'field' && !friendly(g, OWNER(g, o), x.pos)).map(fo) }, WHEN_POST],
    run(g, o, { f, P }) { const t = g.forces[+o.p.target]; if (!t || t.type !== 'field' || t.x !== f.x || t.y !== f.y) return 'the enemy was not found in this province'; if (friendly(g, P.id, t.pos)) return '!you cannot attack a friend'; if (t.pos > 1 && !hostile(g, P.id, t.pos)) declareWar(g, P.faction, fac(g, t.pos), `${P.name} fell upon ${t.name} without a declaration.`); engageField(g, f, t); } },
  { code: 'M4', name: 'Assail a lair or ruin', phase: 'mil', sponsor: 'field', help: 'Goes in after whatever lives in a lair or ruin in this province. If the party or legion wins, the hoard is yours. Ruins have several depths, each worse than the last.',
    params: [{ key: 'target', label: 'Lair', type: 'choice', opts: (g, o) => here(g, o, x => x.type === 'lair' && !!g.pos[OWNER(g, o)].seen[x.id]).map(fo) }, WHEN_POST],
    run(g, o, { f, P }) {
      const L = g.forces[+o.p.target]; if (!L) return '!the lair stands empty. Somebody was there first'; if (!L.lair || L.x !== f.x || L.y !== f.y) return '!there is no such lair in this province';
      const r = battle(g, f, L, { kind: 'lair', place: coord(L.x, L.y), terrain: prov(g, L.x, L.y).t }); reportBattle(g, r, f, L);
      if (!r.atkWon) { say(g, P.id, 'forces', `${fname(f)} was beaten back from ${L.name}.`, 'bad', `F${f.id}`); L.slots[0] && (L.slots[0].morale = 100); if (soldiers(f) === 0 && !charsIn(g, f.id).length) removeForce(g, f); return; }
      const la = L.lair, coin = L.stock.crowns || 0; P.crowns += coin;
      let found = `${fmt(coin)} crowns`; if (la.relic && (la.depth <= 1)) { add(f.stock, la.relic, 1); found += ` and a ${ITEMS[la.relic].name.toLowerCase()} (${ITEMS[la.relic].desc})`; }
      for (const c of r.aChars) { feat(c, 'lairs'); c.renown += la.tier * 2; if (la.monster === 'drake') feat(c, 'drake'); if (la.ruin && la.depth <= 1) feat(c, 'ruins'); study(g, c, 'cmb', 15); }
      P.renown += la.tier * 4; tally(g, P.id, 'hunt', la.tier); tally(g, P.id, 'lairs');
      for (const id of witnesses(g, L.x, L.y, 3, [P.id])) ev(g, id, { k: 'mark', x: L.x, y: L.y, t: `${f.name} of ${P.name} cleared ${la.ruin && la.depth > 1 ? 'a level of ' : ''}${L.name}`, tone: id === P.id ? 'good' : 'info' });
      if (P.quest && P.quest.lair === L.id && !(la.ruin && la.depth > 1)) { const from = g.forces[P.quest.from]; P.crowns += P.quest.crowns; renown(g, null, P.id, 6); for (const c of r.aChars) feat(c, 'bounties'); say(g, P.id, 'forces', `The bounty on ${L.name} is yours: ${fmt(P.quest.crowns)} crowns${from ? ', counted out by the elders of ' + from.name : ''}.`, 'good', `F${f.id}`); delete P.quest; }
      if (la.ruin && la.depth > 1) { la.depth--; la.tier = Math.min(3, la.tier + 1); const m = pick(g, Object.keys(MONSTERS).filter(k => MONSTERS[k].tier === la.tier && k !== 'drake')); const M = MONSTERS[m]; la.monster = m; L.slots = [troop('beast', M.troop, ri(g, M.n[0], M.n[1]), 2 + M.tier), null, null, null, null, null, null, null]; L.stock = { crowns: ri(g, M.hoard[0], M.hoard[1]) }; say(g, P.id, 'forces', `${fname(f)} cleared a level of ${L.name} and found ${found}. A stair leads deeper; something moves below.`, 'good', `F${f.id}`); return; }
      say(g, P.id, 'forces', `${fname(f)} cleared ${L.name} and found ${found}.`, 'good', `F${f.id}`);
      if (la.tier >= 3) news(g, `${L.name} has been cleared by ${P.name}.`, { k: 'lair', x: L.x, y: L.y, a: P.id, name: L.name });
      for (const q of g.pos) delete q.seen[L.id];
      delete g.forces[L.id];
    } },
  { code: 'M5', name: 'Patrol and protect', phase: 'mil', sponsor: 'field', help: 'Until your next turn the force guards this province: it intercepts hostile forces that march in (up to half again its own strength) and meets any assault on a friendly holding here in the open field before the walls are tried.',
    params: [WHEN_POST], run(g, o, { f }) { f.mil = 'patrol'; } },
  { code: 'M6', name: 'Explore and map', phase: 'mil', sponsor: 'field', help: 'Scouts range out: everything within two provinces is mapped, forces and holdings there are sighted, and lairs within two provinces are found.',
    params: [WHEN_POST], run(g, o, { f, P }) { reveal(g, P.id, f.x, f.y, 2 + (sightR(g, f) > 1 ? 1 : 0), 2); say(g, P.id, 'forces', `${fname(f)} scouted the country about ${coord(f.x, f.y)}.`, undefined, `F${f.id}`); } },
  { code: 'M7', name: 'Training camp', phase: 'mil', sponsor: 'force', help: 'A force that has not marched this turn drills all its soldiers. Faster with a commander of high Tactics. Soldiers in camp eat half again as much.',
    params: [WHEN_POST], run(g, o, { f, P }) { if (f.moved) return 'a force cannot hold a training camp in a month it has marched'; const cmd = commander(g, f), tac = cmd ? stat(cmd, 'tac') : 0, cap = Math.min(10, 3 + Math.floor(tac / 2)); const ups: string[] = []; for (const t of f.slots) if (t && t.lvl < cap && !TROOPS[t.kind].monster) { t.xp += 25 + tac * 5; if (t.xp >= 100) { t.xp -= 100; t.lvl++; ups.push(`${TROOPS[t.kind].name.toLowerCase()} to level ${t.lvl}`); } } f.mil = 'camp'; if (cmd) study(g, cmd, 'tac', 8); say(g, P.id, 'forces', `${fname(f)} held a training camp${ups.length ? ': ' + ups.join(', ') : ''}.`, undefined, `F${f.id}`); } },
  { code: 'M8', name: 'Forage', phase: 'mil', sponsor: 'field', help: 'The force lives off the land, gathering food according to its numbers and the fertility of the province. Foraging near someone else’s holding is resented.',
    params: [WHEN_POST], run(g, o, { f, P }) { const p = prov(g, f.x, f.y); const n = Math.round(Math.min(soldiers(f) * 3 + charsIn(g, f.id).length * 8, p.fert * 700) * (isWinter(g) ? 0.4 : 1)); add(f.stock, 'food', n); const L = locAt(g, f.x, f.y); if (L && L.pos !== P.id) { L.loc!.prosperity -= 3; if (g.pos[L.pos].regard[P.id] !== undefined) g.pos[L.pos].regard[P.id] -= 5; } say(g, P.id, 'forces', `${fname(f)} foraged ${fmt(n)} food.`, undefined, `F${f.id}`); } },
  { code: 'M9', name: 'Besiege a holding', phase: 'mil', sponsor: 'field', help: 'Invests a hostile holding in this province. While the siege holds, its fields lie untended, its market is shut, unrest climbs, and the garrison’s morale sinks each month. The siege lasts as long as the force stays and keeps at least a third of the garrison’s numbers.',
    params: [{ key: 'target', label: 'Holding', type: 'choice', opts: (g, o) => here(g, o, x => x.type === 'location' && !friendly(g, OWNER(g, o), x.pos)).map(fo) }, WHEN_POST],
    run(g, o, { f, P }) { const L = g.forces[+o.p.target]; if (!L || !L.loc || L.x !== f.x || L.y !== f.y) return '!there is no such holding in this province'; if (friendly(g, P.id, L.pos)) return '!you cannot besiege a friend'; if (soldiers(f) < Math.max(30, soldiers(L) / 3)) return 'the force is too small to invest the place'; if (L.pos > 1 && !hostile(g, P.id, L.pos)) declareWar(g, P.faction, fac(g, L.pos), `${P.name} laid siege to ${L.name} without a declaration.`); L.loc.siege = f.id; f.mil = 'siege'; say(g, P.id, 'forces', `${fname(f)} has laid siege to ${L.name}.`, 'info', `F${f.id}`); say(g, L.pos, 'holdings', `${L.name} is besieged by ${f.name} of ${P.name}.`, 'bad'); } },
  { code: 'M11', name: 'Build a road', phase: 'mil', sponsor: 'field', help: 'Fifty or more soldiers who have not marched this turn lay a road through this province. Marching between two provinces that both have roads costs 3 movement points whatever the terrain.',
    params: [WHEN_POST], run(g, o, { f, P }) { if (f.moved) return 'a force cannot build in a month it has marched'; if (soldiers(f) < 50) return '!it takes fifty soldiers'; const p = prov(g, f.x, f.y); if (p.road) return '!there is a road here already'; p.road = 1; say(g, P.id, 'forces', `${fname(f)} laid a road through ${coord(f.x, f.y)}.`, 'good', `F${f.id}`); } },
  // ======================= MOVEMENT =======================
  { code: 'V1', name: 'March', phase: 'move', sponsor: 'field', help: 'Moves a field force along a route. A legion has 30 movement points a month (42 if every soldier is mounted), a party 40. Plains cost 5 a province, forest and moor 7, hills 9, fen and deepwood 10, mountains 15; diagonal steps cost 40% more, rivers add 2, winter adds a quarter. Forced march: 30% farther, but the force fights at 60% this turn. Stealth: 30% shorter, and hard to sight.',
    params: [{ key: 'path', label: 'Route', type: 'path' }, { key: 'mode', label: 'Manner', type: 'choice', def: 'march', opts: () => [{ v: 'march', l: 'Ordinary march' }, { v: 'forced', l: 'Forced march' }, { v: 'stealth', l: 'By stealth' }] }],
    run(g, o, { f }) { return march(g, f, String(o.p.path || ''), String(o.p.mode || 'march')); } },
  // ======================= PRODUCTION =======================
  { code: 'P1', name: 'Set the labour of the people', phase: 'prod', sponsor: 'loc', help: 'Divides the working population among the trades, in percent. Anyone left over idles for a little tax. These settings stand until changed. Farmers feed the holding (one food per head per month; soldiers eat too). Smiths and armourers need iron and timber in the store.',
    params: [{ key: 'alloc', label: 'Labour', type: 'alloc' }],
    run(g, o, { f }) { const a = o.p.alloc || {}; let sum = 0; const out: any = {}; for (const j of JOBLIST) { out[j] = clamp(Math.round(+a[j] || 0), 0, 100); sum += out[j]; } if (sum > 100) return '!the shares come to more than a hundred'; f.loc!.alloc = out; } },
  { code: 'P2', name: 'Set the workshops', phase: 'prod', sponsor: 'loc', help: 'Chooses what the weaponsmiths and armourers make, and whether craftsmen work for coin at home or make wares to be carried and sold far away for more.',
    params: [{ key: 'smith', label: 'Weaponsmiths make', type: 'choice', def: 'spears', opts: () => ['spears', 'swords', 'bows'].map(k => ({ v: k, l: label(k) })) }, { key: 'armour', label: 'Armourers make', type: 'choice', def: 'shields', opts: () => ['shields', 'mail'].map(k => ({ v: k, l: label(k) })) }, { key: 'wares', label: 'Craftsmen make', type: 'choice', def: 'crowns', opts: () => [{ v: 'crowns', l: 'Coin at home' }, { v: 'wares', l: 'Wares for the road' }] }],
    run(g, o, { f }) { const L = f.loc!; if (['spears', 'swords', 'bows'].includes(o.p.smith)) L.smith = o.p.smith; if (['shields', 'mail'].includes(o.p.armour)) L.armour = o.p.armour; L.wares = o.p.wares === 'wares'; } },
  { code: 'P3', name: 'Set rations and taxes', phase: 'prod', sponsor: 'loc', help: 'Lean rations save a quarter of the food but stop growth and stir unrest. Generous rations speed growth and calm the people. Light taxes calm, heavy taxes anger and slowly ruin prosperity.',
    params: [{ key: 'rations', label: 'Rations', type: 'choice', def: 1, frac: true, opts: () => [{ v: 0.75, l: 'Lean' }, { v: 1, l: 'Ordinary' }, { v: 1.25, l: 'Generous' }] }, { key: 'tax', label: 'Taxes', type: 'choice', def: 1, opts: () => [{ v: 0.6, l: 'Light' }, { v: 1, l: 'Customary' }, { v: 1.5, l: 'Heavy' }] }],
    run(g, o, { f }) { const L = f.loc!; if ([0.75, 1, 1.25].includes(+o.p.rations)) L.rations = +o.p.rations; if ([0.6, 1, 1.5].includes(+o.p.tax)) L.tax = +o.p.tax; } },
];

export const swayNeed = (L: Force) => Math.round(40 + L.loc!.pop / 60 + L.loc!.walls * 8 + (L.loc!.seat ? 160 : 0));
export const SPECS: Record<string, Spec> = Object.assign(Object.create(null), Object.fromEntries(S.map(s => [s.code, s])));
export const SPEC_LIST = S;
export const PHASE_NAME: Record<string, string> = { basic: 'Basic orders', act: 'Character actions and trade', mil: 'Military orders', move: 'Movement', prod: 'Production' };

export function sponsorName(g: Game, o: Order): string {
  const s = SPECS[o.code];
  if (!s || s.sponsor === 'pos') return 'your house';
  if (s.sponsor === 'char') return g.chars[o.who] ? cname(g.chars[o.who]) : `C${o.who}`;
  return g.forces[o.who] ? fname(g.forces[o.who]) : `F${o.who}`;
}
export function describe(g: Game, o: Order): string {
  const s = SPECS[o.code]; if (!s) return o.code;
  const parts: string[] = [];
  for (const p of s.params) {
    if (p.show && !p.show(o)) continue;
    const v = o.p[p.key];
    if (v === undefined || v === '') continue;
    if (p.type === 'choice') { if (p.key === 'when') continue; const op = p.opts!(g, o).find(x => String(x.v) === String(v)); parts.push(op ? op.l.split(':')[0] : String(v)); }
    else if (p.type === 'path') parts.push(`${String(v).length} provinces`);
    else if (p.type === 'alloc') parts.push(JOBLIST.filter(j => v[j]).map(j => `${JOBS[j].name.toLowerCase()} ${v[j]}%`).join(', '));
    else if (p.type === 'spot') parts.push(Array.isArray(v) ? coord(v[0], v[1]) : '');
    else if (p.type === 'num') parts.push(`${p.label.split(' (')[0].toLowerCase()} ${v}`);
    else parts.push(String(v));
  }
  return parts.join('; ');
}

/** Runs one order for a position. Failures go to the "orders" section of that position's report. */
/** Orders come from desks the server does not control. Whatever was written, the order is carried out with whole, bounded numbers, plain words, and only the parameters it has. */
function cleanParams(g: Game, s: Spec, raw: Record<string, any> | undefined): Record<string, any> {
  const p: Record<string, any> = {};
  if (!raw || typeof raw !== 'object') return p;
  for (const q of s.params) {
    const v = raw[q.key];
    if (v === undefined || v === null) continue;
    if (q.type === 'num') { const n = Math.floor(Number(v)); if (Number.isFinite(n)) p[q.key] = clamp(n, q.min ?? 0, q.max ?? 1e9); }
    else if (q.type === 'choice') {
      if (typeof v === 'string') { if (!(v in Object.prototype)) p[q.key] = v.slice(0, 60); }      // never a name every object answers to
      else if (typeof v === 'number' && Number.isFinite(v)) p[q.key] = q.frac ? v : Math.floor(v);
    }
    else if (q.type === 'text') { if (typeof v === 'string') p[q.key] = v.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 30); }
    else if (q.type === 'path') { if (typeof v === 'string' || typeof v === 'number') p[q.key] = String(v).replace(/[^1-8]/g, '').slice(0, 60); }
    else if (q.type === 'alloc') { if (typeof v === 'object' && !Array.isArray(v)) { const a: Record<string, number> = {}; for (const j of JOBLIST) { const n = Math.floor(Number(v[j])); a[j] = Number.isFinite(n) ? clamp(n, 0, 100) : 0; } p[q.key] = a; } }
    else if (q.type === 'spot') { if (Array.isArray(v) && v.length === 2) { const x = Math.floor(Number(v[0])), y = Math.floor(Number(v[1])); if (inb(g, x, y)) p[q.key] = [x, y]; } }
  }
  if (raw.when === 'pre' || raw.when === 'post') p.when = raw.when;
  return p;
}

export function exec(g: Game, posId: number, order: Order) {
  const s = SPECS[order.code]; if (!s) return;
  const o: Order = { uid: order.uid, code: order.code, who: Math.floor(Number(order.who)) || 0, p: cleanParams(g, s, order.p) };
  const P = g.pos[posId];
  const fail = (why: string) => say(g, posId, 'orders', `${o.code} ${s.name}, ${sponsorName(g, o)}: ${why}.`, 'bad');
  if (s.only && P.arch !== s.only) return fail('only a band without a hall can do that');
  let c: Character | undefined, f: Force | undefined;
  if (s.sponsor === 'char') {
    c = g.chars[o.who];
    if (!c || c.pos !== posId) return fail('no such character of yours');
    if (c.state !== 'ok') return fail(`${c.name} is ${c.state === 'dead' ? 'dead' : 'a captive'} and cannot act`);
    f = g.forces[c.force];
  } else if (s.sponsor === 'pos') f = g.forces[P.home] || ownForces(g, posId)[0];
  else {
    f = g.forces[o.who];
    if (!f || f.pos !== posId) return fail('no such force of yours');
    if (s.sponsor === 'field' && f.type !== 'field') return fail('only a field force can do that');
    if (s.sponsor === 'loc' && f.type !== 'location') return fail('only a holding can do that');
  }
  if (!f) return fail('the sponsor has no force');
  if (s.acts && c && c.acts < s.acts) return fail(`${c.name} has no actions left this month`);
  if (s.phase === 'mil' && f.milDone) return fail('the force has already carried out a military order this month');
  let r: string | void;
  try { r = s.run(g, o, { P, c, f }); } catch (e: any) { r = `the order was garbled in the writing (${e?.message || e})`; }
  const invalid = typeof r === 'string' && r.startsWith('!');
  if (s.acts && c && !invalid) c.acts -= s.acts;
  if (s.phase === 'mil' && !invalid && g.forces[f.id]) f.milDone = true;
  if (r) fail(invalid ? r.slice(1) : r);
}

void WILD; void LOCKIND; void ownLocs;
