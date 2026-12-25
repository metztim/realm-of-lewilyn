import {
  DEEDS, GUILDS, SPECS, STATNAME, TROOPS, allForces, deedLimit, defStr, dist, forceStr, forecast, forcesAt, fmt, hostile, locAt, openContests, ownChars, ownForces, soldiers, stat, stockWeight, capacity,
  type Character, type Force, type Game, type Job, type Order, type Position,
} from '../engine';
import { does, theyDo, type Role } from '../net/roles';
import { blocked, settle } from './rules';
import { BOLD, SEATS, SEAT_LIST, actsOf, counsel, first, follow, marchOf, milOf, plannedActs, seatsOf, weigh, type Advice, type Seat } from './counsel';

// The council as people with a view. Four seats speak for the four things a house lives by, each held by the
// character of the house best fitted to it. The player sets a course; the seats then offer choices for every
// decision, the one that serves the course first. Everything offered is an order the rules allow.

// ---------- the four seats ----------
// The seats and who holds them live with the council's advice, where the game server can read them too.
export { SEATS, SEAT_LIST, seatsOf, first, type Seat };

// ---------- the course of the house ----------
export type Tag = 'grow' | 'coin' | 'arms' | 'reach' | 'fame' | 'care';
export interface Course { id: string; name: string; seat: Seat; blurb: string; means: (r: Role) => string; persona: string; landed: boolean; w: Partial<Record<Tag, number>> }
export const COURSES: Course[] = [
  { id: 'tend', name: 'Tend the land', seat: 'land', landed: true, persona: 'builder', w: { grow: 3, coin: 2, reach: -3 },
    blurb: 'People, prosperity, and a full treasury first. The host keeps the walls and stays at home.',
    means: r => `${theyDo(r, 'put')} public works, stewards, the market, and guilds of trade first, and ${does(r, 'propose')} no march against anyone.` },
  { id: 'arm', name: 'Raise the host', seat: 'host', landed: true, persona: 'builder', w: { arms: 3, grow: 1 },
    blurb: 'More soldiers, better drilled, behind higher walls. Nobody is attacked yet, and nobody finds you weak.',
    means: r => `${theyDo(r, 'put')} mustering, drill, walls, and the forges first. A fight still needs your own word.` },
  { id: 'reach', name: 'Take new land', seat: 'host', landed: true, persona: 'conqueror', w: { reach: 3, arms: 2 },
    blurb: 'Win holdings, by the sword or by swaying their elders. Marches are proposed; you give the word.',
    means: r => `${theyDo(r, 'look')} for holdings your host can take or your envoys can sway, and ${does(r, 'arm')} for it. Every attack stays your call.` },
  { id: 'name', name: 'Win a name', seat: 'name', landed: false, persona: 'company', w: { fame: 3 },
    blurb: 'Deeds, lairs, learning, and contests. The house is spoken of, and its people grow.',
    means: r => `${theyDo(r, 'put')} study, deeds, bounties, lairs, and the heralds’ contests first.` },
  { id: 'purse', name: 'Fill the purse', seat: 'purse', landed: false, persona: 'hero', w: { coin: 3, fame: 1 },
    blurb: 'Bounties, paid service, and purses. A band eats what it earns.',
    means: r => `${theyDo(r, 'put')} paid service, bounties, and contests with a purse first.` },
];
/** The courses this kind of house can set: a band without a hall has no land to tend. */
export const coursesFor = (P: Position) => COURSES.filter(c => (P.arch === 'hero' ? !c.landed : c.id !== 'purse'));
export const courseOf = (P: Position, plan: Plan) => coursesFor(P).find(c => c.id === plan.course);

