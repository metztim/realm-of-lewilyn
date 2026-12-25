import type { Force, Game, Position, Race, Rumour, Tale, TaleKind } from './types';
import { FREE } from './types';
import { GOODS, MONSTERS, START_MONTH, TROOPS, personName } from './data';
import { allChars, allForces, clamp, coord, dist, fmt, humans, inb, ownChars, ownForces, pick, prov, rnd, say, seenOf, soldiers, stat } from './util';
import { marketPrice } from './orders';
import { met } from './turn';

// News and rumour. What happens near a house is told at once, as it was. What happens far off sets out on foot: it
// comes a month or a season late, in the words of someone who stood there, or had it from a cousin, or made it up.
//
// A Tale is the thing itself. It stays in the full Game, and no desk is ever sent one. A Rumour is what one house was
// told of it, with a ring on the chart instead of a place. The throws here come from their own dice, seeded from the
// world, the month, and the house, so that a chronicle's other dice fall as they would have without any travellers.

/** How far a shout carries: everyone with a banner this near hears of a thing in the month it happens. */
export const HEAR = 8;
const PACE = 8, KEEP = 14;
const wintry = (turn: number) => { const m = (START_MONTH + turn - 1) % 12; return m >= 10 || m === 0; };
/** How far word of something has walked by now. Roads are half as quick in winter. */
function walked(g: Game, since: number) { let r = HEAR; for (let t = since + 1; t <= g.turn; t++) r += wintry(t) ? PACE / 2 : PACE; return r; }

type Bare = Omit<Tale, 'id' | 'turn' | 'told'> & { turn?: number; told?: Tale['told'] };
/** Puts something on the road that no herald cried. */
export function tale(g: Game, t: Bare): Tale | undefined {
  if (!humans(g).length) return;
  const all = (g.tales ||= []), it: Tale = { turn: g.turn, told: {}, ...t, id: 1 + all.reduce((m, x) => Math.max(m, x.id), 0) };
  all.push(it);
  return it;
}
/** Cries a thing aloud where it happened. The houses in it, and all with a banner near, have it at once and exactly. The rest will hear of it. */
export function news(g: Game, words: string, t: Bare, near = HEAR) {
  const told: Record<number, number> = {};
  for (const id of Object.keys(g.cur || {}).map(Number)) if (id === t.a || id === t.b || ownForces(g, id).some(f => dist(f.x, f.y, t.x, t.y) <= near)) { say(g, id, 'tidings', words); told[id] = 0; }
  return tale(g, { ...t, told });
}

// ---------- what each kind of thing is called, and how much it is talked about ----------
export const TALES: Record<TaleKind, { title: string; w: number }> = {
  battle: { title: 'A battle', w: 6 }, fall: { title: 'A new banner on the gate', w: 7 }, sack: { title: 'A town burning', w: 8 }, siege: { title: 'A siege', w: 6 },
  host: { title: 'A host on the march', w: 5 }, ash: { title: 'The Ashen Host', w: 5 }, lair: { title: 'An old terror gone', w: 5 }, death: { title: 'A great death', w: 8 },
  end: { title: 'The end of a house', w: 9 }, land: { title: 'A country on no map', w: 9 }, fair: { title: 'Music and flags', w: 6 }, risen: { title: 'One who came back', w: 7 },
  seat: { title: 'A great city', w: 5 }, drake: { title: 'Something with wings', w: 7 }, beast: { title: 'Bad country', w: 2.4 }, barrow: { title: 'Restless graves', w: 3.4 },
  ruin: { title: 'An empty hold', w: 3.4 }, relic: { title: 'Something that shines', w: 4 }, wander: { title: 'A sword for hire', w: 2.4 }, market: { title: 'Good prices', w: 2.4 },
  hunger: { title: 'Hunger', w: 3 }, range: { title: 'Mountains', w: 5 }, sea: { title: 'The great water', w: 5 }, wood: { title: 'The deep wood', w: 3 }, waste: { title: 'Ash country', w: 3 },
};

