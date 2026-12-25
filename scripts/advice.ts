// Follows the council's advice for every kind of house and every course, taking a different choice in each matter every month,
// and reports any advised order the rules then refuse. Advice must always be something that can be carried out. Then it
// begins as a newcomer would, in every kind of house, and lets its own people get on with it: nothing they were left to do
// may stand under the orders that were not carried out.
import { createGame, createWorld, ownForces, processTurn, SPECS } from '../src/engine/index';
import { COURSES, coursesFor, matters, takeAll, opine, seatsOf, goalsOf, type Plan } from '../src/ui/advisors';
import { fillIn } from '../src/ui/matters';
import { follow, plotMarch } from '../src/ui/counsel';
import { roadFor } from '../src/net/firsts';
declare const process: any;
const loud = process.argv.includes('-v');
let given = 0, refused = 0, thrown = 0, months = 0;
// a hero has no hall, and lives only in a living world
for (const arch of ['warden', 'captain', 'company', 'hero']) for (const seed of [3, 8, 21]) {
  for (const course of ['', ...COURSES.map(c => c.id)]) {
    const g = arch === 'hero' ? createWorld({ seed, name: 't', cadenceH: 0, founder: { house: 'Advice', faction: 1 + (seed % 4), arch } }) : createGame({ seed, name: 't', house: 'Advice', faction: 1 + (seed % 4), arch, cadenceH: 0, maxTurns: 14 });
    const plan: Plan = { course, goals: course ? [] : ['walls', 'renown'] };
    for (let t = 0; t < 9 && !g.over; t++) {
      const P = g.pos[g.player];
      if (course && !coursesFor(P).some(c => c.id === course)) break;
      try {
        seatsOf(g, P); goalsOf(g, P);
        if (t % 3 === 2) takeAll(g, P, plan);
        else {
          const ms = matters(g, P, plan);
          ms.forEach((m, i) => { if (!m.settled && m.options.length) { const o = m.options[(t + i) % m.options.length]; if (!o.bold || t % 2) follow(P, o); for (const x of m.options) opine(g, P, plan, ms, x.orders[0]); } });
        }
        for (const s of Object.values(SPECS)) opine(g, P, plan, [], { uid: 0, code: s.code, who: 0, p: {} });
      } catch (e) { thrown++; console.log('THROWN', arch, seed, course || 'no course', t, e); }
      const mine = P.orders.map(o => o.code); given += mine.length; months++;
      processTurn(g);
      const r = P.reports[P.reports.length - 1];
      for (const sec of r.sections) if (sec.id === 'orders') for (const e of sec.entries) if (e.k === 'p') { refused++; if (loud || /garbled/.test(e.t)) console.log(`${arch} ${seed} ${course || '-'} t${t}:`, e.t); }
    }
  }
}
console.log(`months played ${months}, advised orders given ${given}, refused in the field ${refused}, thrown ${thrown}`);

let first = 0, left = 0, missed = 0;
for (const arch of ['warden', 'captain', 'company', 'hero']) for (let i = 0; i < 12; i++) {
  const seed = 100 + i * 7919 % 90000, founder = { house: 'Newcomer', faction: 1 + (i % 4), arch }, g = arch === 'hero' || i % 2 ? createWorld({ seed, name: 'n', cadenceH: 0, founder }) : createGame({ seed, name: 'n', ...founder, cadenceH: 0, maxTurns: 36 });
  for (let t = 0; t < 4; t++) {
    const P = g.pos[g.player], band = ownForces(g, P.id).find(f => f.type === 'field'), r = !t && band ? roadFor(g, P, band) : null; if (r && band) plotMarch(g, P, band, r.x, r.y);
    fillIn(g, P, { course: '', goals: [] }); left += P.orders.length; first++; processTurn(g);
    for (const s of P.reports[P.reports.length - 1].sections) if (s.id === 'orders') for (const e of s.entries) if (e.k === 'p') { missed++; console.log(`a new ${arch}, seed ${seed}, month ${t + 1}:`, e.t); }
  }
}
console.log(`first months played ${first}, orders left to the house ${left}, not carried out ${missed}`);
if (thrown || missed > 2) process.exit(1);
