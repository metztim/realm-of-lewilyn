import type { Game, Force, Character, Position, Province, Entry, Seen, Troop, Section, Report, Roll } from './types';
import { FREE, WILD } from './types';
import { TERRAIN, TROOPS, RACES, ITEMS, MONTHS, START_MONTH, START_YEAR, LOCKIND, MONSTERS } from './data';

// ---------- rng (state lives in the game so turns are reproducible) ----------
export function rnd(g: { rng: number }): number {
  let t = (g.rng = (g.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const ri = (g: { rng: number }, a: number, b: number) => a + Math.floor(rnd(g) * (b - a + 1));
export const pick = <T>(g: { rng: number }, a: T[]): T => a[Math.floor(rnd(g) * a.length)];
export function shuffle<T>(g: { rng: number }, a: T[]): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd(g) * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// ---------- geometry ----------
export const DIRS = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
export const DIRNAME = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const inb = (g: Game, x: number, y: number) => x >= 0 && y >= 0 && x < g.w && y < g.h;
export const prov = (g: Game, x: number, y: number): Province => g.map[y * g.w + x];
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
export const month = (g: Game) => (START_MONTH + g.turn - 1) % 12;
export const isWinter = (g: Game) => { const m = month(g); return m >= 10 || m === 0; };
export const dateStr = (g: Game, turn = g.turn) => `${MONTHS[(START_MONTH + turn - 1) % 12]}, year ${START_YEAR + Math.floor((START_MONTH + turn - 1) / 12)}`;
/** A province as written in reports. The unseen mark in front lets the desk tell it from a number like 1,116. */
export const coord = (x: number, y: number) => `\u2060${x},${y}`;

export function moveCost(g: Game, x0: number, y0: number, x1: number, y1: number): number {
  const p = prov(g, x1, y1);
  if (p.t === 'water') return Infinity;
  let c = TERRAIN[p.t].cost;
  if (p.road && prov(g, x0, y0).road) c = 3;
  if (p.river) c += 2;
  if (x0 !== x1 && y0 !== y1) c *= 1.4;
  if (isWinter(g)) c *= 1.25;
  return c;
}

export function findPath(g: Game, sx: number, sy: number, tx: number, ty: number, explored?: number[]): { path: string; cost: number; steps: number[][] } | null {
  if (!inb(g, sx, sy) || !inb(g, tx, ty)) return null;
  // A living world can be far larger than any one journey: search a window around the two ends, and the whole map only if that fails.
  const pad = 14;
  let r = searchPath(g, sx, sy, tx, ty, explored, Math.max(0, Math.min(sx, tx) - pad), Math.max(0, Math.min(sy, ty) - pad), Math.min(g.w - 1, Math.max(sx, tx) + pad), Math.min(g.h - 1, Math.max(sy, ty) + pad));
  if (!r && (g.w > 2 * pad + Math.abs(sx - tx) + 1 || g.h > 2 * pad + Math.abs(sy - ty) + 1)) r = searchPath(g, sx, sy, tx, ty, explored, 0, 0, g.w - 1, g.h - 1);
  return r;
}
function searchPath(g: Game, sx: number, sy: number, tx: number, ty: number, explored: number[] | undefined, x0: number, y0: number, x1: number, y1: number): { path: string; cost: number; steps: number[][] } | null {
  const n = g.w * g.h, d = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), pd = new Int8Array(n), done = new Uint8Array(n);
  const s = sy * g.w + sx, t = ty * g.w + tx;
  d[s] = 0;
  // binary heap of [cost, cell]
  const hc: number[] = [0], hv: number[] = [s];
  const push = (c: number, v: number) => { let i = hc.length; hc.push(c); hv.push(v); while (i > 0) { const p = (i - 1) >> 1; if (hc[p] <= c) break; hc[i] = hc[p]; hv[i] = hv[p]; i = p; } hc[i] = c; hv[i] = v; };
  const pop = () => { const v = hv[0], lc = hc.pop()!, lv = hv.pop()!; const m = hc.length; if (m) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= m) break; if (k + 1 < m && hc[k + 1] < hc[k]) k++; if (hc[k] >= lc) break; hc[i] = hc[k]; hv[i] = hv[k]; i = k; } hc[i] = lc; hv[i] = lv; } return v; };
  while (hc.length) {
    const u = pop();
    if (done[u]) continue;
    if (u === t) break;
    done[u] = 1;
    const ux = u % g.w, uy = (u / g.w) | 0;
    for (let k = 0; k < 8; k++) {
      const vx = ux + DIRS[k][0], vy = uy + DIRS[k][1];
      if (vx < x0 || vy < y0 || vx > x1 || vy > y1) continue;
      const v = vy * g.w + vx;
      if (done[v]) continue;
      let c: number;
      if (explored && !explored[v]) c = 8 * (k % 2 ? 1.4 : 1); else c = moveCost(g, ux, uy, vx, vy);
      if (d[u] + c < d[v]) { d[v] = d[u] + c; prev[v] = u; pd[v] = k + 1; push(d[v], v); }
    }
  }
  if (!isFinite(d[t])) return null;
  let path = ''; const steps: number[][] = [];
  for (let u = t; u !== s; u = prev[u]) { path = pd[u] + path; steps.unshift([u % g.w, (u / g.w) | 0]); }
  return { path, cost: d[t], steps };
}

