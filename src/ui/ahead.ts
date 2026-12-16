import { fmt, forecast, workName, type Game, type MonthOutlook, type Order, type Outlook, type Position } from '../engine';
import { place } from './counsel';
import { goalsOf } from './advisors';

// What the months ahead hold if the orders on the desk stand, and what one more order would change in them.
// Everything here is read off the engine's forecast: certain things only, nothing that hangs on a die.

/** How many months the clerks reckon ahead. */
export const AHEAD = 6;

/** The orders on the desk with some more laid on them, each taking the place of whatever it supersedes. */
export function withOrders(P: Position, extra: Order[], but?: number | null): Order[] {
  const desk = { orders: P.orders.filter(o => o.uid !== but).map(o => ({ ...o, p: { ...o.p } })) } as Position;
  for (const o of extra) place(desk, { ...o, p: { ...o.p } });
  return desk.orders;
}

export interface Ahead { outlook: Outlook; /** For each goal of the house, the month (0 is this one) in which it is reached on this course. */ eta: Record<string, number> }
/** The outlook for the orders on the desk, with when each goal of the house would be reached. */
export function aheadOf(g: Game, P: Position): Ahead {
  const goals = goalsOf(g, P), eta: Record<string, number> = {};
  const outlook = forecast(g, P.id, P.orders, AHEAD, (s, k) => {
    for (const x of goalsOf(s, s.pos[P.id])) { const mine = goals.find(y => y.id === x.id); if (mine && !(x.id in eta) && mine.now < mine.target && x.now >= mine.target) eta[x.id] = k; }
  });
  return { outlook, eta };
}

/** A month of the outlook in words a newcomer can count: this month, next month, in three months. */
export const whenOf = (k: number) => (k <= 0 ? 'this month' : k === 1 ? 'next month' : `in ${k + 1} months`);
const monthOf = (m: MonthOutlook) => m.date.split(',')[0];

export interface Warning { key: string; month: number; text: string; tone: 'bad' | 'good' | 'info'; unit?: number }
/** What the outlook holds that the player should know of: the first month of each trouble, and each work finished. */
export function warningsOf(o: Outlook): Warning[] {
  const out: Warning[] = [], seen = new Set<string>();
  const add = (w: Warning) => { if (!seen.has(w.key)) { seen.add(w.key); out.push(w); } };
  o.months.forEach((m, k) => {
    const when = k > 1 ? `${whenOf(k)}, in ${monthOf(m)}` : whenOf(k);
    if (m.unpaid) add({ key: 'unpaid', month: k, tone: 'bad', unit: 0, text: `The treasury runs dry ${when}. The soldiers go unpaid and lose heart.` });
    for (const h of m.holdings) {
      if (h.hungry) add({ key: `hunger:${h.id}`, month: k, tone: 'bad', unit: h.id, text: `${h.name} runs out of food ${when}. People starve or leave.` });
      if (h.unrest >= 60) add({ key: `unrest:${h.id}`, month: k, tone: 'bad', unit: h.id, text: `Unrest in ${h.name} passes sixty ${when}. Past ninety a holding rises against you.` });
    }
    for (const f of m.forces) if (f.short) add({ key: `short:${f.id}`, month: k, tone: 'bad', unit: f.id, text: `${f.name} runs out of food ${when}. Soldiers desert.` });
    for (const n of m.notes) { const w = /^(.+?): the work is finished \((.+)\)\.$/.exec(n.t); if (w) add({ key: `work:${n.unit}:${w[2]}`, month: k, tone: 'good', unit: n.unit, text: `${w[1]}: the labourers finish the work ${when} (${w[2]}).` }); }
  });
  return out.sort((a, b) => (a.tone === 'bad' ? 0 : 1) - (b.tone === 'bad' ? 0 : 1) || a.month - b.month);
}

