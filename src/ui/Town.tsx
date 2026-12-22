import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { GUILDS, JOBLIST, LOCKIND, fmt, isWinter, soldiers, type Force, type Job } from '../engine';
import { useUI } from './ctx';
import { useDark } from './theme';
import { glassOf } from './art';
import { hash } from './iso';

// A holding as a painted place: the town inside its wall, and the land's trades around it. The land, the walls,
// and every building are pictures made ahead of time (design/studio). They are laid together once on a canvas
// when something in the holding changes, and then the picture rests: hovering, clicking, and the smoke from the
// chimneys never draw it again.

export const TRADE_ICON: Record<Job, string> = { farm: 'wheat', mine: 'pick', wood: 'tree', quarry: 'stone', craft: 'coin', smith: 'anvil', armour: 'shield', herd: 'horse', labour: 'hammer' };
export const TRADE_PLACE: Record<Job, string> = { farm: 'The fields', mine: 'The mine', wood: 'The woods', quarry: 'The quarry', craft: 'The workshops', smith: 'The smithy', armour: 'The armoury', herd: 'The pasture', labour: 'The builders’ yard' };
export const GUILD_ICON: Record<string, string> = { shrine: 'sun', lodge: 'staff', hall: 'sword', rangers: 'bow', den: 'dagger', counting: 'coin', college: 'book' };
export const word = (v: number) => v >= 1.1 ? 'rich' : v >= 0.8 ? 'good' : v >= 0.5 ? 'middling' : v > 0.15 ? 'poor' : 'none';

/** What stands for this month: the holding as it is, with the orders on the desk laid over it. */
export function standing(ui: ReturnType<typeof useUI>, f: Force) {
  const L = f.loc!, find = (code: string) => ui.P.orders.find(o => o.who === f.id && o.code === code);
  const p1 = find('P1'), p2 = find('P2'), p3 = find('P3');
  return {
    alloc: { ...L.alloc, ...(p1?.p.alloc || {}) } as Record<Job, number>,
    smith: (p2?.p.smith as string) || L.smith, armour: (p2?.p.armour as string) || L.armour, wares: p2 ? p2.p.wares === 'wares' : L.wares,
    rations: p3 ? +p3.p.rations : L.rations, tax: p3 ? +p3.p.tax : L.tax,
  };
}

// ---------- the pictures ----------
type Cut = [x: number, y: number, w: number, h: number, footX: number, footY: number];
const base = (k: string) => k.split('/').pop()!.replace(/\.\w+$/, '');
const named = <T,>(all: Record<string, unknown>) => Object.fromEntries(Object.entries(all).map(([k, v]) => [base(k), v])) as Record<string, T>;
const ART = named<string>({ ...import.meta.glob('../art/town/*.webp', { eager: true, query: '?url', import: 'default' }), ...import.meta.glob('../art/land/*.webp', { eager: true, query: '?url', import: 'default' }) });
const CUTS = named<Record<string, Cut>>(import.meta.glob('../art/town/*.json', { eager: true, import: 'default' }));
const shelf = new Map<string, Promise<HTMLImageElement | null>>();
/** A picture by name, fetched and unpacked once. */
function picture(name: string): Promise<HTMLImageElement | null> {
  if (!ART[name]) return Promise.resolve(null);
  let p = shelf.get(name);
  if (!p) { p = new Promise(done => { const im = new Image(); im.onload = () => im.decode().then(() => done(im), () => done(im)); im.onerror = () => { shelf.delete(name); done(null); }; im.src = ART[name]; }); shelf.set(name, p); }
  return p;
}