// ---------- how it is told ----------
interface Say { A: string; B: string; N: string; nm: string; at: string; what: string; price: number }
const cap = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1);
const LOAD = /^(food|iron|timber|stone|mail)$/;
const under = (A: string) => (A.startsWith('a house under ') ? A.slice(8) : `under the banners of ${A}`);
/** Three ways to tell each thing: as talk, as something had from another, and as something seen. */
const WORDS: Record<TaleKind, [((c: Say) => string)[], ((c: Say) => string)[], ((c: Say) => string)[]]> = {
  battle: [
    [() => `Two hosts met out there and neither came home. That is what they say.`, () => `You could hear drums for three nights. Then you could not.`],
    [c => `There was a battle. ${cap(c.B)} came off badly, and there are soldiers begging on the road.`, c => `${cap(c.A)} has won a field out that way. My cousin watched the crows go over, all one way, from morning to noon.`],
    [c => `I stood on the hill above it. ${cap(c.A)} and ${c.B} fought until the light went, and ${c.N} lie there still.`, c => `I carted the wounded for two days. ${cap(c.A)} had the better of ${c.B}. ${cap(c.N)} dead, if you count both sides.`]],
  fall: [
    [() => `Some town out that way has a new banner on its gate. Nobody could tell me whose.`, () => `They changed the coins on us between one market and the next. That means a new lord somewhere.`],
    [c => `${c.nm} has changed its lord. It belongs to ${c.A} now, or so the tollman said.`, c => `They have taken one banner down at ${c.nm} and put another up. The dogs barked at the new one all night.`],
    [c => `The gates of ${c.nm} stand open, and the hall belongs to ${c.A}. I drank there under the new banner myself.`]],
  sack: [
    [() => `I saw the sky red at midnight, and no sun to blame for it.`, () => `There is a town out there you can smell before you see it. It was a fine town last year.`],
    [c => `They have sacked ${c.nm}. There are families on the road with their beds on their backs.`, c => `Do not go to ${c.nm} for cloth, or for anything. ${cap(c.A)} went there first.`],
    [c => `${c.nm} burned for two days. ${cap(c.A)} did it. I came out by the tannery gate with what I could carry.`]],
  siege: [
    [() => `A whole town is shut up behind its walls out there, eating its horses.`],
    [c => `There is an army sitting in front of ${c.nm}. Nobody goes in and nobody comes out.`, c => `They turned me back two days short of ${c.nm}. There were ladders going by on carts.`],
    [c => `${cap(c.A)} has dug in all round ${c.nm}. Bread was a crown a loaf when I got out.`]],
  host: [
    [() => `Spears past counting, going somewhere in a hurry.`, () => `The ground shook, and it was not thunder.`],
    [c => `${cap(c.A)} is marching. The dust hung over the road till evening.`, c => `There is not a wheel or a mule to be hired out there. ${cap(c.A)} has taken them all, and gone off down the road with them.`],
    [c => `${cap(c.N)} ${under(c.A)}. I counted the carts, and then I got off the road.`, c => `They came past my gate all day, ${c.N} of them ${under(c.A)}. Not one was singing.`]],
  ash: [
    [() => `The ash is falling as far as the rivers, and something walks in it.`],
    [() => `They are burning farms along the waste again. That is the Ashen Host, as it always is.`, () => `The orrok have come down out of the ash. We drove the cattle into the church.`],
    [c => `The Ashen Host is out, ${c.N} of them. I saw their fires and I have not slept well since.`]],
  lair: [
    [() => `One of the old bad places has gone quiet. I would not put my hand in to find out.`],
    [c => `Somebody has cleaned out ${c.nm}. The shepherds graze right up to the mouth of it now.`],
    [c => `${c.nm} is empty. ${cap(c.A)} went in with torches and came out with a cart.`]],
  death: [
    [() => `Some great lord has died. The inns are full of men who used to serve somebody.`],
    [c => `${cap(c.A)} has buried its head. The bells went all day.`],
    [c => `${c.nm} is dead, that was head of ${c.A}. I stood in the crowd when they lit the pyre.`]],
  end: [
    [() => `A whole house gone, hall and stables and all. Nobody agrees which.`],
    [c => `${cap(c.A)} is finished, root and branch.`],
    [c => `There is no ${c.A.replace(/^the |^a /, '')} any more. The hall is open to the rain, and the servants have taken the doors.`]],
  land: [
    [() => `There is more land out there than the priests allow for.`],
    [c => `They are drawing a new country at the edge of the map, and calling it ${c.nm}.`],
    [c => `I have walked in ${c.nm}. It is on no map I ever saw. There are towns there, and they had never heard of you.`]],
  fair: [
    [() => `Music, and flags, and every inn full for ten miles. I forget what for.`],
    [() => `The heralds have called something out that way, with tents and a purse.`],
    [c => `They are holding ${c.nm.replace(/^The /, 'the ')}. I have never seen so much cloth in one field.`]],
  risen: [
    [() => `Somebody out there has come back. From where, they will not say.`],
    [c => `They say one of ${c.A} walks again, that was dead.`],
    [c => `I knew ${c.nm} was dead. I had seen the grave. Then ${c.nm} bought me a drink.`]],
  seat: [
    [() => `A white city on a hill, with gold on its roofs. My grandfather swore to it.`],
    [c => `There is a city out there called ${c.nm}. You see it a day before you reach it.`, c => `My brother went to ${c.nm} to sell onions, and stayed. He writes that the streets have names.`],
    [c => `${c.nm} has more towers than I have teeth, and a wall you could drive a cart along. ${c.A ? `${cap(c.A)} keeps it.` : 'No house keeps it yet.'}`]],
  drake: [
    [() => `Something with wings took the roof off a church. That is all I know.`],
    [() => `They pay a cow a month to it, up there. Nobody will say the word drake out loud.`],
    [() => `It came over the pass at noon and the whole valley went dark. It took a bull, and it did not hurry.`]],
  beast: [
    [() => `They bar their doors at dusk out there, and they will not tell you why.`, () => `The road just stops. It is a good road, and nobody uses it.`],
    [c => `Nobody grazes sheep in that country since the ${c.what} came.`, c => `Ask them about the ${c.what} and they talk about the weather.`],
    [c => `There are ${c.what} out that way. I lost a mule to them and thought it cheap.`, c => `We were nine when we met the ${c.what}. I do not want to talk about it, but I will take another cup.`]],
  barrow: [
    [() => `The dead are not staying down, they say. They always say that, I know.`],
    [() => `There are lights on the barrows at night. The priest has moved away.`],
    [() => `The old graves are open, and what was in them stands guard on the road.`]],
  ruin: [
    [() => `Walls with no town in them, and a tower you can see the stars through.`],
    [() => `There is an old hold standing empty out there. They take stone from it, but only by day.`],
    [c => `I slept in the ${c.nm.replace(/^Ruins/, 'ruins')}. There is a stair that goes down, and air coming up it.`]],
  relic: [
    [() => `There is a blade somewhere that no smith made. Everybody knows somebody who has seen it.`],
    [() => `Something out of the old songs lies in that country. The last three who went for it are still there.`, () => `The old families out there will not say what is under the hill. They only count who is home at night.`],
    [() => `They have a thing in there that shines without a flame. I saw it through a crack in the door.`]],
  wander: [
    [() => `Somebody beat four men with a broken stool out there, and is looking for work.`],
    [c => `There is ${c.what} at ${c.at} with nobody to serve.`, c => `If you want ${c.what}, there is one at ${c.at} who has just told a great lord what he is.`],
    [c => `${c.nm} is sitting in ${c.at}, ${c.what} without a master, and drinks alone.`, c => `I shared a bench at ${c.at} with ${c.nm}, ${c.what}. Too good for that bench, and it showed.`]],
  market: [
    [() => `They will buy anything at that market. I sold a man his own hat.`],
    [c => `${cap(c.what)} ${LOAD.test(c.what) ? 'is' : 'are'} dear out there. Dear enough to walk for.`, c => `They asked me three times at the gate whether I had any ${c.what}. I wish I had.`],
    [c => `${cap(c.what)} ${LOAD.test(c.what) ? 'fetches' : 'fetch'} about ${c.price} crowns ${LOAD.test(c.what) ? 'a load' : 'apiece'} at ${c.at}. I sold the lot, and the sacks.`]],
  hunger: [
    [() => `Thin cattle, thin dogs, and the children very quiet.`],
    [c => `There is hunger at ${c.at}, and people saying whose fault it is.`],
    [c => `They are eating the seed corn at ${c.at}. Nobody sings there.`]],
  range: [
    [() => `The land stands up out there. It goes up until there is no more of it.`],
    [() => `A wall of mountains, white to the knee.`],
    [() => `Then the mountains. They keep their snow in high summer, and there is one way over that I know of.`]],
  sea: [
    [() => `The land stops. They let me look over the end of it.`],
    [() => `There is a great water out there. You can taste the salt on the washing.`],
    [() => `Past the last village there is water, and striped sails on it, going I do not know where.`]],
  wood: [
    [() => `Trees older than the gods, and something among them keeping pace with you.`],
    [() => `There is a forest out there that even the road goes round.`],
    [() => `Nine days of trees. I saw the sun twice.`]],
  waste: [
    [() => `A red sky, day and night. I turned round.`],
    [() => `There is a country out there where it rains ash.`],
    [() => `Nothing grows past the last well. The ground is warm, and it comes up grey on your boots.`]],
};
const TELLERS: Record<1 | 2 | 3, string[]> = {
  3: ['a soldier going home', 'a carter', 'a ferry keeper', 'a shepherd', 'a stonemason out of work', 'a pedlar', 'a midwife', 'a charcoal burner', 'a groom with no horse'],
  2: ['a salt trader', 'a begging friar', 'a wool buyer', 'a drover', 'a horse dealer', 'a messenger between masters', 'a tinker', 'a pilgrim'],
  1: ['a minstrel', 'an old sergeant in his cups', 'a girl at the well', 'an old woman at her spinning', 'a sailor far from the sea', 'a teller of fortunes', 'a boy who heard it in the stables'],
};
const HUES: Record<number, string> = { 1: 'gold', 2: 'russet', 3: 'green', 4: 'blue', 5: 'ash-grey' };
const GOODNAME = (k: string) => (GOODS[k]?.name || k).toLowerCase();

