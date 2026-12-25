// What stands on the chart besides the land itself: hosts and monsters as painted miniatures on turned bases, paper
// tags pinned beside the places, and the roundels that mark where a rumour points. Each is put together once and then
// laid down as a picture, so a map full of them costs little to draw.
import { drawShield, type Arms } from './art';
import { BIG, cutOf, figure, footOf, shapeOf } from './troops';
import { blank } from './pictures';

type C = CanvasRenderingContext2D;
export const INK = '#3a2110', SKIN = '#f4e8ca', GOLD = '#e0ad3c', BLOOD = '#a32a1c', LEAFY = '#4d7a3a';

export interface Mini {
  /** What kind of soldier or beast stands on the base, and how many of them; or the miniatures of a band, whoever leads it first. */
  n: string | string[]; count: number; cloth: string; side: 'own' | 'ally' | 'foe' | 'free'; flag?: boolean;
}
const RIM = { own: ['#f0c65c', '#8a5f16'], ally: ['#9fb27c', '#4c5a34'], foe: ['#5a4a44', '#211815'], free: ['#b09a78', '#5f4d33'] };
const STAND: Record<number, number[][]> = { 1: [[0, 0.04]], 2: [[-0.34, -0.06], [0.32, 0.12]], 3: [[0.04, -0.2], [-0.46, 0.1], [0.44, 0.14]], 5: [[-0.24, -0.26], [0.36, -0.22], [-0.62, 0.02], [0.06, 0.1], [0.66, 0.1]] };
/** The same for miniatures; the first of them is whoever leads. */
const PACK: Record<number, number[][]> = { 1: [[0, 0.02]], 2: [[0.3, 0.1], [-0.36, -0.08]], 3: [[0, 0.16], [-0.46, -0.1], [0.46, -0.12]] };
const made = new Map<string, HTMLCanvasElement>();

