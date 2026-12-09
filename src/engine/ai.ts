import type { Game, Order, Position, Force, Character } from './types';
import { FREE } from './types';
import { TROOPS, DEEDS, GUILDS } from './data';
import { allForces, charsIn, soldiers, stat, forceStr, defStr, friendly, hostile, ownForces, ownLocs, ownChars, prov, dist, findPath, moveCost, maxMP, DIRS, locAt, siteAt, commander, troopStr } from './util';
import { defaultAlloc } from './worldgen';
import { eligible } from './deeds';
import { stewardOf } from './turn';
import { deedLimit } from './util';
import { POS_DEEDS } from './deeds';

/** How much of a route a force can cover this month. */
export function trimPath(g: Game, f: Force, path: string, mult = 1): string {
  let mp = maxMP(g, f) * mult, x = f.x, y = f.y, out = '';
  for (const ch of path) {
    const k = +ch - 1, nx = x + DIRS[k][0], ny = y + DIRS[k][1];
    const c = moveCost(g, x, y, nx, ny);
    if (c > mp) break;
    mp -= c; x = nx; y = ny; out += ch;
  }
  return out;
}

export function aiOrders(g: Game, P: Position): Order[] {
  if (P.arch === 'hero') return heroOrders(g, P);
  const out: Order[] = []; let uid = 1;
  const O = (code: string, who: number, p: Record<string, any> = {}) => { out.push({ uid: uid++, code, who, p }); };
  const locs = ownLocs(g, P.id), fields = ownForces(g, P.id).filter(f => f.type === 'field');
  const home = g.forces[P.home] && g.forces[P.home].pos === P.id ? g.forces[P.home] : locs[0];
  const ashen = P.persona === 'ashen';
  const busy = new Set<number>();
  const act = (c: Character, code: string, p: Record<string, any> = {}) => { O(code, c.id, p); busy.add(c.id); };

  // deeds first: they are a race
  for (const c of ownChars(g, P.id)) if (c.state === 'ok') {
    const d = DEEDS.find(d => (g.deeds[d.id] || []).length < deedLimit(g, d) && !(g.deeds[d.id] || []).includes(c.id) && eligible(g, c, d.id) && !((g.deeds[d.id] || []).some(id => g.chars[id]?.pos === P.id) && POS_DEEDS.includes(d.id)));
    if (d) O('C17', c.id, { deed: d.id });
  }

  const total = ownForces(g, P.id).reduce((s, f) => s + soldiers(f), 0);
  const wantArmy = Math.min(locs.reduce((s, L) => s + L.loc!.pop, 0) * (ashen ? 0.2 : 0.11), 250 + (g.world ? Math.min(g.turn, 30) : g.turn) * 40);

  for (const L of locs) {
    const loc = L.loc!, p = prov(g, L.x, L.y);
    const hereF = fields.filter(f => f.x === L.x && f.y === L.y);
    const mouths = soldiers(L) + hereF.reduce((s, f) => s + soldiers(f), 0);
    const alloc = defaultAlloc(loc.pop, p, mouths + ((L.stock.food || 0) < loc.pop * 2.5 ? loc.pop * 0.2 : 0));
    if (JSON.stringify(alloc) !== JSON.stringify(loc.alloc)) O('P1', L.id, { alloc });
    O('P2', L.id, { smith: ['spears', 'swords', 'bows'][g.turn % 3], armour: g.turn % 2 ? 'mail' : 'shields', wares: 'crowns' });
    if (!loc.works.length && !ashen) {
      if (loc.walls < (L === home ? 4 : 2) && (L.stock.stone || 0) >= 60 * (loc.walls + 1)) O('E1', L.id);
      else if (P.crowns > 700 && loc.guilds.length < 2) { const want = (P.persona === 'conqueror' ? ['hall', 'shrine'] : P.persona === 'company' ? ['lodge', 'rangers'] : ['counting', 'shrine', 'college']).find(k => !loc.guilds.some(x => x.kind === k)); if (want && (L.stock.timber || 0) >= 60 && (L.stock.stone || 0) >= 40) O('E2', L.id, { kind: want }); }
    }
    if (loc.market && !loc.siege && !ashen) for (const k of ['timber', 'stone', 'iron']) if ((L.stock[k] || 0) > 320) { O('K2', L.id, { good: k, n: Math.min(150, (L.stock[k] || 0) - 250) }); break; }
    const cs = [...charsIn(g, L.id), ...hereF.flatMap(f => charsIn(g, f.id))].filter(c => c.pos === P.id);
    const inLoc = charsIn(g, L.id).filter(c => c.pos === P.id);
    if (!stewardOf(g, L) && inLoc.length) { const s = inLoc.slice().sort((a, b) => stat(b, 'steward') - stat(a, 'steward'))[0]; O('B2', s.id); }
    // muster
    const host = hereF.slice().sort((a, b) => soldiers(b) - soldiers(a))[0];
    const trainers = cs.slice().sort((a, b) => stat(b, 'tac') - stat(a, 'tac'));
    const pickKind = () => ashen ? 'raiders' : ['knights', 'swordsmen', 'riders', 'wardens', 'spearmen', 'archers', 'militia'].find(k => { const T = TROOPS[k]; return (!T.needs || loc.guilds.some(x => x.kind === T.needs)) && Object.entries(T.gear).every(([gk, q]) => (L.stock[gk] || 0) >= 30 * q); })!;
    if (loc.pop > 500 && P.crowns > 150 && (P.income > 30 || P.crowns > 1200 || g.turn < 3) && trainers.length) {
      const needGar = soldiers(L) < 50 + loc.pop * 0.02;
      if (needGar) act(trainers[trainers.length > 1 ? 1 : 0], 'C2', { kind: ashen ? 'raiders' : (L.stock.spears || 0) >= 30 && (L.stock.shields || 0) >= 30 ? 'spearmen' : 'militia', n: 60, into: L.id });
      if (total < wantArmy && loc.pop > 700 && !busy.has(trainers[0].id)) act(trainers[0], 'C2', { kind: pickKind(), n: 0, into: host ? host.id : L.id });
      if (total < wantArmy * 0.7 && loc.pop > 1500 && trainers.length > 2 && !busy.has(trainers[2].id) && P.crowns > 600) act(trainers[2], 'C2', { kind: pickKind(), n: 0, into: host ? host.id : L.id });
    }
    if (host) { const extra = L.slots.map((t, i) => ({ t, i })).filter(x => x.t && x.i > 0 && x.t.kind !== 'militia'); if (extra.length && soldiers(L) - extra[0].t!.n >= 40) O('B4', L.id, { slot: extra[0].i + 1, to: host.id, n: 0 }); }
    for (const c of inLoc) {
      if (busy.has(c.id)) continue;
      const shrine = loc.guilds.some(x => x.kind === 'shrine');
      if (c.wounds > 40) act(c, 'C18');
      else if (stat(c, 'faith') > 0 && shrine && c.favour < stat(c, 'faith') * 2) act(c, 'C5');
      else if (loc.steward === c.id && P.crowns > 350 && loc.prosperity < 90) act(c, 'C4');
      else { const best = (['cmb', 'tac', 'inf', 'steward', 'arcana', 'faith', 'shadow', 'wood', 'commerce', 'engineer', 'lore'] as string[]).sort((a, b) => stat(c, b) - stat(c, a))[0]; act(c, 'C1', { what: best }); }
    }
  }

  // forces in the field
  const homeXY = home ? [home.x, home.y] : null;
  for (const F of fields) {
    const sol = soldiers(F), str = forceStr(g, F), cmd = commander(g, F);
    const hurt = charsIn(g, F.id).some(c => c.wounds > 50);
    const atHome = !!home && F.x === home.x && F.y === home.y;
    const hereLoc = locAt(g, F.x, F.y);
    if (hereLoc && hereLoc.pos === P.id && sol && (F.stock.food || 0) < sol * 3 && (hereLoc.stock.food || 0) > hereLoc.loc!.pop * 1.5) O('B5', hereLoc.id, { to: F.id, good: 'food', n: sol * 4 });
    let best: { t: Force; score: number; kind: string } | null = null;
    const consider = (t: Force, score: number, kind: string) => { if (!best || score > best.score) best = { t, score, kind }; };
    const party = sol === 0;
    if (party) {
      if (P.persona === 'company' && !hurt) for (const t of allForces(g)) if (t.type === 'lair' && (!homeXY || dist(t.x, t.y, homeXY[0], homeXY[1]) <= 12)) {
        const ls = t.slots[0] ? troopStr(t.slots[0]) * Math.sqrt(TROOPS[t.slots[0].kind].hp) : 0;
        if (t.lair!.tier <= (str > 800 ? 3 : 2) && str > ls * 1.3) consider(t, (t.lair!.tier + 1) / (3 + dist(F.x, F.y, t.x, t.y)), 'lair');
      }
    } else {
      for (const t of allForces(g)) {
        if (t.pos === P.id || friendly(g, P.id, t.pos)) continue;
        const d = dist(F.x, F.y, t.x, t.y);
        if (t.type === 'location') {
          if (!(t.pos === FREE || hostile(g, P.id, t.pos))) continue;
          if (ashen && g.world ? d > 16 : homeXY && dist(t.x, t.y, homeXY[0], homeXY[1]) > (ashen ? 40 : 15)) continue;
          if (t.pos === FREE && g.turn < (P.persona === 'conqueror' ? 3 : 6) && !ashen) continue;
          const val = (t.loc!.pop / 1000 + (t.loc!.seat ? 8 : 0) + 1.5) / (3 + d);
          if (str > defStr(g, t) * (ashen ? 1.1 : 1.3) + 80) consider(t, val, 'loc');
          else if ((t.loc!.seat || t.loc!.walls >= 3) && sol >= 150 && str > defStr(g, t) * 0.45) consider(t, val * 0.7, 'siege');
        } else if (t.type === 'field' && hostile(g, P.id, t.pos) && soldiers(t) > 0 && (d <= 3 || (homeXY && dist(t.x, t.y, homeXY[0], homeXY[1]) <= 4)) && forceStr(g, t) < str * 0.8) consider(t, 6 / (2 + d), 'force');
      }
    }
    const B = best as { t: Force; score: number; kind: string } | null;
    const weak = !party && sol < (ashen ? 30 : 50);
    if (!B || weak || (party && hurt)) {
      if (home && !atHome) { const pth = findPath(g, F.x, F.y, home.x, home.y); if (pth) O('V1', F.id, { path: trimPath(g, F, pth.path), mode: 'march' }); }
      else if (sol) { O('M7', F.id); if (cmd && !busy.has(cmd.id)) { const i = F.slots.map((t, i) => ({ t, i })).filter(x => x.t).sort((a, b) => a.t!.lvl - b.t!.lvl)[0]; if (i) act(cmd, 'C3', { force: F.id, slot: i.i + 1 }); } }
      else for (const c of charsIn(g, F.id)) if (!busy.has(c.id)) act(c, c.wounds > 20 ? 'C18' : 'C1', { what: 'cmb' });
      continue;
    }
    const mil = () => {
      if (B.kind === 'lair') O('M4', F.id, { target: B.t.id });
      else if (B.kind === 'siege') O('M9', F.id, { target: B.t.id });
      else if (B.kind === 'force') O('M3', F.id, { target: B.t.id });
      else if (ashen && F.id % 2 === 1) O('M2', F.id, { target: B.t.id });
      else { const occ = F.slots.map((t, i) => ({ t, i })).filter(x => x.t).sort((a, b) => a.t!.n - b.t!.n); O('M1', F.id, { target: B.t.id, garrison: occ.length > 1 ? occ[0].i + 1 : 0 }); }
    };
    if (B.t.x === F.x && B.t.y === F.y) { if (sol && (F.stock.food || 0) < sol && B.kind === 'siege') O('M8', F.id); else mil(); continue; }
    const pth = findPath(g, F.x, F.y, B.t.x, B.t.y);
    if (!pth) continue;
    const part = trimPath(g, F, pth.path);
    if (sol && (F.stock.food || 0) < sol && !(hereLoc && hereLoc.pos === P.id)) { O('M8', F.id, { when: 'pre' }); }
    O('V1', F.id, { path: part, mode: 'march' });
    if (part.length === pth.path.length && !(sol && (F.stock.food || 0) < sol && !(hereLoc && hereLoc.pos === P.id))) mil();
  }
  void GUILDS; void siteAt;
  return out;
}

