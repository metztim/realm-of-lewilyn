import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  FACTIONS, LOCKIND, TERRAIN, RW, RH, charsIn, findPath, fmt, forceKind, forceStr, friendly, hostile, maxMP, moveCost, ownForces, soldiers, trimPath,
  type Ev, type Force, type Game, type Position, type Seen,
} from '../engine';
import { Btn, Pill, useUI, walk, sponsorForce, type UI } from './ctx';
import { Shield, armsFor, drawShield, type Arms } from './art';
import { createRelief, reliefAble, type Camera, type Relief, type ReliefInput, type ReliefSite } from './relief';
import { reachOf } from './counsel';
import './map.css';

const INK = '#151a28', RUBY = '#c2262e', EMERALD = '#1f8a5b', AMBER = '#f0b429', STAIN = '#f7d774', PARCH = [223, 229, 234];
const hash = (x: number, y: number, k: number) => { let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; h ^= h >>> 16; return ((h >>> 0) % 10000) / 10000; };
const facColor = (g: Game, pos: number) => FACTIONS[g.pos[pos]?.faction ?? 0]?.color || '#8a8577';
const rgb = (hex: string) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
// The flat map: the known world as a painted sheet. It is what the turn packet prints, and what a machine without WebGL 2 shows.
// The painted colours: a little deeper than the flat ones, so the washes read as land and sea.
const PAINT: Record<string, number[]> = {
  plains: rgb('#d2d39a'), forest: rgb('#a3bb83'), deep: rgb('#79996c'), hills: rgb('#cab586'), mountain: rgb('#b0a498'),
  moor: rgb('#bcbf9c'), swamp: rgb('#97b09d'), waste: rgb('#c9bbab'), water: rgb('#9fc0cf'),
};

