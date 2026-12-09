import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import {
  FACTIONS, GOODS, GUILDS, ITEMS, JOBLIST, JOBS, LOCKIND, RACES, SPECS, TERRAIN, TROOPS, charsIn, defStr, efficiency, fmt, forcesAt, isWinter, marketPrice, soldiers, stat, stewardOf, workName,
  type Character, type Force, type Game, type Job, type Loc,
} from '../engine';
import { Btn, Pill, useUI } from './ctx';
import { Seal } from './art';
import { Actions, Given, ICONS, Icon, Stepper } from './Act';
import { actsOf, plannedActs } from './counsel';
import { Formation } from './Army';

// A holding as a place to look at: its people at their trades, its walls, its guilds, its garrison.
// Every part of the picture can be clicked, and what is ordered there shows in the picture at once.

const hash = (a: number, b: number, k: number) => { let h = (a * 374761393 + b * 668265263 + k * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; h ^= h >>> 16; return ((h >>> 0) % 10000) / 10000; };
const V = (n: string) => `var(--sc-${n})`;
const LEAD = 'var(--sc-lead)';
const W = 1000, H = 1090, CX = 500, CY = 640;
const RING: Record<string, [number, number]> = { hamlet: [240, 105], village: [282, 124], castle: [282, 124], town: [330, 146], city: [365, 160] };
const MAXH: Record<string, number> = { hamlet: 16, village: 30, castle: 26, town: 58, city: 96 };
const TRADE_ICON: Record<Job, string> = { farm: 'wheat', mine: 'pick', wood: 'tree', quarry: 'stone', craft: 'coin', smith: 'anvil', armour: 'shield', herd: 'horse', labour: 'hammer' };
const TRADE_PLACE: Record<Job, string> = { farm: 'The fields', mine: 'The mine', wood: 'The woods', quarry: 'The quarry', craft: 'The workshops', smith: 'The smithy', armour: 'The armoury', herd: 'The pasture', labour: 'The builders’ yard' };
const GUILD_ICON: Record<string, string> = { shrine: 'sun', lodge: 'staff', hall: 'sword', rangers: 'bow', den: 'dagger', counting: 'coin', college: 'book' };
const LOTS: Record<string, [number, number]> = { keep: [0, -0.46], market: [0, 0.22], smith: [-0.76, -0.25], armour: [-0.78, 0.27], craft: [-0.43, 0.62], labour: [0.43, 0.62], barracks: [0.76, -0.25] };
const GUILD_LOTS: [number, number][] = [[0.78, 0.27], [0.4, -0.7], [-0.4, -0.7], [0.4, 0.0], [-0.4, 0.0], [0.2, 0.47], [-0.2, 0.47]];
const word = (v: number) => v >= 1.1 ? 'rich' : v >= 0.8 ? 'good' : v >= 0.5 ? 'middling' : v > 0.15 ? 'poor' : 'none';
const label = (k: string) => GOODS[k]?.name || ITEMS[k]?.name || k;

/** What stands for this month: the holding as it is, with the orders on the desk laid over it. */
function standing(ui: ReturnType<typeof useUI>, f: Force) {
  const L = f.loc!, find = (code: string) => ui.P.orders.find(o => o.who === f.id && o.code === code);
  const p1 = find('P1'), p2 = find('P2'), p3 = find('P3');
  return {
    alloc: { ...L.alloc, ...(p1?.p.alloc || {}) } as Record<Job, number>,
    smith: (p2?.p.smith as string) || L.smith, armour: (p2?.p.armour as string) || L.armour, wares: p2 ? p2.p.wares === 'wares' : L.wares,
    rations: p3 ? +p3.p.rations : L.rations, tax: p3 ? +p3.p.tax : L.tax,
  };
}

function man(x: number, y: number, s: number, fill: string, key: string | number, spear = false) {
  return (
    <g key={key}>
      {spear && <path d={`M${x + 3.6 * s},${y - 13 * s} V${y}`} stroke={LEAD} stroke-width={1.1 * s} />}
      <path d={`M${x - 3 * s},${y} L${x - 2.2 * s},${y - 6.5 * s} Q${x},${y - 8.6 * s} ${x + 2.2 * s},${y - 6.5 * s} L${x + 3 * s},${y} Z`} fill={fill} stroke={LEAD} stroke-width={0.9} />
      <circle cx={x} cy={y - 9.6 * s} r={2.5 * s} fill={V('skin')} stroke={LEAD} stroke-width={0.9} />
    </g>
  );
}
function house(x: number, y: number, w: number, roof: string, key: string | number) {
  const h = w * 0.52;
  return (
    <g key={key}>
      <rect x={x - w / 2} y={y - h} width={w} height={h} fill={V('plaster')} stroke={LEAD} stroke-width="1.4" />
      <path d={`M${x - w * 0.62},${y - h} L${x},${y - h - w * 0.5} L${x + w * 0.62},${y - h} Z`} fill={roof} stroke={LEAD} stroke-width="1.4" stroke-linejoin="round" />
      <rect x={x - w * 0.09} y={y - h * 0.6} width={w * 0.18} height={h * 0.6} fill={LEAD} />
    </g>
  );
}
function tree(x: number, y: number, s: number, key: string | number, round = false) {
  return round
    ? <g key={key}><rect x={x - 1.5 * s} y={y - 8 * s} width={3 * s} height={8 * s} fill={V('wood')} stroke={LEAD} stroke-width="1" /><circle cx={x} cy={y - 14 * s} r={8.5 * s} fill={V('leaf')} stroke={LEAD} stroke-width="1.4" /></g>
    : <g key={key}><rect x={x - 1.4 * s} y={y - 5 * s} width={2.8 * s} height={5 * s} fill={V('wood')} stroke={LEAD} stroke-width="1" /><path d={`M${x},${y - 26 * s} L${x + 8.5 * s},${y - 4 * s} H${x - 8.5 * s} Z`} fill={V('pine')} stroke={LEAD} stroke-width="1.4" stroke-linejoin="round" /></g>;
}
/** A name written over the picture, with a pale edge so it reads on any ground. */
function Caption(p: { x: number; y: number; name: string; sub?: string; on?: boolean }) {
  return (
    <g class={`cap ${p.on ? 'on' : ''}`} pointer-events="none">
      <text x={p.x} y={p.y} class="cap-name">{p.name}</text>
      {p.sub && <text x={p.x} y={p.y + 20} class="cap-sub">{p.sub}</text>}
    </g>
  );
}
function Sign(p: { x: number; y: number; icon: string; tone?: string }) {
  return (
    <g transform={`translate(${p.x - 13} ${p.y - 13})`} class={`sign ${p.tone || ''}`} pointer-events="none">
      <circle cx="13" cy="13" r="13" class="ico-lead" /><circle cx="13" cy="13" r="11.2" class="ico-glass" />
      <g transform="translate(13 13) scale(0.66) translate(-12 -12)"><path d={ICONS[p.icon]} class="ico-sign" fill-rule="evenodd" /></g>
    </g>
  );
}

function Picture(p: { f: Force; part: string; onPart: (k: string) => void }) {
  const ui = useUI(), { g, P } = ui, f = p.f, L = f.loc!, st = standing(ui, f), prov = g.map[f.y * g.w + f.x];
  const [rx, ry] = RING[L.kind] || RING.village, k = rx / 300, winter = isWinter(g);
  const glass = FACTIONS[g.pos[f.pos].faction]?.color || '#8a8577';
  const at = (u: number, v: number): [number, number] => [CX + u * rx * 0.82, CY + v * ry * 0.8];
  const per = Math.max(8, Math.round(L.pop / 70)), figs = (j: Job) => Math.min(14, Math.round((L.pop * (st.alloc[j] || 0) / 100) / per));
  const idlePct = Math.max(0, 100 - JOBLIST.reduce((s, j) => s + (st.alloc[j] || 0), 0));
  const sub = (j: Job) => `${st.alloc[j] || 0}% · ${fmt(L.pop * (st.alloc[j] || 0) / 100)}`;
  const part = (key: string, title: string, children: ComponentChildren, dx = 0, dy = 0, id = key) => (
    <g key={id} transform={dx || dy ? `translate(${dx} ${dy})` : undefined} class={`part ${p.part === key ? 'on' : ''}`} role="button" tabIndex={id === key ? 0 : -1} aria-label={title} onClick={() => p.onPart(key)} onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); p.onPart(key); } }}>
      <title>{title}</title>{children}
    </g>
  );
  const workers = (j: Job, x0: number, y0: number, w: number, h: number, fill: string) => Array.from({ length: figs(j) }, (_, i) => man(x0 + hash(i, 3, j.length) * w, y0 + hash(i, 7, j.length + 2) * h, 1, fill, `${j}${i}`));
  const inWork = (kind: string) => L.works.some(x => x.kind === kind || x.kind.endsWith(':' + kind));

  // ----- the houses of the town: more of them as the people grow -----
  const guilds = L.guilds.map((x, i) => ({ ...x, lot: GUILD_LOTS[i] })).filter(x => x.lot);
  const founding = L.works.filter(x => x.kind.startsWith('guild:')).map(x => x.kind.slice(6));
  const plotLot = L.guilds.length + founding.length < Object.keys(GUILDS).length ? GUILD_LOTS[L.guilds.length] : undefined;
  const lots: [number, number][] = [...Object.values(LOTS), ...guilds.map(x => x.lot), ...(plotLot ? [plotLot] : [])];
  const spots: [number, number, number][] = [];
  for (let j = 0; j < 13; j++) for (let i = 0; i < 17; i++) {
    const u = -0.96 + (i + (j % 2) * 0.5) * 0.12 + (hash(i, j, 1) - 0.5) * 0.05, v = -0.9 + j * 0.15 + (hash(i, j, 2) - 0.5) * 0.05;
    if (u * u + v * v > 0.86) continue;
    if (Math.abs(u) < 0.07 && v > 0.3) continue;
    if (lots.some(l => Math.abs(u - l[0]) < 0.17 && Math.abs(v - l[1]) < 0.26)) continue;
    spots.push([u, v, hash(i, j, 9)]);
  }
  const nH = Math.max(3, Math.round(Math.min(MAXH[L.kind] || 30, spots.length) * Math.max(0.1, Math.min(1, L.pop / LOCKIND[L.kind].cap))));
  const homes = spots.sort((a, b) => a[2] - b[2]).slice(0, nH).sort((a, b) => a[1] - b[1]);
  const ROOFS = [V('roof1'), V('roof2'), V('roof3'), glass];

  // ----- the wall -----
  const wl = Math.max(0, L.walls - L.breach), hW = (L.walls ? 9 + L.walls * 4.5 : 0) * k, stoneW = L.walls >= 2;
  const ell = (deg: number, lift = 0): [number, number] => [CX + rx * Math.cos(deg * Math.PI / 180), CY + ry * Math.sin(deg * Math.PI / 180) - lift];
  const arc = (a0: number, a1: number, lift: number) => { const [x0, y0] = ell(a0, lift), [x1, y1] = ell(a1, lift); return `M${x0},${y0} A${rx},${ry} 0 0 1 ${x1},${y1}`; };
  const band = (d: string, key: string) => L.walls === 0
    ? <path key={key} d={d} fill="none" stroke={V('wood')} stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round" />
    : (
      <g key={key}>
        <path d={d} fill="none" stroke={LEAD} stroke-width={hW + 3.5} />
        <path d={d} fill="none" stroke={stoneW ? V('stone') : V('wood')} stroke-width={hW} stroke-dasharray={stoneW ? undefined : '5 1.6'} />
        {stoneW && <path d={d} fill="none" stroke={V('stone2')} stroke-width={hW * 0.28} stroke-dasharray="10 8" transform={`translate(0 ${-hW * 0.36})`} />}
      </g>
    );
  const towerAt = (deg: number, key: string) => { const [x, y] = ell(deg), w = 20 * k, h = hW + 18 * k; return (
    <g key={key}>
      <rect x={x - w / 2} y={y - h} width={w} height={h} fill={V('stone')} stroke={LEAD} stroke-width="1.6" />
      <path d={`M${x - w * 0.7},${y - h} h${w * 1.4} v${-5 * k} h${-w * 0.35} v${3 * k} h${-w * 0.35} v${-3 * k} h${-w * 0.35} v${3 * k} h${-w * 0.35} Z`} fill={V('stone2')} stroke={LEAD} stroke-width="1.4" stroke-linejoin="round" />
    </g>); };
  const towersBack = L.walls >= 3 ? (L.walls >= 5 ? [205, 250, 290, 335] : [215, 325]) : [], towersFront = L.walls >= 3 ? (L.walls >= 4 ? [25, 155] : []) : [];
  const [gx0, gy0] = ell(97), [gx1, gy1] = ell(83);

  // ----- buildings with a purpose -----
  const hall = (() => { const [x, y] = at(...LOTS.keep), castle = L.kind === 'castle' || L.kind === 'city', w = (castle ? 62 : 70) * k, h = (castle ? 78 : 40) * k; return part('keep', `The ${castle ? 'keep' : 'hall'}: rations, taxes, and the steward`, (
    <>
      <ellipse class="glow" cx={x} cy={y - h / 2} rx={w} ry={h * 0.8} />
      {castle && [-1, 1].map(s => <g key={s}><rect x={x + s * w * 0.62 - 9 * k} y={y - h * 0.82} width={18 * k} height={h * 0.82} fill={V('stone')} stroke={LEAD} stroke-width="1.6" /><path d={`M${x + s * w * 0.62 - 12 * k},${y - h * 0.82} h${24 * k} l${-12 * k},${-20 * k} Z`} fill={glass} stroke={LEAD} stroke-width="1.6" stroke-linejoin="round" /></g>)}
      <rect x={x - w / 2} y={y - h} width={w} height={h} fill={castle ? V('stone') : V('plaster')} stroke={LEAD} stroke-width="1.8" />
      {castle
        ? <path d={`M${x - w / 2 - 4},${y - h} h${w + 8} v${-7 * k} h${-(w + 8) / 5} v${4 * k} h${-(w + 8) / 5} v${-4 * k} h${-(w + 8) / 5} v${4 * k} h${-(w + 8) / 5} v${-4 * k} h${-(w + 8) / 5} Z`} fill={V('stone2')} stroke={LEAD} stroke-width="1.6" stroke-linejoin="round" />
        : <path d={`M${x - w * 0.6},${y - h} L${x},${y - h - 30 * k} L${x + w * 0.6},${y - h} Z`} fill={glass} stroke={LEAD} stroke-width="1.8" stroke-linejoin="round" />}
      <path d={`M${x - 7 * k},${y} v${-16 * k} a${7 * k},${7 * k} 0 0 1 ${14 * k},0 v${16 * k} Z`} fill={LEAD} />
      <path d={`M${x},${y - h - (castle ? 7 : 30) * k} v${-30 * k}`} stroke={LEAD} stroke-width="2" />
      <path d={`M${x},${y - h - (castle ? 37 : 60) * k} h${24 * k} l${-6 * k},${7 * k} l${6 * k},${7 * k} h${-24 * k} Z`} fill={L.seat ? V('gold') : glass} stroke={LEAD} stroke-width="1.5" stroke-linejoin="round" />
      <Sign x={x + w * 0.5 + 12} y={y - h - 2} icon="crown" tone="gold" />
    </>)); })();
  const shop = (key: Job, icon: string, roof: string, smoke: boolean) => { const [x, y] = at(...LOTS[key]), w = 46 * k, h = 26 * k; return part(key, `${TRADE_PLACE[key]}: ${sub(key)} people`, (
    <>
      <ellipse class="glow" cx={x} cy={y - h / 2} rx={w * 0.9} ry={h * 1.1} />
      {smoke && figs(key) > 0 && <path class="smoke" d={`M${x + w * 0.28},${y - h - 26 * k} q-8,-10 0,-20 q8,-10 0,-20`} fill="none" stroke={V('smoke')} stroke-width={5 * k} stroke-linecap="round" />}
      {smoke && <rect x={x + w * 0.2} y={y - h - 24 * k} width={9 * k} height={18 * k} fill={V('stone2')} stroke={LEAD} stroke-width="1.4" />}
      <rect x={x - w / 2} y={y - h} width={w} height={h} fill={V('plaster')} stroke={LEAD} stroke-width="1.6" />
      <path d={`M${x - w * 0.58},${y - h} L${x - w * 0.3},${y - h - 18 * k} H${x + w * 0.3} L${x + w * 0.58},${y - h} Z`} fill={roof} stroke={LEAD} stroke-width="1.6" stroke-linejoin="round" />
      <rect x={x - w * 0.34} y={y - h * 0.62} width={w * 0.24} height={h * 0.62} fill={LEAD} /><rect x={x + w * 0.08} y={y - h * 0.7} width={w * 0.26} height={h * 0.34} fill={V('glow')} stroke={LEAD} stroke-width="1.2" />
      {workers(key, x - w * 0.6, y + 6, w * 1.2, 10, V('folk'))}
      {key === 'labour' && L.works.length > 0 && <path d={`M${x + w * 0.62},${y} v${-34 * k} h${-16 * k} M${x + w * 0.62},${y - 34 * k} l${10 * k},${12 * k}`} fill="none" stroke={V('wood')} stroke-width={3 * k} />}
      <Sign x={x} y={y - h - 30 * k} icon={icon} tone={figs(key) ? '' : 'off'} />
    </>)); };
  const barracks = (() => { const [x, y] = at(...LOTS.barracks), w = 52 * k, h = 24 * k, n = Math.min(12, Math.ceil(soldiers(f) / Math.max(10, soldiers(f) / 12))); return part('barracks', `The barracks: ${fmt(soldiers(f))} soldiers in the garrison`, (
    <>
      <ellipse class="glow" cx={x} cy={y - h / 2} rx={w * 0.9} ry={h * 1.2} />
      <rect x={x - w / 2} y={y - h} width={w} height={h} fill={V('stone')} stroke={LEAD} stroke-width="1.6" />
      <path d={`M${x - w * 0.56},${y - h} L${x - w * 0.4},${y - h - 14 * k} H${x + w * 0.4} L${x + w * 0.56},${y - h} Z`} fill={V('roof2')} stroke={LEAD} stroke-width="1.6" stroke-linejoin="round" />
      {[-1, 0, 1].map(i => <rect key={i} x={x + i * w * 0.28 - 3 * k} y={y - h * 0.75} width={6 * k} height={h * 0.45} fill={LEAD} />)}
      {Array.from({ length: soldiers(f) ? n : 0 }, (_, i) => man(x - w * 0.45 + (i % 6) * w * 0.18, y + 8 + Math.floor(i / 6) * 9, 1, glass, i, true))}
      <Sign x={x} y={y - h - 26 * k} icon="shield" tone="ruby" />
    </>)); })();
  const market = (() => { const [x, y] = at(...LOTS.market), w = 60 * k; return part('market', L.market ? 'The marketplace: buy and sell' : 'The square: room for a marketplace', (
    <>
      <ellipse cx={x} cy={y} rx={w * 0.85} ry={w * 0.3} fill={V('road')} stroke={LEAD} stroke-width="1.2" stroke-dasharray={L.market ? undefined : '4 4'} />
      <ellipse class="glow" cx={x} cy={y} rx={w} ry={w * 0.42} />
      {L.market
        ? [-1, 0, 1].map(i => <g key={i}><rect x={x + i * 26 * k - 9 * k} y={y - 14 * k} width={18 * k} height={11 * k} fill={V('wood')} stroke={LEAD} stroke-width="1.2" /><path d={`M${x + i * 26 * k - 12 * k},${y - 14 * k} l${12 * k},${-9 * k} l${12 * k},${9 * k} Z`} fill={[V('roof1'), V('gold'), V('roof2')][i + 1]} stroke={LEAD} stroke-width="1.3" stroke-linejoin="round" /></g>)
        : inWork('market') ? <path d={`M${x - 14 * k},${y} v${-18 * k} h${28 * k} v${18 * k} M${x - 14 * k},${y - 9 * k} h${28 * k}`} fill="none" stroke={V('wood')} stroke-width={2.5 * k} /> : null}
      {Array.from({ length: Math.min(8, Math.round(L.pop * idlePct / 100 / per)) }, (_, i) => man(x - w * 0.6 + hash(i, 5, 1) * w * 1.2, y + 4 + hash(i, 6, 1) * 12, 1, V('idle'), 'i' + i))}
      <Sign x={x} y={y - 34 * k} icon={L.market ? 'coin' : 'plus'} tone={L.market ? 'gold' : 'off'} />
    </>)); })();
  const guildHouse = (kind: string, lvl: number, lot: [number, number]) => { const [x, y] = at(...lot), w = 38 * k, h = (26 + lvl * 7) * k; return part('guild:' + kind, `${GUILDS[kind].name}, level ${lvl}`, (
    <>
      <ellipse class="glow" cx={x} cy={y - h / 2} rx={w} ry={h * 0.85} />
      <rect x={x - w / 2} y={y - h} width={w} height={h} fill={V('plaster')} stroke={LEAD} stroke-width="1.6" />
      <path d={`M${x - w * 0.6},${y - h} L${x},${y - h - 26 * k} L${x + w * 0.6},${y - h} Z`} fill={V('amethyst')} stroke={LEAD} stroke-width="1.6" stroke-linejoin="round" />
      <path d={`M${x - 5 * k},${y} v${-13 * k} a${5 * k},${5 * k} 0 0 1 ${10 * k},0 v${13 * k} Z`} fill={LEAD} />
      <circle cx={x} cy={y - h * 0.72} r={4.5 * k} fill={V('glow')} stroke={LEAD} stroke-width="1.2" />
      <Sign x={x} y={y - h - 38 * k} icon={GUILD_ICON[kind] || 'star'} tone="amethyst" />
    </>)); };
  const plot = plotLot && (() => { const [x, y] = at(...plotLot), w = 40 * k, busy = founding.length > 0; return part('plot', busy ? `A guild is being built: ${GUILDS[founding[0]]?.name}` : 'An empty plot: found a guild', (
    <>
      <path d={`M${x - w / 2},${y} l${6 * k},${-18 * k} h${w - 12 * k} l${6 * k},${18 * k} Z`} fill={V('soil')} stroke={LEAD} stroke-width="1.4" stroke-dasharray="5 4" />
      <ellipse class="glow" cx={x} cy={y - 8} rx={w * 0.8} ry={20 * k} />
      {busy && <path d={`M${x - 12 * k},${y - 2} v${-26 * k} h${24 * k} v${26 * k} M${x - 12 * k},${y - 14 * k} h${24 * k}`} fill="none" stroke={V('wood')} stroke-width={2.5 * k} />}
      <Sign x={x} y={y - (busy ? 42 : 30) * k} icon={busy ? 'hammer' : 'plus'} tone={busy ? '' : 'off'} />
    </>)); })();
  const inside: [number, ComponentChildren][] = [
    [at(...LOTS.keep)[1], hall], [at(...LOTS.smith)[1], shop('smith', 'anvil', V('roof1'), true)], [at(...LOTS.armour)[1], shop('armour', 'shield', V('roof2'), true)],
    [at(...LOTS.craft)[1], shop('craft', 'coin', V('roof3'), false)], [at(...LOTS.labour)[1], shop('labour', 'hammer', V('roof3'), false)], [at(...LOTS.barracks)[1], barracks], [at(...LOTS.market)[1], market],
    ...guilds.map(x => [at(...x.lot)[1], guildHouse(x.kind, x.lvl, x.lot)] as [number, ComponentChildren]), ...(plot && plotLot ? [[at(...plotLot)[1], plot] as [number, ComponentChildren]] : []),
    ...homes.map(([u, v, r], i) => { const [x, y] = at(u, v); return [y, house(x, y, (20 + r * 9) * k, ROOFS[Math.floor(r * 97) % 4], 'h' + i)] as [number, ComponentChildren]; }),
  ];
  inside.sort((a, b) => a[0] - b[0]);

  const far = prov.t === 'mountain' ? 'M0,250 L90,150 L170,215 L290,110 L400,220 L520,160 L640,235 L760,130 L880,225 L1010,150 L1110,215 L1200,170 V262 H0 Z'
    : prov.t === 'hills' || prov.t === 'moor' ? 'M0,235 Q150,170 300,225 T600,215 T900,225 T1200,205 V262 H0 Z'
    : 'M0,240 Q200,212 400,236 T800,232 T1200,226 V262 H0 Z';
  const strips = 7, worked = Math.round(strips * Math.min(1, (st.alloc.farm || 0) / 60));
  return (
    <svg class={`city-pic ${winter ? 'winter' : ''}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="group" aria-label={`${f.name}, drawn as a place`}>
      <defs>
        <linearGradient id="sc-sky" gradientUnits="userSpaceOnUse" x1="0" y1="-120" x2="0" y2="262"><stop offset="0" stop-color={V('sky1')} /><stop offset="1" stop-color={V('sky2')} /></linearGradient>
        <linearGradient id="sc-ground" gradientUnits="userSpaceOnUse" x1="0" y1="262" x2="0" y2={H}><stop offset="0" stop-color={V('grass2')} /><stop offset="1" stop-color={V('grass')} /></linearGradient>
      </defs>
      {/* the sky and the land run on past the frame, so the picture fills a stage of any shape */}
      <rect x="-2400" y="-2000" width="6000" height="2264" fill="url(#sc-sky)" />
      <circle cx="850" cy="96" r="40" fill={V('sun')} stroke={LEAD} stroke-width="2" />
      {[-1, 0, 1].map(i => <path key={i} transform={i ? `translate(${i < 0 ? 0 : 2400} 0) scale(-1 1)` : undefined} d={far} fill={V('far')} stroke={LEAD} stroke-width="2" stroke-linejoin="round" />)}
      {(prov.t === 'forest' || prov.t === 'deep') && Array.from({ length: 102 }, (_, n) => { const i = n - 34; return tree(18 + i * 36 + hash(n, 1, 4) * 14, 262, 0.75 + hash(n, 2, 4) * 0.4, 'ft' + n); })}
      <rect x="-2400" y="260" width="6000" height={H + 2000} fill="url(#sc-ground)" />
      <path d="M-2400,262 H3600" stroke={LEAD} stroke-width="2" />
      {!!prov.river && <path d="M-2400,274 C-600,268 200,292 500,282 S1800,270 3600,278 V300 C1800,292 1000,304 500,302 S-600,288 -2400,296 Z" fill={V('water')} stroke={LEAD} stroke-width="1.6" />}
      <path d={`M${gx0},${gy0} C${gx0 - 10},${H - 190} ${CX - 70},${H - 110} ${CX - 100},${H - 40} L${CX - 160},${H + 2000} H${CX + 160} L${CX + 100},${H - 40} C${CX + 70},${H - 110} ${gx1 + 10},${H - 190} ${gx1},${gy1} Z`} fill={V('road')} stroke={LEAD} stroke-width="1.4" />

      {/* the land's own trades, outside the walls */}
      {part('mine', `${TRADE_PLACE.mine}: ${sub('mine')} people`, (
        <>
          <path d="M26,404 L78,300 L128,340 L170,282 L236,404 Z" fill={V('rock')} stroke={LEAD} stroke-width="2" stroke-linejoin="round" />
          <ellipse class="glow" cx="132" cy="360" rx="120" ry="60" />
          <path d="M112,404 v-30 a18,18 0 0 1 36,0 v30 Z" fill={LEAD} /><path d="M106,404 v-32 a24,24 0 0 1 48,0 v32" fill="none" stroke={V('wood')} stroke-width="5" />
          {workers('mine', 60, 412, 150, 12, V('folk'))}
          <Sign x={132} y={300} icon="pick" tone={figs('mine') ? '' : 'off'} /><Caption x={132} y={444} name={TRADE_PLACE.mine} sub={`${sub('mine')} · iron ${word(prov.iron)}`} on={p.part === 'mine'} />
        </>), 0, 30)}
      {part('quarry', `${TRADE_PLACE.quarry}: ${sub('quarry')} people`, (
        <>
          <path d="M972,372 V300 H1010 V282 H1060 V266 H1176 V372 Z" fill={V('stone')} stroke={LEAD} stroke-width="2" stroke-linejoin="round" /><path d="M1010,300 H1060 M1060,282 H1110 M1010,372 V330 H1080 V372" fill="none" stroke={LEAD} stroke-width="1.4" />
          <ellipse class="glow" cx="1074" cy="326" rx="118" ry="62" />
          {[0, 1, 2].map(i => <rect key={i} x={990 + i * 30} y={376 + (i % 2) * 6} width="20" height="13" fill={V('stone2')} stroke={LEAD} stroke-width="1.3" />)}
          {workers('quarry', 1000, 396, 150, 10, V('folk'))}
          <Sign x={1140} y={250} icon="stone" tone={figs('quarry') ? '' : 'off'} /><Caption x={1074} y={428} name={TRADE_PLACE.quarry} sub={`${sub('quarry')} · stone ${word(prov.stone)}`} on={p.part === 'quarry'} />
        </>), -200, 30)}
      {part('wood', `${TRADE_PLACE.wood}: ${sub('wood')} people`, (
        <>
          <ellipse class="glow" cx="1076" cy="500" rx="118" ry="60" />
          {Array.from({ length: 13 }, (_, i) => tree(968 + (i % 7) * 34 + hash(i, 4, 8) * 12, 492 + Math.floor(i / 7) * 34 + hash(i, 5, 8) * 8, 1 + hash(i, 6, 8) * 0.35, 'w' + i, prov.t === 'plains' && i % 3 === 0))}
          {workers('wood', 980, 536, 180, 10, V('folk'))}
          <Sign x={1076} y={446} icon="tree" tone={figs('wood') ? '' : 'off'} /><Caption x={1076} y={566} name={TRADE_PLACE.wood} sub={`${sub('wood')} · timber ${word(prov.timber)}`} on={p.part === 'wood'} />
        </>), -576, -156)}
      {part('farm', `${TRADE_PLACE.farm}: ${sub('farm')} people`, (
        <>
          {Array.from({ length: strips }, (_, i) => <path key={i} d={`M${34 + i * 36},676 L${70 + i * 30},492 h28 L${68 + i * 36},676 Z`} fill={i < worked ? (i % 2 ? V('field') : V('field2')) : V('fallow')} stroke={LEAD} stroke-width="1.5" stroke-linejoin="round" />)}
          <ellipse class="glow" cx="170" cy="584" rx="150" ry="104" />
          {house(292, 520, 30, V('roof3'), 'farmhouse')}
          {workers('farm', 60, 520, 190, 140, V('folk'))}
          <Sign x={64} y={478} icon="wheat" tone={figs('farm') ? 'gold' : 'off'} /><Caption x={170} y={700} name={TRADE_PLACE.farm} sub={`${sub('farm')} · soil ${word(prov.fert)}`} on={p.part === 'farm'} />
        </>), 0, 340)}
      {part('herd', `${TRADE_PLACE.herd}: ${sub('herd')} people`, (
        <>
          <path d="M900,668 L930,588 H1150 L1178,668 Z" fill={V('grass2')} stroke={V('wood')} stroke-width="4" stroke-dasharray="3 9" stroke-linejoin="round" />
          <ellipse class="glow" cx="1040" cy="628" rx="150" ry="58" />
          {Array.from({ length: Math.min(6, Math.max(figs('herd') ? 1 : 0, Math.round(figs('herd') * 0.7))) }, (_, i) => <path key={i} transform={`translate(${940 + i * 34 + hash(i, 2, 6) * 8} ${606 + (i % 2) * 22}) scale(1.1)`} d={ICONS.horse} fill={V('wood')} stroke={LEAD} stroke-width="1" />)}
          {workers('herd', 930, 650, 220, 10, V('folk'))}
          <Sign x={1166} y={574} icon="horse" tone={figs('herd') ? '' : 'off'} /><Caption x={1040} y={700} name={TRADE_PLACE.herd} sub={sub('herd')} on={p.part === 'herd'} />
        </>), -200, 330)}

      {/* the town inside its wall */}
      <ellipse cx={CX} cy={CY} rx={rx} ry={ry} fill={V('town')} stroke={LEAD} stroke-width="1.5" />
      {part('walls', L.walls ? `The walls, level ${L.walls}${L.breach ? `, breached by ${L.breach}` : ''}` : 'No walls yet', <>{band(arc(180, 360, hW / 2), 'back')}{towersBack.map(d => towerAt(d, 'tb' + d))}</>, 0, 0, 'walls-back')}
      {inside.map(x => x[1])}
      {part('walls', L.walls ? `The walls, level ${L.walls}` : 'No walls yet', (
        <>
          {band(arc(0, 83, hW / 2), 'f1')}{band(arc(97, 180, hW / 2), 'f2')}{towersFront.map(d => towerAt(d, 'tf' + d))}
          {L.breach > 0 && <path d={`M${ell(40)[0] - 16},${ell(40)[1]} l8,-${hW + 4} l10,${hW * 0.6} l8,-${hW * 0.5} l10,${hW}`} fill={V('town')} stroke={LEAD} stroke-width="1.4" />}
          {L.walls > 0 && [gx0, gx1].map((x, i) => <g key={i}><rect x={x - 9 * k} y={(i ? gy1 : gy0) - hW - 16 * k} width={18 * k} height={hW + 16 * k} fill={stoneW ? V('stone') : V('wood')} stroke={LEAD} stroke-width="1.6" /><path d={`M${x - 12 * k},${(i ? gy1 : gy0) - hW - 16 * k} h${24 * k} l${-12 * k},${-16 * k} Z`} fill={glass} stroke={LEAD} stroke-width="1.5" stroke-linejoin="round" /></g>)}
          {inWork('walls') && <path d={`M${ell(140)[0]},${ell(140)[1]} v${-hW - 26} h30 v${hW + 26} M${ell(140)[0]},${ell(140)[1] - hW - 8} h30`} fill="none" stroke={V('wood')} stroke-width="3" />}
          <Sign x={ell(150)[0] - 6} y={ell(150)[1] - hW - 22} icon="tower" tone={wl ? '' : 'off'} />
        </>))}
      <Caption x={CX} y={CY + ry + 34} name={f.name} sub={`${fmt(L.pop)} ${RACES[L.race].folk}`} />
      <text x={CX} y={H - 14} class="cap-key">Each figure stands for about {fmt(per)} people</text>
    </svg>
  );
}

// ---------- the plaque beside the picture ----------
function Meter(p: { label: string; value: number; max: number; text: string; tone?: string }) {
  return <div class="gauge"><span class="gauge-l">{p.label}</span><span class={`gauge-bar ${p.tone || ''}`}><i style={{ width: `${Math.max(0, Math.min(100, p.value / p.max * 100))}%` }} /></span><span class="gauge-t">{p.text}</span></div>;
}
function Chips<T extends string | number>(p: { value: T; opts: [T, string, string?][]; onPick: (v: T) => void; disabled?: boolean }) {
  return <div class="opts">{p.opts.map(([v, l, s]) => <button type="button" key={String(v)} disabled={p.disabled} class={`opt ${v === p.value ? 'on' : ''}`} onClick={() => p.onPick(v)}><b>{l}</b>{s && <span>{s}</span>}</button>)}</div>;
}

function Trade(p: { f: Force; job: Job; onPart: (k: string) => void }) {
  const ui = useUI(), { g } = ui, f = p.f, L = f.loc!, st = standing(ui, f), a = st.alloc, j = p.job, prov = g.map[f.y * g.w + f.x];
  const sum = JOBLIST.reduce((s, x) => s + (a[x] || 0), 0);
  const setShare = (v: number) => {
    const n = { ...a, [j]: Math.max(0, Math.min(100, Math.round(v))) };
    let over = JOBLIST.reduce((s, x) => s + (n[x] || 0), 0) - 100;
    while (over > 0) { const big = JOBLIST.filter(x => x !== j && n[x] > 0).sort((x, y) => n[y] - n[x])[0]; if (!big) break; const t = Math.min(over, n[big]); n[big] -= t; over -= t; }
    ui.give('P1', f.id, { alloc: n }, '');
  };
  const setShop = (key: string, v: string) => ui.give('P2', f.id, { smith: st.smith, armour: st.armour, wares: st.wares ? 'wares' : 'crowns', [key]: v }, '');
  const land: Partial<Record<Job, string>> = { farm: `The soil here is ${word(prov.fert)}.`, mine: `Iron here is ${word(prov.iron)}${prov.gems > 0.15 ? ', and there are gems in the rock' : ''}.`, wood: `Timber here is ${word(prov.timber)}.`, quarry: `Stone here is ${word(prov.stone)}.` };
  const NOTE: Record<Job, string> = {
    farm: 'Farmers feed the holding. Every head eats one food a month, and soldiers eat too.', mine: 'Miners dig iron for the smiths, and gems where the rock holds them.', wood: 'Woodcutters bring timber for building and for the workshops.',
    quarry: 'Quarriers cut stone for walls and guilds.', craft: 'Craftsmen earn crowns at home, or make wares to carry and sell far away for more.', smith: 'Weaponsmiths turn iron and timber into arms for your soldiers.',
    armour: 'Armourers make shields and mail.', herd: 'Herders raise horses for riders and knights.', labour: 'Labourers build what you have set in hand: walls, guilds, a marketplace.',
  };
  return (
    <>
      <div class="plaque-head"><Icon name={TRADE_ICON[j]} size={38} /><div><h3>{TRADE_PLACE[j]}</h3><span class="muted">{JOBS[j].name} make {JOBS[j].out}</span></div></div>
      <p class="plaque-note">{NOTE[j]} {land[j] || ''}</p>
      <div class="share">
        <div class="share-n"><b>{a[j] || 0}%</b><span>{fmt(L.pop * (a[j] || 0) / 100)} people</span></div>
        <div class="share-ctl">
          <button type="button" class="nudge" disabled={ui.locked || (a[j] || 0) <= 0} onClick={() => setShare((a[j] || 0) - 5)} aria-label="Five in a hundred fewer"><span>−5</span></button>
          <input type="range" min={0} max={100} value={a[j] || 0} disabled={ui.locked} aria-label={`Share of the people at ${TRADE_PLACE[j]}`} onInput={e => setShare(+(e.target as HTMLInputElement).value)} />
          <button type="button" class="nudge" disabled={ui.locked || (a[j] || 0) >= 100} onClick={() => setShare((a[j] || 0) + 5)} aria-label="Five in a hundred more"><span>+5</span></button>
        </div>
      </div>
      <div class="bars trades">
        {JOBLIST.filter(x => a[x] > 0).map(x => <button type="button" key={x} class={`bar ${x === j ? 'cur' : ''}`} style={{ flexGrow: a[x] }} title={`${JOBS[x].name}: ${a[x]}%`} onClick={() => p.onPart(x)}><span>{JOBS[x].name} {a[x]}%</span></button>)}
        {sum < 100 && <div class="bar idle" style={{ flexGrow: 100 - sum }}><span>idle {100 - sum}%</span></div>}
      </div>
      <p class="muted small">Raising one trade past the idle hands takes people from the largest other trade. These shares stand from month to month until you change them.</p>
      {j === 'smith' && <><h4>The smiths make</h4><Chips value={st.smith} disabled={ui.locked} opts={[['spears', 'Spears', 'for spearmen and riders'], ['swords', 'Swords', 'for swordsmen and knights'], ['bows', 'Bows', 'for archers and wardens']]} onPick={v => setShop('smith', v)} /></>}
      {j === 'armour' && <><h4>The armourers make</h4><Chips value={st.armour} disabled={ui.locked} opts={[['shields', 'Shields', 'for spearmen and swordsmen'], ['mail', 'Mail', 'for swordsmen and knights']]} onPick={v => setShop('armour', v)} /></>}
      {j === 'craft' && <><h4>The craftsmen make</h4><Chips value={st.wares ? 'wares' : 'crowns'} disabled={ui.locked} opts={[['crowns', 'Coin at home', 'crowns every month'], ['wares', 'Wares for the road', 'worth up to three times as much far away']]} onPick={v => setShop('wares', v)} /></>}
      {j === 'labour' && (L.works.length ? <><h4>In hand</h4>{L.works.map((w, i) => <Meter key={i} label={workName(w.kind)} value={w.done} max={w.need} text={`${Math.round(w.done / w.need * 100)}%`} />)}</> : <p class="muted">Nothing is being built. Click the walls, the square, or an empty plot to start a work.</p>)}
    </>
  );
}

function Keep(p: { f: Force }) {
  const ui = useUI(), { g, P } = ui, f = p.f, L = f.loc!, st = standing(ui, f), stew = stewardOf(g, f);
  const here = forcesAt(g, f.x, f.y).filter(x => x.pos === P.id).flatMap(x => charsIn(g, x.id)).filter(c => c.pos === P.id);
  const named = P.orders.find(o => o.code === 'B2' && here.some(c => c.id === o.who));
  const set = (key: 'rations' | 'tax', v: number) => ui.give('P3', f.id, { rations: st.rations, tax: st.tax, [key]: v }, '');
  return (
    <>
      <div class="plaque-head"><Icon name="crown" size={38} tone="gold" /><div><h3>The {L.kind === 'castle' || L.kind === 'city' ? 'keep' : 'hall'}</h3><span class="muted">Where {f.name} is ruled from</span></div></div>
      <h4>Rations</h4>
      <Chips value={st.rations} disabled={ui.locked} opts={[[0.75, 'Lean', 'saves food, stops growth, stirs unrest'], [1, 'Ordinary'], [1.25, 'Generous', 'faster growth, calmer people']]} onPick={v => set('rations', v)} />
      <h4>Taxes</h4>
      <Chips value={st.tax} disabled={ui.locked} opts={[[0.6, 'Light', 'calms the people'], [1, 'Customary'], [1.5, 'Heavy', 'more crowns, more anger']]} onPick={v => set('tax', v)} />
      <h4>The steward</h4>
      <p class="plaque-note">{stew ? `${stew.name} keeps the holding (Stewardship ${stat(stew, 'steward')}, Influence ${stat(stew, 'inf')}).` : 'Nobody keeps the holding. A steward raises what it makes and holds unrest down.'}{named ? ` ${g.chars[named.who].name} takes the office this month.` : ''}</p>
      <div class="folk">{here.map(c => (
        <button type="button" key={c.id} class={`person ${stew?.id === c.id ? 'on' : ''}`} disabled={ui.locked || stew?.id === c.id} onClick={() => ui.give('B2', c.id, {})} title={stew?.id === c.id ? 'The steward' : `Make ${c.name} steward`}>
          <Seal c={c} g={g} size={30} /><span><b>{c.name}</b><i>Stewardship {stat(c, 'steward')}</i></span>
        </button>))}
        {!here.length && <span class="muted">No character of yours is here.</span>}
      </div>
    </>
  );
}

function Walls(p: { f: Force }) {
  const ui = useUI(), f = p.f, L = f.loc!, need = 60 * (L.walls + 1), has = f.stock.stone || 0, ordered = ui.P.orders.some(o => o.who === f.id && o.code === 'E1'), busy = L.works.find(w => w.kind === 'walls');
  return (
    <>
      <div class="plaque-head"><Icon name="tower" size={38} /><div><h3>The walls</h3><span class="muted">{L.walls ? `Level ${L.walls} of 5` : 'None yet'}{L.breach ? ` · breached by ${L.breach}` : ''}</span></div></div>
      <div class="pips big">{[1, 2, 3, 4, 5].map(i => <i key={i} class={i <= L.walls - L.breach ? 'on' : i <= L.walls ? 'hurt' : ''} />)}</div>
      <p class="plaque-note">Each level adds three tenths to the garrison’s strength and stops a cavalry charge. Behind these walls the garrison stands at {fmt(defStr(ui.g, f))}.</p>
      {busy ? <Meter label="Rising" value={busy.done} max={busy.need} text={`${Math.round(busy.done / busy.need * 100)}%`} />
        : L.walls >= 5 ? <p class="muted">The walls stand as high as walls can.</p>
        : <>
          <p class="plaque-note">The next level takes <b>{need} stone</b> at once ({fmt(has)} in store) and {120 * (L.walls + 1)} days of labour from the builders’ yard.</p>
          <div class="actions"><Btn kind="seal" disabled={ui.locked || ordered || has < need} onClick={() => ui.give('E1', f.id, {})}>{ordered ? 'Ordered for this month' : 'Raise the walls'}</Btn>{has < need && <span class="muted">Not enough stone. Set quarriers to work, or buy stone at a market.</span>}</div>
        </>}
    </>
  );
}

function Guild(p: { f: Force; kind?: string }) {
  const ui = useUI(), { P } = ui, f = p.f, L = f.loc!, own = p.kind ? L.guilds.find(x => x.kind === p.kind) : undefined;
  const can = P.crowns >= 500 && (f.stock.timber || 0) >= 60 && (f.stock.stone || 0) >= 40, picked = P.orders.find(o => o.who === f.id && o.code === 'E2')?.p.kind;
  if (own && p.kind) {
    const G = GUILDS[p.kind], up = P.orders.some(o => o.who === f.id && o.code === 'E3' && o.p.kind === p.kind), c = own.lvl;
    return (
      <>
        <div class="plaque-head"><Icon name={GUILD_ICON[p.kind] || 'star'} size={38} tone="amethyst" /><div><h3>{G.name}</h3><span class="muted">Level {own.lvl} of 3</span></div></div>
        <div class="pips big">{[1, 2, 3].map(i => <i key={i} class={i <= own.lvl ? 'on' : ''} />)}</div>
        <p class="plaque-note">{G.desc}</p>
        {own.lvl < 3
          ? <><p class="plaque-note">A larger guild teaches faster and teaches higher spells. The next level takes <b>{500 * c} crowns, {40 * c} timber, {40 * c} stone</b>, and {200 * c} days of labour.</p><div class="actions"><Btn kind="seal" disabled={ui.locked || up} onClick={() => ui.give('E3', f.id, { kind: p.kind })}>{up ? 'Ordered for this month' : 'Enlarge the guild'}</Btn></div></>
          : <p class="muted">The guild is as large as a guild can be.</p>}
      </>
    );
  }
  return (
    <>
      <div class="plaque-head"><Icon name="plus" size={38} /><div><h3>An empty plot</h3><span class="muted">Found a guild here</span></div></div>
      <p class="plaque-note">A guild takes <b>500 crowns, 60 timber, 40 stone</b>, and 200 days of labour. You have {fmt(P.crowns)} crowns, {fmt(f.stock.timber || 0)} timber, and {fmt(f.stock.stone || 0)} stone.</p>
      <div class="cards">{Object.entries(GUILDS).filter(([k]) => !L.guilds.some(x => x.kind === k) && !L.works.some(w => w.kind === 'guild:' + k)).map(([k, G]) => (
        <button type="button" key={k} class={`pickcard ${picked === k ? 'on' : ''}`} disabled={ui.locked || !can} onClick={() => { const old = P.orders.find(o => o.who === f.id && o.code === 'E2'); if (old) ui.strike(old.uid); ui.give('E2', f.id, { kind: k }); }}>
          <Icon name={GUILD_ICON[k] || 'star'} tone="amethyst" /><span class="pc-name">{G.name}</span><span class="pc-sub">{G.desc}</span>
        </button>))}
      </div>
      {!can && <p class="muted">The house cannot pay for a guild yet.</p>}
    </>
  );
}

function Market(p: { f: Force }) {
  const ui = useUI(), { P } = ui, f = p.f, L = f.loc!;
  const [good, setGood] = useState('food'), [n, setN] = useState(20);
  if (!L.market) {
    const busy = L.works.find(w => w.kind === 'market'), ordered = P.orders.some(o => o.who === f.id && o.code === 'E4'), can = P.crowns >= 350 && (f.stock.timber || 0) >= 40;
    return (
      <>
        <div class="plaque-head"><Icon name="coin" size={38} tone="gold" /><div><h3>The square</h3><span class="muted">Room for a marketplace</span></div></div>
        <p class="plaque-note">A marketplace buys and sells goods, and pays a premium for wares carried from far away. It takes <b>350 crowns and 40 timber</b>, and 120 days of labour.</p>
        {busy ? <Meter label="Being laid out" value={busy.done} max={busy.need} text={`${Math.round(busy.done / busy.need * 100)}%`} />
          : <div class="actions"><Btn kind="seal" disabled={ui.locked || ordered || !can} onClick={() => ui.give('E4', f.id, {})}>{ordered ? 'Ordered for this month' : 'Lay out a marketplace'}</Btn>{!can && <span class="muted">The house cannot pay for it yet.</span>}</div>}
      </>
    );
  }
  const price = marketPrice(f, good), have = f.stock[good] || 0, offer = L.market[good] || 0;
  return (
    <>
      <div class="plaque-head"><Icon name="coin" size={38} tone="gold" /><div><h3>The marketplace</h3><span class="muted">{fmt(P.crowns)} crowns in the treasury</span></div></div>
      <div class="goods">{Object.keys(GOODS).map(k => (
        <button type="button" key={k} class={`good ${good === k ? 'on' : ''}`} onClick={() => setGood(k)}>
          <b>{GOODS[k].name}</b><span>{(Math.round(marketPrice(f, k) * 10) / 10).toFixed(1)} cr</span><i>{fmt(f.stock[k] || 0)} in store · {fmt(L.market![k] || 0)} on offer</i>
        </button>))}
      </div>
      <div class="pickrow"><span class="lbl">How many</span><Stepper value={n} min={1} onChange={setN} /></div>
      <div class="actions">
        <Btn kind="seal" disabled={ui.locked || offer < 1} onClick={() => ui.give('K1', f.id, { good, n, when: 'pre' })}>Buy for about {fmt(Math.min(n, offer) * price * 1.1)}</Btn>
        <Btn disabled={ui.locked || have < 1} onClick={() => ui.give('K2', f.id, { good, n: Math.min(n, have), when: 'pre' })}>Sell for about {fmt(Math.min(n, have) * price * 0.9)}</Btn>
      </div>
      {Object.keys(f.wares).length > 0 && <div class="actions"><Btn disabled={ui.locked} onClick={() => ui.give('K3', f.id, { when: 'pre' })}>Sell the wares in store</Btn></div>}
      <p class="muted small">Prices rise as the market empties and fall as it fills.</p>
    </>
  );
}

function Barracks(p: { f: Force }) {
  const ui = useUI(), { g, P } = ui, f = p.f, L = f.loc!;
  const hereF = forcesAt(g, f.x, f.y).filter(x => x.pos === P.id && x.type !== 'lair'), trainers = hereF.flatMap(x => charsIn(g, x.id)).filter(c => c.pos === P.id && plannedActs(P, c) < actsOf(c));
  const [who, setWho] = useState(0), [kind, setKind] = useState('militia'), [n, setN] = useState(0), [into, setInto] = useState(f.id);
  const tr: Character | undefined = trainers.find(c => c.id === who) || trainers.slice().sort((a, b) => stat(b, 'tac') - stat(a, 'tac'))[0];
  const most = tr ? 20 + 15 * stat(tr, 'tac') : 0;
  const KINDS = ['militia', 'spearmen', 'swordsmen', 'archers', 'riders', 'knights', 'wardens'];
  const lack = (k: string) => { const T = TROOPS[k]; if (T.needs && !L.guilds.some(x => x.kind === T.needs)) return `needs a ${GUILDS[T.needs].name.toLowerCase()}`; const short = Object.keys(T.gear).filter(x => (f.stock[x] || 0) < 1); return short.length ? `no ${short.map(x => label(x).toLowerCase()).join(' or ')} in store` : ''; };
  return (
    <>
      <div class="plaque-head"><Icon name="shield" size={38} tone="ruby" /><div><h3>The barracks</h3><span class="muted">{fmt(soldiers(f))} soldiers · {fmt(defStr(g, f))} strong behind the walls</span></div></div>
      <Formation f={f} small />
      <div class="actions"><Btn onClick={() => ui.open({ k: 'army', id: f.id })}>Inspect the garrison</Btn></div>
      <h4>Muster soldiers</h4>
      {!tr ? <p class="muted">Mustering takes a character of yours here with an action to spare.</p> : (
        <>
          <div class="folk">{trainers.map(c => <button type="button" key={c.id} class={`person ${tr.id === c.id ? 'on' : ''}`} onClick={() => setWho(c.id)}><Seal c={c} g={g} size={30} /><span><b>{c.name}</b><i>Tactics {stat(c, 'tac')} · up to {20 + 15 * stat(c, 'tac')}</i></span></button>)}</div>
          <div class="cards two">{KINDS.map(k => { const T = TROOPS[k], why = lack(k); return (
            <button type="button" key={k} class={`pickcard ${kind === k ? 'on' : ''}`} disabled={!!why} onClick={() => setKind(k)}>
              <span class="pc-name">{T.name}</span><span class="pc-sub">{why || `${Object.keys(T.gear).map(x => label(x).toLowerCase()).join(', ') || 'no arms needed'} · pay ${T.pay}`}</span>
            </button>); })}
          </div>
          <div class="pickrow"><span class="lbl">How many</span><div><Stepper value={n} min={0} max={most} onChange={setN} /><span class="muted small hint">{n ? `of up to ${most}` : `0 means as many as ${tr.name} can raise: up to ${most}`}</span></div></div>
          {hereF.length > 1 && <div class="pickrow"><span class="lbl">Into</span><Chips value={into} opts={hereF.map(x => [x.id, x.name, x.type === 'location' ? 'the garrison' : 'in the field'] as [number, string, string])} onPick={setInto} /></div>}
          <div class="actions"><Btn kind="seal" disabled={ui.locked || !!lack(kind)} onClick={() => ui.give('C2', tr.id, { kind, n, into, when: 'pre' })}>Muster {TROOPS[kind].name.toLowerCase()}</Btn><span class="muted">One action of {tr.name}. Each recruit takes a crown of bounty.</span></div>
        </>
      )}
    </>
  );
}

function Summary(p: { f: Force; onPart: (k: string) => void }) {
  const ui = useUI(), { g, P } = ui, f = p.f, L = f.loc!, st = standing(ui, f), mouths = L.pop + soldiers(f), food = f.stock.food || 0;
  const here = forcesAt(g, f.x, f.y).filter(x => x.pos === P.id), people = here.flatMap(x => charsIn(g, x.id)).filter(c => c.pos === P.id);
  const LAST: Record<string, string> = { crowns: 'crowns', eat: 'food eaten', grow: 'people gained', labour: 'days of building', wares: 'wares' };
  return (
    <>
      <div class="plaque-head"><div><h3>{f.name}{L.seat && <> <Pill tone="gold">Seat</Pill></>}</h3><span class="muted">{LOCKIND[L.kind].name} of the {RACES[L.race].folk} · {TERRAIN[g.map[f.y * g.w + f.x].t].name.toLowerCase()}</span></div></div>
      {L.siege > 0 && <div class="note warn">Under siege. The fields lie untended and the market is shut.</div>}
      <Meter label="People" value={L.pop} max={LOCKIND[L.kind].cap} text={`${fmt(L.pop)} of ${fmt(LOCKIND[L.kind].cap)}`} />
      <Meter label="Prosperity" value={L.prosperity} max={150} text={String(Math.round(L.prosperity))} tone="good" />
      <Meter label="Unrest" value={L.unrest} max={100} text={String(Math.round(L.unrest))} tone={L.unrest >= 40 ? 'bad' : ''} />
      <Meter label="Food" value={food} max={mouths * 6} text={`${fmt(food)} · ${(food / Math.max(1, mouths)).toFixed(1)} months`} tone={food < mouths ? 'bad' : 'good'} />
      <p class="muted small">Output {Math.round(efficiency(g, f) * 100)}% of the ordinary.{L.last ? ` Last month: ${Object.entries(L.last).filter(([, n]) => n).map(([k, n]) => `${LAST[k] || label(k).toLowerCase()} ${fmt(n)}`).join(', ') || 'nothing made'}.` : ''}</p>
      <h4>The people at their trades</h4>
      <div class="trades-list">{JOBLIST.map(j => (
        <button type="button" key={j} class="trade-row" onClick={() => p.onPart(j)}>
          <Icon name={TRADE_ICON[j]} size={24} tone={st.alloc[j] ? '' : 'off'} /><span class="tr-name">{JOBS[j].name}</span><span class="tr-bar"><i style={{ width: `${st.alloc[j] || 0}%` }} /></span><span class="tr-n">{st.alloc[j] || 0}%</span>
        </button>))}
      </div>
      <h4>In store</h4>
      <div class="store">{Object.entries(f.stock).filter(([, n]) => n > 0).map(([k, n]) => <span key={k}><b>{fmt(n)}</b> {label(k).toLowerCase()}</span>)}{Object.keys(f.wares).length > 0 && <span><b>{fmt(Object.values(f.wares).reduce((s, n) => s + n, 0))}</b> wares</span>}{!Object.keys(f.stock).length && <span class="muted">Nothing.</span>}</div>
      {people.length > 0 && <><h4>Your people here</h4><div class="folk">{people.map(c => <button type="button" key={c.id} class="person" onClick={() => ui.open({ k: 'char', id: c.id })}><Seal c={c} g={g} size={30} /><span><b>{c.name}</b><i>{c.role} · {actsOf(c) - plannedActs(P, c)} of {actsOf(c)} actions free</i></span></button>)}</div></>}
      {here.filter(x => x.type === 'field').length > 0 && <><h4>Forces at the gate</h4><div class="folk">{here.filter(x => x.type === 'field').map(x => <button type="button" key={x.id} class="person" onClick={() => ui.open({ k: 'army', id: x.id })}><Icon name="flag" size={30} tone="ruby" /><span><b>{x.name}</b><i>{fmt(soldiers(x))} soldiers</i></span></button>)}</div></>}
      <h4>Ordered this month</h4>
      <Given who={f.id} empty={<span class="muted">Nothing new. The holding keeps working as it is set.</span>} />
      <details class="fold"><summary>Other orders for this holding</summary><Actions who={f.id} /></details>
    </>
  );
}

export function CityScene(p: { id: number; part?: string }) {
  const ui = useUI(), { g, P } = ui, f = g.forces[p.id];
  const part = p.part || '', setPart = (k: string) => ui.open({ k: 'city', id: p.id, part: k === part ? '' : k });
  if (!f || !f.loc || f.pos !== P.id) return <div class="scene"><div class="scene-empty"><p>This holding is no longer yours.</p><Btn onClick={() => ui.open({ k: 'map' })}>Back to the map</Btn></div></div>;
  const L = f.loc as Loc;
  return (
    <div class="scene city">
      <div class="scene-stage">
        <Picture f={f} part={part} onPart={setPart} />
        <div class="scene-bar">
          <Btn small onClick={() => ui.open({ k: 'map' })}>To the map</Btn>
          <span class="scene-title">{f.name}</span>
          <span class="scene-sub">{LOCKIND[L.kind].name} · {fmt(L.pop)} people · walls {L.walls}</span>
        </div>
        <div class="scene-hint">Click any part of the picture: a trade, the walls, the hall, the barracks, the square, a guild.</div>
      </div>
      <aside class="plaque">
        {part && <button type="button" class="backlink" onClick={() => setPart(part)}><Icon name="march" flat size={14} /><span>All of {f.name}</span></button>}
        {!part && <Summary f={f} onPart={setPart} />}
        {(JOBLIST as string[]).includes(part) && <Trade f={f} job={part as Job} onPart={setPart} />}
        {part === 'keep' && <Keep f={f} />}
        {part === 'walls' && <Walls f={f} />}
        {part === 'market' && <Market f={f} />}
        {part === 'barracks' && <Barracks f={f} />}
        {part === 'plot' && <Guild f={f} />}
        {part.startsWith('guild:') && <Guild f={f} kind={part.slice(6)} />}
        {part && <><h4>Ordered this month</h4><Given who={f.id} empty={<span class="muted">Nothing new yet.</span>} /></>}
      </aside>
    </div>
  );
}
void SPECS; void (0 as unknown as Game);
