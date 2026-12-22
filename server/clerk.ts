import {
  FACTIONS, GOODS, ITEMS, LOCKIND, RACES, SPECS, SPELLS, STATNAME, TROOPS,
  capacity, charsIn, commander, describe, forceStr, locAt, maxMP, soldiers, sponsorName, stat, stockWeight,
  type Character, type Force, type Game, type Order, type Position, type Report,
} from '../src/engine/index';
import type { Desk, GameInfo, Letter, Suggestion } from '../src/net/protocol';
import { WAYS, type Strategy, type Table } from '../src/net/table';
import { actsOf, endOf, plannedActs, type Seat } from '../src/ui/counsel';

// What the assistant's tools share: the desk as an assistant may use it, and a clerk's way of putting the house into words.

/** One desk as its assistant may use it. The server makes this for the seat the assistant's key belongs to. */
export interface Aide {
  game: string; player: string; host: boolean;
  info(): GameInfo;
  /** The house's own view, as a copy that may be changed freely. Null until the chronicle has opened. */
  view(): Game | null;
  desk(): Desk;
  mail(): Letter[];
  put(d: { turn: number; orders?: Order[]; sealed?: boolean }): void;
  write(l: { scope: Letter['scope']; to: number[]; text: string }): void;
  suggest(b: { kind: unknown; title: unknown; text: unknown }): Suggestion;
  suggestions(): Suggestion[];
  /** The table the desk and the assistant share, and the strategy the house keeps from month to month. */
  table(): Table; strategy(): Strategy;
  /** Changes what lies on the table. The desk hears of it at once. */
  lay(t: Partial<Table>): Table;
  resolve(s: Strategy): Strategy;
  /** What the player is looking at, if their desk is open. */
  eye(): { what: string; id: number } | null;
  /** The orders and the eye as they were when the assistant last looked, and a way to note that it has looked. */
  last(): Sight | null; looked(): void;
}
/** What the assistant last saw at the desk, to tell what the player has done since. */
export interface Sight { turn: number; orders: Order[]; eye: { what: string; id: number } | null; taken: string; chapter: string; way: string; course: string }

// ---------------------------------------------------------------- small helpers
export class Bad extends Error {}
export const bad = (m: string): never => { throw new Bad(m); };
export const int = (v: unknown, d: number) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? n : d; };
export const r0 = (n: number) => Math.round(n);
export const goodName = (k: string) => GOODS[k]?.name || ITEMS[k]?.name || k;
export const whenStr = (t: number) => (t > 0 ? new Date(t).toISOString() : '');
export const stockOf = (s: Record<string, number>) => Object.fromEntries(Object.entries(s).filter(([, n]) => n >= 0.5).map(([k, n]) => [goodName(k).toLowerCase(), r0(n)]));
export const facName = (f: number) => FACTIONS[f]?.name || 'no faction';
export const TERR: Record<string, string> = { plains: '.', forest: 'f', deep: 'F', hills: 'h', mountain: 'M', moor: 'm', swamp: 's', waste: 'w', water: '~' };

export function need(a: Aide): { g: Game; P: Position } {
  const g = a.view() ?? bad('The chronicle has not opened yet. There is nothing on the desk until the host opens it.');
  return { g, P: g.pos[g.player] };
}

/** An order as the assistant wrote it, made into the shape the desk keeps. */
export function orderOf(x: any): Order {
  if (!x || typeof x !== 'object') bad('Each order is an object with code, who, and p.');
  const code = String(x.code || '').toUpperCase();
  if (!Object.prototype.hasOwnProperty.call(SPECS, code)) bad(`There is no order ${code || '(none)'}. Use order_catalog to see the orders.`);
  const who = typeof x.who === 'string' ? int(x.who.replace(/^[FfCc]/, ''), 0) : int(x.who, 0);
  const p: Record<string, any> = x.p && typeof x.p === 'object' && !Array.isArray(x.p) ? { ...x.p } : {};
  if (x.when === 'pre' || x.when === 'post') p.when = x.when;
  for (const q of SPECS[code].params) if (p[q.key] === undefined && q.def !== undefined && q.key !== 'when') p[q.key] = q.def;
  return { uid: 0, code, who, p };
}

