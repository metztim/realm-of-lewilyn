import { useMemo, useState } from 'preact/hooks';
import { SPECS, dateStr, fmt, forecast, type Order } from '../engine';
import { useUI } from './ctx';
import { Charge, Shield } from './art';
import { Medal } from './Medal';
import { Face as Portrait } from './paint';
import { cardArt } from './cards';
import { Icon } from './Act';
import { Face } from './Hand';
import { AHEAD, warningsOf, withOrders } from './ahead';
import { wouldAdd, courseOf, coursesFor, pursued } from './advisors';
import { first, tell } from './counsel';
import { useGo } from './Seats';
import { fmtWhen } from './store';
import { ART } from './pictures';

// The two stops of the month that have no place on the map: the course of the house, and the seal.

/** What each course looks like when it has been followed. */
const COURSE_ART: Record<string, string> = { tend: 'still-harvest', arm: 'still-muster', reach: 'sight-siege', name: 'still-laurel', purse: 'still-purse' };

/** Where the house is going, as far as it has come: the course, its goals as bars, and what the player said of it. */
export function CourseSheet(p: { onClose: () => void }) {
  const ui = useUI(), { g, P, plan, link } = ui, course = courseOf(P, plan), go = useGo(), [choosing, setChoosing] = useState(false);
  const bad = warningsOf(ui.ahead.outlook).filter(w => w.tone === 'bad').slice(0, 2), s = link.strategy, last = s.journal[s.journal.length - 1];
  const shut = <button type="button" class="x" aria-label="Close" onClick={p.onClose}><Icon name="cross" flat size={12} /></button>;
  if (!course || choosing) return (
    <aside class="sheet course-sheet noprint">
      <header><h3>Set a course</h3>{shut}</header>
      <div class="courses">{coursesFor(P).map(c => (
        <button type="button" key={c.id} class={`course-pick ${course?.id === c.id ? 'on' : ''}`} title={c.blurb} disabled={ui.locked} onClick={() => { ui.setPlan({ course: c.id, goals: plan.goals }); setChoosing(false); if (ui.seats[c.seat]) ui.speak(ui.seats[c.seat]!.id, c.means.length <= 200 ? c.means : c.blurb); }}>
          <i style={`background-image:url(${ART[COURSE_ART[c.id]] || ''})`} /><Face who={ui.seats[c.seat]?.id || 0} size={34} /><b>{c.name}</b>
        </button>))}
      </div>
    </aside>
  );
  return (
    <aside class="sheet course-sheet noprint">
      <header>
        <button type="button" class="course-now" title={`${course.means} Click to change course.`} onClick={() => setChoosing(true)}><Face who={ui.seats[course.seat]?.id || 0} size={44} /><h3>{course.name}</h3><i class="chev" /></button>{shut}
      </header>
      <div class="goalbars">{pursued(g, P, plan).map(x => { const eta = ui.ahead.eta[x.id], done = x.now >= x.target; return (
        <button type="button" key={x.id} title={x.note} disabled={x.unit == null} onClick={() => x.unit != null && go(x.unit)}>
          <span><b>{x.title}</b><i>{fmt(x.now)}<small>/{fmt(x.target)}</small></i></span>
          <span class="gb"><i style={{ width: `${Math.max(2, Math.min(100, x.now / Math.max(1, x.target) * 100))}%` }} class={done ? 'done' : ''} /></span>
          {!done && eta != null && <em title="Reached on this course">{eta <= 0 ? 'this month' : `${eta + 1} months`}</em>}
        </button>); })}
      </div>
      {s.note && <blockquote>{s.note}</blockquote>}
      {last && <p class="last-line"><Icon name="book" flat size={14} /><span>{last.text}</span></p>}
      {bad.map(w => <button type="button" class="omen" key={w.key} onClick={() => go(w.unit ?? 0)}><Icon name="skull" size={24} tone="ruby" /><span>{w.text}</span></button>)}
    </aside>
  );
}

