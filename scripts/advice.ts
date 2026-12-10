// Follows the council's advice for every kind of house and every course, taking a different choice in each matter every month,
// and reports any advised order the rules then refuse. Advice must always be something that can be carried out.
import { createGame, processTurn, SPECS } from '../src/engine/index';
import { COURSES, coursesFor, matters, takeAll, opine, seatsOf, goalsOf, type Plan } from '../src/ui/advisors';
import { follow } from '../src/ui/counsel';
declare const process: any;
const loud = process.argv.includes('-v');
let given = 0, refused = 0, thrown = 0, months = 0;
for (const arch of ['warden', 'captain', 'company']) for (const seed of [3, 8, 21]) {
  for (const course of ['', ...COURSES.map(c => c.id)]) {
    const g = createGame({ seed, name: 't', house: 'Advice', faction: 1 + (seed % 4), arch, cadenceH: 0, maxTurns: 14 });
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
if (thrown) process.exit(1);
