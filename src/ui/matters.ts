import { SPECS, allForces, defStr, dist, findPath, fmt, forceStr, forecast, hostile, locAt, needOf, ownChars, ownForces, soldiers, trimPath, workName, type Force, type Game, type Order, type Outlook, type Position } from '../engine';
import { roleOf, theyDo } from '../net/roles';
import type { Chapter, Mark, Table, TablePlan } from '../net/table';
import { AHEAD, warningsOf, withOrders } from './ahead';
import { advised, matters, takeAll, type Matter, type Option, type Plan } from './advisors';
import { endOf, follow, marchOf, milOf, place, plannedActs, seatsOf } from './counsel';

// The month as a sitting at the table: which decisions belong to which stop, which one of them is the question of the
// month, and what a choice changes, told in signs and numbers. The desk draws from this and the assistant reads it, so
// both speak of the same choices by the same names.

// ---------- which stop a decision belongs to ----------
const CHAPTER_OF: Record<string, Chapter> = { month: 'host', soldiers: 'host', supply: 'host', house: 'host', do: 'people', work: 'land', levy: 'land', build: 'land', market: 'land' };
export const chapterOf = (m: Matter): Chapter => CHAPTER_OF[m.key.split(':')[0]] || 'land';
export const mattersIn = (ms: Matter[], ch: Chapter) => ms.filter(m => chapterOf(m) === ch);
/** The decisions of a stop that are still open and on which the council has something to say. */
export const openIn = (ms: Matter[], ch: Chapter) => mattersIn(ms, ch).filter(m => !m.settled && m.options.some(advised));

// ---------- choices by name ----------
/** What tells two choices with the same order code apart. */
function twist(o: Option): string {
  const x = o.orders[o.orders.length - 1], p = x.p;
  return String(x.code === 'C1' ? p.what : x.code === 'E2' ? p.kind : x.code === 'B19' ? p.contest : x.code === 'P1' ? o.seat : x.code === 'P3' ? `${p.rations}-${p.tax}` : /^M[12349]$/.test(x.code) ? p.target : x.code === 'V1' ? p.path : '');
}
/** The name a choice goes by between the desk, the assistant, and the server: the same as long as the choice is on offer. */
export function choiceId(m: Matter, o: Option): string {
  const base = (x: Option) => [m.key, x.orders[x.orders.length - 1].code, twist(x)].filter(Boolean).join(':');
  const mine = base(o), twins = m.options.filter(x => base(x) === mine), k = twins.indexOf(o);
  return k > 0 ? `${mine}:${k + 1}` : mine;
}
export function findChoice(ms: Matter[], id: string): { m: Matter; o: Option } | undefined {
  for (const m of ms) for (const o of m.options) if (choiceId(m, o) === id) return { m, o };
  return undefined;
}