/** A house as the teller would name it: by name if yours has met it, otherwise by the colour of its banners. */
function house(g: Game, P: Position, id: number | undefined, trust: number) {
  const q = id && id > 1 ? g.pos[id] : null;
  if (!q) return id === FREE ? 'the free folk' : 'nobody knows who';
  if (q.id === P.id) return 'your own house';
  if (q.faction === 5) return 'the Ashen Host';
  return trust > 1 && (!g.world || met(g, P, q)) ? q.name : `a house under ${HUES[q.faction] || 'strange'} banners`;
}
function many(n: number, trust: number) {
  if (trust === 1) return 'thousands';
  if (trust === 2) return n > 400 ? 'many hundreds' : n > 120 ? 'some hundreds' : 'a good few score';
  const v = n < 40 ? Math.max(5, Math.round(n / 5) * 5) : n < 400 ? Math.round(n / 20) * 20 : Math.round(n / 100) * 100;
  return `some ${fmt(v)}`;
}
function words(g: Game, P: Position, R: { rng: number }, T: Tale, trust: 1 | 2 | 3) {
  const F = T.f ? g.forces[T.f] : undefined, L = F?.type === 'location' ? F : allForces(g).filter(f => f.type === 'location').sort((a, b) => dist(a.x, a.y, T.x, T.y) - dist(b.x, b.y, T.x, T.y))[0];
  const c: Say = {
    A: T.k === 'seat' && (!T.a || T.a <= 1) ? '' : house(g, P, T.a, trust), B: house(g, P, T.b, trust), N: many(T.n || 0, trust), nm: T.name || L?.name || 'a place', at: L?.name || 'the last village',
    what: T.k === 'market' ? GOODNAME(T.what || 'food') : T.what || 'wolves', price: T.n || 1,
  };
  return { t: pick(R, WORDS[T.k][trust - 1])(c), race: (L?.loc?.race || prov(g, clamp(T.x, 0, g.w - 1), clamp(T.y, 0, g.h - 1)) && L?.loc?.race || 'marchfolk') as Race };
}

