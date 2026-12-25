import {
  DIRS, FREE, GOODS, GUILDS, RACES, SPECS, STATNAME, TROOPS, WILD, aiOrders, charsIn, defStr, describe, findPath, forceStr, forcesAt, friendly, hostile, locAt, maxMP, moveCost, ownChars, ownForces, soldiers, stat, stockWeight, capacity,
  type Character, type Force, type Game, type Order, type Position,
} from '../engine';

// The council: what the house's own people would do this month, offered as advice. The same hand that
// writes a steward-run house's orders writes these, so the advice is always something the rules allow.

/** Orders that stand once per sponsor: giving a second one replaces the first. */
const ONCE = new Set(['P1', 'P2', 'P3', 'B1', 'B2', 'B8', 'B9', 'B11', 'B17', 'V1', 'E1', 'E4']);
/** Orders that start a fight or risk one. The council proposes them; it never gives them on its own. */
export const BOLD = new Set(['M1', 'M2', 'M3', 'M4', 'M9', 'C11', 'C12', 'C13', 'C14', 'C15', 'C23']);

export const actsOf = (c: Character) => (c.state === 'ok' ? (c.main ? 3 : 2) : 0);
export const plannedActs = (P: Position, c: Character, but?: number | null) => P.orders.filter(o => o.who === c.id && o.uid !== but && SPECS[o.code]?.acts).reduce((s, o) => s + (SPECS[o.code].acts || 0), 0);
export const ordersOf = (P: Position, who: number) => P.orders.filter(o => o.who === who);
export const milOf = (P: Position, who: number) => P.orders.find(o => o.who === who && SPECS[o.code]?.phase === 'mil');
export const marchOf = (P: Position, who: number) => P.orders.find(o => o.who === who && o.code === 'V1');
const nextUid = (P: Position) => P.orders.reduce((m, x) => Math.max(m, x.uid), 0) + 1;

/** Which order already on the desk a new one would take the place of. */
export function rival(P: Position, o: Order): Order | undefined {
  const s = SPECS[o.code]; if (!s) return undefined;
  if (s.phase === 'mil') return milOf(P, o.who);
  if (ONCE.has(o.code)) return P.orders.find(x => x.who === o.who && x.code === o.code);
  if (o.code === 'B12') return P.orders.find(x => x.code === 'B12' && String(x.p.faction) === String(o.p.faction));
  return undefined;
}
/** Puts an order on the desk, in the place of the one it supersedes if there is one. Returns its uid. */
export function place(P: Position, o: Order): number {
  const old = rival(P, o);
  if (old) { const i = P.orders.indexOf(old); P.orders[i] = { ...o, uid: old.uid }; return old.uid; }
  const uid = nextUid(P); P.orders.push({ ...o, uid }); return uid;
}

/** Where a route ends, walking it from a force. */
export function endOf(f: { x: number; y: number }, path: string): [number, number] {
  let x = f.x, y = f.y;
  for (const ch of path) { const k = +ch - 1; if (!(k >= 0 && k < 8)) break; x += DIRS[k][0]; y += DIRS[k][1]; }
  return [x, y];
}

/** Every province a force can reach this month, with what it costs to get there. */
export function reachOf(g: Game, f: Force, explored: number[], mult = 1): Map<number, number> {
  const out = new Map<number, number>(), budget = maxMP(g, f) * mult * (stockWeight(f) > capacity(g, f) ? 0.5 : 1);
  const open: [number, number][] = [[f.y * g.w + f.x, 0]]; out.set(f.y * g.w + f.x, 0);
  while (open.length) {
    open.sort((a, b) => a[1] - b[1]);
    const [u, d] = open.shift()!; if (d > (out.get(u) ?? Infinity)) continue;
    const ux = u % g.w, uy = (u / g.w) | 0;
    for (const [dx, dy] of DIRS) {
      const vx = ux + dx, vy = uy + dy; if (vx < 0 || vy < 0 || vx >= g.w || vy >= g.h) continue;
      const v = vy * g.w + vx; if (!explored[v]) continue;
      const c = d + moveCost(g, ux, uy, vx, vy);
      if (c <= budget + 0.01 && c < (out.get(v) ?? Infinity)) { out.set(v, c); open.push([v, c]); }
    }
  }
  return out;
}

