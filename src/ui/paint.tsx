/// <reference types="vite/client" />
import type { Character, Game, Race } from '../engine';
import { glyphFor } from './art';

// The painted people of the game, and the rooms they stand in. Every picture is made ahead of time
// (design/studio) and only laid on the page here, so a scene costs nothing to keep on screen. The cloth of a
// house is painted in undyed wool: its mask says where, and the page dyes it.

const files = (all: Record<string, unknown>) => Object.fromEntries(Object.entries(all).map(([k, v]) => [k.split('/').pop()!.replace(/\.webp$/, ''), v as string])) as Record<string, string>;
const PEOPLE = files(import.meta.glob('../art/people/*.webp', { eager: true, query: '?url', import: 'default' }));
const FACES = files(import.meta.glob('../art/faces/*.webp', { eager: true, query: '?url', import: 'default' }));
const ROOMS = files(import.meta.glob('../art/rooms/*.webp', { eager: true, query: '?url', import: 'default' }));

/** The dyed wool of each power: quieter than the glass on the map, as cloth is. */
const CLOTH = ['#a09a88', '#dca23a', '#b23a32', '#46845d', '#4a74b8', '#7656a0'];
export const clothOf = (faction: number) => CLOTH[faction] || CLOTH[0];

/** Endings that are women's names among each people. A name tells which of the portraits belongs to it, always the same one. */
const HERS: Record<string, RegExp> = { marchfolk: /(wyn|da|lin|ne|ra|ys)$/, durn: /(da|la|ka)$/, sylren: /(el|wen|ith|ien|ah)$/, tidekin: /(ra|le|ta)$/, orrok: /(th|g)$/ };
function sum(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
/** Which portrait is this person's, and whether they look the other way. */
const likeness = (c: Character) => portrait(c.race, glyphFor(c), c.name, c.name + c.id);
function portrait(of: Race, kind: string, name: string, salt: string): { key: string; flip: boolean } {
  // whoever gives no name is one or the other by the throw of the same dice
  const race = HERS[of] ? of : 'marchfolk', h = sum(salt), sex = (name ? HERS[race].test(name.split(' ')[0].toLowerCase()) : /girl|midwife|woman/.test(salt) || (!/ man|boy|friar|sergeant|groom/.test(salt) && (h >>> 7) % 2)) ? 'f' : 'm';
  const key = [`${race}-${kind}-${sex}${h % 2}`, `${race}-${kind}-${sex}0`, `marchfolk-${kind}-${sex}${h % 2}`, `marchfolk-${kind}-${sex}0`].find(k => PEOPLE[k]) || 'marchfolk-sword-m0';
  return { key, flip: (h >>> 4) % 2 === 1 };
}

/** A picture, and over it the same shape cut from the cloth of the house. */
const dyed = (src: string, mask: string, alt: string) => <><img src={src} alt={alt} draggable={false} decoding="async" />{mask && <i style={`-webkit-mask-image:url("${mask}");mask-image:url("${mask}")`} />}</>;

/** Someone painted to the waist, on nothing: stand them in front of a room. */
export function Likeness(p: { c: Character; g: Game }) {
  const { c, g } = p, { key, flip } = likeness(c);
  return <span class={`likeness ${flip ? 'flip' : ''} ${c.state !== 'ok' ? 'captive' : ''}`} style={`--cloth:${clothOf(g.pos[c.pos]?.faction ?? 0)}`}>{dyed(PEOPLE[key], PEOPLE[key + '-m'], `${c.name}, ${c.role}`)}</span>;
}

/** What a stranger's trade looks like: which of the painted trades of the game it comes nearest to. */
const TRADES: [RegExp, string][] = [
  [/soldier|guard|watch|sentry|sergeant|knight/, 'sword'], [/friar|pilgrim|priest/, 'sun'], [/singer|minstrel|envoy|mapmaker|clerk|messenger|physician|pedlar|boy/, 'quill'], [/mage|fortunes|hermit/, 'staff'],
  [/mason|cooper|smith|miller|tinker|farmer|burner|groom|carter/, 'hammer'], [/shepherd|drover|hunter/, 'bow'], [/ferryman|gravedigger|rope|sailor|thief|midwife|girl|woman/, 'dagger'], [/trader|dealer|buyer|merchant/, 'coin'],
];
export interface Stranger { name: string; race: Race; trade: string }
/** Somebody of no house, painted to the waist in undyed cloth: a traveller with news, or whoever is at the door. */
export function StrangerLikeness(p: Stranger) {
  const { key, flip } = portrait(p.race, TRADES.find(([re]) => re.test(p.trade))?.[1] || 'coin', p.name, p.name + p.trade);
  return <span class={`likeness ${flip ? 'flip' : ''}`} style={`--cloth:${CLOTH[0]}`}>{dyed(PEOPLE[key], PEOPLE[key + '-m'], p.trade)}</span>;
}

/** A face in a round frame, for wherever a person is named. */
export function Face(p: { c: Character; g: Game; size?: number; title?: string }) {
  const { c, g } = p, { key, flip } = likeness(c), s = p.size ?? 34, name = p.title || `${c.name}, ${c.role}`;
  return <span class={`face ${flip ? 'flip' : ''} ${c.state !== 'ok' ? 'captive' : ''}`} style={`--cloth:${clothOf(g.pos[c.pos]?.faction ?? 0)};width:${s}px;height:${s}px`} title={name}>{dyed(FACES[key], FACES[key + '-m'], name)}</span>;
}

export type RoomKind = 'hall' | 'camp' | 'cell' | 'tent' | 'fire' | 'way';
export const roomUrl = (kind: RoomKind) => ROOMS[kind] || ROOMS.hall;
/** What lies behind a person: the hall of a holding, a camp, a cell, a war tent, a fire in the wild, or the open road. */
export function Room(p: { kind: RoomKind; faction: number }) {
  return <div class={`room ${p.kind}`} style={`--cloth:${clothOf(p.faction)}`} aria-hidden="true">{dyed(ROOMS[p.kind], ROOMS[p.kind + '-m'], '')}</div>;
}
