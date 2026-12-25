import { useState } from 'preact/hooks';
import { GOODS, ITEMS, TROOPS, capacity, captivesIn, charsIn, coord, defStr, fmt, forceKind, forceStr, locAt, maxMP, soldiers, stockWeight, trimPath, type Character, type Force, type Troop } from '../engine';
import { Btn, useNarrow, useUI, walk } from './ctx';
import { glassOf } from './art';
import { Face } from './paint';
import { useDark } from './theme';
import { Field, person, piece, rampart, ranks, useSoldiers } from './troops';
import { Actions, Icon, Stepper } from './Act';
import { marchOf } from './counsel';
import { UnitAhead } from './Outlook';
import { Bar, Fact, Ordered, Plaque } from './Parts';
import { GOOD_SIGN, Tokens, itemSign } from './Picks';

// A force as something to look at: the host drawn up on a field as it will stand in battle, with its commander's
// pavilion behind the line and its camp behind that. A leader stands before the company they lead, and is placed by
// dragging their face onto another, or by clicking the leader and then the company.

const label = (k: string) => GOODS[k]?.name || ITEMS[k]?.name || k;
const figuresOf = (n: number, per: number) => Math.max(1, Math.min(24, Math.ceil(n / per)));
const perOf = (f: Force) => { const most = Math.max(1, ...f.slots.map(t => t ? t.n : 0)); return Math.max(5, Math.ceil(most / 24 / 5) * 5); };

/** A block of soldiers for a small panel: one figure for about every ten, in ranks. */
function Block(p: { t: Troop; glass: string; per: number; night: boolean }) {
  const R = ranks({ full: figuresOf(p.t.n, p.per), alive: 99, glass: p.glass, up: false, night: p.night, what: TROOPS[p.t.kind].name }), h = R.tall + 8 + (R.rows - 1) * R.RH + 8;
  return <svg class="block" viewBox={`-68 ${-R.tall - 6 - (R.rows - 1) * R.RH} 136 ${h}`} preserveAspectRatio="xMidYMax meet" aria-hidden="true">{R.figs}</svg>;
}

/** Three soldiers of a kind, for a choice between kinds. */
export function Troopers(p: { kind: string; cloth: number }) {
  const { g } = useUI(), night = useDark(), R = ranks({ full: 3, alive: 99, glass: glassOf(g.pos[p.cloth]?.faction ?? 0), up: false, night, what: TROOPS[p.kind].name }); useSoldiers();
  return <svg class="troopers" viewBox={`-34 ${-R.tall - 4} 68 ${R.tall + 14}`} preserveAspectRatio="xMidYMax meet" aria-hidden="true">{R.figs}</svg>;
}

/** The slot a character will stand in once this month's orders are carried out. */
const slotOf = (ui: ReturnType<typeof useUI>, c: Character) => { const o = ui.P.orders.find(x => x.code === 'B1' && x.who === c.id); return o ? +o.p.slot : c.slot; };

/** The line-up in small, for the panel of a holding's barracks. */
export function Formation(p: { f: Force }) {
  const ui = useUI(), { g } = ui, f = p.f, cs = charsIn(g, f.id), glass = glassOf(g.pos[f.pos]?.faction ?? 0), per = perOf(f), night = useDark();
  useSoldiers();
  const token = (c: Character) => <button type="button" key={c.id} class="token" onClick={() => ui.open({ k: 'char', id: c.id })} title={c.name}><Face c={c} g={g} size={22} /><span><b>{c.name}</b></span></button>;
  const slot = (i: number) => {
    const t = f.slots[i], lead = cs.filter(c => slotOf(ui, c) === i + 1);
    return (
      <div key={i} class={`fslot ${i >= 5 ? 'reserve' : ''} ${t ? '' : 'empty'}`}>
        <span class="fslot-n">{i + 1}</span>
        {t ? <><Block t={t} glass={glass} per={per} night={night} /><div class="fslot-t"><b>{fmt(t.n)}</b> {TROOPS[t.kind].name.toLowerCase()}</div></> : <div class="fslot-none">{lead.length ? 'no soldiers' : 'empty'}</div>}
        {lead.map(token)}
      </div>
    );
  };
  const cmd = cs.filter(c => slotOf(ui, c) === 9);
  return (
    <div class="formation small">
      <div class="form-row front">{[0, 1, 2, 3, 4].map(slot)}</div>
      <div class="form-row back">{[5, 6, 7].map(slot)}<div class="fslot seat"><span class="fslot-n">Commander</span>{cmd.length ? cmd.map(token) : <div class="fslot-none">nobody commands</div>}</div></div>
    </div>
  );
}

