import { useMemo } from 'preact/hooks';
import { fmt, forecast, type MonthOutlook, type Order } from '../engine';
import { useUI } from './ctx';
import { BOLD } from './counsel';
import { SeatFace, useGo } from './Seats';
import { AHEAD, effectsOf, warningsOf, whenOf, withOrders } from './ahead';

// The months ahead, shown: a card for the council's page, a strip for a holding or a force, and a few lines under
// any order that say what giving it would change. All of it is reckoned afresh whenever an order changes.

const short = (n: number) => (Math.abs(n) >= 10000 ? `${(n / 1000).toFixed(0)}k` : Math.abs(n) >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n)));
const initial = (m: MonthOutlook) => m.date.slice(0, 3);

/** What giving these orders would change in the months ahead, set against the orders already on the desk. */
export function Effects(p: { orders: Order[]; but?: number | null; label?: string }) {
  const ui = useUI(), { g, P } = ui;
  const sig = JSON.stringify(p.orders.map(o => [o.code, o.who, o.p]));
  const fx = useMemo(() => (ui.locked || !p.orders.length ? [] : effectsOf(ui.ahead.outlook, forecast(g, P.id, withOrders(P, p.orders, p.but), AHEAD), 3)), [ui.ahead, sig, p.but, ui.locked]);
  const fight = p.orders.some(o => BOLD.has(o.code));
  if (!fx.length && !fight) return null;
  const mark = (t: string) => `mark ${t === 'bad' ? 'bad' : t === 'good' ? 'fine' : 'idle'}`, list = (
    <ul class="fx">
      {fx.map((e, i) => <li key={i} class={`t-${e.tone}`}><span class={mark(e.tone)} /><span>{e.text}</span></li>)}
      {fight && <li class="t-info"><span class="mark idle" /><span>This risks a fight. No clerk can reckon how a fight ends, so nothing of it is counted here.</span></li>}
    </ul>);
  // beside a piece of advice the marks are enough, and the words are there for whoever opens them
  return p.label ? <div class="fx-box"><span class="fx-h">{p.label}</span>{list}</div>
    : <details class="fx-box"><summary>What changes{fx.map((e, i) => <span key={i} class={mark(e.tone)} title={e.text} />)}{fight && <span class="mark idle" title="This risks a fight" />}</summary>{list}</details>;
}

/** The order in hand, before it is given: what it would change. */
export function Foresight() {
  const ui = useUI();
  if (!ui.draft || ui.locked) return null;
  return <Effects orders={[ui.draft]} but={ui.editing} label="If you give this order" />;
}

/** Six months of one number as bars, each with its figure, so nothing hangs on colour alone. */
function Bars(p: { now: number; months: MonthOutlook[]; of: (m: MonthOutlook) => number; bad: (m: MonthOutlook) => boolean; label: string }) {
  const vals = [p.now, ...p.months.map(p.of)], top = Math.max(1, ...vals);
  return (
    <div class="bars6" role="img" aria-label={`${p.label}: now ${fmt(p.now)}, then ${p.months.map(m => `${m.date.split(',')[0]} ${fmt(p.of(m))}`).join(', ')}`}>
      {vals.map((v, i) => { const m = i ? p.months[i - 1] : undefined, bad = !!m && p.bad(m); return (
        <div class={`bar6 ${i === 0 ? 'now' : ''} ${bad ? 'bad' : ''}`} key={i} title={m ? `${m.date}: ${fmt(v)}` : `Now: ${fmt(v)}`}>
          <span class="bar6-n">{short(v)}</span>
          <span class="bar6-b"><i style={{ height: `${Math.max(v > 0 ? 4 : 0, v / top * 100)}%` }} /></span>
          <span class="bar6-m">{m ? initial(m) : 'Now'}</span>
        </div>); })}
    </div>
  );
}

/** The months ahead for the whole house: the purse, every granary, every baggage train, and whatever trouble is on the way. */
export function OutlookCard() {
  const ui = useUI(), { g, P } = ui, go = useGo(), o = ui.ahead.outlook, M = o.months;
  if (!M.length || g.over) return null;
  const warn = warningsOf(o), bad = warn.filter(w => w.tone === 'bad'), good = warn.filter(w => w.tone !== 'bad');
  const rate = Math.round((M[M.length - 1].crowns - o.crowns) / M.length), last = M[M.length - 1];
  const head = bad.length ? (bad.length === 1 ? 'One trouble on the way' : `${bad.length} troubles on the way`) : rate >= 0 ? 'The house holds its course' : 'The purse is draining';
  const locs = M[0].holdings, fields = M[0].forces.filter(f => f.soldiers > 0);
  const land = P.arch !== 'hero';
  return (
    <div class="course ahead">
      <span class="eyebrow">The months ahead</span>
      <div class="course-head"><SeatFace seat="purse" size={40} /><h3>{head}</h3></div>
      <p class="course-means">{ui.locked ? 'As your sealed orders stand' : 'As the orders on your desk stand'}, the treasury goes from {fmt(o.crowns)} to <b>{fmt(last.crowns)}</b> crowns in {AHEAD} months ({rate >= 0 ? '+' : '−'}{fmt(Math.abs(rate))} a month). Every order you give or take back changes this at once.</p>
      {bad.length > 0 && <div class="alarms">{bad.map(w => <button type="button" key={w.key} class="alarm bad" onClick={() => go(w.unit ?? 0)}><span class="mark bad" /><span>{w.text}</span></button>)}</div>}
      <h4>Crowns in the treasury</h4>
      <Bars label="Crowns in the treasury" now={o.crowns} months={M} of={m => m.crowns} bad={m => m.unpaid} />
      {land && locs.map(h => (
        <div key={h.id}>
          <h4>Food in {h.name}</h4>
          <Bars label={`Food in ${h.name}`} now={g.forces[h.id]?.stock.food || 0} months={M} of={m => m.holdings.find(x => x.id === h.id)?.food || 0} bad={m => !!m.holdings.find(x => x.id === h.id)?.hungry} />
        </div>))}
      {fields.map(f => (
        <div key={f.id}>
          <h4>Food with {f.name}</h4>
          <Bars label={`Food with ${f.name}`} now={g.forces[f.id]?.stock.food || 0} months={M} of={m => m.forces.find(x => x.id === f.id)?.food || 0} bad={m => !!m.forces.find(x => x.id === f.id)?.short} />
        </div>))}
      {good.length > 0 && <ul class="fx">{good.map(w => <li key={w.key} class="t-good"><span class="mark fine" /><span>{w.text}</span></li>)}</ul>}
      <p class="muted small">The clerks reckon only what is certain: trades, stores, works, mouths, and pay. No battle, theft, bargain, or move of another house is counted, and a force that eats from a holding’s granary is counted there.</p>
    </div>
  );
}