/** A band without a hall: heal, take bounties, clear what it can, and hire out between. */
function heroOrders(g: Game, P: Position): Order[] {
  const out: Order[] = []; let uid = 1;
  const O = (code: string, who: number, p: Record<string, any> = {}) => { out.push({ uid: uid++, code, who, p }); };
  const cs = ownChars(g, P.id).filter(c => c.state === 'ok');
  const fields = ownForces(g, P.id).filter(f => f.type === 'field');
  const F = fields.slice().sort((a, b) => charsIn(g, b.id).length - charsIn(g, a.id).length)[0];
  if (!F) return out;
  for (const c of cs) {
    const d = DEEDS.find(d => (g.deeds[d.id] || []).length < deedLimit(g, d) && !(g.deeds[d.id] || []).includes(c.id) && eligible(g, c, d.id) && !((g.deeds[d.id] || []).some(id => g.chars[id]?.pos === P.id) && POS_DEEDS.includes(d.id)));
    if (d) O('C17', c.id, { deed: d.id });
  }
  const band = charsIn(g, F.id).filter(c => c.pos === P.id && c.state === 'ok');
  const hurt = band.some(c => c.wounds > 45), str = forceStr(g, F), here = locAt(g, F.x, F.y);
  const inn = allForces(g).filter(f => f.type === 'location' && !hostile(g, P.id, f.pos) && f.pos !== P.id).sort((a, b) => dist(a.x, a.y, F.x, F.y) - dist(b.x, b.y, F.x, F.y))[0];
  const go = (t: Force) => { const pth = findPath(g, F.x, F.y, t.x, t.y); if (!pth) return false; const part = trimPath(g, F, pth.path); O('V1', F.id, { path: part, mode: 'march' }); return part.length === pth.path.length; };
  if (hurt) { for (const c of band) if (c.wounds > 15) O('C18', c.id); if (here && here.pos !== P.id && !hostile(g, P.id, here.pos)) O('M12', F.id); else if (inn) go(inn); return out; }
  const can = (t: Force) => { const ls = t.slots[0] ? troopStr(t.slots[0]) * Math.sqrt(TROOPS[t.slots[0].kind].hp) : 0; return t.lair!.tier <= (str > 800 ? 3 : 2) && str > ls * 1.3; };
  let target = P.quest ? g.forces[P.quest.lair] : undefined;
  if (target && !can(target)) target = undefined;
  if (!target) target = allForces(g).filter(t => t.type === 'lair' && dist(t.x, t.y, F.x, F.y) <= 12 && can(t)).sort((a, b) => dist(a.x, a.y, F.x, F.y) - dist(b.x, b.y, F.x, F.y))[0];
  if (here && !P.quest && band[0] && !hostile(g, P.id, here.pos)) O('C22', band[0].id, { when: 'pre' });
  if (target) { if (target.x === F.x && target.y === F.y) O('M4', F.id, { target: target.id }); else if (go(target)) O('M4', F.id, { target: target.id }); }
  else if (here && here.pos !== P.id && !hostile(g, P.id, here.pos)) { O('M12', F.id); for (const c of band.slice(1)) O('C1', c.id, { what: 'cmb' }); }
  else if (inn) go(inn);
  return out;
}