/** A miniature with a base `R` pixels in radius. The middle of the base is 2.2 R from the left and 3.5 R from the top. */
function build(m: Mini, R: number): HTMLCanvasElement | null {
  const band = Array.isArray(m.n) ? m.n : m.n.startsWith('mini-') ? [m.n] : null, kind = band ? band[0] : m.n as string, [name, big] = band ? [kind, 1] : shapeOf(kind), key = `${band ? band.join() : kind}|${m.count}|${m.cloth}|${m.side}|${!!m.flag}|${R}`, had = made.get(key); if (had) return had;
  const fig = figure(name, m.cloth, false), std = m.flag ? figure('standard', m.cloth, false) : null; if (!fig) return null;
  const cv = blank(Math.ceil(R * 5), Math.ceil(R * 4.7)), c = cv.getContext('2d')!, x = R * 2.2, y = R * 3.5, k = 0.44, deep = R * 0.24, [lit, dark] = RIM[m.side];
  c.imageSmoothingQuality = 'high';
  // the shadow it throws on the table, the turned edge, and the painted top
  c.fillStyle = 'rgba(20,10,4,.36)'; c.beginPath(); c.ellipse(x + R * 0.28, y + deep + R * 0.12, R * 1.12, R * k * 1.12, 0, 0, 7); c.fill();
  const side = c.createLinearGradient(x - R, 0, x + R, 0); side.addColorStop(0, lit); side.addColorStop(0.35, dark); side.addColorStop(0.62, lit); side.addColorStop(1, dark);
  c.fillStyle = side; c.beginPath(); c.ellipse(x, y + deep, R, R * k, 0, 0, Math.PI); c.lineTo(x - R, y); c.ellipse(x, y, R, R * k, 0, Math.PI, 0, true); c.closePath(); c.fill(); c.strokeStyle = 'rgba(28,14,6,.8)'; c.lineWidth = Math.max(0.8, R * 0.05); c.stroke();
  c.beginPath(); c.ellipse(x, y, R, R * k, 0, 0, 7); c.fillStyle = m.cloth; c.fill(); c.stroke();
  const top = c.createRadialGradient(x - R * 0.3, y - R * 0.12, R * 0.1, x, y, R); top.addColorStop(0, '#8d8a52'); top.addColorStop(1, '#5a5a32'); c.beginPath(); c.ellipse(x, y, R * 0.84, R * k * 0.82, 0, 0, 7); c.fillStyle = top; c.fill(); c.lineWidth = Math.max(0.5, R * 0.03); c.stroke();
  const put = (im: HTMLCanvasElement, n: string, px: number, py: number, tall: number) => { const cut = cutOf(n)!, s = tall / 100 / (cut[6] ?? 1); c.drawImage(im, px - cut[4] * s, py - cut[5] * s, cut[2] * s, cut[3] * s); };
  if (std) put(std, 'standard', x - R * 0.62, y - R * 0.16, R * 0.92);
  if (name.startsWith('mini-')) { // each has a foot of its own, and all of them stand on the one base as on a tray
    const all = band || Array.from({ length: Math.min(3, m.count) }, () => name), spots = PACK[all.length] || PACK[1];
    all.map((q, i) => ({ q, at: spots[i] })).sort((a, b) => a.at[1] - b.at[1]).forEach(({ q, at }) => { const im = figure(q, m.cloth, false), cut = cutOf(q); if (!im || !cut) return; const s = Math.min(R * (all.length > 1 ? 0.46 : 0.74) / (footOf(q) / 0.3 * (cut[6] ?? 1)), R * (all.length > 1 ? 2.1 : 2.9) / cut[5]); c.drawImage(im, x + at[0] * R - cut[4] * s, y + at[1] * R - cut[5] * s, cut[2] * s, cut[3] * s); });
  } else {
    const n = m.count > 3 && !BIG.test(kind) ? 5 : m.count > 2 ? 3 : m.count, size = R * (n > 3 ? 1.85 : n > 1 ? 2.1 : 2.5) * Math.min(1.2, big) * (BIG.test(kind) ? 0.86 : 1);
    for (const [dx, dy] of STAND[n] || STAND[1]) put(fig, name, x + dx * R, y + dy * R, size);
  }
  if (made.size > 160) made.clear();
  made.set(key, cv); return cv;
}
/** Sets a miniature down with the middle of its base at x, y. False while its picture is still on the way. */
export function setMini(c: C, m: Mini, x: number, y: number, R: number, dpr: number, alpha = 1): boolean {
  const q = Math.max(4, Math.round(R * dpr / 2) * 2), im = build(m, q); if (!im) return false;
  c.globalAlpha = alpha; c.drawImage(im, x - q * 2.2 / dpr, y - q * 3.5 / dpr, im.width / dpr, im.height / dpr); c.globalAlpha = 1; return true;
}

