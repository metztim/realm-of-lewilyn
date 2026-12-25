import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { fmt, isWinter, type Character, type Game } from '../engine';
import { Btn, useUI } from './ctx';
import { Shield, glassOf } from './art';
import { BeastMedal, Medal } from './Medal';
import { Face } from './paint';
import { Die } from './Die';
import { Icon } from './Act';
import { Plaque } from './Parts';
import { useDark } from './theme';
import { hash } from './hash';
import { covered } from './frame';
import { CUTS, blank, picture, relit } from './pictures';
import { Field, alone, cutOf, heroOf, isBeast, kindOf, layPiece, placed, useSoldiers } from './troops';
import { fightsIn, type Fight, type Unit } from './fights';
export { fightsIn, type Fight };

// A battle from the report, played back on the land where it was fought. The clerks write down the line-up, what each
// company threw in each round, what the round cost, and which companies broke; the picture is made of those lines and of
// nothing else. The land is one painted view, each company is a small picture of its own that is only pushed about, and
// nothing moves once the field is won. Hosts stand in ranks, one figure for so many men. A party that goes against
// monsters is seen from nearer by: every hero and every creature is a miniature, and whoever falls is knocked over.

interface Frame { n: number[]; out: boolean[]; ran: boolean[]; /** Which side has turned and gone back, in good order. */ back?: number; front: boolean[]; label: string; text: string; loss: [number, number]; left: [number, number]; dice: [number, number, number][]; /** How whole each leader is, in quarters; four where the report does not say. */ hp: number[]; /** What is left in a few great beasts on either side, between 0 and 1. */ vim: [number?, number?] }
function framesOf(F: Fight): Frame[] {
  const U = F.units, at = (sd: number, slot: number) => U.findIndex(u => u.side === sd && u.slot === slot), first: Frame = { n: U.map(u => u.n), out: U.map(() => false), ran: U.map(() => false), front: U.map(u => u.slot <= 5), label: 'The lines form', text: F.intro, loss: [0, 0], left: [F.n0[0], F.n0[1]], dice: [], hp: U.map(() => 4), vim: [] };
  const frames = [first], mark = (f: Frame, hearts: [number, number, number][]) => { for (const [sd, slot, n] of hearts) { const i = at(sd, slot); if (i >= 0) f.hp[i] = n; } };
  mark(first, F.hearts);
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
    const p = frames[frames.length - 1], f: Frame = { n: [...p.n], out: [...p.out], ran: [...p.ran], front: [...p.front], label: s.label, text: s.text, loss: [...s.loss], left: [Math.max(0, p.left[0] - s.loss[0]), Math.max(0, p.left[1] - s.loss[1])], dice: s.dice, hp: [...p.hp], vim: [...p.vim] };
    mark(f, s.hearts); for (const [sd, n] of s.vigour) f.vim[sd] = n / 100;
    for (const [sd, slot] of s.up) { const i = at(sd, slot); if (i >= 0) f.front[i] = true; }
    spread(f, 0, s.loss[0]); spread(f, 1, s.loss[1]);
    for (const [sd, slot] of s.gone) { const i = at(sd, slot); if (i >= 0) { f.loss[sd] += f.n[i]; f.left[sd] = Math.max(0, f.left[sd] - f.n[i]); f.n[i] = 0; f.out[i] = true; if (!U[i].n) f.hp[i] = 0; } }
    for (const [sd, slot] of s.ran) { const i = at(sd, slot); if (i >= 0) { f.out[i] = true; f.ran[i] = true; if (!U[i].n) f.hp[i] = Math.min(1, f.hp[i]); } }
    frames.push(f);
  }
  const p = frames[frames.length - 1], last: Frame = { n: [...p.n], out: [...p.out], ran: [...p.ran], front: [...p.front], label: 'The field is held', text: F.end, loss: [Math.max(0, p.left[0] - F.left[0]), Math.max(0, p.left[1] - F.left[1])], left: [F.left[0], F.left[1]], dice: [], hp: [...p.hp], vim: F.left.map((n, i) => (n || p.vim[i] === undefined ? p.vim[i] : 0)) as Frame['vim'] };
  spread(last, 0, last.loss[0]); spread(last, 1, last.loss[1]);
  // whoever is left of the beaten side runs with the others, unless it went in good order
  if (/good order|neither side/.test(F.end)) last.back = F.atkWon ? 1 : 0; else U.forEach((u, i) => { if (u.side === (F.atkWon ? 1 : 0) && !last.out[i]) { last.out[i] = true; last.ran[i] = last.n[i] > 0 || u.n === 0; } });
  frames.push(last);
  return frames;
}

