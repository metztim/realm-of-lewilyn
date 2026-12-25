import type { Game, Force, Position } from './types';
import { FREE } from './types';
import { TROOPS, RACES, FARMMOD, LOCKIND, GUILDS, FACTIONS, TERRAIN, DEEDS } from './data';
import {
  rnd, ri, pick, shuffle, clamp, dist, prov, month, dateStr, coord, allForces, allChars, forcesAt, locAt, charsIn, soldiers, stat, friendly, hostile, warKey, fac,
  add, maxMP, newForce, newChar, say, sayE, tide, humans, fmt, reveal, flee, removeForce, fname, cname, pname, ownForces, ownLocs, ownChars, SECTION_ORDER, forceKind, forceStr, inb,
} from './util';
import { SPECS, exec, cleanup, declareWar, makePeace, takeLocation, sightR, workName } from './orders';
import { aiOrders } from './ai';
import { adopt, regionOf } from './world';
import { contests, reckon, isYearEnd, learn, tread } from './contests';
import { deedLimit } from './util';
import { news, spread, tale, travellers } from './rumour';
import { caller, callers } from './meeting';
import { troop } from './worldgen';
import { personName } from './data';

/** Opens a report for every human house (or only the ones named). Everything said until endReport lands in them. */
function startReport(g: Game, only?: number[], turn = g.turn) {
  g.cur = {};
  for (const P of humans(g)) if (!only || only.includes(P.id)) g.cur[P.id] = { turn, date: dateStr(g), sections: [] };
}
function endReport(g: Game) {
  for (const [id, r] of Object.entries(g.cur || {})) {
    r.sections.sort((a, b) => SECTION_ORDER.indexOf(a.id) - SECTION_ORDER.indexOf(b.id));
    (g.pos[+id].reports ||= []).push(r);
  }
  delete g.cur;
}

// ---------------- production ----------------
const SMITH: Record<string, Record<string, number>> = { spears: { iron: 0.2, timber: 0.3 }, swords: { iron: 0.6 }, bows: { timber: 0.4 }, shields: { timber: 0.3, iron: 0.2 }, mail: { iron: 1 } };
export function stewardOf(g: Game, L: Force) { const c = g.chars[L.loc!.steward]; return c && c.force === L.id && c.state === 'ok' && c.pos === L.pos ? c : null; }
export function efficiency(g: Game, L: Force) { const loc = L.loc!, st = stewardOf(g, L); return clamp(1 + loc.prosperity / 200, 0.4, 2) * (1 + (st ? stat(st, 'steward') * 0.02 : 0)) * (loc.unrest > 60 ? 0.8 : 1); }
const guildLvl = (L: Force, k: string) => L.loc!.guilds.find(x => x.kind === k)?.lvl || 0;

function make(L: Force, units: number, what: string): number {
  let n = units;
  for (const [k, q] of Object.entries(SMITH[what])) n = Math.min(n, (L.stock[k] || 0) / q);
  n = Math.floor(n);
  if (n > 0) { for (const [k, q] of Object.entries(SMITH[what])) add(L.stock, k, -n * q); add(L.stock, what, n); }
  return n;
}