// ---------- accessors ----------
export const P = (g: Game, id: number): Position => g.pos[id];
export const allForces = (g: Game): Force[] => Object.values(g.forces);
export const allChars = (g: Game): Character[] => Object.values(g.chars);
export const forcesAt = (g: Game, x: number, y: number) => allForces(g).filter(f => f.x === x && f.y === y);
export const siteAt = (g: Game, x: number, y: number) => allForces(g).find(f => f.x === x && f.y === y && f.type !== 'field');
export const locAt = (g: Game, x: number, y: number) => allForces(g).find(f => f.x === x && f.y === y && f.type === 'location');
export const charsIn = (g: Game, fid: number) => allChars(g).filter(c => c.force === fid && c.state === 'ok');
export const captivesIn = (g: Game, fid: number) => allChars(g).filter(c => c.force === fid && c.state === 'captive');
export const commander = (g: Game, f: Force) => allChars(g).find(c => c.force === f.id && c.state === 'ok' && c.slot === 9);
export const soldiers = (f: Force) => f.slots.reduce((s, t) => s + (t ? t.n : 0), 0);
export const ownForces = (g: Game, pos: number) => allForces(g).filter(f => f.pos === pos);
export const ownLocs = (g: Game, pos: number) => allForces(g).filter(f => f.pos === pos && f.type === 'location');
export const ownChars = (g: Game, pos: number) => allChars(g).filter(c => c.pos === pos && c.state !== 'dead');

export function stat(c: Character, key: string): number {
  let v = key === 'cmb' ? c.cmb : key === 'tac' ? c.tac : key === 'inf' ? c.inf : (c.skills as any)[key] || 0;
  v += c.mods[key] || 0;
  for (const it of c.gear) v += ITEMS[it]?.mods[key] || 0;
  return v;
}
export const charStr = (c: Character) => stat(c, 'cmb') * 12 * (1 - c.wounds / 150);
export const tough = (c: Character) => 3 + stat(c, 'cmb') * 0.5 + stat(c, 'tough');
export const troopCF = (t: Troop) => TROOPS[t.kind].cf + RACES[t.race].cf + t.lvl * 1.2;
export const troopStr = (t: Troop) => t.n * troopCF(t) * (t.morale / 100);
export function forceStr(g: Game, f: Force): number {
  let s = 0;
  for (const t of f.slots) if (t) s += troopStr(t);
  for (const c of charsIn(g, f.id)) s += charStr(c);
  return s;
}
export const defStr = (g: Game, f: Force) => forceStr(g, f) * (f.loc ? 1 + 0.3 * Math.max(0, f.loc.walls - f.loc.breach) : 1);

