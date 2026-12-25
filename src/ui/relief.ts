// The relief map: the known world modelled as lit terrain in WebGL 2, standing up out of the great chart on the table.
// Heights, forests, settlements, roads, and water are all generated here from the provinces a house has mapped; no
// model is loaded. Land the house has not mapped is never read: there the sheet lies flat, and shows what the chart
// shows, which is hearsay (see chart.ts).
import type { Sheet } from './chart';

export interface ReliefCell { t: string; river: boolean; road: boolean; vis: boolean }
export interface ReliefSite { x: number; y: number; kind: string; mine: boolean; color: string; lair?: boolean; ruin?: boolean }
export interface ReliefInput {
  w: number; h: number; seed: number;
  /** A province the house has mapped, or null when it has not. */
  cell: (x: number, y: number) => ReliefCell | null;
  sites: ReliefSite[];
  /** Whose country a province is, as far as the house can tell: a colour, or nothing. */
  owner?: (x: number, y: number) => string | null;
}
export interface Camera { x: number; z: number; s: number; yaw: number }
export interface Marks {
  time: number; night: number; hover: [number, number] | null; sel: [number, number] | null; spot: [number, number] | null;
  /** How much of the winter's snow lies, and how far the leaves have turned, each from 0 to 1. */
  snow: number; fall: number;
}
export interface Relief {
  setWorld: (inp: ReliefInput) => void;
  /** The inked sheet the land stands on, and where it lies on the table. */
  setSheet: (cv: HTMLCanvasElement, at: Sheet) => void;
  /** The top of the table round the sheet. */
  setTable: (im: HTMLImageElement) => void;
  /** Sets the eye without drawing, so a point can be found under the new view. */
  aim: (cam: Camera) => void;
  render: (cam: Camera, m: Marks) => void;
  /** How many pixels a province is wide at the depth `project` gave. */
  unit: (w: number) => number;
  /** World point to CSS pixels in the canvas; the third number is positive when the point is in front of the eye. */
  project: (x: number, y: number, z: number) => [number, number, number];
  /** The point of the flat ground under a pixel. */
  ground: (px: number, py: number) => [number, number];
  /** The province under a pixel, hills and all. */
  pick: (px: number, py: number) => [number, number] | null;
  heightAt: (x: number, z: number) => number;
  pitch: () => number;
  dispose: () => void;
}

type V3 = number[];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mul = (a: Float32Array, b: Float32Array) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };

// ---------- steady noise ----------
let OX = 0, OZ = 0; // each world's own corner of the noise
const hash2 = (x: number, y: number) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const vnoise = (x: number, y: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
const fbm = (x: number, y: number, o = 4) => { let s = 0, a = 0.5, f = 1, n = 0; x += OX; y += OZ; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, y * f); n += a; a *= 0.5; f *= 2.03; } return s / n; };
const ridged = (x: number, y: number) => { let s = 0, a = 0.5, f = 1, n = 0; x += OX; y += OZ; for (let i = 0; i < 4; i++) { const v = 1 - Math.abs(2 * vnoise(x * f + 17.3, y * f + 5.1) - 1); s += a * v * v; n += a; a *= 0.5; f *= 2.1; } return s / n; };
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const lin = (hex: string): V3 => [1, 3, 5].map(i => Math.pow(parseInt(hex.slice(i, i + 2), 16) / 255, 2.2));
const mix3 = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const rng = (seed: number) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---------- the land: a height and a ground colour for each kind of province ----------
const K = {
  grass: lin('#8ea24a'), wheat: lin('#c8b257'), forest: lin('#4c7738'), deep: lin('#315a2d'), hill: lin('#a59a56'), hill2: lin('#8b7c4b'),
  rock: lin('#87868c'), rock2: lin('#6c6b73'), snow: lin('#f1f4f7'), moor: lin('#8b7b69'), heather: lin('#8f6b8b'), fen: lin('#5f8964'), fen2: lin('#3f7367'),
  ash: lin('#7b6f69'), ash2: lin('#59504d'), bed: lin('#8d9a84'), sand: lin('#d3c492'),
};
interface Kind { h: (x: number, z: number) => number; c: (x: number, z: number) => V3; base: number }
const T: Record<string, Kind> = {
  water: { base: -0.02, h: (x, z) => -0.09 - 0.17 * fbm(x * 0.9 + 3, z * 0.9 + 9, 3), c: () => K.bed },
  swamp: { base: 0.0, h: (x, z) => 0.008 + 0.06 * (fbm(x * 2.6 + 11, z * 2.6 + 2, 3) - 0.47), c: (x, z) => mix3(K.fen, K.fen2, sstep(0.35, 0.65, fbm(x * 3 + 4, z * 3, 3))) },
  plains: { base: 0.03, h: (x, z) => 0.035 + 0.035 * fbm(x * 1.4, z * 1.4, 3), c: (x, z) => mix3(K.grass, K.wheat, sstep(0.42, 0.6, fbm(x * 1.9 + 8, z * 1.9 + 3, 3))) },
  moor: { base: 0.06, h: (x, z) => 0.07 + 0.08 * fbm(x * 1.8 + 5, z * 1.8, 3), c: (x, z) => mix3(K.moor, K.heather, sstep(0.4, 0.62, fbm(x * 3.3, z * 3.3 + 6, 3))) },
  forest: { base: 0.045, h: (x, z) => 0.05 + 0.05 * fbm(x * 1.6 + 9, z * 1.6 + 4, 3), c: () => K.forest },
  deep: { base: 0.06, h: (x, z) => 0.07 + 0.07 * fbm(x * 1.6 + 2, z * 1.6 + 14, 3), c: () => K.deep },
  hills: { base: 0.1, h: (x, z) => 0.09 + 0.27 * Math.pow(fbm(x * 2.1 + 1.7, z * 2.1 + 8.3, 4), 1.3) + 0.03 * fbm(x * 6, z * 6, 2), c: (x, z) => mix3(K.hill, K.hill2, fbm(x * 2.6, z * 2.6 + 9, 3)) },
  mountain: { base: 0.14, h: (x, z) => 0.2 + 0.66 * ridged(x * 1.25, z * 1.25) + 0.06 * fbm(x * 5, z * 5, 2), c: (x, z) => mix3(K.rock, K.rock2, fbm(x * 4, z * 4, 3)) },
  waste: { base: 0.05, h: (x, z) => 0.05 + 0.07 * fbm(x * 2.2 + 13, z * 2.2, 3), c: (x, z) => mix3(K.ash, K.ash2, sstep(0.38, 0.62, fbm(x * 3.5 + 1, z * 3.5 + 21, 3))) },
};
const GUESS = ['plains', 'forest', 'hills', 'mountain', 'moor', 'waste'], DENS: Record<string, number> = { forest: 1, deep: 1.5, hills: 0.07, plains: 0.03, moor: 0.035, mountain: 0.03, swamp: 0.04 };
const WALL = [lin('#ddd4bf'), lin('#cfc4aa'), lin('#e6dfcf')], ROOF = [lin('#9c5a3c'), lin('#8a6a40'), lin('#a8553a'), lin('#7d5a3a')], STONE = lin('#a9a59b'), STONE2 = lin('#8f8b83'), SLATE = lin('#5d6470'), WOOD = lin('#5a4634');
const GREEN = [lin('#2f5b33'), lin('#3a6a37'), lin('#284f31')], LEAF = [lin('#4f8a3c'), lin('#5d9440'), lin('#6b8f3a'), lin('#44803a')];
const DIR8 = [[1, 0], [0, 1], [1, 1], [-1, 1], [-1, 0], [0, -1], [-1, -1], [1, -1]];

interface World {
  X0: number; Z0: number; EW: number; EH: number; N: number; GW: number; GH: number; cols: number[];
  tv: Float32Array; ti: Uint32Array; field: Float32Array; own: Uint8Array; ob: Float32Array; wb: Float32Array; glow: Float32Array; con: Float32Array; leaf: Float32Array;
  sun: V3; heightAt: (x: number, z: number) => number;
}

