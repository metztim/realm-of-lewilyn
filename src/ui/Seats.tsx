import { useState } from 'preact/hooks';
import { dateStr, fmt, openContests, type Character } from '../engine';
import { Btn, useUI } from './ctx';
import { lookOf } from './art';
import { Bust } from './figure';
import { ICON_OF, Icon } from './Act';
import { settle } from './Orders';
import { actsOf, councilAuto, follow, marchOf, milOf, plannedActs } from './counsel';
import { Effects } from './Outlook';
import { AHEAD, whenOf } from './ahead';
import { SEATS, SEAT_LIST, askOpen, calm, pickOf, courseOf, coursesFor, first, goalsOf, opine, pursued, stopsOf, takeFor, type Goal, type Matter, type Option, type Seat, type Stop } from './advisors';

// The council on the screen: the faces of the four seats, the course and the goals of the house, the choices in
// every decision, a view on any order in hand, and the inspection that walks the month in order.

/** Goes to whatever a piece of advice is about. */
export function useGo() {
  const ui = useUI(), { g } = ui;
  return (unit: number) => {
    const c = g.chars[unit], f = g.forces[unit];
    if (c) ui.open({ k: 'char', id: unit });
    else if (f && f.type === 'location') ui.open({ k: 'city', id: unit });
    else if (f) { ui.setFocus(unit); ui.open({ k: 'map' }); ui.select(f.x, f.y, true); }
    else ui.open({ k: 'house' });
  };
}

