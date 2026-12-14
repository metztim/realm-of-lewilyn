import { useState } from 'preact/hooks';
import { dateStr, ownChars, ownForces } from '../engine';
import { Btn, useUI } from './ctx';
import { Icon } from './Act';
import { alarms, firstSeen, idle, plannedActs } from './counsel';
import { advised, calm, takeAll } from './advisors';
import { CourseCard, MatterCards, OptionCard, useGo } from './Seats';
import { OutlookCard } from './Outlook';

// The council: the course of the house, what needs the player's eye, the choices in every decision of the month,
// and who still waits for orders. Nothing here has to be read. A player can take all of it, some of it, or none.

function First(p: { onSeal: () => void; onHide: () => void }) {
  const ui = useUI(), { g, P } = ui, go = useGo(), seen = firstSeen.get();
  const home = g.forces[P.home] && g.forces[P.home].pos === P.id ? g.forces[P.home] : ownForces(g, P.id).find(f => f.type === 'location');
  const band = ownForces(g, P.id).find(f => f.type === 'field'), head = ownChars(g, P.id).find(c => c.main && c.state === 'ok') || ownChars(g, P.id).find(c => c.state === 'ok');
  const steps: { done: boolean; title: string; text: string; btn?: string; run?: () => void }[] = [];
  if (home) steps.push({ done: !!seen.city, title: `Walk through ${home.name}`, text: 'Your seat, drawn as a place. Click the fields, the smithy, the walls, or the hall to see what is done there and change it.', btn: `Enter ${home.name}`, run: () => go(home.id) });
  if (band) steps.push({ done: !!seen.army, title: `Take command of ${band.name}`, text: 'Click its banner on the map, then click a province to march there. Inspect it to see its battle line.', btn: 'Show it on the map', run: () => go(band.id) });
  if (head) steps.push({ done: plannedActs(P, head) > 0, title: `Give ${head.name} something to do`, text: `${head.main ? 'The head of your house has three actions a month' : 'A character has two actions a month'}: study, muster soldiers, pray, parley, spy.`, btn: `Open ${head.name.split(' ')[0]}`, run: () => go(head.id) });
  steps.push({ done: P.orders.length > 0, title: 'Hear the council', text: 'Set a course below, and your own people offer choices for every decision. Take all of it, some of it, or none.' });
  steps.push({ done: g.sealed, title: 'End the month', text: 'The courier carries the orders off. What you left open, the council can fill in.', btn: 'End the month', run: p.onSeal });
  const at = steps.findIndex(s => !s.done);
  return (
    <div class="first">
      <div class="first-head"><h3>Your first month</h3><button type="button" class="linkish" onClick={p.onHide}>Hide this</button></div>
      <p class="muted">Five things, in any order. None of them can go badly wrong: the council keeps the house running whatever you leave out.</p>
      <ol>
        {steps.map((s, i) => (
          <li key={s.title} class={`${s.done ? 'done' : ''} ${i === at ? 'next' : ''}`}>
            <span class="tick">{s.done ? <Icon name="check" flat size={13} /> : <b>{i + 1}</b>}</span>
            <div><b>{s.title}</b><span>{s.text}</span></div>
            {s.btn && !s.done && <Btn small kind={i === at ? 'seal' : undefined} disabled={ui.locked && s.run === p.onSeal} onClick={s.run}>{s.btn}</Btn>}
          </li>))}
      </ol>
    </div>
  );
}

export function CouncilTab(p: { auto: boolean; setAuto: (v: boolean) => void; onSeal: () => void }) {
  const ui = useUI(), { g, P } = ui, go = useGo();
  const [hidden, setHidden] = useState(() => !!firstSeen.get().hide);
  const open = ui.ms.filter(m => !m.settled && m.options.length), peace = calm(ui.ms), ventures = open.flatMap(m => m.options.filter(o => o.bold && advised(o)));
  const warn = alarms(g, P), wait = ui.locked ? [] : idle(g, P);
  const all = () => {
    const before = P.orders.map(o => ({ ...o, p: { ...o.p } })), n = peace.length;
    ui.act(g => { takeAll(g, g.pos[g.player], ui.plan); });
    ui.say(`The council’s ${n} peaceful ${n === 1 ? 'order is' : 'orders are'} given.`, () => ui.act(g => { g.pos[g.player].orders = before; }));
  };
  return (
    <div class="tabbody council">
      {g.turn <= 3 && !hidden && !g.over && <First onSeal={p.onSeal} onHide={() => { firstSeen.mark('hide'); setHidden(true); }} />}
      {ui.locked && <div class="note">{g.over ? 'The chronicle is closed.' : ui.net && !P.alive ? 'Your house has fallen.' : 'Your orders are sealed and wait for the courier.'}</div>}

      {!g.over && <CourseCard />}
      {!g.over && <OutlookCard />}

      {!ui.locked && ui.round == null && (
        <div class="advice">
          <Icon name="march" size={30} tone="gold" />
          <div class="advice-text"><b>Walk the month in order</b><span>The inspection takes you past the report, every holding, every person, every force, and the house, with the council’s choices at each stop.</span></div>
          <div class="advice-acts"><Btn small kind="seal" onClick={() => ui.walk(0)}>Begin the inspection</Btn></div>
        </div>
      )}

      {warn.length > 0 && (
        <>
          <h3>Needs your eye</h3>
          <div class="alarms">{warn.map((a, i) => <button type="button" key={i} class={`alarm ${a.tone}`} onClick={() => go(a.unit)}><span class={`mark ${a.tone === 'bad' ? 'bad' : 'idle'}`} /><span>{a.text}</span></button>)}</div>
        </>
      )}

      {!ui.locked && (
        <>
          <div class="council-head"><h3>The council advises</h3>{peace.length > 1 && <Btn small kind="seal" onClick={all}>Take all {peace.length}</Btn>}</div>
          {peace.length === 0 && ventures.length === 0 && <p class="muted">Nothing more for {dateStr(g)}. {P.orders.length ? 'The house is in order.' : 'The house will keep working as it is.'}</p>}
          {peace.map(({ m }) => <MatterCards key={m.key} m={{ ...m, options: m.options.filter(o => !o.bold) }} show />)}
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
        <label class="check council-auto"><input type="checkbox" checked={p.auto} onChange={e => p.setAuto((e.target as HTMLInputElement).checked)} /><span><b>Let the council fill in what I leave open</b> when the month ends. <span class="muted">It gives peaceful orders only: work, study, building, mustering, rest. It never starts a fight, and the only march it orders is the march home.</span></span></label>
      )}
    </div>
  );
}