// ---------- the standing wonders of the world, for a month in which nothing much has happened ----------
function wonders(g: Game, P: Position, R: { rng: number }, far: (x: number, y: number) => number): Bare[] {
  const out: Bare[] = [], had = new Set((g.tales || []).filter(t => P.id in t.told).map(t => `${t.k}${t.f || `${t.x},${t.y}`}`));
  const put = (b: Bare) => { if (!had.has(`${b.k}${b.f || `${b.x},${b.y}`}`)) out.push(b); };
  for (const f of allForces(g)) {
    if (f.pos === P.id || far(f.x, f.y) <= HEAR) continue;
    const at = { x: f.x, y: f.y, f: f.id };
    if (f.type === 'field') { const n = soldiers(f); if (n >= 150) put({ k: g.pos[f.pos].faction === 5 ? 'ash' : 'host', ...at, a: f.pos, n }); continue; }
    if (f.loc?.siege) { const s = g.forces[f.loc.siege]; if (s) put({ k: 'siege', ...at, name: f.name, a: s.pos, b: f.pos }); }
    if (P.seen[f.id]) continue;
    if (f.loc) {
      if (f.loc.seat) put({ k: 'seat', ...at, name: f.name, a: f.pos });
      if (f.loc.unrest > 60 || !((f.stock.food || 0) > 0)) put({ k: 'hunger', ...at });
      if (f.loc.market) { const dears = Object.keys(f.loc.market).filter(k => GOODS[k] && marketPrice(f, k) > GOODS[k].price * 1.5), dear = dears.length ? { k: pick(R, dears) } : null; if (dear) put({ k: 'market', ...at, what: dear.k, n: Math.round(marketPrice(f, dear.k)) }); }
    }
    if (f.lair) {
      const M = MONSTERS[f.lair.monster];
      put(f.lair.monster === 'drake' ? { k: 'drake', ...at } : f.lair.ruin ? { k: 'ruin', ...at, name: f.name } : f.lair.relic && rnd(R) < 0.5 ? { k: 'relic', ...at } : ['wight', 'revenant', 'wraith'].includes(f.lair.monster) ? { k: 'barrow', ...at } : { k: 'beast', ...at, what: TROOPS[M.troop].name.toLowerCase() });
    }
  }
  for (const c of allChars(g)) if (c.pos === FREE && c.state === 'ok' && c.fee >= 170) { const f = g.forces[c.force]; if (f && far(f.x, f.y) > HEAR) put({ k: 'wander', x: f.x, y: f.y, f: f.id, name: c.name, what: `${/^[AEIOU]/.test(c.role) ? 'an' : 'a'} ${c.role.toLowerCase()}` }); }
  // the shape of the land itself, where no one of the house has been
  const LAND: Record<string, TaleKind> = { mountain: 'range', water: 'sea', deep: 'wood', waste: 'waste' };
  for (let i = 0; i < 24; i++) {
    const x = Math.floor(rnd(R) * g.w), y = Math.floor(rnd(R) * g.h), p = prov(g, x, y), k = LAND[p.t];
    if (!k || p.v || P.explored[y * g.w + x] || far(x, y) <= HEAR) continue;
    let n = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (inb(g, x + dx, y + dy) && prov(g, x + dx, y + dy).t === p.t) n++;
    if (n >= 9 && !(P.rumours || []).some(r => r.k === k && dist(r.x, r.y, x, y) < 12)) put({ k, x, y });
  }
  return out;
}
/** Something that never was. It names real places and real houses, as good lies do. */
function lie(g: Game, P: Position, R: { rng: number }, far: (x: number, y: number) => number): Bare | null {
  const locs = allForces(g).filter(f => f.type === 'location' && f.pos !== P.id && far(f.x, f.y) > HEAR && !P.seen[f.id]);
  const houses = g.pos.filter(p => p.id > 1 && p.id !== P.id && p.alive && p.faction !== 5);
  let x = 0, y = 0, ok = false;
  for (let i = 0; i < 40 && !ok; i++) { x = Math.floor(rnd(R) * g.w); y = Math.floor(rnd(R) * g.h); const p = prov(g, x, y); ok = p.t !== 'water' && !p.v && far(x, y) > HEAR && !P.explored[y * g.w + x]; }
  const k = pick(R, ['drake', 'relic', 'host', 'sack', 'wander', 'relic', 'ruin', 'ash', 'fall', 'risen'] as TaleKind[]), a = houses.length ? pick(R, houses).id : 0;
  if (k === 'sack' || k === 'fall' || k === 'wander') { if (!locs.length || !a) return null; const L = pick(R, locs); return { k, x: L.x, y: L.y, f: L.id, a, b: L.pos, lie: 1, ...(k === 'wander' ? { name: personName(() => rnd(R), L.loc!.race), what: pick(R, ['a sellsword', 'an old captain', 'a hedge mage']) } : { name: L.name }) }; }
  if (!ok || (!a && k !== 'drake' && k !== 'relic' && k !== 'ruin')) return null;
  return { k, x, y, a, n: 150 + Math.floor(rnd(R) * 500), lie: 1, ...(k === 'risen' ? { name: personName(() => rnd(R), 'marchfolk') } : {}) };
}

