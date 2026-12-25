import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { fmt, isWinter, type Character, type Game } from '../engine';
import { Btn, useUI } from './ctx';
import { Shield, glassOf } from './art';
import { Medal } from './Medal';
import { Face } from './paint';
import { Die } from './Die';
import { Icon } from './Act';
import { Plaque } from './Parts';
import { useDark } from './theme';
import { hash } from './hash';
import { covered } from './frame';
import { CUTS, blank, picture } from './pictures';
import { Field, layPiece, placed, useSoldiers } from './troops';
import { fightsIn, type Fight, type Unit } from './fights';
export { fightsIn, type Fight };

// A battle from the report, played back on the land where it was fought. The clerks write down the line-up, what each
// company threw in each round, what the round cost, and which companies broke; the picture is made of those lines and of
// nothing else. The land is one painted view, each company is a small picture of its own that is only pushed about, and
// nothing moves once the field is won.

interface Frame { n: number[]; out: boolean[]; ran: boolean[]; /** Which side has turned and gone back, in good order. */ back?: number; front: boolean[]; label: string; text: string; loss: [number, number]; left: [number, number]; dice: [number, number, number][] }
function framesOf(F: Fight): Frame[] {
  const U = F.units, first: Frame = { n: U.map(u => u.n), out: U.map(() => false), ran: U.map(() => false), front: U.map(u => u.slot <= 5), label: 'The lines form', text: F.intro, loss: [0, 0], left: [F.n0[0], F.n0[1]], dice: [] };
  const frames = [first];
  const spread = (f: Frame, side: number, loss: number) => {
    if (loss <= 0) return;
    let idx = U.map((u, i) => i).filter(i => U[i].side === side && f.n[i] > 0 && !f.out[i] && f.front[i]);
    if (!idx.length) idx = U.map((u, i) => i).filter(i => U[i].side === side && f.n[i] > 0);
    const sum = idx.reduce((s, i) => s + f.n[i], 0); if (!sum) return;
    let rest = Math.min(loss, sum);
    for (const i of idx) { const x = Math.min(f.n[i], Math.floor(loss * f.n[i] / sum)); f.n[i] -= x; rest -= x; }
    for (const i of idx.slice().sort((a, b) => f.n[b] - f.n[a])) { if (rest <= 0) break; const x = Math.min(rest, f.n[i]); f.n[i] -= x; rest -= x; }
  };
  for (const s of F.steps) {
    const p = frames[frames.length - 1], f: Frame = { n: [...p.n], out: [...p.out], ran: [...p.ran], front: [...p.front], label: s.label, text: s.text, loss: s.loss, left: [Math.max(0, p.left[0] - s.loss[0]), Math.max(0, p.left[1] - s.loss[1])], dice: s.dice };
    const at = (sd: number, slot: number) => U.findIndex(u => u.side === sd && u.slot === slot);
    for (const [sd, slot] of s.up) { const i = at(sd, slot); if (i >= 0) f.front[i] = true; }
    spread(f, 0, s.loss[0]); spread(f, 1, s.loss[1]);
    for (const [sd, slot] of s.gone) { const i = at(sd, slot); if (i >= 0) { f.n[i] = 0; f.out[i] = true; } }
    for (const [sd, slot] of s.ran) { const i = at(sd, slot); if (i >= 0) { f.out[i] = true; f.ran[i] = true; } }
    frames.push(f);
  }
  const p = frames[frames.length - 1], last: Frame = { n: [...p.n], out: [...p.out], ran: [...p.ran], front: [...p.front], label: 'The field is held', text: F.end, loss: [Math.max(0, p.left[0] - F.left[0]), Math.max(0, p.left[1] - F.left[1])], left: [F.left[0], F.left[1]], dice: [] };
  spread(last, 0, last.loss[0]); spread(last, 1, last.loss[1]);
  // whoever is left of the beaten side runs with the others, unless it went in good order
  if (/good order|neither side/.test(F.end)) last.back = F.atkWon ? 1 : 0; else U.forEach((u, i) => { if (u.side === (F.atkWon ? 1 : 0) && !last.out[i]) { last.out[i] = true; last.ran[i] = last.n[i] > 0 || u.n === 0; } });
  frames.push(last);
  return frames;
}