// ---------- advice ----------
export interface Advice {
  key: string;
  /** The holding, force, or character the advice is for; the force for a march and what follows it. */
  unit: number; unitName: string; unitKind: 'holding' | 'force' | 'char' | 'house';
  title: string; why: string; orders: Order[];
  /** A venture the player should choose with open eyes. */
  bold: boolean;
}

/** How one force stands to another, in words. */
export const weigh = (mine: number, theirs: number) => (mine >= theirs * 1.6 ? 'clearly the stronger' : mine >= theirs * 1.2 ? 'the stronger, though not by much' : mine >= theirs * 0.85 ? 'about even' : 'the weaker');
/** What lies at the end of a road, and whether your force could take it. */
const standing = (g: Game, f: Force, t: Force) => (t.pos === f.pos ? '' : friendly(g, f.pos, t.pos) ? ', of your own faction' : hostile(g, f.pos, t.pos) ? ', with whom you are at war' : ', with whom you are at peace');
const goalLine = (g: Game, f: Force, t: Force) => `${t.name} ${t.type === 'lair' ? 'is a lair with a hoard in it' : t.pos === WILD || t.pos === FREE || !g.pos[t.pos] ? 'answers to no house' : `belongs to ${g.pos[t.pos].name}${standing(g, f, t)}`}, and your force is ${weigh(forceStr(g, f), t.type === 'location' ? defStr(g, t) : forceStr(g, t))}.`;
const good = (k: string) => (GOODS[k]?.name || k).toLowerCase();
export function titleOf(g: Game, o: Order): [string, string] {
  const c = g.chars[o.who], f = g.forces[o.who] || (c && g.forces[c.force]), at = f && locAt(g, f.x, f.y), t = g.forces[+o.p.target], p = o.p;
  switch (o.code) {
    case 'P1': return [`Set the people of ${f?.name} to work`, 'Enough farmers to feed every mouth, and the rest spread over the trades this land allows.'];
    case 'E1': return [`Raise the walls of ${f?.name}`, 'The stone is in the store. Each level of wall adds three tenths to the garrison’s defence.'];
    case 'E2': return [`Found a ${GUILDS[p.kind]?.name.toLowerCase()} in ${f?.name}`, GUILDS[p.kind]?.desc || ''];
    case 'K2': return [`Sell ${p.n} ${good(p.good)} at the market of ${f?.name}`, 'The store holds more than the holding can use.'];
    case 'B2': return [`Make ${c?.name} steward of ${at?.name}`, 'A steward raises what the holding makes and keeps unrest down.'];
    case 'C2': return [`${c?.name} musters ${TROOPS[p.kind]?.name.toLowerCase()} at ${at?.name}`, 'Your house keeps fewer soldiers than its people can bear.'];
    case 'B4': return [`Send soldiers from ${f?.name} to ${g.forces[+p.to]?.name}`, 'The garrison can spare them and the field force needs them.'];
    case 'B5': return [`Send ${good(p.good)} from ${f?.name} to ${g.forces[+p.to]?.name}`, 'The force is short of food for the road.'];
    case 'C18': return [`${c?.name} rests and heals`, `Wounds stand at ${Math.round(c?.wounds || 0)} in a hundred.`];
    case 'C5': return [`${c?.name} prays at the shrine`, 'Favour is what prayers are paid in.'];
    case 'C4': return [`${c?.name} pays for public works in ${at?.name}`, 'Prosperity multiplies everything the holding makes.'];
    case 'C1': return [`${c?.name} studies ${STATNAME[p.what]}`, 'Nothing presses, and study makes every later month easier.'];
    case 'C3': return [`${c?.name} drills the soldiers`, 'Drilled soldiers stand where raw ones run.'];
    case 'C17': return [`${c?.name} claims a deed`, 'The deed is earned, and only so many can be entered in the rolls.'];
    case 'C22': return [`${c?.name} asks after a bounty`, 'The elders pay for a lair cleared.'];
    case 'M7': return [`${f?.name} makes a training camp`, 'There is no enemy in reach worth the march.'];
    case 'M8': return [`${f?.name} forages`, 'The baggage holds less than a month of food.'];
    case 'M12': return [`${f?.name} takes service here`, 'A month’s pay, and the band eats at the settlement’s table.'];
    case 'M1': return [`${f?.name} storms ${t?.name}`, 'The council judges the garrison weaker than your force.'];
    case 'M2': return [`${f?.name} sacks ${t?.name}`, 'The council judges the garrison weaker than your force.'];
    case 'M3': return [`${f?.name} attacks ${t?.name}`, 'An enemy force in reach, and weaker than yours.'];
    case 'M4': return [`${f?.name} goes in after ${t?.name}`, 'A lair your people can clear, with a hoard in it.'];
    case 'M9': return [`${f?.name} besieges ${t?.name}`, 'Too strong to storm, but a siege will wear it down.'];
    case 'V1': {
      const e = f ? endOf(f, String(p.path || '')) : [0, 0], L = locAt(g, e[0], e[1]) || forcesAt(g, e[0], e[1]).find(x => x.type === 'lair');
      if (L || !f) return [`${f?.name} marches to ${L?.name}`, L && L.pos === f?.pos ? 'Home, to rest and refit.' : L && f ? goalLine(g, f, L) : ''];
      // the road leads on past this month: it is named after the place it is the way to: home, a lair, or a holding that is no friend's
      const P = g.pos[f.pos], away = (x: Force, at: number[]) => Math.max(Math.abs(x.x - at[0]), Math.abs(x.y - at[1]));
      const ends = Object.values(g.forces).filter(x => (x.type === 'lair' || (x.type === 'location' && (x.pos === f.pos || !friendly(g, f.pos, x.pos)))) && x.x >= 0 && P.explored[x.y * g.w + x.x] && away(x, e) < away(x, [f.x, f.y])).sort((a, b) => away(a, e) - away(b, e));
      const goal = ends.slice(0, 8).find(x => findPath(g, f.x, f.y, x.x, x.y)?.path.startsWith(String(p.path || ''))) || ends[0];
      return [`${f.name} marches ${goal ? `towards ${goal.name}` : `${String(p.path || '').length} provinces`}`, goal && goal.pos === f.pos ? 'The way home, to rest and refit.' : goal ? `The first leg of the road. ${goalLine(g, f, goal)}` : 'The first leg of the road.'];
    }
  }
  const s = SPECS[o.code], d = describe(g, o);
  return [`${s?.name}${d ? `: ${d}` : ''}`, ''];
}

