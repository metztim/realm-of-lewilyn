// The world the site's pictures are taken of: a living world some months old, whose founding house was kept by a regent.
// Prints the chronicle as JSON. `scripts/site-shots.cjs` runs this and opens the result in the game.
import { createWorld, processTurn } from '../src/engine/index';
declare const process: any;
const turns = +(process.argv[2] || 24), seed = +(process.argv[3] || 412);
const g = createWorld({ seed, name: 'The world of Corvane', cadenceH: 0, founder: { house: 'Corvane', faction: 1, arch: 'warden', player: '' } });
g.pos[g.player].regent = true;
for (let t = 0; t < turns; t++) processTurn(g);
g.pos[g.player].regent = false;
process.stdout.write(JSON.stringify(g));
