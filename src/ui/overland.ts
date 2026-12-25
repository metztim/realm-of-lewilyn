// What is laid over the relief: the names of countries and places, hosts and beasts on their bases, the marches that
// are ordered, what is told of far places, and the month played back. It is drawn flat, on a sheet of its own, and only
// when something on it has changed: the sea and the clouds beneath it move without it.
import {
  FACTIONS, MONSTERS, RW, RH, fmt, hostile, friendly, ownForces, soldiers, trimPath, charsIn,
  type Ev, type Force, type Game, type Position, type Rumour, type Seen,
} from '../engine';
import { sponsorForce, walk, type UI } from './ctx';
import { armsFor } from './art';
import { BEAT_MS, MARCH_MS, along, beats, crossed } from './playback';
import { BLOOD, GOLD, INK, LEAFY, SKIN, handRing, roundel, setMini, setTag, tagWidth, type Mini, type Tag } from './minis';
import { bowed } from './chart';
import { cutOf, figure, heroOf } from './troops';
import { sightOf, sightImage } from './word';
import type { Relief, ReliefInput, ReliefSite } from './relief';

const SERIF = 'Texturina, Georgia, serif', SANS = '"Alegreya Sans", "Trebuchet MS", system-ui, sans-serif', GOTH = '600 $px "Grenze Gotisch", Texturina, Georgia, serif';
const TOP: Record<string, number> = { hamlet: 0.08, village: 0.13, town: 0.21, castle: 0.3, city: 0.27 };
const MAJOR: Record<string, boolean> = { town: true, castle: true, city: true };
const REACH: Record<string, number> = { city: 2.9, town: 2.6, castle: 2.6, village: 1.9, hamlet: 1.5 };
export const isDark = () => document.documentElement.dataset.theme === 'dark';
export const clampN = (a: number, b: number, v: number) => Math.max(a, Math.min(b, v));
const facColor = (g: Game, pos: number) => FACTIONS[g.pos[pos]?.faction ?? 0]?.color || '#8a8577';

/** What the map shows for the force it takes commands for: this month's reach, and the route being dragged out. */
export interface Aim { fid: number; reach: Map<number, number> | null; ghost: { x: number; y: number; path: string } | null }
/** Something on the overlay that can be pressed. */
export interface Hit { k: 'word' | 'host'; id: number; x: number; y: number; r: number }
export interface Holding { x: number; y: number; kind: string; name: string; pos: number; mine: boolean; seat: boolean; stale: boolean; lair: boolean; ruin: boolean; beast?: string; size?: number }