/** What the council would have the house do this month, less what is already on the desk. */
export function counsel(g: Game, P: Position): Advice[] {
  let raw: Order[] = [];
  try { raw = aiOrders(g, P); } catch { return []; }
  const out: Advice[] = [], left = new Map<number, number>();
  for (const c of ownChars(g, P.id)) left.set(c.id, actsOf(c) - plannedActs(P, c));
  const unitOf = (o: Order): [number, string, Advice['unitKind']] => {
    const c = g.chars[o.who], f = g.forces[o.who];
    if (c) return [c.id, c.name, 'char'];
    if (f) return [f.id, f.name, f.type === 'location' ? 'holding' : 'force'];
    return [0, P.name, 'house'];
  };
  for (let i = 0; i < raw.length; i++) {
    const o = raw[i], s = SPECS[o.code]; if (!s || o.code === 'P2') continue;
    if (s.acts) { const n = left.get(o.who) ?? 0; if (n < s.acts) continue; }
    if (P.orders.some(x => x.who === o.who && x.code === o.code)) continue;
    if (s.phase === 'mil' && milOf(P, o.who)) continue;
    const [unit, unitName, unitKind] = unitOf(o), [title, why] = titleOf(g, o);
    const adv: Advice = { key: `${o.code}:${o.who}:${i}`, unit, unitName, unitKind, title, why, orders: [{ ...o, uid: 0 }], bold: BOLD.has(o.code) };
    if (s.acts) left.set(o.who, (left.get(o.who) ?? 0) - s.acts);
    // a march and the blow at the end of it are one piece of advice
    if (o.code === 'V1') {
      const nx = raw[i + 1];
      if (nx && nx.who === o.who && SPECS[nx.code]?.phase === 'mil' && !milOf(P, o.who)) { adv.orders.push({ ...nx, uid: 0 }); adv.bold = BOLD.has(nx.code); adv.title = titleOf(g, nx)[0].replace(/^(\S.*?) (storms|sacks|attacks|goes in after|besieges) /, `$1 marches and $2 `); adv.why = titleOf(g, nx)[1]; i++; }
      else { const f = g.forces[o.who], e = f ? endOf(f, String(o.p.path || '')) : null, L = e && locAt(g, e[0], e[1]); if (!(L && L.pos === P.id)) adv.bold = true; }
    }
    out.push(adv);
  }
  return out;
}
/** Takes a piece of advice: its orders go on the desk. */
export function follow(P: Position, a: Advice) { for (const o of a.orders) place(P, { ...o, p: { ...o.p } }); }
/** The advice the council may act on by itself: nothing that starts a fight. */
export const quiet = (list: Advice[]) => list.filter(a => !a.bold);