// ---------------------------------------------------------------- the measure of the field
/** What the window leaves free, and how many dots go to a step: a soldier is thirty steps tall, and at least 720 steps lie between the sides of the picture. */
interface Floor { w: number; h: number; l: number; k: number; narrow: boolean }
function useFloor() {
  const ref = useRef<HTMLDivElement>(null), [floor, set] = useState<Floor | null>(null);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const look = () => { const w = el.clientWidth, h = el.clientHeight, l = covered(el).l; if (w && h) set(o => o && o.w === w && o.h === h && o.l === l ? o : { w, h, l, k: Math.min((w - l) / 720, h / 640), narrow: w < 600 }); };
    look(); const ro = new ResizeObserver(look); ro.observe(el); return () => ro.disconnect();
  }, []);
  return [ref, floor] as const;
}

/** One company's place on the field: its middle, the size its soldiers have there, and how they are drawn up. */
interface Post { x: number; y: number; z: number; full: number; cols: number }
const GAP = 24;
/** Ranks a company in as many files as its neighbours leave room for. On a wall it stands two deep. */
const filesFor = (full: number, beside: number, narrow: boolean, wall: boolean) => Math.min(full, wall ? Math.max(4, Math.ceil(full / 2)) : Math.max(Math.min(4, full), Math.min(beside <= 1 ? 12 : beside === 2 ? 9 : narrow ? 4 : beside === 3 ? 7 : 6, Math.round(Math.sqrt(full * 3.4)))));

// ---------------------------------------------------------------- a company
/** One company: its soldiers in ranks and the fallen where they stood, on two small pictures that shift against one another while they fight. */
function Company(p: { g: Game; u: Unit; n: number; post: Post; k: number; per: number; cloth: string; up: boolean; ran: boolean; back: boolean; out: boolean; fight: boolean; live: boolean; loss: number; at: number; die?: number; wait: number; far: boolean; lead?: Character; small: boolean }) {
  const { u, post: { x, y, z, full, cols } } = p, night = useDark() && 'torch', ready = useSoldiers(), a = useRef<HTMLCanvasElement>(null), b = useRef<HTMLCanvasElement>(null), k = p.k * z;
  const alive = u.n === 0 ? (p.out && !p.ran ? 0 : 1) : p.n > 0 ? Math.max(1, Math.min(full, Math.ceil(p.n / p.per))) : 0, up = p.ran || p.back ? !p.up : p.up;
  const R = useMemo(() => placed({ full, alive, up: p.up, what: u.what, cols }), [full, alive, p.up, u.what, cols]), deep = (R.rows - 1) * R.RH;
  const L = R.width / 2 + 34, W = R.width + 118, T = R.tall + 26 + (p.up ? 0 : deep), H = T + (p.up ? deep : 0) + 22, flag = !!u.leader && !p.out;
  useLayoutEffect(() => {
    const dpr = Math.min(2, window.devicePixelRatio || 1), dots = k * dpr;
    [a.current, b.current].forEach((cv, layer) => {
      if (!cv) return; cv.width = Math.max(1, Math.round(W * dots)); cv.height = Math.max(1, Math.round(H * dots)); if (!ready) return;
      const c = cv.getContext('2d')!; c.imageSmoothingQuality = 'high'; c.translate(L * dots, T * dots);
      if (!layer && flag) layPiece(c, 'standard', -R.width / 2 - 8, p.up ? 3 : -3, 0.74, dots, p.cloth, night);
      for (const q of R.figs) if (q.dead ? !layer : q.k % 2 === layer) layPiece(c, up !== p.up && !q.dead ? q.n.replace(/-[bf]$/, up ? '-b' : '-f') : q.n, q.x, q.y, q.s, dots, p.cloth, night);
    });
  }, [R, k, p.cloth, night, ready, flag, up]);
  const box = `left:${-L * k}px;top:${-T * k}px;width:${W * k}px;height:${H * k}px`;
  return (
    <div class={`co ${p.far ? 'far' : 'near'} ${p.ran ? 'ran' : ''} ${p.out && !p.ran ? 'gone' : ''} ${p.live ? 'live' : ''} ${p.fight ? 'fight' : ''}`} style={`transform:translate(${x}px,${y}px)`}>
      <div class="co-in" style={`--wide:${(R.width + 40) * k}px;--deep:${deep * k}px`}><canvas ref={a} style={box} /><canvas ref={b} style={box} /></div>
      {!p.out && <div class="co-tag" style={p.up ? `top:${(deep + 13) * k + 6}px` : `top:${-(deep + R.tall + 5) * k}px`}>
        {p.lead && <Face c={p.lead} g={p.g} size={p.small ? 28 : 42} />}
        {p.n > 0 && <b>{fmt(p.n)}</b>}
        {p.die !== undefined && <Die key={p.at} n={p.die} size={p.small ? 32 : 44} wait={p.wait} title={`The luck of the round: ${p.die} on a die of twenty. It moves a company’s blows by up to 15 in the hundred, for better or worse.`} />}
        {p.loss > 0 && <em key={`l${p.at}`}>−{fmt(p.loss)}</em>}
      </div>}
    </div>
  );
}

