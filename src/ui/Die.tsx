import { useEffect, useRef } from 'preact/hooks';
import { needOf } from '../engine';
import { Icon } from './Act';

// The twenty-sided die. The engine has thrown it already, when the month was carried out; here it is thrown once more
// where everyone can see it, and comes to rest on the number it fell on then. It is drawn on a small canvas, and only
// while it rolls: a die at rest costs nothing.

type V3 = [number, number, number];
const PHI = (1 + Math.sqrt(5)) / 2, LEN = Math.hypot(1, PHI);
const CORNERS: V3[] = ([[-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0], [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI], [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]] as V3[]).map(v => v.map(x => x / LEN) as V3);
const SIDES = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, middle = (s: number[]): V3 => { const [a, b, c] = s.map(i => CORNERS[i]); return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]; };
/** The number on each side, laid out as on a real die: two sides across from one another make twenty-one. */
const NUMBERS = (() => {
  const out: number[] = [], order = [20, 8, 14, 2, 17, 5, 11, 18, 15, 9]; let k = 0;
  SIDES.forEach((s, i) => { if (out[i]) return; const n = middle(s), j = SIDES.findIndex(t => dot(unit(middle(t)), unit(n)) < -0.99); out[i] = order[k++]; out[j] = 21 - out[i]; });
  return out;
})();
type M3 = [V3, V3, V3];
const turn = (m: M3, v: V3): V3 => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
const times = (a: M3, b: M3): M3 => { const col = (i: number): V3 => [b[0][i], b[1][i], b[2][i]]; return a.map(r => [dot(r, col(0)), dot(r, col(1)), dot(r, col(2))] as V3) as M3; };
const about = (axis: V3, t: number): M3 => { const [x, y, z] = unit(axis), c = Math.cos(t), s = Math.sin(t), k = 1 - c; return [[c + x * x * k, x * y * k - z * s, x * z * k + y * s], [y * x * k + z * s, c + y * y * k, y * z * k - x * s], [z * x * k - y * s, z * y * k + x * s, c + z * z * k]]; };
/** The frame of a side: right, up and out, with its first corner at the top. */
const frameOf = (i: number): M3 => { const s = SIDES[i], out = unit(middle(s)), m = middle(s), a = CORNERS[s[0]], up = unit([a[0] - m[0], a[1] - m[1], a[2] - m[2]]); return [cross(up, out), up, out]; };

