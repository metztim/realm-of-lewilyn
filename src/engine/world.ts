import type { Game, Force, Loc, Position, Province, Race, Terrain, Region, WorldItem } from './types';
import { FREE, WILD } from './types';
import { FACTIONS, MONSTERS, RELICS, SEAT_NAMES, HOUSES, ITEMS, STATNAME, personName, placeName } from './data';
import { applyLead } from './origins';
import { rnd, ri, pick, shuffle, dist, prov, newForce, newChar, reveal, allForces, DIRS, tide } from './util';
import { tale } from './rumour';
import { troop, defaultAlloc, mkLoc, mkChar, raceFor, setupPosition, type HumanSeat } from './worldgen';

// A living world is made of regions, each RW by RH provinces. It opens with four and gains one whenever a house settles.
// Regions fill a square outward from the first corner, so no province ever changes its coordinates.
export const RW = 24, RH = 20;
export const regionXY = (k: number): [number, number] => { const s = Math.floor(Math.sqrt(k)), r = k - s * s; return r < s ? [s, r] : [r - s, s]; };
export const regionAt = (x: number, y: number) => { const rx = Math.floor(x / RW), ry = Math.floor(y / RH), s = Math.max(rx, ry); return rx === s && ry < s ? s * s + ry : s * s + s + rx; };
export const regionOf = (g: Game, x: number, y: number): Region | undefined => g.world?.regions.find(r => r.rx === Math.floor(x / RW) && r.ry === Math.floor(y / RH));

export interface WorldOpts { seed: number; name: string; cadenceH: number; founder?: HumanSeat }