/** What a clerk would say of an order before it goes out: who gives it, what it says, and what may go wrong in the field. */
export function checkOrder(g: Game, P: Position, o: Order, all: Order[]) {
  const s = SPECS[o.code], warn: string[] = [];
  if (s.only && P.arch !== s.only) warn.push('Only a hero band can give this order.');
  const c = g.chars[o.who], f = g.forces[o.who];
  // what is done after a march is judged from where the march ends
  const late = (o.p.when || (s.phase === 'mil' ? 'post' : 'pre')) === 'post', goer = f || (c && g.forces[c.force]), march = late && goer ? all.find(x => x.code === 'V1' && x.who === goer.id) : undefined;
  let there = g; if (march && goer) { const [x, y] = endOf(goer, String(march.p.path)); there = { ...g, forces: { ...g.forces, [goer.id]: { ...goer, x, y } } }; }
  if (s.sponsor === 'char') {
    if (!c || c.pos !== P.id) warn.push(`who must be one of your characters; ${o.who} is not.`);
    else if (c.state !== 'ok') warn.push(`${c.name} is ${c.state === 'dead' ? 'dead' : 'a captive'} and cannot act.`);
    else if (s.acts) { const used = all.filter(x => x.who === c.id && SPECS[x.code]?.acts).reduce((n, x) => n + (SPECS[x.code].acts || 0), 0); if (used > actsOf(c)) warn.push(`${c.name} has ${actsOf(c)} actions a month and ${used} are planned; the last ones will fail.`); }
  } else if (s.sponsor !== 'pos') {
    if (!f || f.pos !== P.id) warn.push(`who must be one of your forces or holdings; ${o.who} is not.`);
    else if (s.sponsor === 'field' && f.type !== 'field') warn.push('Only a field force can do this.');
    else if (s.sponsor === 'loc' && f.type !== 'location') warn.push('Only a holding can do this.');
  }
  for (const q of s.params) {
    if (q.show && !q.show(o)) continue;
    const v = o.p[q.key];
    if (v === undefined || v === '') { if (q.type !== 'text' && q.key !== 'when' && q.type !== 'spot') warn.push(`${q.key} (${q.label}) is not set.`); continue; }
    if (q.type === 'choice' && q.opts) {
      let opts: { v: any; l: string }[] = []; try { opts = q.opts(there, o); } catch { /* the order names something that is not there */ }
      if (!opts.some(x => String(x.v) === String(v))) warn.push(`${q.key}=${JSON.stringify(v)} is not among the choices as things stand${opts.length ? ` (${opts.slice(0, 6).map(x => `${JSON.stringify(x.v)}: ${x.l}`).join('; ')}${opts.length > 6 ? '; ...' : ''})` : ' (there are none here now)'}. ${late ? 'It may fail in the field.' : 'If it depends on a march this month, set when to "post"; otherwise it may fail in the field.'}`);
    }
    if (q.type === 'num') { const n = Number(v); if (!Number.isFinite(n)) warn.push(`${q.key} must be a number.`); else if ((q.min !== undefined && n < q.min) || (q.max !== undefined && n > q.max)) warn.push(`${q.key} will be held between ${q.min ?? 0} and ${q.max ?? 'any'}.`); }
    if (q.type === 'path' && !/^[1-8]{1,60}$/.test(String(v))) warn.push('path is a string of digits 1 to 8, one for each province: 1 north, 2 north-east, 3 east, 4 south-east, 5 south, 6 south-west, 7 west, 8 north-west. Use plan_march to get one.');
  }
  let text = ''; try { text = describe(g, o); } catch { /* described as far as it can be */ }
  let odds: number | null = null; try { odds = s.odds ? s.odds(g, o) : null; } catch { /* no odds can be given */ }
  return { uid: o.uid, code: o.code, order: s.name, by: s.sponsor === 'pos' ? P.name : sponsorName(g, o), who: o.who, p: o.p, says: text, ...(odds !== null && odds !== undefined ? { odds_percent: odds } : {}), ...(warn.length ? { warnings: warn } : {}) };
}