// ---------- one month on the road ----------
const RING = (d: number, trust: number) => clamp(Math.round(1 + d / 6 + (3 - trust)), 1, 7);
/** Somewhere near the true place, but never so far off that the ring misses it. */
function blur(g: Game, R: { rng: number }, T: Tale, r: number) {
  const a = rnd(R) * Math.PI * 2, m = r * Math.sqrt(rnd(R)) * 0.85;
  return { x: clamp(Math.round(T.x + Math.cos(a) * m), 0, g.w - 1), y: clamp(Math.round(T.y + Math.sin(a) * m), 0, g.h - 1) };
}
const WAYS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
/** The quarter of the sky that a road leads to. */
export const wayOf = (dx: number, dy: number) => WAYS[Math.round(((Math.atan2(dy, dx) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];
/** The way a place lies from the house's own hearth or band, in words. */
export function bearing(g: Game, P: Position, x: number, y: number): string {
  const h = g.forces[P.home]?.pos === P.id ? g.forces[P.home] : ownForces(g, P.id)[0]; if (!h || (h.x === x && h.y === y)) return 'close by';
  return wayOf(x - h.x, y - h.y);
}
const TRUSTED = { 3: 'who was there', 2: 'who had it from one who was there', 1: 'who heard it told' } as const;
/** A rumour as it stands in the books: where it points, the words, and who spoke them. */
const written = (g: Game, P: Position, r: Rumour) => `Word from the ${bearing(g, P, r.x, r.y)}: “${r.t}” So says ${r.by}, ${TRUSTED[r.trust]}. It lies within ${r.r} province${r.r === 1 ? '' : 's'} of ${coord(r.x, r.y)}${r.ago > 0 ? `, and it is ${r.ago === 1 ? 'a month' : `${r.ago} months`} old` : ''}.`;

function hear(g: Game, P: Position, R: { rng: number }, T: Tale, d: number) {
  const u = rnd(R), trust = (T.lie ? (u < 0.6 ? 1 : u < 0.93 ? 2 : 3) : d <= 14 ? (u < 0.45 ? 3 : u < 0.85 ? 2 : 1) : d <= 26 ? (u < 0.22 ? 3 : u < 0.67 ? 2 : 1) : u < 0.1 ? 3 : u < 0.48 ? 2 : 1) as 1 | 2 | 3;
  const r = RING(d, trust), w = words(g, P, R, T, trust), list = (P.rumours ||= []);
  const it: Rumour = { id: (P.feats.told = (P.feats.told || 0) + 1), k: T.k, heard: g.turn, ago: Math.max(0, g.turn - T.turn), ...blur(g, R, T, r), r, t: w.t, by: pick(R, TELLERS[trust]), race: w.race, trust, voices: 1 };
  T.told[P.id] = it.id; list.push(it);
  say(g, P.id, 'tidings', written(g, P, it), 'info');
}
const open = (r: Rumour) => !r.state;
/** The end of a rumour: the house knows now. */
export function settle(g: Game, P: Position, r: Rumour, T: Tale) {
  r.state = T.lie ? 'false' : 'true'; r.since = g.turn;
  if (!T.lie) { r.x = T.x; r.y = T.y; r.r = 0; }
}
export const taleOf = (g: Game, P: Position, r: Rumour) => (g.tales || []).find(t => t.told[P.id] === r.id);

/** What travellers bring to one house this month. `n` is how many of them there are; by default a few, and more for a house with a market or a lorekeeper. */
export function travellers(g: Game, P: Position, n?: number) {
  const mine = ownForces(g, P.id); if (!mine.length || !P.alive) return;
  const R = { rng: (Math.imul(g.seed | 0, 0x9e3779b1) ^ Math.imul(g.turn + 1, 0x85ebca6b) ^ Math.imul(P.id + 7, 0xc2b2ae35)) | 0 }; rnd(R); rnd(R);
  const T = (g.tales ||= []), far = (x: number, y: number) => mine.reduce((m, f) => Math.min(m, dist(f.x, f.y, x, y)), 999);
  const first = !P.rumours, list = (P.rumours ||= []);

  // what the house has seen for itself since it was told
  for (const r of list.filter(open)) {
    const t = taleOf(g, P, r); if (!t || !(P.vis?.[t.y * g.w + t.x] || (t.f && !t.lie && P.seen[t.f]))) continue;
    settle(g, P, r, t);
    say(g, P.id, 'tidings', t.lie ? `Your own people have been where ${r.by} sent them, near ${coord(t.x, t.y)}. There was nothing in it: “${r.t}” was only talk.` : `What ${r.by} said was true. Your own people have now seen the place, at ${coord(t.x, t.y)}: “${r.t}”`, t.lie ? 'info' : 'good');
  }
  // a second voice, which draws the ring tighter or laughs the first one out of the hall
  const again = list.filter(r => open(r) && g.turn - r.heard >= 1), r2 = again.length && rnd(R) < 0.5 ? pick(R, again) : null, t2 = r2 && taleOf(g, P, r2);
  if (r2 && t2) {
    if (t2.lie) { settle(g, P, r2, t2); say(g, P.id, 'tidings', `A second traveller, lately come from the ${bearing(g, P, r2.x, r2.y)}, laughed at what ${r2.by} told you. There was nothing in “${r2.t}”`, 'info'); }
    else {
      const trust = Math.min(3, r2.trust + 1) as 2 | 3, w = words(g, P, R, t2, trust), rr = Math.max(1, Math.floor(r2.r / 2));
      Object.assign(r2, blur(g, R, t2, rr), { r: rr, trust, t: w.t, by: pick(R, TELLERS[trust]), race: w.race, voices: r2.voices + 1, heard: g.turn, ago: Math.max(0, g.turn - t2.turn) });
      say(g, P.id, 'tidings', `You have heard this before, and here it is again. ${written(g, P, r2)}`, 'info');
    }
  }
  // and what is new
  const lore = Math.max(0, ...ownChars(g, P.id).filter(c => c.state === 'ok').map(c => stat(c, 'lore'))), inn = mine.some(f => f.loc?.market);
  let k = n ?? (first ? 3 : 1 + (rnd(R) < 0.45 ? 1 : 0) + ((lore >= 4 || inn) && rnd(R) < 0.5 ? 1 : 0));
  if (list.filter(open).length >= 10) k = Math.min(k, 1);
  const lately = new Set(list.slice(-5).map(r => r.k)), heft = (t: Bare) => TALES[t.k].w * (lately.has(t.k) ? 0.3 : 1) * (t.k === 'battle' || t.k === 'host' ? 0.7 + Math.min(1, (t.n || 0) / 400) : 1);
  const draw = <X extends Bare>(from: X[]): X | undefined => { const s = from.reduce((a, t) => a + heft(t), 0); let u = rnd(R) * s; return from.find(t => (u -= heft(t)) <= 0); };
  for (const t of T) if (!(P.id in t.told) && !t.lie && P.vis?.[t.y * g.w + t.x]) t.told[P.id] = 0;   // it happened under the house's own eyes
  for (let i = 0; i < k; i++) {
    const come = T.filter(t => !(P.id in t.told) && !t.lie && far(t.x, t.y) > 3 && far(t.x, t.y) <= walked(g, t.turn));
    const made = rnd(R) < 0.17 && !(first && i === 0) ? lie(g, P, R, far) : null;
    const hit = made ? null : come.length && rnd(R) < 0.8 ? draw(come) : null;
    if (hit) { hear(g, P, R, hit, far(hit.x, hit.y)); lately.add(hit.k); continue; }
    const b = made || draw(wonders(g, P, R, far)); if (!b) continue;
    const d = far(b.x, b.y), it = tale(g, { ...b, turn: Math.max(0, g.turn - Math.floor(Math.max(0, d - HEAR) / PACE)) });
    if (it) { hear(g, P, R, it, d); lately.add(it.k); }
  }
  P.rumours = list.filter(r => (r.state ? g.turn - r.since! <= 4 : g.turn - r.heard <= KEEP)).slice(-24);
}
/** Once a month, after the watchers have reported: every house played by a person hears what the road has brought. */
export function spread(g: Game) {
  for (const P of humans(g)) travellers(g, P);
  if (g.tales) g.tales = g.tales.filter(t => g.turn - t.turn <= KEEP + 8 || humans(g).some(P => (P.rumours || []).some(r => r.id === t.told[P.id]))).slice(-260);
}

/** How likely one of the house's people is to get to the bottom of a rumour by asking, out of a hundred. */
export const askOdds = (g: Game, who: number, r: Rumour | undefined) => { const c = g.chars[who], f = c && g.forces[c.force]; return c && f && r ? clamp(Math.round(42 + stat(c, 'lore') * 5 + stat(c, 'inf') * 2 + stat(c, 'shadow') * 3 + r.voices * 5 - dist(f.x, f.y, r.x, r.y) * 0.8), 10, 95) : null; };
/** Asked until it was sure. The place goes onto the house's own map, if there is a place. */
export function askedOut(g: Game, P: Position, r: Rumour): { lie: boolean; f?: Force } | null {
  const T = taleOf(g, P, r); if (!T) return null;
  settle(g, P, r, T);
  if (T.lie) return { lie: true };
  for (let y = T.y - 1; y <= T.y + 1; y++) for (let x = T.x - 1; x <= T.x + 1; x++) if (inb(g, x, y) && !prov(g, x, y).v) P.explored[y * g.w + x] = 1;
  const f = allForces(g).find(q => q.type !== 'field' && q.x === T.x && q.y === T.y);
  if (f && f.pos !== P.id) P.seen[f.id] = seenOf(g, f);
  return { lie: false, f };
}
