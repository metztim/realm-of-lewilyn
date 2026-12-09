import { useState } from 'preact/hooks';
import {
  ATTRS, FACTIONS, GOODS, ITEMS, RACES, SKILLS, SPELLS, TROOPS, capacity, captivesIn, charsIn, coord, defStr, fmt, forceKind, forceStr, forcesAt, hostile, locAt, maxMP, ownChars, ownForces, soldiers, stat, stockWeight, trimPath, warKey,
  type Character, type Force, type Skill, type Troop,
} from '../engine';
import { Btn, Pill, useUI, walk } from './ctx';
import { Seal, Shield, glassOf } from './art';
import { Actions, Given, Icon, Stepper } from './Act';
import { actsOf, marchOf, plannedActs } from './counsel';

// A force as something to look at: its battle line as it will stand, its people, its baggage.
// A character is placed by dragging their seal onto a slot, or by clicking the seal and then the slot.

const label = (k: string) => GOODS[k]?.name || ITEMS[k]?.name || k;
const KIND_SIGN: Record<string, 'spear' | 'bow' | 'horse' | 'beast' | 'sword'> = { militia: 'spear', spearmen: 'spear', archers: 'bow', wardens: 'bow', riders: 'horse', knights: 'horse' };

/** A block of soldiers: one figure for about every ten, in ranks. */
function Block(p: { t: Troop; glass: string; per: number }) {
  const T = TROOPS[p.t.kind], sign = T.monster ? 'beast' : KIND_SIGN[p.t.kind] || 'sword';
  const n = Math.max(1, Math.min(24, Math.ceil(p.t.n / p.per))), cols = sign === 'horse' || sign === 'beast' ? 6 : 8, dx = 112 / cols, rows = Math.ceil(n / cols);
  const out = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols), k = i % cols, x = 10 + k * dx + (r % 2) * dx * 0.3, y = 58 - (rows - 1 - r) * 15;
    if (sign === 'beast') out.push(<g key={i}><ellipse cx={x + 3} cy={y - 6} rx="7.5" ry="5.5" fill="var(--sc-wood)" stroke="var(--sc-lead)" stroke-width="1.1" /><circle cx={x + 10} cy={y - 10} r="3.4" fill="var(--sc-wood)" stroke="var(--sc-lead)" stroke-width="1.1" /></g>);
    else out.push(
      <g key={i}>
        {sign === 'horse' && <ellipse cx={x + 1} cy={y - 2.5} rx="7" ry="3.6" fill="var(--sc-wood)" stroke="var(--sc-lead)" stroke-width="1" />}
        {sign === 'spear' || sign === 'horse' ? <path d={`M${x + 4},${y - 19} V${y - (sign === 'horse' ? 4 : 0)}`} stroke="var(--sc-lead)" stroke-width="1.2" /> : null}
        {sign === 'bow' && <path d={`M${x + 4},${y - 13} q5,5 0,10`} fill="none" stroke="var(--sc-lead)" stroke-width="1.2" />}
        <path d={`M${x - 3.2},${y - (sign === 'horse' ? 4 : 0)} l0.9,-6.6 q2.3,-2.2 4.6,0 l0.9,6.6 Z`} fill={p.glass} stroke="var(--sc-lead)" stroke-width="1" />
        <circle cx={x} cy={y - (sign === 'horse' ? 13.6 : 9.6)} r="2.6" fill="var(--sc-skin)" stroke="var(--sc-lead)" stroke-width="1" />
      </g>);
  }
  return <svg class="block" viewBox="0 0 132 64" preserveAspectRatio="xMidYMax meet" aria-hidden="true">{out}</svg>;
}

/** The slot a character will stand in once this month's orders are carried out. */
const slotOf = (ui: ReturnType<typeof useUI>, c: Character) => { const o = ui.P.orders.find(x => x.code === 'B1' && x.who === c.id); return o ? +o.p.slot : c.slot; };