function buildWorld(inp: ReliefInput): World | null {
  let ax = inp.w, ay = inp.h, bx = -1, by = -1;
  for (let y = 0; y < inp.h; y++) for (let x = 0; x < inp.w; x++) if (inp.cell(x, y)) { ax = Math.min(ax, x); bx = Math.max(bx, x); ay = Math.min(ay, y); by = Math.max(by, y); }
  if (bx < 0) return null;
  OX = (Math.abs(inp.seed) % 977) * 0.731; OZ = (Math.abs(inp.seed) % 613) * 0.419;
  const PAD = 5, X0 = ax - PAD, Z0 = ay - PAD, EW = bx - ax + 1 + 2 * PAD, EH = by - ay + 1 + 2 * PAD, N = EW * EH > 4200 ? 6 : 8, GW = EW * N + 1, GH = EH * N + 1, n = GW * GH;
  const id = (ix: number, iz: number) => (iz - Z0) * EW + (ix - X0), inside = (ix: number, iz: number) => ix >= X0 && iz >= Z0 && ix < X0 + EW && iz < Z0 + EH;
  // what the house knows, province by province
  const cells: (ReliefCell | null)[] = new Array(EW * EH).fill(null), kind: (string | null)[] = new Array(EW * EH).fill(null);
  for (let iz = Z0; iz < Z0 + EH; iz++) for (let ix = X0; ix < X0 + EW; ix++) { const c = ix >= 0 && iz >= 0 && ix < inp.w && iz < inp.h ? inp.cell(ix, iz) : null; if (c && T[c.t]) { cells[id(ix, iz)] = c; kind[id(ix, iz)] = c.t; } }
  const known = (ix: number, iz: number) => inside(ix, iz) && !!cells[id(ix, iz)];
  // the slope down to the sheet is made of the last land that was seen, carried on a little way
  for (let pass = 0; pass < 2; pass++) {
    const add: [number, string][] = [];
    for (let iz = Z0; iz < Z0 + EH; iz++) for (let ix = X0; ix < X0 + EW; ix++) { if (kind[id(ix, iz)]) continue; for (const [dx, dz] of DIR8) { const t = inside(ix + dx, iz + dz) && kind[id(ix + dx, iz + dz)]; if (t) { add.push([id(ix, iz), t]); break; } } }
    for (const [k, t] of add) kind[k] = t;
  }
  for (let iz = Z0; iz < Z0 + EH; iz++) for (let ix = X0; ix < X0 + EW; ix++) if (!kind[id(ix, iz)]) { const v = fbm(ix * 0.31 + 71.3, iz * 0.31 + 12.9, 2); kind[id(ix, iz)] = v < 0.36 ? 'water' : GUESS[Math.min(5, Math.floor((v - 0.36) / 0.055))]; }
  const kindAt = (ix: number, iz: number) => (inside(ix, iz) ? kind[id(ix, iz)]! : 'plains');
  // province edges wander, so the land does not show the squares it is counted in
  const blend = (x: number, z: number): [string, number, boolean][] => {
    const px = x + (fbm(x * 1.7 + 31.4, z * 1.7 + 7.9, 3) - 0.5) * 0.8, pz = z + (fbm(x * 1.7 + 3.1, z * 1.7 + 47.2, 3) - 0.5) * 0.8;
    const fx = px - 0.5, fz = pz - 0.5, ix = Math.floor(fx), iz = Math.floor(fz), tx = sstep(0.22, 0.78, fx - ix), tz = sstep(0.22, 0.78, fz - iz);
    const c = (i: number, j: number, w: number): [string, number, boolean] => [kindAt(i, j), w, known(i, j)];
    return [c(ix, iz, (1 - tx) * (1 - tz)), c(ix + 1, iz, tx * (1 - tz)), c(ix, iz + 1, (1 - tx) * tz), c(ix + 1, iz + 1, tx * tz)];
  };

  const H = new Float32Array(n), E = new Float32Array(n), C = new Float32Array(n * 3), WAT = new Float32Array(n), FEN = new Float32Array(n), ROCK = new Float32Array(n), SNOW = new Float32Array(n), ARA = new Float32Array(n), SHD = new Float32Array(n), BUSY = new Uint8Array(n);
  const wx = (i: number) => X0 + i / N, wz = (j: number) => Z0 + j / N;
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const x = wx(i), z = wz(j), k = j * GW + i; let h = 0, e = 0; const c = [0, 0, 0];
    for (const [t, w, kn] of blend(x, z)) {
      if (w <= 0) continue; const tt = T[t], cc = tt.c(x, z);
      h += w * tt.h(x, z); c[0] += w * cc[0]; c[1] += w * cc[1]; c[2] += w * cc[2];
      if (kn) e += w; if (kn && t === 'plains') ARA[k] += w; if (t === 'water') WAT[k] += w; if (t === 'swamp') FEN[k] += w; if (t === 'mountain') { ROCK[k] += w; SNOW[k] += w; } if (t === 'hills') ROCK[k] += 0.45 * w;
    }
    // what is known rises out of the sheet; the rest lies flat on it
    H[k] = h * sstep(0.28, 0.86, e); E[k] = e; C[k * 3] = c[0]; C[k * 3 + 1] = c[1]; C[k * 3 + 2] = c[2];
  }
  const at = (A: Float32Array, x: number, z: number) => {
    const gx = Math.min(GW - 1.001, Math.max(0, (x - X0) * N)), gz = Math.min(GH - 1.001, Math.max(0, (z - Z0) * N)), i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, k = j * GW + i;
    return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + GW] * (1 - u) + A[k + GW + 1] * u) * v;
  };
  // every vertex within a radius of a point, for flattening, carving, and marking
  const around = (cx: number, cz: number, rad: number, fn: (k: number, d: number) => void) => {
    const i0 = Math.max(0, Math.floor((cx - rad - X0) * N)), i1 = Math.min(GW - 1, Math.ceil((cx + rad - X0) * N)), j0 = Math.max(0, Math.floor((cz - rad - Z0) * N)), j1 = Math.min(GH - 1, Math.ceil((cz + rad - Z0) * N));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(wx(i) - cx, wz(j) - cz); if (d < rad) fn(j * GW + i, d); }
  };

  // level ground under each holding, a mound under a castle, and tilled fields round both
  const NEAR = new Float32Array(n);
  const sites = inp.sites.filter(s => known(s.x, s.y)).map(s => ({ ...s, cx: s.x + 0.5, cz: s.y + 0.5, y: 0 }));
  for (const s of sites) {
    s.y = Math.max(0.03, at(H, s.cx, s.cz)) + (s.kind === 'castle' ? 0.06 : 0);
    const rad = s.lair ? 0.2 : s.kind === 'city' ? 0.46 : s.kind === 'town' ? 0.4 : 0.32;
    around(s.cx, s.cz, rad, (k, d) => { H[k] = mix(s.y, H[k], sstep(rad * 0.55, rad, d)); });
    if (!s.lair) around(s.cx, s.cz, 1.05, (k, d) => { NEAR[k] = Math.max(NEAR[k], 1 - sstep(0.5, 1.05, d)); });
  }

  // rivers and roads run from province to province; a river also cuts its valley
  const net = (pick: (c: ReliefCell) => boolean, sea: boolean) => {
    const out: number[][][] = [];
    for (let iz = Z0; iz < Z0 + EH; iz++) for (let ix = X0; ix < X0 + EW; ix++) {
      const c = cells[inside(ix, iz) ? id(ix, iz) : 0]; if (!c || !pick(c)) continue;
      const has = (x: number, z: number) => { const q = known(x, z) ? cells[id(x, z)] : null; return !!q && pick(q); };
      for (const [dx, dz] of DIR8) {
        const nx = ix + dx, nz = iz + dz; if (!known(nx, nz)) continue;
        const same = has(nx, nz), toSea = sea && cells[id(nx, nz)]!.t === 'water';
        if (!same && !toSea) continue;
        if (same && (dz < 0 || (dz === 0 && dx < 0))) continue;
        if (dx && dz && (has(nx, iz) || has(ix, nz))) continue;
        if (toSea && !same && dx && dz) continue;
        const k = toSea && !same ? 0.55 : 1, jx = (hash2(ix + nx, iz + nz + 21) - 0.5) * 0.3, jz = (hash2(ix + nx + 22, iz + nz) - 0.5) * 0.3;
        const a = [ix + 0.5, iz + 0.5], b = [a[0] + dx * k, a[1] + dz * k], m = [a[0] + dx * k * 0.5 + jx, a[1] + dz * k * 0.5 + jz], pts: number[][] = [];
        for (let q = 0; q <= 8; q++) { const t = q / 8, u = 1 - t; pts.push([u * u * a[0] + 2 * u * t * m[0] + t * t * b[0], u * u * a[1] + 2 * u * t * m[1] + t * t * b[1]]); }
        out.push(pts);
      }
    }
    return out;
  };
  const rivers = net(c => c.river && c.t !== 'water', true), roads = net(c => c.road && c.t !== 'water', false);
  const baseAt = (x: number, z: number) => { // the lie of the land without its bumps, so a river keeps an even fall
    const fx = x - 0.5, fz = z - 0.5, ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz, b = (i: number, j: number) => T[kindAt(i, j)].base;
    return (b(ix, iz) * (1 - u) + b(ix + 1, iz) * u) * (1 - v) + (b(ix, iz + 1) * (1 - u) + b(ix + 1, iz + 1) * u) * v;
  };
  const H0 = H.slice(), beds = rivers.map(pts => pts.map(p => Math.max(-0.02, Math.min(baseAt(p[0], p[1]) - 0.02, at(H0, p[0], p[1]) - 0.015))));
  rivers.forEach((pts, r) => pts.forEach((p, q) => { const b = beds[r][q]; around(p[0], p[1], 0.3, (k, d) => { if (H0[k] > b) H[k] = Math.min(H[k], b + (H0[k] - b) * sstep(0.05, 0.3, d)); if (d < 0.14) BUSY[k] = 1; }); }));
  for (const pts of roads) for (const p of pts) around(p[0], p[1], 0.08, k => { BUSY[k] = 1; });

  // dry land never dips under the sheet, or the vellum would show through it in flecks
  for (let k = 0; k < n; k++) if (E[k] > 0.28 && WAT[k] < 0.02 && FEN[k] < 0.35) H[k] = Math.max(H[k], 0.004);

  // normals, a little shade in the hollows, and the shadows the sun throws
  const SUN = norm([-0.62, 0.55, 0.36]), NRM = new Float32Array(n * 3), SH = new Float32Array(n);
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const k = j * GW + i, l = H[j * GW + Math.max(0, i - 1)], r = H[j * GW + Math.min(GW - 1, i + 1)], u = H[Math.max(0, j - 1) * GW + i], d = H[Math.min(GH - 1, j + 1) * GW + i];
    const v = norm([(l - r) * N / 2, 1, (u - d) * N / 2]); NRM[k * 3] = v[0]; NRM[k * 3 + 1] = v[1]; NRM[k * 3 + 2] = v[2];
  }
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const k = j * GW + i, x = wx(i), z = wz(j), y = H[k] + 0.004; let s = 1;
    for (let t = 0.06; t < 1.7; t += 0.06) { const hh = at(H, x + SUN[0] * t, z + SUN[2] * t), py = y + SUN[1] * t; if (hh > py) { s = 0; break; } s = Math.min(s, 9 * (py - hh) / t); if (py > 0.95) break; }
    SH[k] = Math.max(0, Math.min(1, s));
  }
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const k = j * GW + i, x = wx(i), z = wz(j), h = H[k], slope = 1 - NRM[k * 3 + 1];
    let c: V3 = [C[k * 3], C[k * 3 + 1], C[k * 3 + 2]];
    c = mix3(c, mix3(K.rock, K.rock2, fbm(x * 5, z * 5, 2)), sstep(0.1, 0.3, slope) * Math.min(1, ROCK[k] * 1.3));
    c = mix3(c, K.snow, Math.min(1, SNOW[k] * 1.4) * sstep(0.6, 0.76, h + 0.05 * fbm(x * 7, z * 7, 2)) * (1 - sstep(0.22, 0.5, slope)));
    if (WAT[k] > 0.04) c = mix3(c, K.sand, (1 - sstep(0.0, 0.035, Math.abs(h - 0.006))) * sstep(0.04, 0.2, WAT[k]) * E[k]);
    const i2 = Math.min(GW - 1, i + 2), i0 = Math.max(0, i - 2), j2 = Math.min(GH - 1, j + 2), j0 = Math.max(0, j - 2);
    const ao = Math.max(0.72, Math.min(1.1, 1 + (h - (H[j * GW + i0] + H[j * GW + i2] + H[j0 * GW + i] + H[j2 * GW + i]) / 4) * 9));
    C[k * 3] = c[0] * ao; C[k * 3 + 1] = c[1] * ao; C[k * 3 + 2] = c[2] * ao;
  }

  // ---------- things standing on the land ----------
  const ob: number[] = [], glow: number[] = [];
  const splat = (x: number, z: number, amt: number) => { const gx = (x - X0) * N, gz = (z - Z0) * N, i = Math.floor(gx), j = Math.floor(gz); if (i < 0 || j < 0 || i >= GW - 1 || j >= GH - 1) return; const u = gx - i, v = gz - j, k = j * GW + i; SHD[k] += amt * (1 - u) * (1 - v); SHD[k + 1] += amt * u * (1 - v); SHD[k + GW] += amt * (1 - u) * v; SHD[k + GW + 1] += amt * u * v; };
  const cast = (x: number, z: number, h: number, amt: number) => { for (const f of [0.2, 0.55, 0.9]) splat(x - SUN[0] / SUN[1] * h * f, z - SUN[2] / SUN[1] * h * f, amt * N / 14); };
  interface Opt { sh: number; kind?: number; sway?: number }
  const V = (p: V3, nn: V3, c: V3, o: Opt, u = 0, v = 0) => { ob.push(p[0], p[1], p[2], nn[0], nn[1], nn[2], c[0], c[1], c[2], 1, o.sh, o.kind || 0, o.sway || 0, u, v); };
  const tri = (a: V3, b: V3, c: V3, col: V3, o: Opt, hint: V3) => { let nn = norm(cross(sub(b, a), sub(c, a))); if (dot(nn, sub(a, hint)) < 0) nn = [-nn[0], -nn[1], -nn[2]]; V(a, nn, col, o); V(b, nn, col, o); V(c, nn, col, o); };
  const quad = (a: V3, b: V3, c: V3, d: V3, col: V3, o: Opt, hint: V3) => { tri(a, b, c, col, o, hint); tri(a, c, d, col, o, hint); };
  const rot = (cx: number, cz: number, r: number) => { const s = Math.sin(r), c = Math.cos(r); return (x: number, y: number, z: number): V3 => [cx + x * c - z * s, y, cz + x * s + z * c]; };
  const box = (cx: number, y0: number, cz: number, w: number, h: number, d: number, r: number, col: V3, o: Opt) => {
    const P = rot(cx, cz, r), hint = [cx, y0 + h / 2, cz], a = P(-w / 2, y0, -d / 2), b = P(w / 2, y0, -d / 2), c = P(w / 2, y0, d / 2), e = P(-w / 2, y0, d / 2);
    const up = (p: V3): V3 => [p[0], y0 + h, p[2]], A = up(a), B = up(b), Cc = up(c), Ee = up(e);
    quad(a, b, B, A, col, o, hint); quad(b, c, Cc, B, col, o, hint); quad(c, e, Ee, Cc, col, o, hint); quad(e, a, A, Ee, col, o, hint); quad(A, B, Cc, Ee, col, o, [cx, y0, cz]);
  };
  const gable = (cx: number, y0: number, cz: number, w: number, h: number, d: number, r: number, col: V3, o: Opt) => {
    const P = rot(cx, cz, r), hint = [cx, y0 - 0.05, cz], a = P(-w / 2, y0, -d / 2), b = P(w / 2, y0, -d / 2), c = P(w / 2, y0, d / 2), e = P(-w / 2, y0, d / 2), r1 = P(0, y0 + h, -d / 2), r2 = P(0, y0 + h, d / 2);
    quad(a, r1, r2, e, col, o, hint); quad(b, c, r2, r1, col, o, hint); tri(a, b, r1, col, o, hint); tri(e, r2, c, col, o, hint);
  };
  const pyr = (cx: number, y0: number, cz: number, w: number, h: number, r: number, col: V3, o: Opt) => {
    const P = rot(cx, cz, r), hint = [cx, y0 - 0.05, cz], a = P(-w / 2, y0, -w / 2), b = P(w / 2, y0, -w / 2), c = P(w / 2, y0, w / 2), e = P(-w / 2, y0, w / 2), t = [cx, y0 + h, cz];
    tri(a, b, t, col, o, hint); tri(b, c, t, col, o, hint); tri(c, e, t, col, o, hint); tri(e, a, t, col, o, hint);
  };
  const flag = (x: number, y: number, z: number, hgt: number, c: V3, o: Opt) => {
    box(x, y, z, 0.008, hgt, 0.008, 0, WOOD, o);
    const w = hgt * 0.62, fh = hgt * 0.36, y1 = y + hgt, y0 = y1 - fh, P = (u: number, yy: number) => { ob.push(x + u * w, yy, z, 0, 0, 1, c[0], c[1], c[2], 1, o.sh, 3, u, u, 0); };
    P(0, y0); P(1, y0 + fh * 0.12); P(1, y1 - fh * 0.12); P(0, y0); P(1, y1 - fh * 0.12); P(0, y1);
  };
  const disc = (x: number, y: number, z: number, r: number, type: number) => { for (let q = 0; q < 14; q++) { const a0 = q / 14 * 6.2832, a1 = (q + 1) / 14 * 6.2832; glow.push(x, y, z, 0, 0, type, x + Math.cos(a0) * r, y, z + Math.sin(a0) * r, Math.cos(a0), Math.sin(a0), type, x + Math.cos(a1) * r, y, z + Math.sin(a1) * r, Math.cos(a1), Math.sin(a1), type); } };
  for (const s of sites) {
    const rnd = rng(s.x * 97 + s.y * 31 + 7), o: Opt = { sh: Math.max(0.35, at(SH, s.cx, s.cz)) }, r0 = (rnd() - 0.5) * 0.5, lit: Opt = { sh: o.sh, kind: 1 }, col = lin(s.color);
    if (s.lair) {
      const y = at(H, s.cx, s.cz) - 0.004;
      if (s.ruin) { for (let k = 0; k < 6; k++) { const a = k * 1.047, x = s.cx + Math.cos(a) * 0.08, z = s.cz + Math.sin(a) * 0.08; box(x, at(H, x, z) - 0.004, z, 0.022, 0.03 + rnd() * 0.08, 0.022, a, lin('#cdc8ba'), o); } box(s.cx, y, s.cz, 0.09, 0.012, 0.03, 0.4, lin('#bdb8aa'), o); }
      else { for (let k = 0; k < 5; k++) { const a = k * 1.257 + 0.3, x = s.cx + Math.cos(a) * 0.06, z = s.cz + Math.sin(a) * 0.06; pyr(x, at(H, x, z) - 0.004, z, 0.07 + rnd() * 0.04, 0.07 + rnd() * 0.07, rnd() * 3, lin('#2b2530'), o); } disc(s.cx, y + 0.05, s.cz, 0.42, 1); }
      continue;
    }
    const house = (x: number, z: number, r: number, k: number) => {
      const y = at(H, x, z) - 0.004, w = 0.042 * k, d = 0.06 * k, h = 0.028 * k; cast(x, z, 0.05 * k, 0.3);
      box(x, y, z, w, h, d, r, WALL[Math.floor(rnd() * 3)], lit); gable(x, y + h, z, w * 1.2, 0.026 * k, d * 1.1, r, ROOF[Math.floor(rnd() * 4)], o);
    };
    const scatter = (count: number, rad: number, keep = 0) => { let made = 0, tries = 0; while (made < count && tries++ < 200) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * rad, x = s.cx + Math.cos(a) * d, z = s.cz + Math.sin(a) * d; if (keep && d < keep) continue; house(x, z, r0 + (rnd() < 0.5 ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.3, 0.85 + rnd() * 0.4); made++; } };
    const ringWall = (side: number, hgt: number, thick: number, towers: number) => {
      const P = rot(s.cx, s.cz, r0), hs = side / 2;
      for (let k = 0; k < 4; k++) { const a = r0 + k * Math.PI / 2, p = rot(s.cx, s.cz, a)(0, 0, hs); box(p[0], s.y - 0.006, p[2], side + thick, hgt, thick, a, STONE, o); }
      const spots = [[-hs, -hs], [hs, -hs], [hs, hs], [-hs, hs]].concat(towers > 4 ? [[0, -hs], [hs, 0], [0, hs], [-hs, 0]] : []);
      for (const [tx, tz] of spots) { const p = P(tx, 0, tz), tw = thick * 2.6; box(p[0], s.y - 0.006, p[2], tw, hgt * 1.7, tw, r0, STONE2, o); pyr(p[0], s.y - 0.006 + hgt * 1.7, p[2], tw * 1.25, hgt * 0.9, r0, SLATE, o); }
    };
    if (s.kind === 'hamlet') scatter(4, 0.11);
    else if (s.kind === 'village') { scatter(8, 0.17, 0.05); box(s.cx, s.y - 0.004, s.cz, 0.04, 0.05, 0.075, r0, WALL[2], lit); gable(s.cx, s.y + 0.046, s.cz, 0.05, 0.035, 0.082, r0, SLATE, o); const p = rot(s.cx, s.cz, r0)(0, 0, -0.05); box(p[0], s.y - 0.004, p[2], 0.03, 0.1, 0.03, r0, WALL[1], o); pyr(p[0], s.y + 0.096, p[2], 0.04, 0.05, r0, SLATE, o); }
    else if (s.kind === 'town') { ringWall(0.4, 0.04, 0.018, 4); scatter(11, 0.16, 0.06); box(s.cx, s.y - 0.004, s.cz, 0.07, 0.11, 0.07, r0, STONE, o); pyr(s.cx, s.y + 0.106, s.cz, 0.086, 0.05, r0, ROOF[0], o); flag(s.cx, s.y + 0.15, s.cz, 0.1, col, o); }
    else if (s.kind === 'city') {
      ringWall(0.56, 0.05, 0.022, 8); scatter(20, 0.24, 0.1);
      const P = rot(s.cx, s.cz, r0), k = P(-0.05, 0, 0.02), c = P(0.07, 0, -0.03), sp = P(0.07, 0, -0.11);
      box(k[0], s.y - 0.004, k[2], 0.09, 0.15, 0.09, r0, STONE, o); pyr(k[0], s.y + 0.146, k[2], 0.11, 0.06, r0, SLATE, o); flag(k[0], s.y + 0.2, k[2], 0.12, col, o);
      box(c[0], s.y - 0.004, c[2], 0.06, 0.08, 0.14, r0, WALL[2], lit); gable(c[0], s.y + 0.076, c[2], 0.072, 0.05, 0.15, r0, SLATE, o);
      box(sp[0], s.y - 0.004, sp[2], 0.04, 0.17, 0.04, r0, WALL[1], o); pyr(sp[0], s.y + 0.166, sp[2], 0.05, 0.11, r0, SLATE, o);
    } else { ringWall(0.26, 0.06, 0.024, 4); box(s.cx, s.y - 0.004, s.cz, 0.1, 0.18, 0.1, r0, STONE2, o); pyr(s.cx, s.y + 0.176, s.cz, 0.125, 0.06, r0, SLATE, o); flag(s.cx, s.y + 0.23, s.cz, 0.13, col, o); }
    if (s.kind !== 'hamlet' && s.kind !== 'village') cast(s.cx, s.cz, 0.2, 0.6);
    disc(s.cx, s.y + 0.03, s.cz, s.kind === 'city' ? 0.75 : s.kind === 'town' ? 0.62 : 0.5, 0);
    if (s.mine) { // the amber ring round a holding of your own, laid on the ground
      const rr = s.kind === 'city' ? 0.5 : s.kind === 'town' ? 0.43 : s.kind === 'castle' ? 0.34 : 0.3, ring: V3[][] = [];
      for (let q = 0; q <= 44; q++) { const a = q / 44 * 6.2832, p = (r: number): V3 => { const x = s.cx + Math.cos(a) * r, z = s.cz + Math.sin(a) * r; return [x, at(H, x, z) + 0.012, z]; }; ring.push([p(rr - 0.016), p(rr + 0.016)]); }
      for (let q = 0; q < 44; q++) for (const p of [ring[q][0], ring[q][1], ring[q + 1][1], ring[q][0], ring[q + 1][1], ring[q + 1][0]]) ob.push(p[0], p[1], p[2], 0, 1, 0, 0, 0, 0, 1, 1, 6, 0, 0, 0);
    }
  }
  // roads: ribbons laid over the ground
  const ROAD = lin('#b9a176');
  for (const pts of roads) {
    const side = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], t = norm([b[0] - a[0], 0, b[1] - a[1]]); return [-t[2] * 0.024, t[0] * 0.024]; });
    const vert = (i: number, k: number) => { const x = pts[i][0] + side[i][0] * k, z = pts[i][1] + side[i][1] * k; ob.push(x, at(H, x, z) + 0.006, z, 0, 1, 0, ROAD[0], ROAD[1], ROAD[2], 1, Math.max(0.3, at(SH, x, z)), 5, 0, 0, 0); };
    for (let i = 0; i < pts.length - 1; i++) { vert(i, -1); vert(i, 1); vert(i + 1, 1); vert(i, -1); vert(i + 1, 1); vert(i + 1, -1); }
  }
  // trees: thick in forest and deepwood, thin elsewhere, and none where people live or travel
  const con: number[] = [], leaf: number[] = [], rnd = rng(4242 + (inp.seed | 0)), cols = bx - ax + 1, rows = by - ay + 1, clear = sites.map(s => [s.cx, s.cz, s.lair ? 0.14 : s.kind === 'city' ? 0.42 : s.kind === 'town' ? 0.34 : 0.22]);
  for (let k = 0, tries = cols * rows * 30; k < tries; k++) {
    const x = ax + rnd() * cols, z = ay + rnd() * rows; let dens = 0, deep = 0, kn = 0;
    for (const [t, w, see] of blend(x, z)) { dens += w * (DENS[t] || 0); if (t === 'deep') deep += w; if (see) kn += w; }
    if (rnd() > dens || kn < 0.7) continue;
    const y = at(H, x, z); if (y < 0.012 || y > 0.5) continue;
    if (BUSY[Math.round((z - Z0) * N) * GW + Math.round((x - X0) * N)]) continue;
    if (clear.some(c => Math.hypot(x - c[0], z - c[1]) < c[2])) continue;
    const conifer = rnd() < 0.3 + deep * 0.6, hgt = (conifer ? 0.16 : 0.115) * (0.75 + rnd() * 0.6), rad = (conifer ? 0.043 : 0.057) * (0.8 + rnd() * 0.5);
    const c = conifer ? GREEN[Math.floor(rnd() * 3)] : LEAF[Math.floor(rnd() * 4)];
    (conifer ? con : leaf).push(x, y - 0.004, z, hgt, rad, at(SH, x, z) * 0.85 + 0.15, c[0], c[1], c[2]);
    cast(x, z, hgt, 0.75);
  }
  // terrain mesh, built last so the shade of trees and walls is in the ground colour
  const STR = 15, tv = new Float32Array(n * STR);
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const k = j * GW + i, o = k * STR, dk = 1 - Math.min(0.5, SHD[k]);
    tv[o] = wx(i); tv[o + 1] = H[k]; tv[o + 2] = wz(j); tv[o + 3] = NRM[k * 3]; tv[o + 4] = NRM[k * 3 + 1]; tv[o + 5] = NRM[k * 3 + 2];
    tv[o + 6] = C[k * 3] * dk; tv[o + 7] = C[k * 3 + 1] * dk; tv[o + 8] = C[k * 3 + 2] * dk; tv[o + 9] = E[k]; tv[o + 10] = SH[k]; tv[o + 14] = ARA[k] * NEAR[k];
  }
  const ti = new Uint32Array((GW - 1) * (GH - 1) * 6); let q = 0;
  for (let j = 0; j < GH - 1; j++) for (let i = 0; i < GW - 1; i++) { const a = j * GW + i, b = a + 1, c = a + GW, d = c + 1; ti[q++] = a; ti[q++] = c; ti[q++] = b; ti[q++] = b; ti[q++] = c; ti[q++] = d; }
  // heights, what is known (upper half of the second channel) and how near it is (lower half), where the sea is, and what is in sight this month, as a texture
  // how near known land is, province by province: the ink has run a little into the vellum round it
  const far = new Float32Array(EW * EH).fill(9);
  for (let k = 0; k < EW * EH; k++) if (cells[k]) far[k] = 0;
  for (let pass = 1; pass <= 3; pass++) for (let iz = Z0; iz < Z0 + EH; iz++) for (let ix = X0; ix < X0 + EW; ix++) { if (far[id(ix, iz)] < pass) continue; for (const [dx, dz] of DIR8) if (inside(ix + dx, iz + dz) && far[id(ix + dx, iz + dz)] === pass - 1) { far[id(ix, iz)] = pass; break; } }
  const NEARNESS = [1, 1, 0.6, 0.22], nearC = (ix: number, iz: number) => (inside(ix, iz) ? NEARNESS[far[id(ix, iz)]] || 0 : 0);
  const nearAt = (x: number, z: number) => { const fx = x - 0.5, fz = z - 0.5, ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz; return (nearC(ix, iz) * (1 - u) + nearC(ix + 1, iz) * u) * (1 - v) + (nearC(ix, iz + 1) * (1 - u) + nearC(ix + 1, iz + 1) * u) * v; };
  const lit = (ix: number, iz: number) => { const c = inside(ix, iz) ? cells[id(ix, iz)] : null; return !c || c.vis ? 1 : 0; };
  const sight = (x: number, z: number) => { const fx = x - 0.5, fz = z - 0.5, ix = Math.floor(fx), iz = Math.floor(fz), u = sstep(0.1, 0.9, fx - ix), v = sstep(0.1, 0.9, fz - iz); return (lit(ix, iz) * (1 - u) + lit(ix + 1, iz) * u) * (1 - v) + (lit(ix, iz + 1) * (1 - u) + lit(ix + 1, iz + 1) * u) * v; };
  const field = new Float32Array(n * 4);
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const k = j * GW + i; field[k * 4] = H[k]; field[k * 4 + 1] = 0.5 * E[k] + 0.5 * (E[k] > 0 ? 1 : nearAt(wx(i), wz(j))); field[k * 4 + 2] = Math.min(1, WAT[k] * 3 + sstep(0.3, 0.7, FEN[k]) * 0.2); field[k * 4 + 3] = sight(wx(i), wz(j)); }
  // whose country it is, one point to a province
  const own = new Uint8Array(EW * EH * 4);
  if (inp.owner) for (let iz = Z0; iz < Z0 + EH; iz++) for (let ix = X0; ix < X0 + EW; ix++) { const c = known(ix, iz) ? inp.owner(ix, iz) : null; if (c) own.set([1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)).concat(255), id(ix, iz) * 4); }
  // water: the sea as one sheet at height 0, and each river as a ribbon in its valley
  const wb: number[] = [], ex = [X0, Z0, X0 + EW, Z0 + EH];
  for (const [x, z] of [[ex[0], ex[1]], [ex[2], ex[1]], [ex[2], ex[3]], [ex[0], ex[1]], [ex[2], ex[3]], [ex[0], ex[3]]]) wb.push(x, 0, z, -1, 0);
  rivers.forEach((pts, r) => {
    const side = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], t = norm([b[0] - a[0], 0, b[1] - a[1]]); return [-t[2] * 0.05, t[0] * 0.05]; });
    const vert = (i: number, k: number) => { wb.push(pts[i][0] + side[i][0] * k, Math.max(0.002, beds[r][i] + 0.014), pts[i][1] + side[i][1] * k, 0.085, k); };
    for (let i = 0; i < pts.length - 1; i++) { vert(i, -1); vert(i, 1); vert(i + 1, 1); vert(i, -1); vert(i + 1, 1); vert(i + 1, -1); }
  });
  return { X0, Z0, EW, EH, N, GW, GH, cols: [ax, ay, bx + 1, by + 1], tv, ti, field, own, ob: new Float32Array(ob), wb: new Float32Array(wb), glow: new Float32Array(glow), con: new Float32Array(con), leaf: new Float32Array(leaf), sun: SUN, heightAt: (x, z) => at(H, x, z) };
}

