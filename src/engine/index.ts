import type { Game } from './types';
import { newGame, type NewGameOpts } from './worldgen';
import { initialReport, processTurn } from './turn';

export * from './types';
export * from './data';
export * from './util';
export * from './orders';
export { newGame, defaultAlloc, type NewGameOpts, type HumanSeat } from './worldgen';
export { processTurn, initialReport, efficiency, stewardOf, councilLean, factionScore, verdictFor, takeOver, giveUp } from './turn';
export { viewFor, leanOf } from './view';
export { eligible } from './deeds';
export { trimPath } from './ai';

export function createGame(o: NewGameOpts, now = Date.now()): Game {
  const g = newGame(o);
  initialReport(g);
  g.nextAt = nextCourier(now, o.cadenceH);
  return g;
}
/** The courier rides when the orders are sealed and the cadence has elapsed. */
export function courierReady(g: Game, now = Date.now()): boolean { return !g.over && g.sealed && (g.cadenceH <= 0 || now >= g.nextAt); }
export function runCourier(g: Game, now = Date.now()) {
  const r = processTurn(g);
  g.nextAt = nextCourier(now, g.cadenceH);
  return r;
}

/** The courier leaves at four in the morning, local time: the next one for a daily game, then every N days for slower ones. */
export function nextCourier(now: number, cadenceH: number): number {
  if (cadenceH <= 0) return 0;
  const d = new Date(now); d.setHours(4, 0, 0, 0);
  if (d.getTime() <= now) d.setDate(d.getDate() + 1);
  d.setDate(d.getDate() + Math.max(1, Math.round(cadenceH / 24)) - 1);
  return d.getTime();
}
