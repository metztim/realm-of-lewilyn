// Writes every order the desk offers, for every sponsor of the player, and runs the turns. Any order that throws shows up as "garbled".
import { createGame, processTurn, SPEC_LIST, ownChars, ownForces, findPath } from '../src/engine/index';
import { settle } from '../src/ui/Orders';
declare const process: any;
let garbled = 0, failed = 0, total = 0;
for (const arch of ['warden', 'captain', 'company']) for (const seed of [3, 8]) {
  const g = createGame({ seed, name: 't', house: 'Smoke', faction: 1 + (seed % 4), arch, cadenceH: 0, maxTurns: 12 });
  for (let t = 0; t < 6 && !g.over; t++) {
    const P = g.pos[g.player]; P.crowns += 5000;
    for (const s of SPEC_LIST) {
      if (t % 2 === 0 && (s.code === 'B15' || s.code === 'B18')) continue;
      const whos = s.sponsor === 'pos' ? [0] : s.sponsor === 'char' ? ownChars(g, P.id).map(c => c.id) : ownForces(g, P.id).filter(f => s.sponsor === 'force' || (s.sponsor === 'field') === (f.type === 'field')).map(f => f.id);
      for (const who of whos.slice(0, 3 + t)) {
        const o = settle(g, { uid: g.nextId++, code: s.code, who, p: {} });
        if (s.code === 'V1') { const f = g.forces[who]; const r = findPath(g, f.x, f.y, Math.min(g.w - 1, f.x + 2 + t), Math.max(0, f.y - 1), P.explored); o.p.path = r?.path || '3'; }
        for (const q of s.params) if (q.type === 'spot') o.p[q.key] = [5, 5];
        P.orders.push(o); total++;
      }
    }
    processTurn(g); const r = P.reports[P.reports.length - 1];
    for (const sec of r.sections) for (const e of sec.entries) if (e.k === 'p') { if (/garbled/.test(e.t)) { garbled++; console.log('GARBLED:', e.t); } else if (sec.id === 'orders') failed++; }
    if (/NaN|undefined/.test(JSON.stringify(r))) console.log('BAD TEXT in report', arch, seed, t, JSON.stringify(r).match(/.{60}(NaN|undefined).{40}/)?.[0]);
  }
}
console.log(`orders written ${total}, refused in the field ${failed}, garbled ${garbled}`);
