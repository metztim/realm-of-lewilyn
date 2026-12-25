import type { Game, Force, Loc, Race, Terrain, Job, Province, Troop, Character, Position } from './types';
import { FREE, WILD } from './types';
import { FACTIONS, MONSTERS, RELICS, SEAT_NAMES, HOUSES, personName, placeName, JOBLIST, FARMMOD } from './data';
import { applyLead, type Lead } from './origins';
import { rnd, ri, pick, shuffle, dist, inb, prov, newForce, newChar, clamp, DIRS, reveal } from './util';

export interface HumanSeat { house: string; faction: number; arch: string; player?: string; lead?: Lead }
/** `humans` opens a shared chronicle with several desks. Without it, one house is played: `house`, `faction`, `arch`. */
export interface NewGameOpts { seed: number; name: string; house: string; faction: number; arch: string; cadenceH: number; maxTurns: number; lead?: Lead; humans?: HumanSeat[] }

const W = 44, H = 30;

function noise(g: Game, cell: number): (x: number, y: number) => number {
  const gw = Math.ceil(W / cell) + 2, gh = Math.ceil(H / cell) + 2;
  const v: number[] = [];
  for (let i = 0; i < gw * gh; i++) v.push(rnd(g));
  const sm = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const fx = x / cell, fy = y / cell, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0);
    const a = v[y0 * gw + x0], b = v[y0 * gw + x0 + 1], c = v[(y0 + 1) * gw + x0], d = v[(y0 + 1) * gw + x0 + 1];
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  };
}

export function troop(race: Race, kind: string, n: number, lvl = 1): Troop { return { race, kind, n, lvl, morale: 100, xp: 0 }; }

export function defaultAlloc(pop: number, p: Province, extraMouths = 300): Record<Job, number> {
  const farm = clamp(Math.round(((pop * 1.12 + extraMouths) / (2 * Math.max(0.3, p.fert) * 0.975 * pop)) * 100), 20, 80);
  const rest = 100 - farm;
  const share: Record<string, number> = { mine: p.iron ? 0.1 : 0, wood: p.timber ? 0.08 : 0, quarry: p.stone ? 0.07 : 0, smith: 0.1, armour: 0.05, herd: 0.05, labour: 0.12 };
  const a: any = { farm };
  let used = farm;
  for (const j of JOBLIST) if (j !== 'farm' && j !== 'craft') { a[j] = Math.floor(rest * share[j]); used += a[j]; }
  a.craft = 100 - used;
  return a;
}

export function mkLoc(g: Game, name: string, pos: number, x: number, y: number, kind: Loc['kind'], pop: number, walls: number, race: Race, seat = false): Force {
  const p = prov(g, x, y);
  const big = kind === 'town' || kind === 'city';
  const loc: Loc = {
    kind, seat, walls, breach: 0, pop, race, alloc: defaultAlloc(pop, p), smith: 'spears', armour: 'shields', wares: false, rations: 1, tax: 1,
    prosperity: big ? 20 : 0, unrest: 5, guilds: [], market: big ? {} : null, steward: 0, works: [], sway: {}, siege: 0, held: 0, waresSold: 0,
  };
  const f = newForce(g, { name, pos, x, y, type: 'location', loc, retreat: 100 });
  f.stock = { food: Math.round(pop * 1.6), timber: ri(g, 20, 80), stone: ri(g, 20, 80), iron: ri(g, 5, 30) };
  if (loc.market) loc.market = { food: pop, iron: 60, timber: 120, stone: 120, spears: 40, swords: 20, bows: 30, shields: 40, mail: 10, horses: 15, draughts: 4 };
  return f;
}

export function raceFor(t: Terrain): Race {
  return t === 'hills' || t === 'mountain' ? 'durn' : t === 'forest' || t === 'deep' ? 'sylren' : t === 'swamp' || t === 'moor' ? 'tidekin' : t === 'waste' ? 'orrok' : 'marchfolk';
}

export function mkChar(g: Game, pos: number, force: number, race: Race, role: string, s: Partial<Character> & { sk?: Record<string, number> }): Character {
  const j = () => ri(g, -1, 1);
  const c = newChar(g, { name: personName(() => rnd(g), race), pos, force, race, role, ...s, skills: {} });
  c.cmb = Math.max(1, (s.cmb ?? 3) + j()); c.tac = Math.max(1, (s.tac ?? 2) + j()); c.inf = Math.max(1, (s.inf ?? 3) + j());
  for (const [k, v] of Object.entries(s.sk || {})) (c.skills as any)[k] = Math.max(1, v + (v > 2 ? j() : 0));
  delete (c as any).sk;
  c.mana = (c.skills.arcana || 0) * 2; c.favour = (c.skills.faith || 0) * 2;
  if (c.main) c.acts = 3;
  return c;
}

