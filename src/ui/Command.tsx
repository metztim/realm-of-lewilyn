import { SPECS, fmt, locAt, maxMP, soldiers, trimPath } from '../engine';
import { Btn, useUI, walk } from './ctx';
import { Shield } from './art';
import { endOf, follow, marchOf, milOf, targetsAt } from './counsel';
import { SEATS, advised, first } from './advisors';

// The force the map is taking commands for: where it is going, what it can do when it gets there.

export function CommandBar() {
  const ui = useUI(), { g, P } = ui, f = ui.focus != null ? g.forces[ui.focus] : undefined;
  if (ui.playing || ui.pick) return null;
  if (!f) return <div class="cmdbar idle noprint"><span class="cmd-hint">Click a banner of yours on the map, or a force in the roster, to command it. Click a holding twice to enter it.</span></div>;
  const march = marchOf(P, f.id), mil = milOf(P, f.id), path = String(march?.p.path || ''), mode = String(march?.p.mode || 'march');
  const pts = march ? walk(f, path) : [], reach = march ? trimPath(g, f, path, mode === 'forced' ? 1.3 : mode === 'stealth' ? 0.7 : 1).length : 0;
  const stop = march && reach > 0 ? pts[reach - 1] : [f.x, f.y], end = march ? endOf(f, path) : [f.x, f.y], dest = locAt(g, end[0], end[1]);
  // what stands where the force will be when the month's march is done
  const targets = ui.locked ? [] : targetsAt(g, P, f, stop[0], stop[1]);
  // the council's peaceful choice for this force, while it has no orders
  const adv = ui.ms.find(m => m.unit === f.id && !m.settled)?.options.find(o => !o.bold && advised(o)), by = adv && ui.seats[adv.seat];
  const asAdvised = () => {
    if (!adv) return;
    const before = P.orders.map(o => ({ ...o, p: { ...o.p } }));
    ui.act(g => follow(g.pos[g.player], adv));
    ui.say(`Ordered: ${adv.title}.`, () => ui.act(g => { g.pos[g.player].orders = before; }));
  };
  return (
    <div class="cmdbar noprint">
      <div class="cmd-who">
        <Shield name={P.name} faction={P.faction} size={30} />
        <div><b>{f.name}</b><span>{soldiers(f) ? `${fmt(soldiers(f))} soldiers` : 'a party'} · {maxMP(g, f)} movement points</span></div>
      </div>
      <div class="cmd-what">
        {march && pts.length
          ? <span>Marches {dest ? <>to <b>{dest.name}</b></> : <>to <b>{end[0]},{end[1]}</b></>}{reach < pts.length ? `, ${reach} of ${pts.length} provinces this month` : ''}{mode !== 'march' ? ` (${mode === 'forced' ? 'forced march' : 'by stealth'})` : ''}.</span>
          : <span>{ui.locked ? 'Holds its ground.' : 'Click a province to march there, or drag from the banner. The dots show this month’s reach; Shift-click adds a leg.'}</span>}
        {adv && <span class="cmd-ask">{by ? `${first(by)}, ${SEATS[adv.seat].title}` : 'The council'}: <b>{adv.title}</b>.</span>}
        {mil && <span class="cmd-then">Then: <b>{SPECS[mil.code]?.name.toLowerCase()}</b>{g.forces[+mil.p.target] ? ` (${g.forces[+mil.p.target].name})` : ''}</span>}
      </div>
      <div class="cmd-acts">
        {targets.filter(t => !(mil && mil.code === t.code && +mil.p.target === t.target)).slice(0, 3).map(t => (
          <Btn small kind="danger" key={t.code + t.target} title={SPECS[t.code]?.help} onClick={() => ui.give(t.code, f.id, { target: t.target, when: march ? 'post' : 'pre', ...(t.code === 'M1' ? { garrison: 0 } : {}) }, `${f.name}: ${t.label[0].toLowerCase()}${t.label.slice(1)}${march ? ' after the march' : ''}.`)}>{t.label}</Btn>))}
        {adv && <Btn small title={adv.why} onClick={asAdvised}>As advised</Btn>}
        {mil && !ui.locked && <Btn small onClick={() => ui.strike(mil.uid)}>Call it off</Btn>}
        {march && !ui.locked && <Btn small onClick={() => ui.strike(march.uid)}>Halt</Btn>}
        <Btn small kind="seal" onClick={() => ui.open({ k: 'army', id: f.id })}>Inspect</Btn>
        <Btn small kind="quiet" onClick={() => ui.setFocus(null)}>Done</Btn>
      </div>
    </div>
  );
}
