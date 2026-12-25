import type { Game, Character, Contest, Position, Force } from './types';
import { FREE } from './types';
import { MONSTERS, SPELLS, DEEDS, ITEMS, TROOPS, START_MONTH, START_YEAR } from './data';
import { rnd, ri, pick, shuffle, dist, clamp, stat, tough, say, sayE, tide, tideNear, ev, renown, feat, tally, add, fmt, coord, pname, cname, allForces, ownForces, ownLocs, ownChars, humans, fac } from './util';
import { RW, RH } from './world';
import { tale } from './rumour';


// ---------------- the annals ----------------
const yearOf = (g: Game, turn = g.turn) => START_YEAR + Math.floor((START_MONTH + turn - 1) / 12);
/** Writes a line in the annals of the running year. A living world keeps them; a closed chronicle has none. */
export function annal(g: Game, line: string) {
  const W = g.world; if (!W) return;
  let a = W.annals[W.annals.length - 1];
  if (!a || a.turn) { a = { turn: 0, year: yearOf(g), lines: [] }; W.annals.push(a); }
  if (a.lines.length < 40) a.lines.push(line);
}

// ---------------- single combat ----------------
/** Two characters fight until one yields. Nobody dies of it. `edge` favours the first. */
export function duel(g: Game, a: Character, b: Character, edge = 0): { winner: Character; loser: Character; rounds: number } {
  let wa = a.wounds, wb = b.wounds, rounds = 0;
  const hit = (x: Character, y: Character, bonus: number) => Math.max(2, ((stat(x, 'cmb') + bonus + ri(g, 1, 8)) * 9) / tough(y) - 4);
  while (wa < 75 && wb < 75 && rounds < 12) {
    rounds++;
    wb += hit(a, b, edge); if (wb >= 75) break;
    wa += hit(b, a, 0);
  }
  const aWon = wb >= 75 || (wa < 75 && wb - b.wounds >= wa - a.wounds);
  a.wounds = Math.min(90, wa); b.wounds = Math.min(90, wb);
  return aWon ? { winner: a, loser: b, rounds } : { winner: b, loser: a, rounds };
}
export const champion = (g: Game, pos: number): Character | undefined => ownChars(g, pos).filter(c => c.state === 'ok' && c.wounds < 60).sort((x, y) => stat(y, 'cmb') - stat(x, 'cmb'))[0];

// ---------------- contests ----------------
const KIND: Record<Contest['kind'], { name: string[]; key: string; what: string; unit: string }> = {
  hunt: { name: ['The Great Hunt of', 'The Wolf-month of', 'The Beast-harrying of'], key: 'hunt', what: 'Clear lairs and ruins. Each counts for its danger: one for the least, four for the worst.', unit: 'hunt marks' },
  crusade: { name: ['The Ash Crusade of', 'The Burning of the Banners at', 'The Oath against Ash sworn at'], key: 'ashslain', what: 'Slay the soldiers of the Ashen Host. Every one who falls to your house is counted.', unit: 'Ashen slain' },
  fair: { name: ['The Great Fair of', 'The Merchants’ Wager of', 'The Counting of'], key: 'trade', what: 'Earn crowns by selling goods and wares at market. Every crown so earned is counted.', unit: 'crowns in trade' },
  tourney: { name: ['The Tourney of', 'The Lists of', 'The Midsummer Passage of Arms at'], key: 'lists', what: 'When the contest ends, each pledged house sends its best fighter into the lists. A champion who is standing in the province of the lists that month fights rested.', unit: 'bouts won' },
  wager: { name: ['The Wager of'], key: 'renown', what: 'Gain renown, however you can.', unit: 'renown gained' },
};
export const contestWhat = (c: Contest) => KIND[c.kind].what;
export const contestUnit = (c: Contest) => KIND[c.kind].unit;
const units = (c: Contest, n: number) => c.kind === 'tourney' ? `${n} bout${n === 1 ? '' : 's'} won` : c.kind === 'hunt' ? `${n} hunt mark${n === 1 ? '' : 's'}` : `${fmt(n)} ${KIND[c.kind].unit}`;
const count = (P: Position, c: Contest) => c.kind === 'wager' ? P.renown : P.feats[KIND[c.kind].key] || 0;
export const contestScore = (g: Game, c: Contest, pos: number) => c.scores?.[pos] ?? Math.max(0, count(g.pos[pos], c) - (c.entrants[pos] ?? 0));
/** May this house pledge? World-wide contests are open to all; the others to houses with a banner near enough. */
export function inReach(g: Game, c: Contest, pos: number) { return c.r <= 0 || allForces(g).some(f => f.pos === pos && dist(f.x, f.y, c.x, c.y) <= c.r); }
export const openContests = (g: Game, pos: number) => (g.contests || []).filter(c => !c.done && g.turn <= c.close && !(pos in c.entrants) && inReach(g, c, pos));