/** What the player has told the council: the course, and goals added from other courses. Kept for this browser, for this house in this chronicle. */
export interface Plan { course: string; goals: string[] }
// ---------- goals ----------
export interface Goal { id: string; course: string; tag: Tag; title: string; now: number; target: number; note: string; unit?: number }
const step = (n: number, steps: number[]) => steps.find(s => s > n) ?? steps[steps.length - 1];
const homeOf = (g: Game, P: Position) => (g.forces[P.home] && g.forces[P.home].pos === P.id ? g.forces[P.home] : ownForces(g, P.id).find(f => f.type === 'location'));
const known = (g: Game, P: Position, f: Force) => f.x >= 0 && !!P.explored[f.y * g.w + f.x];
/** Every goal a house could set itself, with where it stands. */
export function goalsOf(g: Game, P: Position): Goal[] {
  const out: Goal[] = [], home = homeOf(g, P), forces = ownForces(g, P.id), locs = forces.filter(f => f.type === 'location'), fields = forces.filter(f => f.type === 'field');
  const chars = ownChars(g, P.id), men = forces.reduce((s, f) => s + soldiers(f), 0), people = locs.reduce((s, f) => s + f.loc!.pop, 0);
  const host = fields.slice().sort((a, b) => forceStr(g, b) - forceStr(g, a))[0];
  if (home?.loc) {
    const L = home.loc, pr = Math.round(L.prosperity), withSt = locs.filter(f => g.chars[f.loc!.steward]?.force === f.id).length;
    out.push({ id: 'prosper', course: 'tend', tag: 'grow', title: `Prosperity of ${home.name}`, now: pr, target: Math.min(200, (Math.floor(pr / 25) + 1) * 25), unit: home.id, note: 'Public works raise it, and prosperity multiplies everything the holding makes.' });
    out.push({ id: 'stewards', course: 'tend', tag: 'grow', title: locs.length === 1 ? `A steward in ${home.name}` : 'A steward in every holding', now: withSt, target: locs.length, unit: locs.find(f => g.chars[f.loc!.steward]?.force !== f.id)?.id ?? home.id, note: 'A steward raises what a holding makes and keeps unrest down.' });
    out.push({ id: 'treasury', course: 'tend', tag: 'coin', title: 'Crowns in the treasury', now: Math.round(P.crowns), target: step(P.crowns, [1000, 2500, 5000, 10000, 25000, 50000, 100000]), note: 'Craftsmen, the market, and taxes fill it. Soldiers and works empty it.' });
    out.push({ id: 'soldiers', course: 'arm', tag: 'arms', title: 'Soldiers under arms', now: men, target: Math.max(100, Math.ceil(Math.max(men + 1, people * 0.11) / 50) * 50), note: 'A character musters them at a holding: 20 an action, and 15 more for each point of Tactics.' });
    if (L.walls < 5) out.push({ id: 'walls', course: 'arm', tag: 'arms', title: `The walls of ${home.name}`, now: L.walls, target: L.walls + 1, unit: home.id, note: `The next level takes ${60 * (L.walls + 1)} stone at once (${fmt(home.stock.stone || 0)} in store) and the labourers’ time.` });
    const troops = forces.flatMap(f => f.slots.filter(t => t && !TROOPS[t.kind].monster)), drilled = troops.filter(t => t!.lvl >= 2).length;
    if (troops.length) out.push({ id: 'drill', course: 'arm', tag: 'arms', title: 'Companies drilled to level 2', now: drilled, target: troops.length, unit: host?.id, note: 'A training camp drills a whole force. A character drills one company an action.' });
    const prey = allForces(g).filter(f => f.type === 'location' && f.pos === 0 && known(g, P, f)).sort((a, b) => dist(a.x, a.y, home.x, home.y) - dist(b.x, b.y, home.x, home.y))[0];
    out.push({ id: 'holdings', course: 'reach', tag: 'reach', title: 'Holdings under your banner', now: locs.length, target: locs.length + 1, unit: host?.id,
      note: prey ? `The nearest free holding you know of is ${prey.name}, ${dist(prey.x, prey.y, home.x, home.y)} provinces from ${home.name}.${host && soldiers(host) ? ` ${host.name} is ${weigh(forceStr(g, host), defStr(g, prey))} against its garrison.` : ''}` : 'No free holding lies in the land your house has mapped. Send a force to explore.' });
    if (host) out.push({ id: 'fieldhost', course: 'reach', tag: 'arms', title: `Soldiers in ${host.name}`, now: soldiers(host), target: Math.max(150, Math.ceil((soldiers(host) + 1) / 100) * 100), unit: host.id, note: 'A garrison behind walls counts for more than its numbers. Bring half again its strength.' });
  }
  out.push({ id: 'renown', course: 'name', tag: 'fame', title: 'Renown of the house', now: P.renown, target: step(P.renown, [10, 25, 50, 100, 200, 400, 800]), note: 'Deeds, victories, cleared lairs, and contests are entered in the rolls.' });
  const titles = chars.reduce((s, c) => s + c.titles.length, 0);
  out.push({ id: 'deeds', course: 'name', tag: 'fame', title: 'Deeds in the rolls', now: titles, target: titles + 1, note: 'The Almanac lists every deed and its terms. A character claims it with one action once the terms are met.' });
  if (P.arch === 'hero') out.push({ id: 'keep', course: 'purse', tag: 'coin', title: 'Crowns in the purse', now: Math.round(P.crowns), target: step(P.crowns, [1000, 2500, 5000, 10000, 25000]), note: 'Bounties, paid service, and purses fill it.' });
  return out;
}
/** The goals the house pursues: those of its course, and any the player added. */
export const pursued = (g: Game, P: Position, plan: Plan) => goalsOf(g, P).filter(x => x.course === plan.course || plan.goals.includes(x.id));

// ---------- what each order is about ----------
const SEAT_OF = (code: string): Seat => {
  if (/^(M12|M11|M8)$/.test(code)) return code === 'M12' ? 'purse' : 'land';
  if (/^(M4|M6)$/.test(code)) return 'name';
  if (/^(M|V)/.test(code) || /^(C2|C3|E1|B1|B3|B4|B6|B8|B9|B17|B18|C11|C12|C13|C15|C16)$/.test(code)) return 'host';
  if (/^P/.test(code) || /^(E2|E3|E5|C4|B2|B5)$/.test(code)) return 'land';
  if (/^K/.test(code) || /^(E4|B12|B13|B14|B15|B16|C8|C9|C10|C14)$/.test(code)) return 'purse';
  return 'name';
};
const TAGS_OF = (code: string): Tag[] => {
  if (/^(M1|M2|M3|M9|C9|C11|C12|C13|C15)$/.test(code)) return ['reach'];
  if (/^(C2|C3|E1|M5|M7|B1|B4|B8|B9)$/.test(code)) return ['arms'];
  if (/^(P1|P3|C4|B2|B5|E3|M11)$/.test(code)) return ['grow'];
  if (/^(K1|K2|K3|E4|M12|C14)$/.test(code)) return ['coin'];
  if (/^(C18|M8|C16|B16)$/.test(code)) return ['care'];
  if (/^(C1|C5|C6|C7|C17|C19|C20|C21|C22|C23|B19|B20|M4|M6|C8)$/.test(code)) return ['fame'];
  return [];
};
const STUDY_TAG = (what: string): Tag => (what === 'cmb' || what === 'tac' ? 'arms' : what === 'steward' || what === 'engineer' ? 'grow' : what === 'commerce' ? 'coin' : 'fame');
/** Deeds the heralds enter once for a whole house. */
const ONE_A_HOUSE = ['cartographer', 'threehalls', 'highwarden', 'coinmaster', 'wayfarer', 'crusader'];
const GUILD_OF: Record<string, [Seat, Tag]> = { counting: ['purse', 'coin'], college: ['land', 'grow'], shrine: ['name', 'fame'], lodge: ['name', 'fame'], hall: ['host', 'arms'], rangers: ['host', 'arms'], den: ['host', 'reach'] };