// ---------------------------------------------------------------- the measure of the field
/** What the window leaves free, and how many dots go to a step: a soldier is thirty steps tall, and at least 720 steps lie between the sides of the picture. */
interface Floor { w: number; h: number; l: number; t: number; b: number; k: number; narrow: boolean }
function useFloor() {
  const ref = useRef<HTMLDivElement>(null), [floor, set] = useState<Floor | null>(null);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const look = () => { const w = el.clientWidth, h = el.clientHeight, { l, t, b } = covered(el); if (w && h) set(o => o && o.w === w && o.h === h && o.l === l && o.t === t && o.b === b ? o : { w, h, l, t, b, k: Math.min((w - l) / 720, h / 640), narrow: w < 600 }); };
    look(); const ro = new ResizeObserver(look); ro.observe(el); return () => ro.disconnect();
  }, []);
  return [ref, floor] as const;
}

/** One company's place on the field: its middle, the size its soldiers have there, and how they are drawn up. */
interface Post { x: number; y: number; z: number; full: number; cols: number }
const GAP = 24;
/** Ranks a company in as many files as its neighbours leave room for. On a wall it stands two deep, and creatures come on in a pack, three deep at most. */
const filesFor = (full: number, beside: number, narrow: boolean, wall: boolean, pack: boolean) => (pack ? (full < 5 ? full : Math.ceil(full / (full < 15 ? 2 : 3))) : Math.min(full, wall ? Math.max(4, Math.ceil(full / 2)) : Math.max(Math.min(4, full), Math.min(beside <= 1 ? 12 : beside === 2 ? 9 : narrow ? 4 : beside === 3 ? 7 : 6, Math.round(Math.sqrt(full * 3.4))))));
/** How a company stands, or whoever fights without one. */
const drawnUp = (g: Game, u: Unit, who: Character | undefined, full: number, alive: number, up: boolean, cols: number) => (u.n ? placed({ full, alive, up, what: u.what, cols }) : alone(g, who, up, !alive, u.slot));

