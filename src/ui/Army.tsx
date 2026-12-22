import { useState } from 'preact/hooks';
import {
  ATTRS, FACTIONS, GOODS, ITEMS, RACES, SKILLS, SPELLS, TROOPS, capacity, captivesIn, charsIn, coord, defStr, fmt, forceKind, forceStr, forcesAt, hostile, locAt, maxMP, ownChars, ownForces, soldiers, stat, stockWeight, trimPath, warKey,
  type Character, type Force, type Skill, type Troop,
} from '../engine';
import { Btn, useNarrow, useUI, walk } from './ctx';
import { glassOf } from './art';
import { Face } from './paint';
import { INK, V, hash, makeIso, tone } from './iso';
import { J, S, rampart, ranks } from './troops';
import { Actions, Given, Icon, Stepper } from './Act';
import { actsOf, marchOf, plannedActs } from './counsel';
import { Ask } from './Seats';
import { UnitAhead } from './Outlook';

// A force as something to look at: the host drawn up on a field as it will stand in battle, with its commander's
// pavilion behind the line and its camp behind that. A leader is placed by dragging their seal onto a company,
// or by clicking the leader and then the company.

const label = (k: string) => GOODS[k]?.name || ITEMS[k]?.name || k;
const figuresOf = (n: number, per: number) => Math.max(1, Math.min(24, Math.ceil(n / per)));
const perOf = (f: Force) => { const most = Math.max(1, ...f.slots.map(t => t ? t.n : 0)); return Math.max(5, Math.ceil(most / 24 / 5) * 5); };

/** A block of soldiers for a small panel: one figure for about every ten, in ranks. */
function Block(p: { t: Troop; glass: string; per: number }) {
  const R = ranks({ full: figuresOf(p.t.n, p.per), alive: 99, glass: p.glass, up: true, what: TROOPS[p.t.kind].name }), h = R.tall + 8 + (R.rows - 1) * R.RH + 6;
  return <svg class="block" viewBox={`-66 ${-R.tall - 8} 132 ${h}`} preserveAspectRatio="xMidYMax meet" aria-hidden="true">{R.figs}</svg>;
}

/** The slot a character will stand in once this month's orders are carried out. */
const slotOf = (ui: ReturnType<typeof useUI>, c: Character) => { const o = ui.P.orders.find(x => x.code === 'B1' && x.who === c.id); return o ? +o.p.slot : c.slot; };