export function callContest(g: Game, kind: Contest['kind'], at: Force, o: { by?: number; purse?: number; fee?: number; r?: number; months?: number } = {}): Contest {
  const list = (g.contests ||= []);
  const months = o.months ?? (kind === 'tourney' ? 3 : 6);
  const c: Contest = {
    id: g.nextId++, kind, name: `${pick(g, KIND[kind].name)} ${at.name}`, where: at.name, x: at.x, y: at.y, r: o.r ?? 16,
    start: g.turn, close: g.turn + (kind === 'tourney' ? months - 1 : 2), end: g.turn + months,
    fee: o.fee ?? ri(g, 4, 12) * 10, purse: o.purse ?? ri(g, 6, 14) * 100, renown: kind === 'crusade' ? 30 : 20, relic: '', by: o.by || 0, entrants: {},
  };
  if (!o.by && g.world && rnd(g) < 0.5) { const keys = Object.keys(g.world.items); if (keys.length) c.relic = pick(g, keys); }
  list.push(c);
  const reach = c.r > 0 ? `Houses with a banner within ${c.r} provinces of ${at.name} (${coord(at.x, at.y)}) may pledge` : 'Every house in the world may pledge';
  tideNear(g, c.x, c.y, c.r > 0 ? c.r + 8 : 0, `${o.by ? pname(g, o.by) + ' has' : 'The heralds have'} proclaimed ${c.name}. ${KIND[kind].what} ${reach} until ${monthName(g, c.close)}, for a fee of ${c.fee} crowns. The purse stands at ${fmt(c.purse)} crowns${c.relic ? ` and ${ITEMS[c.relic]?.name || 'a relic'}` : ''}. It ends in ${monthName(g, c.end)}.`);
  if (c.r > 0) tale(g, { k: 'fair', x: at.x, y: at.y, f: at.id, name: c.name, told: Object.fromEntries(humans(g).filter(P => ownForces(g, P.id).some(f => dist(f.x, f.y, c.x, c.y) <= c.r + 8)).map(P => [P.id, 0])) });
  return c;
}
const MON = ['Frostwane', 'Thaw', 'Seedfall', 'Greening', 'Brightmoon', 'Highsun', 'Goldgrass', 'Reaping', 'Emberfall', 'Mistmoon', 'Darkening', 'Deepfrost'];
export const monthName = (g: Game, turn: number) => MON[(START_MONTH + turn - 1) % 12];

/** Enters a house. Returns a reason if it cannot. */
export function pledge(g: Game, P: Position, c: Contest | undefined): string | void {
  if (!c || c.done) return '!there is no such contest';
  if (P.id in c.entrants) return '!your house is already pledged to it';
  if (g.turn > c.close) return '!the heralds have closed the rolls of that contest';
  if (!inReach(g, c, P.id)) return '!your house has no banner near enough to pledge';
  if (P.crowns < c.fee) return `!the fee is ${c.fee} crowns`;
  P.crowns -= c.fee; c.purse += c.fee; c.entrants[P.id] = count(P, c);
  say(g, P.id, 'contests', `Your house is pledged to ${c.name}. Fee paid: ${c.fee} crowns. The purse now stands at ${fmt(c.purse)}.`, 'good');
}