export function Formation(p: { f: Force; small?: boolean }) {
  const ui = useUI(), { g, P } = ui, f = p.f, mine = f.pos === P.id && !ui.locked && !p.small;
  const [held, setHeld] = useState<number | null>(null), [over, setOver] = useState<number | null>(null);
  const cs = charsIn(g, f.id), glass = glassOf(g.pos[f.pos]?.faction ?? 0);
  const most = Math.max(1, ...f.slots.map(t => t ? t.n : 0)), per = Math.max(10, Math.ceil(most / 24 / 5) * 5);
  const assign = (cid: number, slot: number) => {
    const c = g.chars[cid]; setHeld(null); setOver(null); if (!c || c.pos !== P.id) return;
    const old = P.orders.find(x => x.code === 'B1' && x.who === cid);
    if (c.slot === slot) { if (old) ui.strike(old.uid); return; }
    ui.give('B1', cid, { slot }, slot === 9 ? `${c.name} takes command of ${f.name}` : slot ? `${c.name} leads slot ${slot} of ${f.name}` : `${c.name} stands out of the line`);
  };
  const drop = (slot: number) => ({
    onDragOver: (e: DragEvent) => { if (mine) { e.preventDefault(); setOver(slot); } }, onDragLeave: () => setOver(o => o === slot ? null : o),
    onDrop: (e: DragEvent) => { e.preventDefault(); const id = +(e.dataTransfer?.getData('text/plain') || 0); if (id) assign(id, slot); },
    onClick: () => { if (mine && held) assign(held, slot); },
  });
  const token = (c: Character) => (
    <button type="button" key={c.id} class={`token ${held === c.id ? 'held' : ''} ${slotOf(ui, c) !== c.slot ? 'moved' : ''}`} draggable={mine && c.pos === P.id} disabled={!mine && !p.small}
      onDragStart={(e: DragEvent) => { e.dataTransfer?.setData('text/plain', String(c.id)); setHeld(c.id); }} onDragEnd={() => { setHeld(null); setOver(null); }}
      onClick={(e: MouseEvent) => { e.stopPropagation(); if (p.small) ui.open({ k: 'char', id: c.id }); else if (mine) setHeld(held === c.id ? null : c.id); }}
      title={mine ? `${c.name}: drag to a slot, or click and then click the slot` : c.name}>
      <Seal c={c} g={g} size={p.small ? 22 : 28} /><span><b>{c.name}</b>{!p.small && <i>Tactics {stat(c, 'tac')} · Combat {stat(c, 'cmb')}</i>}</span>
    </button>
  );
  const slot = (i: number) => {
    const t = f.slots[i], lead = cs.filter(c => slotOf(ui, c) === i + 1);
    return (
      <div key={i} class={`fslot ${i >= 5 ? 'reserve' : ''} ${t ? '' : 'empty'} ${over === i + 1 ? 'over' : ''} ${held ? 'ready' : ''}`} {...drop(i + 1)}>
        <span class="fslot-n">{i + 1}</span>
        {t ? <><Block t={t} glass={glass} per={per} /><div class="fslot-t"><b>{fmt(t.n)}</b> {TROOPS[t.kind].name.toLowerCase()}</div>{!p.small && <div class="fslot-s">level {t.lvl} · morale {Math.round(t.morale)}</div>}</>
          : <div class="fslot-none">{lead.length ? 'no soldiers' : 'empty'}</div>}
        {lead.map(token)}
      </div>
    );
  };
  const cmd = cs.filter(c => slotOf(ui, c) === 9), loose = cs.filter(c => { const s = slotOf(ui, c); return !(s >= 1 && s <= 9); });
  return (
    <div class={`formation ${p.small ? 'small' : ''}`}>
      {!p.small && <div class="form-way"><Icon name="march" flat size={13} /><span>The enemy</span></div>}
      <div class="form-row front">{[0, 1, 2, 3, 4].map(slot)}</div>
      <div class="form-row back">
        {[5, 6, 7].map(slot)}
        <div class={`fslot seat ${over === 9 ? 'over' : ''} ${held ? 'ready' : ''}`} {...drop(9)}><span class="fslot-n">Commander</span>{cmd.length ? cmd.map(token) : <div class="fslot-none">nobody commands</div>}</div>
      </div>
      {!p.small && (
        <div class={`form-camp ${over === 0 ? 'over' : ''} ${held ? 'ready' : ''}`} {...drop(0)}>
          <span class="fslot-n">With the baggage, out of the fight</span>
          <div class="camp-list">{loose.length ? loose.map(token) : <span class="fslot-none">Everyone has a place in the line.</span>}</div>
        </div>
      )}
      {!p.small && <p class="form-key">Each figure stands for about {per} soldiers. Slots 1 to 5 meet the enemy first; 6 to 8 are the reserve and step up when a slot falls. A leader in a slot lends their Tactics to its soldiers.</p>}
    </div>
  );
}

