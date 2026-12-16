import type { Force, Game, Order, Position } from './types';
import { DIRS, dateStr, maxMP, ownChars, ownForces, soldiers } from './util';
import { SPECS, exec } from './orders';
import { feed, payDay, produce } from './turn';
import { trimPath } from './ai';

// The months ahead, as far as a clerk can reckon them. A copy of the house is run forward with the orders on the
// desk: the trades, the stores, the works, the mouths, and the pay. Nothing that hangs on a die or on another
// house is reckoned: no battle, no theft, no market swinging, no enemy at the gate. The house itself is not touched.

export interface HoldingOutlook {
  id: number; name: string; food: number; made: number; eaten: number; hungry: boolean;
  /** Food that forces standing here took from the granary this month, by force. Not counted in `eaten`. */
  fed: { id: number; name: string; n: number }[];
  pop: number; unrest: number; prosperity: number; crowns: number; soldiers: number;
  /** What the labourers have in hand, each with how far along it is, from 0 to 1. */
  works: { kind: string; done: number }[];
}
export interface ForceOutlook { id: number; name: string; food: number; soldiers: number; short: boolean; x: number; y: number }
export interface OutlookNote { t: string; tone: 'good' | 'bad' | 'info'; unit?: number }
export interface MonthOutlook {
  turn: number; date: string;
  crowns: number; income: number; pay: number; unpaid: boolean;
  holdings: HoldingOutlook[]; forces: ForceOutlook[]; notes: OutlookNote[];
}
export interface Outlook { crowns: number; months: MonthOutlook[] }

/** Orders whose outcome is certain and bears on the stores, the purse, or the muster. Only these are carried out in a forecast. */
const SURE = new Set(['B2', 'B4', 'B5', 'B18', 'E1', 'E2', 'E3', 'E4', 'E5', 'C2', 'C4', 'K1', 'K2', 'K3', 'M7', 'M8', 'M12', 'P1', 'P2', 'P3']);

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/** Where a march ends this month, if nothing bars the way. */
function marchEnd(g: Game, f: Force, o: Order): [number, number] {
  const mode = String(o.p.mode || 'march'), path = trimPath(g, f, String(o.p.path || ''), mode === 'forced' ? 1.3 : mode === 'stealth' ? 0.7 : 1);
  let x = f.x, y = f.y;
  for (const ch of path) { const k = +ch - 1; if (!(k >= 0 && k < 8)) break; x += DIRS[k][0]; y += DIRS[k][1]; }
  return [x, y];
}

/** A copy of the game in which the house, and everything standing where it stands or marches to, can be changed freely. */
function sandbox(g: Game, id: number, orders: Order[]): Game {
  const cells = new Set<number>();
  for (const f of ownForces(g, id)) cells.add(f.y * g.w + f.x);
  for (const o of orders) { const f = g.forces[o.who]; if (o.code === 'V1' && f && f.pos === id && f.type === 'field') { const [x, y] = marchEnd(g, f, o); cells.add(y * g.w + x); } }
  const forces: Game['forces'] = {}, chars: Game['chars'] = {};
  for (const f of Object.values(g.forces)) forces[f.id] = f.pos === id || cells.has(f.y * g.w + f.x) ? copy(f) : f;
  for (const c of Object.values(g.chars)) chars[c.id] = c.pos === id || forces[c.force] !== g.forces[c.force] ? copy(c) : c;
  const pos = g.pos.map(q => (q.id === id
    ? { ...q, regard: { ...q.regard }, feats: { ...q.feats }, vote: { ...q.vote }, orders: [], reports: [] } as Position
    : { ...q, regard: { ...q.regard } }));
  return { ...g, pos, forces, chars, cur: undefined, sealed: false, spent: {} };
}

function notesOf(s: Game, id: number): OutlookNote[] {
  const out: OutlookNote[] = [];
  for (const sec of s.cur?.[id]?.sections || []) {
    if (sec.id !== 'holdings' && sec.id !== 'forces' && sec.id !== 'overview') continue;
    for (const e of sec.entries) {
      if (e.k !== 'p' || !e.tone || /work begins/.test(e.t)) continue;
      const m = /^F(\d+)$/.exec(e.ref || ''), named = m ? undefined : ownForces(s, id).find(f => e.t.includes(f.name));
      out.push({ t: e.t, tone: e.tone, unit: m ? +m[1] : named?.id });
    }
  }
  return out;
}