/** The line-up in small, for the panel of a holding's barracks. */
export function Formation(p: { f: Force }) {
  const ui = useUI(), { g } = ui, f = p.f, cs = charsIn(g, f.id), glass = glassOf(g.pos[f.pos]?.faction ?? 0), per = perOf(f);
  const token = (c: Character) => <button type="button" key={c.id} class="token" onClick={() => ui.open({ k: 'char', id: c.id })} title={c.name}><Face c={c} g={g} size={22} /><span><b>{c.name}</b></span></button>;
  const slot = (i: number) => {
    const t = f.slots[i], lead = cs.filter(c => slotOf(ui, c) === i + 1);
    return (
      <div key={i} class={`fslot ${i >= 5 ? 'reserve' : ''} ${t ? '' : 'empty'}`}>
        <span class="fslot-n">{i + 1}</span>
        {t ? <><Block t={t} glass={glass} per={per} /><div class="fslot-t"><b>{fmt(t.n)}</b> {TROOPS[t.kind].name.toLowerCase()}</div></> : <div class="fslot-none">{lead.length ? 'no soldiers' : 'empty'}</div>}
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

const G = makeIso(500, 520, 1), Z = makeIso(500, 520, 1.5), Q = 1.35;
/** Where everything stands: five across on a wide screen, two across on a narrow one. */
const LAY = {
  wide: { W: 1000, Y0: -40, H: 1010, q: 1, slot: (i: number): [number, number] => i < 5 ? [500 + (i - 2) * 186, 318] : [190 + (i - 5) * 205, 545], pav: [806, 545] as [number, number], camp: [500, 790] as [number, number], rx: 318 },
  narrow: { W: 540, Y0: -60, H: 1790, q: 0.7, slot: (i: number): [number, number] => i < 5 ? [i === 4 ? 270 : 140 + (i % 2) * 260, 300 + Math.floor(i / 2) * 225] : [140 + ((i - 5) % 2) * 260, 990 + Math.floor((i - 5) / 2) * 225], pav: [400, 1215] as [number, number], camp: [270, 1500] as [number, number], rx: 246 },
};
const f1 = (n: number) => n.toFixed(1);

/** The host on its field. Slots 1 to 5 stand in front, 6 to 8 behind them, the commander by the pavilion, everyone else in camp. */
function Muster(p: { f: Force }) {
  const ui = useUI(), { g, P } = ui, f = p.f, mine = f.pos === P.id && !ui.locked, field = f.type === 'field', L = useNarrow() ? LAY.narrow : LAY.wide, MW = L.W, MH = L.Y0 + L.H, [CX, CAMP] = L.camp, [PX, BACK] = L.pav, q = L.q;
  const [held, setHeld] = useState<number | null>(null), [over, setOver] = useState<number | null>(null);
  const cs = charsIn(g, f.id), glass = glassOf(g.pos[f.pos]?.faction ?? 0), per = perOf(f);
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
  /** A leader on the field: a taller figure under a gold banner. Click to pick them up. */
  const leader = (c: Character, x: number, y: number) => { const [wx, wy] = J.world(x, y), own = mine && c.pos === P.id; return (
    <g key={c.id} class={`leader ${held === c.id ? 'held' : ''}`} role="button" tabIndex={0} aria-label={`${c.name}, ${place(c)}`}
      onClick={(e: MouseEvent) => { e.stopPropagation(); if (own) setHeld(held === c.id ? null : c.id); else ui.open({ k: 'char', id: c.id }); }}
      onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (own) setHeld(held === c.id ? null : c.id); else ui.open({ k: 'char', id: c.id }); } }}>
      <title>{own ? `${c.name}: click, then click where they should stand` : c.name}</title>
      <ellipse class="glow" cx={x} cy={y - 18} rx="22" ry="32" />
      {J.flag('f', wx - 2.4, wy - 2.4, 0, 31, V('gold'), true)}
      {J.man('m', wx, wy, glass, { s: 1.85 })}
      <circle cx={x} cy={f1(y - 9.4 * 1.85 * S - 6.6)} r="2.8" fill={V('gold')} stroke={INK} stroke-width="0.7" />
    </g>); };
  const names = (list: Character[]) => list.map(c => c.name.split(' ')[0]).join(' and ');
  const slot = (i: number, x: number, y: number) => {
    const t = f.slots[i], n = i + 1, lead = cs.filter(c => slotOf(ui, c) === n), R = t ? ranks({ full: figuresOf(t.n, per), alive: 99, glass, up: true, what: TROOPS[t.kind].name }) : null;
    const depth = R ? (R.rows - 1) * R.RH * Q : 0, cy = y + depth / 2 - 12, ry = depth / 2 + 46, what = t ? `${fmt(t.n)} ${TROOPS[t.kind].name.toLowerCase()}` : lead.length ? 'no soldiers' : 'empty';
    return (
      <g key={i} class={cls(n, `${i >= 5 ? 'reserve' : ''} ${t ? '' : 'bare'}`)} role="button" tabIndex={0} aria-label={`Slot ${n}: ${what}${lead.length ? `, led by ${names(lead)}` : ''}`} {...drop(n)}>
        <title>{`Slot ${n}${i >= 5 ? ', in reserve' : ''}: ${what}`}</title>
        <ellipse class="glow" cx={x} cy={cy} rx="96" ry={ry + 8} />
        <ellipse class="plot" cx={x} cy={cy} rx="89" ry={ry} />
        {lead.map((c, k) => leader(c, x - (lead.length - 1) * 13 + k * 26, R ? y - 27 : y + 8))}
        {R && <g transform={`translate(${x} ${y}) scale(${Q})`}>{R.figs}</g>}
        <g class="slot-n" pointer-events="none"><circle cx={x + 76} cy={cy - ry + 10} r="12" /><text x={x + 76} y={f1(cy - ry + 10 + 4.17)}>{n}</text></g>
        <g class="cap" pointer-events="none">
          <text x={x} y={y + depth + 34} class="cap-name sm">{what}</text>
          {t && <text x={x} y={y + depth + 34} dy="1.3em" class="cap-sub">level {t.lvl} · morale {Math.round(t.morale)}</text>}
          {lead.length > 0 && <text x={x} y={y + depth + 34} dy={t ? '2.55em' : '1.3em'} class="cap-sub led">led by {names(lead)}</text>}
        </g>
      </g>
    );
  };
  const cmd = cs.filter(c => slotOf(ui, c) === 9), loose = cs.filter(c => { const s = slotOf(ui, c); return !(s >= 1 && s <= 9); });
  const [tx, ty] = Z.world(PX + 6, BACK - 16), [fx, fy] = Z.world(CX + 10, CAMP + 10);
  const w = stockWeight(f), cap = capacity(g, f), wagons = field ? Math.max(1, Math.min(3, Math.ceil(w / Math.max(1, cap) * 3))) : 0;
  const edge: [number, number, number][] = [];
  for (let i = 0; i < 520 && edge.length < 64; i++) { const sx = -200 + hash(i, 3, 9) * (MW + 400), sy = L.Y0 - 60 + hash(i, 4, 9) * (L.H + 120), side = Math.min(sx, MW - sx); if (side < -14 || (sy < (field ? 100 : 40) && Math.abs(sx - MW / 2) > 120) || (sy > MH - 34 && Math.abs(sx - CX) > L.rx - 40)) edge.push([sx, sy, hash(i, 5, 9)]); }
  edge.sort((a, b) => a[1] - b[1]);
  const token = (c: Character) => (
    <button type="button" key={c.id} class={`token ${held === c.id ? 'held' : ''} ${slotOf(ui, c) !== c.slot ? 'moved' : ''}`} draggable={mine && c.pos === P.id}
      onDragStart={(e: DragEvent) => { e.dataTransfer?.setData('text/plain', String(c.id)); setHeld(c.id); }} onDragEnd={() => { setHeld(null); setOver(null); }}
      onClick={() => { if (mine && c.pos === P.id) setHeld(held === c.id ? null : c.id); else ui.open({ k: 'char', id: c.id }); }}
      title={mine ? `${c.name}: drag onto the field, or click and then click where they should stand` : c.name}>
      <Face c={c} g={g} size={28} /><span><b>{c.name}</b><i>{place(c)}</i></span>
    </button>
  );
  return (
    <>
      <div class="muster-view" style={`--ar:${MW} / ${L.H}`}><svg class="city-pic" viewBox={`0 ${L.Y0} ${MW} ${L.H}`} preserveAspectRatio="xMidYMid meet" role="group" aria-label={`${f.name}, drawn up as it will stand in battle`}>
        <defs>
          <linearGradient id="mu-haze" gradientUnits="userSpaceOnUse" x1="0" y1="-120" x2="0" y2="250"><stop offset="0" stop-color={V('haze')} stop-opacity="0.85" /><stop offset="1" stop-color={V('haze')} stop-opacity="0" /></linearGradient>
          <radialGradient id="mu-cloud"><stop offset="0" stop-color={V('shade')} stop-opacity="0.2" /><stop offset="1" stop-color={V('shade')} stop-opacity="0" /></radialGradient>
        </defs>
        <rect x="-3000" y="-3000" width="7000" height="7000" fill={V('grass')} />
        {Array.from({ length: 26 }, (_, i) => { const [x, y] = G.world(-200 + hash(i, 1, 6) * (MW + 400), -100 + hash(i, 2, 6) * (MH + 200)), d = 60 + hash(i, 3, 6) * 130; return G.patch('gp' + i, x - d / 2, y - d / 2, d, d * (0.6 + hash(i, 4, 6) * 0.6), i % 2 ? V('grass2') : tone(V('grass'), -9), { sw: 0, op: 0.5 }); })}
        {Array.from({ length: 80 }, (_, i) => { const x = -100 + hash(i, 5, 6) * (MW + 200), y = 30 + hash(i, 6, 6) * (MH - 50); return <path key={'tf' + i} d={`M${x.toFixed(0)},${y.toFixed(0)} l2,-5 l1.5,5 l2.5,-4`} fill="none" stroke={tone(V('grass'), -22)} stroke-width="0.9" opacity="0.6" />; })}
        {edge.map(([sx, sy, r], i) => { const [x, y] = G.world(sx, sy); return r > 0.88 ? G.rock('rk' + i, x, y, 11 + r * 9, 9 + r * 12, V('rock'), { n: i, sides: 5 }) : G.tree('tr' + i, x, y, 2.6 + r * 1.5, r > 0.4, i); })}
        {!field && rampart(G, 60, MW - 120, 214, f.loc?.walls || 1, glass)}
        <g class="way" pointer-events="none"><path d={`M${MW / 2},${field ? 160 : 106} v-34 m-9,11 l9,-11 l9,11`} fill="none" stroke={V('lead')} stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /><text x={MW / 2} y={field ? 186 : 60} class="cap-key way-t">The enemy</text></g>

        {field && MW > 600 && Array.from({ length: 30 }, (_, i) => { const x = 86 + i * 28.5, y = 236 + (i % 2) * 5; return <g key={'sk' + i}><path d={`M${x},${y} l5,-17`} stroke={INK} stroke-width="3.6" stroke-linecap="round" /><path d={`M${x},${y} l5,-17`} stroke={V('wood')} stroke-width="2" stroke-linecap="round" /></g>; })}
        {[36, MW - 36].map(x => { const [wx, wy] = G.world(x, L.slot(0)[1] + 20); return G.flag('hb' + x, wx, wy, 0, 64, glass, true); })}
        {[0, 1, 2, 3, 4, 5, 6, 7].map(i => slot(i, ...L.slot(i)))}
        <g class={cls(9)} role="button" tabIndex={0} aria-label={`The commander's pavilion: ${cmd.length ? names(cmd) : 'nobody commands'}`} {...drop(9)}>
          <title>The commander’s pavilion</title>
          <ellipse class="glow" cx={PX} cy={BACK + 4} rx="104" ry="76" />
          <ellipse class="plot" cx={PX} cy={BACK + 4} rx="96" ry="66" />
          {Z.tent('t', tx - 27, ty - 27, 54, 46, glass, { flag: V('gold') })}
          {cmd.map((c, k) => leader(c, PX - 52 + k * 26, BACK + 44))}
          <g class="cap" pointer-events="none"><text x={PX} y={BACK + 96} class="cap-name sm">Commander</text><text x={PX} y={BACK + 96} dy="1.3em" class="cap-sub">{cmd.length ? names(cmd) : 'nobody commands'}</text></g>
        </g>
        <g class={cls(0)} role="button" tabIndex={0} aria-label={`${field ? 'The baggage camp' : 'The quarters'}, out of the fight: ${loose.length ? names(loose) : 'nobody'}`} {...drop(0)}>
          <title>{field ? 'The camp, with the baggage and out of the fight' : 'The quarters, out of the fight'}</title>
          <ellipse class="glow" cx={CX} cy={CAMP} rx={L.rx + 12} ry="92" />
          <ellipse class="plot" cx={CX} cy={CAMP} rx={L.rx} ry="82" />
          {[[-262, -34, 40], [-196, 6, 34], [-128, -40, 30]].map(([dx, dy, s], i) => { const [x, y] = Z.world(CX + dx * q, CAMP + dy); return Z.tent('ct' + i, x - s / 2, y - s / 2, s, s * 0.8, i === 1 ? tone(glass, -14) : V('canvas')); })}
          {Array.from({ length: wagons }, (_, i) => { const [x, y] = Z.world(CX + (136 + i * 74) * q, CAMP - 30 + (i % 2) * 40); return (
            <g key={'wg' + i}>
              {Z.shadow('s', x - 9, y - 15, 18, 30, 12)}
              {[[-9, 9], [9, 9], [9, -9]].map(([a, b], n) => { const [cx, cy] = Z.pt(x + a, y + b, 5); return <ellipse key={n} cx={f1(cx)} cy={f1(cy)} rx="5" ry="8.4" fill={V('door')} stroke={INK} stroke-width="0.8" />; })}
              {Z.box('b', x - 8, y - 14, 16, 28, 7, V('wood'), { z: 6, lines: 'plank', step: 5 })}
              {[-8, 0, 8].map(n => Z.spire('k' + n, x - 5, y - 5 + n, 10, 9, 6, V('canvas'), 13))}
              {Z.line('pole', [[x, y + 14, 8], [x, y + 30, 5]], { stroke: V('timber'), sw: 2.2, op: 1 })}
            </g>); })}
          {[-9, 9].map(a => Z.line('lg' + a, [[fx + a, fy - a, 0], [fx - a, fy + a, 0]], { stroke: V('timber'), sw: 4.4, op: 1 }))}{Z.fire('fire', fx, fy, 0, 1.3)}{Z.smoke('sm', fx, fy, 18, 3)}
          {[[-92, 8], [98, 12], [46, -40]].map(([dx, dy], i) => { const [x, y] = J.world(CX + dx * q, CAMP + dy); return J.man('idle' + i, x, y, i === 1 ? V('folk') : glass, { s: 1.3, n: i }); })}
          {loose.map((c, k) => leader(c, CX + 10 - (loose.length - 1) * 19 + k * 38, CAMP + 58))}
          <g class="cap" pointer-events="none"><text x={CX} y={CAMP + 112} class="cap-name sm">{field ? 'The camp, out of the fight' : 'The quarters, out of the fight'}</text><text x={CX} y={CAMP + 112} dy="1.3em" class="cap-sub">{loose.length ? names(loose) : 'Everyone has a place in the line.'}</text></g>
        </g>

        <g pointer-events="none">
          <ellipse class="cloud" cx="0" cy="360" rx="320" ry="140" fill="url(#mu-cloud)" /><ellipse class="cloud late" cx="0" cy={MH - 300} rx="380" ry="160" fill="url(#mu-cloud)" />
          <rect x="-3000" y="-3000" width="7000" height="3250" fill="url(#mu-haze)" />
          <g class="birds">{[[0, 0], [16, 9], [-13, 12]].map(([x, y], i) => <path key={i} class="bird" style={`animation-delay:${-i * 0.17}s`} d={`M${x - 5},${y} q2.5,-3.5 5,0 q2.5,-3.5 5,0`} fill="none" stroke={INK} stroke-width="1.2" stroke-linecap="round" />)}</g>
        </g>
      </svg></div>
      <div class="muster-tray">
        {cs.length > 0 && <div class="camp-list">{cs.map(token)}</div>}
        <p class="form-key">{cs.length > 0 && mine ? 'Drag a leader onto a company, the pavilion, or the camp, or click the leader and then the place. ' : ''}Each figure stands for about {per} soldiers. Slots 1 to 5 meet the enemy first; 6 to 8 are the reserve and step up when a slot falls. A leader lends their Tactics to the soldiers they stand with.</p>
      </div>
    </>
  );
}