/** One holding's month: what it makes, eats, builds, and how its people take it. A forecast runs it `sure`, without the roll for revolt. */
export function produce(g: Game, L: Force, sure = false) {
  const loc = L.loc!, p = prov(g, L.x, L.y), P = g.pos[L.pos];
  if (!stewardOf(g, L)) loc.steward = 0;
  const sf = g.forces[loc.siege];
  if (loc.siege && (!sf || sf.x !== L.x || sf.y !== L.y || sf.mil !== 'siege' || soldiers(sf) < Math.max(20, soldiers(L) / 3))) { loc.siege = 0; say(g, L.pos, 'holdings', `The siege of ${L.name} is lifted.`, 'good'); }
  const eff = efficiency(g, L), W = (j: keyof typeof loc.alloc) => (loc.pop * loc.alloc[j]) / 100;
  const out: Record<string, number> = {};
  out.food = Math.round(W('farm') * 2 * p.fert * FARMMOD[month(g)] * eff * (loc.siege ? 0.2 : 1) * (loc.bounty === g.turn ? 1.5 : 1));
  out.iron = Math.round(W('mine') * 0.05 * p.iron * eff); out.gems = Math.round(W('mine') * 0.003 * p.gems * eff);
  out.timber = Math.round(W('wood') * 0.08 * p.timber * eff); out.stone = Math.round(W('quarry') * 0.06 * p.stone * eff);
  out.horses = Math.round(W('herd') * 0.02 * p.fert * eff * (p.t === 'plains' || p.t === 'moor' ? 1.3 : 1));
  for (const k of ['food', 'iron', 'gems', 'timber', 'stone', 'horses']) if (out[k]) add(L.stock, k, out[k]);
  const sm = make(L, W('smith') * 0.1 * eff, loc.smith); if (sm) out[loc.smith] = sm;
  const ar = make(L, W('armour') * 0.06 * eff, loc.armour); if (ar) out[loc.armour] = ar;
  const craft = W('craft') * 0.25 * eff * (1 + 0.15 * guildLvl(L, 'counting'));
  let crowns = 0;
  if (loc.wares && !loc.siege) { out.wares = Math.round(craft / 4); L.wares[L.id] = (L.wares[L.id] || 0) + out.wares; } else crowns += craft;
  const used = Object.values(loc.alloc).reduce((a, b) => a + b, 0);
  crowns += (loc.pop * (100 - used)) / 100 * 0.08 + loc.pop * 0.045 * loc.tax * eff;
  crowns += loc.guilds.reduce((a, gd) => a + gd.lvl * 8, 0);
  out.crowns = Math.round(crowns * (loc.siege ? 0.4 : 1));
  if (L.pos > 1) P.crowns += out.crowns; else L.stock.crowns = Math.min(loc.pop * 0.5, (L.stock.crowns || 0) + out.crowns * 0.3);
  // labour
  let pts = W('labour') * 0.1 * eff * (1 + 0.2 * guildLvl(L, 'college')) * (stewardOf(g, L) ? 1 + stat(stewardOf(g, L)!, 'engineer') * 0.03 : 1);
  out.labour = Math.round(pts);
  if (loc.breach > 0 && pts >= 40) { loc.breach--; pts -= 40; say(g, L.pos, 'holdings', `${L.name}: the labourers have closed a breach in the walls.`, 'info'); }
  while (pts > 0 && loc.works.length) {
    const w = loc.works[0], d = Math.min(pts, w.need - w.done); w.done += d; pts -= d;
    if (w.done < w.need - 0.01) break;
    loc.works.shift();
    if (w.kind === 'walls') loc.walls++;
    else if (w.kind === 'market') loc.market = { food: Math.round(loc.pop / 2), timber: 40, stone: 40, iron: 20 };
    else if (w.kind.startsWith('guild:')) loc.guilds.push({ kind: w.kind.slice(6), lvl: 1 });
    else { const gd = loc.guilds.find(x => x.kind === w.kind.slice(3)); if (gd) gd.lvl++; }
    say(g, L.pos, 'holdings', `${L.name}: the work is finished (${workName(w.kind)}).`, 'good');
  }
  // food, growth
  const eat = Math.round(loc.pop * loc.rations + soldiers(L));
  out.eat = eat;
  const have = L.stock.food || 0;
  let hungry = false;
  if (have >= eat) add(L.stock, 'food', -eat);
  else {
    hungry = true; const frac = 1 - have / eat; L.stock.food = 0; delete L.stock.food;
    const dead = Math.round(loc.pop * 0.05 * frac); loc.pop -= dead; loc.unrest = clamp(loc.unrest + 12 * frac + 3, 0, 100);
    for (const t of L.slots) if (t) t.morale = Math.max(30, t.morale - 8);
    say(g, L.pos, 'holdings', `HUNGER in ${L.name}: the granary is empty and ${fmt(dead)} have died or fled. Set more farmers, buy food, or cut rations.`, 'bad');
  }
  const cap = LOCKIND[loc.kind].cap * (1 + Math.max(0, loc.prosperity) / 300);
  if (!hungry && loc.pop < cap) { const gr = 0.012 * RACES[loc.race].growth * (loc.rations < 1 ? 0 : loc.rations > 1 ? 1.6 : 1); out.grow = Math.round(loc.pop * gr); loc.pop += out.grow; }
  // mood
  const st = stewardOf(g, L);
  let du = -3 + (loc.tax > 1 ? 5 : loc.tax < 1 ? -2 : 0) + (loc.rations < 1 ? 3 : loc.rations > 1 ? -2 : 0) + (loc.siege ? 6 : 0) + (L.pos > 1 && loc.held < 6 && loc.held >= 0 && loc.unrest > 20 ? 2 : 0);
  du -= Math.min(5, soldiers(L) / Math.max(1, loc.pop / 100) / 2) + guildLvl(L, 'shrine') * 2 + (st ? stat(st, 'inf') / 3 : 0);
  loc.unrest = clamp(loc.unrest + du, 0, 100);
  if (loc.tax > 1) loc.prosperity -= 2; if (loc.unrest > 50) loc.prosperity -= 2; if (loc.siege) { loc.prosperity -= 3; for (const t of L.slots) if (t) t.morale = Math.max(35, t.morale - 7); }
  loc.prosperity = clamp(loc.prosperity, -100, 200);
  loc.held++; loc.last = out;
  // free holdings look to their own defence
  if (L.pos === FREE) {
    const want = Math.round(loc.pop * 0.05) + 20, t = L.slots[0];
    if (!t) L.slots[0] = troop(loc.race, 'militia', Math.round(want * 0.3), 1); else if (t.kind === 'militia' && t.n < want) t.n += Math.ceil((want - t.n) * 0.15);
    for (const k of Object.keys(L.stock)) if (k !== 'crowns') L.stock[k] = Math.min(L.stock[k], k === 'food' ? loc.pop * 4 : 400);
  }
  // market drift
  if (loc.market) {
    const M = loc.market, T: Record<string, number> = { food: loc.pop, iron: 60, timber: 100, stone: 100, spears: 40, swords: 20, bows: 30, shields: 40, mail: 10, horses: 15, draughts: 4 };
    const sc = loc.kind === 'city' ? 2 : 1;
    for (const [k, t] of Object.entries(T)) M[k] = Math.max(0, Math.round((M[k] || 0) + (t * (k === 'food' ? 1 : sc) - (M[k] || 0)) * 0.12));
    if (g.turn % 4 === 1) for (const k of loc.kind === 'city' ? ['fineblade', 'hauberk', 'courser', 'ledger', 'farglass'] : ['courser', 'fineblade']) M[k] = Math.min(loc.kind === 'city' ? 3 : 1, (M[k] || 0) + 1);
  }
  // revolt
  if (!sure && L.pos > 1 && loc.unrest >= 90 && rnd(g) < 0.5) {
    const old = L.pos;
    say(g, old, 'holdings', `REVOLT. The people of ${L.name} have risen, thrown out your officers, and declared themselves free.`, 'bad');
    takeLocation(g, L, FREE, 'revolt');
    for (let i = 0; i < 8; i++) L.slots[i] = null;
    L.slots[0] = troop(loc.race, 'militia', Math.round(loc.pop * 0.06) + 30, 2); loc.unrest = 30;
  }
}