const LIGHT = unit([-0.45, 0.75, 0.7]);
const RED: V3 = [172, 34, 28];
/** The colour of a die that belongs to one side of a battle: its cloth, deep enough to carry golden numbers. */
const deepOf = (hex: string): V3 => { const n = parseInt(hex.slice(1), 16), v: V3 = [n >> 16, n >> 8 & 255, n & 255], k = 118 / Math.max(118, v[0] * 0.5 + v[1] * 0.75 + v[2] * 0.3); return v.map(x => x * k) as V3; };
/** The die, turned as `m` says, in the middle of its canvas. `gone` greys it, for a throw that failed. */
function paint(c: CanvasRenderingContext2D, px: number, m: M3, dy: number, squash: number, gone: number, body: V3) {
  const R = px * 0.4, cx = px / 2, cy = px * 0.485 - dy;
  c.clearRect(0, 0, px, px);
  const sh = c.createRadialGradient(cx, px * 0.86, 1, cx, px * 0.86, R * 1.02); sh.addColorStop(0, `rgba(20,8,0,${0.5 - dy / px * 0.7})`); sh.addColorStop(1, 'rgba(20,8,0,0)');
  c.save(); c.translate(0, px * 0.86 * (1 - 0.3)); c.scale(1, 0.3); c.fillStyle = sh; c.fillRect(0, 0, px, px * 2.4); c.restore();
  const seen = SIDES.map((s, i) => ({ i, out: turn(m, unit(middle(s))), pts: s.map(k => turn(m, CORNERS[k])) })).filter(s => s.out[2] > 0.02).sort((a, b) => a.out[2] - b.out[2]);
  c.lineJoin = 'round';
  for (const s of seen) {
    const lit = Math.max(0, dot(s.out, LIGHT)), shine = Math.pow(Math.max(0, dot(s.out, unit([LIGHT[0], LIGHT[1], LIGHT[2] + 1]))), 18), v = 0.32 + lit * 0.78;
    const hue = body.map((x, k) => { const grey = [86, 74, 64][k]; return Math.min(255, (x + (grey - x) * gone * 0.72) * v + 200 * shine * (1 - gone * 0.6)); });
    c.beginPath(); s.pts.forEach((q, k) => c[k ? 'lineTo' : 'moveTo'](cx + q[0] * R, cy - q[1] * R * squash)); c.closePath();
    c.fillStyle = `rgb(${hue.map(Math.round).join(',')})`; c.fill();
    c.strokeStyle = `rgba(255,206,150,${0.2 + lit * 0.42})`; c.lineWidth = px * 0.011; c.stroke();
    // the number lies in the plane of its side, so it leans as the side leans
    const F = frameOf(s.i), x = turn(m, F[0]), y = turn(m, F[1]), o = turn(m, middle(SIDES[s.i])), n = NUMBERS[s.i];
    if (s.out[2] < 0.28) continue;
    c.save(); c.transform(x[0], -x[1] * squash, -y[0], y[1] * squash, cx + o[0] * R, cy - o[1] * R * squash);
    // the side that lies uppermost is the one that counts, and is written larger
    c.font = `600 ${R * (0.44 + 0.2 * Math.max(0, s.out[2] - 0.9) * 10)}px "Grenze Gotisch", Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; const at = R * 0.05;
    c.fillStyle = 'rgba(40,4,0,.65)'; c.fillText(String(n), px * 0.008, at + px * 0.012); c.fillStyle = gone > 0.5 ? '#cdbb98' : '#ffe2a0'; c.fillText(String(n), 0, at);
    if (n === 6 || n === 9) { c.fillRect(-R * 0.1, at + R * 0.19, R * 0.2, R * 0.03); }
    c.restore();
  }
}

/** One throw. It rolls when it is first seen, after `wait` milliseconds, and lies still from then on. */
export function Die(p: { n: number; /** What it had to show; without it the number is luck, for better or worse. */ need?: number; size?: number; wait?: number; still?: boolean; title?: string; /** The cloth of whoever throws it. */ cloth?: string }) {
  const ref = useRef<HTMLCanvasElement>(null), size = p.size ?? 76, need = p.need ?? 0, ok = p.n >= need;
  useEffect(() => {
    const cv = ref.current; if (!cv) return; const k = Math.min(2, window.devicePixelRatio || 1), px = Math.round(size * k), c = cv.getContext('2d')!, body = p.cloth ? deepOf(p.cloth) : RED; cv.width = cv.height = px;
    const side = NUMBERS.indexOf(p.n), F = frameOf(side), rest = times(about([1, 0, 0], 0.16), F), seed = p.n * 7 + need * 13 + (p.wait || 0), axis: V3 = [Math.sin(seed), 1.2 * Math.cos(seed * 1.7), 0.5 + 0.4 * Math.sin(seed * 2.3)];
    const lie = () => { paint(c, px, rest, 0, 1, ok ? 0 : 1, body); cv.parentElement?.classList.add('landed'); };
    if (p.still || document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { document.fonts.load('600 20px "Grenze Gotisch"').then(lie, lie); lie(); return; }
    let raf = 0; const t0 = performance.now() + (p.wait || 0), ms = 1250;
    const step = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - t0) / ms)), e = 1 - Math.pow(1 - t, 2.6);
      if (t >= 1) { lie(); return; }
      // it drops, and hops twice, each time lower
      const hop = t < 0.34 ? 1 - Math.pow(t / 0.34, 2) : t < 0.68 ? 0.42 * (1 - Math.pow((t - 0.51) / 0.17, 2)) : t < 0.9 ? 0.13 * (1 - Math.pow((t - 0.79) / 0.11, 2)) : 0;
      paint(c, px, times(about(axis, (1 - e) * 15), rest), hop * px * 0.1, 1, 0, body); raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [p.n, need, size, p.cloth]);
  return <span class={`die ${ok ? 'ok' : 'no'} ${p.n === 20 || p.n === 1 ? 'rare' : ''}`} data-need={need ? `${need}+` : undefined} title={p.title || `Threw ${p.n}. ${need} or better was needed.`}><canvas ref={ref} style={`width:${size}px;height:${size}px`} role="img" aria-label={need ? `A ${p.n} on the die, where ${need} was needed` : `A ${p.n} on the die`} /></span>;
}

/** What the die must show for something to come off, from its chance in a hundred. */
export function Need(p: { chance: number; size?: number }) {
  const n = needOf(p.chance);
  return <span class="need" title={`The die must show ${n} or better: about ${Math.round(p.chance)} in a hundred`}><Icon name="die" flat size={p.size ?? 18} /><b>{n}+</b></span>;
}
