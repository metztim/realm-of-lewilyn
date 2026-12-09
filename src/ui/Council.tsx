import { useMemo, useState } from 'preact/hooks';
import { dateStr, ownChars, ownForces } from '../engine';
import { Btn, useUI } from './ctx';
import { ICON_OF, Icon } from './Act';
import { alarms, counsel, firstSeen, follow, idle, plannedActs, quiet, type Advice } from './counsel';

// The council: what needs the player's eye, what the house's own people would do, and who still waits for orders.
// Nothing here has to be read. A player can take all of it, some of it, or none.

function useGo() {
  const ui = useUI(), { g } = ui;
  return (unit: number) => {
    const c = g.chars[unit], f = g.forces[unit];
    if (c) ui.open({ k: 'char', id: unit });
    else if (f && f.type === 'location') ui.open({ k: 'city', id: unit });
    else if (f) { ui.setFocus(unit); ui.open({ k: 'map' }); ui.select(f.x, f.y, true); }
    else ui.open({ k: 'house' });
  };
}

function Card(p: { a: Advice }) {
  const ui = useUI(), go = useGo(), a = p.a;
  const take = () => {
    const before = ui.P.orders.map(o => ({ ...o, p: { ...o.p } }));
    ui.act(g => follow(g.pos[g.player], a));
    ui.say(`Ordered: ${a.title}.`, () => ui.act(g => { g.pos[g.player].orders = before; }));
  };
  return (
    <div class={`advice ${a.bold ? 'bold' : ''}`}>
      <Icon name={ICON_OF[a.orders[a.orders.length - 1].code] || 'star'} size={30} tone={a.bold ? 'ruby' : ''} />
      <div class="advice-text"><b>{a.title}</b>{a.why && <span>{a.why}</span>}{a.bold && <i>A venture. The council will not order this for you.</i>}</div>
      <div class="advice-acts">{!ui.locked && <Btn small kind={a.bold ? undefined : 'seal'} onClick={take}>Do it</Btn>}<Btn small kind="quiet" onClick={() => go(a.unit)}>Show me</Btn></div>
    </div>
  );
}

function First(p: { onSeal: () => void; onHide: () => void }) {
  const ui = useUI(), { g, P } = ui, go = useGo(), seen = firstSeen.get();
  const home = g.forces[P.home] && g.forces[P.home].pos === P.id ? g.forces[P.home] : ownForces(g, P.id).find(f => f.type === 'location');
  const band = ownForces(g, P.id).find(f => f.type === 'field'), head = ownChars(g, P.id).find(c => c.main && c.state === 'ok') || ownChars(g, P.id).find(c => c.state === 'ok');
  const steps: { done: boolean; title: string; text: string; btn?: string; run?: () => void }[] = [];
  if (home) steps.push({ done: !!seen.city, title: `Walk through ${home.name}`, text: 'Your seat, drawn as a place. Click the fields, the smithy, the walls, or the hall to see what is done there and change it.', btn: `Enter ${home.name}`, run: () => go(home.id) });
  if (band) steps.push({ done: !!seen.army, title: `Take command of ${band.name}`, text: 'Click its banner on the map, then click a province to march there. Inspect it to see its battle line.', btn: 'Show it on the map', run: () => go(band.id) });
  if (head) steps.push({ done: plannedActs(P, head) > 0, title: `Give ${head.name} something to do`, text: `${head.main ? 'The head of your house has three actions a month' : 'A character has two actions a month'}: study, muster soldiers, pray, parley, spy.`, btn: `Open ${head.name.split(' ')[0]}`, run: () => go(head.id) });
  steps.push({ done: P.orders.length > 0, title: 'Hear the council', text: 'Below is what your own people would do this month. Take all of it, some of it, or none.' });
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
  const advice = useMemo(() => (ui.locked ? [] : counsel(g, P)), [ui.ver, g.turn, ui.locked]);
  const calm = quiet(advice), bold = advice.filter(a => a.bold), warn = alarms(g, P), wait = ui.locked ? [] : idle(g, P);
  const takeAll = () => {
    const before = P.orders.map(o => ({ ...o, p: { ...o.p } })), n = calm.length;
    ui.act(g => { const P = g.pos[g.player]; for (const a of quiet(counsel(g, P))) follow(P, a); });
    ui.say(`The council’s ${n} peaceful ${n === 1 ? 'order is' : 'orders are'} given.`, () => ui.act(g => { g.pos[g.player].orders = before; }));
  };
  return (
    <div class="tabbody council">
      {g.turn <= 3 && !hidden && !g.over && <First onSeal={p.onSeal} onHide={() => { firstSeen.mark('hide'); setHidden(true); }} />}
      {ui.locked && <div class="note">{g.over ? 'The chronicle is closed.' : ui.net && !P.alive ? 'Your house has fallen.' : 'Your orders are sealed and wait for the courier.'}</div>}

      {warn.length > 0 && (
        <>
          <h3>Needs your eye</h3>
          <div class="alarms">{warn.map((a, i) => <button type="button" key={i} class={`alarm ${a.tone}`} onClick={() => go(a.unit)}><span class={`mark ${a.tone === 'bad' ? 'bad' : 'idle'}`} /><span>{a.text}</span></button>)}</div>
        </>
      )}

      {!ui.locked && (
        <>
          <div class="council-head"><h3>The council advises</h3>{calm.length > 1 && <Btn small kind="seal" onClick={takeAll}>Take all {calm.length}</Btn>}</div>
          {calm.length === 0 && bold.length === 0 && <p class="muted">Nothing more for {dateStr(g)}. {P.orders.length ? 'The house is in order.' : 'The house will keep working as it is.'}</p>}
          {calm.map(a => <Card key={a.key} a={a} />)}
          {bold.length > 0 && <h4>Ventures: your call</h4>}
          {bold.map(a => <Card key={a.key} a={a} />)}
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