/** Every holding and lair the house keeps or has seen, one to a province. */
function holdings(g: Game, P: Position): Holding[] {
  const out: Holding[] = [], at = new Set<number>();
  const add = (h: Holding) => { const k = h.y * g.w + h.x; if (!at.has(k)) { at.add(k); out.push(h); } };
  for (const f of ownForces(g, P.id)) if (f.type === 'location') add({ x: f.x, y: f.y, kind: f.loc!.kind, name: f.name, pos: f.pos, mine: true, seat: f.loc!.seat, stale: false, lair: false, ruin: false });
  for (const [id, sn] of Object.entries(P.seen) as [string, Seen][]) {
    if (sn.type === 'field') continue;
    const f = g.forces[+id];
    add({ x: sn.x, y: sn.y, kind: f?.loc?.kind || sn.kind.toLowerCase(), name: sn.name, pos: sn.pos, mine: false, seat: !!f?.loc?.seat, stale: sn.turn < g.turn - 1, lair: sn.type === 'lair', ruin: !!f?.lair?.ruin, beast: f?.lair && !f.lair.ruin ? MONSTERS[f.lair.monster]?.troop : undefined, size: sn.size });
  }
  return out;
}
/** The world as the relief wants it: only what the house has mapped, where that lies, and whose country it is. */
export function worldOf(g: Game, P: Position): { key: string; inp: ReliefInput; box: number[]; sites: Holding[] } {
  let seen = 0, ax = g.w, ay = g.h, bx = -1, by = -1;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (P.explored[y * g.w + x]) { seen++; ax = Math.min(ax, x); bx = Math.max(bx, x); ay = Math.min(ay, y); by = Math.max(by, y); }
  if (bx < 0) { ax = ay = 0; bx = g.w - 1; by = g.h - 1; }
  const sites = holdings(g, P), vis = P.vis;
  const cell = (x: number, y: number) => { const i = y * g.w + x; if (!P.explored[i]) return null; const p = g.map[i]; return { t: p.t, river: !!p.river, road: !!p.road, vis: !vis || !!vis[i] }; };
  const rs: ReliefSite[] = sites.map(h => ({ x: h.x, y: h.y, kind: h.kind, mine: h.mine, color: facColor(g, h.pos), lair: h.lair, ruin: h.ruin }));
  // a province belongs to whoever holds the nearest place, as far as that place's arm is long
  const held = sites.filter(h => !h.lair && (h.pos > 0 || h.mine));
  const owner = (x: number, y: number) => { let best = 1, who: Holding | null = null; for (const h of held) { const d = Math.hypot(h.x - x, h.y - y) / (REACH[h.kind] ?? 1.5); if (d < best) { best = d; who = h; } } return who && g.map[y * g.w + x].t !== 'water' ? facColor(g, who.pos) : null; };
  const key = `${g.name}|${g.seed}|${g.w}x${g.h}|${P.id}|${g.turn}|${seen}|${rs.map(r => `${r.x},${r.y},${r.kind},${+r.mine},${r.color}`).join(';')}`;
  return { key, inp: { w: g.w, h: g.h, seed: g.seed, cell, sites: rs, owner }, box: [ax, ay, bx + 1, by + 1], sites };
}

/** What a force is known by: the kind of soldier it has most of, or the miniature of whoever leads a band without soldiers. */
export function figureFor(g: Game, f: Force): string {
  const top = f.slots.filter(t => t && t.n > 0).sort((a, b) => b!.n - a!.n)[0]; return top ? top.kind : bandOf(g, f)[0];
}
/** Those who go alone, as miniatures: their leader first, and no more than three. */
function bandOf(g: Game, f: Force): string[] {
  const own = charsIn(g, f.id).sort((a, b) => +b.main - +a.main || +(b.slot === 9) - +(a.slot === 9) || a.id - b.id).slice(0, 3).map(c => heroOf(g, c)); return own.length ? own : ['mini-sword-f'];
}
const manyOf = (n: number) => (n < 80 ? 1 : n < 350 ? 3 : 5);
/** Which of the things told lately are still worth a mark on the chart. */
export const onChart = (g: Game, P: Position): Rumour[] => (P.rumours || []).filter(r => r.state !== 'false' && r.heard >= g.turn - 6 && !(r.state && P.vis?.[r.y * g.w + r.x])).sort((a, b) => a.heard - b.heard || a.trust - b.trust);

