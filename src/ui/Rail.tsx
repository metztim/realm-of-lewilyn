import { fmt, ownChars, ownForces, soldiers } from '../engine';
import { useUI } from './ctx';
import { lookOf } from './art';
import { Bust } from './figure';
import { Icon } from './Act';
import { actsOf, alarms, marchOf, milOf, plannedActs } from './counsel';

// The roster: everything the house has, down the left edge as signs and faces. One click goes to it.

export function Rail() {
  const ui = useUI(), { g, P, scene } = ui;
  const forces = ownForces(g, P.id), locs = forces.filter(f => f.type === 'location'), fields = forces.filter(f => f.type === 'field'), chars = ownChars(g, P.id);
  const bad = new Map(alarms(g, P).filter(a => a.tone === 'bad').map(a => [a.unit, a.text]));
  const at = (k: string, id: number) => scene.k === k && 'id' in scene && scene.id === id;
  const go = (f: () => void) => () => { ui.tour(null); f(); };
  const goForce = (id: number) => {
    const f = g.forces[id];
    if (ui.focus === id && scene.k === 'map') { ui.open({ k: 'army', id }); return; }
    ui.setFocus(id); ui.open({ k: 'map' }); ui.select(f.x, f.y, true);
  };
  const first = (s: string) => s.replace(/^The /, '').split(' ')[0];
  return (
    <nav class="rail lean noprint" aria-label="Your house">
      <button type="button" class={`rail-item ${scene.k === 'map' && !ui.recap ? 'on' : ''}`} onClick={go(() => { ui.setFocus(null); ui.open({ k: 'map' }); })} title="The map"><Icon name="eye" size={36} /><b>Map</b></button>
      <button type="button" class={`rail-item ${scene.k === 'people' ? 'on' : ''}`} onClick={go(() => ui.open({ k: 'people' }))} title="Everyone, and what they do this month"><Icon name="people" size={36} /><b>People</b></button>
      <span class="rail-rule" />
      {locs.map(f => (
        <button type="button" key={f.id} class={`rail-item ${at('city', f.id) ? 'on' : ''}`} onClick={go(() => ui.open({ k: 'city', id: f.id }))} title={bad.get(f.id) || `${f.name}, ${fmt(f.loc!.pop)} people`}>
          <Icon name="tower" size={36} tone={f.loc!.seat ? 'gold' : ''} /><b>{first(f.name)}</b>{bad.has(f.id) && <span class="mark bad" />}
        </button>))}
      {fields.map(f => { const busy = !!marchOf(P, f.id) || !!milOf(P, f.id); return (
        <button type="button" key={f.id} class={`rail-item ${at('army', f.id) || (scene.k === 'map' && ui.focus === f.id) ? 'on' : ''}`} onClick={go(() => goForce(f.id))} title={bad.get(f.id) || `${f.name}${soldiers(f) ? `, ${fmt(soldiers(f))} soldiers` : ''}${busy ? ', ordered' : ''}`}>
          <Icon name="flag" size={36} tone="ruby" /><b>{first(f.name)}</b>{bad.has(f.id) ? <span class="mark bad" /> : !busy && !ui.locked ? <span class="mark idle" /> : null}
        </button>); })}
      <span class="rail-rule" />
      {chars.map(c => { const all = actsOf(c), used = plannedActs(P, c); return (
        <button type="button" key={c.id} class={`rail-item ${at('char', c.id) ? 'on' : ''}`} onClick={go(() => ui.open({ k: 'char', id: c.id }))} title={c.state === 'ok' ? `${c.name}, ${c.role}: ${all - used} of ${all} actions free` : `${c.name} is held captive`}>
          <Bust look={lookOf(g, c)} size={40} /><b>{first(c.name)}</b>
          <span class="candles small">{Array.from({ length: all }, (_, i) => <i key={i} class={i < used ? 'spent' : ''} />)}</span>
        </button>); })}
    </nav>
  );
}