// ---------- who still waits for orders, and what needs the player's eye ----------
export interface Idle { id: number; name: string; kind: 'char' | 'force'; note: string }
export function idle(g: Game, P: Position): Idle[] {
  const out: Idle[] = [];
  for (const f of ownForces(g, P.id)) if (f.type === 'field' && !marchOf(P, f.id) && !milOf(P, f.id)) out.push({ id: f.id, name: f.name, kind: 'force', note: soldiers(f) ? `${soldiers(f)} soldiers, no orders` : 'no orders' });
  for (const c of ownChars(g, P.id)) { const n = actsOf(c) - plannedActs(P, c); if (c.state === 'ok' && n > 0) out.push({ id: c.id, name: c.name, kind: 'char', note: `${n} ${n === 1 ? 'action' : 'actions'} free` }); }
  return out;
}
export interface Alarm { unit: number; text: string; tone: 'bad' | 'info' }
export function alarms(g: Game, P: Position): Alarm[] {
  const out: Alarm[] = [];
  for (const f of ownForces(g, P.id)) {
    const L = f.loc;
    if (L) {
      const mouths = L.pop + soldiers(f);
      if (L.siege) out.push({ unit: f.id, text: `${f.name} is under siege.`, tone: 'bad' });
      if ((f.stock.food || 0) < mouths * 0.8) out.push({ unit: f.id, text: `${f.name} has less than a month of food in store.`, tone: 'bad' });
      if (L.unrest >= 40) out.push({ unit: f.id, text: `Unrest in ${f.name} stands at ${Math.round(L.unrest)}. Past sixty a holding may rise against you.`, tone: 'bad' });
      if (!g.chars[L.steward] || g.chars[L.steward].force !== f.id) out.push({ unit: f.id, text: `${f.name} has no steward.`, tone: 'info' });
    } else if (f.type === 'field') {
      const n = soldiers(f);
      if (n && (f.stock.food || 0) < n) out.push({ unit: f.id, text: `${f.name} carries less than a month of food.`, tone: 'bad' });
      if (stockWeight(f) > capacity(g, f)) out.push({ unit: f.id, text: `${f.name} is overburdened and will march at half pace.`, tone: 'bad' });
    }
  }
  for (const c of ownChars(g, P.id)) {
    if (c.state === 'captive') out.push({ unit: c.id, text: `${c.name} is held captive.`, tone: 'bad' });
    else if (c.wounds >= 50) out.push({ unit: c.id, text: `${c.name} is badly wounded.`, tone: 'bad' });
  }
  if (P.crowns < 100 && P.income < 0) out.push({ unit: 0, text: 'The treasury is nearly empty and the month ran at a loss.', tone: 'bad' });
  return out;
}