export function Gauge(p: { label: string; value: number; max: number; text: string; tone?: string }) {
  return <div class="gauge"><span class="gauge-l">{p.label}</span><span class={`gauge-bar ${p.tone || ''}`}><i style={{ width: `${Math.max(0, Math.min(100, p.value / Math.max(1, p.max) * 100))}%` }} /></span><span class="gauge-t">{p.text}</span></div>;
}
function Chips<T extends string | number>(p: { value: T; opts: [T, string, string?][]; onPick: (v: T) => void; disabled?: boolean }) {
  return <div class="opts">{p.opts.map(([v, l, s]) => <button type="button" key={String(v)} disabled={p.disabled} class={`opt ${v === p.value ? 'on' : ''}`} onClick={() => p.onPick(v)}><b>{l}</b>{s && <span>{s}</span>}</button>)}</div>;
}
export const Gone = (p: { what: string }) => { const ui = useUI(); return <div class="scene"><div class="scene-empty"><p>{p.what}</p><Btn onClick={() => ui.open({ k: 'map' })}>Back to the map</Btn></div></div>; };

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
        <Muster f={f} />
      </div>
      <aside class="plaque">
        <div class="plaque-head"><Icon name={field ? 'flag' : 'shield'} size={38} tone="ruby" /><div><h3>{f.name}</h3><span class="muted">{field ? <>In the field{here ? ` at ${here.name}` : ''}, province {coord(f.x, f.y).replace('⁠', '')}</> : 'The garrison of the holding'}</span></div></div>
        <Ask unit={f.id} quiet={!field} fams={field ? undefined : ['soldiers', 'supply']} />
        {field && (
          <>
            <Gauge label="Food" value={food} max={mouths * 4} text={n ? `${fmt(food)} · ${(food / mouths).toFixed(1)} months` : `${fmt(food)}`} tone={n && food < n ? 'bad' : 'good'} />
            <Gauge label="Load" value={w} max={cap} text={`${fmt(w)} of ${fmt(cap)}`} tone={w > cap ? 'bad' : ''} />
            {n > 0 && <UnitAhead unit={f.id} />}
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
        {cs.length > 0 && <><h4>Its people</h4><div class="folk">{cs.map(c => <button type="button" key={c.id} class="person" onClick={() => ui.open({ k: 'char', id: c.id })}><Face c={c} g={g} size={30} /><span><b>{c.name}</b><i>{c.role} · {actsOf(c) - plannedActs(P, c)} of {actsOf(c)} actions free</i></span></button>)}</div></>}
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