// ---------- shaders ----------
const NOISE = `
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + vec2(7.1, 3.3); a *= .5; } return s / .9375; }`;
const SWAY = `p.x += sin(uTime * 1.3 + p.x * 6.0 + p.z * 4.0) * 0.006 * sway; p.z += cos(uTime * 1.1 + p.x * 5.0 - p.z * 3.0) * 0.004 * sway;`;
const VS = `#version 300 es
  layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec3 aCol; layout(location=3) in vec4 aMisc; layout(location=4) in vec2 aUV;
  uniform mat4 uVP; uniform float uTime;
  out vec3 vW; out vec3 vN; out vec3 vC; out vec4 vM; out vec2 vUV;
  void main(){
    vec3 p = aPos; float sway = aMisc.w;
    if (aMisc.z > 2.5 && aMisc.z < 3.5) { p.z += sin(uTime * 4.2 - aUV.x * 6.0 + p.x * 3.0) * 0.016 * sway; p.y += cos(uTime * 3.1 - aUV.x * 5.0) * 0.004 * sway; }
    vW = p; vN = aNor; vC = aCol; vM = aMisc; vUV = aUV; gl_Position = uVP * vec4(p, 1.);
  }`;
// trees are one small shape drawn many times
const TVS = `#version 300 es
  layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aS; layout(location=3) in vec4 iPos; layout(location=4) in vec2 iDim; layout(location=5) in vec3 iCol;
  uniform mat4 uVP; uniform float uTime, uTree, uSnow, uFall, uLeaf;
  out vec3 vW; out vec3 vN; out vec3 vC; out vec4 vM; out vec2 vUV;
  void main(){
    vec3 p = iPos.xyz + vec3(aP.x * iDim.x, aP.y * iPos.w, aP.z * iDim.x) * uTree; float sway = aS.y;
    ${SWAY}
    // the leaves turn with the year, some trees before others, and in winter the snow lies on whatever is left
    float own = fract(iPos.x * 7.13 + iPos.z * 3.77); vec3 c = mix(iCol, mix(vec3(.42, .1, .025), vec3(.62, .33, .05), own), uLeaf * smoothstep(own * .7, own * .7 + .3, uFall));
    c = mix(c, vec3(.13, .1, .08), uLeaf * uSnow * .85); c = mix(c * mix(.62, 1.22, aS.x), vec3(.78, .84, .92), uSnow * smoothstep(.1, .9, aS.x) * mix(.8, .5, uLeaf));
    vW = p; vN = aN; vC = c; vM = vec4(1., iDim.y, 4., sway); vUV = vec2(0.); gl_Position = uVP * vec4(p, 1.);
  }`;