// ---------------------------------------------------------------- what stands behind the lines
/** The town behind its wall, or the camp of whoever is being hunted down, laid once on a canvas. */
function Behind(p: { floor: Floor; foot: number; z: number; what: 'town' | 'camp'; big: boolean; cloth: string; winter: boolean; seed: number }) {
  const ref = useRef<HTMLCanvasElement>(null), night = useDark(), ready = useSoldiers(), { w, h, l, k } = p.floor, mid = l + (w - l) / 2;
  useEffect(() => {
    const cv = ref.current; if (!cv || !ready) return; let on = true;
    const dpr = Math.min(2, window.devicePixelRatio || 1), season = p.winter ? 'winter' : 'summer', H = p.foot;
    void Promise.all([picture(season), picture(`${season}-lit`), picture(`${season}-banner`)]).then(([sheet, lit, dyed]) => {
      if (!on || !sheet) return; cv.width = w * dpr; cv.height = H * dpr;
      const c = cv.getContext('2d')!, lamps = blank(cv.width, cv.height), e = lamps.getContext('2d')!, cuts = CUTS[season] || {}, r = (i: number, n: number) => hash(i, n, p.seed); c.imageSmoothingQuality = 'high'; c.scale(dpr, dpr); e.scale(dpr, dpr);
      if (p.what === 'camp') { for (const [n, dx, dy, s] of [['tent0', -250, -70, 1.05], ['tent2', -120, -86, 0.95], ['tent1', 96, -84, 1], ['tent2', 232, -66, 1.1], ['fire', -14, -62, 0.9]] as const) { c.save(); c.translate(mid, H); layPiece(c, n, dx, dy, s * p.z, k, p.cloth, night); c.restore(); } return; }
      const put = (n: string, x: number, y: number, s: number) => {
        const q = cuts[n]; if (!q) return; const at = [x - q[4] * s, y - q[5] * s, q[2] * s, q[3] * s] as const; c.drawImage(sheet, q[0], q[1], q[2], q[3], ...at);
        if (dyed && /keep|hall|barracks/.test(n)) { const t = blank(q[2], q[3]), d = t.getContext('2d')!; d.drawImage(dyed, q[0], q[1], q[2], q[3], 0, 0, q[2], q[3]); d.globalCompositeOperation = 'source-in'; d.fillStyle = p.cloth; d.fillRect(0, 0, q[2], q[3]); c.globalCompositeOperation = 'multiply'; c.drawImage(t, ...at); c.globalCompositeOperation = 'source-over'; }
        if (night && lit) e.drawImage(lit, q[0], q[1], q[2], q[3], ...at);
      };
      const y0 = h * 0.24 + 26 * k * p.z, y1 = H - 34 * k * p.z, q = 0.5 * p.z * k, rows = p.big ? 6 : 3; let i = 0;
      for (let row = 0; row < rows; row++) {
        const t = rows > 1 ? row / (rows - 1) : 1, s = q * (0.62 + 0.38 * t), y = y0 + (y1 - y0) * (p.big ? t : 0.45 + 0.55 * t), step = 88 * s;
        if (row === 1) put(p.big ? 'keep' : 'hall', mid + (p.seed % 2 ? 0.17 : -0.19) * (w - l), y + 10 * s, s * (p.big ? 1.12 : 1.05));
        if (row === 2 && p.big) put(p.seed % 3 ? 'guild-lodge' : 'guild-shrine', mid + (p.seed % 2 ? -0.24 : 0.23) * (w - l), y, s);
        for (let x = -step * r(row, 9); x < w + step; x += step * (0.82 + 0.36 * r(i, 1))) { i++; const v = r(i, 2); put(!p.big && v > 0.55 || v > 0.9 ? `tree-${['oak', 'elm', 'pine'][Math.floor(r(i, 3) * 3)]}` : `h${Math.floor(r(i, 4) * 8)}${Math.floor(r(i, 5) * 4)}`, x, y + (r(i, 6) - 0.5) * 9 * k, s * (0.92 + 0.2 * r(i, 7))); }
      }
      if (!night) return;
      const had = blank(cv.width, cv.height); had.getContext('2d')!.drawImage(cv, 0, 0); c.setTransform(1, 0, 0, 1, 0, 0); e.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'multiply'; c.fillStyle = '#46548c'; c.fillRect(0, 0, cv.width, cv.height); c.globalCompositeOperation = 'destination-in'; c.drawImage(had, 0, 0); c.globalCompositeOperation = 'source-over';
      e.globalCompositeOperation = 'source-in'; e.fillStyle = '#ffbe62'; e.fillRect(0, 0, cv.width, cv.height); c.drawImage(lamps, 0, 0);
    });
    return () => { on = false; };
  }, [w, h, l, k, p.foot, p.z, p.what, p.big, p.cloth, p.winter, night, ready]);
  return <canvas class="war-behind" ref={ref} style={`width:${w}px;height:${p.foot}px`} />;
}
/** The wall across the picture, its gate in the middle; it runs on past both sides. */
const WALK = { wall1: 78, wall2: 122, wall3: 126 };
const wallOf = (lv: number) => (lv < 2 ? 'wall1' : lv < 4 ? 'wall2' : 'wall3') as keyof typeof WALK;
function Rampart(p: { floor: Floor; foot: number; q: number; lv: number; cloth: string }) {
  const ref = useRef<HTMLCanvasElement>(null), night = useDark(), ready = useSoldiers(), { w, l, k } = p.floor, H = p.foot + 60 * k;
  useLayoutEffect(() => {
    const cv = ref.current, n = wallOf(p.lv), cut = CUTS.host?.[n]; if (!cv || !ready || !cut) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), c = cv.getContext('2d')!, s = p.q * (cut[6] ?? 1) / 0.3; cv.width = w * dpr; cv.height = H * dpr; c.imageSmoothingQuality = 'high';
    for (const side of [-1, 0, 1]) layPiece(c, n, l + (w - l) / 2 + side * 1388 * p.q, p.foot, s, dpr, p.cloth, night);
  }, [w, l, k, p.foot, p.q, p.lv, p.cloth, night, ready]);
  return <canvas class="war-wall" ref={ref} style={`width:${w}px;height:${H}px`} />;
}