function Gauge(p: { label: string; value: number; max: number; text: string; tone?: string }) {
  return <div class="gauge"><span class="gauge-l">{p.label}</span><span class={`gauge-bar ${p.tone || ''}`}><i style={{ width: `${Math.max(0, Math.min(100, p.value / Math.max(1, p.max) * 100))}%` }} /></span><span class="gauge-t">{p.text}</span></div>;
}
function Chips<T extends string | number>(p: { value: T; opts: [T, string, string?][]; onPick: (v: T) => void; disabled?: boolean }) {
  return <div class="opts">{p.opts.map(([v, l, s]) => <button type="button" key={String(v)} disabled={p.disabled} class={`opt ${v === p.value ? 'on' : ''}`} onClick={() => p.onPick(v)}><b>{l}</b>{s && <span>{s}</span>}</button>)}</div>;
}
const Gone = (p: { what: string }) => { const ui = useUI(); return <div class="scene"><div class="scene-empty"><p>{p.what}</p><Btn onClick={() => ui.open({ k: 'map' })}>Back to the map</Btn></div></div>; };

export function ArmyScene(p: { id: number }) {
  const ui = useUI(), { g, P } = ui, f = g.forces[p.id];
  if (!f || f.pos !== P.id) return <Gone what="This force is no longer yours." />;
  const field = f.type === 'field', n = soldiers(f), cs = charsIn(g, f.id).filter(c => c.pos === P.id), caps = captivesIn(g, f.id), here = locAt(g, f.x, f.y);
  const w = stockWeight(f), cap = capacity(g, f), food = f.stock.food || 0, mouths = Math.max(1, n);
  const march = marchOf(P, f.id), b9 = P.orders.find(o => o.who === f.id && o.code === 'B9'), b8 = P.orders.find(o => o.who === f.id && o.code === 'B8');
  const enc = b9 ? { resp: String(b9.p.resp), max: +b9.p.max } : f.enc, retreat = b8 ? +b8.p.pct : f.retreat;
  const mode = String(march?.p.mode || 'march'), mult = mode === 'forced' ? 1.3 : mode === 'stealth' ? 0.7 : 1;
  const pts = march ? walk(f, String(march.p.path || '')) : [], reach = march ? trimPath(g, f, String(march.p.path || ''), mult).length : 0, end = pts[pts.length - 1], stop = pts[Math.max(0, reach - 1)];
  const toMap = () => { ui.setFocus(f.id); ui.open({ k: 'map' }); ui.select(f.x, f.y, true); };
  return (
    <div class="scene army">
      <div class="scene-stage muster">
        <div class="scene-bar">
          <Btn small onClick={() => ui.open({ k: 'map' })}>To the map</Btn>
          <span class="scene-title">{f.name}</span>
          <span class="scene-sub">{forceKind(f)} · {fmt(n)} soldiers · strength {fmt(field ? forceStr(g, f) : defStr(g, f))}</span>
        </div>
        <div class="muster-field"><Formation f={f} /></div>
      </div>
      <aside class="plaque">
        <div class="plaque-head"><Icon name={field ? 'flag' : 'shield'} size={38} tone="ruby" /><div><h3>{f.name}</h3><span class="muted">{field ? <>In the field{here ? ` at ${here.name}` : ''}, province {coord(f.x, f.y).replace('⁠', '')}</> : 'The garrison of the holding'}</span></div></div>
        {field && (
          <>
            <Gauge label="Food" value={food} max={mouths * 4} text={n ? `${fmt(food)} · ${(food / mouths).toFixed(1)} months` : `${fmt(food)}`} tone={n && food < n ? 'bad' : 'good'} />
            <Gauge label="Load" value={w} max={cap} text={`${fmt(w)} of ${fmt(cap)}`} tone={w > cap ? 'bad' : ''} />
            <h4>The march</h4>
            {march && end ? (
              <>
                <p class="plaque-note">{reach >= pts.length ? <>{pts.length} {pts.length === 1 ? 'province' : 'provinces'} to <b>{locAt(g, end[0], end[1])?.name || coord(end[0], end[1]).replace('⁠', '')}</b>, all within this month’s reach.</> : <>{pts.length} provinces in all. This month the force gets {reach ? <>as far as <b>{coord(stop[0], stop[1]).replace('⁠', '')}</b></> : 'nowhere'}; order the rest next month.</>}</p>
                <Chips value={mode} disabled={ui.locked} opts={[['march', 'March'], ['forced', 'Forced march', '30% farther, fights at 60%'], ['stealth', 'By stealth', '30% shorter, hard to sight']]} onPick={v => ui.give('V1', f.id, { path: march.p.path, mode: v }, '')} />
              </>
            ) : <p class="plaque-note">The force stays where it is. It can go {maxMP(g, f)} movement points this month.</p>}
            <div class="actions"><Btn kind="seal" disabled={ui.locked} onClick={toMap}>{march ? 'Change the march on the map' : 'Plan a march on the map'}</Btn></div>
            <h4>When it meets an enemy</h4>
            <Chips value={enc.resp} disabled={ui.locked} opts={[['ignore', 'March on'], ['attack', 'Attack'], ['block', 'Bar the way'], ['evade', 'Slip past']]} onPick={v => ui.give('B9', f.id, { resp: v, max: enc.max }, '')} />
            {(enc.resp === 'attack' || enc.resp === 'block') && <div class="pickrow"><span class="lbl">Up to</span><div><Stepper value={enc.max} min={10} max={400} onChange={v => ui.give('B9', f.id, { resp: enc.resp, max: v }, '')} unit="% of its own strength" /></div></div>}
            <h4>When it gives ground</h4>
            <div class="share"><div class="share-n"><b>{retreat}%</b><span>of its strength lost</span></div><div class="share-ctl"><input type="range" min={10} max={90} step={5} value={retreat} disabled={ui.locked} aria-label="Losses at which the force withdraws" onInput={e => ui.give('B8', f.id, { pct: +(e.target as HTMLInputElement).value }, '')} /></div></div>
            <p class="muted small">A low mark saves lives and loses battles. A high one wins or dies.</p>
          </>
        )}
        {cs.length > 0 && <><h4>Its people</h4><div class="folk">{cs.map(c => <button type="button" key={c.id} class="person" onClick={() => ui.open({ k: 'char', id: c.id })}><Seal c={c} g={g} size={30} /><span><b>{c.name}</b><i>{c.role} · {actsOf(c) - plannedActs(P, c)} of {actsOf(c)} actions free</i></span></button>)}</div></>}
        {caps.length > 0 && <p class="plaque-note">Held captive here: {caps.map(c => c.name).join(', ')}.</p>}
        <h4>{field ? 'Baggage' : 'In store'}</h4>
        <div class="store">{Object.entries(f.stock).filter(([, x]) => x > 0).map(([k, x]) => <span key={k}><b>{fmt(x)}</b> {label(k).toLowerCase()}</span>)}{Object.keys(f.wares).length > 0 && <span><b>{fmt(Object.values(f.wares).reduce((s, x) => s + x, 0))}</b> wares</span>}{!Object.keys(f.stock).length && <span class="muted">Nothing.</span>}</div>
        <h4>Ordered this month</h4>
        <Given who={f.id} also={cs.map(c => c.id)} empty={<span class="muted">{field ? 'Nothing yet. The force holds its ground.' : 'Nothing new.'}</span>} />
        {field ? <Actions who={f.id} title="What the force can do" /> : <><div class="actions"><Btn onClick={() => ui.open({ k: 'city', id: f.id })}>To the holding</Btn></div><Actions who={f.id} /></>}
      </aside>
    </div>
  );
}