// ---------- terrain that goes on for ever ----------
function hash(seed: number, x: number, y: number, salt: number): number {
  let h = (seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(salt, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16; h = Math.imul(h, 2246822519); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
function vnoise(seed: number, x: number, y: number, cell: number, salt: number): number {
  const fx = x / cell, fy = y / cell, x0 = Math.floor(fx), y0 = Math.floor(fy);
  const sm = (t: number) => t * t * (3 - 2 * t), tx = sm(fx - x0), ty = sm(fy - y0);
  const a = hash(seed, x0, y0, salt), b = hash(seed, x0 + 1, y0, salt), c = hash(seed, x0, y0 + 1, salt), d = hash(seed, x0 + 1, y0 + 1, salt);
  return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
}
const height = (seed: number, x: number, y: number) => 0.6 * vnoise(seed, x, y, 9, 1) + 0.4 * vnoise(seed, x, y, 4, 2);
function terrainAt(seed: number, x: number, y: number): Terrain {
  const h = height(seed, x, y), m = vnoise(seed, x, y, 7, 3), ash = vnoise(seed, x, y, 15, 4);
  if (h < 0.34) return 'water';
  if (h > 0.68) return 'mountain';
  if (ash > 0.66) return h > 0.6 ? 'hills' : 'waste';
  if (h > 0.59) return 'hills';
  if (h < 0.41 && m > 0.5) return 'swamp';
  if (m > 0.66) return 'deep';
  if (m > 0.5) return 'forest';
  if (m < 0.32) return 'moor';
  return 'plains';
}
const FERT: Record<Terrain, number> = { plains: 1.25, forest: 0.8, deep: 0.45, hills: 0.65, mountain: 0.2, moor: 0.55, swamp: 0.45, waste: 0.2, water: 0 };
function mkProv(g: Game, t: Terrain): Province {
  const r = () => rnd(g);
  const p: Province = { t, fert: 0, iron: 0, timber: 0, stone: 0, gems: 0, road: 0, river: 0 };
  p.fert = Math.round(FERT[t] * (0.8 + r() * 0.5) * 100) / 100;
  if (t === 'hills' || t === 'mountain') { p.iron = ri(g, 0, 3); p.stone = ri(g, 1, 3); if (r() < 0.12) p.gems = ri(g, 1, 3); }
  if (t === 'forest') p.timber = ri(g, 1, 2); if (t === 'deep') p.timber = ri(g, 2, 3);
  if (t === 'moor' || t === 'waste') { p.stone = ri(g, 0, 2); p.iron = r() < 0.3 ? 1 : 0; }
  if (t === 'plains' || t === 'swamp') { p.timber = r() < 0.4 ? 1 : 0; p.stone = r() < 0.3 ? 1 : 0; }
  return p;
}
const VOID = (): Province => ({ t: 'water', fert: 0, iron: 0, timber: 0, stone: 0, gems: 0, road: 0, river: 0, v: 1 });

/** Makes the map wider and taller. Everything keeps its coordinates; the new ground is blank until a region is laid on it. */
export function resize(g: Game, w: number, h: number) {
  if (w <= g.w && h <= g.h) return;
  const W = Math.max(w, g.w), H = Math.max(h, g.h);
  const grow = <T,>(old: T[] | undefined, blank: () => T): T[] => {
    const out: T[] = new Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out[y * W + x] = old && x < g.w && y < g.h ? old[y * g.w + x] : blank();
    return out;
  };
  g.map = grow(g.map, VOID);
  for (const P of g.pos) { P.explored = P.id <= 1 ? [] : grow(P.explored.length ? P.explored : undefined, () => 0); if (P.vis) P.vis = grow(P.vis, () => 0); }
  g.w = W; g.h = H;
}

/** Every province of the mainland: land that can be walked to from the world's first anchor. */
function mainland(g: Game): Uint8Array {
  const seen = new Uint8Array(g.w * g.h), [ax, ay] = g.world!.anchor;
  const st = [ay * g.w + ax]; seen[st[0]] = 1;
  while (st.length) {
    const u = st.pop()!, ux = u % g.w, uy = (u / g.w) | 0;
    for (const [dx, dy] of DIRS) {
      const vx = ux + dx, vy = uy + dy; if (vx < 0 || vy < 0 || vx >= g.w || vy >= g.h) continue;
      const v = vy * g.w + vx; if (seen[v] || g.map[v].t === 'water') continue;
      seen[v] = 1; st.push(v);
    }
  }
  return seen;
}

// ---------- names ----------
const REGION_A = ['Hart', 'Grey', 'Salt', 'Thorn', 'Amber', 'Crow', 'Elm', 'Wind', 'Moss', 'Raven', 'Gold', 'Cold', 'Lark', 'Yew', 'Iron', 'Wolf', 'Reed', 'Bright', 'Black', 'Oak', 'Ash', 'Stone', 'Fair', 'Long'];
const REGION_B = ['wold', 'moor', 'march', 'vale', 'fells', 'weald', 'shire', 'downs', 'strand', 'mark', 'garth', 'lands'];
const HOUSE_A = ['Ald', 'Bran', 'Cor', 'Dun', 'Esk', 'Fen', 'Gar', 'Hal', 'Isen', 'Kest', 'Lor', 'Mer', 'Nor', 'Os', 'Pen', 'Rath', 'Sel', 'Tor', 'Ul', 'Var', 'Wyn', 'Yar'];
const HOUSE_B = ['rick', 'wick', 'more', 'ford', 'ley', 'mont', 'dane', 'croft', 'hale', 'gard', 'row', 'stan', 'well', 'lowe', 'bury', 'ane'];
const SEAT_A = ['Caer ', 'Saint ', 'Dun ', 'Tor ', 'Llan ', ''];
const SEAT_B = ['Aveth', 'Morwen', 'Hollin', 'Karrow', 'Ysolde', 'Brennick', 'Tamsin', 'Orwick', 'Valdis', 'Emrys', 'Corwenna', 'Halsey', 'Pellam', 'Rhosyn', 'Marek', 'Ithel'];
const taken = (g: Game) => new Set<string>([...allForces(g).map(f => f.name), ...g.pos.map(p => p.name.replace('House ', '')), ...(g.world?.regions.map(r => r.name) || [])]);
function fresh(g: Game, used: Set<string>, make: () => string, fallback: string): string {
  for (let i = 0; i < 60; i++) { const n = make(); if (!used.has(n)) { used.add(n); return n; } }
  const n = `${fallback} ${used.size}`; used.add(n); return n;
}

// ---------- relics made for one world ----------
const RELIC_A = ['Ash', 'Thorn', 'Storm', 'Winter', 'Ember', 'Gull', 'Hollow', 'Oath', 'Moon', 'Salt', 'Raven', 'Wyrm', 'Star', 'Dusk', 'Bright', 'Grief'];
const RELIC_W = ['wake', 'biter', 'song', 'brand', 'fang', 'edge', 'reach', 'thorn'];
const RELIC_R = ['hide', 'ward', 'shell', 'mantle', 'coat', 'plate'];
const RELIC_T = ['Lantern', 'Horn', 'Ring', 'Brooch', 'Mirror', 'Bell', 'Chalice', 'Compass', 'Key', 'Banner', 'Psalter', 'Scales'];
const MODNAME: Record<string, string> = { ...STATNAME, tough: 'Toughness', mana: 'mana', sight: 'sighting range', mp: 'movement' };
const modDesc = (m: Record<string, number>) => Object.entries(m).map(([k, v]) => `+${v} ${MODNAME[k] || k}`).join(', ');
function mkRelic(g: Game, used: Set<string>, place: string): string {
  const W = g.world!, roll = rnd(g);
  let it: WorldItem;
  if (roll < 0.3) { const mods: Record<string, number> = { cmb: ri(g, 3, 5) }; if (rnd(g) < 0.4) mods.tac = 1; it = { name: fresh(g, used, () => pick(g, RELIC_A) + pick(g, RELIC_W), 'Blade'), slot: 'weapon', mods, price: 0, desc: '' }; }
  else if (roll < 0.5) it = { name: fresh(g, used, () => pick(g, RELIC_A) + pick(g, RELIC_R), 'Coat'), slot: 'armour', mods: { tough: ri(g, 4, 8) }, price: 0, desc: '' };
  else {
    const k = pick(g, ['inf', 'tac', 'arcana', 'faith', 'shadow', 'lore', 'steward', 'commerce', 'wood']);
    const mods: Record<string, number> = { [k]: ri(g, 2, 4) };
    if (k === 'arcana' && rnd(g) < 0.6) mods.mana = ri(g, 4, 8); else if (rnd(g) < 0.2) mods.sight = 1;
    it = { name: fresh(g, used, () => `the ${pick(g, RELIC_T)} of ${place}`, 'Relic'), slot: 'trinket', mods, price: 0, desc: '' };
  }
  it.desc = modDesc(it.mods);
  const key = `x${W.id}n${Object.keys(W.items).length + 1}`;
  W.items[key] = it; ITEMS[key] = it;
  return key;
}
/** A world's own relics join the table of things the rules know. Call it for any game that was loaded, not made, in this run. */
export function adopt(g: Game) { if (g.world) for (const [k, it] of Object.entries(g.world.items)) if (!ITEMS[k]) ITEMS[k] = it; }

// ---------- a band without a hall ----------
export function setupHero(g: Game, p: Position, x: number, y: number, race: Race) {
  const short = p.name.replace('House ', '');
  const band = newForce(g, { name: `${short}'s band`, pos: p.id, x, y, type: 'field' });
  const mk = (role: string, s: any) => mkChar(g, p.id, band.id, race, role, s);
  mk('Hero', { main: true, cmb: 13, tac: 6, inf: 8, slot: 9, gear: ['fineblade', 'hauberk', 'courser'] });
  mk('Shieldbearer', { cmb: 9, tac: 4, slot: 1, gear: ['hauberk', 'courser'] });
  mk('Hedge priest', { cmb: 3, inf: 5, slot: 2, sk: { faith: 6 }, spells: ['bless', 'heal'], battleSpell: 'bless', gear: ['courser'] });
  mk('Scout', { cmb: 6, tac: 3, slot: 3, sk: { wood: 6, shadow: 4, lore: 2 }, gear: ['courser'] });
  band.stock = { food: 300, draughts: 6 };
  p.crowns = 500; p.home = 0; p.persona = 'hero';
}

// ---------- a region ----------
function mkPos(g: Game, name: string, faction: number, kind: Position['kind']): Position {
  const p: Position = { id: g.pos.length, name, faction, kind, persona: '', arch: '', home: 0, crowns: 0, regard: {}, explored: kind === 'free' || kind === 'wild' ? [] : new Array(g.w * g.h).fill(0), seen: {}, renown: 0, feats: {}, orders: [], alive: true, vote: {}, income: 0, reports: [] };
  g.pos.push(p); return p;
}
const houses = (g: Game) => g.pos.filter(p => p.id > 1 && p.faction >= 1 && p.faction <= 4 && p.alive);

/** Lays a new region on the edge of the world and peoples it. With `human`, that house is founded there. Returns the new house's id, or 0. */
export function addRegion(g: Game, human?: HumanSeat): number {
  const W = g.world!, k = W.regions.length, [rx, ry] = regionXY(k), x0 = rx * RW, y0 = ry * RH;
  resize(g, (rx + 1) * RW, (ry + 1) * RH);
  for (let y = y0; y < y0 + RH; y++) for (let x = x0; x < x0 + RW; x++) g.map[y * g.w + x] = mkProv(g, terrainAt(g.seed, x, y));
  const inR = (x: number, y: number) => x >= x0 && y >= y0 && x < x0 + RW && y < y0 + RH;
  // rivers
  for (let n = 0; n < 3; n++) {
    let x = ri(g, x0 + 2, x0 + RW - 3), y = ri(g, y0 + 2, y0 + RH - 3);
    if (height(g.seed, x, y) < 0.55) continue;
    for (let s = 0; s < 30 && inR(x, y); s++) {
      const p = prov(g, x, y); if (p.t === 'water') break;
      p.river = 1; if (p.t === 'plains' || p.t === 'forest') p.fert = Math.round((p.fert + 0.2) * 100) / 100;
      let bx = x, by = y, bh = height(g.seed, x, y);
      for (const [dx, dy] of DIRS) if (inR(x + dx, y + dy) && height(g.seed, x + dx, y + dy) < bh) { bh = height(g.seed, x + dx, y + dy); bx = x + dx; by = y + dy; }
      if (bx === x && by === y) break; x = bx; y = by;
    }
  }
  // the largest stretch of land inside the region
  const comp = new Map<number, number>(); let best: number[] = [];
  for (let y = y0; y < y0 + RH; y++) for (let x = x0; x < x0 + RW; x++) {
    const i = y * g.w + x; if (comp.has(i) || g.map[i].t === 'water') continue;
    const cells: number[] = [], st = [i]; comp.set(i, i);
    while (st.length) { const u = st.pop()!; cells.push(u); const ux = u % g.w, uy = (u / g.w) | 0; for (const [dx, dy] of DIRS) { const vx = ux + dx, vy = uy + dy; if (!inR(vx, vy)) continue; const v = vy * g.w + vx; if (!comp.has(v) && g.map[v].t !== 'water') { comp.set(v, i); st.push(v); } } }
    if (cells.length > best.length) best = cells;
  }
  if (best.length < 60) {   // a drowned region: raise a plain in its middle
    for (let y = y0 + 4; y < y0 + RH - 4; y++) for (let x = x0 + 4; x < x0 + RW - 4; x++) { const i = y * g.w + x; if (g.map[i].t === 'water') g.map[i] = mkProv(g, 'plains'); if (!best.includes(i)) best.push(i); }
  }
  if (!W.anchor.length) W.anchor = [best[0] % g.w, (best[0] / g.w) | 0];
  let main = mainland(g);
  if (!best.some(i => main[i])) {
    // cut off by water: the old road-builders left a causeway to the nearest shore of the mainland
    const prev = new Int32Array(g.w * g.h).fill(-2), q: number[] = [];
    for (const i of best) { prev[i] = -1; q.push(i); }
    let hit = -1;
    for (let h = 0; h < q.length && hit < 0; h++) {
      const u = q[h], ux = u % g.w, uy = (u / g.w) | 0;
      for (const [dx, dy] of DIRS) { const vx = ux + dx, vy = uy + dy; if (vx < 0 || vy < 0 || vx >= g.w || vy >= g.h) continue; const v = vy * g.w + vx; if (prev[v] !== -2 || g.map[v].v) continue; prev[v] = u; if (main[v]) { hit = v; break; } q.push(v); }
    }
    for (let u = hit; u >= 0 && prev[u] >= 0; u = prev[u]) if (g.map[u].t === 'water') { g.map[u] = mkProv(g, 'plains'); g.map[u].road = 1; }
    main = mainland(g);
  }
  const land: number[][] = [];
  for (let y = y0; y < y0 + RH; y++) for (let x = x0; x < x0 + RW; x++) if (main[y * g.w + x]) land.push([x, y]);
  const settle = land.filter(([x, y]) => { const t = prov(g, x, y).t; return t !== 'waste' && t !== 'mountain' && x > x0 && y > y0 && x < x0 + RW - 1 && y < y0 + RH - 1; });
  const sites: number[][] = allForces(g).filter(f => f.x >= x0 - 5 && f.y >= y0 - 5 && f.x < x0 + RW + 5 && f.y < y0 + RH + 5).map(f => [f.x, f.y]);
  const far = (c: number[], min: number) => sites.every(s => dist(s[0], s[1], c[0], c[1]) >= min);
  const farthest = (cands: number[][]) => { let b = cands[0], bd = -1; for (const c of cands) { const d = (sites.length ? Math.min(...sites.map(s => dist(s[0], s[1], c[0], c[1]))) : 0) + rnd(g); if (d > bd) { bd = d; b = c; } } return b; };
  const spot = (min: number, pool = settle): number[] | null => { for (let m = min; m >= 1; m--) { const c = pool.filter(c => far(c, m)); if (c.length) return pick(g, c); } return null; };
  const used = taken(g), regName = fresh(g, used, () => (rnd(g) < 0.5 ? 'the ' : '') + pick(g, REGION_A) + pick(g, REGION_B), 'March');
  const first = g.pos.length;

  // ----- houses -----
  const count = [0, 0, 0, 0, 0]; for (const p of houses(g)) count[p.faction]++;
  const newHouses: { human?: HumanSeat; faction: number; arch: string }[] = [];
  if (human) { newHouses.push({ human, faction: human.faction, arch: human.arch }); count[human.faction]++; }
  const archs = shuffle(g, ['warden', 'captain', 'company']);
  for (let n = 0; n < (human ? 2 : 3); n++) {
    const f = [1, 2, 3, 4].sort((a, b) => count[a] - count[b] || rnd(g) - 0.5)[0]; count[f]++;
    newHouses.push({ faction: f, arch: n === 1 && rnd(g) < 0.5 ? 'hero' : archs[n] });
  }
  let humanId = 0;
  const centre = [x0 + RW / 2, y0 + RH / 2];
  for (const h of newHouses) {
    const race = FACTIONS[h.faction].race;
    const name = h.human ? h.human.house : fresh(g, used, () => rnd(g) < 0.3 && HOUSES.length ? pick(g, HOUSES) : pick(g, HOUSE_A) + pick(g, HOUSE_B), 'Holt');
    const p = mkPos(g, `House ${name}`, h.faction, h.human ? 'player' : 'ai');
    if (h.human?.player) p.player = h.human.player;
    if (h.human) humanId = p.id;
    p.arch = h.arch;
    let cands = settle.filter(c => far(c, 5)); if (!cands.length) cands = settle.filter(c => far(c, 3)); if (!cands.length) cands = settle.length ? settle : land;
    if (h.human) cands = cands.slice().sort((a, b) => dist(a[0], a[1], centre[0], centre[1]) - dist(b[0], b[1], centre[0], centre[1])).slice(0, 12);
    cands.sort((a, b) => prov(g, b[0], b[1]).fert - prov(g, a[0], a[1]).fert);
    const c = cands[ri(g, 0, Math.min(3, cands.length - 1))];
    if (h.arch === 'hero') { p.kind === 'ai' && (p.persona = 'hero'); (p as any)._start = c; continue; }
    sites.push(c);
    const pr = prov(g, c[0], c[1]);
    pr.fert = Math.max(pr.fert, 1.15); pr.iron = Math.max(pr.iron, 1); pr.timber = Math.max(pr.timber, 1); pr.stone = Math.max(pr.stone, 1);
    const home = mkLoc(g, placeName(() => rnd(g), used), p.id, c[0], c[1], 'town', 1000, 1, race);
    setupPosition(g, p, home, h.arch, race);
    if (h.human) applyLead(g, p, h.human.lead);
    if (p.kind === 'ai') p.persona = h.arch === 'company' ? 'company' : pick(g, ['conqueror', 'builder', 'builder']);
  }
  // ----- the Ashen Host -----
  let ashP = g.pos.find(p => p.faction === 5);
  if (!ashP || k % 4 === 3) {
    const waste = land.filter(c => prov(g, c[0], c[1]).t === 'waste' && far(c, 4));
    const c = waste.length ? farthest(waste) : farthest(land.filter(c => far(c, 4)).length ? land.filter(c => far(c, 4)) : land);
    sites.push(c);
    for (let y = c[1] - 2; y <= c[1] + 2; y++) for (let x = c[0] - 2; x <= c[0] + 2; x++) if (inR(x, y) && main[y * g.w + x] && !allForces(g).some(f => f.x === x && f.y === y) && rnd(g) < 0.75) prov(g, x, y).t = 'waste';
    const firstHold = !ashP;
    if (!ashP) { ashP = mkPos(g, 'the Ashen Host', 5, 'ai'); ashP.persona = 'ashen'; ashP.arch = 'horde'; ashP.crowns = 500; }
    const hold = mkLoc(g, firstHold ? 'Cinderhold' : fresh(g, used, () => pick(g, ['Cinder', 'Ember', 'Soot', 'Char', 'Slag', 'Smoke']) + pick(g, ['hold', 'gate', 'maw', 'spire', 'fast']), 'Ashhold'), ashP.id, c[0], c[1], 'castle', firstHold ? 3500 : 2200, firstHold ? 4 : 3, 'orrok');
    prov(g, c[0], c[1]).fert = 1.1; hold.loc!.alloc = defaultAlloc(hold.loc!.pop, prov(g, c[0], c[1]), 600);
    hold.slots[0] = troop('orrok', 'raiders', firstHold ? 320 : 220, 3); hold.slots[1] = troop('orrok', 'raiders', firstHold ? 220 : 140, 2);
    hold.stock.food = 9000;
    if (firstHold) {
      ashP.home = hold.id;
      mkChar(g, ashP.id, hold.id, 'orrok', 'Warlord', { main: true, cmb: 11, tac: 8, inf: 6, slot: 9 });
      mkChar(g, ashP.id, hold.id, 'orrok', 'Ash-seer', { cmb: 3, sk: { arcana: 6 }, spells: ['dread', 'firestorm'], battleSpell: 'dread' });
    }
    mkChar(g, ashP.id, hold.id, 'orrok', 'Reaver', { cmb: 9, tac: 6 });
  }
  // ----- the Seat and the free settlements -----
  let seat = 0;
  {
    const cands = settle.filter(c => far(c, 4)), c = cands.length ? farthest(cands) : spot(3) || land[0];
    sites.push(c);
    const pr = prov(g, c[0], c[1]); pr.fert = Math.max(pr.fert, 1.2); pr.stone = Math.max(pr.stone, 1);
    if (pr.t === 'waste' || pr.t === 'mountain') pr.t = 'hills';
    const race = raceFor(pr.t), free = SEAT_NAMES.filter(n => !used.has(n));
    const name = free.length && k < 7 ? (used.add(free[0]), free[0]) : fresh(g, used, () => pick(g, SEAT_A) + pick(g, SEAT_B), 'Seat');
    const f = mkLoc(g, name, FREE, c[0], c[1], 'city', ri(g, 6000, 9000), 3, race, true);
    f.slots[0] = troop(race, 'spearmen', ri(g, 130, 170), 3); f.slots[1] = troop(race, 'swordsmen', ri(g, 60, 80), 4);
    f.slots[2] = troop(race, 'archers', ri(g, 80, 110), 3); f.slots[5] = troop(race, 'militia', ri(g, 150, 200), 1);
    f.loc!.guilds = shuffle(g, ['shrine', 'lodge', 'hall', 'rangers', 'den', 'counting', 'college']).slice(0, 3).map(kind => ({ kind, lvl: 2 }));
    f.loc!.prosperity = 40;
    g.seats.push(f.id); seat = f.id;
  }
  const freeHere: Force[] = [];
  for (const kind of ['hamlet', 'hamlet', 'hamlet', 'village', 'village', 'village', 'town', 'town'] as Loc['kind'][]) {
    const c = spot(3); if (!c) break; sites.push(c);
    const pr = prov(g, c[0], c[1]); pr.fert = Math.max(pr.fert, 0.8);
    const race = raceFor(pr.t);
    const pop = kind === 'hamlet' ? ri(g, 300, 700) : kind === 'village' ? ri(g, 900, 2000) : ri(g, 2500, 4500);
    const f = mkLoc(g, placeName(() => rnd(g), used), FREE, c[0], c[1], kind, pop, kind === 'hamlet' ? 0 : kind === 'village' ? ri(g, 0, 1) : ri(g, 2, 3), race);
    f.slots[0] = troop(race, 'militia', Math.round(pop * 0.05) + 20, 1);
    if (kind === 'town') { f.slots[1] = troop(race, 'spearmen', ri(g, 60, 110), 2); f.slots[2] = troop(race, 'archers', ri(g, 30, 60), 2); }
    if (kind !== 'hamlet' && rnd(g) < 0.6) f.loc!.guilds.push({ kind: pick(g, ['shrine', 'lodge', 'hall', 'rangers', 'den', 'counting', 'college']), lvl: 1 });
    freeHere.push(f);
  }
  // bands start at a free hearth
  for (const p of g.pos.slice(first)) if ((p as any)._start) {
    const c = (p as any)._start as number[]; delete (p as any)._start;
    const inn = freeHere.slice().sort((a, b) => dist(a.x, a.y, c[0], c[1]) - dist(b.x, b.y, c[0], c[1]))[0] || g.forces[seat];
    setupHero(g, p, inn.x, inn.y, FACTIONS[p.faction].race);
    if (p.id === humanId) applyLead(g, p, human!.lead);
  }
  // wanderers for hire
  const roles: [string, any][] = [['Sellsword', { cmb: 8, tac: 4 }], ['Hedge mage', { sk: { arcana: 5 }, spells: ['farsight', 'mend'] }], ['Mendicant', { inf: 5, sk: { faith: 5 }, spells: ['bless', 'heal'], battleSpell: 'bless' }], ['Cutpurse', { cmb: 4, sk: { shadow: 6 } }],
    ['Huntsman', { cmb: 5, sk: { wood: 6 } }], ['Factor', { inf: 5, sk: { commerce: 6, steward: 3 } }], ['Mason', { sk: { engineer: 6 } }], ['Minstrel', { inf: 7, sk: { lore: 5 } }], ['Old captain', { cmb: 6, tac: 8 }], ['Clerk', { inf: 4, sk: { steward: 6 } }]];
  if (freeHere.length) for (let i = 0; i < 6; i++) {
    const f = pick(g, freeHere), [role, s] = pick(g, roles);
    const c = mkChar(g, FREE, f.id, f.loc!.race, role, JSON.parse(JSON.stringify(s)));
    c.fee = 60 + 12 * (c.cmb + c.tac + c.inf + Object.values(c.skills).reduce((a, b) => a + (b || 0), 0));
  }
  // ----- lairs, a ruin, and what lies in them -----
  const relics = shuffle(g, [mkRelic(g, used, regName.replace('the ', '')), mkRelic(g, used, g.forces[seat].name), mkRelic(g, used, regName.replace('the ', '')), ...shuffle(g, RELICS).slice(0, 4)]);
  const mkLair = (mon: string, c: number[], ruin = false) => {
    const M = MONSTERS[mon];
    const f = newForce(g, { name: ruin ? `Ruins of ${placeName(() => rnd(g), used)}` : mon === 'drake' ? fresh(g, used, () => M.lair, `${M.lair} of ${regName.replace('the ', '')}`) : `${M.lair} of ${placeName(() => rnd(g), used)}`, pos: WILD, x: c[0], y: c[1], type: 'lair', retreat: 100 });
    f.lair = { monster: mon, tier: M.tier, depth: ruin ? 3 : 1, relic: M.tier >= 2 || rnd(g) < 0.25 ? relics.pop() || '' : '', ruin };
    f.slots[0] = troop('beast', M.troop, ri(g, M.n[0], M.n[1]), 2 + M.tier);
    f.stock = { crowns: ri(g, M.hoard[0], M.hoard[1]) };
    if (mon === 'drake') f.lair.relic = 'crown';
    sites.push(c);
  };
  const lairSpot = (terr: Terrain[]) => { const c = land.filter(l => terr.includes(prov(g, l[0], l[1]).t) && far(l, 2)); return c.length ? pick(g, c) : null; };
  const tier = (t: number) => Object.keys(MONSTERS).filter(m => MONSTERS[m].tier === t && m !== 'drake');
  const order = [...Array(5).fill(1), ...Array(3).fill(2), 3].map(t => pick(g, tier(t)));
  if (k % 5 === 2) order.unshift('drake');
  for (const mon of order) { const c = lairSpot(MONSTERS[mon].terr) || lairSpot(['hills', 'forest', 'moor', 'waste', 'mountain', 'deep', 'swamp']); if (c) mkLair(mon, c); }
  { const c = lairSpot(['hills', 'moor', 'deep', 'waste', 'swamp', 'mountain', 'forest']); if (c) mkLair(pick(g, tier(2)), c, true); }

  // ----- how the newcomers and the old houses regard each other -----
  for (const p of g.pos) for (const q of g.pos) if (p.id !== q.id && p.kind !== 'free' && p.kind !== 'wild' && q.id > 1 && p.regard[q.id] === undefined && (p.id >= first || q.id >= first))
    p.regard[q.id] = p.faction === q.faction ? 45 : p.faction === 5 || q.faction === 5 ? -80 : 0;
  W.regions.push({ rx, ry, name: regName, founded: g.turn, seat });
  for (const p of g.pos.slice(first)) {
    const at = g.forces[p.home] || allForces(g).find(f => f.pos === p.id);
    if (at) reveal(g, p.id, at.x, at.y, 4, 2);
  }
  if (k >= 4) tale(g, { k: 'land', x: g.forces[seat].x, y: g.forces[seat].y, f: seat, name: regName, told: humanId ? { [humanId]: 0 } : {} });
  if (k >= 4) tide(g, `The mapmakers have drawn a new country at the edge of the known world: ${regName}, about the Seat of ${g.forces[seat].name}.${humanId ? ` ${g.pos[humanId].name} has raised its banner there.` : ''}`);
  return humanId;
}

/** A new living world: four regions, the houses that keep them, and (if there is a founder) the founder's own house in the last. */
export function newWorld(o: WorldOpts): Game {
  const g: Game = {
    v: 1, name: o.name, seed: o.seed, rng: o.seed | 0, w: 0, h: 0, map: [], turn: 1, maxTurns: 0, cadenceH: o.cadenceH, nextAt: 0, sealed: false,
    factions: FACTIONS, pos: [], chars: {}, forces: {}, nextId: 100, player: 0, war: {}, peaceSince: {}, seats: [], seatHold: { faction: 0, turns: 0 },
    deeds: {}, over: null, spent: {},
    world: { id: (Math.abs(o.seed) % 1679616).toString(36), rw: RW, rh: RH, regions: [], items: {}, annals: [], anchor: [] },
    contests: [],
  };
  mkPos(g, 'the Free Folk', 0, 'free'); mkPos(g, 'the Wild', 0, 'wild');
  for (let k = 0; k < 4; k++) { const id = addRegion(g, k === 3 ? o.founder : undefined); if (id) g.player = id; }
  return g;
}

/** A house is founded in a living world that is already running. The world grows by a region to hold it. */
export function settle(g: Game, h: HumanSeat): number {
  if (!g.world) return 0;
  return addRegion(g, h);
}
void personName; void newChar;