function settleContest(g: Game, c: Contest) {
  const ids = Object.keys(c.entrants).map(Number).filter(id => g.pos[id]?.alive);
  c.scores = {};
  if (c.kind === 'tourney') {
    for (const id of ids) c.scores[id] = 0;
    let ring = shuffle(g, ids.map(id => champion(g, id)).filter((x): x is Character => !!x));
    const lines: string[] = [];
    while (ring.length > 1) {
      const next: Character[] = [];
      for (let i = 0; i + 1 < ring.length; i += 2) {
        const a = ring[i], b = ring[i + 1];
        const at = (ch: Character) => { const f = g.forces[ch.force]; return f && f.x === c.x && f.y === c.y ? 2 : 0; };
        const r = duel(g, a, b, at(a) - at(b));
        c.scores[r.winner.pos]++; next.push(r.winner);
        lines.push(`${r.winner.name} of ${pname(g, r.winner.pos)} beat ${r.loser.name} of ${pname(g, r.loser.pos)} in ${r.rounds} passes`);
      }
      if (ring.length % 2) next.push(ring[ring.length - 1]);
      ring = next;
    }
    if (ring[0] && ids.length > 1) { feat(ring[0], 'tourneys'); ring[0].wounds = Math.max(0, ring[0].wounds - 30); }
    for (const id of ids) if (lines.length) say(g, id, 'contests', `In the lists of ${c.where}: ${lines.join('; ')}.`, 'info');
  } else for (const id of ids) c.scores[id] = Math.max(0, count(g.pos[id], c) - c.entrants[id]);
  const rank = ids.filter(id => c.scores![id] > 0).sort((a, b) => c.scores![b] - c.scores![a] || g.pos[b].renown - g.pos[a].renown);
  if (!rank.length) {
    c.done = { winner: 0, turn: g.turn, text: `The heralds have closed ${c.name} with no victor${ids.length ? '' : ', for no house pledged'}. The purse goes to the poor of ${c.where}.` };
    if (c.by && g.pos[c.by]) { g.pos[c.by].crowns += Math.round(c.purse / 2); say(g, c.by, 'contests', `Half the purse of ${c.name} (${fmt(Math.round(c.purse / 2))} crowns) is returned to you.`, 'info'); }
  } else {
    const share = rank.length === 1 ? [1] : rank.length === 2 ? [0.7, 0.3] : [0.6, 0.25, 0.15];
    share.forEach((s, i) => {
      const P = g.pos[rank[i]], coin = Math.round(c.purse * s);
      P.crowns += coin; renown(g, null, P.id, Math.round(c.renown * (i === 0 ? 1 : i === 1 ? 0.5 : 0.25)));
      say(g, P.id, 'contests', `The heralds have closed ${c.name}. Your house came ${['first', 'second', 'third'][i]} with ${units(c, c.scores![P.id])} and takes ${fmt(coin)} crowns from the purse.`, 'good');
    });
    const win = g.pos[rank[0]];
    tally(g, win.id, 'contestsWon'); if (c.kind === 'crusade') tally(g, win.id, 'crusades');
    if (c.relic) { const f = g.forces[win.home] || ownForces(g, win.id)[0]; if (f) { add(f.stock, c.relic, 1); say(g, win.id, 'contests', `The heralds deliver the prize to ${f.name}: ${ITEMS[c.relic]?.name || 'a relic'} (${ITEMS[c.relic]?.desc || ''}).`, 'good'); } }
    c.done = { winner: win.id, turn: g.turn, text: `The heralds have closed ${c.name}. ${win.name} took the purse with ${units(c, c.scores[win.id])}${rank[1] ? `, ahead of ${rank.slice(1, 3).map(id => pname(g, id)).join(' and ')}` : ''}.` };
    for (const id of ids) if (!rank.slice(0, 3).includes(id)) say(g, id, 'contests', `The heralds have closed ${c.name}. Your house finished with ${units(c, c.scores[id])} and no share of the purse.`, 'info');
    annal(g, c.done.text);
  }
  tideNear(g, c.x, c.y, c.r > 0 ? c.r + 8 : 0, c.done.text);
  for (const id of humans(g).map(p => p.id)) ev(g, id, { k: 'mark', x: c.x, y: c.y, t: c.done.text, tone: 'info' });
}