/** What stands in a province that a force of the house could act against, and how. */
export interface Target { code: string; label: string; target: number; bold: boolean }
export function targetsAt(g: Game, P: Position, f: Force, x: number, y: number): Target[] {
  const out: Target[] = [], party = soldiers(f) === 0;
  for (const t of forcesAt(g, x, y)) {
    if (t.id === f.id || t.pos === P.id) continue;
    const foe = hostile(g, P.id, t.pos), free = t.pos === 0;
    if (t.type === 'location' && (foe || free || t.pos > 1)) {
      if (!(g.pos[t.pos].faction === P.faction && t.pos > 0)) {
        if (P.arch !== 'hero') out.push({ code: 'M1', label: `Storm ${t.name}`, target: t.id, bold: true });
        out.push({ code: 'M2', label: `Sack ${t.name}`, target: t.id, bold: true });
        if (!party) out.push({ code: 'M9', label: `Besiege ${t.name}`, target: t.id, bold: true });
      }
    } else if (t.type === 'lair') out.push({ code: 'M4', label: `Go in after ${t.name}`, target: t.id, bold: true });
    else if (t.type === 'field' && g.pos[t.pos].faction !== P.faction) out.push({ code: 'M3', label: `Attack ${t.name}`, target: t.id, bold: true });
  }
  return out;
}
/** Plots a march for a force to a province and puts it on the desk. Returns false when no road leads there. */
export function plotMarch(g: Game, P: Position, f: Force, x: number, y: number, extend = false): boolean {
  const old = extend ? marchOf(P, f.id) : undefined, base = old ? String(old.p.path || '') : '', from = old ? endOf(f, base) : [f.x, f.y];
  if (from[0] === x && from[1] === y) return false;
  const r = findPath(g, from[0], from[1], x, y, P.explored); if (!r) return false;
  place(P, { uid: 0, code: 'V1', who: f.id, p: { path: (base + r.path).slice(0, 60), mode: old?.p.mode || 'march' } });
  return true;
}
export const heroesIn = (g: Game, P: Position, f: Force) => charsIn(g, f.id).filter(c => c.pos === P.id);

/** Whether the council fills in what was left open when the orders are sealed. Kept for this browser. */
const AUTO = 'lewilyn-council';
export const councilAuto = {
  get: () => { try { return localStorage.getItem(AUTO) !== '0'; } catch { return true; } },
  set: (v: boolean) => { try { localStorage.setItem(AUTO, v ? '1' : '0'); } catch { /* no storage here */ } },
};
/** What the player has already looked at, so the first month's list can tick it off. Kept for this browser. */
const SEEN = 'lewilyn-first';
export const firstSeen = {
  get: (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(SEEN) || '{}') || {}; } catch { return {}; } },
  mark: (k: string) => { try { const s = firstSeen.get(); if (!s[k]) { s[k] = 1; localStorage.setItem(SEEN, JSON.stringify(s)); } } catch { /* no storage here */ } },
};

/** An order's particulars in words. A deed of arms set for after a march names its target, which is not yet where the force stands. */
export function tell(g: Game, o: Order): string {
  const t = 'target' in o.p ? g.forces[+o.p.target] : undefined;
  if (t && o.code[0] === 'M') return `${t.name}${o.p.when === 'post' ? ', after the march' : ''}`;
  if (o.code === 'C1') return STATNAME[String(o.p.what)] || describe(g, o);
  if (o.code === 'C3') { const f = g.forces[+o.p.force], s = f?.slots[+o.p.slot - 1]; if (f && s) return `${TROOPS[s.kind].name.toLowerCase()} of ${f.name}`; }
  return describe(g, o).replace(/ \([CFLP]\d+(?:, [^)]*)?\)/g, '');
}

