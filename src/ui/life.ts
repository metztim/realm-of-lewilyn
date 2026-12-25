// What moves on the chart whether or not anyone gives an order: carts on the roads the house knows, sails on its
// waters, birds, smoke over the roofs, fires in the camps, snow in winter, and the walker who is bringing this month's
// word from far away. None of it is counted anywhere; it is there so that the land is lived in. It is drawn on a thin
// sheet of its own over the relief, small and few, and it stands still for those who have asked for that.
import { DIRS, month, ownForces, type Game, type Position } from '../engine';
import type { Holding } from './overland';
import type { Relief } from './relief';

type C = CanvasRenderingContext2D;
type P2 = [number, number];
interface Goer { path: P2[]; at: number; pace: number; kind: 'cart' | 'folk' | 'sail'; hue: number; n: number }
interface Puff { x: number; y: number; big: number; dark: boolean }
const rng = (seed: number) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** How much snow lies in each month from Frostwane on, and how far the leaves have turned. */
const SNOW = [0.85, 0.35, 0.05, 0, 0, 0, 0, 0, 0, 0.06, 0.5, 1], FALL = [0, 0, 0, 0, 0, 0, 0.12, 0.35, 0.85, 0.85, 0.35, 0];
export const seasonOf = (g: Game) => ({ snow: SNOW[month(g)], fall: FALL[month(g)] });