export function setupPosition(g: Game, p: Position, home: Force, arch: string, race: Race) {
  const L = home.loc!;
  const mk = (role: string, s: any, force = home.id) => mkChar(g, p.id, force, race, role, s);
  const host = newForce(g, { name: `${p.name.replace('House ', '')} ${arch === 'company' ? 'company' : 'host'}`, pos: p.id, x: home.x, y: home.y, type: 'field' });
  if (arch === 'warden') {
    L.kind = 'town'; L.pop = 3200; L.walls = 2; L.market = L.market || { food: 3000, iron: 60, timber: 120, stone: 120, spears: 40, swords: 20, bows: 30, shields: 40, mail: 10, horses: 15, draughts: 4 };
    L.guilds = [{ kind: 'counting', lvl: 1 }]; L.prosperity = 25;
    home.slots[0] = troop(race, 'militia', 160, 1);
    host.slots[0] = troop(race, 'spearmen', 120, 2); host.slots[1] = troop(race, 'militia', 80, 1);
    home.stock = { food: 6500, iron: 60, timber: 160, stone: 160, spears: 60, shields: 60, bows: 40, swords: 20, horses: 10 };
    p.crowns = 800;
    const m = mk(p.kind === 'player' ? 'Warden' : 'Warden', { main: true, cmb: 4, tac: 4, inf: 8, sk: { steward: 4, commerce: 2 } });
    mk('Marshal', { cmb: 7, tac: 6, inf: 3, slot: 9 }, host.id);
    const st = mk('Steward', { cmb: 2, tac: 2, inf: 5, sk: { steward: 5, commerce: 4, engineer: 3 } });
    mk('Priest', { cmb: 2, inf: 4, sk: { faith: 4 }, spells: ['bless', 'heal'], battleSpell: 'bless' });
    mk('Mage', { cmb: 2, inf: 3, sk: { arcana: 4, lore: 2 }, spells: ['farsight', 'ward'], battleSpell: 'ward' });
    mk('Scout', { cmb: 4, tac: 3, sk: { wood: 4, shadow: 3 } });
    L.steward = st.id; p.persona = 'builder'; void m;
  } else if (arch === 'captain') {
    L.kind = 'castle'; L.pop = 2200; L.walls = 4; L.guilds = [{ kind: 'hall', lvl: 1 }];
    home.slots[0] = troop(race, 'militia', 80, 2);
    host.slots[0] = troop(race, 'swordsmen', 150, 4); host.slots[1] = troop(race, 'archers', 100, 3); host.slots[2] = troop(race, 'riders', 60, 3);
    home.stock = { food: 4500, iron: 40, timber: 80, stone: 120, swords: 30, mail: 20, shields: 30, horses: 20, bows: 30, spears: 30 };
    p.crowns = 700;
    mk('Captain', { main: true, cmb: 9, tac: 8, inf: 5, slot: 9, gear: ['fineblade'] }, host.id);
    mk('Lieutenant', { cmb: 7, tac: 5, inf: 3, slot: 1 }, host.id);
    const q = mk('Quartermaster', { cmb: 3, inf: 4, sk: { steward: 4, commerce: 3, engineer: 4 } });
    mk('Chaplain', { cmb: 3, inf: 4, sk: { faith: 3 }, spells: ['bless'], battleSpell: 'bless' });
    mk('Scout', { cmb: 5, tac: 3, sk: { wood: 5, shadow: 4 } });
    L.steward = q.id; p.persona = 'conqueror';
  } else {
    L.kind = 'hamlet'; L.pop = 700; L.walls = 1; L.guilds = [{ kind: 'shrine', lvl: 1 }];
    home.slots[0] = troop(race, 'militia', 60, 2);
    home.stock = { food: 2400, timber: 60, stone: 40, iron: 10, draughts: 4, bows: 10, spears: 10 };
    p.crowns = 400;
    mk('Company captain', { main: true, cmb: 10, tac: 6, inf: 7, slot: 9, gear: ['fineblade', 'hauberk'] }, host.id);
    mk('Blade', { cmb: 9, tac: 3, slot: 1, gear: ['fineblade'] }, host.id);
    mk('Mage', { cmb: 3, inf: 3, slot: 2, sk: { arcana: 7, lore: 3 }, spells: ['farsight', 'ward', 'mend', 'firestorm'], battleSpell: 'firestorm' }, host.id);
    mk('Priest', { cmb: 3, inf: 5, slot: 3, sk: { faith: 6 }, spells: ['bless', 'heal', 'sanctify'], battleSpell: 'bless' }, host.id);
    mk('Rogue', { cmb: 5, inf: 4, slot: 4, sk: { shadow: 7 } }, host.id);
    mk('Ranger', { cmb: 6, tac: 3, slot: 5, sk: { wood: 7 } }, host.id);
    const b = mk('Bard', { cmb: 2, inf: 8, sk: { lore: 6, commerce: 3, steward: 2 } });
    L.steward = b.id; p.persona = 'company';
  }
  L.race = race; L.alloc = defaultAlloc(L.pop, prov(g, home.x, home.y), 400);
  host.stock = { food: arch === 'company' ? 300 : 600 };
  p.home = home.id;
}