// ---------------- upkeep ----------------
/** A field force eats for the month: from a friendly holding where it stands, then from its own baggage. Short of food, soldiers desert. */
export function feed(g: Game, f: Force) {
  for (let i = 0; i < 8; i++) { const t = f.slots[i]; if (t && t.kind === 'wisps') { t.n = Math.floor(t.n * 0.6); if (t.n < 10) f.slots[i] = null; } }
  let need = charsIn(g, f.id).length;
  for (const t of f.slots) if (t && !TROOPS[t.kind].monster && t.kind !== 'wisps') need += t.n * (TROOPS[t.kind].mounted ? 1.5 : 1) * (f.mil === 'camp' ? 1.5 : 1);
  need = Math.round(need);
  const L = locAt(g, f.x, f.y);
  let got = 0;
  if (L && friendly(g, f.pos, L.pos) && !L.loc!.siege) { got = Math.min(need, L.stock.food || 0); add(L.stock, 'food', -got); }
  if (got < need) { const x = Math.min(need - got, f.stock.food || 0); add(f.stock, 'food', -x); got += x; }
  if (got < need && need > 0 && f.pos !== 1 && soldiers(f) > 0) {
    const frac = 1 - got / need; let gone = 0;
    for (let i = 0; i < 8; i++) { const t = f.slots[i]; if (!t) continue; const d = Math.ceil(t.n * 0.08 * frac); t.n -= d; gone += d; t.morale = Math.max(30, t.morale - 10 * frac); if (t.n <= 0) f.slots[i] = null; }
    say(g, f.pos, 'forces', `${fname(f)} is short of food. ${gone ? gone + ' soldiers have deserted. ' : ''}Send supplies, forage, or bring it home.`, 'bad', `F${f.id}`);
  }
  for (const t of f.slots) if (t && t.morale < 100) t.morale = Math.min(100, t.morale + 3);
}
/** A house pays its soldiers and its people for the month. An empty treasury costs morale in every force. */
export function payDay(g: Game, P: Position) {
  let pay = 0;
  for (const f of ownForces(g, P.id)) { const L = locAt(g, f.x, f.y), home = !!L && L.pos === P.id && !L.loc!.siege; for (const t of f.slots) if (t) pay += t.n * TROOPS[t.kind].pay * (home ? 0.5 : 1); }
  pay += ownChars(g, P.id).length * 6;
  pay = Math.round(pay); P.feats.pay = pay;
  P.crowns -= pay;
  if (P.crowns < 0) {
    P.crowns = 0;
    for (const f of ownForces(g, P.id)) for (const t of f.slots) if (t) t.morale = Math.max(30, t.morale - 6);
    say(g, P.id, 'overview', `Your treasury is empty and the soldiers have gone unpaid (${fmt(pay)} crowns were due). Morale is falling in every force.`, 'bad');
  }
  P.crowns = Math.round(P.crowns);
}
function upkeep(g: Game) {
  for (const f of allForces(g)) if (f.type === 'field') feed(g, f);
  for (const P of g.pos) if (P.id > 1 && P.alive) payDay(g, P);
  for (const c of allChars(g)) {
    if (c.state === 'dead') continue;
    const f = g.forces[c.force];
    if (!f) { flee(g, c); continue; }
    if (c.state === 'captive') {
      c.feats.held = (c.feats.held || 0) + 1;
      const holder = f.pos, owner = g.pos[c.pos];
      if (holder <= 1 || friendly(g, holder, c.pos)) { flee(g, c); continue; }
      const cost = 100 + c.renown * 8 + (c.cmb + c.tac + c.inf) * 10;
      if (owner.kind === 'ai' && c.feats.held >= 2 && owner.crowns >= cost && fac(g, holder) !== 5) { owner.crowns -= cost; g.pos[holder].crowns += cost; c.feats.held = 0; flee(g, c); say(g, holder, 'chars', `${owner.name} paid ${fmt(cost)} crowns to ransom ${c.name}, who has been sent home.`, 'good'); }
      continue;
    }
    const home = f.type === 'location' && f.pos === c.pos;
    c.wounds = Math.max(0, c.wounds - (home ? 15 : 8));
    const ar = stat(c, 'arcana'), fa = stat(c, 'faith');
    if (ar) { const L = locAt(g, f.x, f.y); c.mana = Math.min(ar * 3 + stat(c, 'mana'), c.mana + ar + (L && !hostile(g, c.pos, L.pos) ? (L.loc!.guilds.find(x => x.kind === 'lodge')?.lvl || 0) * 2 : 0)); }
    if (fa) c.favour = Math.min(fa * 3 + 6, c.favour + Math.ceil(fa / 3));
  }
  if (g.turn % 3 === 0) {
    const L = pick(g, allForces(g).filter(f => f.pos === FREE && f.type === 'location'));
    if (L && allChars(g).filter(c => c.pos === FREE && c.state === 'ok').length < 30) {
      const role = pick(g, ['Sellsword', 'Hedge mage', 'Mendicant', 'Cutpurse', 'Huntsman', 'Factor', 'Minstrel', 'Old captain']);
      const sk: any = { Sellsword: {}, 'Hedge mage': { arcana: ri(g, 3, 6) }, Mendicant: { faith: ri(g, 3, 6) }, Cutpurse: { shadow: ri(g, 4, 7) }, Huntsman: { wood: ri(g, 4, 7) }, Factor: { commerce: ri(g, 4, 7) }, Minstrel: { lore: ri(g, 4, 7) }, 'Old captain': {} }[role];
      const c = newChar(g, { name: personName(() => rnd(g), L.loc!.race), pos: FREE, force: L.id, race: L.loc!.race, role, skills: sk, cmb: role === 'Sellsword' ? ri(g, 6, 10) : ri(g, 2, 5), tac: role === 'Old captain' ? ri(g, 6, 9) : ri(g, 1, 4), inf: role === 'Minstrel' ? ri(g, 5, 8) : ri(g, 2, 5) });
      if (sk.arcana) c.spells = ['farsight', 'mend']; if (sk.faith) { c.spells = ['bless', 'heal']; c.battleSpell = 'bless'; }
      c.fee = 60 + 12 * (c.cmb + c.tac + c.inf + Object.values(c.skills).reduce((a, b) => a + (b || 0), 0));
    }
  }
  for (const P of g.pos) if (P.id > 1 && P.alive && !ownLocs(g, P.id).length && !ownChars(g, P.id).some(c => c.state === 'ok')) {
    P.alive = false; const old = g.forces[P.home], cry = `${P.name} is no more. Its banners are struck and its people scattered.`;
    if (g.world && old) news(g, cry, { k: 'end', x: old.x, y: old.y, a: P.id }); else { tide(g, cry); if (old) tale(g, { k: 'end', x: old.x, y: old.y, a: P.id, told: Object.fromEntries(humans(g).map(q => [q.id, 0])) }); }
  }
}