// ---------- where things stand ----------
// Steps on the ground run east and south from the middle of the town; the wall stands RING steps out.
const W = 2400, H = 1500, CX = 1200, CY = 700, K = 3, RING = 130;
const pt = (x: number, y: number): [number, number] => [CX + (x - y) * K, CY + (x + y) * K / 2];
const ground = (sx: number, sy: number): [number, number] => [(sx / K + sy * 2 / K) / 2, (sy * 2 / K - sx / K) / 2];
// buildings are drawn larger in a small place, so a hamlet fills its ring as a city does
const GRAIN: Record<string, number> = { hamlet: 1.2, village: 1.12, castle: 1.06, town: 1, city: 0.88 };
const HOMES: Record<string, number> = { hamlet: 15, village: 30, castle: 44, town: 66, city: 100 };
const LOTS: Record<string, [number, number]> = { keep: [-50, -50], market: [14, 12], smith: [-80, 18], armour: [-66, 62], craft: [22, -80], labour: [70, -60], barracks: [66, 58] };
const GUILD_LOTS: [number, number][] = [[86, -12], [-24, 66], [48, -34], [-34, 22], [92, 24], [30, 92], [-98, -20]];
/** The land's trades, as places in the picture: middle, reach, and where the name goes. */
const LAND: Partial<Record<Job, { at: [number, number]; r: [number, number]; tag: [number, number]; yard: [number, number, number, number] }>> = {
  mine: { at: [-400, -400], r: [190, 105], tag: [-400, -520], yard: [-420, -300, 170, 40] },
  wood: { at: [-60, -490], r: [140, 95], tag: [-60, -590], yard: [-10, -402, 130, 20] },
  quarry: { at: [450, -455], r: [185, 115], tag: [450, -580], yard: [420, -385, 150, 40] },
  farm: { at: [-225, 555], r: [225, 135], tag: [-225, 440], yard: [-215, 560, 230, 110] },
  herd: { at: [430, 425], r: [225, 118], tag: [430, 300], yard: [430, 430, 200, 80] },
};

interface Piece { n: string; x: number; y: number; s: number; part?: string }
interface Plan { season: string; land: string; river: boolean; walls: number; pieces: Piece[]; front: Piece[]; smoke: [number, number][]; cloth: string }

