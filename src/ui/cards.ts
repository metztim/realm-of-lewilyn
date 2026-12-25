import { type Game, type Order } from '../engine';
import { ART } from './pictures';

// The picture on the card of an order: a still life from the studio, a far place, or a room. An order that has a target
// or a subject of its own gets the picture that fits it.

const OF: Record<string, string> = {
  B1: 'muster', B2: 'keys', B3: 'sight-road', B4: 'muster', B5: 'forage', B6: 'muster', B8: 'watch', B9: 'watch', B10: 'duel', B11: 'spell', B12: 'vote', B13: 'purse', B14: 'chains', B15: 'duel', B16: 'purse', B17: 'laurel', B18: 'muster', B19: 'laurel', B20: 'sight-fair', B21: 'letter',
  E1: 'works', E2: 'forge', E3: 'forge', E4: 'market', E5: 'works',
  C1: 'book', C2: 'muster', C3: 'drill', C4: 'works', C5: 'shrine', C6: 'spell', C7: 'spell', C8: 'sight-inn', C9: 'parley', C10: 'parley', C11: 'spy', C12: 'sight-siege', C13: 'sight-burning', C14: 'purse', C15: 'spy', C16: 'chains', C17: 'laurel', C18: 'hearth', C19: 'herbs', C20: 'sight-ruin', C21: 'survey', C22: 'sight-wolves', C23: 'duel', C26: 'sight-rider',
  K1: 'market', K2: 'market', K3: 'market', P1: 'harvest', P2: 'forge', P3: 'purse',
  M0: 'hearth', M1: 'sight-siege', M2: 'sight-burning', M3: 'sight-host', M4: 'sight-barrow', M5: 'watch', M6: 'sight-range', M7: 'drill', M8: 'forage', M9: 'sight-siege', M11: 'works', M12: 'purse', V1: 'sight-road',
};
/** What is studied, as things on a table. */
export const STUDY: Record<string, string> = { cmb: 'duel', tac: 'survey', inf: 'parley', arcana: 'spell', faith: 'shrine', lore: 'book', shadow: 'spy', steward: 'keys', commerce: 'market', engineer: 'works', wood: 'sight-wolves' };

/** What a town founds. */
const GUILD: Record<string, string> = { shrine: 'shrine', lodge: 'spell', hall: 'duel', rangers: 'sight-wolves', den: 'spy', counting: 'purse', college: 'book' };
/** What the people are sent to do, by the trade that grows the most. */
export const TRADE: Record<string, string> = { farm: 'harvest', herd: 'forage', wood: 'works', quarry: 'works', mine: 'forge', smith: 'forge', armour: 'muster', craft: 'market', labour: 'works' };

/** A picture of the studio by its name, whatever shelf it stands on. */
export const url = (n: string) => ART[n] || ART[`still-${n}`] || '';
/** The picture for one order, as an address the page can load. */
export function cardArt(g: Game, o: Order | undefined): string {
  if (!o) return url('letter');
  if (o.code === 'C1') return url(STUDY[String(o.p.what)] || 'book');
  if (o.code === 'E2' && GUILD[String(o.p.kind)]) return url(GUILD[String(o.p.kind)]);
  if (o.code === 'P1') { const now = g.forces[o.who]?.loc?.alloc || {}, to = (o.p.alloc || {}) as Record<string, number>, most = Object.keys(to).sort((a, b) => (to[b] - (now[b as keyof typeof now] || 0)) - (to[a] - (now[a as keyof typeof now] || 0)))[0]; return url(TRADE[most] || 'harvest'); }
  if (o.code === 'M4') { const t = g.forces[+o.p.target]; return url(t?.lair?.ruin ? 'sight-ruin' : t?.lair && /drake|wyvern/i.test(t.lair.monster || '') ? 'sight-drake' : 'sight-barrow'); }
  return url(OF[o.code] || 'letter');
}
/** The picture for an answer given at the door: the skill it leans on, or what it costs. */
export const answerArt = (a: { by?: string; cost?: { crowns?: number; food?: number } }): string => url(a.by ? STUDY[a.by] || 'parley' : a.cost?.food ? 'forage' : a.cost?.crowns ? 'purse' : 'hearth');
/** The picture for a whole plan: that of the order it is named for, the last and weightiest. */
export const planArt = (g: Game, orders: Order[]) => cardArt(g, [...orders].reverse().find(o => /^[MCE]/.test(o.code)) || orders[orders.length - 1]);