function ashen(g: Game) {
  const P = g.pos.find(p => p.faction === 5); if (!P || !P.alive) return;
  if (g.turn < 6 || g.turn % 5 !== 2) return;
  // In a closed chronicle the Host has one hold and grows without end. In a living world every hold sends out its own, and they stop growing.
  const holds = g.world ? ownLocs(g, P.id).filter(L => L.loc!.kind === 'castle') : [g.forces[P.home]].filter(h => h && h.pos === P.id);
  const fields = ownForces(g, P.id).filter(f => f.type === 'field');
  const age = g.world ? Math.min(g.turn, 36) : g.turn;
  for (const home of holds) {
    if (g.world ? fields.filter(f => dist(f.x, f.y, home.x, home.y) <= 14).length >= 2 : fields.length >= 4) continue;
    const n = 70 + age * 6;
    const f = newForce(g, { name: `Ashen warband`, pos: P.id, x: home.x, y: home.y, type: 'field', retreat: 60 });
    f.slots[0] = troop('orrok', 'raiders', Math.round(n * 0.6), 2 + Math.floor(age / 15)); f.slots[1] = troop('orrok', 'raiders', Math.round(n * 0.4), 2);
    f.stock.food = n * 4; f.enc = { resp: 'attack', max: 90 };
    newChar(g, { name: personName(() => rnd(g), 'orrok'), pos: P.id, force: f.id, race: 'orrok', role: 'Reaver', cmb: ri(g, 7, 10), tac: ri(g, 4, 7), slot: 9 });
    news(g, `Smoke rises over the Ashwaste. A new warband of ${fmt(n)} has marched out of ${home.name}.`, { k: 'ash', x: home.x, y: home.y, a: P.id, n }, 12);
  }
}