const Q = 1.35;
/** Where everything stands: five across on a wide screen, two across on a narrow one. */
const LAY = {
  wide: { W: 1000, Y0: 10, H: 950, slot: (i: number): [number, number] => i < 5 ? [500 + (i - 2) * 190, 316] : [180 + (i - 5) * 205, 560], pav: [815, 585] as [number, number], camp: [440, 815] as [number, number], rx: 330, q: 1 },
  narrow: { W: 540, Y0: -10, H: 1700, slot: (i: number): [number, number] => i < 5 ? [i === 4 ? 270 : 140 + (i % 2) * 260, 300 + Math.floor(i / 2) * 225] : [140 + ((i - 5) % 2) * 260, 990 + Math.floor((i - 5) / 2) * 225], pav: [400, 1240] as [number, number], camp: [270, 1530] as [number, number], rx: 246, q: 0.72 },
};
const f1 = (n: number) => n.toFixed(1);

/** The host on its field. Slots 1 to 5 stand in front, 6 to 8 behind them, the commander by the pavilion, everyone else in camp. */
function Muster(p: { f: Force }) {
  const ui = useUI(), { g, P } = ui, f = p.f, mine = f.pos === P.id && !ui.locked, field = f.type === 'field', L = useNarrow() ? LAY.narrow : LAY.wide, MW = L.W, [CX, CAMP] = L.camp, [PX, BACK] = L.pav, q = L.q;
  const [held, setHeld] = useState<number | null>(null), [over, setOver] = useState<number | null>(null), night = useDark();
  useSoldiers(); useSoldiers('mini');
  const cs = charsIn(g, f.id), glass = glassOf(g.pos[f.pos]?.faction ?? 0), per = perOf(f), art = { cloth: glass, night };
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
    onKeyDown: (e: KeyboardEvent) => { if ((e.key === 'Enter' || e.key === ' ') && mine && held) { e.preventDefault(); assign(held, slot); } },
  });
  const cls = (slot: number, more = '') => `part slot ${more} ${over === slot ? 'over' : ''} ${held ? 'ready' : ''}`;
  const place = (c: Character) => { const s = slotOf(ui, c); return s === 9 ? 'commands the force' : s >= 1 && s <= 8 ? `leads slot ${s}` : field ? 'with the baggage' : 'in quarters'; };
  const names = (list: Character[]) => list.map(c => c.name.split(' ')[0]).join(' and ');
  /** Where each leader's face is shown: beside the name of the company they lead, before the pavilion, or by the fire. */
  const faces: { c: Character; x: number; y: number; s: number }[] = [];
  const stand = (list: Character[], x: number, y: number, s: number, gap = s + 12) => list.forEach((c, k) => faces.push({ c, x: x + (k - (list.length - 1) / 2) * gap, y, s }));
  /** The leaders themselves, each on a foot of their own. */
  const figures = (list: Character[], x: number, y: number, s: number, gap: number) => list.map((c, k) => person({ g, c, x: x + (k - (list.length - 1) / 2) * gap, y, s, ...art }));
  const slot = (i: number, x: number, y: number) => {
    const t = f.slots[i], n = i + 1, lead = cs.filter(c => slotOf(ui, c) === n), R = t ? ranks({ full: figuresOf(t.n, per), alive: 99, glass, up: true, night, what: TROOPS[t.kind].name }) : null;
    const depth = R ? (R.rows - 1) * R.RH * Q : 0, cy = y + depth / 2 - 12, ry = depth / 2 + 48, what = t ? `${fmt(t.n)} ${TROOPS[t.kind].name.toLowerCase()}` : lead.length ? 'no soldiers' : 'empty', ty = y + depth + 36;
    const led = t && lead.length ? 28 : 0; if (t) stand(lead, x - 68, ty - 1, 42, 26); else stand(lead, x, y + 62, 48);
    return (
      <g key={i} class={cls(n, `${i >= 5 ? 'reserve' : ''} ${t ? '' : 'bare'}`)} role="button" tabIndex={0} aria-label={`Slot ${n}: ${what}${lead.length ? `, led by ${names(lead)}` : ''}`} {...drop(n)}>
        <title>{`Slot ${n}${i >= 5 ? ', in reserve: it steps up when a slot in front falls' : ', in the front line'}${t ? `. ${what}, level ${t.lvl}, morale ${Math.round(t.morale)}. Each figure stands for about ${per}.` : ''}`}</title>
        <ellipse class="glow" cx={x} cy={cy} rx="98" ry={ry + 8} />
        <ellipse class="plot" cx={x} cy={cy} rx="90" ry={ry} />
        {R ? <>{figures(lead, x, y - 9, 2.05, 44)}<g transform={`translate(${x} ${y}) scale(${Q})`}>{R.figs}</g></> : figures(lead, x, cy + 20, 2.7, 58)}
        {!lead.length && <text class="slot-n" x={x} y={cy + 6}>{n}</text>}
        {t && <g class="cap" pointer-events="none">
          <text x={x + led} y={ty} class="cap-name sm">{what}</text>
          {t.lvl <= 9 ? <g class="pips">{Array.from({ length: t.lvl }, (_, k) => <path key={k} d={`M${x + led + (k - (t.lvl - 1) / 2) * 12},${ty + 9} l4.5,5 l-4.5,5 l-4.5,-5 Z`} />)}</g> : <text x={x + led} y={ty + 21} class="cap-sub">level {t.lvl}</text>}
          {t.morale < 60 && <text x={x + led} y={ty + 38} class="cap-sub low">morale {Math.round(t.morale)}</text>}
        </g>}
      </g>
    );
  };
  const line = [0, 1, 2, 3, 4, 5, 6, 7].map(i => slot(i, ...L.slot(i)));
  const cmd = cs.filter(c => slotOf(ui, c) === 9), loose = cs.filter(c => { const s = slotOf(ui, c); return !(s >= 1 && s <= 9); });
  stand(cmd, PX - 4, BACK + 72, 60); stand(loose, CX + 20, CAMP + 92, 48);
  const w = stockWeight(f), cap = capacity(g, f), wagons = field ? Math.max(1, Math.min(3, Math.ceil(w / Math.max(1, cap) * 3))) : 0, who = held ? g.chars[held] : undefined;
  return (
    <div class="muster-view"><Field g={g} x={f.x} y={f.y} at={0.13} /><div class="muster-in" style={`--w:${MW};--h:${L.H}`}>
      <svg class="muster-pic" viewBox={`0 ${L.Y0} ${MW} ${L.H}`} preserveAspectRatio="xMidYMid meet" role="group" aria-label={`${f.name}, drawn up as it will stand in battle`}>
        {!field && rampart({ x: MW / 2, y: 190, len: MW - 60, lv: f.loc?.walls || 1, ...art })}
        <g class="way" pointer-events="none"><path d={`M${MW / 2},${field ? 120 : 60} v-30 m-9,11 l9,-11 l9,11`} /><text x={MW / 2} y={field ? 144 : 84} class="cap-sub">The enemy</text></g>
        {field && Array.from({ length: MW > 600 ? 8 : 4 }, (_, i, a = MW > 600 ? 8 : 4) => piece({ key: 'sk' + i, n: 'stakes', x: MW / 2 + (i - (a - 1) / 2) * 116, y: 204 + (i % 2) * 5, s: 0.92, ...art }))}
        {[38, MW - 38].map(x => piece({ key: 'hb' + x, n: 'standard', x, y: L.slot(0)[1] - 28, s: 1, ...art }))}
        {line}
        <g class={cls(9, 'seat')} role="button" tabIndex={0} aria-label={`The commander's pavilion: ${cmd.length ? names(cmd) : 'nobody commands'}`} {...drop(9)}>
          <title>The commander’s pavilion: whoever stands here leads the whole force</title>
          <ellipse class="glow" cx={PX} cy={BACK + 4} rx="112" ry="80" /><ellipse class="plot" cx={PX} cy={BACK + 4} rx="104" ry="70" />
          {piece({ n: 'pavilion', x: PX, y: BACK, s: 1.28, ...art })}
          {figures(cmd, PX - 58, BACK + 30, 2.7, 58)}
        </g>
        <g class={cls(0, 'seat')} role="button" tabIndex={0} aria-label={`${field ? 'The baggage camp' : 'The quarters'}, out of the fight: ${loose.length ? names(loose) : 'nobody'}`} {...drop(0)}>
          <title>{field ? 'The camp, with the baggage: whoever stands here is out of the fight' : 'The quarters: whoever stands here is out of the fight'}</title>
          <ellipse class="glow" cx={CX} cy={CAMP} rx={L.rx + 12} ry="98" /><ellipse class="plot" cx={CX} cy={CAMP} rx={L.rx} ry="88" />
          {[['tent0', -232, -52, 1.2], ['tent2', -96, -62, 1.15], ['tent1', -176, 10, 1.25]].map(([n, dx, dy, s]) => piece({ key: n, n: n as string, x: CX + +dx * q, y: CAMP + +dy, s: +s, ...art }))}
          {Array.from({ length: wagons }, (_, i) => piece({ key: 'wg' + i, n: 'cart', x: CX + (150 + i * 88) * q, y: CAMP - 40 + (i % 2) * 52, s: 1.15, ...art }))}
          {piece({ n: 'rack', x: CX + 70 * q, y: CAMP - 62, s: 1.2, ...art })}
          {night && <circle cx={CX + 20 * q} cy={CAMP - 6} r="120" fill="url(#mu-fire)" />}
          {[['spearmen-b', -44, 26], ['militia-f', 62, -14], ['archers-f', -22, -24]].map(([n, dx, dy]) => piece({ key: n, n: n as string, x: CX + +dx * q, y: CAMP + +dy, s: 1.3, ...art }))}
          {piece({ n: 'fire', x: CX + 20 * q, y: CAMP + 8, s: 1.3, ...art })}
          {figures(loose, CX + 20, CAMP + 56, 2.05, 60)}
        </g>
        <defs><radialGradient id="mu-fire"><stop offset="0" stop-color="#ffb14a" stop-opacity="0.55" /><stop offset="1" stop-color="#ff8a2a" stop-opacity="0" /></radialGradient></defs>
      </svg>
      {faces.map(({ c, x, y, s }) => { const own = mine && c.pos === P.id; return (
        <button type="button" key={c.id} class={`leader ${held === c.id ? 'held' : ''} ${slotOf(ui, c) !== c.slot ? 'moved' : ''}`} style={`left:${f1(x / MW * 100)}%;top:${f1((y - L.Y0) / L.H * 100)}%;--s:${f1(s / MW * 100)}cqw`} draggable={own}
          aria-label={`${c.name}, ${place(c)}`} title={own ? `${c.name} ${place(c)}. Drag them, or click them and then the place.` : c.name}
          onDragStart={(e: DragEvent) => { e.dataTransfer?.setData('text/plain', String(c.id)); setHeld(c.id); }} onDragEnd={() => { setHeld(null); setOver(null); }}
          onClick={() => { if (own) setHeld(held === c.id ? null : c.id); else ui.open({ k: 'char', id: c.id }); }}><Face c={c} g={g} size={s} /></button>); })}
      {who && <div class="muster-hint"><b>Where should {who.name.split(' ')[0]} stand?</b><Btn small onClick={() => ui.open({ k: 'char', id: who.id })}>Look closer</Btn></div>}
    </div></div>
  );
}

