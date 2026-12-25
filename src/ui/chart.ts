// The great chart: the sheet of vellum that the known land stands up from. It is inked once for a chronicle, from the
// names the mapmakers give its regions and from hearsay, which is to say from noise. Nothing on it comes from a province
// the house has not mapped, so the sheet gives nothing away. What a house learns rises out of it, and covers it over.
import { blank } from './pictures';

export interface ChartInput { w: number; h: number; seed: number; title: string; regions: { name: string; x: number; y: number }[] }
/** Where the sheet lies on the table, in provinces. */
export interface Sheet { x: number; z: number; w: number; h: number }
/** How much blank vellum the mapmakers left round the world they have heard of. */
const MARGIN = 9;
export const sheetOf = (w: number, h: number): Sheet => ({ x: -MARGIN, z: -MARGIN, w: w + 2 * MARGIN, h: h + 2 * MARGIN });
/** The hands the chart is lettered in. They must have come before it is inked. */
export const LETTERS = ['600 40px "Grenze Gotisch"', 'italic 400 20px Texturina', '600 20px Texturina'];

type C = CanvasRenderingContext2D;
type P2 = [number, number];
const rng = (seed: number) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const clamp = (a: number, b: number, v: number) => Math.max(a, Math.min(b, v));
const ink = (a: number) => `rgba(66,38,18,${a})`, red = (a: number) => `rgba(142,40,26,${a})`, skin = (a: number) => `rgba(238,221,182,${a})`;

/** Things said of far places, set down by a clerk who had not been there. */
const HEARSAY = [
  'here the drakes sleep', 'no one has come back from here', 'good water, say the drovers', 'the old king’s road, lost', 'men with the heads of dogs?', 'salt wind', 'they bury their dead standing',
  'wolves', 'a tower without a door', 'ten days without a well', 'the bells under the lake', 'honest folk, dear bread', 'fog all the year', 'not to be crossed after harvest', 'a city, or its smoke',
  'the clerk had this from a sailor', 'gold in the streams, so they say', 'the trees here are older than the kings', 'ask at the ferry', 'giants, but few', 'the road ends at a wall',
];

/** Letters set one by one along a shallow bow, as the names of countries are on a map. */
export function bowed(c: C, t: string, x: number, y: number, size: number, gap: number, bend: number, col: string, font: string, halo = 0, haloCol = skin(0.75)) {
  c.font = font.replace('$', String(size)); c.textBaseline = 'alphabetic'; c.textAlign = 'center'; c.lineJoin = 'round';
  const ws = [...t].map(ch => c.measureText(ch).width + gap), full = ws.reduce((a, b) => a + b, 0), half = full / 2 || 1; let at = -full / 2;
  [...t].forEach((ch, i) => {
    const m = at + ws[i] / 2, k = m / half; at += ws[i]; c.save(); c.translate(x + m, y + bend * k * k); c.rotate(bend * 2 * k / half);
    if (halo) { c.strokeStyle = haloCol; c.lineWidth = halo; c.strokeText(ch, 0, 0); } c.fillStyle = col; c.fillText(ch, 0, 0); c.restore();
  });
}