// ---------------------------------------------------------------- what the house is, in a clerk's summary
export function troopsOf(f: Force) {
  return f.slots.map((t, i) => (t ? { slot: i + 1, n: t.n, kind: t.kind, name: TROOPS[t.kind]?.name || t.kind, people: t.race, level: t.lvl, morale: r0(t.morale) } : null)).filter(Boolean);
}
export function charOf(g: Game, P: Position, c: Character) {
  const f = g.forces[c.force];
  const gifts = Object.keys(STATNAME).map(k => [k, stat(c, k)] as const).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  return {
    id: c.id, name: c.name, role: c.role, people: RACES[c.race]?.name || c.race, head_of_house: c.main, state: c.state,
    stats: Object.fromEntries(gifts.map(([k, v]) => [STATNAME[k].toLowerCase(), v])),
    wounds: r0(c.wounds), actions_a_month: actsOf(c), actions_planned: plannedActs(P, c),
    in: f ? `${f.name} (F${f.id})` : 'nowhere known', at: f && f.x >= 0 ? [f.x, f.y] : null, battle_slot: c.slot,
    ...(c.mana ? { mana: r0(c.mana) } : {}), ...(c.favour ? { favour: r0(c.favour) } : {}),
    ...(c.spells.length ? { spells: c.spells.map(s => SPELLS[s]?.name || s), battle_spell: c.battleSpell ? SPELLS[c.battleSpell]?.name || c.battleSpell : '' } : {}),
    ...(c.gear.length ? { gear: c.gear.map(i => ITEMS[i]?.name || i) } : {}),
    renown: c.renown, ...(c.titles.length ? { titles: c.titles } : {}),
  };
}
export function holdingOf(g: Game, L: Force) {
  const loc = L.loc!, st = g.chars[loc.steward];
  return {
    id: L.id, name: L.name, kind: LOCKIND[loc.kind]?.name || loc.kind, at: [L.x, L.y], seat_of_the_realm: loc.seat,
    people: r0(loc.pop), folk: RACES[loc.race]?.name || loc.race, walls: loc.walls, breach: loc.breach, under_siege: !!loc.siege,
    prosperity: r0(loc.prosperity), unrest: r0(loc.unrest), tax: loc.tax, rations: loc.rations,
    steward: st && st.force === L.id ? `${st.name} (C${st.id})` : 'none',
    labour_percent: loc.alloc, workshops: { smith: loc.smith, armour: loc.armour, wares: loc.wares },
    guilds: loc.guilds.map(x => `${x.kind} level ${x.lvl}`), works_in_hand: loc.works.map(w => ({ kind: w.kind, done_percent: r0(100 * w.done / Math.max(1, w.need)) })),
    market: loc.market ? stockOf(loc.market) : 'none',
    garrison: troopsOf(L), stores: stockOf(L.stock), last_month: loc.last ? Object.fromEntries(Object.entries(loc.last).map(([k, n]) => [k, r0(n)])) : {},
  };
}
export function fieldOf(g: Game, f: Force) {
  const cmd = commander(g, f), here = locAt(g, f.x, f.y);
  return {
    id: f.id, name: f.name, at: [f.x, f.y], standing_in: here ? `${here.name} (F${here.id})` : 'open country',
    commander: cmd ? `${cmd.name} (C${cmd.id})` : 'none', characters: charsIn(g, f.id).map(c => `${c.name} (C${c.id})`),
    soldiers: soldiers(f), troops: troopsOf(f), strength: r0(forceStr(g, f)), march_points: maxMP(g, f),
    stores: stockOf(f.stock), load: `${r0(stockWeight(f))} of ${r0(capacity(g, f))}`,
    retreat_at_loss_percent: f.retreat, on_meeting_an_enemy: f.enc,
  };
}

