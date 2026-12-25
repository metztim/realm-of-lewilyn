import { useMemo } from 'preact/hooks';
import { dateStr } from '../engine';
import { Btn, useUI } from './ctx';
import { alarms, idle } from './counsel';
import { advised, takeAll, wouldAdd } from './advisors';
import { CourseCard, MatterCards, OptionCard, useGo } from './Seats';
import { OutlookCard } from './Outlook';
import { theyDo } from '../net/roles';

// The council, or whoever advises this kind of house: the course of the house, what needs the player's eye, the choices in every decision of the month,
// and who still waits for orders. Nothing here has to be read. A player can take all of it, some of it, or none.

export function CouncilTab(p: { auto: boolean; setAuto: (v: boolean) => void; onSeal: () => void }) {
  const ui = useUI(), { g, P } = ui, go = useGo();
  const open = ui.ms.filter(m => !m.settled && m.options.length), peace = useMemo(() => (ui.locked ? [] : wouldAdd(g, P, ui.plan)), [ui.ms, ui.plan, ui.locked]), ventures = open.flatMap(m => m.options.filter(o => o.bold && advised(o)));
  const warn = alarms(g, P), wait = ui.locked ? [] : idle(g, P);
  const all = () => {
    const before = P.orders.map(o => ({ ...o, p: { ...o.p } })), n = peace.length;
    ui.act(g => { takeAll(g, g.pos[g.player], ui.plan); });
    ui.say(`${n} peaceful ${n === 1 ? 'order' : 'orders'} given.`, () => ui.act(g => { g.pos[g.player].orders = before; }));
  };
  return (
    <div class="tabbody council">
      {ui.locked && <div class="note">{g.over ? 'The chronicle is closed.' : ui.net && !P.alive ? 'Your house has fallen.' : 'Your orders are sealed and wait for the courier.'}</div>}

      {!g.over && <CourseCard />}
      {!g.over && <OutlookCard />}

      {warn.length > 0 && (
        <>
          <h3>Needs your eye</h3>
          <div class="alarms">{warn.map((a, i) => <button type="button" key={i} class={`alarm ${a.tone}`} onClick={() => go(a.unit)}><span class={`mark ${a.tone === 'bad' ? 'bad' : 'idle'}`} /><span>{a.text}</span></button>)}</div>
        </>
      )}

      {!ui.locked && (
        <>
          <div class="council-head"><h3>{theyDo(ui.role, 'advise')}</h3>{peace.length > 1 && <Btn small kind="seal" onClick={all}>Take all {peace.length}</Btn>}</div>
          {peace.length === 0 && ventures.length === 0 && <p class="muted">Nothing more for {dateStr(g)}. {P.orders.length ? 'The house is in order.' : 'The house will keep working as it is.'}</p>}
          {peace.map(({ m }, i) => <MatterCards key={`${m.key} ${i}`} m={{ ...m, options: m.options.filter(o => !o.bold) }} show />)}
          {ventures.length > 0 && <h4>Ventures: your call</h4>}
          {ventures.map(o => <OptionCard key={o.key} o={o} show />)}
        </>
      )}

      {wait.length > 0 && (
        <>
          <h3>Still free this month</h3>
          <div class="waiting">{wait.map(w => <button type="button" key={w.kind + w.id} class="wait" onClick={() => go(w.id)}><span class="mark idle" /><span><b>{w.name}</b><i>{w.note}</i></span></button>)}</div>
          <p class="muted small">Nobody has to be given orders. A force without them holds its ground; a character without them rests.</p>
        </>
      )}

      {!g.over && (
        <label class="check council-auto"><input type="checkbox" checked={p.auto} onChange={e => p.setAuto((e.target as HTMLInputElement).checked)} /><span><b>Let {ui.role.they} fill in what I leave open</b> when the month ends. <span class="muted">Peaceful orders only: work, study, building, mustering, rest. Never a fight, and no march but the march home.</span></span></label>
      )}
    </div>
  );
}