// ---------- the four seats ----------
export type Seat = 'land' | 'host' | 'purse' | 'name';
export const SEAT_LIST: Seat[] = ['land', 'host', 'purse', 'name'];
export const SEATS: Record<Seat, { title: string; cares: string }> = {
  land: { title: 'for the land', cares: 'The people, their work, the stores, and what is built.' },
  host: { title: 'for the host', cares: 'Soldiers, walls, marches, and every fight.' },
  purse: { title: 'for the purse', cares: 'Crowns, the market, and dealings with other houses.' },
  name: { title: 'for the name', cares: 'Learning, faith, deeds, and the renown of the house.' },
};
const FIT: Record<Seat, (c: Character) => number> = {
  land: c => stat(c, 'steward') * 2 + stat(c, 'engineer') + stat(c, 'inf') * 0.3,
  host: c => stat(c, 'tac') * 2 + stat(c, 'cmb'),
  purse: c => stat(c, 'commerce') * 2 + stat(c, 'inf'),
  name: c => Math.max(stat(c, 'arcana'), stat(c, 'faith'), stat(c, 'lore')) * 2 + stat(c, 'inf') * 0.3,
};
/** Who holds each seat: the best fitted of the house's free characters, one seat each while there are enough of them. The head of the house is the one being advised and sits only when nobody else can. */
export function seatsOf(g: Game, P: Position): Record<Seat, Character | undefined> {
  const all = ownChars(g, P.id).filter(c => c.state === 'ok'), pool = all.filter(c => !c.main).length ? all.filter(c => !c.main) : all;
  const out = {} as Record<Seat, Character | undefined>, used = new Set<number>();
  const pairs = SEAT_LIST.flatMap(s => pool.map(c => ({ s, c, v: FIT[s](c) }))).sort((a, b) => b.v - a.v || a.c.id - b.c.id);
  for (const { s, c } of pairs) if (!out[s] && !used.has(c.id)) { out[s] = c; used.add(c.id); }
  for (const s of SEAT_LIST) if (!out[s]) out[s] = pool.slice().sort((a, b) => FIT[s](b) - FIT[s](a) || a.id - b.id)[0];
  return out;
}
export const first = (c: { name: string }) => c.name.split(' ')[0];

// ---------- how the people of a house talk ----------
/** How someone talks who is best at a thing: a manner for each of the attributes and skills. */
const MANNER: Record<string, string> = {
  cmb: 'a fighter first: blunt, impatient with talk, measures every plan by who has to bleed for it',
  tac: 'a commander: dry and exact, thinks in ground, supply, and what the enemy will do next',
  inf: 'a courtier: warm, watchful of how a thing will look, always asks who will be offended',
  steward: 'a keeper of granaries: careful, counts mouths and months, distrusts anything that cannot be stored',
  arcana: 'a scholar of the hidden arts: speaks in omens and odd certainties, bored by coin',
  faith: 'devout: speaks of duty and the shrine, slow to approve cruelty, quick to approve works',
  shadow: 'a quiet hand: wry, sees a knife behind every curtain, prefers what leaves no trace',
  wood: 'a ranger: laconic, speaks of roads, weather, and tracks, uneasy inside walls',
  commerce: 'a factor: weighs every crown, quotes prices, believes most quarrels can be bought off',
  engineer: 'a builder: practical, thinks in stone and seasons, wants the walls finished before anything else',
  lore: 'a chronicler: remembers how it went the last time, fond of precedent and old names',
};
/** What a person is known for, the best first. */
const bents = (c: Character) => Object.keys(STATNAME).map(k => [k, stat(c, k)] as const).sort((a, b) => b[1] - a[1]).map(x => x[0]);
export const mannerOf = (c: Character) => MANNER[bents(c)[0]] || MANNER.inf;
/** How a character would speak at the table: who they are, what they are good at, and what has happened to them. */
export function voiceOf(c: Character, taken: Set<string> = new Set()): string {
  // two at one table do not talk alike: the second is known by what they are next best at
  const ways = bents(c), top = ways.find(k => !taken.has(k)) || ways[0] || 'inf';
  taken.add(top);
  const marks = [c.wounds >= 30 ? `carries wounds (${Math.round(c.wounds)} in a hundred) and feels them` : '', c.state === 'captive' ? 'is a captive, and cannot be at the table in person' : '', c.titles.length ? `bears the title ${c.titles.join(', ')}` : '', c.feats.wins ? `has won ${c.feats.wins} ${c.feats.wins === 1 ? 'battle' : 'battles'}` : '', c.renown >= 10 ? 'is known in the Realm' : ''].filter(Boolean);
  return `${c.name}, ${RACES[c.race]?.name || c.race} ${c.role.toLowerCase()}${c.main ? ', head of the house' : ''}; ${MANNER[top] || MANNER.inf}${marks.length ? `; ${marks.join('; ')}` : ''}.`;
}
