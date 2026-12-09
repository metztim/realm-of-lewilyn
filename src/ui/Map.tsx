import { useEffect, useRef, useState } from 'preact/hooks';
import {
  FACTIONS, LOCKIND, TERRAIN, RW, RH, charsIn, fmt, forceKind, forceStr, friendly, hostile, maxMP, moveCost, ownForces, soldiers, trimPath,
  type Ev, type Force, type Game, type Position, type Seen,
} from '../engine';
import { Btn, Pill, useUI, walk, sponsorForce, type UI } from './ctx';
import { Shield, armsFor, drawShield } from './art';

const INK = '#2c2620', PARCH = [222, 211, 186];
const hash = (x: number, y: number, k: number) => { let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; h ^= h >>> 16; return ((h >>> 0) % 10000) / 10000; };
const facColor = (g: Game, pos: number) => FACTIONS[g.pos[pos]?.faction ?? 0]?.color || '#8a8577';
const rgb = (hex: string) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
// The painted colours: a little deeper than the flat ones, so the washes read as land and sea.
const PAINT: Record<string, number[]> = {
  plains: rgb('#d2d39a'), forest: rgb('#a3bb83'), deep: rgb('#79996c'), hills: rgb('#cab586'), mountain: rgb('#b0a498'),
  moor: rgb('#bcbf9c'), swamp: rgb('#97b09d'), waste: rgb('#c9bbab'), water: rgb('#9fc0cf'),
};

interface View { s: number; ox: number; oy: number }