// The light on the table: even by day, and by night a pool of candlelight about the place being looked at.
const LAMP = `
  uniform vec3 uPool; uniform vec4 uSheet; uniform sampler2D uChart; uniform vec3 uDesk;
  float lamp(vec2 g){ vec2 d = (g - uPool.xy) / uPool.z; return mix(1.04 - .2 * min(1., dot(d, d) * .5), .1 + 1.12 * exp(-dot(d, d) * .95), uNight); }`;
// Where the known land ends: how much of it shows, and the ink that was drawn round it.
const EDGE = `
    float wob = noise(g * 2.9) * .62 + noise(g * 8.7) * .38, e = known + (wob - .5) * .36, vis = smoothstep(.47, .53, e);`;
const FS = `#version 300 es
  precision highp float;
  in vec3 vW; in vec3 vN; in vec3 vC; in vec4 vM; in vec2 vUV; out vec4 o;
  uniform sampler2D uField, uOwn; uniform vec3 uSun, uSunCol, uAmb, uFog, uCam, uGrid; uniform float uTime, uNight, uCloud, uGridA, uDist, uSnow, uFall; uniform vec2 uHover, uSel, uSpot; uniform vec4 uExt, uCols;
  ${LAMP}
  ${NOISE}
  void main(){
    int kind = int(vM.z + .5); vec3 n = normalize(vN); vec2 g = vW.xz; float known = vM.x, pool = lamp(g);
    vec4 f = texture(uField, (g - uExt.xy) / uExt.zw), own = texture(uOwn, (g - uExt.xy) / uExt.zw);
    vec3 skin = pow(texture(uChart, (g - uSheet.xy) / uSheet.zw).rgb, vec3(2.2)) * uDesk * pool;
    if (kind == 6) { vec3 c = vec3(.95, .68, .14) * (1. + .4 * uNight) * (.9 + .1 * sin(uTime * 1.5 + g.x * 3. + g.y * 5.)); o = vec4(pow(c, vec3(1. / 2.2)), 1.); return; }
    if (kind == 0 && known < .02) { // the open sheet: the wash runs out a little way from the inked line
      skin *= mix(vec3(1.), vec3(.8, .72, .6), min(1., f.g * 2.) * .5); o = vec4(pow(skin, vec3(1. / 2.2)), 1.); return;
    }
    ${EDGE}
    vec3 alb = vC;
    if (kind == 0) {
      float fine = fbm(g * 16.); alb *= .88 + .24 * fine;
      float m = vUV.y; // tilled fields round a holding, where the land is plain
      if (m > .01) {
        vec2 u = mat2(.94, .34, -.34, .94) * (g + .16 * vec2(noise(g * 2.1), noise(g * 2.1 + 9.))) * 5.2; float strip = floor(u.x);
        u.y = u.y * (.55 + .9 * hash(vec2(strip, 3.))) + 9. * hash(vec2(strip, 7.)); vec2 id = vec2(strip, floor(u.y)), fr = fract(u);
        float pick = hash(id), furrow = .94 + .06 * sin(u.x * 50.);
        vec3 crop = pick < .3 ? vec3(.62, .47, .12) : pick < .52 ? vec3(.2, .36, .08) : pick < .74 ? vec3(.36, .25, .13) : pick < .9 ? vec3(.4, .46, .12) : vec3(.5, .5, .22);
        crop = mix(crop, vec3(.3, .2, .11), uFall * step(.3, pick) * .75); // after harvest the plough goes in
        float hedge = 1. - smoothstep(.02, .07, min(min(fr.x, 1. - fr.x), min(fr.y, 1. - fr.y) * .5));
        alb = mix(alb, mix(crop * furrow, vec3(.07, .15, .05), hedge * .8), min(1., m * 1.4) * .72);
      }
      alb = mix(alb, alb * vec3(1.32, .92, .56), uFall * .5);
      alb = mix(alb, vec3(.74, .8, .89), clamp(uSnow * 1.7 - .55 * fine - .5 * wob, 0., .93) * smoothstep(.42, .8, n.y));
    }
    float ndl = kind == 3 ? .8 : clamp((dot(n, uSun) + .18) / 1.18, 0., 1.);
    float cloud = smoothstep(.5, .74, fbm(g * .3 + uTime * vec2(.024, .01)));
    float light = ndl * mix(1., vM.y, .82) * (1. - uCloud * cloud);
    vec3 col = alb * (uAmb * (.72 + .28 * n.y) + uSunCol * light) * pool;
    if (kind == 1) col += uNight * vec3(1., .66, .3) * .5 * (.82 + .18 * sin(uTime * 2.7 + g.x * 31. + g.y * 17.));
    // out of sight, the land is as it was last painted: browned, and duller than what is seen this month
    float grey = dot(col, vec3(.3, .55, .15)); col = mix(col, mix(mix(col, vec3(grey) * vec3(1.16, .98, .66), .5) * 1.06, vec3(.78, .6, .34) * uDesk * pool * (.35 + 1.1 * grey), .42), (1. - f.a) * .86);
    if (kind == 0) { // the colours of whoever holds the country, laid along its bounds
      float a = clamp(own.a + (wob - .5) * .3, 0., 1.), line = smoothstep(.36, .46, a) * (1. - smoothstep(.54, .68, a)); vec3 tint = pow(own.rgb / max(own.a, .01), vec3(2.2));
      col = mix(col, tint * (.35 + .9 * light) * pool, min(1., own.a * 3.) * (line * .62 + step(.5, a) * .07) * (1. - .5 * uSnow));
      vec3 bare = skin * mix(vec3(1.), vec3(.74, .64, .5), .55 + .45 * smoothstep(.1, .5, e)); float pen = smoothstep(.36, .46, e) * (1. - .55 * smoothstep(.5, .62, e)), pen2 = smoothstep(.17, .2, e) * (1. - smoothstep(.22, .25, e));
      col = mix(mix(bare, vec3(.045, .022, .01), pen2 * .5), col, vis); col = mix(col, vec3(.045, .022, .01) * (.4 + .6 * pool), pen * (1. - smoothstep(.54, .62, e)) * .9);
    }
    if (kind == 0 && g.x > uCols.x - .02 && g.x < uCols.z + .02 && g.y > uCols.y - .02 && g.y < uCols.w + .02) {
      vec2 d = min(fract(g), 1. - fract(g)), fw = fwidth(g), cell = floor(g); float px = min(d.x / fw.x, d.y / fw.y);
      col = mix(col, uGrid, (1. - smoothstep(0., 1.3, px)) * uGridA * vis * (1. - smoothstep(.12, .3, max(fw.x, fw.y))));
      if (cell == uHover) col = mix(col, vec3(1., .86, .4), .1 + .55 * (1. - smoothstep(0., 3., px)));
      if (cell == uSpot) col = mix(col, vec3(.95, .68, .14), .22 + .7 * (1. - smoothstep(1.5, 3.5, px)));
      if (cell == uSel) { col = mix(col, vec3(1., .97, .9), 1. - smoothstep(2.5, 4., px)); col = mix(col, vec3(.04, .02, .01), 1. - smoothstep(.8, 1.6, px)); }
    }
    col = mix(col, uFog * pool, clamp((distance(uCam, vW) - uDist) / uDist, 0., 1.) * .3 * vis);
    o = vec4(pow(col, vec3(1. / 2.2)), 1.);
  }`;