/** Once a month: the heralds proclaim, the stewards of other houses pledge, and contests whose time is up are judged. */
export function contests(g: Game) {
  const list = (g.contests ||= []);
  for (const c of list) if (!c.done && g.turn >= c.end) settleContest(g, c);
  g.contests = list.filter(c => !c.done || g.turn - c.done.turn < 12);
  // stewards of the other houses
  for (const c of g.contests) if (!c.done && g.turn <= c.close) for (const P of g.pos) {
    if (P.id <= 1 || !P.alive || P.faction === 5 || P.kind !== 'ai' || P.id in c.entrants || P.crowns < c.fee * 3 || !inReach(g, c, P.id)) continue;
    const taste = c.kind === 'hunt' ? (P.arch === 'company' || P.arch === 'hero' ? 0.6 : 0.12) : c.kind === 'tourney' ? (P.arch === 'hero' ? 0.7 : P.arch === 'warden' ? 0.2 : 0.4) : c.kind === 'fair' ? (P.arch === 'warden' ? 0.4 : 0.1) : c.kind === 'crusade' ? (P.arch === 'captain' ? 0.5 : 0.25) : 0.3;
    if (Object.keys(c.entrants).length < 8 && rnd(g) < taste) { P.crowns -= c.fee; c.purse += c.fee; c.entrants[P.id] = count(P, c); }
  }
  // the heralds
  const running = g.contests.filter(c => !c.done && !c.by).length;
  const want = g.world ? Math.max(1, Math.ceil(g.world.regions.length / 3)) : 1;
  if (g.turn >= 3 && running < want && rnd(g) < (g.world ? 0.4 : 0.2)) {
    const seats = g.seats.map(s => g.forces[s]).filter(f => f && !g.contests!.some(c => !c.done && c.x === f.x && c.y === f.y));
    const at = seats.length ? pick(g, seats) : null;
    if (at) {
      const ash = allForces(g).filter(f => fac(g, f.pos) === 5 && f.type === 'location');
      const near = ash.some(f => dist(f.x, f.y, at.x, at.y) <= 26);
      const kind = pick(g, ['hunt', 'hunt', 'fair', 'tourney', 'tourney', ...(near ? ['crusade', 'crusade'] : [])]) as Contest['kind'];
      const wide = !!g.world && g.world.regions.length > 4 && rnd(g) < 0.15;
      callContest(g, kind, at, { r: g.world ? (wide ? 0 : 16) : 0, purse: wide ? ri(g, 20, 30) * 100 : undefined });
    }
  }
  // what each desk is told
  for (const P of humans(g)) {
    const rows: (string | number)[][] = [];
    for (const c of g.contests) {
      if (c.done) continue;
      const mine = P.id in c.entrants;
      if (!mine && !(g.turn <= c.close && inReach(g, c, P.id))) continue;
      const ids = Object.keys(c.entrants).map(Number).sort((a, b) => contestScore(g, c, b) - contestScore(g, c, a));
      const lead = ids[0] !== undefined && c.kind !== 'tourney' ? `${pname(g, ids[0])}, ${fmt(contestScore(g, c, ids[0]))}` : '';
      rows.push([c.name, mine ? (c.kind === 'tourney' ? 'pledged' : `${units(c, contestScore(g, c, P.id))}, place ${ids.indexOf(P.id) + 1} of ${ids.length}`) : `open until ${monthName(g, c.close)}, fee ${c.fee}`, lead, `${fmt(c.purse)}${c.relic ? ' and a relic' : ''}`, monthName(g, c.end)]);
    }
    if (rows.length) sayE(g, P.id, 'contests', { k: 'tbl', head: ['Contest', 'Your house', 'Leading', 'Purse', 'Ends'], rows });
  }
}