/** Draws all of it, and says what can be pressed and where it stands. */
export function drawOver(c: CanvasRenderingContext2D, R: Relief, ui: UI, sites: Holding[], W: number, H: number, s: number, playT: number | null, night: boolean, dpr: number, aim: Aim | null = null, word: number | null = null): Hit[] {
  const { g, P } = ui, small = W < 520, ph = small ? 19 : 22, fs = small ? 11 : 12.5, hits: Hit[] = [];
  const halo = night ? 'rgba(22,11,4,.72)' : 'rgba(250,238,208,.85)', plain = night ? '#f6e6c0' : '#2c180a';
  const at = (x: number, y: number, lift = 0) => R.project(x + 0.5, R.heightAt(x + 0.5, y + 0.5) + lift, y + 0.5);
  const inView = (q: number[]) => q[2] > 0 && q[0] > -90 && q[0] < W + 90 && q[1] > -30 && q[1] < H + 90;
  const font = `600 ${fs}px ${SERIF}`, flat = Math.max(0.35, Math.sin(R.pitch())); c.font = font;
  const cap = c.measureText('H').actualBoundingBoxAscent;
  c.lineJoin = 'round'; c.lineCap = 'butt';
  // a line laid over the land from province to province, following the ground between them
  const trail = (pts: number[][]) => {
    c.beginPath(); let pen = false;
    const to = (x: number, y: number) => { const q = at(x, y, 0.035); if (q[2] <= 0) { pen = false; return; } if (pen) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); pen = true; };
    pts.forEach((p, i) => { if (!i) { to(p[0], p[1]); return; } const a = pts[i - 1]; for (let k = 1; k <= 4; k++) to(a[0] + (p[0] - a[0]) * k / 4, a[1] + (p[1] - a[1]) * k / 4); });
  };
  /** A circle lying on the ground. */
  const ring = (x: number, y: number, r: number) => { c.beginPath(); for (let i = 0; i <= 56; i++) { const a = i / 56 * 6.2832, q = R.project(x + Math.cos(a) * r, R.heightAt(x + Math.cos(a) * r, y + Math.sin(a) * r) + 0.02, y + Math.sin(a) * r); if (q[2] > 0) i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); } c.closePath(); };
  const taken: number[][] = [];
  const room = (r: number[]) => !taken.some(t => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1]);
  const tag = (px: number, py: number, o: Omit<Tag, 'night' | 'h'> & { h?: number }, force = false) => {
    const t: Tag = { ...o, night, h: o.h ?? ph }, w = tagWidth(c, t), r = [px - w / 2 - 2, py - t.stem - t.h - 2, px + w / 2 + 2, py - t.stem + 3];
    if (!force && !room(r)) return false;
    taken.push(r); setTag(c, px, py, t, cap); return true;
  };

  // the names of the countries the house knows, written large across them
  if (g.world && s <= 44) for (const Rg of g.world.regions) {
    let n = 0, sx = 0, sy = 0; for (let y = Rg.ry * RH; y < (Rg.ry + 1) * RH; y += 2) for (let x = Rg.rx * RW; x < (Rg.rx + 1) * RW; x += 2) if (P.explored[y * g.w + x]) { n++; sx += x; sy += y; }
    if (n < 8) continue;
    const q = R.project(sx / n + 0.5, 0.1, sy / n + 0.5); if (q[2] <= 0 || q[0] < -400 || q[0] > W + 400 || q[1] < -100 || q[1] > H + 100) continue;
    const u = R.unit(q[2]), size = clampN(13, 40, u * 1.15);
    bowed(c, Rg.name, q[0], q[1], size, size * 0.26, size * 0.28, night ? 'rgba(52,28,10,.72)' : 'rgba(44,22,8,.68)', GOTH, size * 0.1, night ? 'rgba(236,206,150,.3)' : 'rgba(250,238,208,.4)');
  }
  c.font = font;

  const tale = ui.onChart, run = ui.playing || tale, playing = playT !== null && run ? run.evs : null, walked = new Set((playing || []).filter(e => e.k === 'march').map(e => (e as Extract<Ev, { k: 'march' }>).name));
  if (!playing) {
    // the force under command: how far it can go this month, a ring about it, and the route being dragged out
    const af = aim ? g.forces[aim.fid] : undefined;
    if (aim && af) {
      if (aim.reach) for (const [k] of aim.reach) {
        const x = k % g.w, y = Math.floor(k / g.w); if (x === af.x && y === af.y) continue;
        const q = at(x, y, 0.03); if (!inView(q)) continue;
        const r = clampN(2.2, 6, R.unit(q[2]) * 0.085);
        c.beginPath(); c.ellipse(q[0], q[1], r, r * flat, 0, 0, 7); c.fillStyle = 'rgba(240,200,100,.95)'; c.fill(); c.lineWidth = 1.2; c.strokeStyle = INK; c.stroke();
      }
      if (inView(at(af.x, af.y))) { ring(af.x + 0.5, af.y + 0.5, 0.56); c.lineWidth = 5; c.strokeStyle = halo; c.stroke(); c.lineWidth = 2.5; c.strokeStyle = GOLD; c.stroke(); }
      if (aim.ghost && aim.ghost.path) {
        trail([[af.x, af.y], ...walk(af, aim.ghost.path)]);
        c.lineCap = 'round'; c.strokeStyle = halo; c.lineWidth = Math.max(5, s * 0.18); c.stroke(); c.strokeStyle = BLOOD; c.lineWidth = Math.max(2.5, s * 0.09); c.stroke(); c.lineCap = 'butt';
      }
    }
    // marches already ordered, and the one being written
    const d = ui.draft, df = d && d.code === 'V1' ? sponsorForce(g, d.who) : undefined;
    const routes: { f: Force; path: string; mode: string; live: boolean; ghost?: boolean }[] = [];
    for (const o of P.orders) if (o.code === 'V1' && g.forces[o.who] && o.uid !== ui.editing) routes.push({ f: g.forces[o.who], path: String(o.p.path || ''), mode: o.p.mode, live: false });
    for (const o of ui.ghost) if (o.code === 'V1' && g.forces[o.who]) routes.push({ f: g.forces[o.who], path: String(o.p.path || ''), mode: o.p.mode, live: false, ghost: true });
    if (df && d!.p.path) routes.push({ f: df, path: String(d!.p.path), mode: d!.p.mode, live: true });
    for (const r of routes) {
      const reach = trimPath(g, r.f, r.path, r.mode === 'forced' ? 1.3 : r.mode === 'stealth' ? 0.7 : 1).length, pts = walk(r.f, r.path);
      let prev: number[] = [r.f.x, r.f.y];
      pts.forEach((p, i) => {
        trail([prev, p]);
        c.lineCap = 'round'; c.strokeStyle = halo; c.lineWidth = Math.max(4, s * 0.15); c.stroke();
        c.strokeStyle = r.ghost ? GOLD : BLOOD; c.globalAlpha = r.live || r.ghost ? 1 : 0.8; c.lineWidth = Math.max(2, s * 0.075); c.setLineDash(i < reach ? [] : [s * 0.14, s * 0.16]); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; c.lineCap = 'butt';
        if (i === reach - 1 || i === pts.length - 1) { const q = at(p[0], p[1], 0.035); if (q[2] > 0) { c.beginPath(); c.fillStyle = i === reach - 1 ? BLOOD : SKIN; c.arc(q[0], q[1], Math.max(3.5, s * 0.11), 0, 7); c.fill(); c.strokeStyle = i === reach - 1 ? SKIN : BLOOD; c.lineWidth = 1.5; c.stroke(); } }
        prev = p;
      });
    }
    // what a plan being weighed goes after, ringed
    for (const o of ui.ghost) {
      const t = 'target' in o.p ? g.forces[+o.p.target] : undefined; if (!t || t.x < 0 || !inView(at(t.x, t.y))) continue;
      ring(t.x + 0.5, t.y + 0.5, 0.64); c.lineWidth = 6; c.strokeStyle = halo; c.stroke(); c.lineWidth = 3; c.strokeStyle = BLOOD; c.stroke();
    }
    // a hunt, a fair or a tourney the house has heard called: the heralds' pavilion stands there
    const tent = figure('pavilion', '#e8b64a', false), cut = cutOf('pavilion');
    for (const k of g.contests || []) {
      if (k.done) continue;
      const q = R.project(k.x + 0.24, R.heightAt(k.x + 0.24, k.y + 0.84), k.y + 0.84); if (!inView(q) || !tent || !cut) continue;
      const w = clampN(16, 58, R.unit(q[2]) * 1.05), z = w / cut[2]; c.drawImage(tent, q[0] - cut[4] * z, q[1] - cut[5] * z, cut[2] * z, cut[3] * z);
    }
  }

  // beasts in their lairs, and hosts in the field, each on its base; the near ones stand before the far ones
  interface Standing { id: number; x: number; y: number; m: Mini; n: number; stale: boolean; own: boolean }
  const standing: Standing[] = sites.filter(h => h.lair && h.beast).map(h => ({ id: -1, x: h.x, y: h.y, m: { n: h.beast!, count: /^(giant|drake|wyvern)$/.test(h.beast!) ? 1 : Math.min(3, Math.max(1, h.size || 1)), cloth: '#4a3b33', side: 'foe' }, n: 0, stale: h.stale, own: false }));
  if (!playing || tale) {
    for (const [id, sn] of Object.entries(P.seen) as [string, Seen][]) if (sn.type === 'field' && !walked.has(sn.name)) {
      const F = g.pos[sn.pos], n = sn.size || 0, side = hostile(g, P.id, sn.pos) ? 'foe' : friendly(g, P.id, sn.pos) ? 'ally' : 'free';
      standing.push({ id: +id, x: sn.x, y: sn.y, m: { n: sn.kind === 'Party' ? 'mini-sword-f' : F?.faction === 5 ? 'raiders' : 'spearmen', count: sn.kind === 'Party' ? 1 : manyOf(n), cloth: facColor(g, sn.pos), side, flag: n > 0 }, n, stale: sn.turn < g.turn - 1, own: false });
    }
    for (const f of ownForces(g, P.id)) if (f.type === 'field' && !walked.has(f.name)) { const n = soldiers(f); standing.push({ id: f.id, x: f.x, y: f.y, m: { n: n ? figureFor(g, f) : bandOf(g, f), count: manyOf(n), cloth: facColor(g, P.id), side: 'own', flag: true }, n, stale: false, own: true }); }
  }
  // hosts in one province share it: they draw up side by side below the place, and stand smaller the more of them there are
  const minis: (Standing & { q: number[]; r: number })[] = [], share = new Map<number, Standing[]>(), towns = new Set(sites.filter(h => !h.lair).map(h => h.y * g.w + h.x));
  for (const t of standing) { const k = t.y * g.w + t.x, l = share.get(k); l ? l.push(t) : share.set(k, [t]); }
  for (const [k, list] of share) {
    const n = list.length, town = towns.has(k), wide = n > 1 ? Math.min(0.62, 1.7 / n) : 0; list.sort((a, b) => +a.own - +b.own);
    list.forEach((t, i) => {
      const dx = n === 1 ? (town ? 0.94 : 0.5) : 0.5 + (i - (n - 1) / 2) * wide, dy = (town ? 0.92 : 0.62) + (n > 2 ? (i % 2) * 0.24 : 0), q = R.project(t.x + dx, R.heightAt(t.x + dx, t.y + dy) + 0.01, t.y + dy); if (!inView(q)) return;
      const u = R.unit(q[2]); if (u < 7.5 && !t.own) return;
      minis.push({ ...t, q, r: clampN(t.own ? 11 : 8, 30, u * 0.48) * (t.m.count > 3 ? 1.1 : t.m.count > 1 ? 1 : 0.9) * (n > 3 ? 0.62 : n > 1 ? 0.76 : 1) });
    });
  }
  minis.sort((a, b) => a.q[1] - b.q[1]);
  for (const m of minis) {
    if (!setMini(c, m.m, m.q[0], m.q[1], m.r, dpr, m.stale ? 0.55 : 1)) continue;
    if (m.id >= 0) hits.push({ k: 'host', id: m.id, x: m.q[0], y: m.q[1] - m.r, r: m.r * 1.3 });
    taken.push([m.q[0] - m.r, m.q[1] - m.r * 1.6, m.q[0] + m.r, m.q[1] + m.r * 0.6]);
    if (m.n > 0 && m.r > 12.5) { // how many, on a small plate let into the edge of the base
      c.font = `700 ${Math.round(m.r * 0.42 + 4)}px ${SANS}`; const t = fmt(m.n), w = c.measureText(t).width + 8, h = m.r * 0.42 + 5.5, x = m.q[0] - w / 2, y = m.q[1] + m.r * 0.38;
      c.beginPath(); c.roundRect(x, y, w, h, 2.5); c.fillStyle = m.own ? '#f0c65c' : '#2a1a10'; c.fill(); c.strokeStyle = m.own ? '#4a2c0c' : '#8a6a44'; c.lineWidth = 1; c.stroke(); c.fillStyle = m.own ? '#2c180a' : '#f3e2ba'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, m.q[0], y + h / 2 + 0.5); c.font = font;
    }
  }

  // places: your own first, then Seats and towns, so the tags that matter most find room
  const rank = (h: Holding) => (h.mine ? 4 : 0) + (h.seat ? 2 : 0) + (MAJOR[h.kind] ? 1 : 0);
  for (const h of sites.filter(h => !h.lair).sort((a, b) => rank(b) - rank(a))) {
    const q = at(h.x, h.y, TOP[h.kind] ?? 0.2); if (!inView(q)) continue;
    const u = R.unit(q[2]), major = MAJOR[h.kind] || h.mine || h.seat; if (u < 10 && !(h.mine || h.seat)) continue;
    const o = { arms: armsFor(g, h.pos), cloth: facColor(g, h.pos), own: h.mine, stem: clampN(5, 15, u * 0.34), alpha: h.stale ? 0.72 : 1 };
    if ((u >= 24 || (major && u >= 15)) && tag(q[0], q[1], { ...o, text: h.name, seat: h.seat })) continue;
    tag(q[0], q[1], { ...o, h: u < 12 ? 14 : ph - 3 });
  }

  // what is told of far places: a small picture of it, as clear as the teller was, in a ring of red ink
  if (!playing) for (const r of onChart(g, P)) {
    const q = at(r.x, r.y, 0.02); if (!inView(q)) continue;
    const open = word === r.id, fresh = r.heard >= g.turn - (g.turn > 1 ? 0 : 1), age = Math.max(0, g.turn - r.heard), z = clampN(small ? 12 : 14, small ? 24 : 31, R.unit(q[2]) * 0.66) * (open ? 1.18 : fresh ? 1.05 : 0.9), col = r.state === 'true' ? LEAFY : BLOOD;
    if (open) { ring(r.x + 0.5, r.y + 0.5, r.r + 0.7); c.fillStyle = 'rgba(163,42,28,.1)'; c.fill(); c.setLineDash([9, 6]); c.strokeStyle = 'rgba(163,42,28,.9)'; c.lineWidth = 2; c.stroke(); c.setLineDash([]); }
    // two tales of one place stand side by side, each tied to the spot by a thread of ink
    let x = q[0], y = q[1], n = 0; while (hits.some(h => h.k === 'word' && Math.hypot(h.x - x, h.y - y) < (h.r + z) * 0.92) && n++ < 9) { const a = n * 0.9 - 0.5; x = q[0] + Math.cos(a) * z * (1.4 + n * 0.12); y = q[1] - Math.sin(a) * z * (1.1 + n * 0.12); }
    if (n) { c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(x, y); c.strokeStyle = 'rgba(163,42,28,.6)'; c.lineWidth = 1.4; c.stroke(); c.beginPath(); c.arc(q[0], q[1], 2.5, 0, 7); c.fillStyle = col; c.fill(); }
    c.globalAlpha = open ? 1 : clampN(0.5, 1, 1 - age * 0.09); const a = c.globalAlpha;
    c.beginPath(); c.arc(x + 1.5, y + 2.5, z * 0.98, 0, 7); c.fillStyle = 'rgba(30,14,4,.34)'; c.fill(); c.beginPath(); c.arc(x, y, z, 0, 7); c.fillStyle = SKIN; c.fill();
    const im = roundel(sightOf(r), sightImage(sightOf(r)), r.trust, Math.round(z * 2 * dpr / 4) * 4); if (im) c.drawImage(im, x - z, y - z, z * 2, z * 2);
    handRing(c, x, y, z * 0.95, col, open ? 2.6 : 2, r.id); c.globalAlpha = a;
    if (fresh && !open) { c.beginPath(); c.arc(x + z * 0.7, y - z * 0.72, 5, 0, 7); c.fillStyle = BLOOD; c.fill(); c.strokeStyle = SKIN; c.lineWidth = 1.4; c.stroke(); }
    c.globalAlpha = 1; hits.push({ k: 'word', id: r.id, x, y, r: z });
  }

  if (!playing) return hits;
  // the month played back: the marches first, then each battle and event in its turn
  const marches = playing.filter(e => e.k === 'march') as Extract<Ev, { k: 'march' }>[], f = marches.length ? Math.min(1, playT! / MARCH_MS) : 1, ease = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
  const mine = ownForces(g, P.id);
  for (const m of [...marches].sort((a, b) => +b.own - +a.own)) {
    const p = along(m.pts, ease), col = m.own ? BLOOD : night ? '#d8c49a' : '#4a3626';
    trail([...m.pts.slice(0, p.i + 1), [p.x, p.y]]);
    c.lineCap = 'round'; c.strokeStyle = halo; c.lineWidth = Math.max(4, s * 0.16); c.stroke();
    c.strokeStyle = col; c.lineWidth = Math.max(2, s * 0.075); c.setLineDash(m.own ? [] : [s * 0.16, s * 0.16]); c.stroke(); c.setLineDash([]); c.lineCap = 'butt';
    const q = at(p.x, p.y, 0.03); if (q[2] <= 0) continue;
    const F = m.own ? mine.find(x => x.name === m.name) : undefined, r = clampN(11, 26, R.unit(q[2]) * 0.46), hop = f < 1 ? Math.abs(Math.sin(playT! / 120)) * r * 0.12 : 0;
    if (!setMini(c, { n: F ? (soldiers(F) ? figureFor(g, F) : bandOf(g, F)) : 'spearmen', count: F ? manyOf(soldiers(F)) : 3, cloth: m.own ? facColor(g, P.id) : '#6b5a48', side: m.own ? 'own' : 'free', flag: true }, q[0], q[1] - hop, r, dpr)) { c.beginPath(); c.fillStyle = SKIN; c.arc(q[0], q[1] - 6, 6, 0, 7); c.fill(); c.strokeStyle = col; c.lineWidth = 2; c.stroke(); }
    if (s >= 20 && (f < 1 || tale)) { // the marcher's name, unless another name already stands there
      c.font = font; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      const ty = q[1] - r * 2.7, tw = c.measureText(m.name).width / 2 + 4, b = [q[0] - tw, ty - fs, q[0] + tw, ty + 4];
      if (room(b)) { taken.push(b); c.lineWidth = 3.5; c.strokeStyle = halo; c.strokeText(m.name, q[0], ty); c.fillStyle = plain; c.fillText(m.name, q[0], ty); }
    }
  }
  const t2 = playT! - (marches.length ? MARCH_MS : 0);
  beats(playing).forEach((e, i) => {
    const age = t2 - i * BEAT_MS; if (age < 0) return;
    const q = at(e.x, e.y, 0.05); if (q[2] <= 0) return;
    const u = R.unit(q[2]), pop = Math.min(1, age / 260), r = Math.max(9, u * 0.3) * (0.6 + 0.4 * pop), x = q[0], y = q[1] - r * 0.6;
    if (age < BEAT_MS) { const rr = r + (age / BEAT_MS) * u * 1.4; c.beginPath(); c.strokeStyle = e.k === 'battle' ? `rgba(163,42,28,${1 - age / BEAT_MS})` : `rgba(224,173,60,${1 - age / BEAT_MS})`; c.lineWidth = 3; c.ellipse(q[0], q[1], rr, rr * flat, 0, 0, 7); c.stroke(); }
    if (e.k === 'battle') crossed(c, x, y, r * 0.8, e.won ? LEAFY : BLOOD);
    else { c.beginPath(); c.fillStyle = e.tone === 'bad' ? BLOOD : e.tone === 'good' ? LEAFY : GOLD; c.strokeStyle = SKIN; c.lineWidth = 2; c.moveTo(x, y - r); c.lineTo(x + r * 0.7, y); c.lineTo(x, y + r); c.lineTo(x - r * 0.7, y); c.closePath(); c.fill(); c.stroke(); }
  });
  return hits;
}