// ---------- matters and the choices in them ----------
export interface Option extends Advice { seat: Seat; tags: Tag[]; score: number; /** Part of the plan the house's own people would follow unasked. */ steady: boolean }
export interface Matter {
  key: string; unit: number; unitName: string; unitKind: Advice['unitKind'];
  /** The decision, as a question. */ ask: string;
  /** Already answered by an order on the desk. */ settled: boolean;
  /** The choices, the council's own first. */ options: Option[];
}
type Fam = 'do' | 'month' | 'work' | 'levy' | 'build' | 'market' | 'soldiers' | 'supply' | 'house';
const famOf = (code: string, kind: Advice['unitKind']): Fam => (kind === 'char' ? 'do' : kind === 'force' ? 'month' : kind === 'house' ? 'house' : code === 'P1' ? 'work' : code === 'P3' ? 'levy' : code[0] === 'E' ? 'build' : code[0] === 'K' ? 'market' : code === 'B4' ? 'soldiers' : 'supply');
const FAM_ORDER: Fam[] = ['work', 'levy', 'build', 'market', 'soldiers', 'supply', 'do', 'month', 'house'];
/** Two orders that come to the same advice: for most orders, the same order from the same sponsor. */
const sameAs = (a: Order, b: Order) => a.code === b.code && a.who === b.who && (a.code === 'C1' ? a.p.what === b.p.what : a.code === 'E2' ? a.p.kind === b.p.kind : a.code === 'B19' ? String(a.p.contest) === String(b.p.contest) : a.code === 'P1' ? JSON.stringify(a.p.alloc) === JSON.stringify(b.p.alloc) : a.code === 'P3' ? a.p.rations === b.p.rations && a.p.tax === b.p.tax : true);
/** Two orders alike in every particular but when in the month they are carried out. */
const exact = (a: Order, b: Order) => { if (a.code !== b.code || a.who !== b.who) return false; for (const k of new Set([...Object.keys(a.p), ...Object.keys(b.p)])) if (k !== 'when' && JSON.stringify(a.p[k] ?? '') !== JSON.stringify(b.p[k] ?? '')) return false; return true; };

const weightOf = (g: Game, P: Position, plan: Plan): Partial<Record<Tag, number>> => {
  const w: Partial<Record<Tag, number>> = { care: 2, ...(courseOf(P, plan)?.w || {}) };
  for (const x of goalsOf(g, P)) if (plan.goals.includes(x.id) && x.course !== plan.course) w[x.tag] = (w[x.tag] || 0) + 1.5;
  return w;
};

/** Soldiers who are sent elsewhere or dismissed are gone from their place before anybody drills them there. */
const leaves = (o: Order, x: Order) => /^B(4|18)$/.test(o.code) && x.code === 'C3' && +x.p.force === o.who && +x.p.slot === +o.p.slot;
/** Whether an order comes to nothing beside one that is given already: the one bounty, land that is being surveyed, a wanderer whom somebody else is winning over or the chest cannot pay as well, or soldiers who are leaving. */
function clash(g: Game, P: Position, x: Order): boolean {
  const others = P.orders.filter(o => o.code === x.code && o.who !== x.who), fee = (o: Order) => g.chars[+o.p.char]?.fee || 0;
  if (x.code === 'C22') return others.length > 0;
  if (x.code === 'C21') return others.some(o => g.chars[o.who]?.force === g.chars[x.who]?.force);
  if (x.code === 'C8') return others.length > 0 && (others.some(o => +o.p.char === +x.p.char) || P.crowns < others.reduce((n, o) => n + fee(o), fee(x) + 100));
  return P.orders.some(o => leaves(o, x) || leaves(x, o));
}