/**
 * Runs the house forward for some months with these orders and says how it would stand after each.
 * `probe` is shown the copy after every month, for whoever wants to measure more on it.
 */
export function forecast(g: Game, id: number, orders: Order[], months = 6, probe?: (s: Game, month: number) => void): Outlook {
  const out: Outlook = { crowns: g.pos[id]?.crowns ?? 0, months: [] };
  if (!g.pos[id] || g.over) return out;
  const s = sandbox(g, id, orders), P = s.pos[id];
  for (let k = 0; k < months; k++) {
    const c0 = P.crowns;
    s.cur = { [id]: { turn: s.turn, date: dateStr(s), sections: [] } };
    for (const c of ownChars(s, id)) c.acts = c.state === 'ok' ? (c.main ? 3 : 2) : 0;
    for (const f of ownForces(s, id)) { f.moved = false; f.milDone = false; f.mode = 'march'; f.mp = f.type === 'field' ? maxMP(s, f) : 0; if (f.mil === 'patrol' || f.mil === 'camp') f.mil = ''; delete f.guard; if (f.loc) f.loc.waresSold = 0; }
    if (k === 0) {
      const run = (phase: string, when?: string) => {
        for (const o of orders) {
          const spec = SPECS[o.code]; if (!spec || spec.phase !== phase) continue;
          if (when && (o.p.when || (phase === 'mil' ? 'post' : 'pre')) !== when) continue;
          if (o.code === 'V1') { const f = s.forces[o.who]; if (f && f.pos === id && f.type === 'field') { const [x, y] = marchEnd(s, f, o); if (x !== f.x || y !== f.y) { f.x = x; f.y = y; f.moved = true; } } continue; }
          if (SURE.has(o.code)) exec(s, id, o);
        }
      };
      run('basic'); run('act', 'pre'); run('mil', 'pre'); run('move'); run('mil', 'post'); run('act', 'post'); run('prod');
    }
    const mine = ownForces(s, id), locs = mine.filter(f => f.type === 'location'), fields = mine.filter(f => f.type === 'field');
    for (const L of locs) produce(s, L, true);
    const fed: Record<number, { id: number; name: string; n: number }[]> = {};
    for (const f of fields) {
      const L = locs.find(x => x.x === f.x && x.y === f.y), before = L ? L.stock.food || 0 : 0;
      feed(s, f);
      if (L) { const n = Math.round(before - (L.stock.food || 0)); if (n > 0) (fed[L.id] ||= []).push({ id: f.id, name: f.name, n }); }
    }
    payDay(s, P);
    const notes = notesOf(s, id), short = new Set(notes.filter(n => /short of food/.test(n.t)).map(n => n.unit));
    out.months.push({
      turn: s.turn, date: dateStr(s), crowns: P.crowns, income: P.crowns - c0, pay: P.feats.pay || 0,
      unpaid: notes.some(n => /gone unpaid/.test(n.t)),
      holdings: locs.filter(L => L.pos === id).map(L => ({
        id: L.id, name: L.name, food: Math.round(L.stock.food || 0), made: L.loc!.last?.food || 0, eaten: L.loc!.last?.eat || 0,
        hungry: notes.some(n => n.unit === L.id && /^HUNGER/.test(n.t)), fed: fed[L.id] || [], pop: Math.round(L.loc!.pop), unrest: Math.round(L.loc!.unrest), prosperity: Math.round(L.loc!.prosperity),
        crowns: L.loc!.last?.crowns || 0, soldiers: soldiers(L), works: L.loc!.works.map(w => ({ kind: w.kind, done: w.done / w.need })),
      })),
      forces: fields.filter(f => s.forces[f.id]).map(f => ({ id: f.id, name: f.name, food: Math.round(f.stock.food || 0), soldiers: soldiers(f), short: short.has(f.id), x: f.x, y: f.y })),
      notes,
    });
    probe?.(s, k);
    s.turn++;
  }
  delete s.cur;
  return out;
}