export interface Effect { text: string; tone: 'good' | 'bad' | 'info' }
const signed = (n: number) => `${n > 0 ? '+' : '−'}${fmt(Math.abs(Math.round(n)))}`;
/** What changes in the months ahead when one outlook takes the place of another: the few things worth saying, the gravest first. */
export function effectsOf(base: Outlook, alt: Outlook, max = 4): Effect[] {
  const out: Effect[] = [], B = base.months, A = alt.months, n = Math.min(A.length, B.length);
  if (!n) return out;
  const last = n - 1;
  // troubles that come, go, or move
  const wb = new Map(warningsOf(base).filter(w => w.tone === 'bad').map(w => [w.key, w])), wa = new Map(warningsOf(alt).filter(w => w.tone === 'bad').map(w => [w.key, w]));
  for (const [k, w] of wa) { const was = wb.get(k); if (!was) out.push({ tone: 'bad', text: w.text }); else if (w.month < was.month) out.push({ tone: 'bad', text: `Sooner than before: ${w.text[0].toLowerCase()}${w.text.slice(1)}` }); }
  for (const [k, w] of wb) {
    const now = wa.get(k), what = w.key === 'unpaid' ? 'The treasury no longer runs dry' : w.key.startsWith('hunger') ? `${w.text.split(' runs out')[0]} no longer runs out of food` : w.key.startsWith('short') ? `${w.text.split(' runs out')[0]} no longer runs out of food` : `Unrest${w.text.slice(6).split(' passes')[0]} stays under sixty`;
    if (!now) out.push({ tone: 'good', text: `${what} within ${AHEAD} months.` });
    else if (now.month > w.month) out.push({ tone: 'good', text: `${what} until ${whenOf(now.month).replace(/^in /, '')}${now.month > 1 ? ' from now' : ''}.` });
  }
  // the purse
  const d0 = A[0].crowns - B[0].crowns, dN = A[last].crowns - B[last].crowns, rate = last ? (dN - d0) / last : 0;
  if (Math.abs(d0) >= 1 || Math.abs(dN) >= 1) {
    const parts: string[] = [];
    if (Math.abs(d0) >= 1) parts.push(`${signed(d0)} crowns this month`);
    if (Math.abs(rate) >= 1) parts.push(`${parts.length ? 'then ' : ''}${signed(rate)}${parts.length ? '' : ' crowns'} a month${parts.length ? ' after' : ''}`);
    if (parts.length) out.push({ tone: dN > 0 ? 'good' : 'info', text: `Treasury: ${parts.join(', ')}. In ${AHEAD} months it stands at ${fmt(A[last].crowns)} instead of ${fmt(B[last].crowns)}.` });
  }
  // works begun
  for (const h of A[0].holdings) {
    const was = B[0].holdings.find(x => x.id === h.id);
    for (const w of h.works) {
      if (was?.works.some(x => x.kind === w.kind)) continue;
      const k = A.findIndex(m => !m.holdings.find(x => x.id === h.id)?.works.some(x => x.kind === w.kind)), end = A[last].holdings.find(x => x.id === h.id)?.works.find(x => x.kind === w.kind);
      out.push(k >= 0 ? { tone: 'good', text: `${h.name}: the work is finished ${whenOf(k)} (${workName(w.kind)}).` } : { tone: 'info', text: `${h.name}: the work is ${Math.round((end?.done || 0) * 100)} in a hundred done after ${AHEAD} months (${workName(w.kind)}). More labourers would speed it.` });
    }
  }
  // the granaries, the muster, the mood, the people
  const men = (m: MonthOutlook) => m.holdings.reduce((s, h) => s + h.soldiers, 0) + m.forces.reduce((s, f) => s + f.soldiers, 0);
  const dm = men(A[0]) - men(B[0]), dp = n > 1 ? A[1].pay - B[1].pay : A[0].pay - B[0].pay;
  if (Math.abs(dm) >= 1) out.push({ tone: 'info', text: `${signed(dm)} soldiers${Math.abs(dp) >= 1 ? `, and their pay comes to ${signed(dp)} crowns a month` : ''}.` });
  for (const h of A[last].holdings) {
    const was = B[last].holdings.find(x => x.id === h.id); if (!was) continue;
    const a1 = A[Math.min(1, last)].holdings.find(x => x.id === h.id), b1 = B[Math.min(1, last)].holdings.find(x => x.id === h.id);
    const df = a1 && b1 ? (a1.made - a1.eaten) - (b1.made - b1.eaten) : 0;
    if (Math.abs(df) >= Math.max(3, was.eaten * 0.02)) {
      // when the granary is empty either way, the difference went into the mouths of a force standing here: say where it shows
      const baggage = A[last].forces.map(f => ({ f, was: B[last].forces.find(x => x.id === f.id) })).filter(x => x.was && Math.abs(x.f.food - x.was.food) >= 1);
      const end = h.food === was.food && baggage.length
        ? `The granary still ends empty, because ${baggage.map(x => x.f.name).join(' and ')} ${baggage.length > 1 ? 'eat' : 'eats'} from it, but in ${AHEAD} months ${baggage.map(x => `${x.f.name} carries ${fmt(x.f.food)} food instead of ${fmt(x.was!.food)}`).join(', and ')}.`
        : h.food === was.food ? `In ${AHEAD} months the granary holds ${fmt(h.food)} either way.` : `In ${AHEAD} months the granary holds ${fmt(h.food)} instead of ${fmt(was.food)}.`;
      out.push({ tone: df > 0 ? 'good' : 'info', text: `Food in ${h.name}: ${signed(df)} a month. ${end}` });
    }
    if (Math.abs(h.unrest - was.unrest) >= 3) out.push({ tone: h.unrest < was.unrest ? 'good' : 'info', text: `Unrest in ${h.name}: ${h.unrest} instead of ${was.unrest} after ${AHEAD} months.` });
    if (Math.abs(h.prosperity - was.prosperity) >= 3) out.push({ tone: h.prosperity > was.prosperity ? 'good' : 'info', text: `Prosperity in ${h.name}: ${h.prosperity} instead of ${was.prosperity} after ${AHEAD} months.` });
    if (Math.abs(h.pop - was.pop) >= Math.max(10, was.pop * 0.01)) out.push({ tone: h.pop > was.pop ? 'good' : 'info', text: `People in ${h.name}: ${fmt(h.pop)} instead of ${fmt(was.pop)} after ${AHEAD} months.` });
  }
  return out.slice(0, max);
}