/** Every decision open to the house this month, each with its choices. */
export function matters(g: Game, P: Position, plan: Plan): Matter[] {
  const course = courseOf(P, plan), w = weightOf(g, P, plan), ctx = { g, P, editing: null };
  const list = new Map<string, Matter>();
  const forces = ownForces(g, P.id), chars = ownChars(g, P.id).filter(c => c.state === 'ok');
  const has = (who: number, test: (code: string) => boolean) => P.orders.some(o => o.who === who && test(o.code));
  const can = (code: string, who: number) => !!SPECS[code] && !blocked(ctx, SPECS[code], who);
  const order = (code: string, who: number, p: Record<string, any> = {}): Order => { const o = settle(g, { uid: 0, code, who, p: {} }); return { ...o, p: { ...o.p, ...p } }; };

  const matter = (unit: number, fam: Fam): Matter => {
    const key = `${fam}:${unit}`, old = list.get(key); if (old) return old;
    const c = g.chars[unit], f = g.forces[unit], name = c ? c.name : f ? f.name : P.name, kind: Advice['unitKind'] = c ? 'char' : f ? (f.type === 'location' ? 'holding' : 'force') : 'house';
    const ask = fam === 'do' ? `What should ${first(c)} do this month?` : fam === 'month' ? `What should ${name} do this month?` : fam === 'work' ? `How should the people of ${name} work?`
      : fam === 'levy' ? `What rations and taxes for ${name}?` : fam === 'build' ? `What should ${name} build next?` : fam === 'market' ? `What should ${name} sell?`
      : fam === 'soldiers' ? `Where should the soldiers of ${name} stand?` : fam === 'supply' ? `What should ${name} send out?` : 'Which contests should the house enter?';
    let settled = false;
    if (fam === 'do') settled = actsOf(c) - plannedActs(P, c) <= 0 || P.orders.some(o => o.who === unit && SPECS[o.code]?.acts && o.code !== 'C17');
    else if (fam === 'month') settled = !!marchOf(P, unit) || !!milOf(P, unit);
    else if (fam === 'work') settled = has(unit, x => x === 'P1');
    else if (fam === 'levy') settled = has(unit, x => x === 'P3');
    else if (fam === 'build') settled = has(unit, x => x[0] === 'E') || !!f?.loc?.works.length;
    else if (fam === 'market') settled = has(unit, x => x === 'K2');
    else if (fam === 'soldiers') settled = has(unit, x => x === 'B4');
    else if (fam === 'supply') settled = has(unit, x => x === 'B5');
    else settled = has(0, x => x === 'B19');
    const m: Matter = { key, unit, unitName: name, unitKind: kind, ask, settled, options: [] };
    list.set(key, m); return m;
  };
  const offer = (fam: Fam, unit: number, o: { seat?: Seat; tags?: Tag[]; title: string; why: string; orders: Order[]; base?: number; bold?: boolean; steady?: boolean }) => {
    const m = matter(unit, fam), last = o.orders[o.orders.length - 1];
    if (m.options.some(x => o.orders.every((a, i) => x.orders[i] && sameAs(a, x.orders[i])))) return;
    const tags = o.tags || TAGS_OF(last.code), bold = o.bold ?? o.orders.some(x => BOLD.has(x.code));
    const score = (o.base ?? (o.steady ? 5 : 3)) + tags.reduce((s, t) => s + (w[t] || 0), 0);
    m.options.push({ key: `${m.key}:${m.options.length}:${last.code}`, unit, unitName: m.unitName, unitKind: m.unitKind, title: o.title, why: o.why, orders: o.orders.map(x => ({ ...x, uid: 0 })), bold, seat: o.seat || SEAT_OF(last.code), tags, score, steady: !!o.steady });
  };

  // what the house's own people would do unasked, in the manner the course calls for
  const claims: Record<string, number> = {};
  for (const a of counsel(g, course && P.arch !== 'hero' ? { ...P, persona: course.persona } : P)) {
    const last = a.orders[a.orders.length - 1], code = last.code, fam = famOf(code, a.unitKind);
    // a deed has room for only so many names: the council sends no more claimants than the rolls will take
    if (code === 'C17') { const id = String(last.p.deed), d = DEEDS.find(x => x.id === id), room = d ? (ONE_A_HOUSE.includes(id) ? 1 : deedLimit(g, d) - (g.deeds[id] || []).length) : 0; claims[id] = (claims[id] || P.orders.filter(o => o.code === 'C17' && String(o.p.deed) === id).length) + 1; if (claims[id] > room) continue; }
    const tags = code === 'C1' ? [STUDY_TAG(String(last.p.what))] : code === 'E2' ? [GUILD_OF[String(last.p.kind)]?.[1] || 'grow'] : undefined;
    const seat = code === 'E2' ? GUILD_OF[String(last.p.kind)]?.[0] : undefined;
    const base = code === 'C17' ? 11 : code === 'B2' ? 10 : code === 'C18' ? 9 : 5;
    offer(fam, a.unit, { title: a.title, why: a.why, orders: a.orders, bold: a.bold, steady: true, tags, seat, base });
  }

  // every holding: its people, its levy, its works
  for (const f of forces) if (f.loc) {
    const L = f.loc, here = forcesAt(g, f.x, f.y).filter(x => x.pos === P.id), mouths = L.pop + here.reduce((s, x) => s + soldiers(x), 0), months = (f.stock.food || 0) / Math.max(1, mouths);
    const p1 = P.orders.find(o => o.who === f.id && o.code === 'P1'), a = { ...((p1?.p.alloc as Record<Job, number>) || L.alloc) };
    const shift = (from: Job[], to: [Job, number][]): Record<Job, number> | null => {
      const out = { ...a }; let need = to.reduce((s, [, n]) => s + n, 0), got = 0;
      for (const j of from) { const take = Math.min(out[j] || 0, need - got); out[j] = (out[j] || 0) - take; got += take; }
      if (got < need) return null;
      for (const [j, n] of to) out[j] = (out[j] || 0) + n;
      return out;
    };
    if (!L.siege) {
      if (months < 2) { const al = shift(['craft', 'smith', 'armour'], [['farm', 8]]); if (al) offer('work', f.id, { seat: 'land', tags: ['care'], base: 7, title: `More of ${f.name} to the fields`, why: `The store holds ${months.toFixed(1)} months of food. Eight in a hundred leave the workshops for the plough.`, orders: [order('P1', f.id, { alloc: al })] }); }
      if ((f.stock.iron || 0) >= 20 && (a.smith || 0) + (a.armour || 0) < 30) { const al = shift(['craft'], [['smith', 5], ['armour', 3]]); if (al) offer('work', f.id, { seat: 'host', tags: ['arms'], title: `More of ${f.name} to the forges`, why: 'Eight in a hundred leave the workshops for the smithy and the armoury. More arms in store to muster with, fewer crowns.', orders: [order('P1', f.id, { alloc: al })] }); }
      if (L.works.length && (a.labour || 0) < 24) { const al = shift(['craft'], [['labour', 8]]); if (al) offer('work', f.id, { seat: 'land', tags: ['grow'], title: `More builders in ${f.name}`, why: 'Eight in a hundred leave the workshops for the builders’ yard, and the work in hand is finished sooner.', orders: [order('P1', f.id, { alloc: al })] }); }
      if ((a.smith || 0) + (a.armour || 0) >= 8) { const n = Math.min(8, (a.smith || 0) + (a.armour || 0)), al = shift(['armour', 'smith'], [['craft', n]]); if (al) offer('work', f.id, { seat: 'purse', tags: ['coin'], title: `More of ${f.name} to the workshops`, why: `${n} in a hundred leave the forges for the craftsmen’s benches. More crowns each month, fewer arms.`, orders: [order('P1', f.id, { alloc: al })] }); }
      // rations and taxes
      const p3 = P.orders.find(o => o.who === f.id && o.code === 'P3'), rat = +(p3?.p.rations ?? L.rations), tax = +(p3?.p.tax ?? L.tax);
      if (L.unrest >= 25 && tax >= 1) offer('levy', f.id, { seat: 'land', tags: ['care', 'grow'], base: 4, title: `Light taxes in ${f.name}`, why: `Unrest stands at ${Math.round(L.unrest)}. Light taxes calm the people and cost crowns.`, orders: [order('P3', f.id, { rations: rat, tax: 0.6 })] });
      if (months < 1.5 && rat >= 1) offer('levy', f.id, { seat: 'land', tags: ['care'], base: 6, title: `Lean rations in ${f.name}`, why: 'Lean rations save a quarter of the food. They stop growth and stir unrest, so not for long.', orders: [order('P3', f.id, { rations: 0.75, tax })] });
      if (months >= 5 && rat === 1 && L.unrest < 60) offer('levy', f.id, { seat: 'land', tags: ['grow'], title: `Generous rations in ${f.name}`, why: `The store holds ${months.toFixed(1)} months of food. Generous rations speed growth and calm the people.`, orders: [order('P3', f.id, { rations: 1.25, tax })] });
      if (tax === 1 && L.unrest < 15) offer('levy', f.id, { seat: 'purse', tags: ['coin'], base: 1, title: `Heavy taxes in ${f.name}`, why: 'More crowns each month. Heavy taxes anger the people and slowly ruin prosperity: a measure for a lean year.', orders: [order('P3', f.id, { rations: rat, tax: 1.5 })] });
      if (rat !== 1 || tax !== 1) offer('levy', f.id, { seat: 'land', tags: [], base: 1, title: `Ordinary rations and customary taxes in ${f.name}`, why: 'Back to the common measure.', orders: [order('P3', f.id, { rations: 1, tax: 1 })] });
    }
    // works: one at a time, as the house's own people would have it
    if (!L.works.length && !has(f.id, x => x[0] === 'E')) {
      if (can('E1', f.id)) offer('build', f.id, { title: `Raise the walls of ${f.name}`, why: `Level ${L.walls + 1} takes ${60 * (L.walls + 1)} stone from the store. Each level adds three tenths to the garrison’s defence.`, orders: [order('E1', f.id)] });
      if (can('E4', f.id)) offer('build', f.id, { title: `Lay out a marketplace in ${f.name}`, why: '350 crowns and 40 timber. A market buys and sells goods and pays a premium for wares from far away.', orders: [order('E4', f.id)] });
      if (P.crowns >= 700 && (f.stock.timber || 0) >= 60 && (f.stock.stone || 0) >= 40 && L.guilds.length < 4) {
        for (const k of ['counting', 'hall', 'shrine', 'college', 'lodge', 'rangers']) if (!L.guilds.some(x => x.kind === k)) offer('build', f.id, { seat: GUILD_OF[k][0], tags: [GUILD_OF[k][1]], title: `Found a ${GUILDS[k].name.toLowerCase()} in ${f.name}`, why: `${GUILDS[k].desc} 500 crowns, 60 timber, and 40 stone.`, orders: [order('E2', f.id, { kind: k })] });
      }
    }
  }

  // every character with an action to spare
  const perLoc = new Map<number, { works?: number; muster?: number }>();
  for (const f of forces) if (f.loc) {
    const there = chars.filter(c => { const cf = g.forces[c.force]; return cf && cf.x === f.x && cf.y === f.y && actsOf(c) - plannedActs(P, c) > 0; });
    // one of them raises soldiers there and one sees to the works, and not another once it is ordered
    const busy = (code: string) => P.orders.some(o => { const cf = o.code === code ? g.forces[g.chars[o.who]?.force] : undefined; return !!cf && cf.x === f.x && cf.y === f.y; });
    const st = g.chars[f.loc.steward];
    perLoc.set(f.id, { works: busy('C4') ? undefined : (st && there.includes(st) ? st : there.slice().sort((a, b) => stat(b, 'steward') - stat(a, 'steward'))[0])?.id, muster: busy('C2') ? undefined : there.slice().sort((a, b) => stat(b, 'tac') - stat(a, 'tac'))[0]?.id });
  }
  const men = forces.reduce((s, f) => s + soldiers(f), 0), people = forces.reduce((s, f) => s + (f.loc?.pop || 0), 0);
  // one drillmaster to a company: a second would find the first had taught them all he knows
  const drilled = new Set<string>([...P.orders, ...[...list.values()].flatMap(m => m.options.flatMap(x => x.orders))].flatMap(o => o.code === 'C3' ? [`${o.p.force}:${o.p.slot}`] : /^B(4|18)$/.test(o.code) ? [`${o.who}:${o.p.slot}`] : []));
  for (const c of chars) {
    if (actsOf(c) - plannedActs(P, c) <= 0) { matter(c.id, 'do'); continue; }
    const f = g.forces[c.force]; if (!f) continue;
    const L = locAt(g, f.x, f.y), mine = L && L.pos === P.id ? L : undefined, who = first(c);
    if (c.wounds > 0 && can('C18', c.id)) offer('do', c.id, { seat: 'name', base: c.wounds > 40 ? 9 : 3, title: `${who} rests and heals`, why: `Wounds stand at ${Math.round(c.wounds)} in a hundred. A month of rest takes off 25, or 50 with a healing draught.`, orders: [order('C18', c.id)] });
    // study: what they are best at, and what their post asks of them
    if (can('C1', c.id)) {
      const opts = SPECS.C1.params[0].opts!(g, order('C1', c.id)), taught = new Set(opts.filter(x => x.l.endsWith('taught here')).map(x => String(x.v)));
      const best = Object.keys(STATNAME).sort((a, b) => stat(c, b) + (taught.has(b) ? 2 : 0) - stat(c, a) - (taught.has(a) ? 2 : 0))[0];
      const post = c.slot === 9 && f.type === 'field' && soldiers(f) ? 'tac' : mine && mine.loc!.steward === c.id ? 'steward' : '';
      const study = (what: string, why: string) => offer('do', c.id, { seat: STUDY_TAG(what) === 'arms' ? 'host' : STUDY_TAG(what) === 'grow' ? 'land' : STUDY_TAG(what) === 'coin' ? 'purse' : 'name', tags: [STUDY_TAG(what)], title: `${who} studies ${STATNAME[what]}`, why: `${why}${taught.has(what) ? ' A guild here teaches it, which speeds the work greatly.' : ''}`, orders: [order('C1', c.id, { what })] });
      study(best, `It is what ${who} is best at (now ${stat(c, best)}).`);
      if (post && post !== best) study(post, post === 'tac' ? `${who} commands ${f.name}, and Tactics is what a commander lends the soldiers (now ${stat(c, 'tac')}).` : `${who} is steward of ${mine!.name}, and Stewardship raises what the holding makes (now ${stat(c, 'steward')}).`);
    }
    if (mine && perLoc.get(mine.id)?.muster === c.id && can('C2', c.id) && P.crowns >= 300 && mine.loc!.pop > 500) {
      const kind = ['knights', 'swordsmen', 'riders', 'wardens', 'spearmen', 'archers', 'militia'].find(k => { const T = TROOPS[k]; return T && (!T.needs || mine.loc!.guilds.some(x => x.kind === T.needs)) && Object.entries(T.gear).every(([gk, q]) => (mine.stock[gk] || 0) >= 30 * q); }) || 'militia';
      let n = Math.min(20 + stat(c, 'tac') * 15, Math.floor(mine.loc!.pop * 0.9) - 150, Math.floor(P.crowns));
      for (const [gk, q] of Object.entries(TROOPS[kind].gear)) n = Math.min(n, Math.floor((mine.stock[gk] || 0) / q));
      const into = forcesAt(g, mine.x, mine.y).filter(x => x.pos === P.id && x.type === 'field' && soldiers(x)).sort((a, b) => soldiers(b) - soldiers(a))[0] || mine;
      if (n >= 10) offer('do', c.id, { title: `${who} musters ${TROOPS[kind].name.toLowerCase()} at ${mine.name}`, why: `About ${n} recruits into ${into.name} for ${n} crowns, armed from the store. Your house keeps ${fmt(men)} soldiers for ${fmt(people)} people.`, orders: [order('C2', c.id, { kind, n: 0, into: into.id })] });
    }
    if (can('C3', c.id)) {
      const cap = Math.min(10, 2 + Math.floor(stat(c, 'tac') * 2 / 3)), at = [f, ...forcesAt(g, f.x, f.y).filter(x => x.pos === P.id && x.id !== f.id)];
      const low = at.flatMap(x => x.slots.map((t, i) => ({ x, t, i }))).filter(z => z.t && !TROOPS[z.t.kind].monster && z.t.lvl < cap && !drilled.has(`${z.x.id}:${z.i + 1}`)).sort((p, q) => p.t!.lvl - q.t!.lvl || q.t!.n - p.t!.n)[0];
      if (low) drilled.add(`${low.x.id}:${low.i + 1}`);
      if (low) offer('do', c.id, { title: `${who} drills the ${TROOPS[low.t!.kind].name.toLowerCase()} of ${low.x.name}`, why: `They stand at level ${low.t!.lvl}. ${who} can bring soldiers up to level ${cap}. Drilled soldiers stand where raw ones run.`, orders: [order('C3', c.id, { force: low.x.id, slot: low.i + 1 })] });
    }
    if (mine && perLoc.get(mine.id)?.works === c.id && can('C4', c.id)) {
      const cost = Math.round(60 + mine.loc!.pop / 25);
      if (P.crowns >= cost + 300 && mine.loc!.prosperity < 150) offer('do', c.id, { title: `${who} pays for public works in ${mine.name}`, why: `${cost} crowns. Prosperity rises by ${3 + stat(c, 'steward')} (now ${Math.round(mine.loc!.prosperity)}) and unrest eases. Prosperity multiplies everything the holding makes.`, orders: [order('C4', c.id)] });
    }
    if (can('C5', c.id) && c.favour < stat(c, 'faith') * 10) offer('do', c.id, { title: `${who} prays at the shrine`, why: `Favour stands at ${Math.round(c.favour)}. It is what prayers are paid in.`, orders: [order('C5', c.id)] });
    if (can('C7', c.id)) {
      const sp = SPECS.C7.params[0].opts!(g, order('C7', c.id)).find(x => !x.l.includes('beyond this character'));
      const cost = sp ? +(sp.l.match(/(\d+) crowns/)?.[1] || 0) : 0;
      if (sp && P.crowns >= cost + 100) offer('do', c.id, { title: `${who} learns ${sp.l.split(' (')[0]}`, why: `The guild here teaches it for ${cost} crowns.`, orders: [order('C7', c.id, { spell: sp.v })] });
    }
    if (can('C9', c.id)) { const t = g.forces[+order('C9', c.id).p.target]; if (t) offer('do', c.id, { title: `${who} sways the elders of ${t.name}`, why: `Each attempt adds ${stat(c, 'inf') * 3 + stat(c, 'lore')} to your standing there. When it passes the holding’s resistance, the place swears to you, garrison and all, and no blood is shed.`, orders: [order('C9', c.id)] }); }
    if (can('C8', c.id) && ownChars(g, P.id).length < 14) { const o = SPECS.C8.params[0].opts!(g, order('C8', c.id)).map(x => order('C8', c.id, { char: x.v })).find(o => !clash(g, P, o)), t = o && g.chars[+o.p.char]; if (o && t && P.crowns >= t.fee + 100) offer('do', c.id, { seat: 'purse', title: `${who} asks ${t.name} into your service`, why: `A masterless ${t.role.toLowerCase()}. The fee of ${t.fee} crowns is paid only if they accept.`, orders: [o] }); }
    if (can('C20', c.id)) offer('do', c.id, { base: 2, title: `${who} listens for legends`, why: 'Tales of lairs, ruins, and what sleeps in them. Five legends are part of the Loremaster’s deed.', orders: [order('C20', c.id)] });
    if (can('C21', c.id) && f.type === 'field' && !clash(g, P, order('C21', c.id))) offer('do', c.id, { base: 2, title: `${who} surveys the land`, why: 'Maps this province and its neighbours exactly, with their soil and ores, and finds any lair within two provinces.', orders: [order('C21', c.id)] });
    if (can('C22', c.id) && !P.quest && !clash(g, P, order('C22', c.id))) offer('do', c.id, { tags: ['fame', 'coin'], title: `${who} asks after a bounty`, why: 'The elders name the nearest lair and promise crowns for clearing it.', orders: [order('C22', c.id)] });
  }

  // every force in the field with no march and no deed of arms
  for (const f of forces) if (f.type === 'field') {
    if (marchOf(P, f.id) || milOf(P, f.id)) { matter(f.id, 'month'); continue; }
    const n = soldiers(f), here = locAt(g, f.x, f.y), home = here && here.pos === P.id;
    if (n && (f.stock.food || 0) < n * 2 && !home && can('M8', f.id)) offer('month', f.id, { base: 6, title: `${f.name} forages`, why: `The baggage holds ${((f.stock.food || 0) / n).toFixed(1)} months of food. The force lives off the land this month.`, orders: [order('M8', f.id)] });
    if (n && can('M7', f.id)) offer('month', f.id, { title: `${f.name} holds a training camp`, why: 'Every company is drilled, faster under a commander of high Tactics. Soldiers in camp eat half again as much.', orders: [order('M7', f.id)] });
    if (n && home && can('M5', f.id)) offer('month', f.id, { tags: ['arms', 'care'], base: 2, title: `${f.name} guards ${here!.name}`, why: 'It meets any force that marches in, up to half again its own strength, and fights an assault in the open before the walls are tried.', orders: [order('M5', f.id)] });
    let dark = 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const x = f.x + dx, y = f.y + dy; if (x >= 0 && y >= 0 && x < g.w && y < g.h && !P.explored[y * g.w + x] && !g.map[y * g.w + x]?.v) dark++; }
    if (dark > 4 && can('M6', f.id)) offer('month', f.id, { tags: ['fame', 'reach'], base: 2, title: `${f.name} explores and maps`, why: 'Everything within two provinces is mapped, forces and holdings there are sighted, and lairs are found.', orders: [order('M6', f.id)] });
    if (n >= 50 && home && !g.map[f.y * g.w + f.x].road && can('M11', f.id)) offer('month', f.id, { base: 1, title: `${f.name} lays a road at ${here!.name}`, why: 'Marching between two provinces that both have roads costs 3 movement points whatever the terrain.', orders: [order('M11', f.id)] });
    matter(f.id, 'month');
  }

  // the house: the heralds' contests
  for (const k of openContests(g, P.id).slice(0, 3)) if (P.crowns >= k.fee * 2) offer('house', 0, { seat: 'name', tags: ['fame', 'coin'], bold: true, title: `Pledge to ${k.name}`, why: `The fee of ${k.fee} crowns joins a purse of ${fmt(k.purse)}, shared among the first three. Nobody has to pledge to anything.`, orders: [order('B19', 0, { contest: k.id })] });

  const out = [...list.values()];
  for (const m of out) m.options.sort((a, b) => b.score - a.score);
  return out.sort((a, b) => FAM_ORDER.indexOf(a.key.split(':')[0] as Fam) - FAM_ORDER.indexOf(b.key.split(':')[0] as Fam));
}

