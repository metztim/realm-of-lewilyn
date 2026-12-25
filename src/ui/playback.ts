// A month played back on the map: how long its marches and its beats take, and where each marcher is by then.
import type { Ev } from '../engine';

/** Two strokes across one another: a battle was fought here. */
export function crossed(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  c.strokeStyle = '#fffaf0'; c.lineCap = 'round';
  for (const pass of [0, 1]) { c.lineWidth = pass ? r * 0.2 : r * 0.42; c.strokeStyle = pass ? color : '#fffaf0'; c.beginPath(); c.moveTo(x - r, y - r); c.lineTo(x + r, y + r); c.moveTo(x + r, y - r); c.lineTo(x - r, y + r); c.stroke(); }
  c.lineCap = 'butt';
}

export const MARCH_MS = 3600, BEAT_MS = 1500;
export interface Playing { evs: Ev[]; n: number }
export const beats = (evs: Ev[]) => evs.filter(e => e.k !== 'march') as Exclude<Ev, { k: 'march' }>[];
export const playLen = (evs: Ev[]) => (evs.some(e => e.k === 'march') ? MARCH_MS : 0) + beats(evs).length * BEAT_MS + 900;
/** Where a march has got to when it is so far along its way. */
export function along(pts: number[][], f: number): { x: number; y: number; i: number } {
  if (pts.length < 2) return { x: pts[0][0], y: pts[0][1], i: 0 };
  const t = Math.max(0, Math.min(1, f)) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(t)), r = t - i;
  return { x: pts[i][0] + (pts[i + 1][0] - pts[i][0]) * r, y: pts[i][1] + (pts[i + 1][1] - pts[i][1]) * r, i };
}