// the table: oak, and the sheet lying on it with its shadow under the torn edge
const DVS = `#version 300 es
  layout(location=0) in vec3 aPos; uniform mat4 uVP; out vec2 vG;
  void main(){ vG = aPos.xz; gl_Position = uVP * vec4(aPos, 1.); }`;
const DFS = `#version 300 es
  precision highp float;
  in vec2 vG; out vec4 o; uniform float uNight; uniform sampler2D uOak;
  ${LAMP}
  void main(){
    vec2 s = (vG - uSheet.xy) / uSheet.zw; vec4 c = texture(uChart, s); float under = textureLod(uChart, s + vec2(.0035, -.006), 4.6).a, deep = textureLod(uChart, s + vec2(.007, -.012), 6.).a;
    vec3 oak = pow(texture(uOak, vG * .07).rgb, vec3(2.2)) * mix(1.25, 1.5, uNight) * (1. - .55 * under) * (1. - .4 * deep), skin = pow(c.rgb / max(c.a, .01), vec3(2.2)) * (.9 + .1 * textureLod(uChart, s, 5.).a);
    o = vec4(pow(mix(oak, skin, c.a) * uDesk * lamp(vG), vec3(1. / 2.2)), 1.);
  }`;
const WVS = `#version 300 es
  layout(location=0) in vec3 aPos; layout(location=1) in vec2 aD; uniform mat4 uVP; out vec3 vW; out vec2 vD;
  void main(){ vW = aPos; vD = aD; gl_Position = uVP * vec4(aPos, 1.); }`;