/** The weight from which the council speaks for a choice of its own accord: what the house's own people would do unasked, or what the course and the goals lift that high. Below it a choice is on offer and no more, so the council never orders heavy taxes because nothing else was open. */
const ADVISED = 5;
export const advised = (o: Option | undefined): o is Option => !!o && o.score >= ADVISED;
/** The council's own choice in a matter still open, if it has one. */
export const pickOf = (m: Matter): Option | undefined => (!m.settled && advised(m.options[0]) ? m.options[0] : undefined);
/** What the council would do this month: its choice in every matter still open. */
export const picks = (ms: Matter[]) => ms.flatMap(m => { const o = pickOf(m); return o ? [{ m, o }] : []; });
/** What a desk of orders does to the chest: the first month it cannot pay everyone, and the crowns it holds when the month closes. */
const chest = (g: Game, P: Position, orders = P.orders) => { const ms = forecast(g, P.id, orders, 6).months, k = ms.findIndex(m => m.unpaid); return { broke: k < 0 ? 99 : k, close: ms[0]?.crowns ?? 0 }; };
export interface Chosen { m: Matter; o: Option }
const KEEPS = new Set(['M8', 'B5', 'V1']);
const deskCopy = (P: Position): Position => ({ ...P, orders: P.orders.map(o => ({ ...o, p: { ...o.p } })) });
/** Has the council give its own peaceful orders for every matter still open, or for those asked about. Everyone gets a
 * task first, and then a second one where they have the time. Whatever would empty the chest, this month or later, is
 * passed over for the next best thing. Returns what was chosen. */