export interface Life {
  setWorld: (g: Game, P: Position, sites: Holding[]) => void;
  draw: (c: C, R: Relief, W: number, H: number, s: number, now: number, night: number, still: boolean) => void;
}
export function createLife(): Life {
  let goers: Goer[] = [], puffs: Puff[] = [], fires: P2[] = [], beasts: { x: number; y: number; big: number }[] = [], words: P2[][] = [], snow = 0, fall = 0, mid: P2 = [0, 0], last = 0, span = 30;
  const flakes = Array.from({ length: 90 }, (_, i) => { const r = rng(i * 77 + 3); return { x: r(), y: r(), d: 0.4 + r() * 0.9, w: r() * 6.3 }; });
  const flocks = Array.from({ length: 3 }, (_, i) => { const r = rng(i * 131 + 9); return { a: r() * 6.3, off: r(), n: 4 + Math.floor(r() * 5), h: 0.7 + r() * 0.5, lane: (r() - 0.5) * 1.4 }; });

  const setWorld = (g: Game, P: Position, sites: Holding[]) => {
    const r = rng(g.turn * 97 + P.id * 13 + g.w), known = (x: number, y: number) => x >= 0 && y >= 0 && x < g.w && y < g.h && !!P.explored[y * g.w + x], at = (x: number, y: number) => g.map[y * g.w + x];
    const cells: { roads: P2[]; sea: P2[] } = { roads: [], sea: [] }; let sx = 0, sy = 0, n = 0, ax = 1e9, bx = 0;
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (known(x, y)) { n++; sx += x; sy += y; ax = Math.min(ax, x); bx = Math.max(bx, x); const p = at(x, y); if (p.t === 'water') cells.sea.push([x, y]); else if (p.road) cells.roads.push([x, y]); }
    mid = n ? [sx / n + 0.5, sy / n + 0.5] : [g.w / 2, g.h / 2]; span = Math.max(14, bx - ax + 8);
    // a way through provinces of one sort, never straight back on itself
    const wander = (from: P2, ok: (x: number, y: number) => boolean, len: number): P2[] => {
      const out: P2[] = [from]; const been = new Set([from[1] * g.w + from[0]]);
      while (out.length < len) { const [x, y] = out[out.length - 1], next = DIRS.map(([dx, dy]) => [x + dx, y + dy] as P2).filter(([a, b]) => known(a, b) && ok(a, b) && !been.has(b * g.w + a)); if (!next.length) break; const q = next[Math.floor(r() * next.length)]; been.add(q[1] * g.w + q[0]); out.push(q); }
      return out;
    };
    goers = [];
    const many = Math.min(9, Math.ceil(cells.roads.length / 7)), sails = Math.min(5, Math.floor(cells.sea.length / 7));
    for (let i = 0; i < many * 3 && goers.length < many; i++) { const path = wander(cells.roads[Math.floor(r() * cells.roads.length)], (x, y) => !!at(x, y).road && at(x, y).t !== 'water', 12); if (path.length >= 3) goers.push({ path, at: r() * path.length, pace: 0.05 + r() * 0.03, kind: r() < 0.6 ? 'cart' : 'folk', hue: r(), n: 1 + Math.floor(r() * 3) }); }
    for (let i = 0, k = 0; i < sails * 3 && k < sails; i++) { const path = wander(cells.sea[Math.floor(r() * cells.sea.length)], (x, y) => at(x, y).t === 'water', 9); if (path.length >= 3) { k++; goers.push({ path, at: r() * path.length, pace: 0.07 + r() * 0.03, kind: 'sail', hue: r(), n: 1 }); } }
    puffs = sites.filter(h => !h.lair && !h.stale).map(h => ({ x: h.x + 0.5, y: h.y + 0.5, big: h.kind === 'city' ? 4 : h.kind === 'town' || h.kind === 'castle' ? 3 : 2, dark: false }));
    fires = ownForces(g, P.id).filter(f => f.type === 'field').map(f => [f.x + 0.28, f.y + 0.72] as P2);
    beasts = sites.filter(h => h.lair && /^(drake|wyvern|harpy)$/.test(h.beast || '')).map(h => ({ x: h.x + 0.5, y: h.y + 0.5, big: h.beast === 'drake' ? 1.7 : h.beast === 'wyvern' ? 1.1 : 0.7 }));
    // the word that came this month is still seen upon the road, from where it began to the house's own door
    const home = g.forces[P.home] || ownForces(g, P.id)[0];
    words = home ? (P.rumours || []).filter(w => w.heard >= g.turn - (g.turn > 1 ? 0 : 1) && w.state !== 'false').slice(-3).map(w => { const a: P2 = [w.x + 0.5, w.y + 0.5], b: P2 = [home.x + 0.5, home.y + 0.5], d = Math.hypot(b[0] - a[0], b[1] - a[1]), bend = (w.id % 2 ? 1 : -1) * Math.min(3, d * 0.16), nx = -(b[1] - a[1]) / (d || 1), ny = (b[0] - a[0]) / (d || 1); return Array.from({ length: 25 }, (_, i) => { const t = i / 24, k = Math.sin(t * Math.PI) * bend + Math.sin(t * 9 + w.id) * 0.18; return [a[0] + (b[0] - a[0]) * t + nx * k, a[1] + (b[1] - a[1]) * t + ny * k] as P2; }); }).filter(p => Math.hypot(p[24][0] - p[0][0], p[24][1] - p[0][1]) > 2) : [];
    const S = seasonOf(g); snow = S.snow; fall = S.fall;
  };

  const along = (path: P2[], t: number): [number, number, number, number] => { const i = Math.min(path.length - 2, Math.max(0, Math.floor(t))), f = t - i, a = path[i], b = path[i + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, b[0] - a[0], b[1] - a[1]]; };
  const draw = (c: C, R: Relief, W: number, H: number, s: number, now: number, night: number, still: boolean) => {
    const dt = Math.min(0.3, (now - last) / 1000); last = now; const T = still ? 0 : now / 1000, dim = 1 - night * 0.42;
    const put = (x: number, y: number, h = 0) => R.project(x, R.heightAt(x, y) + h, y), seen = (q: number[], m = 20) => q[2] > 0 && q[0] > -m && q[0] < W + m && q[1] > -m && q[1] < H + m;
    c.lineCap = 'round'; c.lineJoin = 'round';

    // those who go about their own affairs
    if (s > 15) for (const G of goers) {
      if (!still) { G.at += G.pace * dt; if (G.at >= (G.path.length - 1) * 2) G.at = 0; }
      const L = G.path.length - 1, back = G.at > L, t = back ? 2 * L - G.at : G.at, [x, y, dx0] = along(G.path, t), dx = back ? -dx0 : dx0, q = put(x + 0.5, y + 0.5, 0.012); if (!seen(q)) continue;
      const u = Math.min(1.35, Math.max(0.62, R.unit(q[2]) / 40)), f = dx < 0 ? -1 : 1, bob = still ? 0 : Math.sin(T * 5 + G.hue * 9) * 0.4 * u;
      c.save(); c.translate(q[0], q[1]); c.scale(u * f, u);
      if (G.kind === 'sail') {
        c.rotate(still ? 0 : Math.sin(T * 1.3 + G.hue * 7) * 0.06); c.strokeStyle = `rgba(255,255,255,${0.4 * dim})`; c.lineWidth = 1; c.beginPath(); c.moveTo(-15, 1.5); c.lineTo(-7, 0.5); c.moveTo(-13, 3); c.lineTo(-6, 2.4); c.stroke();
        c.fillStyle = '#5a3a20'; c.beginPath(); c.moveTo(-8, -2); c.quadraticCurveTo(0, 5.5, 8.5, -3.2); c.lineTo(6, -0.5); c.lineTo(-6, -0.5); c.closePath(); c.fill(); c.strokeStyle = '#2c180a'; c.lineWidth = 0.8; c.stroke();
        c.beginPath(); c.moveTo(0, -1); c.lineTo(0, -15); c.stroke(); c.beginPath(); c.moveTo(-5.5, -13.5); c.quadraticCurveTo(3.5, -8.5, -4.5, -2.5); c.lineTo(5, -2.5); c.quadraticCurveTo(10, -8.5, 5, -13.5); c.closePath(); c.fillStyle = G.hue < 0.4 ? '#c8553f' : G.hue < 0.7 ? '#f1e4c4' : '#e0a53c'; c.fill(); c.stroke();
      } else {
        c.fillStyle = 'rgba(24,12,4,.3)'; c.beginPath(); c.ellipse(1, 1.4, G.kind === 'cart' ? 10 : 6, 2.4, 0, 0, 7); c.fill();
        if (G.kind === 'cart') {
          c.fillStyle = '#6b4a2c'; c.fillRect(-8, -4 + bob * 0.4, 9, 3); c.fillStyle = '#f0e2c0'; c.beginPath(); c.moveTo(-8.4, -3.6 + bob * 0.4); c.quadraticCurveTo(-7.5, -10.5, -3.5, -10.2); c.quadraticCurveTo(1, -10.5, 1.6, -3.6 + bob * 0.4); c.closePath(); c.fill(); c.strokeStyle = '#3a2110'; c.lineWidth = 0.7; c.stroke();
          for (const wx of [-6, -0.6]) { c.beginPath(); c.arc(wx, 0, 2.3, 0, 7); c.fillStyle = '#8a6238'; c.fill(); c.stroke(); }
          c.fillStyle = G.hue < 0.5 ? '#7a5634' : '#a58c6a'; c.beginPath(); c.ellipse(6.6, -3.2, 3.6, 2.1, 0, 0, 7); c.fill(); c.beginPath(); c.arc(10.6, -4.8, 1.5, 0, 7); c.fill(); c.strokeStyle = c.fillStyle; c.lineWidth = 1; const st = still ? 0 : Math.sin(T * 6) * 0.8; c.beginPath(); c.moveTo(4.6, -1.6); c.lineTo(4.6 + st, 1.6); c.moveTo(8.6, -1.6); c.lineTo(8.6 - st, 1.6); c.stroke();
        } else for (let i = 0; i < G.n + 1; i++) { const px = i * 4.6 - G.n * 2.2, by = still ? 0 : Math.abs(Math.sin(T * 4 + i)) * 0.8; c.fillStyle = ['#7d4a30', '#5d6b48', '#54617a', '#8a7447'][(i + Math.floor(G.hue * 4)) % 4]; c.beginPath(); c.moveTo(px - 1.9, 0.8); c.lineTo(px, -5.6 - by); c.lineTo(px + 1.9, 0.8); c.closePath(); c.fill(); c.fillStyle = '#d9b48c'; c.beginPath(); c.arc(px, -6.2 - by, 1.35, 0, 7); c.fill(); if (!i) { c.strokeStyle = '#4a2f18'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(px + 2.6, 0.8); c.lineTo(px + 2.6, -8); c.stroke(); } }
      }
      c.restore();
    }

    // smoke from the hearths, leaning with the wind, and thicker when it is cold
    if (s > 17 && !still) for (const h of puffs) {
      const q = put(h.x, h.y, 0.16); if (!seen(q, 40)) continue; const u = R.unit(q[2]);
      for (let i = 0; i < h.big + 1; i++) { const life = (T * 0.11 + i / (h.big + 1) + h.x * 0.37 + h.y * 0.21) % 1, a = Math.sin(life * Math.PI) * (0.17 + snow * 0.12) * (night > 0.5 ? 0.7 : 1); c.fillStyle = `rgba(${night > 0.5 ? '190,170,150' : '248,244,236'},${a})`; c.beginPath(); c.arc(q[0] + ((i * 37) % 11 - 5) * u * 0.018 + life * life * u * 0.5, q[1] - life * u * 0.85, u * (0.035 + life * 0.13), 0, 7); c.fill(); }
    }
    // a camp's fire
    for (const p of fires) { const q = put(p[0], p[1], 0.01); if (!seen(q) || s < 18) continue; const u = R.unit(q[2]), f = still ? 1 : 0.85 + 0.15 * Math.sin(T * 9 + p[0]) * Math.sin(T * 5.3), r = u * (0.12 + night * 0.34) * f, G = c.createRadialGradient(q[0], q[1], 0, q[0], q[1], r); G.addColorStop(0, `rgba(255,190,90,${0.5 + night * 0.35})`); G.addColorStop(1, 'rgba(255,120,30,0)'); c.fillStyle = G; c.beginPath(); c.arc(q[0], q[1], r, 0, 7); c.fill(); c.fillStyle = '#ffdf8a'; c.beginPath(); c.moveTo(q[0] - u * 0.03, q[1]); c.quadraticCurveTo(q[0] - u * 0.02, q[1] - u * 0.06, q[0], q[1] - u * 0.11 * f); c.quadraticCurveTo(q[0] + u * 0.02, q[1] - u * 0.06, q[0] + u * 0.03, q[1]); c.closePath(); c.fill(); }

    // this month's word, on its way: footprints in red ink, and the one who carries it with a lantern
    for (let i = 0; i < words.length; i++) {
      const p = words[i], L = 24, run = still ? 1 : Math.min(1, ((T * 0.055 + i * 0.37) % 1.25)); c.fillStyle = 'rgba(150,34,22,.62)';
      for (let k = 0; k < L * 2; k++) { const t = k / (L * 2); if (t > run) break; const [x, y, dx, dy] = along(p, t * L), side = k % 2 ? 0.07 : -0.07, l = Math.hypot(dx, dy) || 1, q = put(x - dy / l * side, y + dx / l * side, 0.02); if (!seen(q, 4)) continue; const z = Math.min(3.1, Math.max(1.3, R.unit(q[2]) * 0.055)); c.beginPath(); c.ellipse(q[0], q[1], z, z * 0.62, 0, 0, 7); c.fill(); }
      if (run < 1) { const [x, y] = along(p, run * L), q = put(x, y, 0.05); if (seen(q, 30)) { const z = 15 + Math.sin(T * 4) * 1.5, G = c.createRadialGradient(q[0], q[1] - 6, 0, q[0], q[1] - 6, z); G.addColorStop(0, `rgba(255,206,110,${0.7 + 0.2 * night})`); G.addColorStop(1, 'rgba(255,160,50,0)'); c.fillStyle = G; c.beginPath(); c.arc(q[0], q[1] - 6, z, 0, 7); c.fill(); c.fillStyle = '#3a2110'; const b = Math.abs(Math.sin(T * 5)) * 1.2; c.beginPath(); c.moveTo(q[0] - 3, q[1] + 1); c.lineTo(q[0], q[1] - 9 - b); c.lineTo(q[0] + 3, q[1] + 1); c.closePath(); c.fill(); c.beginPath(); c.arc(q[0], q[1] - 9.6 - b, 1.9, 0, 7); c.fill(); c.fillStyle = '#ffe9a8'; c.beginPath(); c.arc(q[0] + 4, q[1] - 5 - b, 1.7, 0, 7); c.fill(); } }
    }
    if (still) return;

    // wings: flocks crossing the known land, and worse things circling over their own mountains
    const bird = (x: number, y: number, z: number, flap: number, col: string, w: number) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x - z, y - flap * z * 0.7); c.quadraticCurveTo(x - z * 0.4, y - z * 0.25 - flap * z * 0.25, x, y); c.quadraticCurveTo(x + z * 0.4, y - z * 0.25 - flap * z * 0.25, x + z, y - flap * z * 0.7); c.stroke(); };
    if (s > 9) flocks.forEach((F, k) => {
      const t = ((T * 0.016 + F.off) % 1) * 2 - 1, x0 = mid[0] + Math.cos(F.a) * t * span * 0.75 - Math.sin(F.a) * F.lane * span * 0.4, y0 = mid[1] + Math.sin(F.a) * t * span * 0.75 + Math.cos(F.a) * F.lane * span * 0.4;
      for (let i = 0; i < F.n; i++) { const row = Math.ceil(i / 2), sd = i % 2 ? 1 : -1, x = x0 - Math.cos(F.a) * row * 0.34 - Math.sin(F.a) * row * sd * 0.3, y = y0 - Math.sin(F.a) * row * 0.34 + Math.cos(F.a) * row * sd * 0.3, q = R.project(x, F.h, y), g = R.project(x, 0.02, y); if (!seen(q)) continue; const z = Math.min(6.5, Math.max(2.4, R.unit(q[2]) * 0.09)); c.fillStyle = 'rgba(20,10,4,.13)'; c.beginPath(); c.ellipse(g[0], g[1], z * 0.7, z * 0.3, 0, 0, 7); c.fill(); bird(q[0], q[1], z, Math.sin(T * 6.5 + i * 0.9 + k), night > 0.5 ? 'rgba(240,220,180,.55)' : 'rgba(44,26,14,.85)', 1.3); }
    });
    for (const b of beasts) { const a = T * 0.34 + b.x, x = b.x + Math.cos(a) * 1.15 * b.big, y = b.y + Math.sin(a) * 0.95 * b.big, q = R.project(x, 1.15, y), g = put(x, y, 0.01); if (!seen(q, 60)) continue; const z = Math.min(34, Math.max(7, R.unit(q[2]) * 0.34 * b.big)), f = Math.cos(a) > 0 ? -1 : 1, w = Math.sin(T * 2.6 + b.x); c.fillStyle = 'rgba(20,8,4,.22)'; c.beginPath(); c.ellipse(g[0], g[1], z * 0.8, z * 0.3, 0, 0, 7); c.fill(); c.save(); c.translate(q[0], q[1]); c.scale(f, 1); c.fillStyle = b.big > 1.5 ? '#3d1410' : '#3a2a24'; c.beginPath(); c.moveTo(-z * 0.9, z * 0.16); c.quadraticCurveTo(-z * 0.4, z * 0.02, 0, 0); c.quadraticCurveTo(z * 0.4, -z * 0.1, z * 0.78, -z * 0.2); c.lineTo(z * 0.98, -z * 0.12); c.lineTo(z * 0.74, -z * 0.04); c.quadraticCurveTo(z * 0.3, z * 0.12, 0, z * 0.12); c.closePath(); c.fill(); for (const d of [1, 0.72]) { c.beginPath(); c.moveTo(z * 0.16, -z * 0.02); c.quadraticCurveTo(-z * 0.1, -z * (0.5 + w * 0.34) * d, -z * 0.62 * d, -z * (0.78 * w + 0.12) * d); c.quadraticCurveTo(-z * 0.36, -z * (0.28 * w) * d, -z * 0.3, z * 0.06); c.closePath(); c.fill(); } c.restore(); }

    // weather, close to the eye
    if (snow > 0.3) { c.fillStyle = `rgba(255,255,255,${0.75 * dim})`; const n = Math.round(flakes.length * snow); for (let i = 0; i < n; i++) { const f = flakes[i], y = ((f.y + T * 0.03 * f.d) % 1) * (H + 20) - 10, x = ((f.x + Math.sin(T * 0.4 + f.w) * 0.012 + T * 0.006 * f.d) % 1) * W; c.beginPath(); c.arc(x, y, 0.8 + f.d * 1.1, 0, 7); c.fill(); } }
    else if (fall > 0.6) { const n = 14; for (let i = 0; i < n; i++) { const f = flakes[i], y = ((f.y + T * 0.022 * f.d) % 1) * (H + 20) - 10, x = ((f.x + T * 0.02 * f.d + Math.sin(T * 0.7 + f.w) * 0.02) % 1) * W; c.save(); c.translate(x, y); c.rotate(T * 0.8 * f.d + f.w); c.fillStyle = i % 3 ? 'rgba(176,84,30,.7)' : 'rgba(206,150,48,.7)'; c.beginPath(); c.ellipse(0, 0, 3.4, 1.6, 0, 0, 7); c.fill(); c.restore(); } }
  };
  return { setWorld, draw };
}