const WFS = `#version 300 es
  precision highp float;
  in vec3 vW; in vec2 vD; out vec4 o;
  uniform sampler2D uField; uniform vec4 uExt; uniform vec3 uSun, uSunCol, uAmb, uCam, uDeep, uShallow, uSky; uniform float uTime, uNight, uCloud, uSnow;
  ${LAMP}
  ${NOISE}
  void main(){
    vec4 f = texture(uField, (vW.xz - uExt.xy) / uExt.zw); vec2 p = vW.xz, g = p; float t = uTime;
    float depth = vD.x >= 0. ? vD.x : -f.r, known = vD.x >= 0. ? 1. : max(0., f.g * 2. - 1.);
    if (depth <= 0. || known < .3 || (vD.x < 0. && f.b < .06)) discard;
    ${EDGE}
    if (vD.x < 0.) depth *= mix(15., 1., smoothstep(.22, .45, f.b)); // the pools of a fen are shallow but dark
    float n1 = fbm(p * 6. + vec2(t * .22, t * .1)), n2 = fbm(p * 11. - vec2(t * .16, -t * .19));
    vec3 n = normalize(vec3((n1 - .5) * .55 + (n2 - .5) * .3, 1., (n2 - .5) * .55 - (n1 - .5) * .3)), V = normalize(uCam - vW);
    float cloud = smoothstep(.5, .74, fbm(p * .3 + t * vec2(.024, .01)));
    vec3 col = mix(uShallow, uDeep, smoothstep(0., .2, depth)) * (uAmb * 1.25 + uSunCol * max(dot(n, uSun), 0.) * (1. - uCloud * cloud));
    col = mix(col, uSky, pow(1. - max(dot(n, V), 0.), 3.) * .55);
    float seen = smoothstep(.5, .9, known);
    float glint = smoothstep(.6, .72, noise(p * 26. + vec2(t * .7, -t * .5)) * noise(p * 19. - vec2(t * .45, t * .6)) + (n1 - .5) * .2);
    col += uSunCol * glint * .13 * (1. - cloud * .7) * seen * (1. - smoothstep(.04, .09, fwidth(p.x)));
    float foam = 1. - smoothstep(0., .011, depth - .003 - .004 * sin(t * 1.4 + n1 * 9.));
    col = mix(col, vec3(.93, .96, .97) * (1. - .55 * uNight), foam * .45 * step(vD.x, 0.) * seen * f.b);
    col = mix(col, uAmb + uSunCol * .5, uSnow * .62 * (1. - smoothstep(.02, .13, depth))) * lamp(g); // ice along the shore
    float grey = dot(col, vec3(.3, .55, .15)); col = mix(col, mix(col, vec3(grey) * vec3(1.02, .98, .82), .6) * 1.05 + vec3(.05, .04, .02) * lamp(g), (1. - f.a) * .85);
    o = vec4(pow(col, vec3(1. / 2.2)), smoothstep(0., .012, depth) * mix(.6, .96, smoothstep(0., .09, depth)) * smoothstep(.55, .66, e));
  }`;