interface View { s: number; ox: number; oy: number }
/** What the map shows for the force it takes commands for: this month's reach, and the route being dragged out. */
export interface Aim { fid: number; reach: Map<number, number> | null; ghost: { x: number; y: number; path: string } | null }
type MapProps = { onCell: (x: number, y: number, shift: boolean) => void; onDrag: (fid: number, x: number, y: number) => void };
function useAim(ui: UI): Aim | null {
  const { g, P } = ui, f = ui.focus != null ? g.forces[ui.focus] : undefined;
  const reach = useMemo(() => (f && !ui.locked ? reachOf(g, f, P.explored) : null), [f?.id, f?.x, f?.y, ui.ver, g.turn, ui.locked]);
  return f ? { fid: f.id, reach, ghost: null } : null;
}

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
  c.beginPath(); c.fillStyle = 'rgba(21,26,40,0.18)'; c.ellipse(cx + u * 0.15, cy + u * 0.8, u * 1.3, u * 0.32, 0, 0, 7); c.fill();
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
    c.fillStyle = AMBER; c.fill(); c.strokeStyle = INK; c.lineWidth = 1; c.stroke();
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
    const at = along(m.pts, ease), col = m.own ? RUBY : '#3f3a33';
    c.beginPath(); c.moveTo(X(m.pts[0][0]), Y(m.pts[0][1]));
    for (let i = 1; i <= at.i; i++) c.lineTo(X(m.pts[i][0]), Y(m.pts[i][1]));
    c.lineTo(X(at.x), Y(at.y));
    c.lineJoin = 'round'; c.lineCap = 'round';
    c.strokeStyle = 'rgba(255,250,240,0.85)'; c.lineWidth = Math.max(4, s * 0.16); c.stroke();
    c.strokeStyle = col; c.lineWidth = Math.max(2, s * 0.07); c.setLineDash(m.own ? [] : [s * 0.16, s * 0.14]); c.stroke(); c.setLineDash([]); c.lineCap = 'butt';
    const z = Math.max(14, s * 0.5);
    if (m.own) drawShield(c, mine, X(at.x) - z / 2, Y(at.y) - z / 2, z, true);
    else { c.beginPath(); c.fillStyle = '#fffaf0'; c.arc(X(at.x), Y(at.y), z * 0.34, 0, 7); c.fill(); c.strokeStyle = col; c.lineWidth = 2; c.stroke(); }
    if (s >= 20 && f < 1) { c.font = `600 ${Math.round(Math.min(12, s * 0.32))}px "Alegreya Sans", system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'bottom'; c.lineWidth = 3; c.strokeStyle = 'rgba(252,253,253,0.92)'; c.strokeText(m.name, X(at.x), Y(at.y) - z * 0.7); c.fillStyle = INK; c.fillText(m.name, X(at.x), Y(at.y) - z * 0.7); }
  }
  const t2 = t - (marches.length ? MARCH_MS : 0);
  beats(evs).forEach((e, i) => {
    const age = t2 - i * BEAT_MS; if (age < 0) return;
    const x = X(e.x), y = Y(e.y), pop = Math.min(1, age / 260), r = Math.max(9, s * 0.3) * (0.6 + 0.4 * pop);
    if (age < BEAT_MS) { c.beginPath(); c.strokeStyle = e.k === 'battle' ? `rgba(194,38,46,${1 - age / BEAT_MS})` : `rgba(240,180,41,${1 - age / BEAT_MS})`; c.lineWidth = 3; c.arc(x, y, r + (age / BEAT_MS) * s * 1.4, 0, 7); c.stroke(); }
    if (e.k === 'battle') crossed(c, x, y, r * 0.8, e.won ? EMERALD : RUBY);
    else { c.beginPath(); c.fillStyle = e.tone === 'bad' ? RUBY : e.tone === 'good' ? EMERALD : AMBER; c.strokeStyle = '#fffaf0'; c.lineWidth = 2; c.moveTo(x, y - r); c.lineTo(x + r * 0.7, y); c.lineTo(x, y + r); c.lineTo(x - r * 0.7, y); c.closePath(); c.fill(); c.stroke(); }
  });
}

function draw(c: CanvasRenderingContext2D, W: number, H: number, v: View, ui: UI, hover: [number, number] | null, playT: number | null, aim: Aim | null = null) {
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
    else { c.strokeStyle = 'rgba(252,253,253,0.7)'; c.lineWidth = Math.max(2, s * 0.11); c.stroke(); c.strokeStyle = '#7b5c3a'; c.lineWidth = Math.max(1, s * 0.05); c.setLineDash([s * 0.13, s * 0.1]); c.stroke(); }
    c.setLineDash([]);
  }
  c.lineCap = 'butt';
  // what is out of sight fades toward parchment; a faint grid when close
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * g.w + x; if (!P.explored[i]) continue;
    const px = Math.round(x * s - v.ox), py = Math.round(y * s - v.oy);
    if (vis && !vis[i]) { c.fillStyle = 'rgba(223,229,234,0.42)'; c.fillRect(px, py, s + 1, s + 1); }
    if (s >= 24) { c.strokeStyle = 'rgba(21,26,40,0.07)'; c.lineWidth = 1; c.strokeRect(px + 0.5, py + 0.5, s, s); }
  }
  // the names of the regions, written large across the land
  if (g.world && s <= 40) {
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const R of g.world.regions) {
      let seen = 0; for (let y = R.ry * RH; y < (R.ry + 1) * RH; y += 2) for (let x = R.rx * RW; x < (R.rx + 1) * RW; x += 2) if (P.explored[y * g.w + x]) seen++;
      if (seen < 8) continue;
      const cx = (R.rx + 0.5) * RW * s - v.ox, cy = (R.ry + 0.5) * RH * s - v.oy; if (cx < -400 || cy < -100 || cx > W + 400 || cy > H + 100) continue;
      const size = Math.max(13, Math.min(34, s * 1.5));
      c.font = `italic 600 ${size}px "Texturina", Georgia, serif`;
      try { (c as any).letterSpacing = `${Math.round(size * 0.35)}px`; } catch { /* older canvases */ }
      c.fillStyle = 'rgba(21,26,40,0.26)'; c.fillText(R.name.toUpperCase(), cx, cy);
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
      c.beginPath(); c.fillStyle = 'rgba(21,26,40,0.2)'; c.ellipse(bx + z * 0.55, by + z * 1.02, z * 0.42, z * 0.12, 0, 0, 7); c.fill();
      drawShield(c, armsFor(g, b.pos), bx, by, z, b.mine);
      c.globalAlpha = 1;
    });
  }
  c.textAlign = 'center'; c.textBaseline = 'top';
  for (const l of labels) {
    c.font = `${l.bold ? '600 ' : ''}${Math.round(Math.min(13, s * 0.36))}px "Texturina", Georgia, serif`;
    c.lineWidth = 3; c.strokeStyle = 'rgba(252,253,253,0.9)'; c.strokeText(l.t, l.x, l.y - 2); c.fillStyle = INK; c.fillText(l.t, l.x, l.y - 2);
  }
  if (playT !== null && ui.playing) { drawPlay(c, v, ui, ui.playing.evs, playT); return; }
  // the force under command: how far it can go this month, and the route being dragged out
  const af = aim ? g.forces[aim.fid] : undefined;
  if (aim && af) {
    if (aim.reach) for (const [k] of aim.reach) {
      const x = k % g.w, y = Math.floor(k / g.w); if (x < x0 || x > x1 || y < y0 || y > y1 || (x === af.x && y === af.y)) continue;
      c.beginPath(); c.fillStyle = 'rgba(240,180,41,0.9)'; c.arc(x * s - v.ox + s / 2, y * s - v.oy + s / 2, Math.max(2, s * 0.085), 0, 7); c.fill(); c.strokeStyle = INK; c.lineWidth = 1; c.stroke();
    }
    const fx = af.x * s - v.ox + s / 2, fy = af.y * s - v.oy + s / 2;
    c.beginPath(); c.strokeStyle = '#fffaf0'; c.lineWidth = 5; c.arc(fx, fy, s * 0.5, 0, 7); c.stroke(); c.beginPath(); c.strokeStyle = AMBER; c.lineWidth = 3; c.arc(fx, fy, s * 0.5, 0, 7); c.stroke();
    if (aim.ghost && aim.ghost.path) {
      c.beginPath(); c.moveTo(fx, fy); for (const [x, y] of walk(af, aim.ghost.path)) c.lineTo(x * s - v.ox + s / 2, y * s - v.oy + s / 2);
      c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = '#fffaf0'; c.lineWidth = Math.max(5, s * 0.18); c.stroke(); c.strokeStyle = RUBY; c.lineWidth = Math.max(2.5, s * 0.09); c.stroke(); c.lineCap = 'butt';
    }
  }
  // route being written
  const d = ui.draft, df = d && d.code === 'V1' ? sponsorForce(g, d.who) : undefined;
  const routes: { f: Force; path: string; mode: string; live: boolean; ghost?: boolean }[] = [];
  for (const o of P.orders) if (o.code === 'V1' && g.forces[o.who] && o.uid !== ui.editing) routes.push({ f: g.forces[o.who], path: String(o.p.path || ''), mode: o.p.mode, live: false });
  for (const o of ui.ghost) if (o.code === 'V1' && g.forces[o.who]) routes.push({ f: g.forces[o.who], path: String(o.p.path || ''), mode: o.p.mode, live: false, ghost: true });
  if (df && d!.p.path) routes.push({ f: df, path: String(d!.p.path), mode: d!.p.mode, live: true });
  for (const r of routes) {
    const reach = trimPath(g, r.f, r.path, r.mode === 'forced' ? 1.3 : r.mode === 'stealth' ? 0.7 : 1).length, pts = walk(r.f, r.path);
    let px = r.f.x * s - v.ox + s / 2, py = r.f.y * s - v.oy + s / 2;
    pts.forEach(([x, y], i) => {
      const nx = x * s - v.ox + s / 2, ny = y * s - v.oy + s / 2;
      c.beginPath(); c.moveTo(px, py); c.lineTo(nx, ny);
      c.strokeStyle = r.ghost ? AMBER : r.live ? RUBY : 'rgba(194,38,46,0.55)'; c.lineWidth = Math.max(2, s * 0.08); c.setLineDash(i < reach ? [] : [s * 0.14, s * 0.14]); c.stroke(); c.setLineDash([]);
      if (i === reach - 1 || i === pts.length - 1) { c.beginPath(); c.fillStyle = i === reach - 1 ? RUBY : '#fffaf0'; c.arc(nx, ny, s * 0.11, 0, 7); c.fill(); c.strokeStyle = RUBY; c.lineWidth = 1.5; c.stroke(); }
      px = nx; py = ny;
    });
  }
  // contests the house can see: a pennon where the heralds have called one
  for (const k of g.contests || []) {
    if (k.done || k.x < x0 || k.x > x1 || k.y < y0 || k.y > y1) continue;
    const cx = k.x * s - v.ox + s * 0.14, cy = k.y * s - v.oy + s * 0.9, u = s * 0.16;
    c.strokeStyle = INK; c.lineWidth = Math.max(1, s * 0.04); c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx, cy - u * 2.6); c.stroke();
    c.beginPath(); c.fillStyle = AMBER; c.moveTo(cx, cy - u * 2.6); c.lineTo(cx + u * 1.7, cy - u * 2.1); c.lineTo(cx, cy - u * 1.5); c.closePath(); c.fill(); c.stroke();
  }
  const ring = (x: number, y: number, color: string, w: number) => { c.strokeStyle = color; c.lineWidth = w; c.strokeRect(Math.round(x * s - v.ox) + w / 2, Math.round(y * s - v.oy) + w / 2, s - w, s - w); };
  if (hover) ring(hover[0], hover[1], 'rgba(21,26,40,0.45)', 1);
  if (ui.sel) { ring(ui.sel[0], ui.sel[1], '#fffaf0', 4); ring(ui.sel[0], ui.sel[1], INK, 2); }
  const spot = d && Object.values(d.p).find(x => Array.isArray(x) && x.length === 2);
  if (spot) ring(spot[0], spot[1], RUBY, 3);
  for (const o of ui.ghost) { const t = 'target' in o.p ? g.forces[+o.p.target] : undefined; if (t && t.x >= 0) ring(t.x, t.y, RUBY, 3); }
}

/** A stretch of the known world as a picture: the provinces from ax,ay to bx,by, each `s` pixels wide. */
export function landImage(ui: UI, ax: number, ay: number, bx: number, by: number, s = 64): string {
  const cols = bx - ax + 1, rows = by - ay + 1, cv = document.createElement('canvas'); cv.width = cols * s; cv.height = rows * s;
  const c = cv.getContext('2d'); if (!c) return '';
  draw(c, cv.width, cv.height, { s, ox: ax * s, oy: ay * s }, { ...ui, sel: null, draft: null, playing: null, pick: null, focus: null, ghost: [] }, null, null);
  return cv.toDataURL('image/jpeg', 0.9);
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
  c.fillStyle = '#151a28'; c.font = '11px "Alegreya Sans", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const every = s >= 22 ? 1 : s >= 16 ? 2 : 5;
  for (let x = ax; x <= bx; x++) if (x % every === 0) c.fillText(String(x), m + (x - ax + 0.5) * s, m / 2);
  for (let y = ay; y <= by; y++) if (y % every === 0) c.fillText(String(y), m / 2, m + (y - ay + 0.5) * s);
  c.strokeStyle = 'rgba(21,26,40,0.28)'; c.lineWidth = 1; c.beginPath();
  for (let x = 0; x <= cols; x++) { c.moveTo(m + x * s + 0.5, m); c.lineTo(m + x * s + 0.5, cv.height); }
  for (let y = 0; y <= rows; y++) { c.moveTo(m, m + y * s + 0.5); c.lineTo(cv.width, m + y * s + 0.5); }
  c.stroke();
  return { url: cv.toDataURL('image/png'), w: cv.width, h: cv.height };
}

function FlatMap(p: MapProps) {
  const ui = useUI();
  const { g, P } = ui;
  const aim = useAim(ui), ghost = useRef<Aim['ghost']>(null);
  const wrap = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ s: 34, ox: 0, oy: 0 });
  const size = useRef({ w: 800, h: 600 });
  const [, bump] = useState(0);
  const [hover, setHover] = useState<[number, number] | null>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number; moved: boolean; march?: number } | null>(null);
  const touch = useRef<{ d: number; s: number } | null>(null);
  const playT = useRef<number | null>(null);
  const [caption, setCaption] = useState('');

  const clampView = () => {
    // a little of the view may lie past the edge of the realm, so a home on the coast does not sit in the corner
    const v = view.current, { w, h } = size.current, mx = Math.max(v.s * 2, w * 0.28), my = Math.max(v.s * 2, h * 0.28);
    v.ox = Math.max(-mx, Math.min(g.w * v.s - w + mx, v.ox)); v.oy = Math.max(-my, Math.min(g.h * v.s - h + my, v.oy));
  };
  const centerOn = (x: number, y: number) => { const v = view.current; v.ox = (x + 0.5) * v.s - size.current.w / 2; v.oy = (y + 0.5) * v.s - size.current.h / 2; clampView(); bump(n => n + 1); };
  const paint = () => {
    const cv = canvas.current; if (!cv) return;
    const dpr = window.devicePixelRatio || 1, { w, h } = size.current;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const c = cv.getContext('2d')!; c.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(c, w, h, view.current, ui, hover, playT.current, aim ? { ...aim, ghost: ghost.current } : null);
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
  // a press on the banner of the force under command starts a march, not a pan
  const grab = (e: { clientX: number; clientY: number }) => { const f = aim && !ui.locked && !ui.pick && !ui.playing ? g.forces[aim.fid] : undefined, c = f && cellAt(e); return f && c && c[0] === f.x && c[1] === f.y ? f.id : undefined; };
  const aimAt = (fid: number, e: { clientX: number; clientY: number }) => {
    const f = g.forces[fid], c = cellAt(e); if (!f || !c) return;
    if (ghost.current && ghost.current.x === c[0] && ghost.current.y === c[1]) return;
    ghost.current = { x: c[0], y: c[1], path: findPath(g, f.x, f.y, c[0], c[1], P.explored)?.path || '' }; setHover(c); bump(n => n + 1);
  };
  const drop = (d: { march?: number; moved: boolean }) => { const gh = ghost.current; ghost.current = null; bump(n => n + 1); if (d.march != null && d.moved && gh && gh.path) { p.onDrag(d.march, gh.x, gh.y); return true; } return false; };
  const zoom = (f: number, mx = size.current.w / 2, my = size.current.h / 2) => {
    const v = view.current, ns = Math.max(g.world ? 7 : 12, Math.min(72, v.s * f)), wx = (mx + v.ox) / v.s, wy = (my + v.oy) / v.s;
    v.s = ns; v.ox = wx * ns - mx; v.oy = wy * ns - my; clampView(); bump(n => n + 1);
  };
  const spread = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  return (
    <div class={`map ${ui.pick ? 'picking' : ''} ${ui.playing ? 'playing' : ''} ${aim && !ui.locked ? 'aiming' : ''}`} ref={wrap}>
      <canvas ref={canvas}
        onMouseDown={e => { drag.current = { x: e.clientX, y: e.clientY, ox: view.current.ox, oy: view.current.oy, moved: false, march: grab(e) }; }}
        onMouseMove={e => {
          const d = drag.current;
          if (d && (e.buttons & 1)) {
            if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 4) d.moved = true;
            if (d.moved && d.march != null) { aimAt(d.march, e); return; }
            if (d.moved) { view.current.ox = d.ox - (e.clientX - d.x); view.current.oy = d.oy - (e.clientY - d.y); clampView(); bump(n => n + 1); }
          } else { const c = cellAt(e); if (c?.[0] !== hover?.[0] || c?.[1] !== hover?.[1]) setHover(c); }
        }}
        onMouseUp={e => { const d = drag.current; drag.current = null; if (d && drop(d)) return; if (d && !d.moved) { const c = cellAt(e); if (c) p.onCell(c[0], c[1], e.shiftKey); } }}
        onMouseLeave={() => { drag.current = null; ghost.current = null; setHover(null); }}
        onWheel={e => { e.preventDefault(); const r = canvas.current!.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top); }}
        onTouchStart={e => {
          if (e.touches.length === 2) { touch.current = { d: spread(e), s: view.current.s }; drag.current = null; }
          else { const t = e.touches[0]; drag.current = { x: t.clientX, y: t.clientY, ox: view.current.ox, oy: view.current.oy, moved: false, march: grab(t) }; }
        }}
        onTouchMove={e => {
          e.preventDefault();
          if (e.touches.length === 2 && touch.current) { const r = canvas.current!.getBoundingClientRect(); zoom((touch.current.s * spread(e) / touch.current.d) / view.current.s, (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top); return; }
          const d = drag.current, t = e.touches[0]; if (!d) return;
          if (Math.abs(t.clientX - d.x) + Math.abs(t.clientY - d.y) > 6) d.moved = true;
          if (d.moved && d.march != null) { aimAt(d.march, t); return; }
          if (d.moved) { view.current.ox = d.ox - (t.clientX - d.x); view.current.oy = d.oy - (t.clientY - d.y); clampView(); bump(n => n + 1); }
        }}
        onTouchEnd={e => {
          const d = drag.current; if (e.touches.length === 0) { drag.current = null; touch.current = null; }
          if (d && drop(d)) { e.preventDefault(); return; }
          if (d && !d.moved && e.changedTouches[0]) { e.preventDefault(); const c = cellAt(e.changedTouches[0]); if (c) p.onCell(c[0], c[1], false); }
        }}
      />
      <Furniture hover={hover} caption={caption}>
        <Btn small onClick={() => zoom(1.25)} title="Zoom in">+</Btn>
        <Btn small onClick={() => zoom(0.8)} title="Zoom out">−</Btn>
        <HomeBtn />
      </Furniture>
    </div>
  );
}

/** What lies over either map: the tools, the province under the pointer, the banner while picking, the playback bar, and the province card. */
function Furniture(p: { hover: [number, number] | null; caption: string; children: ComponentChildren }) {
  const ui = useUI(), { g, P } = ui, hover = p.hover;
  const hc = hover && P.explored[hover[1] * g.w + hover[0]] ? g.map[hover[1] * g.w + hover[0]] : null;
  const region = g.world && hover ? g.world.regions.find(R => R.rx === Math.floor(hover[0] / RW) && R.ry === Math.floor(hover[1] / RH)) : undefined;
  return (
    <>
      <div class="map-tools noprint">{p.children}</div>
      {hover && !ui.playing && <div class="map-hover">{hover[0]},{hover[1]}{hc ? ` · ${TERRAIN[hc.t].name}` : ' · unmapped'}{region && hc ? ` · ${region.name}` : ''}</div>}
      {ui.pick && <div class="map-banner">{ui.pick.type === 'path' ? 'Click the province the force should march to. Shift-click adds a further leg.' : 'Click the province.'} <Btn small onClick={() => ui.setPick(null)}>Done</Btn></div>}
      {ui.playing && (
        <div class="play noprint">
          <div class="play-text"><b>The month, played back</b><span>{p.caption}</span></div>
          <div class="play-bar"><span /></div>
          <Btn small onClick={() => ui.stopPlay()}>Stop</Btn>
        </div>
      )}
      {!ui.playing && <ProvinceCard />}
    </>
  );
}
function HomeBtn() {
  const ui = useUI(), { g, P } = ui;
  return <Btn small onClick={() => { const h = g.forces[P.home] || ownForces(g, P.id)[0]; if (h) ui.select(h.x, h.y, true); }} title={P.home ? 'Go to your home' : 'Go to your band'}>{P.home ? 'Home' : 'Band'}</Btn>;
}

// ---------- the relief: the same world as lit land, with its names and banners drawn over it ----------
const SANS = '"Alegreya Sans", "Trebuchet MS", system-ui, sans-serif', DISPLAY = '"Grenze Gotisch", "Texturina", Georgia, serif';
const TOP: Record<string, number> = { hamlet: 0.08, village: 0.13, town: 0.21, castle: 0.3, city: 0.27 };
const MAJOR: Record<string, boolean> = { town: true, castle: true, city: true };
const isDark = () => document.documentElement.dataset.theme === 'dark';
const clampN = (a: number, b: number, v: number) => Math.max(a, Math.min(b, v));

interface Holding { x: number; y: number; kind: string; name: string; pos: number; mine: boolean; seat: boolean; stale: boolean; lair: boolean; ruin: boolean }
/** Every holding and lair the house keeps or has seen, one to a province. */
function holdings(g: Game, P: Position): Holding[] {
  const out: Holding[] = [], at = new Set<number>();
  const add = (h: Holding) => { const k = h.y * g.w + h.x; if (!at.has(k)) { at.add(k); out.push(h); } };
  for (const f of ownForces(g, P.id)) if (f.type === 'location') add({ x: f.x, y: f.y, kind: f.loc!.kind, name: f.name, pos: f.pos, mine: true, seat: f.loc!.seat, stale: false, lair: false, ruin: false });
  for (const [id, sn] of Object.entries(P.seen) as [string, Seen][]) {
    if (sn.type === 'field') continue;
    const f = g.forces[+id];
    add({ x: sn.x, y: sn.y, kind: f?.loc?.kind || sn.kind.toLowerCase(), name: sn.name, pos: sn.pos, mine: false, seat: !!f?.loc?.seat, stale: sn.turn < g.turn - 1, lair: sn.type === 'lair', ruin: !!f?.lair?.ruin });
  }
  return out;
}
/** The world as the relief wants it: only what the house has mapped, and where that lies. */
function worldOf(g: Game, P: Position): { key: string; inp: ReliefInput; box: number[]; sites: Holding[] } {
  let seen = 0, ax = g.w, ay = g.h, bx = -1, by = -1;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (P.explored[y * g.w + x]) { seen++; ax = Math.min(ax, x); bx = Math.max(bx, x); ay = Math.min(ay, y); by = Math.max(by, y); }
  if (bx < 0) { ax = ay = 0; bx = g.w - 1; by = g.h - 1; }
  const sites = holdings(g, P), vis = P.vis;
  const cell = (x: number, y: number) => { const i = y * g.w + x; if (!P.explored[i]) return null; const p = g.map[i]; return { t: p.t, river: !!p.river, road: !!p.road, vis: !vis || !!vis[i] }; };
  const rs: ReliefSite[] = sites.map(h => ({ x: h.x, y: h.y, kind: h.kind, mine: h.mine, color: facColor(g, h.pos), lair: h.lair, ruin: h.ruin }));
  const key = `${g.name}|${g.seed}|${g.w}x${g.h}|${P.id}|${g.turn}|${seen}|${rs.map(r => `${r.x},${r.y},${r.kind},${+r.mine},${r.color}`).join(';')}`;
  return { key, inp: { w: g.w, h: g.h, seed: g.seed, cell, sites: rs }, box: [ax, ay, bx + 1, by + 1], sites };
}

function starPath(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath();
}

/** Names, arms, banners, marches, and the month's events, drawn flat over the lit land where each stands. */
function drawOver(c: CanvasRenderingContext2D, R: Relief, ui: UI, sites: Holding[], W: number, H: number, s: number, playT: number | null, night: boolean, aim: Aim | null = null) {
  const { g, P } = ui, small = W < 520, ph = small ? 19 : 23, fs = small ? 11.5 : 13.5;
  const K = night ? { float: 'rgba(10,13,20,0.94)', line: '#46527a', text: '#eceee4', shade: 'rgba(0,0,0,0.5)', halo: 'rgba(10,13,20,0.85)' } : { float: 'rgba(252,253,253,0.96)', line: '#121827', text: '#151a28', shade: 'rgba(10,13,20,0.28)', halo: 'rgba(252,253,253,0.88)' };
  const at = (x: number, y: number, lift = 0) => R.project(x + 0.5, R.heightAt(x + 0.5, y + 0.5) + lift, y + 0.5);
  const inView = (q: number[]) => q[2] > 0 && q[0] > -90 && q[0] < W + 90 && q[1] > -30 && q[1] < H + 70;
  const font = `700 ${fs}px ${SANS}`; c.font = font;
  const cap = c.measureText('H').actualBoundingBoxAscent;
  c.lineJoin = 'round'; c.lineCap = 'butt';
  // a line laid over the land from province to province, following the ground between them
  const trail = (pts: number[][]) => {
    c.beginPath(); let pen = false;
    const to = (x: number, y: number) => { const q = at(x, y, 0.035); if (q[2] <= 0) { pen = false; return; } if (pen) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); pen = true; };
    pts.forEach((p, i) => { if (!i) { to(p[0], p[1]); return; } const a = pts[i - 1]; for (let k = 1; k <= 4; k++) to(a[0] + (p[0] - a[0]) * k / 4, a[1] + (p[1] - a[1]) * k / 4); });
  };
  const taken: number[][] = [];
  const room = (r: number[]) => !taken.some(t => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1]);
  const box = (x: number, y: number, w: number, h: number, rad: number) => { c.beginPath(); c.moveTo(x + rad, y); c.arcTo(x + w, y, x + w, y + h, rad); c.arcTo(x + w, y + h, x, y + h, rad); c.arcTo(x, y + h, x, y, rad); c.arcTo(x, y, x + w, y, rad); c.closePath(); };
  /** A name plate, or a round badge when there is no name, standing on a stem over a point. False when there was no room for it. */
  const plate = (px: number, py: number, o: { arms: Arms; name?: string; own: boolean; star?: boolean; stem: number; alpha?: number; size?: number; force?: boolean }) => {
    const h = o.size || ph, a = Math.round(h * 0.57), tw = o.name ? c.measureText(o.name).width : 0;
    const w = o.name ? 5 + a + 5 + tw + (o.star ? 13 : 0) + 8 : h, x = Math.round(px - w / 2), y = Math.round(py - o.stem - h), r = [x - 3, y - 3, x + w + 3, y + h + 4];
    if (!o.force && !room(r)) return false;
    taken.push(r); c.globalAlpha = o.alpha ?? 1;
    const edge = o.own ? '#121827' : K.line, rad = o.name ? 3 : h / 2, cy = y + h / 2;
    c.fillStyle = edge; c.fillRect(px - 0.75, y + h, 1.5, o.stem);
    box(x, y + 2, w, h, rad); c.fillStyle = K.shade; c.fill();
    box(x, y, w, h, rad);
    if (o.own) { const gr = c.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, STAIN); gr.addColorStop(1, '#e9a21e'); c.fillStyle = gr; } else c.fillStyle = K.float;
    c.fill(); c.lineWidth = 1.5; c.strokeStyle = edge; c.stroke();
    drawShield(c, o.arms, o.name ? x + 5 : x + (w - a) / 2, cy - a / 2, a);
    if (o.name) {
      c.fillStyle = o.own ? '#1c1503' : K.text; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(o.name, x + 10 + a, cy + cap / 2);
      if (o.star) { starPath(c, x + 10 + a + tw + 8, cy, 5); c.fillStyle = o.own ? '#1c1503' : AMBER; c.fill(); }
    }
    c.globalAlpha = 1; return true;
  };

  // the names of the regions, written large across the land
  if (g.world && s <= 40) {
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowBlur = 8; c.shadowOffsetY = night ? 1 : 0;
    c.shadowColor = night ? 'rgba(10,13,20,0.6)' : 'rgba(252,253,253,0.95)'; c.fillStyle = night ? 'rgba(255,255,255,0.6)' : 'rgba(18,24,39,0.5)';
    for (const Rg of g.world.regions) {
      let n = 0; for (let y = Rg.ry * RH; y < (Rg.ry + 1) * RH; y += 2) for (let x = Rg.rx * RW; x < (Rg.rx + 1) * RW; x += 2) if (P.explored[y * g.w + x]) n++;
      if (n < 8) continue;
      const q = R.project((Rg.rx + 0.5) * RW, 0, (Rg.ry + 0.5) * RH); if (q[2] <= 0 || q[0] < -400 || q[0] > W + 400 || q[1] < -100 || q[1] > H + 100) continue;
      const size = clampN(15, 34, R.unit(q[2]) * 1.5);
      c.font = `500 ${size}px ${DISPLAY}`;
      try { (c as any).letterSpacing = `${Math.round(size * 0.2)}px`; } catch { /* older canvases */ }
      c.fillText(Rg.name.toUpperCase(), q[0], q[1]);
      try { (c as any).letterSpacing = '0px'; } catch { /* older canvases */ }
    }
    c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0; c.font = font;
  }

  const playing = playT !== null && ui.playing ? ui.playing.evs : null;
  if (!playing) {
    // the force under command: how far it can go this month, a ring about it, and the route being dragged out
    const af = aim ? g.forces[aim.fid] : undefined;
    if (aim && af) {
      const flat = Math.max(0.35, Math.sin(R.pitch()));
      if (aim.reach) for (const [k] of aim.reach) {
        const x = k % g.w, y = Math.floor(k / g.w); if (x === af.x && y === af.y) continue;
        const q = at(x, y, 0.03); if (!inView(q)) continue;
        const r = clampN(2.2, 6, R.unit(q[2]) * 0.085);
        c.beginPath(); c.ellipse(q[0], q[1], r, r * flat, 0, 0, 7); c.fillStyle = 'rgba(247,215,116,0.95)'; c.fill(); c.lineWidth = 1.2; c.strokeStyle = '#121827'; c.stroke();
      }
      const q = at(af.x, af.y, 0.03);
      if (inView(q)) { const r = R.unit(q[2]) * 0.52; c.beginPath(); c.ellipse(q[0], q[1], r, r * flat, 0, 0, 7); c.lineWidth = 5; c.strokeStyle = K.halo; c.stroke(); c.lineWidth = 2.5; c.strokeStyle = AMBER; c.stroke(); }
      if (aim.ghost && aim.ghost.path) {
        trail([[af.x, af.y], ...walk(af, aim.ghost.path)]);
        c.lineCap = 'round'; c.strokeStyle = K.halo; c.lineWidth = Math.max(5, s * 0.18); c.stroke(); c.strokeStyle = RUBY; c.lineWidth = Math.max(2.5, s * 0.09); c.stroke(); c.lineCap = 'butt';
      }
    }
    // marches already ordered, and the one being written
    const d = ui.draft, df = d && d.code === 'V1' ? sponsorForce(g, d.who) : undefined;
    const routes: { f: Force; path: string; mode: string; live: boolean; ghost?: boolean }[] = [];
    for (const o of P.orders) if (o.code === 'V1' && g.forces[o.who] && o.uid !== ui.editing) routes.push({ f: g.forces[o.who], path: String(o.p.path || ''), mode: o.p.mode, live: false });
    for (const o of ui.ghost) if (o.code === 'V1' && g.forces[o.who]) routes.push({ f: g.forces[o.who], path: String(o.p.path || ''), mode: o.p.mode, live: false, ghost: true });
    if (df && d!.p.path) routes.push({ f: df, path: String(d!.p.path), mode: d!.p.mode, live: true });
    for (const r of routes) {
      const reach = trimPath(g, r.f, r.path, r.mode === 'forced' ? 1.3 : r.mode === 'stealth' ? 0.7 : 1).length, pts = walk(r.f, r.path);
      let prev: number[] = [r.f.x, r.f.y];
      pts.forEach((p, i) => {
        trail([prev, p]);
        c.lineCap = 'round'; c.strokeStyle = K.halo; c.lineWidth = Math.max(4, s * 0.15); c.stroke();
        c.strokeStyle = r.ghost ? AMBER : RUBY; c.globalAlpha = r.live || r.ghost ? 1 : 0.7; c.lineWidth = Math.max(2, s * 0.075); c.setLineDash(i < reach ? [] : [s * 0.14, s * 0.16]); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; c.lineCap = 'butt';
        if (i === reach - 1 || i === pts.length - 1) { const q = at(p[0], p[1], 0.035); if (q[2] > 0) { c.beginPath(); c.fillStyle = i === reach - 1 ? RUBY : '#fcfdfd'; c.arc(q[0], q[1], Math.max(3.5, s * 0.11), 0, 7); c.fill(); c.strokeStyle = i === reach - 1 ? '#fcfdfd' : RUBY; c.lineWidth = 1.5; c.stroke(); } }
        prev = p;
      });
    }
    // what a plan being weighed goes after, ringed
    for (const o of ui.ghost) {
      const t = 'target' in o.p ? g.forces[+o.p.target] : undefined; if (!t || t.x < 0) continue;
      const q = at(t.x, t.y, 0.03); if (!inView(q)) continue;
      const r = R.unit(q[2]) * 0.62, flat = Math.max(0.35, Math.sin(R.pitch()));
      c.beginPath(); c.ellipse(q[0], q[1], r, r * flat, 0, 0, 7); c.lineWidth = 6; c.strokeStyle = K.halo; c.stroke(); c.lineWidth = 3; c.strokeStyle = RUBY; c.stroke();
    }
    // contests the house can see: a pennon where the heralds have called one
    for (const k of g.contests || []) {
      if (k.done) continue;
      const q = R.project(k.x + 0.2, R.heightAt(k.x + 0.2, k.y + 0.8), k.y + 0.8); if (!inView(q)) continue;
      const u = clampN(5, 12, R.unit(q[2]) * 0.2);
      c.strokeStyle = '#121827'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(q[0], q[1] - u * 2.6); c.stroke();
      c.beginPath(); c.fillStyle = AMBER; c.moveTo(q[0], q[1] - u * 2.6); c.lineTo(q[0] + u * 1.7, q[1] - u * 2.1); c.lineTo(q[0], q[1] - u * 1.5); c.closePath(); c.fill(); c.stroke();
    }
  }

  // holdings: your own first, then seats and towns, so the plates that matter most find room
  const plates = new Map<number, number[]>();
  const rank = (h: Holding) => (h.mine ? 4 : 0) + (h.seat ? 2 : 0) + (MAJOR[h.kind] ? 1 : 0);
  for (const h of sites.filter(h => !h.lair).sort((a, b) => rank(b) - rank(a))) {
    const q = at(h.x, h.y, TOP[h.kind] ?? 0.2); if (!inView(q)) continue;
    const u = R.unit(q[2]), major = MAJOR[h.kind] || h.mine || h.seat; if (u < 12 && !major) continue;
    const o = { arms: armsFor(g, h.pos), own: h.mine, stem: clampN(4, 12, u * 0.3), alpha: h.stale ? 0.62 : 1 };
    if (!((u >= 24 || (major && u >= 16)) && plate(q[0], q[1], { ...o, name: h.name, star: h.seat }))) { if (!plate(q[0], q[1], { ...o, size: u < 12 ? 15 : ph - 2 })) continue; }
    plates.set(h.y * g.w + h.x, taken[taken.length - 1]);
  }
  // forces in the field: a badge of arms at the corner of the province, up to three to a province
  const banners = new Map<number, { pos: number; mine: boolean; party: boolean; stale: boolean }[]>();
  const banner = (x: number, y: number, pos: number, mine: boolean, party: boolean, stale: boolean) => { const k = y * g.w + x; if (!banners.has(k)) banners.set(k, []); banners.get(k)!.push({ pos, mine, party, stale }); };
  for (const f of ownForces(g, P.id)) if (f.type === 'field') banner(f.x, f.y, f.pos, true, soldiers(f) === 0, false);
  for (const sn of Object.values(P.seen) as Seen[]) if (sn.type === 'field') banner(sn.x, sn.y, sn.pos, false, sn.kind === 'Party', sn.turn < g.turn - 1);
  for (const [k, list] of banners) {
    const x = k % g.w, y = Math.floor(k / g.w), q = R.project(x + 0.84, R.heightAt(x + 0.84, y + 0.7) + 0.03, y + 0.7); if (!inView(q)) continue;
    const u = R.unit(q[2]);
    list.sort((a, b) => +a.mine - +b.mine);
    list.slice(-3).forEach((b, i, l) => {
      if (u < 9 && !b.mine) return;
      const z = (u < 14 ? 16 : ph) - (b.party ? 4 : 0), n = l.length - 1 - i, by = plates.get(k);
      // a force in a holding stands at the end of the holding's plate, so the name stays readable
      if (by) plate(by[2] - 4 + z / 2 + n * z * 0.7, by[3] - 4, { arms: armsFor(g, b.pos), own: b.mine, stem: 0, alpha: b.stale ? 0.55 : 1, size: z, force: true });
      else plate(q[0] - n * z * 0.7, q[1] - n * 3, { arms: armsFor(g, b.pos), own: b.mine, stem: clampN(3, 8, u * 0.2), alpha: b.stale ? 0.55 : 1, size: z, force: true });
    });
  }

  if (!playing) return;
  // the month played back: the marches first, then each battle and event in its turn
  const marches = playing.filter(e => e.k === 'march') as Extract<Ev, { k: 'march' }>[], f = marches.length ? Math.min(1, playT! / MARCH_MS) : 1, ease = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
  const mine = armsFor(g, P.id);
  for (const m of [...marches].sort((a, b) => +b.own - +a.own)) {
    const p = along(m.pts, ease), col = m.own ? RUBY : night ? '#c9cfdb' : '#2c3447';
    trail([...m.pts.slice(0, p.i + 1), [p.x, p.y]]);
    c.lineCap = 'round'; c.strokeStyle = K.halo; c.lineWidth = Math.max(4, s * 0.16); c.stroke();
    c.strokeStyle = col; c.lineWidth = Math.max(2, s * 0.075); c.setLineDash(m.own ? [] : [s * 0.16, s * 0.16]); c.stroke(); c.setLineDash([]); c.lineCap = 'butt';
    const q = at(p.x, p.y, 0.06); if (q[2] <= 0) continue;
    if (m.own) plate(q[0], q[1], { arms: mine, own: true, stem: 5, force: true });
    else { c.beginPath(); c.fillStyle = '#fcfdfd'; c.arc(q[0], q[1] - 6, 6, 0, 7); c.fill(); c.strokeStyle = col; c.lineWidth = 2; c.stroke(); }
    if (s >= 20 && f < 1) { // the marcher's name, unless another name already stands there
      c.font = font; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      const ty = q[1] - (m.own ? ph + 12 : 18), tw = c.measureText(m.name).width / 2 + 4, r = [q[0] - tw, ty - fs, q[0] + tw, ty + 4];
      if (room(r)) { taken.push(r); c.lineWidth = 3; c.strokeStyle = K.halo; c.strokeText(m.name, q[0], ty); c.fillStyle = K.text; c.fillText(m.name, q[0], ty); }
    }
  }
  const t2 = playT! - (marches.length ? MARCH_MS : 0), flat = Math.sin(R.pitch());
  beats(playing).forEach((e, i) => {
    const age = t2 - i * BEAT_MS; if (age < 0) return;
    const q = at(e.x, e.y, 0.05); if (q[2] <= 0) return;
    const u = R.unit(q[2]), pop = Math.min(1, age / 260), r = Math.max(9, u * 0.3) * (0.6 + 0.4 * pop), x = q[0], y = q[1] - r * 0.6;
    if (age < BEAT_MS) { const rr = r + (age / BEAT_MS) * u * 1.4; c.beginPath(); c.strokeStyle = e.k === 'battle' ? `rgba(194,38,46,${1 - age / BEAT_MS})` : `rgba(240,180,41,${1 - age / BEAT_MS})`; c.lineWidth = 3; c.ellipse(q[0], q[1], rr, rr * flat, 0, 0, 7); c.stroke(); }
    if (e.k === 'battle') crossed(c, x, y, r * 0.8, e.won ? EMERALD : RUBY);
    else { c.beginPath(); c.fillStyle = e.tone === 'bad' ? RUBY : e.tone === 'good' ? EMERALD : AMBER; c.strokeStyle = '#fcfdfd'; c.lineWidth = 2; c.moveTo(x, y - r); c.lineTo(x + r * 0.7, y); c.lineTo(x, y + r); c.lineTo(x - r * 0.7, y); c.closePath(); c.fill(); c.stroke(); }
  });
}

/** How long the map keeps its full pace after the last thing the player did, and the sharpest the relief is drawn. */
const AWAKE_MS = 8000, GL_DPR = 1.5;

function ReliefMap(p: MapProps & { lost: () => void }) {
  const ui = useUI();
  const { g, P } = ui;
  const aim = useAim(ui), ghost = useRef<Aim['ghost']>(null);
  const wrap = useRef<HTMLDivElement>(null), glc = useRef<HTMLCanvasElement>(null), over = useRef<HTMLCanvasElement>(null);
  const relief = useRef<Relief | null>(null), cam = useRef<Camera>({ x: g.w / 2, z: g.h / 2, s: 34, yaw: 0 });
  const dirty = useRef(true), playT = useRef<number | null>(null);
  const [hover, setHover] = useState<[number, number] | null>(null);
  const [caption, setCaption] = useState('');
  const [turned, setTurned] = useState(false);
  const world = useMemo(() => worldOf(g, P), [g.name, g.seed, g.w, g.h, g.turn, P.id, ui.ver]);
  const live = useRef({ ui, hover, world, aim }); live.current = { ui, hover, world, aim };
  // redraw when something on the map changed, not on every render: the game's clock re-renders the screen each second
  useEffect(() => { dirty.current = true; }, [ui, hover, world, aim?.fid, aim?.reach]);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ x: number; y: number; moved: boolean; turn: boolean; march?: number } | null>(null), pinch = useRef<{ d: number; s: number } | null>(null);

  const clampView = () => {
    const c = cam.current, b = live.current.world.box;
    c.s = clampN(g.world ? 7 : 12, 120, c.s); c.x = clampN(b[0] - 1, b[2] + 1, c.x); c.z = clampN(b[1] - 1, b[3] + 1, c.z); dirty.current = true;
  };
  const centerOn = (x: number, y: number) => { cam.current.x = x + 0.5; cam.current.z = y + 0.5; clampView(); };
  // zooming keeps the ground under the pointer where it is
  const zoom = (f: number, mx?: number, my?: number) => {
    const R = relief.current, el = glc.current, c = cam.current; if (!R || !el) return;
    const x = mx ?? el.clientWidth / 2, y = my ?? el.clientHeight / 2;
    R.aim(c); const a = R.ground(x, y);
    c.s = clampN(g.world ? 7 : 12, 120, c.s * f);
    R.aim(c); const b = R.ground(x, y);
    c.x += a[0] - b[0]; c.z += a[1] - b[1]; clampView();
  };

  useEffect(() => {
    const el = glc.current!, ov = over.current!, R = createRelief(el);
    if (!R) { p.lost(); return; }
    relief.current = R; // the world is handed over by the effect below, which also runs now
    const still = window.matchMedia('(prefers-reduced-motion: reduce)'), t0 = performance.now();
    let raf = 0, last = -1e9, stir = t0, night = isDark() ? 1 : 0;
    const wake = () => { dirty.current = true; };
    const mo = new MutationObserver(wake); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const ro = new ResizeObserver(wake); ro.observe(el);
    document.fonts?.ready.then(wake); // the names are drawn in fonts that may still be on their way
    const gone = (e: Event) => { e.preventDefault(); p.lost(); };
    el.addEventListener('webglcontextlost', gone);
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const goal = isDark() ? 1 : 0, busy = dirty.current || night !== goal || playT.current !== null;
      if (busy) stir = now;
      // anything the player does is drawn at once; the sea and the clouds move at an easy pace while the player is
      // at the map, and slow to a few frames a second once it has been left alone, so an open tab does not keep the
      // graphics card working flat out
      if (!busy && (still.matches || now - last < (now - stir < AWAKE_MS ? 40 : 250))) return;
      const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
      // a city, a host, a person or the month's tour covers the map, which is only hidden beneath it: draw nothing
      if (live.current.ui.scene.k !== 'map' || live.current.ui.recap) return;
      night += clampN(-0.07, 0.07, goal - night);
      // the lettering is drawn sharp; the relief, whose every pixel is costly, a little softer on a fine screen
      const dpr = Math.min(2, window.devicePixelRatio || 1), gdpr = Math.min(GL_DPR, dpr);
      for (const [cv, k] of [[el, gdpr], [ov, dpr]] as [HTMLCanvasElement, number][]) if (cv.width !== Math.round(w * k) || cv.height !== Math.round(h * k)) { cv.width = Math.round(w * k); cv.height = Math.round(h * k); }
      const { ui: u, hover: hv, world: wd, aim: am } = live.current, d = u.draft, spot = d ? (Object.values(d.p).find(x => Array.isArray(x) && x.length === 2) as [number, number] | undefined) : undefined;
      dirty.current = false; last = now;
      R.render(cam.current, { time: (now - t0) / 1000, night, hover: u.playing ? null : hv, sel: u.playing ? null : u.sel, spot: u.playing ? null : spot || null });
      const c = ov.getContext('2d')!; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
      drawOver(c, R, u, wd.sites, w, h, cam.current.s, playT.current, night > 0.5, am ? { ...am, ghost: ghost.current } : null);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); mo.disconnect(); ro.disconnect(); el.removeEventListener('webglcontextlost', gone); R.dispose(); relief.current = null; };
  }, []);
  useEffect(() => { relief.current?.setWorld(world.inp); clampView(); }, [world.key]);
  // a new chronicle opens on the house's home, close enough that a small known world fills the frame
  useEffect(() => {
    const home = g.forces[P.home] || ownForces(g, P.id)[0], el = glc.current, b = live.current.world.box;
    if (el && el.clientWidth) cam.current.s = clampN(30, 58, Math.min(el.clientWidth / (b[2] - b[0] + 2), el.clientHeight / (b[3] - b[1] + 1)));
    if (home) centerOn(home.x, home.y);
  }, [g.name]);
  useEffect(() => { if (ui.center) centerOn(ui.center.x, ui.center.y); }, [ui.center?.n]);

  // the playback: frame the month, then let it run
  useEffect(() => {
    const pl = ui.playing; if (!pl) { playT.current = null; setCaption(''); return; }
    const xs: number[] = [], ys: number[] = [];
    for (const e of pl.evs) { if (e.k === 'march') for (const q of e.pts) { xs.push(q[0]); ys.push(q[1]); } else { xs.push(e.x); ys.push(e.y); } }
    if (xs.length && glc.current) {
      const c = cam.current, w = glc.current.clientWidth, h = glc.current.clientHeight, ax = Math.min(...xs) - 2, bx = Math.max(...xs) + 3, ay = Math.min(...ys) - 2, by = Math.max(...ys) + 3;
      c.s = clampN(14, 44, Math.min(w / (bx - ax), h / (by - ay))); c.x = (ax + bx) / 2; c.z = (ay + by) / 2; clampView();
    }
    const len = playLen(pl.evs), t0 = performance.now(), bs = beats(pl.evs), lead = pl.evs.some(e => e.k === 'march') ? MARCH_MS : 0;
    let raf = 0, last = '';
    const step = (now: number) => {
      const t = now - t0; playT.current = Math.min(t, len);
      const i = Math.floor((t - lead) / BEAT_MS), cap = t < lead ? 'The march' : bs[Math.min(i, bs.length - 1)]?.t || '';
      if (cap !== last) { last = cap; setCaption(cap); }
      const bar = wrap.current?.querySelector('.play-bar span') as HTMLElement | null; if (bar) bar.style.width = `${Math.min(100, (t / len) * 100)}%`;
      if (t < len) raf = requestAnimationFrame(step); else ui.stopPlay();
    };
    raf = requestAnimationFrame(step);
    // a hidden window gets no frames: finish quietly instead of hanging
    const bail = setTimeout(() => ui.stopPlay(), len + 4000);
    return () => { cancelAnimationFrame(raf); clearTimeout(bail); playT.current = null; dirty.current = true; };
  }, [ui.playing?.n]);

  const spotOf = (e: { clientX: number; clientY: number }): [number, number] => { const r = glc.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const cellAt = (e: { clientX: number; clientY: number }): [number, number] | null => {
    const R = relief.current; if (!R) return null;
    const [mx, my] = spotOf(e); R.aim(cam.current);
    const c = R.pick(mx, my);
    return c && c[0] >= 0 && c[1] >= 0 && c[0] < g.w && c[1] < g.h ? c : null;
  };
  const spread = () => { const [a, b] = [...touches.current.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };

  return (
    <div class={`map land ${ui.pick ? 'picking' : ''} ${ui.playing ? 'playing' : ''} ${aim && !ui.locked ? 'aiming' : ''}`} ref={wrap}>
      <canvas ref={glc} class="relief-land"
        onContextMenu={e => e.preventDefault()}
        onPointerDown={e => {
          const [x, y] = spotOf(e); touches.current.set(e.pointerId, { x, y });
          try { glc.current!.setPointerCapture(e.pointerId); } catch { /* the pointer has already gone */ }
          if (touches.current.size === 2) { pinch.current = { d: spread().d, s: cam.current.s }; drag.current = null; }
          else {
            const turn = e.button === 2 || e.altKey, f = aim && !turn && !ui.locked && !ui.pick && !ui.playing ? g.forces[aim.fid] : undefined, c = f ? cellAt(e) : null;
            drag.current = { x, y, moved: false, turn, march: f && c && c[0] === f.x && c[1] === f.y ? f.id : undefined };
          }
        }}
        onPointerMove={e => {
          const [x, y] = spotOf(e), R = relief.current; if (!R) return;
          if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, { x, y });
          if (pinch.current && touches.current.size === 2) { const m = spread(); zoom((pinch.current.s * m.d / pinch.current.d) / cam.current.s, m.x, m.y); return; }
          const d = drag.current;
          if (d && touches.current.has(e.pointerId)) {
            if (Math.abs(x - d.x) + Math.abs(y - d.y) > 5) d.moved = true;
            if (!d.moved) return;
            if (d.march != null) { // a route is being dragged out of the force under command
              const f = g.forces[d.march], t = cellAt(e);
              if (f && t && !(ghost.current && ghost.current.x === t[0] && ghost.current.y === t[1])) { ghost.current = { x: t[0], y: t[1], path: findPath(g, f.x, f.y, t[0], t[1], P.explored)?.path || '' }; setHover(t); dirty.current = true; }
              return;
            }
            const c = cam.current;
            if (d.turn) { c.yaw -= (x - d.x) * 0.008; if (!turned) setTurned(true); }
            else { R.aim(c); const a = R.ground(d.x, d.y), b = R.ground(x, y); c.x += a[0] - b[0]; c.z += a[1] - b[1]; }
            d.x = x; d.y = y; clampView();
          } else if (e.pointerType === 'mouse') { const c = cellAt(e); if (c?.[0] !== hover?.[0] || c?.[1] !== hover?.[1]) setHover(c); }
        }}
        onPointerUp={e => {
          const d = drag.current, held = touches.current.delete(e.pointerId);
          if (touches.current.size < 2) pinch.current = null;
          drag.current = null;
          const gh = ghost.current; ghost.current = null; dirty.current = true;
          if (held && d && d.march != null && d.moved) { if (gh && gh.path) p.onDrag(d.march, gh.x, gh.y); return; }
          if (held && d && !d.moved && !d.turn) { const c = cellAt(e); if (c) p.onCell(c[0], c[1], e.shiftKey); }
        }}
        onPointerCancel={e => { touches.current.delete(e.pointerId); pinch.current = null; drag.current = null; ghost.current = null; }}
        onPointerLeave={() => { if (!touches.current.size) setHover(null); }}
        onWheel={e => { e.preventDefault(); const [x, y] = spotOf(e); zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, x, y); }}
      />
      <canvas ref={over} class="relief-over" />
      <Furniture hover={hover} caption={caption}>
        {turned && <Btn small onClick={() => { cam.current.yaw = 0; dirty.current = true; setTurned(false); }} title="Turn the map north up">North</Btn>}
        <Btn small onClick={() => zoom(1.25)} title="Zoom in">+</Btn>
        <Btn small onClick={() => zoom(0.8)} title="Zoom out">−</Btn>
        <HomeBtn />
      </Furniture>
    </div>
  );
}

/** The map of the known world: lit relief where the machine can draw it, the painted sheet where it cannot. */
export function MapView(p: MapProps) {
  // a machine that draws the relief too slowly can be told to keep the sheet: localStorage 'lewilyn-map' = 'flat'
  const [flat, setFlat] = useState(() => { try { if (localStorage.getItem('lewilyn-map') === 'flat') return true; } catch { /* no storage here */ } return !reliefAble(); });
  return flat ? <FlatMap onCell={p.onCell} onDrag={p.onDrag} /> : <ReliefMap onCell={p.onCell} onDrag={p.onDrag} lost={() => setFlat(true)} />;
}

function ProvinceCard() {
  const ui = useUI();
  const { g, P, sel } = ui;
  if (!sel) return null;
  const [x, y] = sel, i = y * g.w + x, p = g.map[i];
  if (!P.explored[i]) return <div class="prov"><h3>{x},{y}</h3><p class="muted">No one of your house has mapped this province.</p></div>;
  const mine = ownForces(g, P.id).filter(f => f.x === x && f.y === y);
  const seen = (Object.entries(P.seen) as [string, Seen][]).filter(([id, s]) => s.x === x && s.y === y && !mine.some(f => f.id === +id));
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
        <b>{f.name}</b> <span class="muted">{forceKind(f)}{f.loc ? ` · ${fmt(f.loc.pop)} people · walls ${f.loc.walls}` : ''}</span>
        <div class="muted">{soldiers(f) ? `${fmt(soldiers(f))} soldiers, strength ${fmt(forceStr(g, f))}` : 'No soldiers'}{f.type === 'field' ? ` · ${maxMP(g, f)} movement points` : ''}</div>
        {cs.length > 0 && <div class="chips">{cs.map(c => <a key={c.id} href="#" class="chip" onClick={e => { e.preventDefault(); ui.compose(c.id); }} title={`Open ${c.name}`}>{c.name}</a>)}</div>}
      </div>
      <div class="prov-btns">
        {f.type === 'field' && ui.focus !== f.id && !ui.locked && <Btn small kind="seal" onClick={() => ui.setFocus(f.id)}>Command</Btn>}
        <Btn small kind={f.type === 'location' ? 'seal' : undefined} onClick={() => ui.compose(f.id)}>{f.type === 'location' ? 'Enter' : 'Inspect'}</Btn>
      </div>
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