// ---------- ventures: what a force could go after ----------
export interface Venture { target: Force; provinces: number; months: number; /** Your strength for each one of theirs. */ odds: number; orders: Order[]; code: string; owner: string }
const LANDED = ['M1', 'M4', 'M3'];
/** What a force could reach within a few months and take, clear, or drive off, the nearest and weakest first. */
export function venturesOf(g: Game, P: Position, f: Force, max = 4): Venture[] {
  if (f.type !== 'field' || !soldiers(f)) return [];
  const mine = forceStr(g, f), out: Venture[] = [];
  const known = allForces(g).filter(t => t.pos !== P.id && t.x >= 0 && !!P.explored[t.y * g.w + t.x] && dist(t.x, t.y, f.x, f.y) <= 9
    && (t.type === 'lair' || (t.type === 'location' ? t.pos === 0 || hostile(g, P.id, t.pos) : hostile(g, P.id, t.pos))));
  for (const t of known.sort((a, b) => dist(a.x, a.y, f.x, f.y) - dist(b.x, b.y, f.x, f.y)).slice(0, 14)) {
    const code = t.type === 'location' ? (P.arch === 'hero' ? 'M2' : 'M1') : t.type === 'lair' ? 'M4' : 'M3';
    const here = t.x === f.x && t.y === f.y, r = here ? null : findPath(g, f.x, f.y, t.x, t.y, P.explored); if (!here && !r) continue;
    const step = r ? trimPath(g, f, r.path, 1).slice(0, 60) : '', there = here || (!!r && step.length >= r.path.length);
    if (!here && !step) continue;
    const orders: Order[] = [];
    if (step) orders.push({ uid: 0, code: 'V1', who: f.id, p: { path: step, mode: 'march' } });
    if (there) orders.push({ uid: 0, code, who: f.id, p: { target: t.id, when: here ? 'pre' : 'post' } });
    const months = here ? 1 : Math.max(1, Math.ceil(r!.path.length / Math.max(1, step.length)));
    out.push({ target: t, provinces: r ? r.path.length : 0, months, odds: mine / Math.max(1, t.type === 'location' ? defStr(g, t) : forceStr(g, t)), orders, code, owner: t.type === 'lair' ? '' : g.pos[t.pos]?.name || '' });
  }
  return out.sort((a, b) => (b.odds >= 1 ? 1 : 0) - (a.odds >= 1 ? 1 : 0) || a.months - b.months || LANDED.indexOf(a.code) - LANDED.indexOf(b.code) || b.odds - a.odds).slice(0, max);
}
/** The month's decisions with the ventures of each force among its choices, for whoever wants the whole of what could be done. */
export function agendaOf(g: Game, P: Position, plan: Plan): Matter[] {
  const ms = matters(g, P, plan);
  for (const m of ms) {
    if (m.key.split(':')[0] !== 'month') continue;
    const f = g.forces[m.unit]; if (!f) continue;
    for (const v of venturesOf(g, P, f)) {
      const last = v.orders[v.orders.length - 1];
      if (m.options.some(o => o.orders.some(x => x.code === v.code && +x.p.target === v.target.id) || (last.code === 'V1' && o.orders.length === 1 && o.orders[0].code === 'V1' && String(o.orders[0].p.path) === String(last.p.path)))) continue;
      const verb = v.code === 'M4' ? 'Clear' : v.code === 'M3' ? 'Drive off' : v.code === 'M2' ? 'Sack' : 'Take';
      m.options.push({
        key: `${m.key}:v${v.target.id}`, unit: m.unit, unitName: m.unitName, unitKind: m.unitKind, bold: true, steady: false, score: v.odds >= 1.2 ? 3 : 1,
        seat: v.code === 'M4' ? 'name' : 'host', tags: [v.code === 'M4' ? 'fame' : 'reach'], orders: v.orders, title: `${verb} ${v.target.name}`,
        why: `${v.provinces ? `${v.provinces} ${v.provinces === 1 ? 'province' : 'provinces'} away, ${v.months === 1 ? 'reached this month' : `about ${v.months} months on the road`}. ` : 'It stands right here. '}${oddsLine(v.odds)}${v.code === 'M4' ? ' What its hoard holds is not known, so it is not in the reckoning.' : ''}`,
      });
    }
  }
  return ms;
}
const oddsLine = (r: number) => (r >= 1.6 ? 'Your force is clearly the stronger.' : r >= 1.2 ? 'Your force is the stronger, though not by much.' : r >= 0.85 ? 'The two are about even.' : 'Your force is the weaker.');