/** The months ahead for one holding or one force, small enough to sit beside its orders. */
export function UnitAhead(p: { unit: number }) {
  const ui = useUI(), { g } = ui, o = ui.ahead.outlook, M = o.months;
  if (!M.length || g.over) return null;
  const h = M[0].holdings.find(x => x.id === p.unit), f = M[0].forces.find(x => x.id === p.unit);
  if (!h && !f) return null;
  const warn = warningsOf(o).filter(w => w.unit === p.unit), end = M[M.length - 1];
  const hEnd = end.holdings.find(x => x.id === p.unit), fedN = h ? h.fed.reduce((t, x) => t + x.n, 0) : 0, net = h ? h.made - h.eaten - fedN : 0;
  return (
    <div class="unit-ahead">
      <span class="fx-h">The months ahead, as the orders stand</span>
      {h && <Bars label={`Food in ${h.name}`} now={g.forces[h.id]?.stock.food || 0} months={M} of={m => m.holdings.find(x => x.id === h.id)?.food || 0} bad={m => !!m.holdings.find(x => x.id === h.id)?.hungry} />}
      {f && <Bars label={`Food with ${f.name}`} now={g.forces[f.id]?.stock.food || 0} months={M} of={m => m.forces.find(x => x.id === f.id)?.food || 0} bad={m => !!m.forces.find(x => x.id === f.id)?.short} />}
      <ul class="fx">
        {h && <li class={net >= 0 ? 't-good' : 't-info'}><span class={`mark ${net >= 0 ? 'fine' : 'idle'}`} /><span>Food this month: {fmt(h.made)} made, {fmt(h.eaten)} eaten by the people{h.fed.map(x => `, ${fmt(x.n)} by ${x.name}`).join('')} ({net >= 0 ? '+' : '−'}{fmt(Math.abs(net))}). The holding brings in {fmt(h.crowns)} crowns.</span></li>}
        {h && hEnd && <li class="t-info"><span class="mark idle" /><span>In {AHEAD} months: {fmt(hEnd.pop)} people, prosperity {hEnd.prosperity}, unrest {hEnd.unrest}.</span></li>}
        {warn.map(w => <li key={w.key} class={`t-${w.tone}`}><span class={`mark ${w.tone === 'bad' ? 'bad' : 'fine'}`} /><span>{w.text}</span></li>)}
      </ul>
    </div>
  );
}

/** The outlook in a line, for the bar across the top: where the treasury stands when this month ends, and whether trouble is coming. */
export function useGist(): { next: number; trouble: number; first: string } {
  const ui = useUI(), o = ui.ahead.outlook, bad = warningsOf(o).filter(w => w.tone === 'bad');
  return { next: o.months[0]?.crowns ?? o.crowns, trouble: bad.length, first: bad[0] ? `${bad[0].text}` : '' };
}

/** What the clerks foresee if the orders are sealed as they are, with whatever the council would add. */
export function SealOutlook(p: { extra: Order[] }) {
  const ui = useUI(), { g, P } = ui;
  const sig = JSON.stringify(p.extra.map(o => [o.code, o.who, o.p]));
  const o = useMemo(() => forecast(g, P.id, withOrders(P, p.extra), AHEAD), [ui.ver, sig]);
  if (!o.months.length) return null;
  const bad = warningsOf(o).filter(w => w.tone === 'bad').slice(0, 3), m = o.months[0], d = m.crowns - o.crowns;
  return (
    <div class="fx-box seal-ahead">
      <span class="fx-h">What the clerks foresee</span>
      <ul class="fx">
        <li class={d >= 0 ? 't-good' : 't-info'}><span class={`mark ${d >= 0 ? 'fine' : 'idle'}`} /><span>The treasury ends the month at about {fmt(m.crowns)} crowns ({d >= 0 ? '+' : '−'}{fmt(Math.abs(d))}), if nothing unforeseen happens.</span></li>
        {bad.map(w => <li key={w.key} class="t-bad"><span class="mark bad" /><span>{w.text}</span></li>)}
        {!bad.length && <li class="t-good"><span class="mark fine" /><span>No hunger, no empty treasury, and no unrest past sixty in the next {AHEAD} months.</span></li>}
      </ul>
    </div>
  );
}
export { whenOf };