// ---------------------------------------------------------------- a company
const STATE = ['out of the fight', 'badly hurt', 'hurt', 'scratched', 'unhurt'];
/** Three strokes across whoever has just been hurt. */
const Claw = (p: { size: number }) => <svg class="claw" viewBox="-20 -20 40 40" style={`width:${p.size}px;height:${p.size}px`} aria-hidden="true"><path d="M-3,-17 Q-5,-2 -15,11 Q-7,-3 -3,-17 Z" /><path d="M6,-19 Q5,1 -7,17 Q3,0 6,-19 Z" /><path d="M15,-15 Q14,1 4,15 Q12,0 15,-15 Z" /></svg>;
/** One company: its soldiers in ranks and the fallen where they stood, on two small pictures that shift against one another while they fight. Or one hero, who needs only one. */
function Company(p: { g: Game; u: Unit; who?: Character; n: number; hp: number; hurt: boolean; post: Post; k: number; per: number; cloth: string; up: boolean; ran: boolean; back: boolean; out: boolean; fight: boolean; live: boolean; loss: number; at: number; die?: number; wait: number; far: boolean; small: boolean }) {
  const { u, who, post: { x, y, z, full, cols } } = p, night = useDark() && 'torch', ready = useSoldiers(), fine = useSoldiers('mini'), a = useRef<HTMLCanvasElement>(null), b = useRef<HTMLCanvasElement>(null), k = p.k * z;
  const alive = u.n === 0 ? (p.out && !p.ran ? 0 : 1) : p.n > 0 ? Math.max(1, Math.min(full, Math.ceil(p.n / p.per))) : 0, up = p.ran || p.back ? !p.up : p.up;
  const R = useMemo(() => drawnUp(p.g, u, who, full, alive, p.up, cols), [u, who, full, alive, p.up, cols]), deep = (R.rows - 1) * R.RH, flag = u.n > 0 && !!u.leader && !p.out, chief = flag && who ? heroOf(p.g, who, up) : '', one = R.figs.length < 2 && !chief;
  const [ol, ot, or, ob] = R.out, L = R.width / 2 + Math.max(34, ol, ot * 0.9), W = L + R.width / 2 + Math.max(84, or, ot), T = Math.max(R.tall + (chief ? 34 : 26), ot + 6) + (p.up ? 0 : deep), H = T + (p.up ? deep : 0) + Math.max(chief ? 34 : 22, ob + 5);
  useLayoutEffect(() => {
    const dpr = Math.min(2, window.devicePixelRatio || 1), dots = k * dpr;
    [a.current, b.current].forEach((cv, layer) => {
      if (!cv) return; cv.width = Math.max(1, Math.round(W * dots)); cv.height = Math.max(1, Math.round(H * dots)); if (!ready && !fine) return;
      const c = cv.getContext('2d')!; c.imageSmoothingQuality = 'high'; c.translate(L * dots, T * dots);
      if (!layer && flag) layPiece(c, 'standard', -R.width / 2 - 8, p.up ? 3 : -3, 0.74, dots, p.cloth, night);
      // whoever leads a company stands before its first rank
      if (chief && p.up && !layer) layPiece(c, chief, 0, -R.RH - 4, 1.14, dots, p.cloth, night);
      for (const q of R.figs) {
        if (!one && (q.dead ? layer : q.k % 2 !== layer)) continue;
        const about = up !== p.up && !q.dead ? q.n.replace(/-[bf]$/, up ? '-b' : '-f') : q.n; layPiece(c, cutOf(about) ? about : q.n, q.x, q.y, q.s, dots, p.cloth, night, q.wide, q.dead && q.n !== 'fallen' ? (q.i % 2 ? -1 : 1) : 0);
      }
      if (chief && !p.up && layer) layPiece(c, chief, 0, R.RH + 2, 1.14, dots, p.cloth, night);
    });
  }, [R, k, p.cloth, night, ready, fine, flag, chief, up]);
  const box = `left:${-L * k}px;top:${-T * k}px;width:${W * k}px;height:${H * k}px`, size = p.small ? 28 : 42;
  return (
    <div class={`co ${p.far ? 'far' : 'near'} ${p.ran ? 'ran' : ''} ${p.live ? 'live' : ''} ${p.fight ? 'fight' : ''}`} style={`transform:translate(${x}px,${y}px)`}>
      <div class="co-in" style={`--wide:${(R.width + 40) * k}px;--deep:${deep * k}px`}><canvas ref={a} style={box} />{!one && <canvas ref={b} style={box} />}</div>
      {p.hurt && <span class="co-hurt" key={`h${p.at}`} style={`top:${-(chief ? (p.up ? R.RH + 18 : 14 - R.RH) : 15) * k}px`}><Claw size={34 * k} /></span>}
      {!p.out && <div class="co-tag" style={p.up ? `top:${(deep + 9) * k + 7}px` : `top:${-(deep + R.tall + 5) * k}px`}>
        {who && <span class={`whole w${p.hp}`} title={`${who.name}, ${STATE[p.hp]}`}><Face c={who} g={p.g} size={size} title={who.name} /></span>}
        {p.n > 1 && <b>{fmt(p.n)}</b>}
        {p.die !== undefined && <Die key={p.at} n={p.die} size={p.small ? 32 : 44} wait={p.wait} cloth={p.cloth} title={`The luck of the round: ${p.die} on a die of twenty. It moves ${u.n ? 'a company’s' : 'a fighter’s'} blows by up to 15 in the hundred, for better or worse.`} />}
        {p.loss > 0 && <em key={`l${p.at}`}>−{fmt(p.loss)}</em>}
      </div>}
    </div>
  );
}