interface Row { who: number; name: string; kind: 'char' | 'force' | 'holding' | 'house'; given: Order[]; added: { o: Order; title: string }[] }
/** The last look: who does what, what is filled in for the player, where it leaves the house, and the seal. */
export function SealSheet(p: { auto: boolean; setAuto: (v: boolean) => void; onSeal: (journal: string) => void; onClose: () => void; ends: boolean }) {
  const ui = useUI(), { g, P, net, role } = ui, go = useGo(), written = ui.link.strategy.journal.find(j => j.turn === g.turn)?.text || '', [line, setLine] = useState<string | null>(null);
  const fill = useMemo(() => (p.auto && !ui.locked ? wouldAdd(g, P, ui.plan).map(x => x.o) : []), [p.auto, ui.ms, ui.locked, ui.plan]);
  const o = useMemo(() => forecast(g, P.id, withOrders(P, fill.flatMap(a => a.orders)), AHEAD), [ui.ver, fill]);
  const rows: Row[] = [], rowOf = (who: number): Row => {
    let r = rows.find(x => x.who === who); if (r) return r;
    const c = g.chars[who], f = g.forces[who]; r = { who, name: c ? c.name : f ? f.name : P.name, kind: c ? 'char' : f ? (f.type === 'location' ? 'holding' : 'force') : 'house', given: [], added: [] }; rows.push(r); return r;
  };
  for (const x of P.orders) rowOf(x.who).given.push(x);
  for (const a of fill) for (const x of a.orders) rowOf(x.who).added.push({ o: x, title: a.title });
  const RANK = { force: 0, char: 1, holding: 2, house: 3 }; rows.sort((a, b) => RANK[a.kind] - RANK[b.kind]);
  const m = o.months[0], food = (x: typeof m) => x.holdings.reduce((s, h) => s + h.food, 0), larder = Object.values(g.forces).reduce((s, f) => s + (f.pos === P.id && f.type === 'location' ? f.stock.food || 0 : 0), 0);
  const bad = warningsOf(o).filter(w => w.tone === 'bad').slice(0, 3), diff = (n: number) => <i class={n >= 0 ? 'up' : 'dn'}>{n >= 0 ? '+' : '−'}{fmt(Math.abs(n))}</i>;
  const mark = (x: Order, ghost: string | false) => { const t = tell(g, x).replace(/ \([^)]*\)/g, ''), name = SPECS[x.code]?.name || x.code, pic = <span class="medal" style={`--pic:url(${cardArt(g, x)})`} />, said = <i>{t && t.length <= 26 ? t : name}</i>;
    return ghost ? <span key={`a${x.uid}${x.code}${x.who}`} class="aslot would" title={`${role.They} would add: ${ghost}`}>{pic}{said}</span> : <button type="button" key={`g${x.uid}`} class="aslot" disabled={ui.locked} title={`${name}${t ? `, ${t}` : ''}. Click to take it back.`} onClick={() => ui.strike(x.uid)}>{pic}{said}</button>; };
  const face = (r: Row) => { const c = g.chars[r.who], f = g.forces[r.who]; return c ? <span class="medal"><Portrait c={c} g={g} size={46} /></span> : f ? <Medal g={g} f={f} size={46} /> : <Shield name={P.name} faction={P.faction} size={40} />; };
  const seal = () => p.onSeal(line ?? '');
  return (
    <aside class="sheet seal-sheet noprint">
      <header><Shield name={P.name} faction={P.faction} size={34} /><h3>{dateStr(g)}</h3><button type="button" class="x" aria-label="Close" onClick={p.onClose}><Icon name="cross" flat size={12} /></button></header>
      <div class="decrees">
        {rows.map(r => <div class="decree" key={r.who}><button type="button" class="did-who" title={r.name} onClick={() => go(r.who)}>{face(r)}<b>{r.kind === 'char' ? first(r) : r.name}</b></button><div>{r.given.map(x => mark(x, false))}{r.added.map(a => mark(a.o, a.title))}</div></div>)}
        {!rows.length && <p class="muted">No orders. The house keeps working as it is.</p>}
      </div>
      {!g.sealed && <label class="check"><input type="checkbox" checked={p.auto} onChange={e => { p.setAuto((e.target as HTMLInputElement).checked); }} /><span>Let {role.they} fill in what I left open</span></label>}
      {bad.map(w => <button type="button" class="omen" key={w.key} onClick={() => go(w.unit ?? 0)}><Icon name="skull" size={24} tone="ruby" /><span>{w.text}</span></button>)}
      <footer class="sealing">
        {m ? <span class="sum" title="Crowns when the month ends"><Icon name="coin" size={30} tone="gold" /><b>{fmt(m.crowns)}</b>{diff(m.crowns - P.crowns)}</span> : <span />}
        <button type="button" class={`bigseal ${g.sealed ? 'pressed' : ''}`} onClick={g.sealed ? () => ui.act(g => { g.sealed = false; }) : seal}><i class="wax"><Charge name={P.name} faction={P.faction} /></i><b>{g.sealed ? 'Break the seal' : p.ends ? 'End the month' : 'Press the seal'}</b></button>
        {m && food(m) + larder > 0 ? <span class="sum" title="Food in your holdings when the month ends"><Icon name="wheat" size={30} tone="emerald" /><b>{fmt(food(m))}</b>{diff(food(m) - larder)}</span> : <span />}
      </footer>
      {!g.sealed && <input type="text" class="journal-line" maxLength={300} placeholder="A line for the journal" aria-label="A line for the journal of the house" value={line ?? written} onInput={e => setLine((e.target as HTMLInputElement).value)} />}
      {!p.ends && <p class="courier-note">{net && !g.cadenceH ? 'The courier rides when every desk has sealed.' : `The courier rides ${fmtWhen(g.nextAt)}.`}</p>}
    </aside>
  );
}