// ---------------- the reckoning of the year ----------------
export const CATS: { id: string; name: string; of: (g: Game, P: Position) => number; unit: string }[] = [
  { id: 'realm', name: 'Realm', unit: 'people under its banner', of: (g, P) => ownLocs(g, P.id).reduce((s, L) => s + L.loc!.pop + (L.loc!.seat ? 2000 : 0), 0) },
  { id: 'arms', name: 'Arms', unit: 'foes slain this year', of: (_g, P) => (P.feats.slain || 0) - (P.year?.slain || 0) },
  { id: 'deeds', name: 'Deeds', unit: 'renown won this year', of: (_g, P) => P.renown - (P.year?.renown || 0) },
  { id: 'trade', name: 'Trade', unit: 'crowns earned at market this year', of: (_g, P) => (P.feats.trade || 0) - (P.year?.trade || 0) },
];
export const isYearEnd = (g: Game) => (START_MONTH + g.turn - 1) % 12 === 11;
/** At the turn of the year the heralds count every house, in four ways. Nobody wins the world; the year is written down. */
export function reckon(g: Game) {
  const hs = g.pos.filter(p => p.id > 1 && p.alive && p.faction !== 5);
  const year = yearOf(g), lines: string[] = [];
  const ranks: Record<string, Position[]> = {};
  for (const c of CATS) {
    ranks[c.id] = hs.slice().sort((a, b) => c.of(g, b) - c.of(g, a));
    const top = ranks[c.id][0];
    if (top && c.of(g, top) > 0) { lines.push(`${c.name}: ${top.name}, ${fmt(c.of(g, top))} ${c.unit}.`); renown(g, null, top.id, 10); }
  }
  for (const P of humans(g)) {
    sayE(g, P.id, 'reckoning', { k: 'p', t: `The year ${year} is ended, and the heralds have gone round the hearths. ${hs.length} houses stand in the known world. Nobody wins the world; this is how the year will be remembered.`, tone: 'info' });
    sayE(g, P.id, 'reckoning', { k: 'tbl', head: ['Reckoning', 'First', 'Second', 'Third', 'Your house'], rows: CATS.map(c => { const r = ranks[c.id]; return [c.name, ...[0, 1, 2].map(i => r[i] && c.of(g, r[i]) > 0 ? `${r[i].name} (${fmt(c.of(g, r[i]))})` : ''), P.alive ? `${fmt(c.of(g, P))} ${c.unit}, place ${r.indexOf(P) + 1} of ${r.length}` : '']; }) });
    const a = g.world?.annals[g.world.annals.length - 1];
    if (a && !a.turn && a.lines.length) { sayE(g, P.id, 'reckoning', { k: 'h', t: `The annals of ${year}` }); for (const l of a.lines.slice(0, 14)) sayE(g, P.id, 'reckoning', { k: 'p', t: l }); }
  }
  for (const l of lines) annal(g, `Reckoning of ${year}. ${l}`);
  const a = g.world?.annals[g.world.annals.length - 1];
  if (a && !a.turn) { a.turn = g.turn; a.year = year; }
  if (g.world && g.world.annals.length > 40) g.world.annals.splice(0, g.world.annals.length - 40);
  for (const P of hs) P.year = { slain: P.feats.slain || 0, renown: P.renown, trade: P.feats.trade || 0 };
}