// ---------------- council ----------------
const AGG: Record<string, number> = { conqueror: 0.5, builder: -0.2, company: 0.05 };
const members = (g: Game, f: number) => g.pos.filter(p => p.faction === f && p.alive);
export function councilLean(g: Game, a: number, b: number): number {
  let sw = 0, sv = 0;
  const seatsB = g.seats.filter(s => fac(g, g.forces[s].pos) === b).length * Math.min(1, 7 / Math.max(1, g.seats.length));
  const age = g.world ? Math.min(g.turn, 30) : g.turn;
  const wars = [1, 2, 3, 4].filter(x => x !== a && g.war[warKey(a, x)]).length;
  const wk = g.war[warKey(a, b)];
  for (const m of members(g, a)) {
    const w = 10 + m.renown; let v: number;
    if (m.kind === 'player') v = (m.vote[b] || 0) * 1.5;
    else { const bm = members(g, b); const reg = bm.length ? bm.reduce((s, q) => s + (m.regard[q.id] || 0), 0) / bm.length : 0; v = (AGG[m.persona] || 0) - reg / 40 + (age - 10) * 0.03 + seatsB * 0.3 - (wk ? 0 : wars * 0.6) - (wk ? (g.turn - wk) * 0.07 : 0) - (g.world && !wk ? 0.25 : 0); }
    sw += w; sv += w * v;
  }
  return sw ? sv / sw : 0;
}
function council(g: Game) {
  for (let a = 1; a <= 4; a++) for (let b = a + 1; b <= 4; b++) {
    if (!members(g, a).length || !members(g, b).length) continue;
    const k = warKey(a, b), ab = councilLean(g, a, b), ba = councilLean(g, b, a);
    if (!g.war[k]) { if (g.turn > 6 && g.turn - (g.peaceSince[k] || -99) >= 8 && Math.max(ab, ba) > 0.7) declareWar(g, ab >= ba ? a : b, ab >= ba ? b : a, `The council of ${FACTIONS[ab >= ba ? a : b].name} voted for war.`); }
    else if (g.turn - g.war[k] >= 6 && ab < -0.2 && ba < -0.2) makePeace(g, a, b);
  }
  for (const P of humans(g)) councilReport(g, P);
}
/** In a living world a house knows only the houses of its own region and those its scouts have met. */
export function met(g: Game, P: Position, q: Position): boolean {
  if (!g.world || q.id === P.id) return true;
  const mine = ownForces(g, P.id), r = new Set(mine.map(f => regionOf(g, f.x, f.y)));
  return allForces(g).some(f => f.pos === q.id && (!!P.seen[f.id] || r.has(regionOf(g, f.x, f.y))));
}
function councilReport(g: Game, P: Position) {
  const rows: (string | number)[][] = [];
  for (let b = 1; b <= 4; b++) if (b !== P.faction) { const l = councilLean(g, P.faction, b); rows.push([FACTIONS[b].name, g.war[warKey(P.faction, b)] ? 'At war' : 'At peace', l > 0.7 ? 'set on war' : l > 0.3 ? 'leaning to war' : l > -0.2 ? 'undecided' : 'for peace', P.vote[b] === 1 ? 'War' : P.vote[b] === -1 ? 'Peace' : 'Abstain']); }
  sayE(g, P.id, 'council', { k: 'p', t: g.turn <= 6 ? `The Mourning Truce holds among the four factions until the end of turn 6. The Ashen Host keeps no truce.` : `War and peace between the factions are decided by each faction’s council. Votes are weighed by renown.` });
  sayE(g, P.id, 'council', { k: 'tbl', head: ['Faction', 'Standing', 'Your council is', 'Your vote'], rows });
  sayE(g, P.id, 'council', { k: 'tbl', head: ['House', 'Faction', 'Regard for you', 'Renown'], rows: g.pos.filter(p => p.id > 1 && p.id !== P.id && p.alive && p.faction !== 5 && met(g, P, p)).map(p => [p.name, FACTIONS[p.faction].short, p.kind === 'player' ? 'a player' : Math.round(p.regard[P.id] || 0), p.renown]) });
}

// ---------------- sighting ----------------
export function sight(g: Game) { for (const P of humans(g)) sightFor(g, P); }
function sightFor(g: Game, P: Position) {
  const vis = new Array(g.w * g.h).fill(0);
  const mark = (x: number, y: number, r: number) => { for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) if (inb(g, xx, yy)) vis[yy * g.w + xx] = 1; };
  // In a living world allies share their watch only where they stand near you; a faction is too wide to see as one.
  const mine = g.world ? ownForces(g, P.id) : [];
  for (const Q of g.pos) {
    if (Q.id <= 1 || !Q.alive) continue;
    if (!friendly(g, Q.id, P.id)) continue;
    for (const f of ownForces(g, Q.id)) {
      const r = f.type === 'location' ? 2 + (f.loc!.guilds.some(x => x.kind === 'rangers') ? 1 : 0) : sightR(g, f);
      if (!g.world || Q.id === P.id || mine.some(m => dist(m.x, m.y, f.x, f.y) <= 6)) { reveal(g, P.id, f.x, f.y, r, 1); mark(f.x, f.y, r); }
    }
  }
  for (const [id, s] of Object.entries(P.seen)) {
    const f = g.forces[+id];
    if (!f) { if (vis[s.y * g.w + s.x] || g.turn - s.turn > 8) delete P.seen[+id]; continue; }
    if (vis[s.y * g.w + s.x] && (f.x !== s.x || f.y !== s.y) && !vis[f.y * g.w + f.x]) delete P.seen[+id];
    else if (f.type === 'field' && g.turn - s.turn > 6) delete P.seen[+id];
  }
  P.vis = vis;
  const rows = Object.entries(P.seen).filter(([id, s]) => s.turn === g.turn && s.type === 'field' && !friendly(g, P.id, s.pos) && g.forces[+id]).map(([, s]) => [s.name, pname(g, s.pos), s.kind, s.size ? `about ${fmt(s.size)}` : 'no soldiers', coord(s.x, s.y), hostile(g, P.id, s.pos) ? 'Hostile' : 'At peace']);
  if (rows.length) sayE(g, P.id, 'sightings', { k: 'tbl', head: ['Force', 'Of', 'Kind', 'Soldiers', 'At', 'Standing'], rows });
  else sayE(g, P.id, 'sightings', { k: 'p', t: 'Your watchers and those of your allies saw no foreign force in the field this month.' });
}