export const fac = (g: Game, pos: number) => g.pos[pos].faction;
export const friendly = (g: Game, a: number, b: number) => a === b || (fac(g, a) > 0 && fac(g, a) === fac(g, b));
export const warKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
export function hostile(g: Game, a: number, b: number): boolean {
  if (friendly(g, a, b)) return false;
  if (a === WILD || b === WILD) return true;
  if (a === FREE || b === FREE) return false;
  const fa = fac(g, a), fb = fac(g, b);
  if (fa === 5 || fb === 5) return true;
  return !!g.war[warKey(fa, fb)];
}

export const add = (s: Record<string, number>, k: string, n: number) => { s[k] = Math.max(0, Math.round(((s[k] || 0) + n) * 100) / 100); if (!s[k]) delete s[k]; };
export const stockWeight = (f: Force) => Object.entries(f.stock).reduce((s, [k, n]) => s + (k === 'horses' ? 0 : n), 0) + Object.values(f.wares).reduce((s, n) => s + n, 0);
/** What a force can carry before it slows down. A party that rides without soldiers leads a pack horse for each of its people. */
export const capacity = (g: Game, f: Force) => f.type !== 'field' ? Infinity : soldiers(f) * 4 + charsIn(g, f.id).length * (soldiers(f) ? 25 : 100) + (f.stock.horses || 0) * 12;

export function maxMP(g: Game, f: Force): number {
  const ts = f.slots.filter(Boolean) as Troop[];
  const cs = charsIn(g, f.id);
  let mp: number;
  if (ts.length) mp = ts.every(t => TROOPS[t.kind].mounted) ? 42 : 30;
  else mp = 40 + (cs.length && cs.every(c => c.gear.some(i => ITEMS[i]?.slot === 'mount')) ? 8 : 0);
  const cmd = commander(g, f);
  if (cmd && stat(cmd, 'wood') >= 4) mp += 3;
  return mp;
}
/** The movement points a force really has this month: half of them if it carries too much. */
export const pace = (g: Game, f: Force) => maxMP(g, f) * (stockWeight(f) > capacity(g, f) ? 0.5 : 1);

export function forceKind(f: Force): string {
  if (f.type === 'location') return LOCKIND[f.loc!.kind].name;
  if (f.type === 'lair') return f.lair!.ruin ? 'Ruin' : 'Lair';
  return soldiers(f) > 0 ? 'Legion' : 'Party';
}

// ---------- ids / constructors ----------
export function newForce(g: Game, init: Partial<Force> & { name: string; pos: number; x: number; y: number; type: Force['type'] }): Force {
  const f: Force = {
    id: g.nextId++, slots: [null, null, null, null, null, null, null, null], stock: {}, wares: {}, mp: 0, retreat: 40,
    enc: { resp: 'ignore', max: 100 }, mil: '', mode: 'march', moved: false, milDone: false, ...init,
  } as Force;
  g.forces[f.id] = f;
  return f;
}
export function newChar(g: Game, init: Partial<Character> & { name: string; pos: number; force: number }): Character {
  const c: Character = {
    id: g.nextId++, race: 'marchfolk', main: false, cmb: 3, tac: 2, inf: 3, skills: {}, xp: {}, mods: {}, wounds: 0, state: 'ok', slot: 0, acts: 2,
    mana: 0, favour: 0, spells: [], battleSpell: '', gear: [], renown: 0, titles: [], feats: {}, role: 'Retainer', fee: 0, ...init,
  } as Character;
  c.mana = stat(c, 'arcana') * 2; c.favour = stat(c, 'faith') * 2;
  g.chars[c.id] = c;
  return c;
}
export const tag = (x: Force | Character) => ('cmb' in x ? `C${x.id}` : `F${x.id}`);
export const fname = (f: Force) => `${f.name} (F${f.id})`;
export const cname = (c: Character) => `${c.name} (C${c.id})`;
export const pname = (g: Game, pos: number) => g.pos[pos].name;