// ---------- what a choice changes, in signs ----------
const signed = (n: number) => `${n > 0 ? '+' : '−'}${fmt(Math.abs(Math.round(n)))}`;
/** The few things that change when one outlook takes the place of another: coin, food, soldiers, works, and any trouble that comes or goes. */
export function marksOf(base: Outlook, alt: Outlook): Mark[] {
  const out: Mark[] = [], B = base.months, A = alt.months, n = Math.min(A.length, B.length); if (!n) return out;
  const last = n - 1, d0 = A[0].crowns - B[0].crowns, rate = last ? (A[last].crowns - B[last].crowns - d0) / last : 0;
  const big = Math.max(5, base.crowns * 0.01);
  if (Math.abs(d0) >= big) out.push({ icon: 'coin', text: signed(d0), tone: d0 > 0 ? 'good' : 'info', title: `${signed(d0)} crowns this month` });
  if (Math.abs(rate) >= 3) out.push({ icon: 'coin', text: `${signed(rate)}/mo`, tone: rate > 0 ? 'good' : 'info', title: `${signed(rate)} crowns a month after this one` });
  const men = (m: Outlook['months'][0]) => m.holdings.reduce((s, h) => s + h.soldiers, 0) + m.forces.reduce((s, f) => s + f.soldiers, 0), dm = men(A[0]) - men(B[0]);
  if (Math.abs(dm) >= 1) out.push({ icon: 'sword', text: signed(dm), tone: dm > 0 ? 'good' : 'info', title: `${signed(dm)} soldiers` });
  const net = (m: Outlook['months'][0]) => m.holdings.reduce((s, h) => s + h.made - h.eaten, 0), k = Math.min(1, last), df = net(A[k]) - net(B[k]);
  if (Math.abs(df) >= 5) out.push({ icon: 'wheat', text: `${signed(df)}/mo`, tone: df > 0 ? 'good' : 'info', title: `${signed(df)} food a month` });
  for (const h of A[0].holdings) {
    const was = B[0].holdings.find(x => x.id === h.id);
    for (const w of h.works) if (!was?.works.some(x => x.kind === w.kind)) {
      const end = A.findIndex(m => !m.holdings.find(x => x.id === h.id)?.works.some(x => x.kind === w.kind)), done = A[last].holdings.find(x => x.id === h.id)?.works.find(x => x.kind === w.kind)?.done || 0;
      const months = end >= 0 ? end + 1 : done > 0.02 ? Math.min(99, Math.ceil(n / done)) : 99;
      out.push({ icon: 'hammer', text: `${months >= 99 ? '99+' : months} mo`, tone: months > 24 ? 'bad' : 'info', title: `${h.name}: ${workName(w.kind)}, done in about ${months} months at this pace` });
    }
    const a = A[last].holdings.find(x => x.id === h.id), b = B[last].holdings.find(x => x.id === h.id);
    if (a && b && Math.abs(a.prosperity - b.prosperity) >= 2) out.push({ icon: 'star', text: signed(a.prosperity - b.prosperity), tone: a.prosperity > b.prosperity ? 'good' : 'bad', title: `Prosperity of ${h.name} in ${n} months: ${a.prosperity} instead of ${b.prosperity}` });
    if (a && b && Math.abs(a.unrest - b.unrest) >= 3) out.push({ icon: 'flame', text: signed(a.unrest - b.unrest), tone: a.unrest < b.unrest ? 'good' : 'bad', title: `Unrest in ${h.name} in ${n} months: ${a.unrest} instead of ${b.unrest}` });
  }
  const bad = (o: Outlook) => new Map(warningsOf(o).filter(w => w.tone === 'bad').map(w => [w.key, w])), wa = bad(alt), wb = bad(base);
  for (const [key, w] of wa) { const was = wb.get(key); if (!was || w.month < was.month) out.unshift({ icon: 'skull', text: `${w.month + 1} mo`, tone: 'bad', title: w.text }); }
  for (const [key, w] of wb) { const now = wa.get(key); if (!now || now.month > w.month) out.unshift({ icon: 'shield', text: now ? `${now.month + 1} mo` : 'safe', tone: 'good', title: now ? `Put off: ${now.text}` : `No longer: ${w.text}` }); }
  return out;
}
/** The odds and the road of a march or a fight, which the forecast says nothing of. */
export function roadMarks(g: Game, P: Position, orders: Order[]): Mark[] {
  const out: Mark[] = [];
  for (const o of orders) {
    const f = g.forces[o.who];
    if (o.code === 'V1' && f) { const e = endOf(f, String(o.p.path || '')), L = locAt(g, e[0], e[1]); out.push({ icon: 'march', text: L ? L.name : `${String(o.p.path || '').length}`, tone: 'info', title: `${f.name} marches ${String(o.p.path || '').length} provinces${L ? ` to ${L.name}` : ''}` }); }
    else if (/^M[12349]$/.test(o.code) && f) {
      const t = g.forces[+o.p.target]; if (!t) continue;
      const r = forceStr(g, f) / Math.max(1, t.type === 'location' ? defStr(g, t) : forceStr(g, t));
      out.push({ icon: 'sword', text: r >= 9.95 ? '10+ : 1' : `${r.toFixed(1)} : 1`, tone: r >= 1.2 ? 'good' : r >= 0.85 ? 'info' : 'bad', title: `${f.name} is ${r.toFixed(1)} times as strong as ${t.name}, as far as the house knows` });
    } else { const s = SPECS[o.code]; let p: number | null | undefined; try { p = s?.odds?.(g, o); } catch { p = null; } if (typeof p === 'number') out.push({ icon: 'die', text: `${needOf(p)}+`, tone: p >= 65 ? 'good' : p >= 35 ? 'info' : 'bad', title: `Succeeds on ${needOf(p)} or more of twenty, ${p} times in a hundred` }); }
  }
  return out;
}
/** Everything worth a sign about some orders laid on the desk as it stands. */
export function marksFor(g: Game, P: Position, base: Outlook, orders: Order[], max = 4): Mark[] {
  const road = roadMarks(g, P, orders), sure = marksOf(base, forecast(g, P.id, withOrders(P, orders), AHEAD));
  return [...road, ...sure].slice(0, max);
}