// ---------------------------------------------------------------- spells
type Magic = { kind: 'ward' | 'bless' | 'dread' | 'fire' | 'smite'; side: number };
/** What the casters do before the lines meet, and on which side of the field it is seen. */
function magicIn(text: string, F: Fight, sideOf: (caster: string) => number): Magic[] {
  const out: Magic[] = [], named = (n: string) => F.names.indexOf(n);
  for (const t of text.split(/(?<=\.) /)) {
    let m: RegExpExecArray | null;
    if ((m = /raises a ward over (.+)\.$/.exec(t))) out.push({ kind: 'ward', side: named(m[1]) });
    else if ((m = /blesses the host of (.+)\.$/.exec(t))) out.push({ kind: 'bless', side: named(m[1]) });
    else if ((m = /looses a dread upon (.+)\.$/.exec(t))) out.push({ kind: 'dread', side: named(m[1]) });
    else if ((m = /cold dread goes before (.+)\.$/.exec(t))) out.push({ kind: 'dread', side: 1 - named(m[1]) });
    else if ((m = /^(.+?) calls a firestorm/.exec(t))) out.push({ kind: 'fire', side: 1 - sideOf(m[1]) });
    else if ((m = /^(.+?) smites/.exec(t))) out.push({ kind: 'smite', side: 1 - sideOf(m[1]) });
  }
  return out.filter(x => x.side === 0 || x.side === 1);
}