// ---------------- victory ----------------
export function factionScore(g: Game, f: number) { return g.pos.filter(p => p.faction === f).reduce((s, p) => s + p.renown, 0) + g.seats.filter(s => fac(g, g.forces[s].pos) === f).length * 30; }
const houseRank = (g: Game, id: number) => g.pos.filter(p => p.id > 1 && p.faction !== 5).sort((a, b) => b.renown - a.renown).findIndex(p => p.id === id) + 1;
/** The closing words of a chronicle, as one house reads them. */
export function verdictFor(g: Game, P: Position): string {
  if (!g.over) return '';
  const w = g.over.winner;
  return `${g.over.text}${w && w === P.faction ? ' That is your faction: the Realm is yours.' : ''} ${P.name} ends the chronicle with ${P.renown} renown, ranked ${houseRank(g, P.id)} among the houses.`;
}
function victory(g: Game) {
  const count: Record<number, number> = {};
  for (const s of g.seats) { const f = fac(g, g.forces[s].pos); if (f > 0) count[f] = (count[f] || 0) + 1; }
  const lead = +(Object.keys(count).find(f => count[+f] >= 4) || 0);
  if (lead && lead === g.seatHold.faction) g.seatHold.turns++; else g.seatHold = { faction: lead, turns: lead ? 1 : 0 };
  if (lead && g.seatHold.turns === 1) tide(g, `${FACTIONS[lead].name} holds four of the seven Seats. If it holds them for two more months, the Realm is theirs.`);
  const hs = humans(g);
  const finish = (w: number, how: string) => {
    g.over = { winner: w, text: `${how} ${w === 5 ? 'The Realm has fallen to ash.' : w ? `${FACTIONS[w].name} has won the Realm of Lewilyn.` : 'No faction has won the Realm.'}` };
    for (const P of hs) sayE(g, P.id, 'tidings', { k: 'p', t: verdictFor(g, P), tone: w === P.faction ? 'good' : 'info' });
  };
  if (lead && g.seatHold.turns >= 3) return finish(lead, `${FACTIONS[lead].name} has held four Seats for three months.`);
  if (hs.length && hs.every(p => !p.alive)) return finish(0, hs.length === 1 ? `${hs[0].name} has been destroyed.` : 'Every house with a living hand at its desk has been destroyed.');
  if (g.turn >= g.maxTurns) { const w = [1, 2, 3, 4, 5].sort((a, b) => factionScore(g, b) - factionScore(g, a))[0]; return finish(w, `The last month of the chronicle has passed, and the heralds have counted renown.`); }
}