// ---------- the wash: the whole known world painted small, then drawn large and soft ----------
const SUB = 4;
let wash: { key: string; cv: HTMLCanvasElement } | null = null;
function washFor(g: Game, P: Position): HTMLCanvasElement {
  let seen = 0; for (let i = 0; i < P.explored.length; i++) if (P.explored[i]) seen++;
  const key = `${g.name}|${g.seed}|${g.w}x${g.h}|${P.id}|${seen}`;
  if (wash && wash.key === key) return wash.cv;
  const cv = wash?.cv || document.createElement('canvas'); cv.width = g.w * SUB; cv.height = g.h * SUB;
  const c = cv.getContext('2d')!, img = c.createImageData(cv.width, cv.height), d = img.data;
  const known = (x: number, y: number) => x >= 0 && y >= 0 && x < g.w && y < g.h && !!P.explored[y * g.w + x];
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const ex = !!P.explored[y * g.w + x], t = g.map[y * g.w + x].t, base = ex ? PAINT[t] : PARCH;
    // the sea darkens away from the shore
    let deep = 0; if (ex && t === 'water') { deep = 1; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (known(x + dx, y + dy) && g.map[(y + dy) * g.w + x + dx].t !== 'water') deep = 0; }
    for (let v = 0; v < SUB; v++) for (let u = 0; u < SUB; u++) {
      const n = (hash(x * SUB + u, y * SUB + v, 3) - 0.5) * (ex ? 16 : 9) + (hash(x >> 1, y >> 1, 5) - 0.5) * (ex ? 10 : 6) - deep * 12;
      const o = ((y * SUB + v) * cv.width + x * SUB + u) * 4;
      d[o] = base[0] + n; d[o + 1] = base[1] + n; d[o + 2] = base[2] + n * (t === 'water' && ex ? 0.5 : 1); d[o + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
  wash = { key, cv };
  return cv;
}

function glyphs(c: CanvasRenderingContext2D, t: string, x: number, y: number, px: number, py: number, s: number) {
  const n = t === 'deep' ? 6 : t === 'forest' ? 4 : t === 'mountain' ? 2 : t === 'hills' ? 2 : t === 'water' ? 1 : 3;
  for (let k = 0; k < n; k++) {
    const gx = px + s * (0.14 + hash(x, y, k) * 0.72), gy = py + s * (0.2 + hash(x, y, k + 9) * 0.64), u = s * 0.11;
    c.beginPath();
    if (t === 'forest' || t === 'deep') {
      const dark = t === 'deep';
      c.fillStyle = 'rgba(40,52,34,0.16)'; c.ellipse(gx + u * 0.3, gy + u * 0.75, u * 0.95, u * 0.3, 0, 0, 7); c.fill();
      c.beginPath(); c.fillStyle = dark ? '#4c7049' : '#73955d';
      if (hash(x, y, k + 40) > 0.45 || dark) { c.moveTo(gx, gy - u * 1.7); c.lineTo(gx + u * 0.95, gy + u * 0.6); c.lineTo(gx - u * 0.95, gy + u * 0.6); c.closePath(); c.fill(); c.beginPath(); c.fillStyle = dark ? '#5d8358' : '#88a870'; c.moveTo(gx, gy - u * 1.7); c.lineTo(gx - u * 0.95, gy + u * 0.6); c.lineTo(gx - u * 0.1, gy + u * 0.6); c.closePath(); c.fill(); }
      else { c.arc(gx, gy - u * 0.3, u * 0.95, 0, 7); c.fill(); c.beginPath(); c.fillStyle = '#8aab72'; c.arc(gx - u * 0.25, gy - u * 0.5, u * 0.55, 0, 7); c.fill(); }
    } else if (t === 'mountain') {
      const w = u * 2.3, hgt = u * 2.6;
      c.fillStyle = '#8c8176'; c.moveTo(gx, gy - hgt); c.lineTo(gx + w, gy + u); c.lineTo(gx - w, gy + u); c.closePath(); c.fill();
      c.beginPath(); c.fillStyle = '#a69b8f'; c.moveTo(gx, gy - hgt); c.lineTo(gx - w, gy + u); c.lineTo(gx - w * 0.15, gy + u); c.closePath(); c.fill();
      c.beginPath(); c.fillStyle = '#f3eee6'; c.moveTo(gx, gy - hgt); c.lineTo(gx + w * 0.34, gy - hgt * 0.52); c.lineTo(gx + w * 0.08, gy - hgt * 0.6); c.lineTo(gx - w * 0.12, gy - hgt * 0.48); c.lineTo(gx - w * 0.33, gy - hgt * 0.55); c.closePath(); c.fill();
    } else if (t === 'hills') {
      c.fillStyle = '#b9a473'; c.ellipse(gx, gy + u * 0.6, u * 1.7, u * 1.1, 0, Math.PI, 0); c.fill();
      c.beginPath(); c.strokeStyle = 'rgba(96,78,44,0.55)'; c.lineWidth = Math.max(1, s * 0.03); c.ellipse(gx, gy + u * 0.6, u * 1.7, u * 1.1, 0, Math.PI, 0); c.stroke();
    } else if (t === 'swamp') {
      c.strokeStyle = '#6b8a78'; c.lineWidth = Math.max(1, s * 0.025); c.moveTo(gx - u, gy); c.lineTo(gx + u, gy); c.moveTo(gx - u * 0.5, gy + u * 0.6); c.lineTo(gx + u * 0.5, gy + u * 0.6); c.moveTo(gx, gy); c.lineTo(gx, gy - u * 0.9); c.moveTo(gx + u * 0.4, gy); c.lineTo(gx + u * 0.55, gy - u * 0.7); c.stroke();
    } else if (t === 'moor') {
      c.strokeStyle = '#939977'; c.lineWidth = Math.max(1, s * 0.025); c.moveTo(gx - u * 0.6, gy); c.lineTo(gx - u * 0.2, gy - u * 0.8); c.moveTo(gx, gy); c.lineTo(gx, gy - u); c.moveTo(gx + u * 0.6, gy); c.lineTo(gx + u * 0.3, gy - u * 0.8); c.stroke();
    } else if (t === 'waste') {
      c.fillStyle = '#a39382'; c.arc(gx, gy, Math.max(0.8, s * 0.03), 0, 7); c.fill();
    } else if (t === 'water') {
      c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = Math.max(1, s * 0.03); c.moveTo(gx - u * 1.2, gy); c.quadraticCurveTo(gx - u * 0.6, gy - u * 0.6, gx, gy); c.quadraticCurveTo(gx + u * 0.6, gy + u * 0.6, gx + u * 1.2, gy); c.stroke();
    } else if (t === 'plains' && k < 2) {
      c.strokeStyle = 'rgba(120,124,62,0.5)'; c.lineWidth = Math.max(1, s * 0.025); c.moveTo(gx - u * 0.5, gy); c.lineTo(gx - u * 0.2, gy - u * 0.7); c.moveTo(gx + u * 0.2, gy); c.lineTo(gx + u * 0.5, gy - u * 0.7); c.stroke();
    }
  }
}

function drawHolding(c: CanvasRenderingContext2D, kind: string, seat: boolean, color: string, cx: number, cy: number, s: number, mine: boolean) {
  const u = s * (kind === 'city' ? 0.3 : kind === 'town' || kind === 'castle' ? 0.25 : 0.2);
  c.beginPath(); c.fillStyle = 'rgba(44,38,32,0.18)'; c.ellipse(cx + u * 0.15, cy + u * 0.8, u * 1.3, u * 0.32, 0, 0, 7); c.fill();
  if (mine) { c.beginPath(); c.strokeStyle = 'rgba(255,250,240,0.95)'; c.lineWidth = Math.max(2, s * 0.07); c.arc(cx, cy, s * 0.43, 0, 7); c.stroke(); c.beginPath(); c.strokeStyle = INK; c.lineWidth = 1; c.arc(cx, cy, s * 0.43 + s * 0.035 + 0.5, 0, 7); c.stroke(); }
  c.lineWidth = Math.max(1, s * 0.04); c.strokeStyle = INK; c.lineJoin = 'round';
  const wall = '#efe6d2', roof = color;
  if (kind === 'hamlet' || kind === 'village') {
    const d = kind === 'village' ? u * 0.6 : 0;
    for (const dx of kind === 'village' ? [-d, d] : [0]) {
      c.beginPath(); c.fillStyle = wall; c.rect(cx + dx - u * 0.5, cy - u * 0.05, u, u * 0.75); c.fill(); c.stroke();
      c.beginPath(); c.fillStyle = roof; c.moveTo(cx + dx - u * 0.68, cy - u * 0.02); c.lineTo(cx + dx, cy - u * 0.8); c.lineTo(cx + dx + u * 0.68, cy - u * 0.02); c.closePath(); c.fill(); c.stroke();
    }
  } else {
    const w = u * (kind === 'castle' ? 0.8 : 1.15), top = cy - u * (kind === 'castle' ? 1.05 : 0.6), n = kind === 'city' ? 4 : 3, cw = (w * 2) / (n * 2 - 1);
    c.beginPath(); c.fillStyle = wall;
    c.moveTo(cx - w, cy + u * 0.75); c.lineTo(cx - w, top);
    for (let i = 0; i < n; i++) { const x0 = cx - w + i * 2 * cw; c.lineTo(x0 + cw, top); if (i < n - 1) { c.lineTo(x0 + cw, top + u * 0.3); c.lineTo(x0 + 2 * cw, top + u * 0.3); c.lineTo(x0 + 2 * cw, top); } }
    c.lineTo(cx + w, cy + u * 0.75); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.fillStyle = roof; c.rect(cx - w, cy + u * 0.32, w * 2, u * 0.43); c.fill(); c.stroke();
    c.beginPath(); c.fillStyle = INK; c.rect(cx - u * 0.16, cy + u * 0.3, u * 0.32, u * 0.45); c.fill();
    if (kind === 'city') { c.beginPath(); c.fillStyle = roof; c.moveTo(cx - u * 0.3, top); c.lineTo(cx, top - u * 0.7); c.lineTo(cx + u * 0.3, top); c.closePath(); c.fill(); c.stroke(); }
  }
  if (seat) {
    const sx = cx + s * 0.3, sy = cy - s * 0.3, r = s * 0.13;
    c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr); } c.closePath();
    c.fillStyle = '#e2b23a'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1; c.stroke();
  }
}
function drawLair(c: CanvasRenderingContext2D, ruin: boolean, cx: number, cy: number, s: number) {
  const u = s * 0.2; c.strokeStyle = INK; c.lineWidth = Math.max(1, s * 0.04);
  if (ruin) { c.fillStyle = '#d9d2c3'; for (const dx of [-u * 0.8, 0, u * 0.8]) { const h = u * (dx === 0 ? 1.4 : 0.9); c.beginPath(); c.rect(cx + dx - u * 0.2, cy + u * 0.7 - h, u * 0.4, h); c.fill(); c.stroke(); } }
  else { c.fillStyle = '#4a4038'; c.beginPath(); c.arc(cx, cy + u * 0.5, u, Math.PI, 0); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#16120f'; c.beginPath(); c.arc(cx, cy + u * 0.5, u * 0.5, Math.PI, 0); c.closePath(); c.fill(); }
}
function crossed(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  c.strokeStyle = '#fffaf0'; c.lineCap = 'round';
  for (const pass of [0, 1]) { c.lineWidth = pass ? r * 0.2 : r * 0.42; c.strokeStyle = pass ? color : '#fffaf0'; c.beginPath(); c.moveTo(x - r, y - r); c.lineTo(x + r, y + r); c.moveTo(x + r, y - r); c.lineTo(x - r, y + r); c.stroke(); }
  c.lineCap = 'butt';
}

// ---------- the month played back ----------
const MARCH_MS = 3600, BEAT_MS = 1500;
export interface Playing { evs: Ev[]; n: number }
const beats = (evs: Ev[]) => evs.filter(e => e.k !== 'march') as Exclude<Ev, { k: 'march' }>[];
const playLen = (evs: Ev[]) => (evs.some(e => e.k === 'march') ? MARCH_MS : 0) + beats(evs).length * BEAT_MS + 900;
function along(pts: number[][], f: number): { x: number; y: number; i: number } {
  if (pts.length < 2) return { x: pts[0][0], y: pts[0][1], i: 0 };
  const t = Math.max(0, Math.min(1, f)) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(t)), r = t - i;
  return { x: pts[i][0] + (pts[i + 1][0] - pts[i][0]) * r, y: pts[i][1] + (pts[i + 1][1] - pts[i][1]) * r, i };
}
function drawPlay(c: CanvasRenderingContext2D, v: View, ui: UI, evs: Ev[], t: number) {
  const { g, P } = ui, s = v.s, X = (x: number) => x * s - v.ox + s / 2, Y = (y: number) => y * s - v.oy + s / 2;
  const marches = evs.filter(e => e.k === 'march') as Extract<Ev, { k: 'march' }>[], f = marches.length ? Math.min(1, t / MARCH_MS) : 1, ease = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
  const mine = armsFor(g, P.id);
  for (const m of marches) {
    const at = along(m.pts, ease), col = m.own ? '#8c2f23' : '#3f3a33';
    c.beginPath(); c.moveTo(X(m.pts[0][0]), Y(m.pts[0][1]));
    for (let i = 1; i <= at.i; i++) c.lineTo(X(m.pts[i][0]), Y(m.pts[i][1]));
    c.lineTo(X(at.x), Y(at.y));
    c.lineJoin = 'round'; c.lineCap = 'round';
    c.strokeStyle = 'rgba(255,250,240,0.85)'; c.lineWidth = Math.max(4, s * 0.16); c.stroke();
    c.strokeStyle = col; c.lineWidth = Math.max(2, s * 0.07); c.setLineDash(m.own ? [] : [s * 0.16, s * 0.14]); c.stroke(); c.setLineDash([]); c.lineCap = 'butt';
    const z = Math.max(14, s * 0.5);
    if (m.own) drawShield(c, mine, X(at.x) - z / 2, Y(at.y) - z / 2, z, true);
    else { c.beginPath(); c.fillStyle = '#fffaf0'; c.arc(X(at.x), Y(at.y), z * 0.34, 0, 7); c.fill(); c.strokeStyle = col; c.lineWidth = 2; c.stroke(); }
    if (s >= 20 && f < 1) { c.font = `600 ${Math.round(Math.min(12, s * 0.32))}px -apple-system, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'bottom'; c.lineWidth = 3; c.strokeStyle = 'rgba(244,238,224,0.92)'; c.strokeText(m.name, X(at.x), Y(at.y) - z * 0.7); c.fillStyle = INK; c.fillText(m.name, X(at.x), Y(at.y) - z * 0.7); }
  }
  const t2 = t - (marches.length ? MARCH_MS : 0);
  beats(evs).forEach((e, i) => {
    const age = t2 - i * BEAT_MS; if (age < 0) return;
    const x = X(e.x), y = Y(e.y), pop = Math.min(1, age / 260), r = Math.max(9, s * 0.3) * (0.6 + 0.4 * pop);
    if (age < BEAT_MS) { c.beginPath(); c.strokeStyle = e.k === 'battle' ? `rgba(140,47,35,${1 - age / BEAT_MS})` : `rgba(184,134,43,${1 - age / BEAT_MS})`; c.lineWidth = 3; c.arc(x, y, r + (age / BEAT_MS) * s * 1.4, 0, 7); c.stroke(); }
    if (e.k === 'battle') crossed(c, x, y, r * 0.8, e.won ? '#3f6b3a' : '#8c2f23');
    else { c.beginPath(); c.fillStyle = e.tone === 'bad' ? '#9a3324' : e.tone === 'good' ? '#3f6b3a' : '#b8862b'; c.strokeStyle = '#fffaf0'; c.lineWidth = 2; c.moveTo(x, y - r); c.lineTo(x + r * 0.7, y); c.lineTo(x, y + r); c.lineTo(x - r * 0.7, y); c.closePath(); c.fill(); c.stroke(); }
  });
}

function draw(c: CanvasRenderingContext2D, W: number, H: number, v: View, ui: UI, hover: [number, number] | null, playT: number | null) {
  const { g, P } = ui, s = v.s;
  c.fillStyle = `rgb(${PARCH})`; c.fillRect(0, 0, W, H);
  const x0 = Math.max(0, Math.floor(v.ox / s)), x1 = Math.min(g.w - 1, Math.floor((v.ox + W) / s));
  const y0 = Math.max(0, Math.floor(v.oy / s)), y1 = Math.min(g.h - 1, Math.floor((v.oy + H) / s));
  const vis = P.vis;
  const known = (x: number, y: number) => x >= 0 && y >= 0 && x < g.w && y < g.h && !!P.explored[y * g.w + x];
  // the wash, drawn half a sub-cell wide of true so the soft edges fall on the province borders
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
  c.drawImage(washFor(g, P), -v.ox, -v.oy, g.w * s, g.h * s);
  // a vignette of blank parchment beyond the edge of the world
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * g.w + x; if (!P.explored[i]) continue;
    if (s >= 15) glyphs(c, g.map[i].t, x, y, Math.round(x * s - v.ox), Math.round(y * s - v.oy), s);
  }
  // the coast: a dark line on the land's edge and a pale one in the shallows
  c.lineCap = 'round';
  for (const pass of [0, 1]) {
    c.beginPath();
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * g.w + x; if (!P.explored[i] || g.map[i].t === 'water') continue;
      const px = x * s - v.ox, py = y * s - v.oy, o = pass ? s * 0.14 : 0;
      if (known(x + 1, y) && g.map[i + 1].t === 'water') { c.moveTo(px + s + o, py); c.lineTo(px + s + o, py + s); }
      if (known(x - 1, y) && g.map[i - 1].t === 'water') { c.moveTo(px - o, py); c.lineTo(px - o, py + s); }
      if (known(x, y + 1) && g.map[i + g.w].t === 'water') { c.moveTo(px, py + s + o); c.lineTo(px + s, py + s + o); }
      if (known(x, y - 1) && g.map[i - g.w].t === 'water') { c.moveTo(px, py - o); c.lineTo(px + s, py - o); }
    }
    c.strokeStyle = pass ? 'rgba(255,255,255,0.45)' : 'rgba(74,92,98,0.75)'; c.lineWidth = pass ? Math.max(1, s * 0.05) : Math.max(1, s * 0.06); c.stroke();
  }
  // rivers and roads
  for (const pass of ['river', 'road'] as const) {
    c.beginPath();
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!known(x, y)) continue;
      const p = g.map[y * g.w + x]; if (!p[pass]) continue;
      const cx = x * s - v.ox + s / 2, cy = y * s - v.oy + s / 2;
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1], [-1, 0], [0, -1], [-1, -1], [1, -1]]) {
        const nx = x + dx, ny = y + dy; if (!known(nx, ny)) continue;
        const q = g.map[ny * g.w + nx], same = !!q[pass], sea = pass === 'river' && q.t === 'water';
        if (!same && !sea) continue;
        if (same && (dy < 0 || (dy === 0 && dx < 0))) continue;
        if (dx && dy && (g.map[y * g.w + nx][pass] || g.map[ny * g.w + x][pass])) continue;
        if (sea && dx && dy) continue;
        const jx = (hash(x + nx, y + ny, 21) - 0.5) * s * 0.3, jy = (hash(x + nx, y + ny, 22) - 0.5) * s * 0.3, k = sea ? 0.5 : 1;
        c.moveTo(cx, cy); c.quadraticCurveTo(cx + dx * s * k * 0.5 + jx, cy + dy * s * k * 0.5 + jy, cx + dx * s * k, cy + dy * s * k);
      }
    }
    if (pass === 'river') { c.strokeStyle = '#6f9fbb'; c.lineWidth = Math.max(1.5, s * 0.12); c.setLineDash([]); c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = Math.max(0.5, s * 0.03); c.stroke(); }
    else { c.strokeStyle = 'rgba(244,238,224,0.7)'; c.lineWidth = Math.max(2, s * 0.11); c.stroke(); c.strokeStyle = '#7b5c3a'; c.lineWidth = Math.max(1, s * 0.05); c.setLineDash([s * 0.13, s * 0.1]); c.stroke(); }
    c.setLineDash([]);
  }
  c.lineCap = 'butt';
  // what is out of sight fades toward parchment; a faint grid when close
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * g.w + x; if (!P.explored[i]) continue;
    const px = Math.round(x * s - v.ox), py = Math.round(y * s - v.oy);
    if (vis && !vis[i]) { c.fillStyle = 'rgba(222,211,186,0.42)'; c.fillRect(px, py, s + 1, s + 1); }
    if (s >= 24) { c.strokeStyle = 'rgba(60,48,36,0.07)'; c.lineWidth = 1; c.strokeRect(px + 0.5, py + 0.5, s, s); }
  }
  // the names of the regions, written large across the land
  if (g.world && s <= 40) {
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const R of g.world.regions) {
      let seen = 0; for (let y = R.ry * RH; y < (R.ry + 1) * RH; y += 2) for (let x = R.rx * RW; x < (R.rx + 1) * RW; x += 2) if (P.explored[y * g.w + x]) seen++;
      if (seen < 8) continue;
      const cx = (R.rx + 0.5) * RW * s - v.ox, cy = (R.ry + 0.5) * RH * s - v.oy; if (cx < -400 || cy < -100 || cx > W + 400 || cy > H + 100) continue;
      const size = Math.max(13, Math.min(34, s * 1.5));
      c.font = `italic 600 ${size}px "Iowan Old Style", Palatino, Georgia, serif`;
      try { (c as any).letterSpacing = `${Math.round(size * 0.35)}px`; } catch { /* older canvases */ }
      c.fillStyle = 'rgba(60,48,36,0.26)'; c.fillText(R.name.toUpperCase(), cx, cy);
      try { (c as any).letterSpacing = '0px'; } catch { /* older canvases */ }
    }
  }
  // sites and banners
  const labels: { t: string; x: number; y: number; bold: boolean }[] = [];
  const banners = new Map<number, { pos: number; mine: boolean; party: boolean; stale: boolean }[]>();
  const site = (x: number, y: number, kind: string, type: string, seat: boolean, pos: number, name: string, mine: boolean, stale: boolean, ruin: boolean) => {
    if (x < x0 || x > x1 || y < y0 || y > y1) return;
    const cx = x * s - v.ox + s / 2, cy = y * s - v.oy + s / 2;
    c.globalAlpha = stale ? 0.62 : 1;
    if (type === 'lair') drawLair(c, ruin, cx, cy, s);
    else { drawHolding(c, kind, seat, facColor(g, pos), cx, cy, s, mine); if (pos > 0 && s >= 20) drawShield(c, armsFor(g, pos), cx - s * 0.47, cy - s * 0.47, s * 0.3); }
    c.globalAlpha = 1;
    if (type !== 'lair' && s >= 26) labels.push({ t: name, x: cx, y: cy + s * 0.5, bold: mine || seat });
  };
  const banner = (x: number, y: number, pos: number, mine: boolean, party: boolean, stale: boolean) => {
    const k = y * g.w + x; if (!banners.has(k)) banners.set(k, []); banners.get(k)!.push({ pos, mine, party, stale });
  };
  for (const f of ownForces(g, P.id)) {
    if (f.type === 'location') site(f.x, f.y, f.loc!.kind, 'location', f.loc!.seat, f.pos, f.name, true, false, false);
    else if (f.type === 'field') banner(f.x, f.y, f.pos, true, soldiers(f) === 0, false);
  }
  for (const [id, sn] of Object.entries(P.seen) as [string, Seen][]) {
    const f = g.forces[+id], stale = sn.turn < g.turn - 1;
    if (sn.type === 'field') banner(sn.x, sn.y, sn.pos, false, sn.kind === 'Party', stale);
    else site(sn.x, sn.y, f?.loc?.kind || sn.kind.toLowerCase(), sn.type, !!f?.loc?.seat, sn.pos, sn.name, false, stale, !!f?.lair?.ruin);
  }
  for (const [k, list] of banners) {
    const x = k % g.w, y = Math.floor(k / g.w); if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    list.sort((a, b) => +a.mine - +b.mine);
    list.slice(-3).forEach((b, i) => {
      const z = s * (b.party ? 0.34 : 0.44), bx = x * s - v.ox + s * 0.96 - z - i * s * 0.2, by = y * s - v.oy + s * 0.04 + i * s * 0.08;
      c.globalAlpha = b.stale ? 0.55 : 1;
      c.beginPath(); c.fillStyle = 'rgba(44,38,32,0.2)'; c.ellipse(bx + z * 0.55, by + z * 1.02, z * 0.42, z * 0.12, 0, 0, 7); c.fill();
      drawShield(c, armsFor(g, b.pos), bx, by, z, b.mine);
      c.globalAlpha = 1;
    });
  }
  c.textAlign = 'center'; c.textBaseline = 'top';
  for (const l of labels) {
    c.font = `${l.bold ? '600 ' : ''}${Math.round(Math.min(13, s * 0.36))}px "Iowan Old Style", Palatino, Georgia, serif`;
    c.lineWidth = 3; c.strokeStyle = 'rgba(244,238,224,0.9)'; c.strokeText(l.t, l.x, l.y - 2); c.fillStyle = INK; c.fillText(l.t, l.x, l.y - 2);
  }
  if (playT !== null && ui.playing) { drawPlay(c, v, ui, ui.playing.evs, playT); return; }
  // route being written
  const d = ui.draft, df = d && d.code === 'V1' ? sponsorForce(g, d.who) : undefined;
  const routes: { f: Force; path: string; mode: string; live: boolean }[] = [];
  for (const o of P.orders) if (o.code === 'V1' && g.forces[o.who] && o.uid !== ui.editing) routes.push({ f: g.forces[o.who], path: String(o.p.path || ''), mode: o.p.mode, live: false });
  if (df && d!.p.path) routes.push({ f: df, path: String(d!.p.path), mode: d!.p.mode, live: true });
  for (const r of routes) {
    const reach = trimPath(g, r.f, r.path, r.mode === 'forced' ? 1.3 : r.mode === 'stealth' ? 0.7 : 1).length, pts = walk(r.f, r.path);
    let px = r.f.x * s - v.ox + s / 2, py = r.f.y * s - v.oy + s / 2;
    pts.forEach(([x, y], i) => {
      const nx = x * s - v.ox + s / 2, ny = y * s - v.oy + s / 2;
      c.beginPath(); c.moveTo(px, py); c.lineTo(nx, ny);
      c.strokeStyle = r.live ? '#8c2f23' : 'rgba(140,47,35,0.55)'; c.lineWidth = Math.max(2, s * 0.08); c.setLineDash(i < reach ? [] : [s * 0.14, s * 0.14]); c.stroke(); c.setLineDash([]);
      if (i === reach - 1 || i === pts.length - 1) { c.beginPath(); c.fillStyle = i === reach - 1 ? '#8c2f23' : '#fffaf0'; c.arc(nx, ny, s * 0.11, 0, 7); c.fill(); c.strokeStyle = '#8c2f23'; c.lineWidth = 1.5; c.stroke(); }
      px = nx; py = ny;
    });
  }
  // contests the house can see: a pennon where the heralds have called one
  for (const k of g.contests || []) {
    if (k.done || k.x < x0 || k.x > x1 || k.y < y0 || k.y > y1) continue;
    const cx = k.x * s - v.ox + s * 0.14, cy = k.y * s - v.oy + s * 0.9, u = s * 0.16;
    c.strokeStyle = INK; c.lineWidth = Math.max(1, s * 0.04); c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx, cy - u * 2.6); c.stroke();
    c.beginPath(); c.fillStyle = '#e2b23a'; c.moveTo(cx, cy - u * 2.6); c.lineTo(cx + u * 1.7, cy - u * 2.1); c.lineTo(cx, cy - u * 1.5); c.closePath(); c.fill(); c.stroke();
  }
  const ring = (x: number, y: number, color: string, w: number) => { c.strokeStyle = color; c.lineWidth = w; c.strokeRect(Math.round(x * s - v.ox) + w / 2, Math.round(y * s - v.oy) + w / 2, s - w, s - w); };
  if (hover) ring(hover[0], hover[1], 'rgba(44,38,32,0.45)', 1);
  if (ui.sel) { ring(ui.sel[0], ui.sel[1], '#fffaf0', 4); ring(ui.sel[0], ui.sel[1], INK, 2); }
  const spot = d && Object.values(d.p).find(x => Array.isArray(x) && x.length === 2);
  if (spot) ring(spot[0], spot[1], '#8c2f23', 3);
}

/** The known world as a picture, with coordinates along the edges, for the printed packet. */
export function mapImage(ui: UI, px = 1800): { url: string; w: number; h: number } | null {
  const { g, P } = ui; let ax = g.w, ay = g.h, bx = -1, by = -1;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (P.explored[y * g.w + x]) { ax = Math.min(ax, x); bx = Math.max(bx, x); ay = Math.min(ay, y); by = Math.max(by, y); }
  if (bx < 0) return null;
  ax = Math.max(0, ax - 1); ay = Math.max(0, ay - 1); bx = Math.min(g.w - 1, bx + 1); by = Math.min(g.h - 1, by + 1);
  const cols = bx - ax + 1, rows = by - ay + 1, m = 26, s = Math.max(14, Math.min(90, Math.floor((px - m) / cols)));
  const cv = document.createElement('canvas'); cv.width = cols * s + m; cv.height = rows * s + m;
  const c = cv.getContext('2d')!;
  c.save(); c.translate(m, m); c.beginPath(); c.rect(0, 0, cols * s, rows * s); c.clip();
  draw(c, cols * s, rows * s, { s, ox: ax * s, oy: ay * s }, { ...ui, sel: null, draft: null, playing: null, pick: null }, null, null);
  c.restore();
  c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, m); c.fillRect(0, 0, m, cv.height);
  c.fillStyle = '#2c2620'; c.font = '11px -apple-system, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const every = s >= 22 ? 1 : s >= 16 ? 2 : 5;
  for (let x = ax; x <= bx; x++) if (x % every === 0) c.fillText(String(x), m + (x - ax + 0.5) * s, m / 2);
  for (let y = ay; y <= by; y++) if (y % every === 0) c.fillText(String(y), m / 2, m + (y - ay + 0.5) * s);
  c.strokeStyle = 'rgba(44,38,32,0.28)'; c.lineWidth = 1; c.beginPath();
  for (let x = 0; x <= cols; x++) { c.moveTo(m + x * s + 0.5, m); c.lineTo(m + x * s + 0.5, cv.height); }
  for (let y = 0; y <= rows; y++) { c.moveTo(m, m + y * s + 0.5); c.lineTo(cv.width, m + y * s + 0.5); }
  c.stroke();
  return { url: cv.toDataURL('image/png'), w: cv.width, h: cv.height };
}

export function MapView(p: { onCell: (x: number, y: number, shift: boolean) => void }) {
  const ui = useUI();
  const { g, P } = ui;
  const wrap = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ s: 34, ox: 0, oy: 0 });
  const size = useRef({ w: 800, h: 600 });
  const [, bump] = useState(0);
  const [hover, setHover] = useState<[number, number] | null>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number; moved: boolean } | null>(null);
  const touch = useRef<{ d: number; s: number } | null>(null);
  const playT = useRef<number | null>(null);
  const [caption, setCaption] = useState('');

  const clampView = () => {
    const v = view.current, { w, h } = size.current, m = v.s * 2;
    v.ox = Math.max(-m, Math.min(g.w * v.s - w + m, v.ox)); v.oy = Math.max(-m, Math.min(g.h * v.s - h + m, v.oy));
    if (g.w * v.s + 2 * m < w) v.ox = (g.w * v.s - w) / 2;
    if (g.h * v.s + 2 * m < h) v.oy = (g.h * v.s - h) / 2;
  };
  const centerOn = (x: number, y: number) => { const v = view.current; v.ox = (x + 0.5) * v.s - size.current.w / 2; v.oy = (y + 0.5) * v.s - size.current.h / 2; clampView(); bump(n => n + 1); };
  const paint = () => {
    const cv = canvas.current; if (!cv) return;
    const dpr = window.devicePixelRatio || 1, { w, h } = size.current;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const c = cv.getContext('2d')!; c.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(c, w, h, view.current, ui, hover, playT.current);
  };

  useEffect(() => {
    const el = wrap.current!;
    const ro = new ResizeObserver(() => { size.current = { w: el.clientWidth, h: el.clientHeight }; clampView(); bump(n => n + 1); });
    ro.observe(el);
    size.current = { w: el.clientWidth, h: el.clientHeight };
    const home = g.forces[P.home] || ownForces(g, P.id)[0];
    if (home) centerOn(home.x, home.y);
    return () => ro.disconnect();
  }, [g.name]);
  useEffect(() => { if (ui.center) centerOn(ui.center.x, ui.center.y); }, [ui.center?.n]);
  useEffect(paint);

  // the playback: frame the month, then let it run
  useEffect(() => {
    const pl = ui.playing; if (!pl) { playT.current = null; setCaption(''); return; }
    const xs: number[] = [], ys: number[] = [];
    for (const e of pl.evs) { if (e.k === 'march') for (const q of e.pts) { xs.push(q[0]); ys.push(q[1]); } else { xs.push(e.x); ys.push(e.y); } }
    if (xs.length) {
      const v = view.current, { w, h } = size.current, ax = Math.min(...xs) - 2, bx = Math.max(...xs) + 3, ay = Math.min(...ys) - 2, by = Math.max(...ys) + 3;
      v.s = Math.max(14, Math.min(44, Math.min(w / (bx - ax), h / (by - ay))));
      v.ox = ((ax + bx) / 2) * v.s - w / 2; v.oy = ((ay + by) / 2) * v.s - h / 2; clampView();
    }
    const len = playLen(pl.evs), t0 = performance.now(), bs = beats(pl.evs), lead = pl.evs.some(e => e.k === 'march') ? MARCH_MS : 0;
    let raf = 0, last = '';
    const step = (now: number) => {
      const t = now - t0; playT.current = Math.min(t, len);
      const i = Math.floor((t - lead) / BEAT_MS), cap = t < lead ? 'The march' : bs[Math.min(i, bs.length - 1)]?.t || '';
      if (cap !== last) { last = cap; setCaption(cap); }
      paint();
      const bar = wrap.current?.querySelector('.play-bar span') as HTMLElement | null; if (bar) bar.style.width = `${Math.min(100, (t / len) * 100)}%`;
      if (t < len) raf = requestAnimationFrame(step); else ui.stopPlay();
    };
    raf = requestAnimationFrame(step);
    // a hidden window gets no frames: finish quietly instead of hanging
    const bail = setTimeout(() => ui.stopPlay(), len + 4000);
    return () => { cancelAnimationFrame(raf); clearTimeout(bail); playT.current = null; };
  }, [ui.playing?.n]);

  const cellAt = (e: { clientX: number; clientY: number }): [number, number] | null => {
    const r = canvas.current!.getBoundingClientRect(), v = view.current;
    const x = Math.floor((e.clientX - r.left + v.ox) / v.s), y = Math.floor((e.clientY - r.top + v.oy) / v.s);
    return x >= 0 && y >= 0 && x < g.w && y < g.h ? [x, y] : null;
  };
  const zoom = (f: number, mx = size.current.w / 2, my = size.current.h / 2) => {
    const v = view.current, ns = Math.max(g.world ? 7 : 12, Math.min(72, v.s * f)), wx = (mx + v.ox) / v.s, wy = (my + v.oy) / v.s;
    v.s = ns; v.ox = wx * ns - mx; v.oy = wy * ns - my; clampView(); bump(n => n + 1);
  };
  const spread = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  const hc = hover && P.explored[hover[1] * g.w + hover[0]] ? g.map[hover[1] * g.w + hover[0]] : null;
  const region = g.world && hover ? g.world.regions.find(R => R.rx === Math.floor(hover[0] / RW) && R.ry === Math.floor(hover[1] / RH)) : undefined;

  return (
    <div class={`map ${ui.pick ? 'picking' : ''} ${ui.playing ? 'playing' : ''}`} ref={wrap}>
      <canvas ref={canvas}
        onMouseDown={e => { drag.current = { x: e.clientX, y: e.clientY, ox: view.current.ox, oy: view.current.oy, moved: false }; }}
        onMouseMove={e => {
          const d = drag.current;
          if (d && (e.buttons & 1)) {
            if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 4) d.moved = true;
            if (d.moved) { view.current.ox = d.ox - (e.clientX - d.x); view.current.oy = d.oy - (e.clientY - d.y); clampView(); bump(n => n + 1); }
          } else { const c = cellAt(e); if (c?.[0] !== hover?.[0] || c?.[1] !== hover?.[1]) setHover(c); }
        }}
        onMouseUp={e => { const d = drag.current; drag.current = null; if (d && !d.moved) { const c = cellAt(e); if (c) p.onCell(c[0], c[1], e.shiftKey); } }}
        onMouseLeave={() => { drag.current = null; setHover(null); }}
        onWheel={e => { e.preventDefault(); const r = canvas.current!.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top); }}
        onTouchStart={e => {
          if (e.touches.length === 2) { touch.current = { d: spread(e), s: view.current.s }; drag.current = null; }
          else { const t = e.touches[0]; drag.current = { x: t.clientX, y: t.clientY, ox: view.current.ox, oy: view.current.oy, moved: false }; }
        }}
        onTouchMove={e => {
          e.preventDefault();
          if (e.touches.length === 2 && touch.current) { const r = canvas.current!.getBoundingClientRect(); zoom((touch.current.s * spread(e) / touch.current.d) / view.current.s, (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top); return; }
          const d = drag.current, t = e.touches[0]; if (!d) return;
          if (Math.abs(t.clientX - d.x) + Math.abs(t.clientY - d.y) > 6) d.moved = true;
          if (d.moved) { view.current.ox = d.ox - (t.clientX - d.x); view.current.oy = d.oy - (t.clientY - d.y); clampView(); bump(n => n + 1); }
        }}
        onTouchEnd={e => {
          const d = drag.current; if (e.touches.length === 0) { drag.current = null; touch.current = null; }
          if (d && !d.moved && e.changedTouches[0]) { e.preventDefault(); const c = cellAt(e.changedTouches[0]); if (c) p.onCell(c[0], c[1], false); }
        }}
      />
      <div class="map-tools noprint">
        <Btn small onClick={() => zoom(1.25)} title="Zoom in">+</Btn>
        <Btn small onClick={() => zoom(0.8)} title="Zoom out">−</Btn>
        <Btn small onClick={() => { const h = g.forces[P.home] || ownForces(g, P.id)[0]; if (h) ui.select(h.x, h.y, true); }} title={P.home ? 'Go to your home' : 'Go to your band'}>{P.home ? 'Home' : 'Band'}</Btn>
      </div>
      {hover && !ui.playing && <div class="map-hover">{hover[0]},{hover[1]}{hc ? ` · ${TERRAIN[hc.t].name}` : ' · unmapped'}{region && hc ? ` · ${region.name}` : ''}</div>}
      {ui.pick && <div class="map-banner">{ui.pick.type === 'path' ? 'Click the province the force should march to. Shift-click adds a further leg.' : 'Click the province.'} <Btn small onClick={() => ui.setPick(null)}>Done</Btn></div>}
      {ui.playing && (
        <div class="play noprint">
          <div class="play-text"><b>The month, played back</b><span>{caption}</span></div>
          <div class="play-bar"><span /></div>
          <Btn small onClick={() => ui.stopPlay()}>Stop</Btn>
        </div>
      )}
      {!ui.playing && <ProvinceCard />}
    </div>
  );
}

function ProvinceCard() {
  const ui = useUI();
  const { g, P, sel } = ui;
  if (!sel) return null;
  const [x, y] = sel, i = y * g.w + x, p = g.map[i];
  if (!P.explored[i]) return <div class="prov"><h3>{x},{y}</h3><p class="muted">No one of your house has mapped this province.</p></div>;
  const mine = ownForces(g, P.id).filter(f => f.x === x && f.y === y);
  const seen = (Object.entries(P.seen) as [string, Seen][]).filter(([, s]) => s.x === x && s.y === y);
  const T = TERRAIN[p.t];
  const from = mine[0] ? null : ownForces(g, P.id).find(f => f.type === 'field' && Math.max(Math.abs(f.x - x), Math.abs(f.y - y)) === 1);
  return (
    <div class="prov">
      <h3>{x},{y} · {T.name}{p.river ? ', river' : ''}{p.road ? ', road' : ''}</h3>
      <p class="muted">{p.t === 'water' ? 'No force can cross open water.' : `Costs ${T.cost} movement points to enter${T.def ? `; defenders gain ${T.def}%` : ''}.`}{from ? ` From ${from.name}: ${Math.round(moveCost(g, from.x, from.y, x, y) * 10) / 10}.` : ''}{P.vis && !P.vis[i] ? ' Out of sight this month.' : ''}</p>
      {mine.map(f => <OwnRow key={f.id} f={f} />)}
      {seen.map(([id, s]) => <SeenRow key={id} id={+id} s={s} g={g} P={P} />)}
      {!mine.length && !seen.length && <p class="muted">Nothing is known to be here.</p>}
    </div>
  );
}

function OwnRow(p: { f: Force }) {
  const ui = useUI(), { g } = ui, f = p.f, cs = charsIn(g, f.id);
  return (
    <div class="prov-row">
      <div>
        <b>{f.name}</b> <span class="muted">F{f.id} · {forceKind(f)}{f.loc ? ` · ${fmt(f.loc.pop)} people · walls ${f.loc.walls}` : ''}</span>
        <div class="muted">{soldiers(f) ? `${fmt(soldiers(f))} soldiers, strength ${fmt(forceStr(g, f))}` : 'No soldiers'}{f.type === 'field' ? ` · ${maxMP(g, f)} movement points` : ''}</div>
        {cs.length > 0 && <div class="chips">{cs.map(c => <a key={c.id} href="#" class="chip" onClick={e => { e.preventDefault(); ui.compose(c.id); }} title={`Write an order for ${c.name}`}>{c.name}</a>)}</div>}
      </div>
      <Btn small onClick={() => ui.compose(f.id)}>Orders</Btn>
    </div>
  );
}
function SeenRow(p: { id: number; s: Seen; g: Game; P: Position }) {
  const { s, g, P, id } = p, f = g.forces[id], ally = friendly(g, P.id, s.pos), foe = hostile(g, P.id, s.pos);
  const age = g.turn - s.turn;
  return (
    <div class="prov-row">
      <div>
        {s.type !== 'lair' && s.pos > 0 && <Shield name={g.pos[s.pos].name} faction={g.pos[s.pos].faction} size={16} />} <b>{s.name}</b> <span class="muted">F{id} · {s.type === 'location' && f?.loc ? LOCKIND[f.loc.kind].name : s.kind}{f?.loc?.seat ? ' · Seat' : ''}</span>{' '}
        {s.type !== 'lair' && <Pill tone={ally ? 'good' : foe ? 'bad' : ''}>{ally ? 'Ally' : foe ? 'Hostile' : s.pos === 0 ? 'Free' : 'At peace'}</Pill>}
        <div class="muted">{s.type !== 'lair' ? `${g.pos[s.pos].name} · ` : ''}{s.size ? `${s.detail ? '' : 'about '}${fmt(s.size)} ${s.type === 'lair' ? 'creatures' : 'soldiers'}` : s.type === 'lair' ? 'numbers unknown' : 'no soldiers seen'}{age > 1 ? ` · seen ${age - 1} month${age === 2 ? '' : 's'} ago` : ''}</div>
        {s.detail && <div class="muted small">{s.detail}</div>}
      </div>
    </div>
  );
}