function sideGlass(g: Game, name: string, fallback: string): [string, number] {
  const f = Object.values(g.forces).find(x => x.name === name);
  if (!f) return [fallback, -1];
  const fa = g.pos[f.pos]?.faction ?? 0; return [fa > 0 ? glassOf(fa) : fallback, f.pos];
}

export function BattleScene(p: { rep: number; i: number; /** Shown as a stop of the month's tour, which has its own way on. */ embedded?: boolean }) {
  const ui = useUI(), { g, P } = ui, r = P.reports[p.rep], night = useDark();
  const all = useMemo(() => fightsIn(r), [r]), F = all[p.i]?.fight;
  const frames = useMemo(() => F ? framesOf(F) : [], [F]);
  // first the dice fall, and then it is seen what they did
  const [at, setAt] = useState(0), [seen, setSeen] = useState(true), [run, setRun] = useState(true), [ref, floor] = useFloor();
  const go = (n: number, play: boolean) => { setAt(n); setSeen(n < at || !frames[n]?.dice.length); setRun(play); };
  useEffect(() => { setAt(0); setSeen(true); setRun(true); }, [p.rep, p.i]);
  useEffect(() => { if (seen) return; const id = setTimeout(() => setSeen(true), 1350); return () => clearTimeout(id); }, [seen, at]);
  useEffect(() => {
    if (!run || !seen || !frames.length) return;
    if (at >= frames.length - 1) { setRun(false); return; }
    const id = setTimeout(() => go(at + 1, true), at === 0 ? 2900 : 1900);
    return () => clearTimeout(id);
  }, [run, at, seen, frames.length]);
  if (!F) return <div class="scene"><div class="scene-empty"><p>The account of this battle is no longer in the report.</p><Btn onClick={() => ui.open({ k: 'map' })}>Back to the map</Btn></div></div>;

  const now = frames[at], f = frames[seen ? at : Math.max(0, at - 1)], U = F.units, met = at > 0 && /^Round|field/.test(now.label), over = at === frames.length - 1, winner = F.atkWon ? 0 : 1;
  const [ga, pa] = sideGlass(g, F.names[0], '#c2262e'), [gd, pd] = sideGlass(g, F.names[1], '#2456cc'), glass = [ga === gd ? '#c2262e' : ga, gd], yours = pa === P.id ? 0 : pd === P.id ? 1 : -1;
  // one's own side stands at the foot of the picture and is seen from behind; a wall is always seen from without
  const near = !F.walls && yours === 1 ? 1 : 0, most = Math.max(1, ...U.map(u => u.n)), per = Math.max(10, Math.ceil(most / 24 / 5) * 5);
  const known = (name: string) => (name ? Object.values(g.chars).find(c => c.name === name) : undefined);
  const place = Object.values(g.forces).find(x => x.type === 'location' && F.title.includes(x.name)), spot = place || Object.values(g.forces).find(x => x.name === F.names[0] || x.name === F.names[1]), hunt = /^The assault on/.test(F.title);

  const posts: Post[] = [], line = floor && (() => {
    const { w, h, l, k, narrow } = floor, mid = l + (w - l) / 2, across = (w - l) / k, wallFoot = h * (narrow ? 0.5 : 0.515);
    const rows = [0, 1].map(s => [true, false].map(front => U.map((u, i) => i).filter(i => U[i].side === s && f.front[i] === front)));
    const size = (ids: number[], wall: boolean) => { const q = ids.map(i => { const u = U[i], full = u.n === 0 ? 1 : Math.max(1, Math.min(24, Math.ceil(u.n / per))), cols = filesFor(full, ids.length, narrow, wall), R = placed({ full, alive: full, up: false, what: u.what, cols }); return { i, full, cols, wide: Math.max(44, R.width) + GAP }; }), sum = q.reduce((n, x) => n + x.wide, 0) || 1; return { q, sum, z: Math.min(narrow ? 1.75 : 1.6, (across - 26) / sum) }; };
    const zs = [0, 1].map(s => size(rows[s][0], !!F.walls && s !== near).z * (s === near ? 1 : 0.86)), zFar = zs[1 - near];
    // the wall is half as tall again as whoever stands on it, and long enough that only one gate is seen
    const q = Math.max(1.5 * 30 * zFar * k / WALK[wallOf(F.walls)], ((w - l) / 2 + 40) / 1388), walk = WALK[wallOf(F.walls)] * q * 0.9;
    const backs = rows[near][1].length > 0, meet = h * 0.535, stand = [h * (backs ? 0.6 : 0.635), h * 0.41], yn = met ? (F.walls ? wallFoot + 26 * k : meet + 15 * k) : stand[0], yf = F.walls ? wallFoot - walk : met ? meet - 13 * k : stand[1];
    for (const s of [0, 1]) rows[s].forEach((ids, back) => {
      const far = s !== near, S = size(ids, !!F.walls && far && !back), z = S.z * (far ? 0.86 : 1) * (back ? (far ? 0.8 : 0.9) : 1); let x = mid - S.sum * z * k / 2;
      for (const c of S.q) { posts[c.i] = { x: x + c.wide * z * k / 2, y: back ? (far ? Math.min(h * 0.325, yf - 60 * k) : h * 0.73) : far ? yf : yn, z, full: c.full, cols: c.cols }; x += c.wide * z * k; }
    });
    // whoever breaks runs for the edge of the picture, away from the enemy
    U.forEach((u, i) => { if (f.back === u.side && f.front[i]) posts[i] = { ...posts[i], y: u.side === near ? stand[0] + h * 0.03 : F.walls ? yf : stand[1] }; });
    U.forEach((u, i) => { if (f.ran[i]) posts[i] = { ...posts[i], y: posts[i].y + (u.side === near ? h * 0.16 : F.walls ? -10 * k : -h * 0.14), z: posts[i].z * (u.side === near ? 1.06 : 0.8) }; });
    const edge = Math.min(across / 2 - 30, Math.max(...rows.map((x, s) => size(x[0], !!F.walls && s !== near).sum * zs[s] / 2), 90));
    return { mid, k, yn, yf, zFar, q, wallFoot, edge: edge * k, meet: F.walls ? wallFoot + 4 * k : meet };
  })();

  const shoots = at > 0 && /missile|Surprise/i.test(now.label), volleys = now.dice.length ? [0, 1].filter(s => now.dice.some(d => d[0] === s)) : [0, 1], magic = at > 0 && /^Before/.test(now.label) ? magicIn(now.text, F, n => { const c = known(n) || known(n.split(' ')[0]); return c ? (c.pos === pa ? 0 : c.pos === pd ? 1 : -1) : yours >= 0 ? 1 - yours : 0; }) : [];
  const company = (u: Unit, i: number) => posts[i] && line && <Company key={`${u.side}-${u.slot}`} g={g} u={u} n={f.n[i]} post={posts[i]} k={line.k} per={per} cloth={glass[u.side]} up={u.side === near} far={u.side !== near} ran={f.ran[i]} back={f.back === u.side} out={f.out[i]} live={run && !over} fight={met && !over && f.front[i] && !f.out[i]} loss={seen && at > 0 ? frames[at - 1].n[i] - f.n[i] : 0} at={at} die={over ? undefined : now.dice.find(d => d[0] === u.side && d[1] === u.slot)?.[2]} wait={i * 45} lead={known(u.leader)} small={!!floor?.narrow} />;
  /** Whoever leads a side, if the house knows the face; otherwise the host itself, or the arms it fights under. */
  const badge = (s: number) => { const c = known(F.cmd[s]) || U.filter(u => u.side === s && u.leader).map(u => known(u.leader)).find(Boolean), h = Object.values(g.forces).find(x => x.name === F.names[s]); return c ? <span class="medal"><Face c={c} g={g} size={56} /></span> : h ? <Medal g={g} f={h} /> : <Shield name={F.names[s]} faction={0} size={56} />; };
  const winter = isWinter(g), sides = [near, 1 - near];
  return (
    <div class="scene battle">
      <div class="scene-stage field" ref={ref} role="img" aria-label={`${F.title}. ${f.text}`}>
        <Field g={g} x={spot?.x ?? 0} y={spot?.y ?? 0} />
        {floor && line && <>
          {(F.walls > 0 || hunt) && <Behind floor={floor} foot={F.walls ? line.wallFoot : line.yf} z={line.zFar} what={F.walls ? 'town' : 'camp'} big={place?.loc ? place.loc.kind === 'castle' || place.loc.kind === 'city' || place.loc.kind === 'town' : F.walls > 1} cloth={glass[1]} winter={winter} seed={place?.id ?? 7} />}
          {U.map((u, i) => u.side !== near && !f.front[i] && company(u, i))}
          {U.map((u, i) => u.side !== near && f.front[i] && company(u, i))}
          {F.walls > 0 && <Rampart floor={floor} foot={line.wallFoot} q={line.q} lv={F.walls} cloth={glass[1]} />}
          {U.map((u, i) => u.side === near && f.front[i] && company(u, i))}
          {U.map((u, i) => u.side === near && !f.front[i] && company(u, i))}
          {magic.map((m, i) => <i key={`${at}m${i}`} class={`magic ${m.kind}`} style={`left:${line.mid}px;top:${(m.side === near ? line.yn + 10 * line.k : line.yf - 26 * line.k)}px;width:${line.edge * 2 + 150 * line.k}px;height:${230 * line.k}px;animation-delay:${i * 0.35}s`} />)}
          <svg class="war-fx" viewBox={`0 0 ${floor.w} ${floor.h}`} aria-hidden="true">
            <defs><radialGradient id="bt-dust"><stop offset="0" stop-color={winter ? '#f2f6fb' : '#d9c39a'} stop-opacity={night ? 0.32 : 0.62} /><stop offset="1" stop-color={winter ? '#dfe7f0' : '#c4aa7c'} stop-opacity="0" /></radialGradient></defs>
            {shoots && Array.from({ length: 34 }, (_, i) => { const s = volleys[i % volleys.length], up = s === near, x0 = line.mid + (hash(i, 1, 4) - 0.5) * 2 * line.edge, x1 = line.mid + (hash(i, 2, 4) - 0.5) * 2 * line.edge, y0 = (up ? line.yn : line.yf) - 24 * line.k, y1 = (up ? line.yf : line.yn) - 8 * line.k; return (
              <g key={`${at}a${i}`} class="arrow" style={`--x0:${x0.toFixed(0)}px;--y0:${y0.toFixed(0)}px;--x1:${x1.toFixed(0)}px;--y1:${y1.toFixed(0)}px;animation-delay:${(hash(i, 3, 4) * 1.1 + (up ? 0 : 0.35)).toFixed(2)}s`}><g class="arc" style={`--rise:${(-(90 + hash(i, 5, 4) * 60) * line.k).toFixed(0)}px`}><path d={`M0,${-9 * line.k} v${18 * line.k}`} stroke={night ? '#e8d3a4' : '#2a1c10'} stroke-width={1.7 * line.k} stroke-linecap="round" /></g></g>); })}
            {met && !over && Array.from({ length: Math.max(3, Math.round(line.edge / (62 * line.k))) }, (_, i, n = Math.max(3, Math.round(line.edge / (62 * line.k)))) => <ellipse key={`${at}d${i}`} class="dust" cx={line.mid + (n > 1 ? i / (n - 1) * 2 - 1 : 0) * line.edge} cy={line.meet + (i % 2 ? 9 : -4) * line.k} rx={96 * line.k} ry={30 * line.k} fill="url(#bt-dust)" style={`animation-delay:${(i % 3) * 0.12}s`} />)}
            {met && !over && !seen && Array.from({ length: 12 }, (_, i) => <path key={`${at}s${i}`} class="spark" d="M0,-9 L1.6,-1.6 L9,0 L1.6,1.6 L0,9 L-1.6,1.6 L-9,0 L-1.6,-1.6 Z" style={`--at:translate(${(line.mid + (hash(i, at, 8) - 0.5) * 2 * line.edge).toFixed(0)}px,${(line.meet - (6 + hash(i, at, 9) * 30) * line.k).toFixed(0)}px) scale(${(line.k * (0.7 + hash(i, at, 7))).toFixed(2)}) rotate(${Math.round(hash(i, at, 5) * 90)}deg);animation-delay:${(hash(i, at, 6) * 1.2).toFixed(2)}s`} />)}
          </svg>
        </>}
        {at === 0 && <h2 class="war-title">{F.title}</h2>}
        {over && <h2 class={`war-title won ${yours >= 0 && yours !== winner ? 'lost' : ''}`}>{yours < 0 ? `${F.names[winner]} holds the field` : yours === winner ? 'The field is yours' : 'The day is lost'}</h2>}
        <div class="tallies">
          {sides.map((s, i) => (
            <div class={`tally ${i ? 'right' : ''} ${over ? (winner === s ? 'won' : 'lost') : ''}`} key={s} title={`${F.names[s]} ${s ? 'defends' : 'attacks'}${yours === s ? ', and it is yours' : ''}. ${f.left[s]} of ${F.n0[s]} still stand.`}>
              {badge(s)}
              <b class="tally-name">{F.names[s]}</b>
              <span class="tally-n"><b>{fmt(f.left[s])}</b>{seen && at > 0 && f.loss[s] > 0 && <em key={at}>−{fmt(f.loss[s])}</em>}</span>
              <span class="tally-bar"><i style={{ width: `${F.n0[s] ? f.left[s] / F.n0[s] * 100 : 0}%`, background: glass[s] }} /></span>
            </div>))}
        </div>
        <div class="ticker">
          <div class="ticker-text"><b>{now.label}</b><span>{!seen ? '' : f.text || (f.loss[0] || f.loss[1] ? 'The lines hold.' : '')}</span></div>
          <div class="ticker-ctl">
            <Btn small disabled={at <= 0} onClick={() => go(at - 1, false)}>Back</Btn>
            <Btn small kind="seal" onClick={() => { if (over) go(0, true); else setRun(!run); }}>{over ? 'Again' : run ? 'Pause' : 'Play'}</Btn>
            <Btn small disabled={over} onClick={() => go(at + 1, false)}>Next</Btn>
          </div>
          <div class="ticker-bar"><span style={{ width: `${at / Math.max(1, frames.length - 1) * 100}%` }} /></div>
        </div>
      </div>
      <Plaque label="The account">
        <div class="plaque-head"><Icon name="sword" size={38} tone="ruby" /><div><h3>{F.title}</h3><span class="muted">{r?.date}</span></div></div>
        {over && <div class={`note ${yours >= 0 && yours !== winner ? 'warn' : ''}`}><b>{F.names[winner]} holds the field.</b>{yours >= 0 ? (yours === winner ? ' The day is yours.' : ' The day is lost.') : ''}</div>}
        <ol class="rounds">
          {frames.map((x, i) => (
            <li key={i} class={i === at ? 'on' : i < at ? 'past' : ''}><button type="button" onClick={() => go(i, false)}><b>{x.label}</b>{i > 0 && (x.loss[0] > 0 || x.loss[1] > 0) && <span>{F.names[0]} −{x.loss[0]} · {F.names[1]} −{x.loss[1]}</span>}</button></li>))}
        </ol>
        <h4>The line-up</h4>
        <div class="lineup" title={`Each figure stands for about ${per} soldiers`}>{[0, 1].map(s => <div key={s}><b>{F.names[s]}</b>{U.filter(u => u.side === s).map(u => <span key={u.slot}><i>{u.slot}</i>{u.n ? `${u.n} ${u.what}` : u.what}{u.leader && u.n ? `, led by ${u.leader}` : ''}</span>)}</div>)}</div>
        {all.length > 1 && !p.embedded && <div class="actions wrap">{all.map((x, i) => i !== p.i && <Btn small key={i} onClick={() => ui.open({ k: 'battle', rep: p.rep, i })}>{x.fight.title}</Btn>)}</div>}
      </Plaque>
    </div>
  );
}