// ---------------- the overview that opens every report ----------------
function overview(g: Game, P: Position, first = false) {
  const id = P.id;
  const locs = ownLocs(g, id), fields = ownForces(g, id).filter(f => f.type === 'field'), cs = ownChars(g, id);
  const rank = houseRank(g, id);
  sayE(g, id, 'overview', { k: 'p', t: `${P.name} of the ${FACTIONS[P.faction].name.slice(4)}. ${g.cur?.[id]?.briefing ? 'This briefing is written in' : first ? 'The chronicle opens in' : 'This report covers'} ${dateStr(g)} (turn ${g.turn}${g.world ? '' : ` of ${g.maxTurns}`}). Treasury: ${fmt(P.crowns)} crowns${first ? '' : ` (${P.income >= 0 ? '+' : ''}${fmt(P.income)} this month, of which ${fmt(P.feats.pay || 0)} went on pay)`}. Renown: ${P.renown}, ranked ${rank} among the houses.` });
  sayE(g, id, 'overview', { k: 'tbl', head: ['Holding', 'Kind', 'At', 'People', 'Prosp.', 'Unrest', 'Food', 'Made / eaten', 'Walls', 'Garrison'], rows: locs.map(L => [L.name + (L.loc!.seat ? ' (Seat)' : ''), LOCKIND[L.loc!.kind].name, coord(L.x, L.y), fmt(L.loc!.pop), Math.round(L.loc!.prosperity), Math.round(L.loc!.unrest), fmt(L.stock.food || 0), L.loc!.last ? `${fmt(L.loc!.last.food || 0)} / ${fmt(L.loc!.last.eat || 0)}` : '', L.loc!.walls - L.loc!.breach, soldiers(L)]) });
  if (fields.length) sayE(g, id, 'overview', { k: 'tbl', head: ['Force', 'Kind', 'At', 'Soldiers', 'Commander', 'Food', 'Strength'], rows: fields.map(f => [fname(f), forceKind(f), coord(f.x, f.y), soldiers(f), allChars(g).find(c => c.force === f.id && c.slot === 9 && c.state === 'ok')?.name || 'none', fmt(f.stock.food || 0), fmt(forceStr(g, f))]) });
  sayE(g, id, 'overview', { k: 'tbl', head: ['Character', 'Role', 'With', 'Combat', 'Tactics', 'Influence', 'Wounds', 'Standing'], rows: cs.map(c => [cname(c) + (c.main ? ' (head of house)' : ''), c.role, g.forces[c.force]?.name || '', stat(c, 'cmb'), stat(c, 'tac'), stat(c, 'inf'), `${Math.round(c.wounds)}%`, c.state === 'captive' ? `CAPTIVE of ${pname(g, g.forces[c.force]?.pos ?? 0)}` : c.titles.join(', ') || '']) });
  // holdings detail
  for (const L of locs) {
    const o = L.loc!.last; if (!o) continue;
    const made = Object.entries(o).filter(([k, v]) => v && !['eat', 'grow', 'labour'].includes(k)).map(([k, v]) => `${fmt(v)} ${k}`).join(', ');
    sayE(g, id, 'holdings', { k: 'p', t: `${L.name}: produced ${made || 'nothing'}. ${fmt(o.eat)} food eaten. ${o.grow ? `The people grew by ${fmt(o.grow)}.` : 'The people did not grow.'} ${o.labour ? `${fmt(o.labour)} days of labour${L.loc!.works.length ? ` went to ${workName(L.loc!.works[0].kind)} (${Math.round((L.loc!.works[0].done / L.loc!.works[0].need) * 100)}% done)` : ' had no work to do'}.` : ''}`, ref: `F${L.id}` });
  }
  // standing
  sayE(g, id, 'deeds', { k: 'tbl', head: ['Seat', 'Held by', 'At'], rows: g.seats.filter(s => !g.world || P.seen[s] || g.forces[s].pos === id || regionOf(g, g.forces[s].x, g.forces[s].y) === regionOf(g, (g.forces[P.home] || ownForces(g, id)[0] || { x: -1 }).x, (g.forces[P.home] || ownForces(g, id)[0] || { y: -1 }).y)).map(s => { const f = g.forces[s]; const known = P.seen[s] || f.pos === id; return [f.name, known || fac(g, f.pos) > 0 ? pname(g, f.pos) : 'unknown', known ? coord(f.x, f.y) : 'not yet found']; }) });
  sayE(g, id, 'deeds', { k: 'tbl', head: ['Faction', 'Seats', 'Renown and seats together'], rows: [1, 2, 3, 4, 5].map(f => [FACTIONS[f].name, g.seats.filter(s => fac(g, g.forces[s].pos) === f).length, factionScore(g, f)]) });
  const open = DEEDS.filter(d => (g.deeds[d.id] || []).length < deedLimit(g, d)).length;
  sayE(g, id, 'deeds', { k: 'p', t: g.world ? `${open} deeds can still be claimed. The Almanac lists the terms of those your house has heard of.` : `${open} of ${DEEDS.length} deeds can still be claimed. The Almanac lists their terms.` });
}

export function initialReport(g: Game) {
  startReport(g, undefined, 0);
  const many = humans(g).length > 1;
  for (const P of humans(g)) {
    if (g.world) { opening(g, P); continue; }
    const home = g.forces[P.home];
    sayE(g, P.id, 'overview', { k: 'p', t: `The High Warden is dead and the Tide Throne of Lewilyn stands empty. Seven Seats keep the old law, each behind its own walls, and none of them has yet bent a knee. Four factions mourn, count their spears, and watch each other. In the east, the Ashwaste is stirring.`, tone: 'info' });
    sayE(g, P.id, 'overview', { k: 'p', t: `You are the head of ${P.name}, sworn to the ${FACTIONS[P.faction].name.slice(4)}, and your home is ${home.name} at ${coord(home.x, home.y)}. Your faction wins if it holds four of the seven Seats for three months together, or leads in renown when the chronicle closes. Your own house is ranked by its renown: deeds, lairs, victories, and Seats.` });
    sayE(g, P.id, 'overview', { k: 'p', t: many
      ? `Write your orders and seal them before the courier leaves. The courier keeps to its hour and waits for no house: whatever lies on your desk when it rides is carried out, sealed or not. Other houses have living hands at their desks too. Write to them.`
      : `Write your orders, seal them, and the courier will carry them when the month turns. Nothing happens in the Realm until then. Take your time.` });
  }
  sight(g); spread(g);
  for (const P of humans(g)) { overview(g, P, true); learn(g, P, true); }
  callers(g, true);
  endReport(g);
}
/** The first words a house reads in a living world. */
function opening(g: Game, P: Position) {
  const home = g.forces[P.home], band = ownForces(g, P.id)[0], at = home || band, reg = at && regionOf(g, at.x, at.y);
  sayE(g, P.id, 'overview', { k: 'p', t: `The High Warden is dead and the Tide Throne stands empty. No one knows how far the old realm ran: the mapmakers draw a new country every time a house raises its banner at the edge of the known world. Each country keeps a Seat of the old law. Four factions count their spears, and wherever the land turns to ash, the Ashen Host is stirring.`, tone: 'info' });
  sayE(g, P.id, 'overview', { k: 'p', t: P.arch === 'hero'
    ? `You lead ${P.name}, sworn to the ${FACTIONS[P.faction].name.slice(4)}: a band with no hall and no walls${reg ? `, on the road in ${reg.name}` : ''}, at ${coord(at.x, at.y)}. You hold no land and never will. You live by bounties, lairs, service at other people’s gates, single combat, and the contests the heralds proclaim. While your hero lives, the band lives.`
    : `You are the head of ${P.name}, sworn to the ${FACTIONS[P.faction].name.slice(4)}. Your home is ${home.name} at ${coord(home.x, home.y)}${reg ? `, in ${reg.name}` : ''}. Your maps show your own corner and nothing else.` });
  sayE(g, P.id, 'overview', { k: 'p', t: `This world has no last turn and no victor. At the end of every year the heralds reckon the houses in four ways: realm, arms, deeds, and trade. Between reckonings they proclaim contests (hunts, tourneys, fairs, crusades) that a house may pledge to or leave alone. Your almanac holds only what your house has learned; the rest comes by scouting, by rumour, and by letters.` });
  sayE(g, P.id, 'overview', { k: 'p', t: humans(g).length > 1 || g.cadenceH > 0
    ? `Write your orders and seal them before the courier leaves. The courier keeps to its days and waits for no house: whatever lies on your desk when it rides is carried out, sealed or not.`
    : `Write your orders, seal them, and the courier will carry them when the month turns. Nothing happens until then. Take your time.` });
}
/** A house founded in a world that is already running gets its first report at once. */
export function welcome(g: Game, id: number) {
  const P = g.pos[id]; if (!P) return;
  startReport(g, [id], g.turn - 1);
  g.cur![id].briefing = true;
  opening(g, P); sightFor(g, P); travellers(g, P, 3); overview(g, P, true); councilReport(g, P); learn(g, P, true); caller(g, P, true);
  endReport(g);
}

