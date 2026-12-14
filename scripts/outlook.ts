// Checks the forecast against what the month then brings. A house is played on its own stewards' peaceful orders;
// before each turn the forecast is asked for next month's treasury and granaries, and after the turn the two are compared.
// The forecast must also leave the game exactly as it found it. Add -v to list every miss.
import { createGame, processTurn, aiOrders, forecast, SPECS } from '../src/engine/index';
import { BOLD } from '../src/ui/counsel';
declare const process: any;
const verbose = process.argv.includes('-v');
let months = 0, crownsHit = 0, foodAsked = 0, foodHit = 0, touched = 0;
const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(2, Math.abs(b) * 0.01);
for (const arch of ['warden', 'captain', 'company']) for (const seed of [3, 8, 21]) {
  const g = createGame({ seed, name: 't', house: 'Outlook', faction: 1 + (seed % 4), arch, cadenceH: 0, maxTurns: 14 });
  for (let t = 0; t < 10 && !g.over; t++) {
    const P = g.pos[g.player];
    const orders = aiOrders(g, P).filter(o => SPECS[o.code] && !BOLD.has(o.code) && o.code !== 'V1').map((o, i) => ({ ...o, uid: i + 1 }));
    P.orders = orders;
    const was = JSON.stringify({ f: g.forces, c: g.chars, p: g.pos, rng: g.rng, turn: g.turn });
    const o = forecast(g, P.id, P.orders, 6);
    if (JSON.stringify({ f: g.forces, c: g.chars, p: g.pos, rng: g.rng, turn: g.turn }) !== was) { touched++; console.log('TOUCHED the game:', arch, seed, t); }
    if (o.months.length !== 6 || /NaN|undefined|null/.test(JSON.stringify(o.months.map(m => [m.crowns, m.income, m.pay, m.holdings.map(h => [h.food, h.pop]), m.forces.map(f => f.food)])))) console.log('BAD NUMBERS in the forecast', arch, seed, t);
    const m = o.months[0];
    processTurn(g);
    if (!P.alive) break;
    months++;
    if (near(m.crowns, P.crowns)) crownsHit++; else if (verbose) console.log(`crowns ${arch} seed ${seed} turn ${t + 1}: forecast ${m.crowns}, came to ${P.crowns}`);
    for (const h of m.holdings) {
      const L = g.forces[h.id]; if (!L || L.pos !== P.id) continue;
      foodAsked++;
      if (near(h.food, Math.round(L.stock.food || 0))) foodHit++; else if (verbose) console.log(`food ${arch} seed ${seed} turn ${t + 1} ${h.name}: forecast ${h.food}, came to ${Math.round(L.stock.food || 0)}`);
    }
  }
}
console.log(`months forecast ${months}; treasury right within one in a hundred: ${crownsHit}; granaries right: ${foodHit} of ${foodAsked}; game touched: ${touched}`);
if (touched || crownsHit < months * 0.85 || foodHit < foodAsked * 0.85) { console.log('FAILED'); process.exit(1); }