// ---------- a character ----------
function Dial(p: { name: string; v: number; max?: number }) {
  const max = p.max ?? 10;
  return <div class="dial"><span class="dial-l">{p.name}</span><span class="pips">{Array.from({ length: max }, (_, i) => <i key={i} class={i < p.v ? 'on' : ''} />)}</span><b class="dial-n">{p.v}</b></div>;
}
export function CharScene(p: { id: number }) {
  const ui = useUI(), { g, P } = ui, c = g.chars[p.id];
  if (!c || c.pos !== P.id || c.state === 'dead') return <Gone what="This character is no longer with your house." />;
  const f = g.forces[c.force], used = plannedActs(P, c), all = actsOf(c), skills = (Object.keys(SKILLS) as Skill[]).filter(k => stat(c, k) > 0);
  const slot = (() => { const o = P.orders.find(x => x.code === 'B1' && x.who === c.id); return o ? +o.p.slot : c.slot; })();
  const mates = f ? forcesAt(g, f.x, f.y).filter(x => x.pos === P.id) : [];
  return (
    <div class="scene sheet">
      <div class="scene-stage portrait">
        <div class="scene-bar">
          <Btn small onClick={() => ui.open({ k: 'map' })}>To the map</Btn>
          <span class="scene-title">{c.name}</span>
          <span class="scene-sub">{c.role}{c.main ? ' · head of the house' : ''} · {RACES[c.race].name}</span>
        </div>
        <div class="portrait-body">
          <div class="portrait-seal"><Seal c={c} g={g} size={168} /><div class="candles" title={`${all - used} of ${all} actions free this month`}>{Array.from({ length: all }, (_, i) => <i key={i} class={i < used ? 'spent' : ''} />)}</div><span class="muted">{c.state !== 'ok' ? 'Held captive' : `${all - used} of ${all} actions free`}</span></div>
          <div class="portrait-stats">
            {(Object.keys(ATTRS) as (keyof typeof ATTRS)[]).map(k => <Dial key={k} name={ATTRS[k]} v={stat(c, k)} />)}
            {skills.map(k => <Dial key={k} name={SKILLS[k]} v={stat(c, k)} />)}
            <Gauge label="Wounds" value={c.wounds} max={100} text={c.wounds > 0 ? `${Math.round(c.wounds)} in a hundred` : 'none'} tone={c.wounds >= 50 ? 'bad' : c.wounds > 0 ? '' : 'good'} />
            {stat(c, 'arcana') > 0 && <Gauge label="Mana" value={c.mana} max={Math.max(c.mana, stat(c, 'arcana') * 10)} text={String(Math.round(c.mana))} tone="blue" />}
            {stat(c, 'faith') > 0 && <Gauge label="Favour" value={c.favour} max={Math.max(c.favour, stat(c, 'faith') * 10)} text={String(Math.round(c.favour))} tone="gold" />}
            <div class="tags">
              {c.renown > 0 && <Pill tone="gold">Renown {c.renown}</Pill>}
              {c.titles.map(t => <Pill key={t}>{t}</Pill>)}
              {c.gear.map(i => <Pill key={i} title={ITEMS[i]?.desc}>{ITEMS[i]?.name || i}</Pill>)}
              {c.spells.map(s => <Pill key={s} tone={c.battleSpell === s ? 'blue' : ''} title={SPELLS[s]?.desc}>{SPELLS[s]?.name || s}{c.battleSpell === s ? ', readied' : ''}</Pill>)}
            </div>
          </div>
        </div>
      </div>
      <aside class="plaque">
        <div class="plaque-head"><Seal c={c} g={g} size={38} /><div><h3>{c.name}</h3><span class="muted">{c.state !== 'ok' ? `Held by ${g.pos[f?.pos ?? 0]?.name}` : <>In {f?.name}{slot === 9 ? ', commanding' : slot ? `, leading slot ${slot}` : ''}</>}</span></div></div>
        {c.state === 'ok' && f && (
          <div class="folk">
            {mates.map(x => <button type="button" key={x.id} class="person" onClick={() => ui.open(x.type === 'location' ? { k: 'city', id: x.id } : { k: 'army', id: x.id })}><Icon name={x.type === 'location' ? 'tower' : 'flag'} size={30} tone={x.type === 'location' ? '' : 'ruby'} /><span><b>{x.name}</b><i>{x.id === f.id ? 'where they are' : 'in the same province'}</i></span></button>)}
          </div>
        )}
        <h4>Ordered this month</h4>
        <Given who={c.id} empty={<span class="muted">Nothing yet.</span>} />
        {c.state === 'ok' ? <Actions who={c.id} title={`What ${c.name.split(' ')[0]} can do`} /> : <p class="plaque-note">A captive gives no orders. Another character of yours can attempt a rescue, or the house can pay a ransom.</p>}
      </aside>
    </div>
  );
}