/** A person takes the desk of a house the computer has run. They get a briefing in place of the reports they never read. */
export function takeOver(g: Game, id: number, player = '') {
  const P = g.pos[id];
  if (!P || P.id <= 1 || P.faction === 5 || P.kind !== 'ai') return false;
  P.kind = 'player'; P.player = player; P.orders = []; P.reports ||= []; P.regent = false;
  startReport(g, [id], g.turn - 1);
  g.cur![id].briefing = true;
  sayE(g, id, 'overview', { k: 'p', t: `You take up the seals of ${P.name}, sworn to the ${FACTIONS[P.faction].name.slice(4)}. Its stewards have kept the house until now. What follows is how it stands. ${g.world ? 'This world has no last turn: the heralds reckon the houses at the end of every year, and proclaim contests in between.' : 'Your faction wins if it holds four of the seven Seats for three months together, or leads in renown when the chronicle closes.'}`, tone: 'info' });
  sightFor(g, P); travellers(g, P, 3); overview(g, P, true); councilReport(g, P); learn(g, P, true); caller(g, P, true);
  endReport(g);
  return true;
}
/** A person leaves their desk for good. The house goes on under its stewards. */
export function giveUp(g: Game, id: number) {
  const P = g.pos[id];
  if (!P || P.kind !== 'player') return false;
  P.kind = 'ai'; P.orders = []; P.regent = false; delete P.player;
  return true;
}

// ---------------- the turn ----------------
export function processTurn(g: Game): boolean {
  if (g.over) return false;
  adopt(g);
  startReport(g);
  for (const P of g.pos) { (P as any)._c0 = P.crowns; if ((P.kind === 'ai' || (P.kind === 'player' && P.regent)) && P.alive) { try { P.orders = aiOrders(g, P); } catch (e) { P.orders = []; } } }
  for (const c of allChars(g)) c.acts = c.state === 'ok' ? (c.main ? 3 : 2) : 0;
  for (const f of allForces(g)) { f.moved = false; f.milDone = false; f.mode = 'march'; f.mp = f.type === 'field' ? maxMP(g, f) : 0; if (f.mil === 'patrol' || f.mil === 'camp') f.mil = ''; delete f.guard; if (f.loc) f.loc.waresSold = 0; }
  const order = shuffle(g, g.pos.filter(p => p.id > 1 && p.alive));
  const run = (phase: string, when?: string) => {
    for (const P of order) for (const o of P.orders.slice()) {
      const s = SPECS[o.code]; if (!s || s.phase !== phase) continue;
      if (when && (o.p.when || (phase === 'mil' ? 'post' : 'pre')) !== when) continue;
      exec(g, P.id, o);
    }
  };
  run('basic'); run('act', 'pre'); run('mil', 'pre'); run('move'); run('mil', 'post'); run('act', 'post'); run('prod');
  cleanup(g);
  for (const L of allForces(g)) if (L.type === 'location') produce(g, L);
  upkeep(g); ashen(g); cleanup(g); council(g); tread(g); contests(g);
  for (const P of g.pos) { P.income = P.crowns - ((P as any)._c0 ?? P.crowns); delete (P as any)._c0; P.orders = []; }
  sight(g); spread(g);
  if (g.world) { if (isYearEnd(g)) reckon(g); } else victory(g);
  for (const P of humans(g)) { overview(g, P); learn(g, P); }
  callers(g);
  endReport(g);
  g.turn++; g.sealed = false;
  return true;
}
void TERRAIN; void GUILDS; void removeForce; void forcesAt; void dist; void cname;