// ---------- report ----------
const TITLES: Record<string, string> = {
  reckoning: 'The reckoning of the year', contests: 'Contests', overview: 'The state of your position', chars: 'Your characters', forces: 'Forces in the field', battles: 'Battles',
  holdings: 'Holdings and production', sightings: 'Sightings', tidings: 'Tidings of the Realm', deeds: 'Deeds and renown', council: 'The faction council', orders: 'Orders that failed',
};
export const SECTION_ORDER = ['reckoning', 'overview', 'orders', 'battles', 'chars', 'forces', 'holdings', 'sightings', 'contests', 'council', 'deeds', 'tidings'];
function section(r: Report, id: string): Section {
  let s = r.sections.find(s => s.id === id);
  if (!s) { s = { id, title: TITLES[id] || id, entries: [] }; r.sections.push(s); }
  return s;
}
/** The houses played by people. */
export const humans = (g: Game) => g.pos.filter(p => p.kind === 'player');
export function sayE(g: Game, pos: number, sec: string, e: Entry) {
  const r = g.cur?.[pos]; if (!r) return;
  const n = section(r, sec).entries.push(e);
  // what is told of somebody right after they have thrown is what came of the throw
  const thrown = sec === 'chars' && e.k === 'p' && e.ref ? r.rolls?.[r.rolls.length - 1] : undefined; if (thrown && thrown.line === undefined && e.k === 'p' && e.ref === `C${thrown.ref}`) thrown.line = n - 1;
}
export function say(g: Game, pos: number, sec: string, t: string, tone?: 'good' | 'bad' | 'info', ref?: string) {
  sayE(g, pos, sec, { k: 'p', t, tone, ref });
}
export function tide(g: Game, t: string) { if (g.cur) for (const r of Object.values(g.cur)) section(r, 'tidings').entries.push({ k: 'p', t }); }
/** News that only travels so far: in a living world, houses with nothing within `r` provinces of the place do not hear it. */
export function tideNear(g: Game, x: number, y: number, r: number, t: string) {
  if (!g.cur) return;
  if (!g.world || r <= 0) return tide(g, t);
  for (const id of Object.keys(g.cur)) if (allForces(g).some(f => f.pos === +id && dist(f.x, f.y, x, y) <= r)) section(g.cur[+id], 'tidings').entries.push({ k: 'p', t });
}
export const deedLimit = (g: Game, d: { limit: number }) => d.limit * (g.world ? Math.max(1, Math.ceil(g.world.regions.length / 3)) : 1);
/** Notes something that happened on the map for one house's playback of the month. */
export function ev(g: Game, pos: number, e: import('./types').Ev) { const r = g.cur?.[pos]; if (r) (r.events ||= []).push(e); }
/** A count kept for the house as a whole: lairs cleared, foes slain, crowns earned in trade. Contests and the reckoning read these. */
export function tally(g: Game, pos: number, k: string, n = 1) { const p = g.pos[pos]; if (p && pos > 1) p.feats[k] = (p.feats[k] || 0) + n; }

export function oddsWord(p: number): string {
  return p <= 5 ? 'all but hopeless' : p < 20 ? 'a faint hope' : p < 35 ? 'unlikely' : p < 50 ? 'uncertain' : p < 65 ? 'a fair chance' : p < 80 ? 'likely' : p < 95 ? 'well in hand' : 'all but certain';
}
/** What the twenty-sided die must show for a chance in a hundred. Twenty always does it, and one never. */
export const needOf = (chance: number) => clamp(21 - Math.round(chance / 5), 2, 20);
/** One throw of the die for one of the house's people. It is kept in the month's report, so that the table can roll it again. */
export function throwDie(g: Game, c: Character, chance: number, what: string): Roll {
  const need = needOf(chance), d = 20 - Math.floor(rnd(g) * 20), f = g.forces[c.force];
  const r: Roll = { who: c.name, ref: c.id, what, need, d, ok: d >= need, x: f?.x ?? -1, y: f?.y ?? -1 }, book = g.cur?.[c.pos];
  if (book) (book.rolls ||= []).push(r);
  return r;
}
export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
export function approx(g: Game, n: number): number {
  if (n <= 0) return 0;
  const v = n * (0.85 + rnd(g) * 0.3);
  const m = v < 50 ? 5 : v < 300 ? 10 : 50;
  return Math.max(m, Math.round(v / m) * m);
}