export function takeAll(g: Game, P: Position, plan: Plan, only?: (m: Matter) => boolean): Chosen[] {
  const chosen: Chosen[] = [], idleClose = chest(g, P, []).close; let end = chest(g, P).broke;
  for (let pass = 0, still = 0; pass < 6 && still < 2; pass++) {
    let n = 0;
    for (const m of matters(g, P, plan)) {
      const more = m.settled; if (more && (still < 1 || !m.key.startsWith('do:')) || (only && !only(m))) continue;
      const has = new Set(P.orders.filter(o => o.who === m.unit).map(o => o.code));
      for (const o of m.options) {
        if (o.bold || !advised(o) || o.orders.some(x => clash(g, P, x) || (more && has.has(x.code)))) continue;
        const desk = deskCopy(P); follow(desk, o);
        const then = chest(g, desk), spent = idleClose - then.close;
        // food for a force and the way home come before the chest: hungry soldiers desert, and that is no saving
        const keeps = o.orders.every(x => KEEPS.has(x.code));
        if (!keeps && (then.broke < end || (spent > 0 && P.crowns - spent < 50))) continue;
        follow(P, o); chosen.push({ m, o }); end = Math.min(end, then.broke); n++; break;
      }
    }
    if (!n) still++;
  }
  // nobody sits idle for want of better advice: whoever still has time studies or drills, if it costs nothing
  for (let pass = 0, n = 1; pass < 3 && n; pass++) {
    n = 0;
    for (const m of matters(g, P, plan)) {
      if (!m.key.startsWith('do:') || (only && !only(m))) continue;
      const has = new Set(P.orders.filter(o => o.who === m.unit).map(o => o.code)), was = chest(g, P);
      const o = m.options.find(x => { if (x.bold || x.orders.some(y => has.has(y.code) || clash(g, P, y))) return false; const desk = deskCopy(P); follow(desk, x); const then = chest(g, desk); return then.close >= was.close && then.broke >= was.broke; });
      if (o) { follow(P, o); chosen.push({ m, o }); n++; }
    }
  }
  return chosen;
}
/** What the council would add to the desk as it stands, without adding it. */
export const wouldAdd = (g: Game, P: Position, plan: Plan): Chosen[] => takeAll(g, deskCopy(P), plan);
/** The decisions that concern one holding, force, character, or the house itself. */
export const mattersFor = (ms: Matter[], unit: number) => ms.filter(m => m.unit === unit);

