import { atTheDoor, fmt, ownChars, ownForces, soldiers } from '../engine';
import { useUI } from './ctx';
import { Face, roomUrl } from './paint';
import { Medal } from './Medal';
import { ART } from './pictures';
import { doorArt } from './Afar';
import { sightUrl } from './word';
import { actsOf, alarms, marchOf, milOf, plannedActs } from './counsel';

// The roster: everything the house has, down the left edge as painted roundels, like the party in an old game. One click
// goes to it. A flame is an action still free, and a red arc round a face is a wound.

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
  // the newest word from afar, and whoever is waiting for an answer
  const word = [...(P.rumours || [])].sort((a, b) => b.heard - a.heard || b.id - a.id)[0], fresh = (P.rumours || []).filter(r => r.heard === g.turn - 1).length, D = atTheDoor(g, P), answered = P.orders.some(o => o.code === 'B21');
  const first = (s: string) => s.replace(/^The /, '').split(' ')[0], pic = (u: string) => <span class="medal" style={`--pic:url(${u})`} />;
  return (
    <nav class="rail noprint" aria-label="Your house">
      <button type="button" class={`rail-item r-chart ${scene.k === 'map' && !ui.recap && ui.focus == null && ui.word == null ? 'on' : ''}`} onClick={go(() => { ui.setFocus(null); ui.open({ k: 'map' }); })} title="The chart of the realm">{pic(ART['still-survey'])}<b>Chart</b></button>
      <button type="button" class={`rail-item r-all ${scene.k === 'people' || scene.k === 'stage' ? 'on' : ''}`} onClick={go(() => ui.open({ k: 'people' }))} title="Everyone, and what they do this month">{pic(roomUrl(ui.role.room))}<b>Everyone</b></button>
      {word && <button type="button" class={`rail-item r-word ${ui.word != null ? 'on' : ''}`} onClick={go(() => ui.hear(word.id))} title="What travellers have told of far places">{pic(sightUrl(word) || '')}<b>Word</b>{fresh > 0 && <span class="mark idle" />}</button>}
      {D && <button type="button" class={`rail-item r-door ${scene.k === 'door' && !ui.recap ? 'on' : ''}`} onClick={go(() => ui.open({ k: 'door' }))} title={D.title}>{pic(doorArt(D))}<b>{D.at === 'hall' ? 'Door' : 'Road'}</b>{!answered && !ui.locked && <span class="mark bad" />}</button>}
      <span class="rail-rule" />
      {locs.map(f => (
        <button type="button" key={f.id} class={`rail-item r-land ${f.id === P.home ? 'r-home' : ''} ${at('city', f.id) ? 'on' : ''}`} onClick={go(() => ui.open({ k: 'city', id: f.id }))} title={bad.get(f.id) || `${f.name}, ${fmt(f.loc!.pop)} people`}>
          <Medal g={g} f={f} /><b>{first(f.name)}</b>{bad.has(f.id) && <span class="mark bad" />}
        </button>))}
      {fields.map(f => { const busy = !!marchOf(P, f.id) || !!milOf(P, f.id); return (
        <button type="button" key={f.id} class={`rail-item r-land ${at('army', f.id) || (scene.k === 'map' && ui.focus === f.id) ? 'on' : ''}`} onClick={go(() => goForce(f.id))} title={bad.get(f.id) || `${f.name}${soldiers(f) ? `, ${fmt(soldiers(f))} soldiers` : ''}${busy ? ', ordered' : ''}`}>
          <Medal g={g} f={f} /><b>{first(f.name)}</b>{bad.has(f.id) ? <span class="mark bad" /> : !busy && !ui.locked ? <span class="mark idle" /> : null}
        </button>); })}
      <span class="rail-rule" />
      {chars.map(c => { const all = actsOf(c), used = plannedActs(P, c); return (
        <button type="button" key={c.id} class={`rail-item soul ${at('char', c.id) ? 'on' : ''}`} onClick={go(() => ui.open({ k: 'char', id: c.id }))} title={c.state === 'ok' ? `${c.name}, ${c.role}: ${all - used} of ${all} actions free${c.wounds >= 1 ? `, wounds ${Math.round(c.wounds)} in a hundred` : ''}` : `${c.name} is held captive`}>
          <span class="medal" style={c.wounds >= 1 ? `--hurt:${Math.min(100, c.wounds)}%` : ''}><Face c={c} g={g} size={54} /></span><b>{first(c.name)}</b>
          <span class="flames">{Array.from({ length: all }, (_, i) => <i key={i} class={i < used ? 'spent' : ''} />)}</span>
        </button>); })}
    </nav>
  );
}
