import type { Game } from './types';
import { newGame, type NewGameOpts } from './worldgen';
import { initialReport, processTurn } from './turn';

export * from './types';
export * from './data';
export * from './util';
export * from './orders';
export { newGame, defaultAlloc, type NewGameOpts } from './worldgen';
export { processTurn, initialReport, efficiency, stewardOf, councilLean, factionScore } from './turn';
export { eligible } from './deeds';
export { trimPath } from './ai';

export function createGame(o: NewGameOpts, now = Date.now()): Game {
  const g = newGame(o);
  initialReport(g);
  g.nextAt = o.cadenceH > 0 ? now + o.cadenceH * 3600_000 : 0;
  return g;
}
/** The courier rides when the orders are sealed and the cadence has elapsed. */
export function courierReady(g: Game, now = Date.now()): boolean { return !g.over && g.sealed && (g.cadenceH <= 0 || now >= g.nextAt); }
export function runCourier(g: Game, now = Date.now()) {
  const r = processTurn(g);
  g.nextAt = g.cadenceH > 0 ? now + g.cadenceH * 3600_000 : 0;
  return r;
}
