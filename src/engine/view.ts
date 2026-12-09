import type { Character, Force, Game, Position, Province } from './types';
import { FREE } from './types';
import { MONSTERS } from './data';
import { allChars, allForces } from './util';
import { councilLean, met } from './turn';
import { ITEMS } from './data';

// What one house may know of a shared chronicle. The server keeps the full Game and sends each desk only this.
// It has the shape of a Game, so the desk works on it exactly as it works on a chronicle kept on the computer itself.
//
// Kept back: the world seed and the dice, land no one of the house or its faction has seen, the treasuries, orders,
// votes, and reports of other houses, and everything inside a foreign force beyond what the scouts reported.

export const BLANK: Province = { t: 'plains', fert: 0, iron: 0, timber: 0, stone: 0, gems: 0, road: 0, river: 0 };

/** A foreign force as the scouts last saw it: where, whose, and roughly how many. */
function sighted(g: Game, f: Force, P: Position): Force {
  const s = P.seen[f.id], seat = g.seats.includes(f.id);
  const out: Force = {
    id: f.id, name: s?.name ?? f.name, type: f.type,
    pos: seat || !s ? f.pos : s.pos,            // who holds a Seat is cried by the heralds; the rest is as last seen
    x: s ? s.x : -1, y: s ? s.y : -1,
    slots: f.slots.map(() => null), stock: {}, wares: {}, mp: 0, retreat: 0,
    enc: { resp: 'ignore', max: 100 }, mil: '', mode: 'march', moved: false, milDone: false,
  };
  if (s && s.size > 0) {
    const first = f.slots.find(t => t);
    const kind = f.type === 'lair' ? MONSTERS[f.lair!.monster].troop : f.type === 'location' ? 'militia' : 'spearmen';
    out.slots[0] = { race: f.loc?.race ?? first?.race ?? 'marchfolk', kind, n: s.size, lvl: 2, morale: 100, xp: 0 };
  }
  if (f.loc) {
    const L = f.loc;
    out.loc = {
      kind: L.kind, seat: L.seat, walls: L.walls, breach: L.breach, pop: Math.round(L.pop / 100) * 100, race: L.race,
      alloc: { farm: 0, mine: 0, wood: 0, quarry: 0, craft: 0, smith: 0, armour: 0, herd: 0, labour: 0 },
      smith: '', armour: '', wares: false, rations: 1, tax: 0, prosperity: 0, unrest: 0,
      guilds: L.guilds.map(x => ({ ...x })), market: L.market ? { ...L.market } : null,
      steward: 0, works: [], sway: P.id in L.sway ? { [P.id]: L.sway[P.id] } : {}, siege: L.siege, held: 0, waresSold: L.waresSold,
    };
  }
  if (f.lair) out.lair = { monster: f.lair.monster, tier: f.lair.tier, depth: f.lair.depth, relic: '', ruin: f.lair.ruin };
  return out;
}

export function viewFor(g: Game, id: number): Game {
  const P = g.pos[id];
  const map = g.map.map((p, i) => (P.explored[i] ? p : BLANK));

  const forces: Record<number, Force> = {};
  for (const f of allForces(g)) {
    if (f.pos === id) forces[f.id] = f;
    else if (P.seen[f.id] || g.seats.includes(f.id)) forces[f.id] = sighted(g, f, P);
  }
  const mineAt = new Set(allForces(g).filter(f => f.pos === id).map(f => f.y * g.w + f.x));

  const chars: Record<number, Character> = {};
  for (const c of allChars(g)) {
    const F = g.forces[c.force];
    if (c.pos === id) {                                             // my own people, wherever they are
      chars[c.id] = c;
      if (F && !forces[F.id]) forces[F.id] = sighted(g, F, P);       // a captive of mine knows who holds them
    } else if (F && F.pos === id) chars[c.id] = c;                  // my captives, and wanderers lodged in my holdings
    else if (c.pos === FREE && c.state === 'ok' && F && forces[F.id] && mineAt.has(F.y * g.w + F.x)) chars[c.id] = c;   // wanderers for hire where I stand
  }

  const pos = g.pos.map(q => q.id === id ? q : {
    id: q.id, name: q.name, faction: q.faction, kind: q.kind, persona: '', arch: q.arch, home: 0, crowns: 0,
    regard: id in q.regard ? { [id]: q.regard[id] } : {}, explored: [], seen: {}, renown: q.renown, feats: {},
    orders: [], alive: q.alive, vote: {}, income: 0, reports: [], player: q.player,
  } as Position);
  // In a living world a desk hears nothing of houses it has never met, nor of relics it has never heard of.
  if (g.world) for (const q of pos) if (q.id > 1 && q.id !== id && q.faction !== 5 && !met(g, P, g.pos[q.id])) { q.name = 'a house unknown'; q.renown = 0; q.player = undefined; }
  let world = g.world;
  if (world) {
    const items: typeof world.items = {};
    const held = new Set<string>([...Object.values(chars).flatMap(c => c.gear || []), ...Object.values(forces).flatMap(f => Object.keys(f.stock))]);
    for (const [k, it] of Object.entries(world.items)) if (!P.known || `i:${k}` in P.known || held.has(k)) items[k] = it;
    world = { ...world, items, anchor: [] };
  }
  const contests = (g.contests || []).filter(c => c.r <= 0 || id in c.entrants || allForces(g).some(f => f.pos === id && Math.max(Math.abs(f.x - c.x), Math.abs(f.y - c.y)) <= c.r + 8)).map(c => ({ ...c, relic: c.relic && ITEMS[c.relic] && world?.items[c.relic] ? c.relic : c.relic ? '?' : '' }));

  const lean: Record<number, number> = {};
  for (let b = 1; b <= 4; b++) if (b !== P.faction) lean[b] = councilLean(g, P.faction, b);

  return {
    v: g.v, name: g.name, seed: 0, rng: 0, w: g.w, h: g.h, map, turn: g.turn, maxTurns: g.maxTurns,
    cadenceH: g.cadenceH, nextAt: g.nextAt, sealed: false, factions: g.factions, pos, chars, forces, nextId: 0, player: id,
    war: g.war, peaceSince: g.peaceSince, seats: g.seats, seatHold: g.seatHold, deeds: g.deeds, over: g.over, spent: {}, lean, world, contests,
  };
}

/** How a faction's council leans towards another, read from a view when that is all there is. */
export function leanOf(g: Game, a: number, b: number): number {
  return g.lean ? g.lean[b] ?? 0 : councilLean(g, a, b);
}
