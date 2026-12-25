import type { Character, Position, Game } from './types';
import { SPELLS } from './data';

// Who the head of a house was before the first month. The player makes them up on the way in: a name, a face among the
// painted ones, and what is said of them wherever they go. A saying is worth something: it gives, and it takes a little.

export interface Lead { name?: string; look?: string; origin?: string }
export interface Origin {
  id: string;
  /** What people say, and what whoever sits beside the player has heard. */
  says: string; heard: string;
  gift: Record<string, number>; flaw: Record<string, number>;
  spells?: string[];
}
/** One for each face of a die. */
export const ORIGINS: Origin[] = [
  { id: 'ox', says: 'Strong as an ox, and about as subtle.', heard: 'They say you once carried a gate home because it squeaked.', gift: { cmb: 2 }, flaw: { inf: -1 } },
  { id: 'chess', says: 'Always three moves ahead, never in front.', heard: 'They say you have lost one game of chess in your life, and that it was on purpose.', gift: { tac: 2 }, flaw: { cmb: -1 } },
  { id: 'tongue', says: 'Could talk a toll-keeper out of the toll.', heard: 'They say the last toll-keeper you met paid you.', gift: { inf: 2 }, flaw: { cmb: -1 } },
  { id: 'candle', says: 'Reads until the candle gutters, then lights it by looking.', heard: 'They say you have read every book in three counties and quarrelled with two of them.', gift: { arcana: 2, lore: 2 }, flaw: { cmb: -1 }, spells: ['farsight'] },
  { id: 'prayer', says: 'The gods listen. Nobody knows why.', heard: 'They say it rained on the day you asked, and not an hour before.', gift: { faith: 3 }, flaw: { tac: -1 }, spells: ['bless'] },
  { id: 'shadow', says: 'Never seen coming in. Never seen leaving.', heard: 'They say nobody saw you arrive. I certainly did not.', gift: { shadow: 3 }, flaw: { inf: -1 } },
];
export const originOf = (id?: string) => ORIGINS.find(o => o.id === id);

export const LOOKS = ['sword', 'crown', 'staff', 'sun', 'dagger', 'bow', 'coin', 'hammer', 'quill'];
/** What a player wrote about their own character, held to what the game can use. */
export function mendLead(b: unknown): Lead {
  const o = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>, out: Lead = {};
  const name = typeof o.name === 'string' ? o.name.normalize('NFC').replace(/[^\p{L}\p{M}' ’-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24).trim() : '';
  if (/\p{L}/u.test(name)) out.name = name;
  if (typeof o.look === 'string' && /^([a-z]+)-[fm][0-3]$/.test(o.look) && LOOKS.includes(o.look.split('-')[0])) out.look = o.look;
  if (typeof o.origin === 'string' && originOf(o.origin)) out.origin = o.origin;
  return out;
}

const STATS = ['cmb', 'tac', 'inf'] as const;
/** Lays what the player made up over the character the house was founded with. */
export function applyLead(g: Game, P: Position, lead?: Lead): Character | undefined {
  const c = Object.values(g.chars).find(x => x.pos === P.id && x.main), L = lead && mendLead(lead); if (!c || !L) return c;
  if (L.name) c.name = L.name;
  if (L.look) c.look = L.look;
  const o = originOf(L.origin); if (!o) return c;
  c.origin = o.id;
  for (const [k, n] of [...Object.entries(o.gift), ...Object.entries(o.flaw)]) {
    const s = STATS.find(x => x === k);
    if (s) c[s] = Math.max(1, c[s] + n); else c.skills[k as keyof Character['skills']] = Math.max(0, (c.skills[k as keyof Character['skills']] || 0) + n);
  }
  for (const s of o.spells || []) if (!c.spells.includes(s)) c.spells.push(s);
  if (!c.battleSpell) c.battleSpell = c.spells.find(s => SPELLS[s]?.kind === 'battle') || '';
  c.mana = Math.max(c.mana, (c.skills.arcana || 0) * 2); c.favour = Math.max(c.favour, (c.skills.faith || 0) * 2);
  return c;
}
