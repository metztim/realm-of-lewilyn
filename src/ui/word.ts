// Word from afar: which picture belongs to which kind of news.
import type { Rumour, TaleKind } from '../engine';
import { ART, picture } from './pictures';

const PICTURE: Record<TaleKind, string> = {
  battle: 'field', fall: 'burning', sack: 'burning', siege: 'siege', host: 'host', ash: 'host', lair: 'ruin', death: 'pyre', end: 'pyre', land: 'road', fair: 'fair', risen: 'relic', seat: 'city',
  drake: 'drake', beast: 'wolves', barrow: 'barrow', ruin: 'ruin', relic: 'relic', wander: 'inn', market: 'road', hunger: 'hunger', range: 'range', sea: 'ships', wood: 'wolves', waste: 'ash',
};
/** The name of the picture that goes with what is told. */
export const sightOf = (r: { k: TaleKind } | Rumour) => PICTURE[r.k] || 'rider';
export const sightUrl = (r: { k: TaleKind }): string | undefined => ART[`sight-${sightOf(r)}`] || ART['sight-rider'];

const had = new Map<string, HTMLImageElement | null>();
let tell: () => void = () => {};
/** Called when a picture has come and the chart should be drawn once more. */
export const whenSightsCome = (fn: () => void) => { tell = fn; };
/** The picture itself, or nothing while it is on its way. */
export function sightImage(name: string): HTMLImageElement | null {
  if (!had.has(name)) { had.set(name, null); picture(`sight-${name}`).then(im => { had.set(name, im); if (im) tell(); }); }
  return had.get(name) || null;
}