/** Everything that stands in the picture, from the back to the front. */
function plan(ui: ReturnType<typeof useUI>, f: Force): Plan {
  const { g } = ui, L = f.loc!, st = standing(ui, f), prov = g.map[f.y * g.w + f.x], kind = L.kind, G = GRAIN[kind] || 1, season = isWinter(g) ? 'winter' : 'summer';
  const cuts = CUTS[season] || {}, pieces: Piece[] = [], front: Piece[] = [], put = (n: string, x: number, y: number, s = G, part?: string) => { if (cuts[n]) pieces.push({ n, x, y, s, part }); };
  const castle = kind === 'castle' || kind === 'city', inWork = (k: string) => L.works.some(w => w.kind === k || w.kind.endsWith(':' + k));
  const per = Math.max(8, Math.round(L.pop / 70)), hands = (j: Job) => Math.min(14, Math.round(L.pop * (st.alloc[j] || 0) / 100 / per));
  put(castle ? 'keep' : 'hall', ...LOTS.keep, G, 'keep');
  put(L.market ? 'market' : 'square', ...LOTS.market, G, 'market'); if (!L.market && inWork('market')) put('scaffold', LOTS.market[0] - 6, LOTS.market[1] + 12, G);
  for (const j of ['smith', 'armour', 'craft', 'labour'] as const) put(j, ...LOTS[j], G, j);
  put('barracks', ...LOTS.barracks, G, 'barracks');
  L.guilds.forEach((x, i) => { const at = GUILD_LOTS[i]; if (at) put('guild-' + x.kind, ...at, G * (0.9 + 0.09 * x.lvl), 'guild:' + x.kind); });
  const founding = L.works.some(w => w.kind.startsWith('guild:')), lot = L.guilds.length < Object.keys(GUILDS).length ? GUILD_LOTS[L.guilds.length] : undefined;
  if (lot) put(founding ? 'site' : 'plot', ...lot, G, 'plot');

  // homes on the free ground, more of them as the people grow, and gardens and trees where nobody has built yet
  const taken: [number, number, number][] = [[...LOTS.keep, 38 * G], [...LOTS.market, 36 * G], ...(['smith', 'armour', 'craft', 'labour'] as const).map(j => [...LOTS[j], 21 * G] as [number, number, number]), [...LOTS.barracks, 26 * G], ...GUILD_LOTS.slice(0, L.guilds.length + (lot ? 1 : 0)).map(at => [...at, 20 * G] as [number, number, number])];
  const spots: [number, number, number][] = [], step = 18.5 * G, reach = Math.ceil(RING / step), seed = f.id % 97;
  for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
    const x = i * step + (hash(i + 20, j + 20, seed) - 0.5) * 7, y = j * step + (hash(i + 20, j + 20, seed + 1) - 0.5) * 7;
    if (Math.hypot(x, y) > RING - 13 - 7 * G || (Math.abs(x) < 11 && y > 30) || taken.some(c => Math.hypot(x - c[0], y - c[1]) < c[2])) continue;
    spots.push([x, y, hash(i + 20, j + 20, seed + 2)]);
  }
  spots.sort((a, b) => a[2] - b[2]);
  const homes = Math.max(4, Math.round(Math.min(HOMES[kind] || 30, spots.length) * Math.max(0.2, Math.min(1, L.pop / LOCKIND[kind].cap)))), rustic = kind === 'hamlet' || kind === 'village', smoke: [number, number][] = [];
  spots.forEach(([x, y, r], i) => {
    const q = r * 113 % 1, v = r * 57 % 1;
    if (i < homes) {
      const d = rustic ? [2, 5, 3, 2, 0, 5][Math.floor(q * 6)] : [0, 1, 4, 6, 7, 3, 1, 0][Math.floor(q * 8)], n = `h${d}${Math.floor(v * 4)}`; put(n, x, y, G * (0.94 + 0.12 * (r * 31 % 1)));
      if (i % 7 === 2 && smoke.length < 5 && cuts[n]) { const [px, py] = pt(x, y); smoke.push([px + 6 * G, py - (cuts[n][5] - 6) * G]); }
    } else if (q < 0.34) put('garden', x, y); else if (q < 0.74) put(`tree-${['oak', 'elm', 'pine'][Math.floor(v * 3)]}`, x, y, G * (0.8 + 0.4 * v)); else if (q < 0.84) put('stack', x, y);
  });
  // the people: at work where they are set to work, and idle hands in the square
  const folk = (n: number, x: number, y: number, s = 0.72) => put(`folk${n % 6}`, x, y, s);
  for (const j of ['smith', 'armour', 'craft', 'labour'] as const) { const [x, y] = LOTS[j]; for (let i = 0; i < hands(j); i++) folk(i * 5 + j.length, x + (-15 + hash(i, 3, j.length) * 30) * G, y + (12 + hash(i, 7, j.length) * 8) * G); }
  const idle = Math.min(10, Math.round(L.pop * Math.max(0, 100 - JOBLIST.reduce((s, j) => s + (st.alloc[j] || 0), 0)) / 100 / per));
  for (let i = 0; i < idle + 4; i++) folk(i, LOTS.market[0] + (hash(i, 5, 1) - 0.5) * 44 * G, LOTS.market[1] + (hash(i, 6, 1) - 0.5) * 44 * G);
  for (let i = 0; i < 5; i++) folk(i + 2, (hash(i, 4, 3) - 0.5) * 9, 52 + hash(i, 5, 3) * 110);
  const men = soldiers(f), watch = men ? Math.min(12, Math.ceil(men / Math.max(10, men / 12))) : 0;
  for (let i = 0; i < watch; i++) put('guard', LOTS.barracks[0] + (-12 + (i % 6) * 4.8) * G, LOTS.barracks[1] + (18 + Math.floor(i / 6) * 5) * G, 0.72);
  for (const j of ['mine', 'wood', 'quarry', 'farm', 'herd'] as const) { const [cx, cy, w, h] = LAND[j]!.yard; for (let i = 0; i < hands(j); i++) { const [x, y] = ground(cx + (hash(i, 3, j.length + 9) - 0.5) * 2 * w * 0.8, cy + (hash(i, 7, j.length + 9) - 0.5) * 2 * h * 0.8); folk(i * 5 + j.length, x, y, 0.78); } }
  const beasts = st.alloc.herd ? Math.min(7, 2 + Math.round(hands('herd') * 0.8)) : 0;
  for (let i = 0; i < beasts; i++) { const [x, y] = ground(430 + (hash(i, 2, 6) - 0.5) * 250, 430 + (hash(i, 3, 6) - 0.5) * 110); put(i % 3 === 2 ? 'cow' : 'horse', x, y, 1); }
  pieces.sort((a, b) => a.x + a.y - b.x - b.y);
  // what lies against the outer face of the wall
  if (L.breach > 0 && L.walls > 0 && cuts.rubble) front.push({ n: 'rubble', x: 95, y: 95, s: 1.25 });
  if (inWork('walls') && cuts.scaffold) front.push({ n: 'scaffold', x: 62, y: 124, s: 1.1 });
  const land = [`${prov.t}-${season}`, `plains-${season}`, 'plains-summer'].find(k => ART[k]) || '';
  return { season, land, river: !!prov.river, walls: Math.max(0, Math.min(5, L.walls)), pieces, front, smoke, cloth: L.seat ? '#f0b429' : glassOf(g.pos[f.pos].faction) };
}