// ---------------------------------------------------------------- what stands behind the lines
/** Where each kind of creature lives, as far as the house has seen it. Outlaws have their tents. */
const DEN: Record<string, string> = { wolf: 'cave', bear: 'cave', spider: 'web', harpy: 'nest', wyvern: 'nest', serpent: 'pool', troll: 'pool', wight: 'barrow', revenant: 'chapel', wraith: 'chapel', ogre: 'hold', giant: 'hold', drake: 'hoard' };
/** The town behind its wall, or the camp or the den of whoever is being hunted down, laid once on a canvas. */
function Behind(p: { floor: Floor; foot: number; z: number; what: string; big: boolean; cloth: string; winter: boolean; seed: number }) {
  const ref = useRef<HTMLCanvasElement>(null), night = useDark(), ready = useSoldiers(), { w, h, l, k } = p.floor, mid = l + (w - l) / 2;
  useEffect(() => {
    const cv = ref.current; if (!cv || !ready) return; let on = true;
    const dpr = Math.min(2, window.devicePixelRatio || 1), season = p.winter ? 'winter' : 'summer', H = p.foot;
    const den = CUTS.den?.[`den-${p.what}`];
    if (den) {
      void picture(`den-${p.what}`).then(im => {
        if (!on || !im) return; const s = 0.3 * p.z * k * dpr / (den[6] ?? 1), low = Math.ceil((den[3] - den[5]) * s); cv.width = w * dpr; cv.height = H * dpr + low; cv.style.height = `${H + low / dpr}px`; const c = cv.getContext('2d')!, at = [mid * dpr - den[4] * s, H * dpr - den[5] * s, den[2] * s, den[3] * s] as const; c.imageSmoothingQuality = 'high'; c.drawImage(im, ...at);
        if (night) relit(c, [0.49, 0.48, 0.6]);
      });
      return () => { on = false; };
    }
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
      c.setTransform(1, 0, 0, 1, 0, 0); e.setTransform(1, 0, 0, 1, 0, 0); relit(c, [0.275, 0.33, 0.55]);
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

/** What stands for the colours of those who have none. */
const WILD = '#6a4a86';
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
  const of = (s: number) => U.map((u, i) => i).filter(i => U[i].side === s), wild = [0, 1].map(s => of(s).length > 0 && of(s).every(i => isBeast(U[i].what)));
  const [ga, pa] = sideGlass(g, F.names[0], '#c2262e'), [gd, pd] = sideGlass(g, F.names[1], '#2456cc'), yours = pa === P.id ? 0 : pd === P.id ? 1 : -1;
  // creatures fight under no colours; and where both sides wear the same, the player's own keeps its cloth
  const glass = [wild[0] ? WILD : ga, wild[1] ? WILD : gd]; if (glass[0] === glass[1]) glass[yours === 0 ? 1 : 0] = glass[0] === '#c2262e' ? '#2456cc' : '#c2262e';
  // one's own side stands at the foot of the picture and is seen from behind; a wall is always seen from without
  const near = !F.walls && yours === 1 ? 1 : 0, most = Math.max(1, ...U.filter(u => !isBeast(u.what)).map(u => u.n)), per = most <= 24 ? 1 : most <= 48 ? 2 : Math.ceil(most / 24 / 5) * 5, perOf = (u: Unit) => (isBeast(u.what) ? Math.max(1, Math.ceil(u.n / 16)) : per);
  // a party without soldiers, or two small bands, are seen from nearer by, each fighter for themself
  const party = [0, 1].map(s => !F.n0[s]), close = !F.walls && (party[0] || party[1] || U.every(u => u.n <= 24));
  const known = (name: string) => (name ? Object.values(g.chars).find(c => c.name === name) : undefined);
  const place = Object.values(g.forces).find(x => x.type === 'location' && F.title.includes(x.name)), spot = place || Object.values(g.forces).find(x => x.name === F.names[0] || x.name === F.names[1]), hunt = /^The assault on/.test(F.title), kind = kindOf(U.find(u => u.side === 1 && u.n)?.what || '');

  const posts: Post[] = [], line = floor && (() => {
    const { w, h, l, t, b, k, narrow } = floor, mid = l + (w - l) / 2, across = (w - l) / k, floorOf = h - b - (narrow ? 74 : 78), wallFoot = h * (narrow ? 0.5 : 0.515), far = 1 - near, sky = t + (narrow ? 66 : 92);
    const rows = [0, 1].map(s => [true, false].map(front => U.map((u, i) => i).filter(i => U[i].side === s && f.front[i] === front)));
    const size = (ids: number[], s: number) => {
      const wall = !!F.walls && s === far, q = ids.map(i => { const u = U[i], full = u.n === 0 ? 1 : Math.max(1, Math.min(24, Math.ceil(u.n / perOf(u)))), cols = filesFor(full, ids.length, narrow, wall, isBeast(u.what)), R = drawnUp(g, u, known(u.leader), full, full, s === near, cols), deep = (R.rows - 1) * R.RH; return { i, full, cols, deep, tall: R.tall + deep, wide: close ? Math.max(24, R.width) + 6 : Math.max(44, R.width) + GAP }; }), sum = q.reduce((n, x) => n + x.wide, 0) || 1;
      return { q, sum, tall: Math.max(30, ...q.map(x => x.tall)), deep: Math.max(0, ...q.map(x => x.deep)), z: Math.min(close ? h * 0.0047 / k : narrow ? 1.75 : 1.6, (across - 26) / sum) };
    };
    const S = [0, 1].map(s => size(rows[s][0], s)), ZF = 0.86;
    // from nearer by both sides are drawn to one measure, and the tallest of the others has to fit under the sky
    const z = Math.min(S[near].z, S[far].z / ZF, Math.max(0.5, (h * 0.53 - sky) / (S[far].tall * k) / ZF)), zs = [0, 1].map(s => (close ? z : S[s].z) * (s === near ? 1 : ZF)), zNear = zs[near], zFar = zs[far];
    // the wall is half as tall again as whoever stands on it, and long enough that only one gate is seen
    const q = Math.max(1.5 * 30 * zFar * k / WALK[wallOf(F.walls)], ((w - l) / 2 + 40) / 1388), walk = WALK[wallOf(F.walls)] * q * 0.9;
    const backs = rows[near][1].length > 0, meet = h * 0.535, high = close ? Math.min(h * 0.53, Math.max(h * 0.41, sky + S[far].tall * zFar * k)) : h * 0.41, clash = Math.max(h * 0.455, high + 6 * k), joined = clash + 23 * zNear * k;
    const stand = [close ? Math.max(h * (backs ? 0.57 : 0.625), joined + (backs ? 12 : 30) * k) : h * (backs ? 0.575 : 0.635), high], yn = met ? (F.walls ? wallFoot + 26 * k : close ? joined : meet + 15 * k) : stand[0], yf = F.walls ? wallFoot - walk : met ? (close ? clash : meet - 13 * k) : stand[1];
    for (const s of [0, 1]) rows[s].forEach((ids, back) => {
      const away = s !== near, T = back ? size(ids, s) : S[s], z = back ? Math.min(zs[s], T.z) * (away ? 0.86 : 1) : zs[s]; let x = mid - T.sum * z * k / 2;
      // the reserve of one's own side stands clear of the tags of those in front
      const y = !back ? (away ? yf : yn) : away ? Math.min(h * 0.325, yf - (S[far].deep + 26) * zFar * k) : Math.min(floorOf - (T.deep + 9) * z * k - 42, yn + (S[near].deep + 13) * zNear * k + 46 + 30 * z * k);
      // and at close quarters it looks out between them
      const gap = close && back && !away && ids.length % 2 === rows[s][0].length % 2 ? S[near].sum / rows[s][0].length * zNear * k / 2 : 0;
      T.q.forEach((c, j) => { posts[c.i] = { x: x + gap + c.wide * z * k / 2, y: y + (close && T.q.length > 2 && !U[c.i].n ? (j % 2 ? 4 : -4) * z * k : 0), z, full: c.full, cols: c.cols }; x += c.wide * z * k; });
    });
    // whoever breaks runs for the edge of the picture, away from the enemy
    U.forEach((u, i) => { if (f.back === u.side && f.front[i]) posts[i] = { ...posts[i], y: u.side === near ? stand[0] + h * 0.03 : F.walls ? yf : stand[1] }; });
    U.forEach((u, i) => { if (f.ran[i]) posts[i] = { ...posts[i], y: posts[i].y + (u.side === near ? h * 0.16 : F.walls ? -10 * k : -h * 0.14), z: posts[i].z * (u.side === near ? 1.06 : 0.8) }; });
    const edge = Math.min(across / 2 - 30, Math.max(...S.map((x, s) => x.sum * zs[s] / 2), 90));
    return { mid, k, yn, yf, zFar, tight: backs || S[near].sum / rows[near][0].length * zNear * k < 104, q, wallFoot, u: close ? zNear * k * 0.5 : k, back: stand[1] - (S[far].deep + 10) * zFar * k, edge: edge * k, meet: F.walls ? wallFoot + 4 * k : close ? clash + 4 * zNear * k : meet };
  })();

  const shoots = at > 0 && /missile|Surprise/i.test(now.label), volleys = now.dice.length ? [0, 1].filter(s => now.dice.some(d => d[0] === s)) : [0, 1], magic = at > 0 && /^Before/.test(now.label) ? magicIn(now.text, F, n => { const c = known(n) || known(n.split(' ')[0]); return c ? (c.pos === pa ? 0 : c.pos === pd ? 1 : -1) : yours >= 0 ? 1 - yours : 0; }) : [];
  const company = (u: Unit, i: number) => posts[i] && line && <Company key={`${u.side}-${u.slot}`} g={g} u={u} who={known(u.leader)} n={f.n[i]} hp={f.hp[i]} hurt={seen && at > 0 && f.hp[i] < frames[at - 1].hp[i]} post={posts[i]} k={line.k} per={perOf(u)} cloth={glass[u.side]} up={u.side === near} far={u.side !== near} ran={f.ran[i]} back={f.back === u.side} out={f.out[i]} live={run && !over} fight={met && !over && f.front[i] && !f.out[i]} loss={seen && at > 0 ? frames[at - 1].n[i] - f.n[i] : 0} at={at} die={over ? undefined : now.dice.find(d => d[0] === u.side && d[1] === u.slot)?.[2]} wait={i * 45} small={!!floor?.narrow || (close && line.tight)} />;
  /** Whoever leads a side, if the house knows the face; or the creature it went to meet; otherwise the host itself, or the arms it fights under. */
  const badge = (s: number) => {
    const c = known(F.cmd[s]) || of(s).map(i => known(U[i].leader)).find(Boolean), h = Object.values(g.forces).find(x => x.name === F.names[s]), beast = U.find(u => u.side === s && isBeast(u.what));
    return c ? <span class="medal"><Face c={c} g={g} size={56} /></span> : beast ? <BeastMedal g={g} x={spot?.x ?? 0} y={spot?.y ?? 0} kind={kindOf(beast.what)} /> : h ? <Medal g={g} f={h} /> : <Shield name={F.names[s]} faction={0} size={56} />;
  };
  // a party is counted by heads, and each of them has a share of the bar
  const heads = (s: number) => of(s).filter(i => !U[i].n), upright = (s: number, x: Frame) => (party[s] ? heads(s).filter(i => !x.out[i]).length : x.left[s]), began = (s: number) => (party[s] ? heads(s).length : F.n0[s]);
  const winter = isWinter(g), sides = [near, 1 - near];
  // the ground is stirred where the lines meet: over the feet of both, or behind a party that is seen from nearer by
  const dust = line && met && !over && Array.from({ length: Math.max(3, Math.round(line.edge / (62 * line.k))) }, (_, i, n = Math.max(3, Math.round(line.edge / (62 * line.k)))) => <ellipse key={`${at}d${i}`} class="dust" cx={line.mid + (n > 1 ? i / (n - 1) * 2 - 1 : 0) * line.edge} cy={line.meet + (i % 2 ? 9 : -4) * line.k} rx={96 * line.k} ry={(close ? 22 : 30) * line.k} fill="url(#bt-dust)" style={`animation-delay:${(i % 3) * 0.12}s`} />);
  return (
    <div class="scene battle">
      <div class="scene-stage field" ref={ref} role="img" aria-label={`${F.title}. ${f.text}`}>
        <Field g={g} x={spot?.x ?? 0} y={spot?.y ?? 0} />
        {floor && line && <>
          {(F.walls > 0 || hunt) && <Behind floor={floor} foot={F.walls ? line.wallFoot : line.back} z={line.zFar * (F.walls ? 1 : DEN[kind] ? (close ? 0.62 : 0.8) : close ? 0.5 : 1)} what={F.walls ? 'town' : DEN[kind] || 'camp'} big={place?.loc ? place.loc.kind === 'castle' || place.loc.kind === 'city' || place.loc.kind === 'town' : F.walls > 1} cloth={glass[1]} winter={winter} seed={place?.id ?? 7} />}
          {U.map((u, i) => u.side !== near && !f.front[i] && company(u, i))}
          {U.map((u, i) => u.side !== near && f.front[i] && company(u, i))}
          {F.walls > 0 && <Rampart floor={floor} foot={line.wallFoot} q={line.q} lv={F.walls} cloth={glass[1]} />}
          {close && <svg class="war-fx" viewBox={`0 0 ${floor.w} ${floor.h}`} aria-hidden="true">{dust}</svg>}
          {U.map((u, i) => u.side === near && f.front[i] && company(u, i))}
          {U.map((u, i) => u.side === near && !f.front[i] && company(u, i))}
          {magic.map((m, i) => <i key={`${at}m${i}`} class={`magic ${m.kind}`} style={`left:${line.mid}px;top:${(m.side === near ? line.yn + 10 * line.k : line.yf - 26 * line.k)}px;width:${line.edge * 2 + 150 * line.k}px;height:${(close ? 330 : 230) * line.k}px;animation-delay:${i * 0.35}s`} />)}
          <svg class="war-fx" viewBox={`0 0 ${floor.w} ${floor.h}`} aria-hidden="true">
            <defs><radialGradient id="bt-dust"><stop offset="0" stop-color={winter ? '#f2f6fb' : '#d9c39a'} stop-opacity={night ? 0.32 : 0.62} /><stop offset="1" stop-color={winter ? '#dfe7f0' : '#c4aa7c'} stop-opacity="0" /></radialGradient></defs>
            {shoots && Array.from({ length: 34 }, (_, i) => { const s = volleys[i % volleys.length], up = s === near, x0 = line.mid + (hash(i, 1, 4) - 0.5) * 2 * line.edge, x1 = line.mid + (hash(i, 2, 4) - 0.5) * 2 * line.edge, y0 = (up ? line.yn : line.yf) - 24 * line.k, y1 = (up ? line.yf : line.yn) - 8 * line.k; return (
              <g key={`${at}a${i}`} class="arrow" style={`--x0:${x0.toFixed(0)}px;--y0:${y0.toFixed(0)}px;--x1:${x1.toFixed(0)}px;--y1:${y1.toFixed(0)}px;animation-delay:${(hash(i, 3, 4) * 1.1 + (up ? 0 : 0.35)).toFixed(2)}s`}><g class="arc" style={`--rise:${(-(90 + hash(i, 5, 4) * 60) * line.k).toFixed(0)}px`}><path d={`M0,${-9 * line.k} v${18 * line.k}`} stroke={night ? '#e8d3a4' : '#2a1c10'} stroke-width={1.25 * line.k} stroke-linecap="round" /></g></g>); })}
            {!close && dust}
            {met && !over && !seen && Array.from({ length: 12 }, (_, i) => <path key={`${at}s${i}`} class="spark" d="M0,-9 L1.6,-1.6 L9,0 L1.6,1.6 L0,9 L-1.6,1.6 L-9,0 L-1.6,-1.6 Z" style={`--at:translate(${(line.mid + (hash(i, at, 8) - 0.5) * 2 * line.edge).toFixed(0)}px,${(line.meet - (6 + hash(i, at, 9) * 30) * line.u).toFixed(0)}px) scale(${(line.u * (0.7 + hash(i, at, 7))).toFixed(2)}) rotate(${Math.round(hash(i, at, 5) * 90)}deg);animation-delay:${(hash(i, at, 6) * 1.2).toFixed(2)}s`} />)}
          </svg>
        </>}
        {at === 0 && <h2 class="war-title">{F.title}</h2>}
        {over && <h2 class={`war-title won ${yours >= 0 && yours !== winner ? 'lost' : ''}`}>{yours < 0 ? `${F.names[winner]} holds the field` : yours === winner ? 'The field is yours' : 'The day is lost'}</h2>}
        <div class="tallies">
          {sides.map((s, i) => { const lost = seen && at > 0 ? upright(s, frames[at - 1]) - upright(s, f) : 0; return (
            <div class={`tally ${i ? 'right' : ''} ${over ? (winner === s ? 'won' : 'lost') : ''}`} key={s} title={`${F.names[s]} ${s ? 'defends' : 'attacks'}${yours === s ? ', and it is yours' : ''}. ${upright(s, f)} of ${began(s)} still stand.`}>
              {badge(s)}
              <b class="tally-name">{F.names[s]}</b>
              <span class="tally-n"><b>{fmt(upright(s, f))}</b>{lost > 0 && <em key={at}>−{fmt(lost)}</em>}</span>
              {party[s] ? <span class="tally-bar parts">{heads(s).map(i => <span key={i}><i class={`w${f.hp[i]}`} style={{ width: `${f.out[i] ? 0 : Math.max(1, f.hp[i]) * 25}%` }} /></span>)}</span>
                : <span class="tally-bar"><i style={{ width: `${(f.vim[s] ?? (F.n0[s] ? f.left[s] / F.n0[s] : 0)) * 100}%`, background: glass[s] }} /></span>}
            </div>); })}
        </div>
        <div class="ticker">
          {seen && at > 0 && f.text && <p key={at} class="ticker-text">{f.text}</p>}
          <div class="ticker-in">
            <button type="button" class="brassbtn" onClick={() => { if (over) go(0, true); else setRun(!run); }} aria-label={over ? 'Play it again' : run ? 'Pause' : 'Play'} title={over ? 'Play it again' : run ? 'Pause' : 'Play'}><svg viewBox="-12 -12 24 24" aria-hidden="true"><path d={over ? 'M7,-4 A8,8 0 1 0 8,2 M8,-9 V-3.500 H2.500' : run ? 'M-4,-7 V7 M4,-7 V7' : 'M-5,-8 L8,0 L-5,8 Z'} class={over || run ? 'line' : ''} /></svg></button>
            <ol class="beads">{frames.map((x, i) => <li key={i}><button type="button" class={i === at ? 'on' : i < at ? 'past' : ''} onClick={() => go(i, false)} title={x.label} aria-label={x.label} aria-current={i === at} /></li>)}</ol>
            <b class="ticker-name">{now.label}</b>
          </div>
        </div>
      </div>
      <Plaque label="The account" shut>
        <div class="plaque-head"><Icon name="sword" size={38} tone="ruby" /><div><h3>{F.title}</h3><span class="muted">{r?.date}</span></div></div>
        {over && <div class={`note ${yours >= 0 && yours !== winner ? 'warn' : ''}`}><b>{F.names[winner]} holds the field.</b>{yours >= 0 ? (yours === winner ? ' The day is yours.' : ' The day is lost.') : ''}</div>}
        <ol class="rounds">
          {frames.map((x, i) => (
            <li key={i} class={i === at ? 'on' : i < at ? 'past' : ''}><button type="button" onClick={() => go(i, false)}><b>{x.label}</b>{i > 0 && (x.loss[0] > 0 || x.loss[1] > 0) && <span>{F.names[0]} −{x.loss[0]} · {F.names[1]} −{x.loss[1]}</span>}{x.text && <span class="told">{x.text}</span>}</button></li>))}
        </ol>
        <h4>The line-up</h4>
        <div class="lineup" title={per > 1 ? `Each figure stands for about ${per} soldiers` : undefined}>{[0, 1].map(s => <div key={s}><b>{F.names[s]}</b>{U.filter(u => u.side === s).map(u => <span key={u.slot}><i>{u.slot}</i>{u.n ? `${u.n} ${u.what}` : u.what}{u.leader && u.n ? `, led by ${u.leader}` : ''}</span>)}</div>)}</div>
        {all.length > 1 && !p.embedded && <div class="actions wrap">{all.map((x, i) => i !== p.i && <Btn small key={i} onClick={() => ui.open({ k: 'battle', rep: p.rep, i })}>{x.fight.title}</Btn>)}</div>}
      </Plaque>
    </div>
  );
}
