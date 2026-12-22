import { LOCKIND, fmt, ownChars, ownForces, soldiers } from '../engine';
import { useUI } from './ctx';
import { Seal, Shield } from './art';
import { Icon } from './Act';
import { actsOf, alarms, marchOf, milOf, plannedActs } from './counsel';

// The roster: everything the house has, down the left edge. One click goes to it.

export function Rail() {
  const ui = useUI(), { g, P, scene } = ui;
  const forces = ownForces(g, P.id), locs = forces.filter(f => f.type === 'location'), fields = forces.filter(f => f.type === 'field'), chars = ownChars(g, P.id);
  const bad = new Set(alarms(g, P).filter(a => a.tone === 'bad').map(a => a.unit));
  const at = (k: string, id: number) => scene.k === k && 'id' in scene && scene.id === id;
  const goForce = (id: number) => {
    const f = g.forces[id];
    if (ui.focus === id && scene.k === 'map') { ui.open({ k: 'army', id }); return; }
    ui.setFocus(id); ui.open({ k: 'map' }); ui.select(f.x, f.y, true);
  };
  return (
    <nav class="rail noprint" aria-label="Your house">
      <button type="button" class={`rail-item tomap ${scene.k === 'map' ? 'on' : ''}`} onClick={() => ui.open({ k: 'map' })}><Icon name="eye" size={26} /><span class="rail-t"><b>The map</b></span></button>
      {!ui.locked && !ui.quiet && <button type="button" class={`rail-item ${ui.round != null ? 'on' : ''}`} onClick={() => ui.walk(ui.round ?? 0)} title="Walk the month in order: the report, every holding, every person, every force, the house, the seal"><Icon name="march" size={26} tone="gold" /><span class="rail-t"><b>The inspection</b><i>the month, in order</i></span></button>}
      {locs.length > 0 && <div class="rail-h">Holdings</div>}
      {locs.map(f => (
        <button type="button" key={f.id} class={`rail-item ${at('city', f.id) ? 'on' : ''}`} onClick={() => ui.open({ k: 'city', id: f.id })} title={`Enter ${f.name}`}>
          <Icon name="tower" size={26} tone={f.loc!.seat ? 'gold' : ''} />
          <span class="rail-t"><b>{f.name}</b><i>{LOCKIND[f.loc!.kind].name} · {fmt(f.loc!.pop)}</i></span>
          {bad.has(f.id) && <span class="mark bad" title="Needs your eye" />}
        </button>))}
      <div class="rail-h">In the field</div>
      {fields.map(f => { const busy = !!marchOf(P, f.id) || !!milOf(P, f.id); return (
        <button type="button" key={f.id} class={`rail-item ${at('army', f.id) || (scene.k === 'map' && ui.focus === f.id) ? 'on' : ''}`} onClick={() => goForce(f.id)} title={ui.focus === f.id ? `Inspect ${f.name}` : `Command ${f.name} on the map`}>
          <Icon name="flag" size={26} tone="ruby" />
          <span class="rail-t"><b>{f.name}</b><i>{soldiers(f) ? `${fmt(soldiers(f))} soldiers` : 'a party'}{busy ? ' · ordered' : ''}</i></span>
          {bad.has(f.id) ? <span class="mark bad" title="Needs your eye" /> : !busy && !ui.locked ? <span class="mark idle" title="No orders yet" /> : null}
        </button>); })}
      {!fields.length && <div class="rail-none">No force is in the field.</div>}
      <div class="rail-h">People</div>
      {chars.map(c => { const all = actsOf(c), used = plannedActs(P, c); return (
        <button type="button" key={c.id} class={`rail-item ${at('char', c.id) ? 'on' : ''}`} onClick={() => ui.open({ k: 'char', id: c.id })} title={c.state === 'ok' ? `${c.name}: ${all - used} of ${all} actions free` : `${c.name} is held captive`}>
          <Seal c={c} g={g} size={26} />
          <span class="rail-t"><b>{c.name}</b><i>{c.state === 'ok' ? c.role : 'captive'}</i></span>
          <span class="candles small">{Array.from({ length: all }, (_, i) => <i key={i} class={i < used ? 'spent' : ''} />)}</span>
        </button>); })}
      <div class="rail-h">The house</div>
      <button type="button" class={`rail-item ${scene.k === 'house' ? 'on' : ''}`} onClick={() => ui.open({ k: 'house' })}><Shield name={P.name} faction={P.faction} size={26} /><span class="rail-t"><b>{P.name}</b><i>votes, gifts, captives</i></span></button>
    </nav>
  );
}
