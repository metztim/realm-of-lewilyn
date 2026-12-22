import { createGame, processTurn, type Game } from '../src/engine/index';
import { takeAll, type Plan } from '../src/ui/advisors';
import { agendaOf } from '../src/ui/matters';
import { follow } from '../src/ui/counsel';

/** A practice chronicle with a few months behind it, so that there is news to talk about. The council runs those months,
 * and in the last of them the host clears the nearest lair, if there is one it can be sure of. */
export function openPractice(o: { seed: number; arch: string; house: string; months: number }): Game {
  const g = createGame({ seed: o.seed, name: 'The practice table', house: o.house, faction: 1, arch: o.arch, cadenceH: 0, maxTurns: 36 });
  const plan: Plan = { course: '', goals: [] };
  for (let i = 1; i <= o.months; i++) {
    const P = g.pos[g.player];
    if (i === o.months) {
      const lair = agendaOf(g, P, plan).flatMap(m => m.options).find(x => x.bold && x.orders.some(q => q.code === 'M4') && /clearly the stronger/.test(x.why));
      if (lair) follow(P, lair);
    }
    takeAll(g, P, plan);
    processTurn(g);
  }
  return g;
}
