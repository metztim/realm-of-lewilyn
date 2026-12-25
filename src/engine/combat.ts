import type { Game, Force, Character, Troop, Entry, Terrain } from './types';
import { TROOPS, RACES, TERRAIN, SPELLS } from './data';
import { rnd, charsIn, commander, stat, charStr, tough, troopCF, clamp, fname } from './util';

interface Unit { side: Side; idx: number; line: number; t: Troop | null; c: Character | null; out: boolean; routed: boolean; frac: number; roundStart: number; killed: number }
interface Side { f: Force; units: Unit[]; mult: number; dfMult: number; s0: number; lost: number; n0: number; atk: boolean; cmd?: Character; casters: Character[]; state: '' | 'retreat' | 'broken' }

export interface BattleOpts { kind: 'field' | 'assault' | 'lair'; walls?: number; surprise?: boolean; place: string; terrain: Terrain }
export interface BattleResult { atkWon: boolean; rounds: number; entries: Entry[]; aLoss: number; dLoss: number; aChars: Character[]; dChars: Character[]; dead: Character[] }

function build(g: Game, f: Force, atk: boolean): Side {
  const cs = charsIn(g, f.id);
  const s: Side = { f, units: [], mult: 1, dfMult: 1, s0: 0, lost: 0, n0: 0, atk, cmd: commander(g, f), casters: [], state: '' };
  const hasTroops = f.slots.some(t => t && t.n > 0);
  for (let i = 0; i < 8; i++) {
    const t = f.slots[i] && f.slots[i]!.n > 0 ? f.slots[i] : null;
    const c = cs.find(c => c.slot === i + 1) || null;
    if (t || c) s.units.push({ side: s, idx: i, line: i < 5 ? i : -1, t, c, out: false, routed: false, frac: 0, roundStart: 0, killed: 0 });
  }
  if (!hasTroops) { // a party: everyone fights, assigned or not
    const freeIdx = [0, 1, 2, 3, 4, 5, 6, 7].filter(i => !s.units.some(u => u.idx === i));
    for (const c of cs) if (!s.units.some(u => u.c === c) && freeIdx.length && c.wounds < 60) { const i = freeIdx.shift()!; s.units.push({ side: s, idx: i, line: i < 5 ? i : -1, t: null, c, out: false, routed: false, frac: 0, roundStart: 0, killed: 0 }); }
  }
  s.units.sort((a, b) => a.idx - b.idx);
  if (!s.units.some(u => u.line >= 0)) s.units.forEach((u, i) => (u.line = i < 5 ? i : -1));
  s.mult = (1 + (s.cmd ? stat(s.cmd, 'tac') : 0) * 0.02) * (f.mode === 'forced' ? 0.6 : 1);
  s.casters = cs.filter(c => c.battleSpell && c.spells.includes(c.battleSpell) && (s.units.some(u => u.c === c) || c.slot === 9));
  s.n0 = s.units.reduce((a, u) => a + (u.t ? u.t.n : 0), 0);
  return s;
}

const active = (s: Side) => s.units.filter(u => !u.out);
const front = (s: Side) => s.units.filter(u => !u.out && u.line >= 0);
function uStr(u: Unit, terr: Terrain): number {
  let v = 0;
  if (u.t && u.t.n > 0) v += u.t.n * troopCF(u.t) * (u.t.morale / 100) * (RACES[u.t.race].home.includes(terr) ? 1.15 : 1) * (u.c ? 1 + stat(u.c, 'tac') * 0.02 : 1);
  if (u.c) v += charStr(u.c);
  return v * u.side.mult;
}
const uDF = (t: Troop) => (TROOPS[t.kind].df + RACES[t.race].df + t.lvl * 0.4) * TROOPS[t.kind].hp;
const uName = (u: Unit) => u.t && u.t.n > 0 ? `${TROOPS[u.t.kind].name.toLowerCase()} in slot ${u.idx + 1}` : u.c ? u.c.name : `slot ${u.idx + 1}`;