export interface Tag { text?: string; arms: Arms; cloth: string; own: boolean; seat?: boolean; stem: number; alpha?: number; night: boolean; h: number }
/** How wide a tag will be, in the type the canvas is set to. */
export const tagWidth = (c: C, o: Tag) => { const a = Math.round(o.h * 0.6); return o.text ? a + 9 + c.measureText(o.text).width + (o.seat ? 13 : 0) + (o.own ? o.h * 0.34 + 5 : 8) : o.h; };
/** A paper tag on a pin: the arms of whoever holds the place, and its name. Your own end in a swallowtail. */
export function setTag(c: C, px: number, py: number, o: Tag, cap: number) {
  const { h } = o, a = Math.round(h * 0.6), w = tagWidth(c, o), x = Math.round(px - w / 2), y = Math.round(py - o.stem - h), cut = o.own && o.text ? h * 0.32 : 0;
  c.globalAlpha = o.alpha ?? 1; c.lineJoin = 'round';
  if (o.stem > 0) { c.strokeStyle = 'rgba(40,22,10,.85)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(px, y + h); c.lineTo(px, py); c.stroke(); }
  const shape = (d: number) => {
    c.beginPath();
    if (!o.text) { c.arc(x + w / 2, y + h / 2 + d, h / 2, 0, 7); return; }
    c.moveTo(x, y + d); c.lineTo(x + w, y + d); if (cut) c.lineTo(x + w - cut, y + d + h / 2); c.lineTo(x + w, y + d + h); c.lineTo(x, y + d + h); c.closePath();
  };
  shape(2.5); c.fillStyle = 'rgba(24,12,4,.38)'; c.fill();
  const paper = c.createLinearGradient(0, y, 0, y + h), P = o.night ? (o.own ? ['#e9cd8c', '#c99f55'] : ['#d9c49a', '#bca270']) : o.own ? ['#fdf0c4', '#efcf7c'] : ['#fbf2da', '#e8d7ae'];
  paper.addColorStop(0, P[0]); paper.addColorStop(1, P[1]); shape(0); c.fillStyle = paper; c.fill();
  if (o.text) { c.save(); c.clip(); c.fillStyle = o.cloth; c.fillRect(x, y, 3.5, h); c.restore(); }
  shape(0); c.lineWidth = 1.1; c.strokeStyle = 'rgba(58,33,16,.9)'; c.stroke();
  drawShield(c, o.arms, o.text ? x + 6 : x + (w - a) / 2, y + (h - a) / 2, a);
  if (o.text) { c.fillStyle = '#2c180a'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(o.text, x + 10 + a, y + h / 2 + cap / 2); if (o.seat) crown(c, x + w - cut - 13, y + h / 2, 5.5); }
  c.globalAlpha = 1;
}
/** The small crown of a Seat. */
export function crown(c: C, x: number, y: number, r: number) {
  c.beginPath(); c.moveTo(x - r, y + r * 0.7); c.lineTo(x - r, y - r * 0.6); c.lineTo(x - r * 0.45, y); c.lineTo(x, y - r * 0.95); c.lineTo(x + r * 0.45, y); c.lineTo(x + r, y - r * 0.6); c.lineTo(x + r, y + r * 0.7); c.closePath();
  c.fillStyle = '#c98f1f'; c.fill(); c.lineWidth = 1; c.strokeStyle = '#4a2c0c'; c.stroke();
}

/** A round picture of what is told of a place. The less the teller is to be trusted, the less there is to see. */
const views = new Map<string, HTMLCanvasElement>();
export function roundel(name: string, im: HTMLImageElement | null, trust: number, px: number): HTMLCanvasElement | null {
  if (!im) return null;
  const key = `${name}|${trust}|${px}`, had = views.get(key); if (had) return had;
  const cv = blank(px, px), c = cv.getContext('2d')!, r = px / 2, side = Math.min(im.naturalWidth, im.naturalHeight), sx = (im.naturalWidth - side) / 2, sy = (im.naturalHeight - side) * 0.4;
  c.save(); c.beginPath(); c.arc(r, r, r * 0.9, 0, 7); c.clip(); c.imageSmoothingQuality = 'high';
  if (trust < 3) { const lo = trust < 2 ? 13 : 26, t = blank(lo, lo), k = t.getContext('2d')!; k.imageSmoothingQuality = 'high'; k.drawImage(im, sx, sy, side, side, 0, 0, lo, lo); c.drawImage(t, 0, 0, px, px); } else c.drawImage(im, sx, sy, side, side, 0, 0, px, px);
  c.globalCompositeOperation = 'source-over'; c.fillStyle = trust < 2 ? 'rgba(226,204,158,.36)' : trust < 3 ? 'rgba(226,204,158,.18)' : 'rgba(226,204,158,.05)'; c.fillRect(0, 0, px, px);
  const v = c.createRadialGradient(r, r, r * 0.45, r, r, r * 0.92); v.addColorStop(0, 'rgba(60,30,10,0)'); v.addColorStop(1, 'rgba(60,30,10,.62)'); c.fillStyle = v; c.fillRect(0, 0, px, px); c.restore();
  views.set(key, cv); return cv;
}
/** A ring drawn by hand: round, but never quite. */
export function handRing(c: C, x: number, y: number, r: number, col: string, w: number, seed: number) {
  c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round';
  for (let n = 0; n < 2; n++) { c.beginPath(); for (let i = 0; i <= 26; i++) { const a = i / 25 * 6.283 + n * 2.1 + seed, q = r * (1 + 0.03 * Math.sin(a * 2 + seed * 3 + n) + 0.018 * Math.sin(a * 5 + seed)) + n * w * 0.55; const px = x + Math.cos(a) * q, py = y + Math.sin(a) * q; i ? c.lineTo(px, py) : c.moveTo(px, py); } c.globalAlpha *= n ? 0.55 : 1; c.stroke(); }
  c.globalAlpha = 1;
}
