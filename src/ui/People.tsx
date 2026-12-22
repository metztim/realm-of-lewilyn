import { SPECS, charsIn, forcesAt, ownForces, type Character, type Force, type Order } from '../engine';
import { useUI } from './ctx';
import { Face, Room } from './paint';
import { ICON_OF, Icon } from './Act';
import { actsOf, tell } from './counsel';

// Everyone of the house with what they do this month. An action is a place at the table: a sign when it is given, a
// ghost of one while a plan is weighed, an open ring while nobody has asked for it.

/** What an order is, in the two or three words that fit under a sign. */
function brief(o: Order, told: string): string {
  const name = SPECS[o.code]?.name || o.code, short = told.replace(/ \([^)]*\)/g, '');
  return short && short.length <= 26 ? short : name;
}

function Person(p: { c: Character }) {
  const ui = useUI(), { g, P } = ui, c = p.c, all = actsOf(c), mine = P.orders.filter(o => o.who === c.id), acts = mine.filter(o => SPECS[o.code]?.acts), free = mine.filter(o => !SPECS[o.code]?.acts);
  const ghosts = ui.ghost.filter(o => o.who === c.id), gActs = ghosts.filter(o => SPECS[o.code]?.acts), on = ui.person === c.id, ok = c.state === 'ok';
  const used = acts.reduce((n, o) => n + (SPECS[o.code].acts || 1), 0), slots: { o?: Order; ghost?: boolean }[] = [...acts.map(o => ({ o })), ...gActs.map(o => ({ o, ghost: true }))];
  for (let i = Math.max(used, slots.length); i < all && ok; i++) slots.push({});
  const pick = () => { ui.setGhost([]); ui.setPerson(on ? null : c.id); };
  return (
    <div class={`folkcard ${on ? 'on' : ''} ${ok ? '' : 'held'}`}>
      <button type="button" class="fk-face" title={`Open ${c.name}`} onClick={() => ui.open({ k: 'char', id: c.id })}><Face c={c} g={g} size={74} /></button>
      <b class="fk-name">{c.name}</b>
      {c.wounds > 0 && <span class="fk-wound" title={`Wounds: ${Math.round(c.wounds)} in a hundred`}><i style={{ width: `${Math.min(100, c.wounds)}%` }} /></span>}
      <div class="fk-slots">
        {!ok && <span class="aslot"><Icon name="ring" size={34} tone="ruby" /><i>captive</i></span>}
        {ok && slots.map((s, i) => s.o
          ? s.ghost ? <span key={i} class="aslot ghost" title={SPECS[s.o.code].name}><Icon name={ICON_OF[s.o.code] || 'star'} size={34} tone="gold" /><i>{brief(s.o, tell(g, s.o))}</i></span>
            : <button type="button" key={i} class="aslot" disabled={ui.locked} title={`${SPECS[s.o.code].name}. Click to take it back.`} onClick={() => ui.strike(s.o!.uid)}><Icon name={ICON_OF[s.o.code] || 'star'} size={34} tone="cobalt" /><i>{brief(s.o, tell(g, s.o))}</i></button>
          : <button type="button" key={i} class="aslot open" disabled={ui.locked} aria-label={`${c.name} has an action free`} onClick={pick}><span class="ring"><Icon name="plus" flat size={14} /></span></button>)}
      </div>
      {free.length > 0 && <div class="fk-free">{free.map(o => <button type="button" key={o.uid} disabled={ui.locked} title={`${SPECS[o.code]?.name}: ${tell(g, o)}. Click to take it back.`} onClick={() => ui.strike(o.uid)}><Icon name={ICON_OF[o.code] || 'star'} size={20} tone="gold" /></button>)}</div>}
    </div>
  );
}

export function PeopleScene() {
  const ui = useUI(), { g, P } = ui, forces = ownForces(g, P.id), mine = (f: Force) => charsIn(g, f.id).filter(c => c.pos === P.id);
  const seen = new Set(forces.flatMap(f => mine(f).map(c => c.id))), held = Object.values(g.chars).filter(c => c.pos === P.id && c.state === 'captive' && !seen.has(c.id));
  // a force that stands in a holding is shown after it, so everyone in one place stands together
  const order = forces.filter(f => f.type === 'location').flatMap(L => [L, ...forcesAt(g, L.x, L.y).filter(f => f.pos === P.id && f.type === 'field')]), rest = forces.filter(f => !order.includes(f));
  return (
    <div class="scene people">
      <div class="backdrop" aria-hidden="true"><Room kind="hall" faction={P.faction} /></div>
      <div class="folkboard">
        {[...order, ...rest].map(f => { const cs = mine(f); return cs.length ? (
          <section key={f.id}>
            <button type="button" class="fb-head" onClick={() => ui.open(f.type === 'location' ? { k: 'city', id: f.id } : { k: 'army', id: f.id })}><Icon name={f.type === 'location' ? 'tower' : 'flag'} size={24} tone={f.type === 'location' ? '' : 'ruby'} /><b>{f.name}</b></button>
            <div class="fb-row">{cs.map(c => <Person key={c.id} c={c} />)}</div>
          </section>) : null; })}
        {held.length > 0 && <section><span class="fb-head"><Icon name="ring" size={24} tone="ruby" /><b>Held by others</b></span><div class="fb-row">{held.map(c => <Person key={c.id} c={c} />)}</div></section>}
      </div>
    </div>
  );
}