// ---------- the house itself ----------
export function HouseScene() {
  const ui = useUI(), { g, P } = ui;
  const locs = ownForces(g, P.id).filter(f => f.type === 'location'), fields = ownForces(g, P.id).filter(f => f.type === 'field'), chars = ownChars(g, P.id);
  const people = locs.reduce((s, f) => s + f.loc!.pop, 0), men = ownForces(g, P.id).reduce((s, f) => s + soldiers(f), 0);
  return (
    <div class="scene sheet">
      <div class="scene-stage portrait">
        <div class="scene-bar"><Btn small onClick={() => ui.open({ k: 'map' })}>To the map</Btn><span class="scene-title">{P.name}</span><span class="scene-sub">{FACTIONS[P.faction].name}</span></div>
        <div class="portrait-body">
          <div class="portrait-seal"><Shield name={P.name} faction={P.faction} size={168} /><span class="muted">{FACTIONS[P.faction].short}</span></div>
          <div class="portrait-stats">
            <div class="bigstats">
              <div><b>{fmt(P.crowns)}</b><span>crowns</span></div><div><b>{P.income >= 0 ? '+' : ''}{fmt(P.income)}</b><span>last month</span></div><div><b>{P.renown}</b><span>renown</span></div>
              <div><b>{fmt(people)}</b><span>people</span></div><div><b>{fmt(men)}</b><span>soldiers</span></div><div><b>{chars.length}</b><span>characters</span></div>
            </div>
            <h4>The factions</h4>
            <div class="folk">{[1, 2, 3, 4, 5].filter(k => FACTIONS[k]).map(k => { const own = k === P.faction, war = !own && (k === 5 || !!g.war[warKey(P.faction, k)]); return (
              <div class="person still" key={k}><span class="dot big" style={{ background: glassOf(k) }} /><span><b>{FACTIONS[k].name}</b><i>{own ? 'Your faction' : war ? 'At war with yours' : 'At peace with yours'}</i></span></div>); })}
            </div>
          </div>
        </div>
      </div>
      <aside class="plaque">
        <div class="plaque-head"><Shield name={P.name} faction={P.faction} size={38} /><div><h3>The house itself</h3><span class="muted">Votes, gifts, captives, and contests</span></div></div>
        <h4>Ordered this month</h4>
        <Given who={0} empty={<span class="muted">Nothing yet.</span>} />
        <Actions who={0} />
      </aside>
    </div>
  );
}
void hostile;