// ---------- the question of the month ----------
export interface Question { m: Matter; ask: string; why: string; options: Option[] }
/** The one decision worth the player's own time: where the stakes are high and the seats of the council pull apart. */
export function questionOf(g: Game, P: Position, ms: Matter[], outlook: Outlook): Question | null {
  const warned = new Map(warningsOf(outlook).filter(w => w.tone === 'bad' && w.unit).map(w => [w.unit!, w]));
  let best: { q: Question; v: number } | null = null; const role = roleOf(P.arch);
  for (const m of ms) {
    if (m.settled || m.options.length < 2) continue;
    const fam = m.key.split(':')[0], top = m.options[0], bold = m.options.find(o => o.bold && o.score >= 3), other = m.options.find(o => o.seat !== top.seat && o.score >= 3), w = fam !== 'do' && fam !== 'house' ? warned.get(m.unit) : undefined;
    const v = (w ? 7 : 0) + (bold ? 5 : 0) + (fam === 'month' ? 3 : fam === 'build' ? 4 : fam === 'house' ? 1 : 0) + (other ? 2 : 0) + (advised(top) ? 1 : 0) - (fam === 'do' ? 3 : 0);
    if (best && v <= best.v) continue;
    const options: Option[] = [];
    for (const o of [top, other, bold, ...m.options.filter(x => x.bold && x.score >= 3), ...m.options]) if (o && !options.includes(o) && options.length < 3) options.push(o);
    const why = w ? w.text : bold && other ? `${theyDo(role, 'do')} not agree.` : bold ? 'It could end in a fight.' : other ? 'Two of them want different things.' : '';
    best = { v, q: { m, ask: m.ask, why, options } };
  }
  return best?.q || null;
}
/** The question of the month as plans for the table, each spoken for by the seat that wants it. */
export function plansFrom(g: Game, P: Position, q: Question, base: Outlook): TablePlan[] {
  const seats = seatsOf(g, P);
  return q.options.map((o, i) => ({ key: 'ABC'[i], name: o.title, line: o.why, who: seats[o.seat]?.id || 0, orders: o.orders.map(x => ({ ...x, uid: 0 })), marks: marksFor(g, P, base, o.orders) }));
}

// ---------- taking a plan ----------
/** Puts a plan on the desk. The orders of a plan taken before come off first, so changing one's mind leaves nothing behind. Returns the uids it wrote. */
export function takePlan(P: Position, plan: { orders: Order[] }, before?: Table['taken']): number[] {
  if (before) P.orders = P.orders.filter(o => !before.uids.includes(o.uid));
  return plan.orders.map(o => place(P, { ...o, uid: 0, p: { ...o.p } }));
}

// ---------- what the council fills in ----------
/** Has the council give its peaceful orders for one stop of the month, or for all of it. Returns what it wrote, in words. */
export const fillIn = (g: Game, P: Position, plan: Plan, ch?: Chapter): string[] => takeAll(g, P, plan, ch && (m => chapterOf(m) === ch)).map(x => x.o.title);
/** How far a stop of the month is along: what is open, and what has orders. */
export function standing(g: Game, P: Position, ms: Matter[], ch: Chapter): { open: number; done: number } {
  if (ch === 'people') { const cs = ownChars(g, P.id).filter(c => c.state === 'ok'), open = cs.filter(c => plannedActs(P, c) === 0).length; return { open, done: cs.length - open }; }
  if (ch === 'host') { const fs = ownForces(g, P.id).filter(f => f.type === 'field'), open = fs.filter(f => !marchOf(P, f.id) && !milOf(P, f.id)).length; return { open, done: fs.length - open }; }
  if (ch === 'land') { const all = mattersIn(ms, 'land'), open = openIn(ms, 'land').length; return { open, done: all.filter(m => m.settled).length }; }
  return { open: 0, done: 0 };
}