function hit(u: Unit, H: number, notes: string[]) {
  H /= u.side.dfMult;
  let share = H;
  if (u.t && u.t.n > 0) {
    const k = H / uDF(u.t) + u.frac, whole = Math.min(u.t.n, Math.floor(k));
    u.frac = k - Math.floor(k);
    share = u.t.n >= 20 ? 0 : H * 0.25;
    u.t.n -= whole; u.killed += whole; u.side.lost += whole;
  }
  if (u.c && share > 0 && u.c.state === 'ok') {
    const before = u.c.wounds;
    u.c.wounds = Math.min(100, u.c.wounds + (share / tough(u.c)) * 1.5);
    if (before < 50 && u.c.wounds >= 50 && u.c.wounds < 100) notes.push(`${u.c.name} is badly wounded.`);
  }
}

function pickTarget(u: Unit, enemy: Side): { main: Unit; second?: Unit; flank: boolean } | null {
  const fr = front(enemy);
  if (!fr.length) return null;
  const ref = u.line >= 0 ? u.line : 2;
  let main = fr[0];
  for (const e of fr) if (Math.abs(e.line - ref) < Math.abs(main.line - ref)) main = e;
  const second = fr.find(e => e !== main && Math.abs(e.line - main.line) === 1);
  return { main, second, flank: u.line >= 0 && main.line !== u.line };
}

function largest(s: Side): Unit | undefined {
  return active(s).filter(u => u.t && u.t.n > 0).sort((a, b) => b.t!.n * TROOPS[b.t!.kind].hp - a.t!.n * TROOPS[a.t!.kind].hp)[0] || active(s)[0];
}