// ---------- laying the picture ----------
const DYED = new Set(['keep', 'hall', 'barracks', 'armour', 'guard']);
const blank = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

async function lay(to: HTMLCanvasElement, p: Plan, night: boolean, live: () => boolean) {
  const ring = `${p.season}-ring${p.walls}`, [land, river, sheet, banner, lit, back, front, backB, frontB] = await Promise.all([p.land, p.river ? `${p.land}-river` : '', p.season, `${p.season}-banner`, `${p.season}-lit`, ring + 'b', ring + 'f', ring + 'b-banner', ring + 'f-banner'].map(picture));
  if (!live() || !land || !sheet) return false;
  const cuts = CUTS[p.season], feet = CUTS[`${p.season}-rings`] as unknown as Record<string, [number, number]> || {}, c = to.getContext('2d')!, tmp = blank(1400, 700), t = tmp.getContext('2d')!;
  c.globalCompositeOperation = 'source-over'; c.drawImage(land, 0, 0, W, H);
  if (river) c.drawImage(river, W - river.width * W / land.width, 0, river.width * W / land.width, river.height * W / land.width);
  /** Dyes the cloth in a picture just laid down. */
  const dye = (mask: HTMLImageElement, sx: number, sy: number, w: number, h: number, dx: number, dy: number, s: number) => {
    t.globalCompositeOperation = 'copy'; t.drawImage(mask, sx, sy, w, h, 0, 0, w, h); t.globalCompositeOperation = 'source-in'; t.fillStyle = p.cloth; t.fillRect(0, 0, tmp.width, tmp.height);
    c.globalCompositeOperation = 'multiply'; c.drawImage(tmp, 0, 0, w, h, dx, dy, w * s, h * s); c.globalCompositeOperation = 'source-over';
  };
  const wall = (im: HTMLImageElement | null, cloth: HTMLImageElement | null, side: string) => { const at = feet[`ring${p.walls}${side}`]; if (!im || !at) return; c.drawImage(im, CX - at[0], CY - at[1]); if (cloth) dye(cloth, 0, 0, im.width, im.height, CX - at[0], CY - at[1], 1); };
  const stand = (q: Piece) => { const [x, y, w, h, ax, ay] = cuts[q.n], [px, py] = pt(q.x, q.y); c.drawImage(sheet, x, y, w, h, px - ax * q.s, py - ay * q.s, w * q.s, h * q.s); if (banner && DYED.has(q.n)) dye(banner, x, y, w, h, px - ax * q.s, py - ay * q.s, q.s); };
  wall(back, backB, 'b'); p.pieces.forEach(stand); wall(front, frontB, 'f'); p.front.forEach(stand);
  if (night) {
    c.globalCompositeOperation = 'multiply'; c.fillStyle = '#33427e'; c.fillRect(0, 0, W, H);
    // candles in the windows, but only in those that nothing stands in front of
    const g = blank(W / 2, H / 2), l = g.getContext('2d')!; l.scale(0.5, 0.5);
    if (lit) for (const q of p.pieces) { const [x, y, w, h, ax, ay] = cuts[q.n], [px, py] = pt(q.x, q.y), at = [px - ax * q.s, py - ay * q.s, w * q.s, h * q.s] as const; l.globalCompositeOperation = 'destination-out'; l.drawImage(sheet, x, y, w, h, ...at); l.globalCompositeOperation = 'source-over'; l.drawImage(lit, x, y, w, h, ...at); }
    const at = feet[`ring${p.walls}f`]; if (front && at) { l.globalCompositeOperation = 'destination-out'; l.drawImage(front, CX - at[0], CY - at[1]); }
    l.setTransform(1, 0, 0, 1, 0, 0); l.globalCompositeOperation = 'source-in'; l.fillStyle = '#ffb347'; l.fillRect(0, 0, g.width, g.height);
    // a glow without a blur filter, which not every browser has on a canvas: the lights shrunk small and laid back large
    c.globalCompositeOperation = 'lighter'; c.imageSmoothingQuality = 'high'; let from = g; c.globalAlpha = 0.95; c.drawImage(g, 0, 0, W, H);
    for (const [k, a] of [[4, 0], [8, 0], [16, 0.75], [32, 0.8], [64, 0.7]]) { const s = blank(Math.ceil(W / k), Math.ceil(H / k)), x = s.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(from, 0, 0, s.width, s.height); from = s; if (a) { c.globalAlpha = a; c.drawImage(s, 0, 0, W, H); } }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
  return true;
}

/** One building again, laid over the picture where it stands, so that it can be lit when it is picked. */
function Pick(p: { q: Piece; plan: Plan }) {
  const at = useRef<HTMLCanvasElement>(null), [, , w, h, ax, ay] = CUTS[p.plan.season][p.q.n], [px, py] = pt(p.q.x, p.q.y), s = p.q.s;
  useEffect(() => { let on = true; void picture(p.plan.season).then(im => { const c = at.current; if (!on || !im || !c) return; const [x, y] = CUTS[p.plan.season][p.q.n], t = c.getContext('2d')!; c.width = w; c.height = h; t.drawImage(im, x, y, w, h, 0, 0, w, h); }); return () => { on = false; }; }, [p.q.n, p.plan.season]);
  return <canvas ref={at} class="lifted" style={`left:${(px - ax * s) / W * 100}%;top:${(py - ay * s) / H * 100}%;width:${w * s / W * 100}%;height:${h * s / H * 100}%`} />;
}

export function Picture(p: { f: Force; part: string; onPart: (k: string) => void }) {
  const ui = useUI(), f = p.f, L = f.loc!, st = standing(ui, f), dark = useDark(), canvas = useRef<HTMLCanvasElement>(null), [ready, setReady] = useState(false), [over, setOver] = useState('');
  const pl = plan(ui, f), key = JSON.stringify([pl, dark]), scene = useMemo(() => pl, [key]);
  useEffect(() => { let on = true; void lay(canvas.current!, scene, dark, () => on).then(ok => { if (on && ok) setReady(true); }); return () => { on = false; }; }, [key]);
  const cuts = CUTS[scene.season] || {}, castle = L.kind === 'castle' || L.kind === 'city';
  const hands = (j: Job) => fmt(L.pop * (st.alloc[j] || 0) / 100);
  const name = (k: string) => (JOBLIST as string[]).includes(k) ? TRADE_PLACE[k as Job] : k === 'keep' ? (castle ? 'The keep' : 'The hall') : k === 'market' ? (L.market ? 'The marketplace' : 'The square') : k === 'barracks' ? 'The barracks' : k === 'walls' ? 'The walls' : k === 'plot' ? 'An empty plot' : GUILDS[k.slice(6)]?.name || k;
  const count = (k: string) => (JOBLIST as string[]).includes(k) ? hands(k as Job) : k === 'barracks' ? fmt(soldiers(f)) : '';
  const tops: Record<string, [number, number]> = { walls: pt(RING * 0.71, -RING * 0.71) };
  const hit = (k: string, shape: object) => <g key={k} class={`part ${p.part === k ? 'on' : ''}`} role="button" tabIndex={0} aria-label={`${name(k)}${count(k) ? `: ${count(k)} people` : ''}`} onPointerEnter={() => setOver(k)} onPointerLeave={() => setOver(o => o === k ? '' : o)} onFocus={() => setOver(k)} onBlur={() => setOver('')} onClick={() => p.onPart(k)} onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); p.onPart(k); } }}>{shape}</g>;
  const built = scene.pieces.filter(q => q.part);
  for (const q of built) { const [px, py] = pt(q.x, q.y), ay = cuts[q.n][5]; tops[q.part!] = [px, py - ay * q.s]; }
  for (const j of Object.keys(LAND) as Job[]) tops[j] = [CX + LAND[j]!.tag[0], CY + LAND[j]!.tag[1]];
  const tag = (k: string, on: boolean) => tops[k] && <span key={(on ? 'on' : 'over') + k} class={`tag ${on ? 'on' : ''}`} style={`left:${tops[k][0] / W * 100}%;top:${tops[k][1] / H * 100}%`}>{name(k)}{count(k) && <b>{count(k)}</b>}</span>;
  const lift = built.find(q => q.part === (over || p.part)), [rx, ry] = [RING * K * Math.SQRT2, RING * K * Math.SQRT2 / 2];
  return (
    <div class={`town ${ready ? 'ready' : ''}`}>
      <div class="town-in">
        <canvas ref={canvas} width={W} height={H} />
        {lift && <Pick q={lift} plan={scene} />}
        {scene.smoke.map(([x, y], i) => <span key={i} class="smoke" style={`left:${x / W * 100}%;top:${y / H * 100}%;--d:${-i * 1.7}s`} aria-hidden="true"><i /><i /><i /></span>)}
        <svg class="city-pic" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`${f.name}, painted as a place`}>
          <defs><radialGradient id="tn-glow"><stop offset="0" stop-color="#ffe6a3" stop-opacity=".5" /><stop offset=".7" stop-color="#ffd873" stop-opacity=".2" /><stop offset="1" stop-color="#ffd873" stop-opacity="0" /></radialGradient></defs>
          {hit('walls', <ellipse class="ring" cx={CX} cy={CY - 14} rx={rx} ry={ry} />)}
          {(Object.keys(LAND) as Job[]).map(j => { const q = LAND[j]!; return hit(j, <ellipse class="field" cx={CX + q.at[0]} cy={CY + q.at[1]} rx={q.r[0]} ry={q.r[1]} />); })}
          {built.map(q => { const [px, py] = pt(q.x, q.y), [, , , h, ax, ay] = cuts[q.n], s = q.s; return hit(q.part!, <rect x={px - ax * s} y={py - ay * s} width={ax * 2 * s} height={h * s} rx="18" fill="transparent" />); })}
        </svg>
        {p.part && tag(p.part, true)}{over && over !== p.part && tag(over, false)}
      </div>
    </div>
  );
}