// ---------- a view on an order in hand ----------
export interface Opinion { seat: Seat; text: string; /** Particulars the seat would set otherwise. */ set?: Record<string, any>; setAs?: string; /** How the order sits with the course. */ fit?: string }
/** What the seat that knows the matter thinks of an order before it is given. Every order gets an answer. */
export function opine(g: Game, P: Position, plan: Plan, ms: Matter[], o: Order): Opinion {
  const spec = SPECS[o.code], course = courseOf(P, plan), c = g.chars[o.who], f = g.forces[o.who] || (c && g.forces[c.force]);
  const tags = o.code === 'C1' ? [STUDY_TAG(String(o.p.what))] : o.code === 'E2' ? [GUILD_OF[String(o.p.kind)]?.[1] || 'grow'] : TAGS_OF(o.code);
  const wsum = course ? tags.reduce((s, t) => s + (course.w[t] || 0), 0) : 0;
  const fit = !course || !tags.length || tags.includes('care') ? undefined : wsum > 0 ? `It serves the course you set: ${course.name.toLowerCase()}.` : wsum < 0 ? `It runs against the course you set: ${course.name.toLowerCase()}.` : `It neither serves nor harms the course you set: ${course.name.toLowerCase()}.`;
  const all = ms.flatMap(m => m.options), same = all.find(x => x.orders.length === 1 && exact(x.orders[0], o)), kin = all.find(x => x.orders.length === 1 && x.orders[0].code === o.code && x.orders[0].who === o.who);
  if (same) return { seat: same.seat, text: `This is what I would have you do. ${same.why}`, fit };
  if (kin) { const p = { ...kin.orders[0].p }; delete p.when; return { seat: kin.seat, text: `If it is to be done, I would have it this way: ${kin.title}. ${kin.why}`, set: p, setAs: kin.title, fit }; }
  const seat = o.code === 'C1' ? (tags[0] === 'arms' ? 'host' : tags[0] === 'grow' ? 'land' : tags[0] === 'coin' ? 'purse' : 'name') : SEAT_OF(o.code), t = 'target' in o.p ? g.forces[+o.p.target] : undefined;
  let text = '';
  if (t && f && /^(M1|M2|M3|M4|M9)$/.test(o.code)) {
    const mine = forceStr(g, f), theirs = t.type === 'location' ? defStr(g, t) : forceStr(g, t), word = weigh(mine, theirs), owner = g.pos[t.pos];
    text = t.type === 'lair' ? `I count ${f.name} ${word} against what lives in ${t.name}.`
      : t.type === 'location' ? `I count ${f.name} ${word} against the garrison of ${t.name}${t.loc!.walls - t.loc!.breach > 0 ? `, whose walls stand at level ${t.loc!.walls - t.loc!.breach}` : ''}.`
      : `I count ${f.name} ${word} against ${t.name}.`;
    text += o.code === 'M9' ? ' A siege wears a place down month by month, as long as you keep a third of the garrison’s numbers before it.' : mine < theirs * 1.2 ? ' I would want a clear margin before I gave the word.' : ' The margin is there.';
    if (t.type !== 'lair' && owner && t.pos > 1 && owner.faction !== P.faction && !hostile(g, P.id, t.pos)) text += ` You are at peace with ${owner.name}: this means war between your factions.`;
  } else if (o.code === 'V1' && f) {
    const n = soldiers(f), food = f.stock.food || 0;
    text = n && food < n ? `${f.name} carries ${(food / n).toFixed(1)} months of food. Load more before it goes, or plan to forage.` : stockWeight(f) > capacity(g, f) ? `${f.name} is overburdened and will march at half pace. Leave baggage behind.` : `${f.name} is fed and can carry its baggage. A forced march goes 30% farther but fights at 60% this month.`;
  } else if (o.code === 'C2') {
    const men = ownForces(g, P.id).reduce((s, x) => s + soldiers(x), 0), people = ownForces(g, P.id).reduce((s, x) => s + (x.loc?.pop || 0), 0);
    text = `Your house keeps ${fmt(men)} soldiers for ${fmt(people)} people. Every recruit costs a crown, takes arms from the store, and leaves the fields. About one in nine under arms is what the land bears with ease.`;
  } else if (o.code === 'B12') text = 'Your vote stands until you change it, and each house’s vote is weighed by its renown. War opens the other faction’s holdings to your host and yours to theirs.';
  else if (o.code === 'B13') text = 'A gift raises that house’s regard for you, which sways council votes and makes parley easier. It buys nothing else.';
  else if (o.code === 'K1' || o.code === 'K2' || o.code === 'K3') text = 'Prices move against you as you trade: they rise as the market empties and fall as it fills. Several small trades over the months do better than one great one.';
  else if (spec?.phase === 'act' && c) text = `${first(c)} has ${actsOf(c) - plannedActs(P, c)} of ${actsOf(c)} actions free this month, and this takes one.`;
  else text = 'I have nothing against it.';
  return { seat, text, fit };
}