// ---------- sighting ----------
export function seenOf(g: Game, f: Force, exact = false): Seen {
  const n = soldiers(f);
  let kind = forceKind(f), detail: string | undefined;
  if (f.type === 'lair') kind = MONSTERS[f.lair!.monster].lair;
  if (exact) detail = f.slots.map((t, i) => t ? `slot ${i + 1}: ${t.n} ${TROOPS[t.kind].name} (level ${t.lvl})` : '').filter(Boolean).join('; ');
  return { turn: g.turn, x: f.x, y: f.y, name: f.name, type: f.type, pos: f.pos, size: exact ? n : approx(g, n), kind, detail };
}
export function reveal(g: Game, pos: number, x: number, y: number, r: number, lairR = 0) {
  const p = g.pos[pos];
  if (p.kind === 'free' || p.kind === 'wild') return;
  for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) if (inb(g, xx, yy) && !g.map[yy * g.w + xx].v) p.explored[yy * g.w + xx] = 1;
  for (const f of allForces(g)) {
    const d = dist(f.x, f.y, x, y);
    if (d > r || f.pos === pos) continue;
    if (f.type === 'lair' && d > lairR && !p.seen[f.id]) continue;
    if (f.type === 'field' && f.mode === 'veil') continue;
    if (f.type === 'field' && f.mode === 'stealth' && d > 0 && rnd(g) < 0.6) continue;
    const old = p.seen[f.id];
    const s = seenOf(g, f, friendly(g, pos, f.pos));
    if (old?.detail && old.turn >= g.turn - 1 && !s.detail) { s.detail = old.detail; s.size = old.size; }
    if (f.type === 'lair' && !old) say(g, pos, 'sightings', `Your scouts found a ${s.kind.toLowerCase()} at ${coord(f.x, f.y)}: ${f.name}.`, 'info');
    p.seen[f.id] = s;
  }
}

export function renown(g: Game, c: Character | null, pos: number, n: number) {
  if (c) c.renown += n;
  if (g.pos[pos]) g.pos[pos].renown += n;
}
export function feat(c: Character, k: string, n = 1) { c.feats[k] = (c.feats[k] || 0) + n; }

/** Moves a character out of harm's way to its owner's home, or kills it if there is none. */
export function flee(g: Game, c: Character) {
  const p = g.pos[c.pos];
  const home = g.forces[p.home] && g.forces[p.home].pos === c.pos ? g.forces[p.home] : ownLocs(g, c.pos)[0] || ownForces(g, c.pos).find(f => f.id !== c.force);
  c.slot = 0;
  if (home) { c.force = home.id; c.state = 'ok'; }
  else if (p.arch === 'hero' && p.alive) {
    // A band with no hall of its own falls back on the nearest free hearth.
    const old = g.forces[c.force];
    const at = old ? [old.x, old.y] : [0, 0];
    const inn = allForces(g).filter(f => f.type === 'location' && f.pos === FREE).sort((a, b) => dist(a.x, a.y, at[0], at[1]) - dist(b.x, b.y, at[0], at[1]))[0];
    if (!inn) { c.state = 'dead'; return; }
    const band = allForces(g).find(f => f.pos === c.pos && f.type === 'field' && f.x === inn.x && f.y === inn.y && f.id !== c.force) || newForce(g, { name: `${p.name.replace('House ', '')}'s band`, pos: c.pos, x: inn.x, y: inn.y, type: 'field' });
    c.force = band.id; c.state = 'ok'; c.wounds = Math.max(c.wounds, 60);
  }
  else { c.state = 'dead'; }
}
export function removeForce(g: Game, f: Force) {
  for (const c of allChars(g)) if (c.force === f.id && c.state !== 'dead') flee(g, c);
  delete g.forces[f.id];
  for (const l of allForces(g)) if (l.loc && l.loc.siege === f.id) l.loc.siege = 0;
}