export function battle(g: Game, atkF: Force, defF: Force, o: BattleOpts): BattleResult {
  const A = build(g, atkF, true), D = build(g, defF, false);
  const E: Entry[] = [];
  const title = o.kind === 'assault' ? `The storming of ${defF.name}` : o.kind === 'lair' ? `The assault on ${defF.name}` : `The battle at ${o.place}`;
  E.push({ k: 'h', t: title });
  const res: BattleResult = { atkWon: false, rounds: 0, entries: E, aLoss: 0, dLoss: 0, aChars: A.units.filter(u => u.c).map(u => u.c!), dChars: D.units.filter(u => u.c).map(u => u.c!), dead: [] };
  if (A.cmd && !res.aChars.includes(A.cmd)) res.aChars.push(A.cmd);
  if (D.cmd && !res.dChars.includes(D.cmd)) res.dChars.push(D.cmd);
  if (!A.units.length) { E.push({ k: 'p', t: `${fname(atkF)} has no one fit to fight and turns back.` }); return res; }
  if (!D.units.length) { E.push({ k: 'p', t: `${fname(atkF)} finds ${fname(defF)} undefended and takes the field without a blow.` }); res.atkWon = true; return res; }

  const walls = o.kind === 'assault' ? Math.max(0, o.walls || 0) : 0;
  if (o.kind === 'assault') D.dfMult *= 1 + 0.3 * walls;
  else D.dfMult *= 1 + TERRAIN[o.terrain].def / 100;
  const rows: (string | number)[][] = [];
  for (const s of [A, D]) for (const u of s.units) rows.push([s.atk ? 'Attacker' : 'Defender', u.idx + 1 + (u.idx >= 5 ? ' (reserve)' : ''), u.t ? `${u.t.n} ${RACES[u.t.race].name === 'Beast' ? '' : RACES[u.t.race].name + ' '}${TROOPS[u.t.kind].name.toLowerCase()}` : 'no soldiers', u.t ? u.t.lvl : '', u.t ? Math.round(u.t.morale) : '', u.c ? u.c.name : '']);
  const intro: Extract<Entry, { k: 'p' }> = { k: 'p', t: `${fname(atkF)}${A.cmd ? ', commanded by ' + A.cmd.name + ',' : ''} attacks ${fname(defF)}${D.cmd ? ', commanded by ' + D.cmd.name : ''} in the ${TERRAIN[o.terrain].name.toLowerCase()} at ${o.place}.${walls ? ` The defenders stand behind walls of level ${walls}.` : ''}${atkF.mode === 'forced' ? ' The attackers are worn from a forced march.' : ''}` };
  E.push(intro);
  E.push({ k: 'tbl', head: ['Side', 'Slot', 'Troops', 'Level', 'Morale', 'Leader'], rows });
  A.s0 = active(A).reduce((a, u) => a + uStr(u, o.terrain), 0); D.s0 = active(D).reduce((a, u) => a + uStr(u, o.terrain), 0);

  /** How whole each leader still is, in quarters. The report notes it at the start and wherever it changes. */
  const whole = new Map<Unit, number>();
  const hearts = (): [number, number, number][] => {
    const out: [number, number, number][] = [];
    for (const s of [A, D]) for (const u of s.units) {
      if (!u.c && !whole.has(u)) continue;
      const n = u.c && u.c.state === 'ok' && u.c.wounds < 100 ? 4 - Math.floor(u.c.wounds / 25) : 0;
      if (whole.get(u) !== n) { whole.set(u, n); out.push([s.atk ? 0 : 1, u.idx + 1, n]); }
    }
    return out;
  };
  /** Of a few great beasts it is told how much is left in them, in hundredths, for they fall one at a time and slowly. */
  const great = [A, D].filter(s => s.n0 > 0 && s.n0 <= 4 && s.units.every(u => u.t && TROOPS[u.t.kind].monster)).map(s => ({ s, all: s.units.reduce((a, u) => a + u.t!.n * TROOPS[u.t!.kind].hp, 0), kinds: s.units.map(u => TROOPS[u.t!.kind].hp), last: 100 }));
  const vigour = (): [number, number][] => great.flatMap(q => { const n = Math.max(0, Math.round(100 * q.s.units.reduce((a, u, i) => a + (u.t ? Math.max(0, u.t.n - u.frac) * q.kinds[i] : 0), 0) / q.all)); return n === q.last ? [] : [[q.s.atk ? 0 : 1, (q.last = n)] as [number, number]]; });
  const line = (t: string, dice?: [number, number, number][]) => { const h = hearts(), v = vigour(), e: Extract<Entry, { k: 'p' }> = { k: 'p', t }; if (dice?.length) e.dice = dice; if (h.length) e.hearts = h; if (v.length) e.vigour = v; E.push(e); };
  intro.hearts = hearts();

  // --- magic ---
  const notes: string[] = [];
  for (const [s, e] of [[A, D], [D, A]] as [Side, Side][]) {
    if (e.units.some(u => u.t && TROOPS[u.t.kind].dread)) { for (const u of s.units) if (u.t) u.t.morale = Math.max(30, u.t.morale - 6); notes.push(`A cold dread goes before ${e.f.name}.`); }
    for (const c of s.casters) {
      const sp = SPELLS[c.battleSpell]; if (!sp || sp.kind !== 'battle') continue;
      const pool = sp.school === 'arcana' ? 'mana' : 'favour', lv = stat(c, sp.school);
      if (c[pool] < sp.cost || lv < sp.lvl) continue;
      c[pool] -= sp.cost;
      if (c.battleSpell === 'ward') { s.dfMult *= 1.2; notes.push(`${c.name} raises a ward over ${s.f.name}.`); }
      if (c.battleSpell === 'bless') { for (const u of s.units) if (u.t) u.t.morale = Math.min(150, u.t.morale + 8 + lv); notes.push(`${c.name} blesses the host of ${s.f.name}.`); }
      if (c.battleSpell === 'dread') { for (const u of e.units) if (u.t && !TROOPS[u.t.kind].monster) u.t.morale = Math.max(30, u.t.morale - 8 - lv); notes.push(`${c.name} looses a dread upon ${e.f.name}.`); }
      if (c.battleSpell === 'firestorm') { const t = largest(e); if (t) { const b = e.lost, whom = uName(t); hit(t, lv * 30 * e.dfMult * 0.8, notes); notes.push(`${c.name} calls a firestorm on ${t.t ? 'the ' : ''}${whom}${e.lost - b ? `, killing ${e.lost - b}` : ''}.`); } }
      if (c.battleSpell === 'smite') { const t = largest(e); if (t) { const m = t.t && (TROOPS[t.t.kind].monster || t.t.kind === 'wisps'); const b = e.lost, whom = uName(t); hit(t, lv * 40 * (m ? 1 : 0.3) * e.dfMult, notes); notes.push(`${c.name} smites ${t.t ? 'the ' : ''}${whom}${e.lost - b ? `, felling ${e.lost - b}` : ''}.`); } }
    }
  }
  if (notes.length) line('Before the lines meet: ' + notes.join(' '));

  /** What luck a company, or whoever fights alone, has in this round: its die of twenty moves its blows by up to 15 in the hundred either way. The report keeps the numbers, so that the table can roll them again. */
  let dice: [number, number, number][] = [];
  const fortune = (s: Side, u: Unit) => { const luck = rnd(g); dice.push([s.atk ? 0 : 1, u.idx + 1, 1 + Math.floor(luck * 20)]); return 0.85 + luck * 0.3; };

  // --- missiles ---
  const volley = (only?: Side, factor = 1): number[] => {
    const pend: [Unit, number][] = []; const k = [0, 0];
    for (const [s, e] of [[A, D], [D, A]] as [Side, Side][]) {
      if (only && s !== only) continue;
      for (const u of active(s)) {
        if (!u.t || u.t.n <= 0) continue;
        const mis = TROOPS[u.t.kind].mis; if (mis <= 0) continue;
        const tg = pickTarget(u, e); if (!tg) continue;
        let H = u.t.n * (mis + RACES[u.t.race].mis + u.t.lvl * 0.5) * (u.t.morale / 100) * 0.1 * factor * fortune(s, u) * (u.line < 0 ? 0.6 : 1);
        if (s.atk && walls) H *= 0.6;
        pend.push([tg.main, tg.second ? H * 0.8 : H]); if (tg.second) pend.push([tg.second, H * 0.2]);
      }
    }
    const before = [A.lost, D.lost];
    for (const [u, H] of pend) hit(u, H, notes);
    k[0] = A.lost - before[0]; k[1] = D.lost - before[1];
    return k;
  };
  if (o.surprise) { const k = volley(A); line(`Surprise! ${atkF.name} strikes before ${defF.name} can form up${k[1] ? `, and a first volley fells ${k[1]}` : ''}.`); }
  if ([A, D].some(s => s.units.some(u => u.t && TROOPS[u.t.kind].mis > 0))) {
    dice = []; const k = volley();
    if (k[0] || k[1]) line(`The missile exchange: ${atkF.name} loses ${k[0]}, ${defF.name} loses ${k[1]}.`, dice);
  }

  // --- melee rounds ---
  let r = 0;
  const sideCheck = (s: Side): boolean => {
    const act = active(s);
    if (!act.length) { s.state = 'broken'; return true; }
    const cur = act.reduce((a, u) => a + uStr(u, o.terrain), 0);
    if (s.f.retreat < 100 && 1 - cur / Math.max(1, s.s0) >= s.f.retreat / 100) { s.state = 'retreat'; return true; }
    return false;
  };
  for (r = 1; r <= 10; r++) {
    const ev: string[] = []; dice = [];
    for (const s of [A, D]) { // reserves fill gaps
      const res = active(s).filter(u => u.line < 0);
      const taken = new Set(front(s).map(u => u.line));
      for (const u of res) { const gap = [2, 1, 3, 0, 4].find(l => !taken.has(l) && (taken.size === 0 || s.units.some(x => x.out && x.line === l))); if (gap !== undefined) { u.line = gap; taken.add(gap); ev.push(`The reserve (${uName(u)}) of ${s.f.name} moves up into the line.`); } }
    }
    if (!front(A).length || !front(D).length) { sideCheck(A) || sideCheck(D); if (!A.state && !D.state) (front(A).length ? D : A).state = 'broken'; break; }
    const pend: [Unit, number][] = [];
    for (const [s, e] of [[A, D], [D, A]] as [Side, Side][]) for (const u of front(s)) {
      u.roundStart = u.t ? u.t.n : 0; u.killed = 0;
      const tg = pickTarget(u, e); if (!tg) continue;
      let S = uStr(u, o.terrain) * fortune(s, u);
      if (r === 1 && u.t) { const chg = TROOPS[u.t.kind].chg; const braced = tg.main.t && TROOPS[tg.main.t.kind].braced; if (chg && !(walls && s.atk) && !(braced && chg >= 40)) S *= 1 + chg / 100; }
      if (r === 1 && o.surprise && s.atk) S *= 1.25;
      if (tg.flank) S *= 1.25;
      const H = S * 0.1;
      pend.push([tg.main, tg.second ? H * 0.8 : H]); if (tg.second) pend.push([tg.second, H * 0.2]);
    }
    const b = [A.lost, D.lost];
    for (const [u, H] of pend) hit(u, H, ev);
    const thrown = dice; dice = []; if (r > 1) volley(undefined, 0.4);
    // morale and routs
    for (const s of [A, D]) for (const u of front(s)) {
      if (u.t) {
        if (u.t.n <= 0) { if (!u.c || u.c.wounds >= 60) u.out = true; ev.push(`The ${TROOPS[u.t.kind].name.toLowerCase()} in slot ${u.idx + 1} of ${s.f.name} are destroyed.`); u.t = null; }
        else if (u.roundStart > 0 && u.killed > 0 && !TROOPS[u.t.kind].monster) {
          u.t.morale = Math.max(20, u.t.morale - (u.killed / u.roundStart) * 80);
          if (u.t.morale < 30 + rnd(g) * 25) { u.out = true; u.routed = true; ev.push(`The ${uName(u)} of ${s.f.name} break and run.`); }
        }
      }
      if (u.c && !u.out && (!u.t || u.t.n <= 0) && u.c.wounds >= 60) { u.out = true; if (u.c.wounds < 100) ev.push(`${u.c.name} withdraws, bleeding.`); }
      if (u.c && u.c.wounds >= 100 && u.c.state === 'ok') { u.c.state = 'dead'; u.c.slot = 0; res.dead.push(u.c); ev.push(`${u.c.name} falls and does not rise.`); if (!u.t) u.out = true; u.c = null; }
    }
    line(`Round ${r}${r === 1 ? ' (the charge)' : ''}: ${atkF.name} loses ${A.lost - b[0]}, ${defF.name} loses ${D.lost - b[1]}. ${ev.join(' ')}`, thrown);
    if (sideCheck(A) || sideCheck(D)) break;
  }
  res.rounds = Math.min(r, 10);
  const loser = A.state ? A : D.state ? D : A, winner = loser === A ? D : A;
  res.atkWon = winner === A;
  if (!A.state && !D.state) E.push({ k: 'p', t: `After ten rounds neither side has given way. ${atkF.name} is repulsed and ${defF.name} holds the field.` });
  else if (loser.state === 'retreat') E.push({ k: 'p', t: `${loser.f.name} has taken the losses its orders allow and withdraws in good order. ${winner.f.name} holds the field.` });
  else {
    for (const u of loser.units) if (u.routed && u.t) { const x = Math.round(u.t.n * 0.15); u.t.n -= x; loser.lost += x; }
    E.push({ k: 'p', t: `${loser.f.name} is broken and cut down in the pursuit. ${winner.f.name} holds the field.` });
  }
  // aftermath
  for (const s of [A, D]) {
    for (let i = 0; i < 8; i++) { const t = s.f.slots[i]; if (t && t.n <= 0) s.f.slots[i] = null; }
    for (const t of s.f.slots) if (t && !TROOPS[t.kind].monster) {
      t.morale = clamp(Math.max(t.morale, 45) + (s === winner ? 8 : -6), 30, 140);
      t.xp += 35; if (t.xp >= 100 && t.lvl < 10) { t.lvl++; t.xp -= 100; }
    }
  }
  res.aLoss = A.lost; res.dLoss = D.lost;
  E.push({ k: 'tbl', head: ['', 'Began with', 'Lost', 'Remaining'], rows: [[atkF.name, A.n0, A.lost, Math.max(0, A.n0 - A.lost)], [defF.name, D.n0, D.lost, Math.max(0, D.n0 - D.lost)]] });
  res.aChars = res.aChars.filter(c => c.state === 'ok'); res.dChars = res.dChars.filter(c => c.state === 'ok');
  return res;
}
