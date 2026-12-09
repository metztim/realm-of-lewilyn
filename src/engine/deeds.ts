import type { Game, Character } from './types';
import { DEEDS, SPELLS } from './data';
import { stat, ownLocs, say, tide, renown, add, cname, pname, deedLimit } from './util';
import { regionsSeen } from './contests';

/** Deeds that belong to a house, not a person: one claim per house. */
export const POS_DEEDS = ['cartographer', 'threehalls', 'highwarden', 'coinmaster', 'wayfarer', 'crusader'];
import { troop } from './worldgen';

export function eligible(g: Game, c: Character, id: string): boolean {
  const P = g.pos[c.pos], f = c.feats;
  switch (id) {
    case 'lairbreaker': return (f.lairs || 0) >= 1;
    case 'drakeslayer': return (f.drake || 0) >= 1;
    case 'wallbreaker': return (f.walls || 0) >= 1;
    case 'cartographer': return P.explored.reduce((a, b) => a + b, 0) >= Math.min(g.w * g.h * 0.33, 500);
    case 'pilgrim': return (f.shrines || 0) >= 3;
    case 'coinmaster': return P.crowns >= 4000 && stat(c, 'commerce') >= 4;
    case 'archmage': return stat(c, 'arcana') >= 9 && c.spells.filter(s => SPELLS[s].school === 'arcana').length >= 6;
    case 'shadowhand': return (f.covert || 0) >= 3;
    case 'threehalls': return ownLocs(g, c.pos).length >= 3;
    case 'champion': return stat(c, 'cmb') >= 11 && (f.wins || 0) >= 3;
    case 'peacemaker': return (f.swayed || 0) >= 1;
    case 'highwarden': return ownLocs(g, c.pos).some(l => l.loc!.seat && l.loc!.held >= 6);
    case 'delver': return (f.ruins || 0) >= 1;
    case 'ashbane': return (f.ashwins || 0) >= 1;
    case 'loremaster': return stat(c, 'lore') >= 7 && (f.legends || 0) >= 5;
    case 'liberator': return (f.rescues || 0) >= 1;
    case 'duelist': return (f.duels || 0) >= 3;
    case 'bountyman': return (f.bounties || 0) >= 3;
    case 'listvictor': return (f.tourneys || 0) >= 1;
    case 'wayfarer': return regionsSeen(P) >= 4;
    case 'crusader': return (P.feats.crusades || 0) >= 1;
  }
  return false;
}

const TITLE_MODS: Record<string, Record<string, number>> = {
  lairbreaker: { cmb: 1 }, drakeslayer: { cmb: 2, inf: 2 }, wallbreaker: { tac: 1 }, coinmaster: { commerce: 2 }, champion: { cmb: 1, tac: 1 },
  peacemaker: { inf: 2 }, highwarden: { inf: 2, tac: 1 }, delver: { cmb: 1, lore: 1 }, ashbane: { tac: 1 }, liberator: { shadow: 1, inf: 1 },
  duelist: { cmb: 1 }, listvictor: { cmb: 1, inf: 1 }, crusader: { tac: 1, faith: 1 },
};
const ITEM_REWARD: Record<string, string> = { pilgrim: 'knot', archmage: 'staff', shadowhand: 'cloak', loremaster: 'lyre', wayfarer: 'farglass' };

/** Returns a failure reason, or nothing on success. A deed is pass or fail; the action is spent either way. */
export function claim(g: Game, c: Character, id: string): string | void {
  const d = DEEDS.find(d => d.id === id);
  if (!d) return 'no such deed';
  const done = g.deeds[id] || (g.deeds[id] = []);
  if (done.includes(c.id)) return `${c.name} has already claimed ${d.name}`;
  if (done.some(cid => g.chars[cid] && g.chars[cid].pos === c.pos) && POS_DEEDS.includes(id)) return `your position has already claimed ${d.name}`;
  if (done.length >= deedLimit(g, d)) return `${d.name} has been claimed by as many as the heralds will record`;
  if (!eligible(g, c, id)) return `the heralds find that ${c.name} has not met the terms of ${d.name}`;
  done.push(c.id);
  renown(g, c, c.pos, d.renown);
  const f = g.forces[c.force];
  if (TITLE_MODS[id]) { c.titles.push(d.name); for (const [k, v] of Object.entries(TITLE_MODS[id])) c.mods[k] = (c.mods[k] || 0) + v; }
  if (ITEM_REWARD[id] && f) add(f.stock, ITEM_REWARD[id], 1);
  if (id === 'cartographer') g.pos[c.pos].crowns += 300;
  if (id === 'bountyman') g.pos[c.pos].crowns += 250;
  if (id === 'threehalls' && f) { const i = f.slots.findIndex(s => !s); if (i >= 0) f.slots[i] = troop(c.race, 'guards', 120, 5); else g.pos[c.pos].crowns += 400; }
  say(g, c.pos, 'deeds', `${cname(c)} is entered in the rolls for the deed ${d.name}. Reward: ${d.reward}. Renown +${d.renown}.`, 'good');
  tide(g, `The heralds record that ${c.name} of ${pname(g, c.pos)} has earned the deed ${d.name}${done.length >= deedLimit(g, d) ? ', and close its roll' : ''}.`);
  return;
}