export function newGame(o: NewGameOpts): Game {
  const g: Game = {
    v: 1, name: o.name, seed: o.seed, rng: o.seed | 0, w: W, h: H, map: [], turn: 1, maxTurns: o.maxTurns, cadenceH: o.cadenceH, nextAt: 0, sealed: false,
    factions: FACTIONS, pos: [], chars: {}, forces: {}, nextId: 100, player: 0, war: {}, peaceSince: {}, seats: [], seatHold: { faction: 0, turns: 0 },
    deeds: {}, over: null, spent: {},
  };
  // ----- terrain -----
  const n1 = noise(g, 9), n2 = noise(g, 4), n3 = noise(g, 7), n4 = noise(g, 6);
  const hgt: number[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const edge = Math.min(x, y, W - 1 - x, H - 1 - y);
    const h = 0.6 * n1(x, y) + 0.4 * n2(x, y) + (edge < 2 ? 0.05 : 0), m = n3(x, y);
    hgt.push(h);
    let t: Terrain;
    if (h < 0.33) t = 'water';
    else if (h > 0.68) t = 'mountain';
    else if (x > W * 0.76 + (n4(x, y) - 0.5) * 12) t = h > 0.6 ? 'hills' : 'waste';
    else if (h > 0.59) t = 'hills';
    else if (h < 0.4 && m > 0.5) t = 'swamp';
    else if (m > 0.66) t = 'deep';
    else if (m > 0.5) t = 'forest';
    else if (m < 0.32) t = 'moor';
    else t = 'plains';
    const r = () => rnd(g);
    const p: Province = { t, fert: 0, iron: 0, timber: 0, stone: 0, gems: 0, road: 0, river: 0 };
    const F: Record<Terrain, number> = { plains: 1.25, forest: 0.8, deep: 0.45, hills: 0.65, mountain: 0.2, moor: 0.55, swamp: 0.45, waste: 0.2, water: 0 };
    p.fert = Math.round(F[t] * (0.8 + r() * 0.5) * 100) / 100;
    if (t === 'hills' || t === 'mountain') { p.iron = ri(g, 0, 3); p.stone = ri(g, 1, 3); if (r() < 0.12) p.gems = ri(g, 1, 3); }
    if (t === 'forest') p.timber = ri(g, 1, 2); if (t === 'deep') p.timber = ri(g, 2, 3);
    if (t === 'moor' || t === 'waste') { p.stone = ri(g, 0, 2); p.iron = r() < 0.3 ? 1 : 0; }
    if (t === 'plains' || t === 'swamp') { p.timber = r() < 0.4 ? 1 : 0; p.stone = r() < 0.3 ? 1 : 0; }
    g.map.push(p);
  }
  // rivers: walk downhill from high ground to water
  for (let k = 0; k < 9; k++) {
    let x = ri(g, 3, W - 4), y = ri(g, 3, H - 4);
    if (hgt[y * W + x] < 0.55) continue;
    for (let s = 0; s < 40; s++) {
      const p = prov(g, x, y);
      if (p.t === 'water') break;
      p.river = 1; if (p.t === 'plains' || p.t === 'forest') p.fert = Math.round((p.fert + 0.2) * 100) / 100;
      let bx = x, by = y, bh = hgt[y * W + x];
      for (const [dx, dy] of DIRS) if (inb(g, x + dx, y + dy) && hgt[(y + dy) * W + x + dx] < bh) { bh = hgt[(y + dy) * W + x + dx]; bx = x + dx; by = y + dy; }
      if (bx === x && by === y) break;
      x = bx; y = by;
    }
  }
  // largest land mass
  const comp = new Int32Array(W * H).fill(-1); let best = -1, bestN = 0;
  for (let i = 0; i < W * H; i++) {
    if (comp[i] >= 0 || g.map[i].t === 'water') continue;
    const st = [i]; comp[i] = i; let n = 0;
    while (st.length) { const u = st.pop()!; n++; const ux = u % W, uy = (u / W) | 0; for (const [dx, dy] of DIRS) { const vx = ux + dx, vy = uy + dy; if (!inb(g, vx, vy)) continue; const v = vy * W + vx; if (comp[v] < 0 && g.map[v].t !== 'water') { comp[v] = i; st.push(v); } } }
    if (n > bestN) { bestN = n; best = i; }
  }
  const land: number[][] = [];
  for (let i = 0; i < W * H; i++) if (comp[i] === best) land.push([i % W, (i / W) | 0]);
  const settle = land.filter(([x, y]) => { const t = prov(g, x, y).t; return t !== 'waste' && t !== 'mountain' && x > 1 && y > 1 && x < W - 2 && y < H - 2; });
  const sites: number[][] = [];
  const far = (c: number[], min: number) => sites.every(s => dist(s[0], s[1], c[0], c[1]) >= min);
  const farthest = (cands: number[][], from: number[][]) => { let b = cands[0], bd = -1; for (const c of cands) { const d = Math.min(...from.map(s => dist(s[0], s[1], c[0], c[1]))) + rnd(g); if (d > bd) { bd = d; b = c; } } return b; };

  // ----- positions -----
  const mkPos = (name: string, faction: number, kind: Position['kind']): Position => {
    const p: Position = { id: g.pos.length, name, faction, kind, persona: '', arch: '', home: 0, crowns: 0, regard: {}, explored: new Array(W * H).fill(0), seen: {}, renown: 0, feats: {}, orders: [], alive: true, vote: {}, income: 0, reports: [] };
    g.pos.push(p); return p;
  };
  mkPos('the Free Folk', 0, 'free'); mkPos('the Wild', 0, 'wild');
  const used = new Set<string>();
  const west = settle.filter(c => c[0] < W * 0.7);
  const centers: number[][] = [pick(g, west)];
  centers[0] = farthest(west, [[W, H / 2]]);
  while (centers.length < 4) centers.push(farthest(west, centers));
  // match factions to the terrain around each centre
  const score = (c: number[], race: Race) => land.filter(l => dist(l[0], l[1], c[0], c[1]) <= 5 && raceFor(prov(g, l[0], l[1]).t) === race).length;
  const freeC = centers.slice(); const fcenter: number[][] = [];
  for (const f of [2, 3, 4, 1]) { let bi = 0, bs = -1; freeC.forEach((c, i) => { const s = score(c, FACTIONS[f].race); if (s > bs) { bs = s; bi = i; } }); fcenter[f] = freeC.splice(bi, 1)[0]; }
  const seats: HumanSeat[] = o.humans ?? [{ house: o.house, faction: o.faction, arch: o.arch, lead: o.lead }];
  const taken = new Set(seats.map(h => h.house.toLowerCase()));
  const houses = shuffle(g, HOUSES).filter(h => !taken.has(h.toLowerCase()));
  const archs = ['warden', 'captain', 'company'];
  for (let f = 1; f <= 4; f++) for (let k = 0; k < 3; k++) {
    const h = seats.filter(s => s.faction === f)[k];
    const p = mkPos(h ? `House ${h.house}` : `House ${houses.pop()}`, f, h ? 'player' : 'ai');
    if (h?.player) p.player = h.player;
    if (!o.humans && h) g.player = p.id;
    p.arch = h ? h.arch : archs[k];
    let cands = settle.filter(c => dist(c[0], c[1], fcenter[f][0], fcenter[f][1]) <= 6 && far(c, 4));
    if (!cands.length) cands = settle.filter(c => far(c, 4));
    cands.sort((a, b) => prov(g, b[0], b[1]).fert - prov(g, a[0], a[1]).fert);
    const c = cands[ri(g, 0, Math.min(3, cands.length - 1))];
    sites.push(c);
    const pr = prov(g, c[0], c[1]);
    pr.fert = Math.max(pr.fert, 1.15); pr.iron = Math.max(pr.iron, 1); pr.timber = Math.max(pr.timber, 1); pr.stone = Math.max(pr.stone, 1);
    const home = mkLoc(g, placeName(() => rnd(g), used), p.id, c[0], c[1], 'town', 1000, 1, FACTIONS[f].race);
    setupPosition(g, p, home, p.arch, FACTIONS[f].race);
    if (h) applyLead(g, p, h.lead);
  }
  // the Ashen Host
  {
    const p = mkPos('the Ashen Host', 5, 'ai'); p.persona = 'ashen'; p.arch = 'horde';
    const wasteC = land.filter(c => prov(g, c[0], c[1]).t === 'waste' && c[0] > 1 && c[1] > 1 && c[0] < W - 2 && c[1] < H - 2);
    const c = farthest(wasteC.length ? wasteC : land, sites);
    sites.push(c);
    const home = mkLoc(g, 'Cinderhold', p.id, c[0], c[1], 'castle', 3500, 4, 'orrok');
    prov(g, c[0], c[1]).fert = 1.1; home.loc!.alloc = defaultAlloc(3500, prov(g, c[0], c[1]), 600);
    home.slots[0] = troop('orrok', 'raiders', 320, 3); home.slots[1] = troop('orrok', 'raiders', 220, 2);
    home.stock.food = 9000; p.crowns = 500; p.home = home.id;
    mkChar(g, p.id, home.id, 'orrok', 'Warlord', { main: true, cmb: 11, tac: 8, inf: 6, slot: 9 });
    mkChar(g, p.id, home.id, 'orrok', 'Reaver', { cmb: 9, tac: 6 });
    mkChar(g, p.id, home.id, 'orrok', 'Ash-seer', { cmb: 3, sk: { arcana: 6 }, spells: ['dread', 'firestorm'], battleSpell: 'dread' });
  }
  // ----- seats and free settlements -----
  const seatNames = shuffle(g, SEAT_NAMES);
  for (let i = 0; i < 7; i++) {
    const cands = settle.filter(c => far(c, 4));
    if (!cands.length) break;
    const c = farthest(cands, sites); sites.push(c);
    const pr = prov(g, c[0], c[1]); pr.fert = Math.max(pr.fert, 1.2); pr.stone = Math.max(pr.stone, 1);
    const race = raceFor(pr.t);
    const f = mkLoc(g, seatNames[i], FREE, c[0], c[1], 'city', ri(g, 6000, 9000), 3, race, true);
    f.slots[0] = troop(race, 'spearmen', ri(g, 130, 170), 3); f.slots[1] = troop(race, 'swordsmen', ri(g, 60, 80), 4);
    f.slots[2] = troop(race, 'archers', ri(g, 80, 110), 3); f.slots[5] = troop(race, 'militia', ri(g, 150, 200), 1);
    f.loc!.guilds = shuffle(g, ['shrine', 'lodge', 'hall', 'rangers', 'den', 'counting', 'college']).slice(0, 3).map(kind => ({ kind, lvl: 2 }));
    f.loc!.prosperity = 40;
    g.seats.push(f.id);
  }
  const kinds: Loc['kind'][] = [...Array(12).fill('hamlet'), ...Array(13).fill('village'), ...Array(7).fill('town')];
  for (const kind of kinds) {
    const cands = settle.filter(c => far(c, 3));
    if (!cands.length) break;
    const c = pick(g, cands); sites.push(c);
    const pr = prov(g, c[0], c[1]); pr.fert = Math.max(pr.fert, 0.8);
    const race = raceFor(pr.t);
    const pop = kind === 'hamlet' ? ri(g, 300, 700) : kind === 'village' ? ri(g, 900, 2000) : ri(g, 2500, 4500);
    const f = mkLoc(g, placeName(() => rnd(g), used), FREE, c[0], c[1], kind, pop, kind === 'hamlet' ? 0 : kind === 'village' ? ri(g, 0, 1) : ri(g, 2, 3), race);
    f.slots[0] = troop(race, 'militia', Math.round(pop * 0.05) + 20, 1);
    if (kind === 'town') { f.slots[1] = troop(race, 'spearmen', ri(g, 60, 110), 2); f.slots[2] = troop(race, 'archers', ri(g, 30, 60), 2); }
    if (kind !== 'hamlet' && rnd(g) < 0.6) f.loc!.guilds.push({ kind: pick(g, ['shrine', 'lodge', 'hall', 'rangers', 'den', 'counting', 'college']), lvl: 1 });
  }
  // wanderers for hire
  const freeLocs = Object.values(g.forces).filter(f => f.pos === FREE);
  const roles: [string, any][] = [['Sellsword', { cmb: 8, tac: 4 }], ['Hedge mage', { sk: { arcana: 5 }, spells: ['farsight', 'mend'] }], ['Mendicant', { inf: 5, sk: { faith: 5 }, spells: ['bless', 'heal'], battleSpell: 'bless' }], ['Cutpurse', { cmb: 4, sk: { shadow: 6 } }],
    ['Huntsman', { cmb: 5, sk: { wood: 6 } }], ['Factor', { inf: 5, sk: { commerce: 6, steward: 3 } }], ['Mason', { sk: { engineer: 6 } }], ['Minstrel', { inf: 7, sk: { lore: 5 } }], ['Old captain', { cmb: 6, tac: 8 }], ['Clerk', { inf: 4, sk: { steward: 6 } }]];
  for (let i = 0; i < 26; i++) {
    const f = pick(g, freeLocs), [role, s] = pick(g, roles);
    const c = mkChar(g, FREE, f.id, f.loc!.race, role, JSON.parse(JSON.stringify(s)));
    c.fee = 60 + 12 * (c.cmb + c.tac + c.inf + Object.values(c.skills).reduce((a, b) => a + (b || 0), 0));
  }
  // ----- lairs and ruins -----
  const relics = shuffle(g, [...RELICS, ...RELICS]);
  const mkLair = (mon: string, c: number[], ruin = false) => {
    const M = MONSTERS[mon];
    const f = newForce(g, { name: ruin ? `Ruins of ${placeName(() => rnd(g), used)}` : mon === 'drake' ? M.lair : `${M.lair} of ${placeName(() => rnd(g), used)}`, pos: WILD, x: c[0], y: c[1], type: 'lair', retreat: 100 });
    f.lair = { monster: mon, tier: M.tier, depth: ruin ? 3 : 1, relic: M.tier >= 2 || rnd(g) < 0.3 ? relics.pop() || '' : '', ruin };
    f.slots[0] = troop('beast', M.troop, ri(g, M.n[0], M.n[1]), 2 + M.tier);
    f.stock = { crowns: ri(g, M.hoard[0], M.hoard[1]) };
    if (mon === 'drake') f.lair.relic = 'crown';
    sites.push(c);
  };
  const lairSpot = (terr: Terrain[]) => { const c = land.filter(l => terr.includes(prov(g, l[0], l[1]).t) && far(l, 2)); return c.length ? pick(g, c) : null; };
  const order = ['drake', ...Array(8).fill('wolf'), ...Array(7).fill('bandit'), ...Array(5).fill('spider'), ...Array(4).fill('troll'), ...Array(4).fill('ogre'), ...Array(4).fill('wight'), ...Array(3).fill('wraith'), ...Array(2).fill('wyvern'), ...Array(2).fill('giant')];
  for (const mon of order) { const c = lairSpot(MONSTERS[mon].terr) || lairSpot(['hills', 'forest', 'moor', 'waste', 'mountain']); if (c) mkLair(mon, c); }
  for (let i = 0; i < 5; i++) { const c = lairSpot(['hills', 'moor', 'deep', 'waste', 'swamp', 'mountain']); if (c) mkLair(pick(g, ['wight', 'ogre', 'spider', 'troll']), c, true); }

  // ----- relations, first sight -----
  for (const p of g.pos) for (const q of g.pos) if (p.id !== q.id && p.kind !== 'free' && p.kind !== 'wild' && q.id > 1) p.regard[q.id] = p.faction === q.faction ? 45 : p.faction === 5 || q.faction === 5 ? -80 : 0;
  for (const p of g.pos) if (p.home) { const h = g.forces[p.home]; reveal(g, p.id, h.x, h.y, 4, 2); }
  void FARMMOD;
  return g;
}