/** How a character would speak at the table: who they are, what they are good at, and what has happened to them. */
export function voiceOf(c: Character, taken: Set<string> = new Set()): string {
  // two at one table do not talk alike: the second is known by what they are next best at
  const ways = Object.keys(STATNAME).map(k => [k, stat(c, k)] as const).sort((a, b) => b[1] - a[1]).map(x => x[0]), top = ways.find(k => !taken.has(k)) || ways[0] || 'inf';
  taken.add(top);
  const manner: Record<string, string> = {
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
  const marks = [c.wounds >= 30 ? `carries wounds (${r0(c.wounds)} in a hundred) and feels them` : '', c.state === 'captive' ? 'is a captive, and cannot be at the table in person' : '', c.titles.length ? `bears the title ${c.titles.join(', ')}` : '', c.feats.wins ? `has won ${c.feats.wins} ${c.feats.wins === 1 ? 'battle' : 'battles'}` : '', c.renown >= 10 ? 'is known in the Realm' : ''].filter(Boolean);
  return `${c.name}, ${RACES[c.race]?.name || c.race} ${c.role.toLowerCase()}${c.main ? ', head of the house' : ''}; ${manner[top] || manner.inf}${marks.length ? `; ${marks.join('; ')}` : ''}.`;
}
/** Which seat of the council an order belongs to. */
export function seatFor(code: string): Seat {
  if (/^(P|E)\d/.test(code) || ['B2', 'C4', 'B5', 'C21', 'M8', 'M11'].includes(code)) return 'land';
  if (/^(M|V)\d/.test(code) || ['B1', 'B3', 'B4', 'B6', 'B8', 'B9', 'B17', 'B18', 'C2', 'C3', 'C18', 'C23'].includes(code)) return 'host';
  if (/^K\d/.test(code) || ['B13', 'B14', 'B15', 'B16', 'C8', 'C9', 'C10', 'C11', 'C12', 'C13', 'C14', 'C15', 'C16', 'C22', 'B12'].includes(code)) return 'purse';
  return 'name';
}

export function reportText(r: Report, only?: string[]): string {
  const out: string[] = [`# Report for ${r.date} (turn ${r.turn})${r.briefing ? ', a briefing for a house taken over' : ''}`];
  for (const s of r.sections) {
    if (only && only.length && !only.includes(s.id)) continue;
    out.push('', `## ${s.title} [${s.id}]`);
    for (const e of s.entries) {
      if (e.k === 'h') out.push('', `### ${e.t}`);
      else if (e.k === 'p') out.push(`${e.tone === 'bad' ? '(bad) ' : e.tone === 'good' ? '(good) ' : ''}${e.t}${e.ref ? ` [${e.ref}]` : ''}`);
      else { out.push('', `| ${e.head.join(' | ')} |`, `|${e.head.map(() => '---').join('|')}|`, ...e.rows.map(row => `| ${row.join(' | ')} |`), ''); }
    }
  }
  return out.join('\n').replace(/\u2060/g, '');
}

// ---------------------------------------------------------------- the shape of a tool
export interface Tool { name: string; title: string; description: string; inputSchema: any; write?: boolean; hostOnly?: boolean; run: (a: Aide, x: any) => unknown; /** What the card in the chat draws, for a tool whose answer is shown as one. */ card?: (a: Aide, x: any, out: any) => unknown }
export const obj = (properties: Record<string, any> = {}, required: string[] = []) => ({ type: 'object', properties, required, additionalProperties: false });
export const ORDER_SCHEMA = {
  type: 'object', required: ['code'], additionalProperties: false,
  properties: {
    code: { type: 'string', description: 'The order code, such as V1 or C2.' },
    who: { type: 'integer', description: 'The id of the character, force, or holding that gives the order. Leave out for an order the house itself gives.' },
    p: { type: 'object', description: 'The particulars, by the keys order_catalog lists. Add when: "pre" or "post" here to say before or after movement.' },
  },
};

// ---------------------------------------------------------------- what the player did with their own hands
const same = (a: Order, b: Order) => a.code === b.code && a.who === b.who && JSON.stringify(a.p) === JSON.stringify(b.p);
/** An order in a few words: who does what. */
export function brief(g: Game, o: Order): string {
  const s = SPECS[o.code]; if (!s) return o.code;
  let d = ''; try { d = describe(g, o); } catch { /* described as far as it can be */ }
  return `${s.sponsor === 'pos' ? 'the house' : sponsorName(g, o)}: ${s.name.toLowerCase()}${d ? ` (${d})` : ''}`;
}
/** What changed at the desk since the assistant last looked, in words. Empty when nothing did. */
export function meanwhile(a: Aide): string[] {
  const was = a.last(), g = a.view(), out: string[] = []; if (!was || !g) return out;
  if (was.turn !== g.turn) return ['The courier has ridden since you last looked: this is a new month. Begin with sit_down.'];
  const now = g.pos[g.player].orders, t = a.table();
  if (t.taken && t.taken.by === 'desk' && was.taken !== `${t.taken.key}:${t.taken.uids.join()}`) { const p = t.plans.find(x => x.key === t.taken!.key); out.push(`The player took plan ${t.taken.key}${p ? `, ${p.name}` : ''}, on the screen. Its orders are on the desk.`); }
  const mine = new Set(t.taken?.by === 'desk' ? t.taken.uids : []);
  for (const o of now) { const old = was.orders.find(x => x.uid === o.uid); if (mine.has(o.uid)) continue; if (!old) out.push(`By their own hand: ${brief(g, o)}.`); else if (!same(old, o)) out.push(`Changed by their own hand: ${brief(g, o)}.`); }
  for (const o of was.orders) if (!now.some(x => x.uid === o.uid)) out.push(`Taken back by their own hand: ${brief(g, o)}.`);
  if (t.chapter !== was.chapter) out.push(`The player turned to the chapter "${t.chapter}".`);
  const s = a.strategy(), way = WAYS.find(w => w.id === s.way);
  if (s.way !== was.way && way) out.push(`They chose how to play on the screen: "${way.name}" (${way.id}). Call sit_down if you have not begun, and follow that way.`);
  if (s.course !== was.course) out.push(`They set the course of the house to "${s.course || 'none'}" on the screen.`);
  const e = a.eye(); if (e && (e.what !== was.eye?.what || e.id !== was.eye?.id)) out.push(`They are looking at ${eyeName(g, e)}.`);
  return out.slice(0, 14);
}
export function eyeName(g: Game, e: { what: string; id: number } | null): string {
  if (!e) return 'nothing: their desk is not open';
  const c = g.chars[e.id], f = g.forces[e.id];
  return e.what === 'character' && c ? `${c.name} (C${c.id})` : (e.what === 'holding' || e.what === 'force') && f ? `${f.name} (F${f.id})` : e.what === 'people' ? 'the people of the house' : e.what === 'house' ? 'the house itself' : e.what === 'past' ? 'last month in pictures' : e.what === 'battle' ? 'a battle' : 'the map';
}