// hearths by night and the red of a lair: soft lights laid over the land
const GVS = `#version 300 es
  layout(location=0) in vec3 aPos; layout(location=1) in vec3 aG; uniform mat4 uVP; out vec3 vG;
  void main(){ vG = aG; gl_Position = uVP * vec4(aPos, 1.); }`;
const GFS = `#version 300 es
  precision highp float;
  in vec3 vG; out vec4 o; uniform float uTime, uNight;
  void main(){
    float r = length(vG.xy), a = exp(-r * r * 5.) * (1. - smoothstep(.85, 1., r));
    vec3 c = vG.z > .5 ? vec3(.85, .12, .06) * (.25 + .6 * uNight) * (.6 + .4 * sin(uTime * 1.9)) : vec3(1., .6, .24) * .6 * uNight * (.86 + .14 * sin(uTime * 2.3 + gl_FragCoord.x * .01));
    o = vec4(c * a, 1.);
  }`;

const DAY = { sunCol: [1.36, 1.2, 0.96], amb: [0.4, 0.42, 0.46], fog: lin('#e6d7b4'), grid: [0.05, 0.03, 0.015], gridA: 0.17, cloud: 0.32, deep: lin('#2b5d78'), shallow: lin('#63a19b'), sky: lin('#d8e4ea'), desk: [1.0, 0.98, 0.94] };
const NIGHT = { sunCol: [0.98, 0.62, 0.29], amb: [0.13, 0.1, 0.1], fog: lin('#1c120a'), grid: [0.02, 0.012, 0.006], gridA: 0.2, cloud: 0.14, deep: lin('#24506a'), shallow: lin('#4f8078'), sky: lin('#8a6a40'), desk: [0.66, 0.42, 0.22] };
type Light = keyof typeof DAY;

// one tree of each habit, a unit tall and a unit wide: position, normal, shade, sway
function treeShape(conifer: boolean) {
  const v: number[] = [], mid = conifer ? 0.12 : 0.45, ny = conifer ? 0.5 : 0.25;
  for (let s = 0; s < 6; s++) {
    const a0 = s / 6 * 6.2832, a1 = (s + 1) / 6 * 6.2832, n0 = norm([Math.cos(a0), ny, Math.sin(a0)]), n1 = norm([Math.cos(a1), ny, Math.sin(a1)]);
    v.push(Math.cos(a0), mid, Math.sin(a0), n0[0], n0[1], n0[2], 0, 0.25, Math.cos(a1), mid, Math.sin(a1), n1[0], n1[1], n1[2], 0, 0.25, 0, 1, 0, 0, 1, 0, 1, 1);
    if (!conifer) v.push(Math.cos(a1), mid, Math.sin(a1), n1[0], n1[1], n1[2], 0, 0.25, Math.cos(a0), mid, Math.sin(a0), n0[0], n0[1], n0[2], 0, 0.25, 0, 0, 0, 0, -1, 0, 0, 0);
  }
  return new Float32Array(v);
}

let able: boolean | null = null;
/** Whether this machine can draw the relief at all. */
export function reliefAble() {
  if (able === null) { try { able = !!document.createElement('canvas').getContext('webgl2'); } catch { able = false; } }
  return able;
}