/** The words on a choice's button: what the order does, where the title is short enough to say it. */
const actLabel = (o: Option) => {
  const short = o.title.replace(new RegExp(` (in|of) ${o.unitName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), '');
  return o.key.startsWith('levy:') && short !== o.title && short.length <= 22 ? `Order ${short[0].toLowerCase()}${short.slice(1)}` : 'Order this';
};

const whoOf = (c: Character | undefined, seat: Seat) => (c ? `${first(c)}, ${SEATS[seat].title}` : `The council, ${SEATS[seat].title}`);

/** The face of whoever holds a seat. */
export function SeatFace(p: { seat: Seat; size?: number }) {
  const ui = useUI(), c = ui.seats[p.seat];
  if (!c) return <Icon name="crown" size={p.size ?? 34} />;
  return <Bust look={lookOf(ui.g, c)} size={p.size ?? 34} title={whoOf(c, p.seat)} />;
}

/** One choice: who offers it, what it is, why, and a button that gives the orders. */
export function OptionCard(p: { o: Option; pick?: boolean; show?: boolean }) {
  const ui = useUI(), go = useGo(), o = p.o, c = ui.seats[o.seat];
  const take = () => {
    const before = ui.P.orders.map(x => ({ ...x, p: { ...x.p } }));
    ui.act(g => follow(g.pos[g.player], o));
    ui.say(`Ordered: ${o.title}.`, () => ui.act(g => { g.pos[g.player].orders = before; }));
  };
  return (
    <div class={`advice seat ${o.bold ? 'bold' : ''} ${p.pick ? 'pick' : ''}`}>
      <span class="seatmark"><SeatFace seat={o.seat} size={36} /><Icon name={ICON_OF[o.orders[o.orders.length - 1].code] || 'star'} size={18} tone={o.bold ? 'ruby' : ''} /></span>
      <div class="advice-text">
        <b>{o.title}</b>
        <em>{whoOf(c, o.seat)}</em>
        {o.why && <span>{o.why}</span>}
        {o.bold && <i>A venture. The council will not order this for you.</i>}
        <Effects orders={o.orders} />
        {p.pick && !o.bold && !ui.locked && <i class="advice-when">{councilAuto.get() ? 'The council’s choice. If you leave it open, the council orders it when you seal the month.' : 'The council’s choice. Nothing is ordered until you press the button.'}</i>}
      </div>
      <div class="advice-acts">{!ui.locked && <Btn small kind={p.pick && !o.bold ? 'seal' : undefined} title={`Give the order: ${o.title}`} onClick={take}>{actLabel(o)}</Btn>}{p.show && <Btn small kind="quiet" onClick={() => go(o.unit)}>Show me</Btn>}</div>
    </div>
  );
}

/** One decision with its choices: the council's own first, the rest folded under it. */
export function MatterCards(p: { m: Matter; show?: boolean; ask?: boolean }) {
  const m = p.m, pick = pickOf(m), rest = m.options.filter(o => o !== pick);
  return (
    <div class="matter">
      {p.ask && <h5 class="ask-q">{m.ask}</h5>}
      {m.settled && p.ask && <p class="ask-done">Decided for this month. The orders are listed below.</p>}
      {!m.settled && !pick && p.ask && (
        <div class="advice seat pick keep">
          <span class="seatmark keepmark"><Icon name="check" size={36} tone="emerald" /></span>
          <div class="advice-text">
            <b>Leave it as it is</b>
            <em>The council’s choice</em>
            <span>{rest.length ? 'Nothing changes here this month unless you order one of the choices below. You don’t have to.' : 'Nothing changes here this month.'}</span>
          </div>
        </div>
      )}
      {pick && <OptionCard o={pick} pick show={p.show} />}
      {rest.length > 0 && (
        <details class="fold more">
          <summary>{m.settled ? `What else the council could add (${rest.length})` : pick ? `Other counsel, if you prefer (${rest.length})` : `Or change it (${rest.length})`}</summary>
          {rest.map(o => <OptionCard key={o.key} o={o} show={p.show} />)}
        </details>
      )}
    </div>
  );
}

/** The council, on call beside a holding, a force, a character, or the house: every decision there, with its choices. */
export function Ask(p: { unit: number; fams?: string[]; quiet?: boolean }) {
  const ui = useUI();
  const [open, setOpen] = useState(() => askOpen.get());
  // With the council in the chat, its advice is asked for there.
  if (ui.locked || ui.quiet) return null;
  const list = ui.ms.filter(m => m.unit === p.unit && (!p.fams || p.fams.includes(m.key.split(':')[0])) && (m.options.length > 0 || m.settled));
  const todo = list.filter(m => pickOf(m)).length;
  if (p.quiet && !list.some(m => m.options.length)) return null;
  const seats = [...new Set(list.flatMap(m => m.options.slice(0, 1).map(o => o.seat)))].slice(0, 3);
  const flip = () => { askOpen.set(!open); setOpen(!open); };
  return (
    <section class={`ask ${open ? 'open' : ''}`}>
      <button type="button" class="ask-head" aria-expanded={open} onClick={flip}>
        <span class="ask-faces">{(seats.length ? seats : SEAT_LIST.slice(0, 1)).map(s => <SeatFace key={s} seat={s} size={30} />)}</span>
        <b>Ask the council</b>
        <span class={`ask-n ${todo ? 'todo' : ''}`}>{todo ? `${todo} ${todo === 1 ? 'decision' : 'decisions'} open here` : 'Nothing open here'}</span>
        <span class="chev" />
      </button>
      {open && (
        <div class="ask-body">
          {list.map(m => <MatterCards key={m.key} m={m} ask />)}
          {!list.length && <p class="ask-done">The council has nothing to add here this month.</p>}
        </div>
      )}
    </section>
  );
}

/** What the seat that knows the matter thinks of the order in hand, before it is given. */
export function Counsel() {
  const ui = useUI(), { g, P, draft } = ui;
  if (!draft || ui.locked) return null;
  const op = opine(g, P, ui.plan, ui.ms, draft);
  return (
    <div class="opinion">
      <SeatFace seat={op.seat} size={34} />
      <div class="opinion-text">
        <em>{whoOf(ui.seats[op.seat], op.seat)}</em>
        <span>{op.text}</span>
        {op.fit && <span class="fit">{op.fit}</span>}
      </div>
      {op.set && <Btn small onClick={() => ui.setDraft(settle(g, { ...draft, p: { ...draft.p, ...op.set } }))}>Set it so</Btn>}
    </div>
  );
}

// ---------- the course and the goals ----------
function GoalRow(p: { x: Goal; extra?: boolean; onDrop?: () => void }) {
  const ui = useUI(), go = useGo(), x = p.x, share = Math.max(0, Math.min(100, (x.now / Math.max(1, x.target)) * 100));
  const eta = ui.ahead.eta[x.id], end = ui.ahead.outlook.months[AHEAD - 1];
  const track = x.now >= x.target ? '' : eta != null ? `On this course: reached ${whenOf(eta)}.` : (x.id === 'treasury' || x.id === 'keep') && end ? `On this course: ${fmt(end.crowns)} crowns in ${AHEAD} months.` : '';
  const body = (
    <>
      <span class="goal-top"><b>{x.title}</b><span class="goal-n">{fmt(x.now)} of {fmt(x.target)}</span></span>
      <span class="goal-bar"><i style={{ width: `${share}%` }} /></span>
      <span class="goal-note">{x.note}</span>
      {track && <span class={`goal-track ${eta != null ? 'on' : ''}`}>{track}</span>}
    </>
  );
  return (
    <div class="goal-row">
      {x.unit != null ? <button type="button" class="goal" onClick={() => go(x.unit!)}>{body}</button> : <div class="goal">{body}</div>}
      {p.extra && <button type="button" class="x" title="Drop this goal" aria-label="Drop this goal" onClick={p.onDrop}><Icon name="cross" flat size={12} /></button>}
    </div>
  );
}

/** The course the player has set, the goals that go with it, and who sits on the council. */
export function CourseCard() {
  const ui = useUI(), { g, P, plan } = ui, course = courseOf(P, plan);
  const [choosing, setChoosing] = useState(false);
  const bench = (
    <div class="bench">
      {SEAT_LIST.map(s => { const c = ui.seats[s]; return c ? (
        <button type="button" key={s} class="person" title={SEATS[s].cares} onClick={() => ui.open({ k: 'char', id: c.id })}>
          <Bust look={lookOf(g, c)} size={30} /><span><b>{first(c)}</b><i>speaks {SEATS[s].title}</i></span>
        </button>) : null; })}
    </div>
  );
  if (!course || choosing) return (
    <div class="course">
      <span class="eyebrow">The course of the house</span>
      <p class="course-means">Say where the house should be going, and the council advises towards it: every decision then comes with choices, the one that serves the course first. You can change course in any month, and nothing is lost by it.</p>
      <div class="course-list">
        {coursesFor(P).map(c => (
          <button type="button" key={c.id} class={`course-opt ${course?.id === c.id ? 'on' : ''}`} disabled={ui.locked && !course} onClick={() => { ui.setPlan({ course: c.id, goals: plan.goals }); setChoosing(false); }}>
            <SeatFace seat={c.seat} size={40} /><span><b>{c.name}</b><i>{c.blurb}</i></span>
          </button>))}
      </div>
      {course && <div class="actions"><Btn small kind="quiet" onClick={() => setChoosing(false)}>Keep the course</Btn></div>}
      {!course && <><h4>Your council</h4>{bench}</>}
    </div>
  );
  const all = goalsOf(g, P), mine = pursued(g, P, plan), others = all.filter(x => x.course !== course.id);
  const flip = (id: string) => ui.setPlan({ course: plan.course, goals: plan.goals.includes(id) ? plan.goals.filter(k => k !== id) : [...plan.goals, id] });
  return (
    <div class="course">
      <span class="eyebrow">The course of the house</span>
      <div class="course-head"><SeatFace seat={course.seat} size={40} /><h3>{course.name}</h3><Btn small kind="quiet" onClick={() => setChoosing(true)}>Change</Btn></div>
      <p class="course-means">{course.means}</p>
      <h4>Goals</h4>
      {mine.map(x => <GoalRow key={x.id} x={x} extra={x.course !== course.id} onDrop={() => flip(x.id)} />)}
      {others.some(x => !plan.goals.includes(x.id)) && (
        <details class="fold more">
          <summary>Add a goal from another course</summary>
          <div class="goal-add">{others.filter(x => !plan.goals.includes(x.id)).map(x => <button type="button" key={x.id} class="opt" onClick={() => flip(x.id)}><b>{x.title}</b><span>{fmt(x.now)} of {fmt(x.target)}. The council gives it some weight.</span></button>)}</div>
        </details>
      )}
      <h4>Your council</h4>
      {bench}
    </div>
  );
}

// ---------- the inspection ----------
/** What stands open at a stop of the inspection, in a few words, and whether anything does. */
function stopState(ui: ReturnType<typeof useUI>, s: Stop): { sub: string; open: number } {
  const { g, P } = ui, n = ui.ms.filter(m => m.unit === s.id && pickOf(m)).length;
  const decisions = n ? `${n} ${n === 1 ? 'decision' : 'decisions'} open` : 'nothing open';
  if (s.kind === 'report') return { sub: `what ${P.reports[P.reports.length - 1]?.date || 'last month'} brought`, open: 0 };
  if (s.kind === 'course') { const c = courseOf(P, ui.plan); return { sub: c ? c.name.toLowerCase() : 'not yet set', open: c ? 0 : 1 }; }
  if (s.kind === 'holding') return { sub: decisions, open: n };
  if (s.kind === 'char') { const c = g.chars[s.id], free = actsOf(c) - plannedActs(P, c); return { sub: `${free} of ${actsOf(c)} actions free`, open: free > 0 && n ? 1 : 0 }; }
  if (s.kind === 'force') { const busy = !!marchOf(P, s.id) || !!milOf(P, s.id); return { sub: busy ? 'ordered' : 'no orders yet', open: busy ? 0 : 1 }; }
  if (s.kind === 'house') { const k = openContests(g, P.id).length; return { sub: k ? `${k} ${k === 1 ? 'contest' : 'contests'} open` : 'votes, gifts, captives', open: 0 }; }
  return { sub: `${P.orders.length} ${P.orders.length === 1 ? 'order' : 'orders'} on the desk`, open: 0 };
}

/** The bar across the board while the inspection is under way: where the player is, what is left, and the way on. */
export function RoundBar() {
  const ui = useUI(), { g, P } = ui;
  if (ui.round == null || ui.locked) return null;
  const stops = stopsOf(g, P), i = Math.min(ui.round, stops.length - 1), s = stops[i], st = stopState(ui, s), next = stops[i + 1];
  const adv = s.id >= 0 ? calm(ui.ms).filter(x => x.m.unit === s.id).length : 0;
  const asAdvised = () => {
    const before = P.orders.map(o => ({ ...o, p: { ...o.p } }));
    let n = 0;
    ui.act(g => { n = takeFor(g, g.pos[g.player], ui.plan, s.id); });
    ui.say(`${s.title}: ${n === 1 ? 'the council’s order is' : `the council’s ${n} orders are`} given.`, () => ui.act(g => { g.pos[g.player].orders = before; }));
    if (next) ui.walk(i + 1);
  };
  return (
    <div class="round noprint" role="navigation" aria-label="The inspection">
      <span class="round-n t">Inspection · {i + 1} of {stops.length}</span>
      <button type="button" class="round-t" title="Back to this stop" onClick={() => ui.walk(i)}><span class="t">{s.title}</span></button>
      <span class="round-sub t">{st.sub}</span>
      <ol class="round-dots">
        {stops.map((x, k) => { const o = stopState(ui, x); return <li key={x.key}><button type="button" class={`round-dot ${k === i ? 'at' : ''} ${o.open ? 'todo' : k < i ? 'done' : ''}`} title={`${x.title}: ${o.sub}`} aria-label={`${x.title}: ${o.sub}`} aria-current={k === i ? 'step' : undefined} onClick={() => ui.walk(k)} /></li>; })}
      </ol>
      <div class="round-acts">
        {i > 0 && <Btn small kind="quiet" onClick={() => ui.walk(i - 1)}>Back</Btn>}
        {adv > 0 && <Btn small title="Gives the council’s peaceful orders for this stop and goes on" onClick={asAdvised}>As the council advises</Btn>}
        {next ? <Btn small kind="seal" onClick={() => ui.walk(i + 1)}>Next: {next.title}</Btn> : <Btn small kind="seal" onClick={ui.seal}>{ui.net ? 'Seal the orders' : `End ${dateStr(g)}`}</Btn>}
        <button type="button" class="x" title="Leave the inspection" aria-label="Leave the inspection" onClick={() => ui.walk(null)}><Icon name="cross" flat size={13} /></button>
      </div>
    </div>
  );
}