export const Gone = (p: { what: string }) => { const ui = useUI(); return <div class="scene"><div class="scene-empty"><p>{p.what}</p><Btn onClick={() => ui.open({ k: 'map' })}>Back to the map</Btn></div></div>; };

export function ArmyScene(p: { id: number }) {
  const ui = useUI(), { g, P } = ui, f = g.forces[p.id];
  if (!f || f.pos !== P.id) return <Gone what="This force is no longer yours." />;
  const field = f.type === 'field', n = soldiers(f), cs = charsIn(g, f.id).filter(c => c.pos === P.id), caps = captivesIn(g, f.id);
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
          <span class="scene-title">{f.name}</span>
          <span class="signs"><Fact icon="people" what={`Soldiers: ${forceKind(f)}`} n={n} /><Fact icon="sword" what="Strength" n={field ? forceStr(g, f) : defStr(g, f)} />{field && n > 0 && <Fact icon="wheat" tone="emerald" what="Months of food carried" n={(food / mouths).toFixed(1)} bad={food < n} />}{w > cap && <Fact icon="crate" tone="ruby" what="Carrying more than it can bear" n={`${fmt(w)}/${fmt(cap)}`} bad />}</span>
        </div>
        <Ordered who={f.id} />
        <Muster f={f} />
      </div>
      <Plaque label="Orders of march">
        {field && (
          <>
            <div class="vitals">
              <Bar icon="wheat" what="Food carried, in months" value={food} max={mouths * 4} text={n ? (food / mouths).toFixed(1) : fmt(food)} tone={n && food < n ? 'bad' : 'good'} />
              <Bar icon="crate" what={`Load, of ${fmt(cap)} it can bear`} value={w} max={cap} text={fmt(w)} tone={w > cap ? 'bad' : ''} />
            </div>
            {march && end ? (
              <>
                <p class="plaque-note">{reach >= pts.length ? <>{pts.length} {pts.length === 1 ? 'province' : 'provinces'} to <b>{locAt(g, end[0], end[1])?.name || coord(end[0], end[1]).replace('⁠', '')}</b>, all within this month’s reach.</> : <>{pts.length} provinces in all. This month the force gets {reach ? <>as far as <b>{coord(stop[0], stop[1]).replace('⁠', '')}</b></> : 'nowhere'}; order the rest next month.</>}</p>
                <Tokens label="How it marches" value={mode} disabled={ui.locked} of={[{ v: 'march', l: 'March', icon: 'march' }, { v: 'forced', l: 'Forced', s: 'farther, and tired', icon: 'horse' }, { v: 'stealth', l: 'By stealth', s: 'shorter, unseen', icon: 'eye' }]} onPick={v => ui.give('V1', f.id, { path: march.p.path, mode: v }, '')} />
              </>
            ) : null}
            <div class="actions"><Btn kind="seal" disabled={ui.locked} onClick={toMap}>{march ? 'Change the march' : 'Plan a march'}</Btn><Fact icon="march" what="Movement points this month" n={maxMP(g, f)} /></div>
            <h4>When it meets an enemy</h4>
            <Tokens label="When it meets an enemy" value={enc.resp} disabled={ui.locked} of={[{ v: 'ignore', l: 'March on', icon: 'march' }, { v: 'attack', l: 'Attack', icon: 'sword' }, { v: 'block', l: 'Bar the way', icon: 'shield' }, { v: 'evade', l: 'Slip past', icon: 'eye' }]} onPick={v => ui.give('B9', f.id, { resp: v, max: enc.max }, '')} />
            {(enc.resp === 'attack' || enc.resp === 'block') && <div class="pick"><div><Stepper value={enc.max} min={10} max={400} onChange={v => ui.give('B9', f.id, { resp: enc.resp, max: v }, '')} unit="% of its own strength" /></div></div>}
            <h4>When it gives ground</h4>
            <div class="retreat" title="A low mark saves lives and loses battles. A high one wins or dies."><Icon name="flag" size={30} /><div class="share-ctl"><input type="range" min={10} max={90} step={5} value={retreat} disabled={ui.locked} aria-label="Losses at which the force withdraws" onInput={e => ui.give('B8', f.id, { pct: +(e.target as HTMLInputElement).value }, '')} /></div><b>{retreat}%</b></div>
          </>
        )}
        {caps.length > 0 && <p class="plaque-note">Held captive here: {caps.map(c => c.name).join(', ')}.</p>}
        {(Object.keys(f.stock).length > 0 || Object.keys(f.wares).length > 0) && <div class="store">{Object.entries(f.stock).filter(([, x]) => x > 0).map(([k, x]) => <span key={k} title={label(k)}><Icon name={GOOD_SIGN[k] || itemSign(k)} size={30} /><b>{fmt(x)}</b></span>)}{Object.keys(f.wares).length > 0 && <span title="Wares"><Icon name="crate" size={30} /><b>{fmt(Object.values(f.wares).reduce((s, x) => s + x, 0))}</b></span>}</div>}
        {field && n > 0 && <details class="fold"><summary>The months ahead</summary><UnitAhead unit={f.id} /></details>}
        {field ? <Actions who={f.id} /> : <><div class="actions"><Btn onClick={() => ui.open({ k: 'city', id: f.id })}>To the holding</Btn></div><Actions who={f.id} /></>}
      </Plaque>
    </div>
  );
}