export function createRelief(canvas: HTMLCanvasElement): Relief | null {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!gl) return null;
  const prog = (vs: string, fs: string) => {
    const p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as [number, string][]) { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error('relief shader:', gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.linkProgram(p); const u: Record<string, WebGLUniformLocation | null> = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const name = gl.getActiveUniform(p, i)!.name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  };
  const land = prog(VS, FS), wood = prog(TVS, FS), desk = prog(DVS, DFS), water = prog(WVS, WFS), lights = prog(GVS, GFS);
  const made: { buf: WebGLBuffer[]; vao: WebGLVertexArrayObject[] } = { buf: [], vao: [] };
  const buffer = (data: Float32Array | Uint32Array, target: number = gl.ARRAY_BUFFER) => { const b = gl.createBuffer()!; gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); made.buf.push(b); return b; };
  const vao = (data: Float32Array, layout: number[], index?: Uint32Array) => {
    const v = gl.createVertexArray()!, stride = layout.reduce((a, b) => a + b, 0); gl.bindVertexArray(v); buffer(data); made.vao.push(v);
    let off = 0; layout.forEach((size, loc) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, off * 4); off += size; });
    if (index) buffer(index, gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null); return v;
  };
  const trees = (shape: Float32Array, inst: Float32Array) => {
    const v = gl.createVertexArray()!; gl.bindVertexArray(v); made.vao.push(v); buffer(shape);
    [3, 3, 2].reduce((off, size, loc) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 32, off * 4); return off + size; }, 0);
    buffer(inst);
    [4, 2, 3].reduce((off, size, i) => { gl.enableVertexAttribArray(3 + i); gl.vertexAttribPointer(3 + i, size, gl.FLOAT, false, 36, off * 4); gl.vertexAttribDivisor(3 + i, 1); return off + size; }, 0);
    gl.bindVertexArray(null); return { v, verts: shape.length / 8, count: inst.length / 9 };
  };
  // the pictures the shaders read: the lie of the land, whose it is, the chart, and the table under it
  const flat = (rgba: number[]) => { const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); return t; };
  const tex = flat([0, 0, 0, 0]), ownTex = flat([0, 0, 0, 0]), chartTex = flat([229, 209, 166, 255]), oakTex = flat([88, 56, 30, 255]);
  let sheet: Sheet = { x: -9, z: -9, w: 60, h: 48 }, table: WebGLVertexArrayObject | null = null, top = 0;
  const soft = (t: WebGLTexture, src: TexImageSource, wrap: number) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(gl.TEXTURE_2D, k, v); const fine = gl.getExtension('EXT_texture_filter_anisotropic'); if (fine) gl.texParameterf(gl.TEXTURE_2D, fine.TEXTURE_MAX_ANISOTROPY_EXT, 4); };
  const setSheet = (cv: HTMLCanvasElement, at: Sheet) => { sheet = at; soft(chartTex, cv, gl.CLAMP_TO_EDGE); };
  const setTable = (im: HTMLImageElement) => soft(oakTex, im, gl.REPEAT);
  let W: World | null = null, parts: { terrain: WebGLVertexArrayObject; objects: WebGLVertexArrayObject; water: WebGLVertexArrayObject; glow: WebGLVertexArrayObject; con: ReturnType<typeof trees>; leaf: ReturnType<typeof trees> } | null = null;
  let VP = new Float32Array(16), eye: V3 = [0, 0, 0], basis: { f: V3; s: V3; u: V3 } = { f: [0, -1, 0], s: [1, 0, 0], u: [0, 0, -1] }, cw = 1, ch = 1, pitchNow = 0.8;
  const FOV = 30 * Math.PI / 180, TH = Math.tan(FOV / 2);
  const free = () => { for (const b of made.buf) gl.deleteBuffer(b); for (const v of made.vao) gl.deleteVertexArray(v); made.buf = []; made.vao = []; parts = null; table = null; };

  const setWorld = (inp: ReliefInput) => {
    free(); W = buildWorld(inp); if (!W) return;
    const cx = W.X0 + W.EW / 2, cz = W.Z0 + W.EH / 2; 
    // the table runs out of sight on every side. It is laid in pieces, small ones in the middle: one great sheet, half of it behind the eye, is measured too roughly by some machines, and shows a seam
    const cuts = [-900, -320, -140, -80, -54, -36, -18, 0, 18, 36, 54, 80, 140, 320, 900], at: number[] = [];
    for (let i = 1; i < cuts.length; i++) for (let j = 1; j < cuts.length; j++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) at.push(cx + cuts[i - a], -0.004, cz + cuts[j - b]);
    top = at.length / 3; table = vao(new Float32Array(at), [3]);
    parts = { terrain: vao(W.tv, [3, 3, 3, 4, 2], W.ti), objects: vao(W.ob, [3, 3, 3, 4, 2]), water: vao(W.wb, [3, 2]), glow: vao(W.glow, [3, 3]), con: trees(treeShape(true), W.con), leaf: trees(treeShape(false), W.leaf) };
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, W.GW, W.GH, 0, gl.RGBA, gl.FLOAT, W.field);
    // the colours are laid in by the reach of a house: thinned where its country ends
    const own = W.own; for (let k = 0; k < own.length; k += 4) for (let i = 0; i < 3; i++) own[k + i] = own[k + i] * own[k + 3] / 255;
    for (const t of [tex, ownTex]) { gl.bindTexture(gl.TEXTURE_2D, t); if (t === ownTex) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W.EW, W.EH, 0, gl.RGBA, gl.UNSIGNED_BYTE, own); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
  };
  // the eye tips over as it comes down: nearly a plan from far off, a hillside view close in
  const pitchFor = (s: number) => mix(mix(72, 62, sstep(4, 14, s)), 43, sstep(12, 52, s)) * Math.PI / 180;
  let dist = 10;
  const aim = (cam: Camera) => {
    cw = canvas.clientWidth || 1; ch = canvas.clientHeight || 1; pitchNow = pitchFor(cam.s); dist = ch / (2 * cam.s * TH);
    const t: V3 = [cam.x, 0.05, cam.z], cp = Math.cos(pitchNow);
    eye = [t[0] + dist * Math.sin(cam.yaw) * cp, t[1] + dist * Math.sin(pitchNow), t[2] + dist * Math.cos(cam.yaw) * cp];
    const f = norm(sub(t, eye)), s = norm(cross(f, [0, 1, 0])), u = cross(s, f), k = 1 / TH, near = Math.max(0.2, dist * 0.08), far = dist * 4 + 40; basis = { f, s, u };
    VP = mul(new Float32Array([k / (cw / ch), 0, 0, 0, 0, k, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]), new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -dot(s, eye), -dot(u, eye), dot(f, eye), 1]));
  };
  const render = (cam: Camera, m: Marks) => {
    aim(cam);
    const L = (key: Light): number[] => { const a = DAY[key], b = NIGHT[key]; return typeof a === 'number' ? [mix(a, b as number, m.night)] : (a as number[]).map((v, i) => mix(v, (b as number[])[i], m.night)); };
    const fog = L('fog'), fs = fog.map(c => Math.pow(c, 1 / 2.2));
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(fs[0], fs[1], fs[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!W || !parts) return;
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); [tex, ownTex, chartTex, oakTex].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    const common = (p: ReturnType<typeof prog>) => {
      gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, VP); gl.uniform1f(p.u.uTime, m.time); gl.uniform1f(p.u.uNight, m.night); gl.uniform1f(p.u.uCloud, L('cloud')[0]); gl.uniform3fv(p.u.uSun, W!.sun); gl.uniform3fv(p.u.uSunCol, L('sunCol')); gl.uniform3fv(p.u.uAmb, L('amb')); gl.uniform3fv(p.u.uFog, fog); gl.uniform3fv(p.u.uCam, eye);
      gl.uniform4f(p.u.uExt, W!.X0, W!.Z0, W!.EW, W!.EH); gl.uniform1f(p.u.uDist, dist); gl.uniform1i(p.u.uField, 0); gl.uniform1i(p.u.uOwn, 1); gl.uniform1i(p.u.uChart, 2); gl.uniform1i(p.u.uOak, 3);
      gl.uniform4f(p.u.uSheet, sheet.x, sheet.z, sheet.w, sheet.h); gl.uniform3f(p.u.uPool, cam.x, cam.z, Math.max(5, Math.hypot(cw, ch) / cam.s * 0.52)); gl.uniform3fv(p.u.uDesk, L('desk')); gl.uniform1f(p.u.uSnow, m.snow); gl.uniform1f(p.u.uFall, m.fall);
      gl.uniform4fv(p.u.uCols, W!.cols); gl.uniform3fv(p.u.uGrid, L('grid')); gl.uniform1f(p.u.uGridA, L('gridA')[0]);
      gl.uniform2fv(p.u.uHover, m.hover || [-9, -9]); gl.uniform2fv(p.u.uSel, m.sel || [-9, -9]); gl.uniform2fv(p.u.uSpot, m.spot || [-9, -9]);
    };
    gl.disable(gl.BLEND); gl.depthMask(true);
    common(land);
    gl.bindVertexArray(parts.terrain); gl.drawElements(gl.TRIANGLES, W.ti.length, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(parts.objects); gl.drawArrays(gl.TRIANGLES, 0, W.ob.length / 15);
    if (cam.s > 11) { // from far off a wood is its colour on the ground; closer in, its trees, drawn a little large until the eye is near
      common(wood); gl.uniform1f(wood.u.uTree, Math.min(1.7, Math.max(1, 30 / cam.s)));
      for (const t of [parts.con, parts.leaf]) if (t.count) { gl.uniform1f(wood.u.uLeaf, t === parts.leaf ? 1 : 0); gl.bindVertexArray(t.v); gl.drawArraysInstanced(gl.TRIANGLES, 0, t.verts, t.count); }
    }
    if (table) { common(desk); gl.bindVertexArray(table); gl.drawArrays(gl.TRIANGLES, 0, top); }
    common(water); gl.uniform3fv(water.u.uDeep, L('deep')); gl.uniform3fv(water.u.uShallow, L('shallow')); gl.uniform3fv(water.u.uSky, L('sky'));
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(parts.water); gl.drawArrays(gl.TRIANGLES, 6, W.wb.length / 5 - 6); // rivers first, and they keep their depth so no reach is laid twice
    gl.depthMask(false); gl.drawArrays(gl.TRIANGLES, 0, 6);
    if (W.glow.length) { gl.useProgram(lights.p); gl.uniformMatrix4fv(lights.u.uVP, false, VP); gl.uniform1f(lights.u.uTime, m.time); gl.uniform1f(lights.u.uNight, m.night); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(parts.glow); gl.drawArrays(gl.TRIANGLES, 0, W.glow.length / 6); }
    gl.depthMask(true); gl.bindVertexArray(null);
  };
  const project = (x: number, y: number, z: number): [number, number, number] => { const m = VP, w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * cw, (1 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5 + 0.5)) * ch, w]; };
  const ray = (px: number, py: number) => { const nx = (px / cw) * 2 - 1, ny = 1 - (py / ch) * 2, { f, s, u } = basis, a = nx * TH * cw / ch, b = ny * TH; return norm([f[0] + s[0] * a + u[0] * b, f[1] + s[1] * a + u[1] * b, f[2] + s[2] * a + u[2] * b]); };
  const ground = (px: number, py: number): [number, number] => { const d = ray(px, py), t = d[1] < -1e-4 ? -eye[1] / d[1] : 1e4; return [eye[0] + d[0] * t, eye[2] + d[2] * t]; };
  const pick = (px: number, py: number): [number, number] | null => {
    const d = ray(px, py); if (d[1] > -1e-4) return null;
    const t1 = -eye[1] / d[1], t0 = Math.max(0, (1 - eye[1]) / d[1]), h = W ? W.heightAt : () => 0;
    for (let t = t0; t <= t1 + 0.05; t += 0.03) { const x = eye[0] + d[0] * t, y = eye[1] + d[1] * t, z = eye[2] + d[2] * t; if (y <= Math.max(0, h(x, z))) return [Math.floor(x), Math.floor(z)]; }
    return [Math.floor(eye[0] + d[0] * t1), Math.floor(eye[2] + d[2] * t1)];
  };
  return { setWorld, setSheet, setTable, aim, render, unit: w => ch / (2 * TH * w), project, ground, pick, heightAt: (x, z) => (W ? Math.max(0, W.heightAt(x, z)) : 0), pitch: () => pitchNow, dispose: () => { free(); for (const t of [tex, ownTex, chartTex, oakTex]) gl.deleteTexture(t); } };
}