/** Inks the whole sheet, so many pixels to the province. */
export function inkChart(inp: ChartInput, u: number): HTMLCanvasElement {
  const S = sheetOf(inp.w, inp.h), W = Math.round(S.w * u), H = Math.round(S.h * u), cv = blank(W, H), c = cv.getContext('2d')!, r = rng(inp.seed * 31 + 7);
  const X = (x: number) => (x - S.x) * u, Y = (y: number) => (y - S.z) * u;
  const ox = r() * 900, oy = r() * 900, h2 = (x: number, y: number) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const vn = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), p = h2(i, j), q = h2(i + 1, j), s = h2(i, j + 1), t = h2(i + 1, j + 1); return p + (q - p) * a + (s - p) * b + (p - q - s + t) * a * b; };
  const fbm = (x: number, y: number, o = 4) => { let s = 0, a = 0.5, n = 0; x += ox; y += oy; for (let i = 0; i < o; i++) { s += a * vn(x, y); n += a; a *= 0.5; x *= 2.03; y *= 2.03; } return s / n; };
  /** A pen line through some points, eased between them, with the small shake of a hand. */
  const pen = (pts: P2[], w: number, col: string, shake = 0.02) => {
    const q = pts.map(p => [p[0] + (r() - 0.5) * shake * u, p[1] + (r() - 0.5) * shake * u]), e = q[q.length - 1];
    c.beginPath(); c.moveTo(q[0][0], q[0][1]); for (let i = 1; i < q.length - 1; i++) c.quadraticCurveTo(q[i][0], q[i][1], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2);
    c.lineTo(e[0], e[1]); c.strokeStyle = col; c.lineWidth = Math.max(0.7, w * u); c.stroke();
  };
  const fill = (pts: P2[], col: string) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fillStyle = col; c.fill(); };
  c.lineCap = 'round'; c.lineJoin = 'round';

  // the skin itself: cloudy, a little darker where it has been handled
  const tw = 220, th = Math.round(220 * H / W), small = blank(tw, th), sc = small.getContext('2d')!, im = sc.createImageData(tw, th);
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
    const v = clamp(-1, 1, (fbm(x * 0.03, y * 0.03) - 0.5) * 2.6 + (fbm(x * 0.14 + 60, y * 0.14, 3) - 0.5) * 0.9), k = (y * tw + x) * 4, t = v < 0 ? -v : v, to = v < 0 ? [203, 172, 120] : [243, 230, 197];
    for (let i = 0; i < 3; i++) im.data[k + i] = [229, 209, 166][i] + (to[i] - [229, 209, 166][i]) * t; im.data[k + 3] = 255;
  }
  sc.putImageData(im, 0, 0); c.imageSmoothingQuality = 'high'; c.drawImage(small, 0, 0, W, H);
  const tile = blank(256, 256), tc = tile.getContext('2d')!, ti = tc.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const k = (y * 256 + x) * 4, wx = Math.min(x, 255 - x) / 24, wy = Math.min(y, 255 - y) / 24, v = (h2(x, y) - 0.5) * 0.7 + (vn(x * 0.28, y * 0.9) - 0.5) * 0.9 * Math.min(1, wx, wy); const col = v > 0 ? [255, 246, 222] : [70, 42, 18]; for (let i = 0; i < 3; i++) ti.data[k + i] = col[i]; ti.data[k + 3] = Math.abs(v) * 46; }
  tc.putImageData(ti, 0, 0); c.fillStyle = c.createPattern(tile, 'repeat')!; c.fillRect(0, 0, W, H);

  // folds: the sheet has travelled in a saddlebag
  for (const [x, y] of [[W / 3, 0], [W * 2 / 3, 0], [0, H / 2]]) {
    const up = !!x, g = up ? c.createLinearGradient(x - u, 0, x + u, 0) : c.createLinearGradient(0, y - u, 0, y + u);
    g.addColorStop(0, ink(0)); g.addColorStop(0.49, ink(0.1)); g.addColorStop(0.5, ink(0.24)); g.addColorStop(0.505, 'rgba(255,248,224,.5)'); g.addColorStop(0.54, 'rgba(255,248,224,.12)'); g.addColorStop(1, ink(0));
    c.fillStyle = g; up ? c.fillRect(x - u, 0, 2 * u, H) : c.fillRect(0, y - u, W, 2 * u);
  }
  // a cup stood here once
  const mug = (x: number, y: number, R: number) => { for (let i = 0; i < 26; i++) { const a = r() * 6.3; c.beginPath(); c.arc(x + (r() - 0.5) * 0.05 * u, y + (r() - 0.5) * 0.05 * u, R * u, a, a + 0.6 + r() * 1.8); c.strokeStyle = `rgba(110,58,24,${0.03 + r() * 0.06})`; c.lineWidth = u * (0.05 + r() * 0.13); c.stroke(); } };

  // lines of bearing, ruled from the rose and from two lesser points
  const rose: P2 = [S.w - MARGIN * 0.76, S.h - MARGIN * 0.8].map(v => v * u) as P2, lesser: P2[] = [[W * 0.2, H * 0.3], [W * 0.62, H * 0.12], [W * 0.36, H * 0.86]];
  [rose, ...lesser].forEach((q, n) => { for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2, main = i % 4 === 0; if (n && !(i % 2 === 0)) continue; c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(q[0] + Math.cos(a) * W * 2, q[1] + Math.sin(a) * W * 2); c.strokeStyle = main ? red(n ? 0.17 : 0.3) : ink(n ? 0.1 : 0.16); c.lineWidth = Math.max(0.8, u * 0.024); c.stroke(); } });

  // what the travellers told: hills, woods and ranges, set down with a light hand and from the back to the front
  const inX = 2.6, taken: [number, number, number, number][] = [], free = (x: number, y: number, w: number, h: number) => !taken.some(t => x < t[2] && x + w > t[0] && y < t[3] && y + h > t[1]);
  const keep = (x: number, y: number, w: number, h: number) => { taken.push([x - w / 2, y - h / 2, x + w / 2, y + h / 2]); };
  const cart: P2 = [MARGIN * 1.08, MARGIN * 0.5 + 0.3]; keep(cart[0], cart[1] + 0.9, 14.6, 7.6); keep(rose[0] / u, rose[1] / u, 9.6, 9.6);
  const serpent: P2 = [S.w - MARGIN * 0.72, MARGIN * 0.66], ship: P2 = [MARGIN * 0.68, S.h - MARGIN * 0.72]; keep(serpent[0], serpent[1], 9, 5.6); keep(ship[0], ship[1], 7.4, 6.4);
  for (const R of inp.regions) keep(R.x - S.x, R.y - S.z, Math.max(7, R.name.length * 1.02), 2.4);
  const peak = (x: number, y: number, s: number, a: number) => {
    const h = s * (1.05 + 0.55 * r()), l = s * (0.62 + 0.25 * r()), w = s * (0.64 + 0.3 * r()), tx = x + (r() - 0.5) * s * 0.3, ty = y - h;
    const L: P2[] = [[x - l, y], [x - l * 0.62, y - h * (0.28 + 0.1 * r())], [x - l * 0.36, y - h * (0.62 + 0.1 * r())], [tx, ty]], D: P2[] = [[tx, ty], [x + w * 0.26, y - h * (0.7 + 0.08 * r())], [x + w * 0.56, y - h * (0.34 + 0.1 * r())], [x + w, y + s * 0.03]];
    const spine: P2[] = [[tx, ty], [x + s * 0.02, y - h * 0.62], [x - s * 0.05, y - h * 0.3], [x + s * 0.04, y]];
    fill([...L, ...D.slice(1)], skin(0.86)); fill([...spine, ...[...D].reverse()], ink(0.13 * a)); pen(L, 0.03, ink(0.62 * a)); pen(D, 0.045, ink(0.75 * a));
    for (let i = 1; i < 6; i++) { const t = i / 6, k = Math.min(2, Math.floor(t * 3)), f = t * 3 - k, px = D[k][0] + (D[k + 1][0] - D[k][0]) * f, py = D[k][1] + (D[k + 1][1] - D[k][1]) * f; pen([[px, py], [px - s * 0.1 * (1 + t), py + s * (0.12 + 0.16 * t)]], 0.02, ink(0.5 * a)); }
  };
  const hill = (x: number, y: number, s: number, a: number) => { const w = s * (0.7 + 0.4 * r()), h = s * (0.36 + 0.2 * r()), p: P2[] = []; for (let i = 0; i <= 8; i++) { const t = i / 8 * Math.PI; p.push([x - Math.cos(t) * w, y - Math.sin(t) * h]); } fill(p, skin(0.8)); pen(p, 0.028, ink(0.55 * a)); for (let i = 0; i < 3; i++) pen([[x + w * (0.42 + i * 0.15), y - h * (0.72 - i * 0.2)], [x + w * (0.38 + i * 0.17), y - h * (0.4 - i * 0.16)]], 0.018, ink(0.4 * a)); };
  const oak = (x: number, y: number, s: number, a: number) => { pen([[x, y], [x, y - s * 0.4]], 0.028, ink(0.6 * a)); const p: P2[] = []; for (let i = 0; i <= 9; i++) { const t = i / 9 * 6.283; p.push([x + Math.cos(t) * s * (0.3 + 0.07 * (i % 2)), y - s * 0.62 + Math.sin(t) * s * (0.27 + 0.05 * (i % 2))]); } fill(p, `rgba(196,190,132,${0.55 * a + 0.3})`); pen([...p, p[1]], 0.024, ink(0.6 * a)); pen([[x + s * 0.12, y - s * 0.44], [x + s * 0.24, y - s * 0.56]], 0.02, ink(0.5 * a)); };
  const fir = (x: number, y: number, s: number, a: number) => { pen([[x, y], [x, y - s * 0.3]], 0.028, ink(0.6 * a)); const p: P2[] = [[x, y - s * 1.05], [x + s * 0.28, y - s * 0.24], [x - s * 0.28, y - s * 0.24]]; fill(p, `rgba(172,180,132,${0.55 * a + 0.3})`); pen([...p, p[0]], 0.024, ink(0.62 * a), 0.01); for (const t of [0.45, 0.7]) pen([[x + s * 0.02, y - s * (1.05 - 0.81 * t)], [x + s * 0.27 * t, y - s * (1 - 0.8 * t)]], 0.018, ink(0.5 * a)); };
  const tuft = (x: number, y: number, s: number, a: number) => { for (const d of [-0.16, 0, 0.17]) pen([[x + d * s, y], [x + d * s * 1.7, y - s * (0.24 - Math.abs(d) * 0.4)]], 0.018, ink(0.4 * a), 0.005); };
  // rivers, as they were pointed out on a table top
  for (let n = 0; n < 5; n++) {
    let x = S.w * (0.14 + 0.15 * n + 0.12 * r()), y = S.h * (0.12 + 0.5 * r()); const p: P2[] = [], lean = (r() - 0.5) * 1.5;
    for (let i = 0; i < 46; i++) { p.push([x * u, y * u]); const a = 1.57 + lean + (fbm(x * 0.16 + n * 30, y * 0.16, 2) - 0.5) * 3.4 + Math.sin(i * 0.8 + n) * 0.35; x += Math.cos(a) * 0.45; y += Math.sin(a) * 0.36; if (x < inX + 1 || x > S.w - inX - 1 || y > S.h - inX - 1 || !free(x, y, 0.1, 0.1)) break; }
    if (p.length < 10) continue;
    const wide = p.map((_, i) => 0.03 + 0.06 * i / p.length); for (let i = 1; i < p.length; i++) pen([p[i - 1], p[i]], wide[i] * 1.7, 'rgba(92,122,124,.5)', 0);
    pen(p.map((q, i) => [q[0] - wide[i] * u, q[1]]), 0.02, ink(0.5), 0); pen(p.map((q, i) => [q[0] + wide[i] * u, q[1] + 0.02 * u]), 0.026, ink(0.6), 0);
  }
  for (let y = inX + 0.6; y < S.h - inX - 0.4; y += 0.62) for (let x = inX + 0.6 + (Math.round(y / 0.62) % 2) * 0.42; x < S.w - inX - 0.5; x += 0.84) {
    const px = x + (r() - 0.5) * 0.6, py = y + (r() - 0.5) * 0.4, ridge = 1 - Math.abs(2 * fbm(px * 0.055 + 9, py * 0.075, 3) - 1), wood = fbm(px * 0.1 + 70, py * 0.12 + 20, 3), bare = fbm(px * 0.07 + 140, py * 0.07 + 90, 2);
    if (!free(px - 0.4, py - 0.8, 0.8, 0.9)) continue;
    // the hand grows lighter and the marks fewer the farther a place lies from the middle of the world
    const rim = Math.max(0, -(px + S.x), px + S.x - inp.w, -(py + S.z), py + S.z - inp.h), a = clamp(0.32, 1, 1 - rim * 0.1), k = r();
    if (bare < 0.36 && k < 0.92) continue;
    if (ridge > 0.955 && k < 0.6) peak(px * u, py * u, u * (0.95 + 0.7 * r()), a * 0.9);
    else if (ridge > 0.91 && k < 0.24) hill(px * u, py * u, u * 0.72, a);
    else if (wood > 0.565 && k < 0.72) (vn(px * 0.3 + 5, py * 0.3) > 0.5 ? fir : oak)(px * u, py * u, u * (0.62 + 0.2 * r()), a);
    else if (k < 0.035) tuft(px * u, py * u, u * 0.7, a); else if (k > 0.988) hill(px * u, py * u, u * 0.6, a * 0.8);
  }
  // ---------- lettering ----------
  const bow = (t: string, x: number, y: number, size: number, gap: number, bend: number, col: string, font: string, halo = 0) => bowed(c, t, x, y, size, gap, bend, col, font, halo, skin(0.75));
  const GOTH = '600 $px "Grenze Gotisch", serif', SCRIPT = 'italic 400 $px Texturina, serif';
  for (const R of inp.regions) { const size = u * clamp(1.15, 1.75, 18 / R.name.length); bow(R.name, X(R.x), Y(R.y) + size * 0.3, size, u * 0.34, u * (r() < 0.5 ? 0.5 : -0.5), ink(0.66), GOTH, u * 0.2); }
  // hearsay, where there is room for it
  const said = [...HEARSAY]; let tries = 0, left = Math.round(S.w * S.h / 190);
  while (left && said.length && tries++ < 400) {
    const t = said[Math.floor(r() * said.length)], size = u * 0.52; c.font = SCRIPT.replace('$', String(size)); const w = c.measureText(t).width / u + 0.8, x = inX + 1 + w / 2 + r() * (S.w - 2 * inX - 2 - w), y = inX + 1.4 + r() * (S.h - 2 * inX - 3);
    if (!free(x - w / 2, y - 0.8, w, 1.5)) continue;
    said.splice(said.indexOf(t), 1); keep(x, y, w + 5, 5); left--; c.save(); c.translate(x * u, y * u); c.rotate((r() - 0.5) * 0.14); c.textAlign = 'center'; c.strokeStyle = skin(0.9); c.lineWidth = u * 0.26; c.strokeText(t, 0, 0); c.fillStyle = r() < 0.3 ? red(0.72) : ink(0.72); c.fillText(t, 0, 0); c.restore();
  }

  // ---------- the clerk's ornaments ----------
  const wave = (x: number, y: number, n: number, a: number) => { const p: P2[] = []; for (let i = 0; i <= n * 4; i++) p.push([(x + i * 0.13) * u, (y - Math.abs(Math.sin(i * 0.785)) * 0.11) * u]); pen(p, 0.02, ink(a), 0); };
  const sea = (x: number, y: number, w: number, h: number) => { const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(96,128,126,.42)'); g.addColorStop(0.62, 'rgba(96,128,126,.26)'); g.addColorStop(1, 'rgba(96,128,126,0)'); c.save(); c.translate(x * u, y * u); c.scale(w * u, h * u); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore(); for (let i = 0; i < 16; i++) { const a = r() * 6.3, d = Math.sqrt(r()) * 0.82; wave(x + Math.cos(a) * d * w - 0.4, y + Math.sin(a) * d * h, 1 + Math.floor(r() * 2), 0.4); } };
  { // a serpent, in water nobody has sounded
    const [x, y] = serpent; sea(x, y + 0.5, 5, 2.9); const G = 'rgba(126,138,92,.95)', hump = (cx: number, w: number, h: number) => { const a: P2[] = [], b: P2[] = []; for (let i = 0; i <= 10; i++) { const t = i / 10 * Math.PI; a.push([(cx - Math.cos(t) * w) * u, (y + 0.9 - Math.sin(t) * h) * u]); b.push([(cx - Math.cos(t) * w * 0.48) * u, (y + 0.9 - Math.sin(t) * h * 0.56) * u]); } fill([...a, ...b.reverse()], G); pen(a, 0.045, ink(0.85), 0); pen(b, 0.03, ink(0.7), 0); for (let i = 1; i < 10; i += 1) { const t = i / 10 * Math.PI; pen([[(cx - Math.cos(t) * w * 0.98) * u, (y + 0.9 - Math.sin(t) * h * 0.98) * u], [(cx - Math.cos(t + 0.12) * w * 0.76) * u, (y + 0.9 - Math.sin(t + 0.12) * h * 0.8) * u]], 0.02, ink(0.5), 0); } wave(cx - w - 0.3, y + 0.98, 2, 0.6); wave(cx + w * 0.4, y + 0.98, 1, 0.6); };
    hump(x + 2.6, 0.5, 0.7); hump(x + 1.1, 0.72, 1.25); hump(x - 0.8, 0.85, 1.75);
    const neck: P2[] = [[x - 3.1, y + 0.9], [x - 3.25, y - 0.2], [x - 2.7, y - 1.15], [x - 2.9, y - 1.9], [x - 3.5, y - 1.95]].map(p => [p[0] * u, p[1] * u]) as P2[], back: P2[] = [[x - 2.2, y + 0.9], [x - 2.45, y - 0.1], [x - 1.95, y - 1.3], [x - 2.4, y - 2.5], [x - 3.3, y - 2.6]].map(p => [p[0] * u, p[1] * u]) as P2[], head: P2[] = [[x - 3.2, y - 2.62], [x - 4.0, y - 2.45], [x - 4.55, y - 2.12], [x - 4.0, y - 2.1], [x - 4.4, y - 1.78], [x - 3.75, y - 1.72], [x - 3.2, y - 1.92]].map(p => [p[0] * u, p[1] * u]) as P2[];
    fill([...neck, ...[...back].reverse()], G); fill(head, G); pen(neck, 0.045, ink(0.85), 0); pen(back, 0.045, ink(0.85), 0); pen(head, 0.045, ink(0.85), 0); pen([[(x - 4.4) * u, (y - 1.95) * u], [(x - 5) * u, (y - 1.8) * u], [(x - 5.25) * u, (y - 1.98) * u]], 0.035, red(0.85), 0); c.beginPath(); c.arc((x - 3.5) * u, (y - 2.32) * u, 0.07 * u, 0, 7); c.fillStyle = red(0.95); c.fill();
    for (let i = 0; i < 4; i++) fill([[(x - 2.1 + i * 0.02) * u, (y - 0.6 - i * 0.42) * u], [(x - 1.68 - i * 0.06) * u, (y - 0.95 - i * 0.42) * u], [(x - 2.02 - i * 0.06) * u, (y - 0.98 - i * 0.42) * u]], ink(0.6)); wave(x - 3.6, y + 0.98, 3, 0.6);
  }
  { // a cog under sail
    const [x, y] = ship; sea(x, y + 1.2, 4, 2.2); const q = (a: number[][]) => a.map(p => [(x + p[0]) * u, (y + p[1]) * u] as P2), hull = q([[-1.7, 0.35], [-1.55, 0.95], [-1, 1.35], [0.9, 1.35], [1.5, 0.95], [1.8, 0.1], [1.15, 0.1], [1.05, 0.5], [-1.1, 0.55], [-1.15, 0.35]]), sail = q([[-1.15, -1.75], [1.05, -1.75], [1.4, -0.9], [1.2, -0.05], [-1.0, -0.05], [-0.75, -0.9]]);
    pen(q([[0, 0.5], [0, -2.5]]), 0.07, ink(0.85), 0); fill(hull, 'rgba(150,104,60,.95)'); pen([...hull, hull[0]], 0.045, ink(0.85), 0.01); for (const t of [0.78, 1.02]) pen(q([[-1.4, t], [0, t + 0.08], [1.5, t - 0.1]]), 0.022, ink(0.6), 0); fill(sail, 'rgba(244,232,204,.97)'); pen([...sail, sail[0]], 0.045, ink(0.85), 0.01); fill(q([[0.02, -1.6], [0.32, -1.6], [0.48, -0.9], [0.36, -0.2], [0.06, -0.2], [0.18, -0.9]]), red(0.72)); fill(q([[-0.9, -1.08], [1.25, -1.08], [1.32, -0.78], [-0.82, -0.78]]), red(0.72)); fill(q([[0, -2.5], [0.9, -2.32], [0, -2.14]]), red(0.85)); for (const e of [[-1.5, 0.4], [1.6, 0.15]]) pen(q([[0, -2.1], e]), 0.016, ink(0.55), 0); wave(x - 2.4, y + 1.5, 3, 0.65); wave(x + 0.2, y + 1.62, 3, 0.65);
  }
  { // the rose
    const [x, y] = rose, R = u * 3.5; c.beginPath(); c.arc(x, y, R * 1.02, 0, 7); c.fillStyle = skin(0.82); c.fill();
    for (const [k, w, a] of [[1.02, 0.05, 0.8], [0.95, 0.02, 0.6], [0.66, 0.03, 0.6], [0.62, 0.015, 0.5]]) { c.beginPath(); c.arc(x, y, R * k, 0, 7); c.strokeStyle = ink(a); c.lineWidth = u * w; c.stroke(); }
    for (let i = 0; i < 64; i++) { const a = i / 64 * 6.2832; c.beginPath(); c.moveTo(x + Math.cos(a) * R * 0.95, y + Math.sin(a) * R * 0.95); c.lineTo(x + Math.cos(a) * R * (i % 2 ? 0.985 : 1.02), y + Math.sin(a) * R * (i % 2 ? 0.985 : 1.02)); c.strokeStyle = ink(0.6); c.lineWidth = u * 0.03; c.stroke(); }
    const point = (a: number, len: number, w: number, dark: string, pale: string) => { const t: P2 = [x + Math.cos(a) * len, y + Math.sin(a) * len], s = (d: number): P2 => [x + Math.cos(a + d) * w, y + Math.sin(a + d) * w]; fill([[x, y], s(-0.785), t], dark); fill([[x, y], s(0.785), t], pale); pen([s(-0.785), t, t, s(0.785)], 0.022, ink(0.8), 0); };
    for (let i = 0; i < 8; i++) point((i + 0.5) / 8 * 6.2832, R * 0.6, R * 0.12, ink(0.6), skin(1)); for (let i = 0; i < 4; i++) point((i + 0.5) / 4 * 6.2832, R * 0.78, R * 0.17, 'rgba(64,96,104,.85)', skin(1)); for (let i = 0; i < 4; i++) point(i / 4 * 6.2832, R * 0.93, R * 0.2, red(0.88), 'rgba(222,178,84,.98)');
    c.beginPath(); c.arc(x, y, R * 0.075, 0, 7); c.fillStyle = 'rgba(222,178,84,1)'; c.fill(); c.strokeStyle = ink(0.8); c.lineWidth = u * 0.03; c.stroke();
    c.font = `600 ${u * 0.95}px "Grenze Gotisch", serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = ink(0.85); [['N', 0, -1], ['S', 0, 1], ['E', 1, 0], ['W', -1, 0]].forEach(([t, dx, dy]) => c.fillText(t as string, x + (dx as number) * R * 1.2, y + (dy as number) * R * 1.2 + u * 0.04));
  }
  { // the title, on a scroll, and the measure under it
    const [x, y] = cart, w = 6.4, h = 1.55, q = (a: number[][]) => a.map(p => [(x + p[0]) * u, (y + p[1]) * u] as P2), arc = (y0: number, k: number, x0 = -w, x1 = w) => { const p: number[][] = []; for (let i = 0; i <= 14; i++) { const t = i / 14 * 2 - 1; p.push([x0 + (x1 - x0) * i / 14, y0 + k * t * t]); } return p; };
    for (const s of [-1, 1]) { const tail = q([[s * (w - 1.1), -h + 1.0], [s * (w + 0.75), -h + 1.35], [s * (w + 0.2), 0.75], [s * (w + 0.85), h + 0.7], [s * (w - 1.1), h + 0.45]]); fill(tail, 'rgba(214,182,122,.98)'); pen([...tail, tail[0]], 0.04, ink(0.8), 0.01); fill(q([[s * (w - 1.1), h - 0.1], [s * (w - 1.1), h + 0.45], [s * w, h + 0.42]]), ink(0.6)); }
    const top = arc(-h, 0.42), low = arc(h - 0.42, 0.42).reverse(), face = q([...top, ...low]); fill(face, 'rgba(245,232,200,.99)'); pen([...face, face[0], face[1]], 0.05, ink(0.88), 0); pen(q(arc(-h + 0.2, 0.42, -w + 0.2, w - 0.2)), 0.018, red(0.7), 0); pen(q(arc(h - 0.62, 0.42, -w + 0.2, w - 0.2)), 0.018, red(0.7), 0);
    let size = u * 1.62; c.font = GOTH.replace('$', String(size)); size *= Math.min(1, (w * 2 - 1.6) * u / (c.measureText(inp.title).width + inp.title.length * u * 0.05)); bow(inp.title, x * u, (y - 0.02) * u + size * 0.24, size, u * 0.05, u * 0.3, ink(0.92), GOTH);
    // how far word rides in a month: the measure that matters most to those who wait for it
    const L = 8, bx = x - L / 2, by = y + h + 1.15; for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? skin(1) : ink(0.8); c.fillRect((bx + i * 2) * u, by * u, 2 * u, 0.2 * u); } c.strokeStyle = ink(0.85); c.lineWidth = u * 0.03; c.strokeRect(bx * u, by * u, L * u, 0.2 * u);
    c.font = SCRIPT.replace('$', String(u * 0.56)); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = ink(0.85); c.fillText('as far as word rides in a month', x * u, (by + 0.86) * u);
  }
  mug((S.w * (0.3 + 0.4 * r())) * u, (S.h - 3.1) * u, 1.5);

  // the ruled frame
  const F = (d: number, w: number, a: number) => { c.strokeStyle = ink(a); c.lineWidth = Math.max(0.8, w * u); c.strokeRect(d * u, d * u, W - 2 * d * u, H - 2 * d * u); };
  F(1.7, 0.035, 0.7); F(2.05, 0.035, 0.7); F(2.18, 0.015, 0.55);
  c.fillStyle = ink(0.68); for (let x = 1.7, i = 0; x < S.w - 1.75; x += 1, i++) if (i % 2) { const w = Math.min(1, S.w - 1.7 - x) * u; c.fillRect(x * u, 1.7 * u, w, 0.35 * u); c.fillRect(x * u, H - 2.05 * u, w, 0.35 * u); }
  for (let y = 1.7, i = 0; y < S.h - 1.75; y += 1, i++) if (i % 2) { const h = Math.min(1, S.h - 1.7 - y) * u; c.fillRect(1.7 * u, y * u, 0.35 * u, h); c.fillRect(W - 2.05 * u, y * u, 0.35 * u, h); }

  // the edge of the skin: worn, browned, and torn in two or three places
  const rim: P2[] = [], step = 0.16, wear = (t: number) => 0.32 + (fbm(t * 0.55, 3.3, 3) - 0.5) * 0.9 + (fbm(t * 3.1, 9.1, 2) - 0.5) * 0.24, tears = Array.from({ length: 5 }, () => [r() * 2 * (S.w + S.h), 0.35 + r() * 0.8]);
  const cut = (t: number) => { let d = Math.max(0.04, wear(t)); for (const [at, deep] of tears) d += deep * Math.max(0, 1 - Math.abs(t - at) / 0.34); return d; };
  for (let x = 0; x < S.w; x += step) rim.push([x * u, cut(x) * u]); for (let y = 0; y < S.h; y += step) rim.push([W - cut(S.w + y) * u, y * u]);
  for (let x = S.w; x > 0; x -= step) rim.push([x * u, H - cut(S.w + S.h + S.w - x) * u]); for (let y = S.h; y > 0; y -= step) rim.push([cut(2 * S.w + 2 * S.h - y) * u, y * u]);
  const edge = () => { c.beginPath(); rim.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); };
  for (const [w, a] of [[5.5, 0.05], [3.6, 0.07], [2.2, 0.09], [1.2, 0.12], [0.6, 0.18], [0.24, 0.34], [0.09, 0.5]]) { edge(); c.strokeStyle = `rgba(92,50,18,${a})`; c.lineWidth = w * u; c.stroke(); }
  c.globalCompositeOperation = 'destination-in'; edge(); c.fillStyle = '#000'; c.fill(); c.globalCompositeOperation = 'source-over';
  return cv;
}