// ---------------- what a house knows ----------------
const BASE_DEEDS: Record<string, string[]> = { warden: ['threehalls', 'coinmaster', 'peacemaker'], captain: ['wallbreaker', 'champion', 'ashbane'], company: ['lairbreaker', 'delver', 'archmage'], hero: ['lairbreaker', 'duelist', 'bountyman'] };
/** Everything there is to know, as keys: m: beasts, i: relics and gear, s: spells, d: deeds. */
export function allLore(g: Game): string[] {
  return [...Object.keys(MONSTERS).map(k => `m:${k}`), ...Object.keys(ITEMS).filter(k => !k.startsWith('x') || !!g.world?.items[k]).map(k => `i:${k}`), ...Object.keys(SPELLS).map(k => `s:${k}`), ...DEEDS.map(d => `d:${d.id}`)];
}
export const knows = (g: Game, P: Position, key: string) => !P.known || key in P.known;
export function loreName(key: string): string {
  const [k, id] = [key[0], key.slice(2)];
  return k === 'm' ? `${TROOPS[MONSTERS[id].troop].name.toLowerCase()}, which keep a ${MONSTERS[id].lair.toLowerCase()}` : k === 'i' ? `${ITEMS[id].name} (${ITEMS[id].desc})` : k === 's' ? `the ${SPELLS[id].school === 'faith' ? 'prayer' : 'spell'} ${SPELLS[id].name}` : `the deed ${DEEDS.find(d => d.id === id)!.name}: ${DEEDS.find(d => d.id === id)!.desc}`;
}
/** In a living world a house starts knowing only common things, and learns the rest by seeing it, owning it, or hearing of it. */
export function learn(g: Game, P: Position, quiet = false) {
  if (!g.world || P.id <= 1) return;
  const K = (P.known ||= {});
  const got = (key: string) => { if (!(key in K)) K[key] = g.turn; };
  if (!Object.keys(K).length) {
    for (const m of Object.keys(MONSTERS)) if (MONSTERS[m].tier === 1) got(`m:${m}`);
    for (const [k, it] of Object.entries(ITEMS)) if (it.price > 0) got(`i:${k}`);
    for (const [k, s] of Object.entries(SPELLS)) if (s.lvl <= 2) got(`s:${k}`);
    for (const d of BASE_DEEDS[P.arch] || BASE_DEEDS.warden) got(`d:${d}`);
  }
  for (const c of ownChars(g, P.id)) { for (const s of c.spells) if (SPELLS[s]) got(`s:${s}`); for (const it of c.gear || []) if (ITEMS[it]) got(`i:${it}`); const top = Math.max(stat(c, 'arcana'), 0), tf = Math.max(stat(c, 'faith'), 0); for (const [k, s] of Object.entries(SPELLS)) if (s.lvl <= (s.school === 'arcana' ? top : tf) + 1 && (s.school === 'arcana' ? top : tf) > 0) got(`s:${k}`); }
  for (const f of ownForces(g, P.id)) { for (const k of Object.keys(f.stock)) if (ITEMS[k]) got(`i:${k}`); }
  for (const id of Object.keys(P.seen)) { const f = g.forces[+id]; if (f?.lair) got(`m:${f.lair.monster}`); if (f?.loc?.market) for (const k of Object.keys(f.loc.market)) if (ITEMS[k]) got(`i:${k}`); }
  for (const [d, who] of Object.entries(g.deeds)) if (who.length) got(`d:${d}`);
  if (quiet) return;
  // a rumour: likelier with a lorekeeper in the house
  const lore = Math.max(0, ...ownChars(g, P.id).filter(c => c.state === 'ok').map(c => stat(c, 'lore')));
  if (rnd(g) < clamp(0.3 + lore * 0.07, 0.3, 0.9)) {
    const un = allLore(g).filter(k => !(k in K));
    if (un.length) { const k = pick(g, un); got(k); say(g, P.id, 'tidings', `A rumour reaches you, and your clerks have written it into the almanac: ${loreName(k).replace(/\.$/, '')}.`, 'info'); }
  }
}
/** Notes which regions each house has set foot in. */
export function tread(g: Game) { for (const f of allForces(g)) if (f.pos > 1 && f.type === 'field') g.pos[f.pos].feats[`rg${Math.floor(f.x / RW)}_${Math.floor(f.y / RH)}`] = 1; }
export const regionsSeen = (P: Position) => Object.keys(P.feats).filter(k => k.startsWith('rg')).length;
void FREE;
