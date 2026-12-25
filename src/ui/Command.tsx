import { SPECS, fmt, locAt, soldiers, trimPath } from '../engine';
import { Btn, useUI, walk } from './ctx';
import { Icon } from './Act';
import { Medal } from './Medal';
import { endOf, marchOf, milOf, targetsAt } from './counsel';

// The force the map is taking commands for: what it is about to do, and what it could do where it will stand.

export function CommandBar() {
  const ui = useUI(), { g, P } = ui, f = ui.focus != null ? g.forces[ui.focus] : undefined;
  if (ui.playing || ui.pick || !f) return null;
  const march = marchOf(P, f.id), mil = milOf(P, f.id), path = String(march?.p.path || ''), mode = String(march?.p.mode || 'march');
  const pts = march ? walk(f, path) : [], reach = march ? trimPath(g, f, path, mode === 'forced' ? 1.3 : mode === 'stealth' ? 0.7 : 1).length : 0;
  const stop = march && reach > 0 ? pts[reach - 1] : [f.x, f.y], end = march ? endOf(f, path) : [f.x, f.y], dest = locAt(g, end[0], end[1]);
  // what stands where the force will be when the month's march is done. Whoever is being shown round learns to ride first
  const targets = ui.locked || ui.led ? [] : targetsAt(g, P, f, stop[0], stop[1]).filter(t => !(mil && mil.code === t.code && +mil.p.target === t.target)).slice(0, 3);
  const chip = (icon: string, text: string, title: string, uid: number) => <span class="cmd-chip"><Icon name={icon} flat size={14} /><b>{text}</b>{!ui.locked && <button type="button" class="x" aria-label={title} title={title} onClick={() => ui.strike(uid)}><Icon name="cross" flat size={10} /></button>}</span>;
  return (
    <div class="cmdbar noprint">
      <button type="button" class="cmd-who" title={`Inspect ${f.name}`} onClick={() => ui.open({ k: 'army', id: f.id })}><Medal g={g} f={f} /><b>{f.name}</b>{soldiers(f) > 0 && <span>{fmt(soldiers(f))}</span>}</button>
      {march && pts.length > 0 && chip('march', `${dest ? dest.name : `${end[0]},${end[1]}`}${reach < pts.length ? ` ${reach}/${pts.length}` : ''}`, 'Halt', march.uid)}
      {mil && chip('sword', `${SPECS[mil.code]?.name}${g.forces[+mil.p.target] ? `: ${g.forces[+mil.p.target].name}` : ''}`, 'Call it off', mil.uid)}
      {targets.map(t => <Btn small kind="danger" key={t.code + t.target} title={SPECS[t.code]?.help} onClick={() => ui.give(t.code, f.id, { target: t.target, when: march ? 'post' : 'pre', ...(t.code === 'M1' ? { garrison: 0 } : {}) }, `${f.name}: ${t.label[0].toLowerCase()}${t.label.slice(1)}${march ? ' after the march' : ''}.`)}>{t.label}</Btn>)}
      {!ui.locked && !march && !targets.length && <span class="cmd-hint">Click a province to march</span>}
      <button type="button" class="x" aria-label="Done" title="Done" onClick={() => ui.setFocus(null)}><Icon name="cross" flat size={12} /></button>
    </div>
  );
}
