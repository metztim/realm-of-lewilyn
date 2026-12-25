import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { ARCHETYPES, SPECS, adopt, createWorld, dateStr, giveUp, initialReport, mendLead, newGame, processTurn, settle, takeOver, viewFor, welcome, type Game, type Lead, type Order } from '../src/engine/index';
import { BLANK } from '../src/engine/view';
import { PROTOCOL, courierAfter, type AideInfo, type Desk, type Full, type GameInfo, type JoinLobby, type JoinRunning, type Joined, type Letter, type NewGame, type ServerInfo, type Status, type Suggestion, type JoinWorld, WORLD_DESKS } from '../src/net/protocol';
import { freshTable, isChapter, journalled, line, mendStrategy, NO_STRATEGY, type Strategy, type Table, type TableNews, type Told } from '../src/net/table';
import { createMcp, type Aide } from './mcp';
import type { Sight } from './clerk';

// The game server for shared chronicles. It keeps the full state of each chronicle, hands every desk only what its
// house may know, collects the orders, and sends the courier at the appointed hour whether or not every desk has sealed.
// No accounts: taking a seat returns a key, and the key is the seat.

interface Seat {
  /** sha256 of the seat key. The key itself is never stored. */
  key: string;
  player: string; house: string; faction: number; arch: string;
  pos: number; host: boolean; sealed: boolean; missed: number; regent: boolean;
  orders: Order[]; spent: Record<number, number>; budgetMin: number; seenAt: number;
  /** Who the head of the house is, as the player made them up. Laid over the character when the house is founded. */
  lead?: Lead;
  /** sha256 of the assistant's key, when the player has brought an assistant to the desk. It opens /mcp and nothing else. */
  aide?: string;
  /** Counts what the assistant has changed on the desk, so an open desk knows to read it again. */
  aideRev?: number;
  /** When the assistant last asked anything. */
  aideAt?: number;
  /** The table the desk and its assistant share this month, and the strategy the house keeps. */
  table?: Table; strategy?: Strategy;
}
interface Meta {
  id: string; name: string; created: number;
  status: 'lobby' | 'running' | 'over';
  cadenceH: number; maxTurns: number; early: boolean; paused: boolean;
  hour: number; tzOffset: number; word: string; seed: number;
  nextAt: number; stamp: number;
  world?: boolean; days?: number[];
  seats: Seat[]; letters: Letter[]; nextLetter: number;
  fault?: string;
}
interface Room { meta: Meta; game: Game | null }

export interface ServerOpts { dir: string; dist?: string; adminKey?: string; now?: () => number; quiet?: boolean }

class Refusal extends Error { constructor(public code: number, msg: string) { super(msg); } }
const refuse = (code: number, msg: string): never => { throw new Refusal(code, msg); };

const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const clean = (s: unknown, max: number) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const houseName = (s: unknown) => clean(s, 24).replace(/^house\s+/i, '').replace(/[^\p{L}\p{N} '-]/gu, '').trim();
const MAX_GAMES = 200, MAX_BODY = 512 * 1024, MAX_ORDERS = 400, MAX_LETTERS = 4000;
/** What one assistant may ask in five minutes, what one desk may suggest in a day, and how large the book of suggestions may grow. */
const AIDE_CALLS = 300, SUGGEST_DAY = 12, SUGGEST_BYTES = 4 * 1024 * 1024;

function cleanOrders(x: unknown): Order[] {
  if (!Array.isArray(x)) return [];
  const out: Order[] = [];
  for (const o of x.slice(0, MAX_ORDERS)) {
    if (!o || typeof o !== 'object') continue;
    const code = String((o as any).code || '');
    if (!Object.prototype.hasOwnProperty.call(SPECS, code)) continue;
    let p: any;
    try { const s = JSON.stringify((o as any).p ?? {}); if (s.length > 4000) continue; p = JSON.parse(s); } catch { continue; }
    if (!p || typeof p !== 'object' || Array.isArray(p)) p = {};
    out.push({ uid: Math.floor(+(o as any).uid) || 0, code, who: Math.floor(+(o as any).who) || 0, p });
  }
  return out;
}

export function createServer(opts: ServerOpts) {
  const now = opts.now ?? (() => Date.now());
  const rooms = new Map<string, Room>();
  const log = (...a: unknown[]) => { if (!opts.quiet) console.log(new Date().toISOString(), ...a); };
  fs.mkdirSync(opts.dir, { recursive: true });
  // The build a browser was handed. A desk that sees it change knows the game was improved and asks for a reload.
  let build = '';
  try { if (opts.dist) build = sha(fs.readFileSync(path.join(opts.dist, 'index.html'), 'utf8')).slice(0, 12); } catch { /* no built game here */ }

  // ------------------------------------------------------------ keeping
  const file = (id: string, kind: 'meta' | 'game') => path.join(opts.dir, `${id}.${kind}.json`);
  const put = (f: string, data: unknown) => { const tmp = `${f}.${process.pid}.tmp`; fs.writeFileSync(tmp, JSON.stringify(data)); fs.renameSync(tmp, f); };
  const saveMeta = (r: Room) => put(file(r.meta.id, 'meta'), r.meta);
  const saveGame = (r: Room) => { if (r.game) put(file(r.meta.id, 'game'), r.game); };
  // Every month is also kept on its own before the courier rides, so a turn that goes wrong can be taken back. The last KEEP months stay.
  const KEEP = 24, backDir = path.join(opts.dir, 'months');
  function keepMonth(r: Room) {
    try {
      fs.mkdirSync(backDir, { recursive: true });
      const id = r.meta.id, turn = r.game!.turn;
      fs.writeFileSync(path.join(backDir, `${id}.${String(turn).padStart(5, '0')}.json.gz`), zlib.gzipSync(JSON.stringify({ meta: r.meta, game: r.game })));
      const mine = fs.readdirSync(backDir).filter(f => f.startsWith(id + '.')).sort();
      for (const f of mine.slice(0, Math.max(0, mine.length - KEEP))) fs.rmSync(path.join(backDir, f), { force: true });
    } catch (e) { log('could not keep the month', r.meta.id, String(e)); }
  }
  for (const f of fs.readdirSync(opts.dir)) {
    const m = /^([A-Z0-9]{6})\.meta\.json$/.exec(f); if (!m) continue;
    try {
      const meta = JSON.parse(fs.readFileSync(path.join(opts.dir, f), 'utf8')) as Meta;
      const gf = file(meta.id, 'game');
      const game = fs.existsSync(gf) ? JSON.parse(fs.readFileSync(gf, 'utf8')) as Game : null;
      if (game) adopt(game);
      rooms.set(meta.id, { meta, game });
    } catch (e) { log('could not read', f, String(e)); }
  }

  // ------------------------------------------------------------ what a desk is told
  const info = (r: Room): GameInfo => {
    const m = r.meta, g = r.game;
    return {
      id: m.id, name: m.name, status: m.status, turn: g ? g.turn : 0, maxTurns: m.maxTurns, date: g ? dateStr(g) : '',
      cadenceH: m.cadenceH, nextAt: m.nextAt, hour: m.hour, tzOffset: m.tzOffset, early: m.early, paused: m.paused, locked: !!m.word,
      world: !!m.world, days: m.days || [], regions: g?.world?.regions.length || 0, houses: g ? g.pos.filter(p => p.id > 1 && p.alive && p.faction !== 5).length : 0,
      seats: m.seats.map(s => ({
        pos: s.pos, player: s.player, house: g && s.pos ? g.pos[s.pos].name : `House ${s.house}`, faction: s.faction, arch: s.arch,
        host: s.host, sealed: s.sealed, missed: s.missed, alive: g && s.pos ? g.pos[s.pos].alive : true, ...(s.aide ? { aide: true } : {}),
      })),
      open: g && m.status === 'running'
        ? g.pos.filter(p => p.kind === 'ai' && p.alive && p.faction >= 1 && p.faction <= 4).sort((a, b) => b.renown - a.renown).slice(0, 40).map(p => ({ pos: p.id, name: p.name, faction: p.faction, arch: p.arch, renown: p.renown }))
        : [],
    };
  };
  const mailFor = (r: Room, s: Seat): Letter[] => {
    const g = r.game; if (!g || !s.pos) return [];
    const mine = g.pos[s.pos].faction;
    return r.meta.letters.filter(l => l.from === s.pos || l.scope === 'all' || (l.scope === 'faction' && g.pos[l.from]?.faction === mine) || (l.scope === 'house' && l.to.includes(s.pos)));
  };
  const status = (r: Room, s: Seat): Status => ({ info: info(r), stamp: r.meta.stamp, letters: mailFor(r, s).length, you: s.pos, seat: r.meta.seats.indexOf(s), build, aide: s.aideRev || 0 });
  const deskOf = (r: Room, s: Seat): Desk => ({ turn: r.game ? r.game.turn : 0, orders: s.orders, sealed: s.sealed, spent: s.spent, budgetMin: s.budgetMin, regent: s.regent });
  const full = (r: Room, s: Seat): Full => {
    let view: Game | null = null;
    if (r.game && s.pos) {
      view = viewFor(r.game, s.pos);
      view.pos = view.pos.slice(); view.pos[s.pos] = { ...view.pos[s.pos], orders: s.orders };
      view.nextAt = r.meta.nextAt; view.cadenceH = r.meta.cadenceH; view.sealed = s.sealed; view.spent = s.spent; view.budgetMin = s.budgetMin;
      view.map = view.map.map(p => (p === BLANK ? 0 : p)) as any;      // unseen land travels as a zero; the desk fills it in again
    }
    return { ...status(r, s), view, desk: deskOf(r, s), mail: mailFor(r, s) };
  };

  // ------------------------------------------------------------ the table
  // What an assistant lays on the table reaches the open desk at once: the desk asks for news and the answer waits until
  // there is some, or until HOLD has passed. Where the player looks is kept in memory only.
  const HOLD = 25000, WAITERS = 4;
  const waiting = new Map<Seat, Set<() => void>>(), eyes = new WeakMap<Seat, { what: string; id: number; at: number }>(), sights = new WeakMap<Seat, Sight>();
  const tableOf = (r: Room, s: Seat): Table => { const turn = r.game?.turn ?? 0; if (!s.table || s.table.turn !== turn) s.table = freshTable(turn, (s.table?.rev || 0) + 1); return s.table; };
  const news = (r: Room, s: Seat): TableNews => ({ table: tableOf(r, s), strategy: s.strategy || NO_STRATEGY, aide: s.aideRev || 0 });
  function wake(s: Seat) { const w = waiting.get(s); if (!w) return; waiting.delete(s); for (const fn of w) fn(); }
  /** Lays something on the table for the desk to hear of. */
  function lay(r: Room, s: Seat, t: Partial<Table>): Table { const was = tableOf(r, s); s.table = { ...was, ...t, turn: was.turn, rev: was.rev + 1 }; saveMeta(r); wake(s); return s.table; }
  /** What the desk tells the table. The desk already shows it, so nobody is woken. */
  function told(r: Room, s: Seat, b: Told): TableNews {
    const t = tableOf(r, s); let kept = false;
    if (b.eye && typeof b.eye === 'object') eyes.set(s, { what: clean(b.eye.what, 12), id: Math.floor(+b.eye.id) || 0, at: now() });
    if (isChapter(b.chapter) && b.chapter !== t.chapter) { t.chapter = b.chapter; kept = true; }
    if (b.clear) { t.plans = []; t.question = ''; t.taken = null; kept = true; }
    if (b.taken === null) { t.taken = null; kept = true; }
    else if (b.taken && t.plans.some(p => p.key === b.taken!.key)) { t.taken = { key: b.taken.key, uids: (Array.isArray(b.taken.uids) ? b.taken.uids : []).slice(0, 100).map(u => Math.floor(+u) || 0), by: 'desk' }; kept = true; }
    if (b.strategy && typeof b.strategy === 'object') { s.strategy = mendStrategy(s.strategy, b.strategy); kept = true; }
    if (typeof b.journal === 'string' && r.game) { s.strategy = journalled(s.strategy || NO_STRATEGY, r.game.turn, dateStr(r.game), b.journal); kept = true; }
    if (b.said !== undefined) { const text = line(b.said, 300); if (text) { t.said = { n: (t.said?.n || 0) + 1, of: t.say?.n || 0, text }; kept = true; } }
    if (kept) { saveMeta(r); stir(s); }
    return news(r, s);
  }
  // An assistant that listens waits here until the player does something at the screen.
  const ears = new Map<Seat, Set<() => void>>(), quiet = new WeakMap<Seat, number>();
  function stir(s: Seat) { const w = ears.get(s); quiet.set(s, 0); if (!w) return; ears.delete(s); for (const fn of w) fn(); }
  const hark = (r: Room, s: Seat, ms: number) => new Promise<{ heard: boolean; quiet: number }>(ok => {
    const mine = ears.get(s) || new Set<() => void>(); ears.set(s, mine);
    if (mine.size >= WAITERS) { const old = mine.values().next().value!; mine.delete(old); old(); }
    const done = (heard: boolean) => { clearTimeout(id); mine.delete(fn); lay(r, s, { ear: 0 }); const n = heard ? 0 : (quiet.get(s) || 0) + 1; quiet.set(s, n); ok({ heard, quiet: n }); };
    // what they did may come in two halves, the card and then its orders
    const fn = () => { setTimeout(() => done(true), 500); }, id = setTimeout(() => done(false), ms); mine.add(fn); lay(r, s, { ear: now() + ms });
  });

  // ------------------------------------------------------------ the courier
  const desks = (r: Room) => r.meta.seats.filter(s => s.pos && r.game!.pos[s.pos].kind === 'player' && r.game!.pos[s.pos].alive);
  function ride(r: Room, why: string) {
    const m = r.meta, g = r.game!;
    keepMonth(r);
    for (const s of m.seats) {
      const P = g.pos[s.pos]; if (!P || P.kind !== 'player') continue;
      const wrote = s.orders.length > 0 || s.sealed;
      s.missed = wrote ? 0 : s.missed + 1;
      P.orders = s.orders;
      P.regent = !wrote && (s.regent || s.missed >= 3);
    }
    try {
      processTurn(g);
    } catch (e: any) {
      // A turn that breaks half way must not be kept. Go back to the month as it was saved and stop the clock.
      m.fault = String(e?.stack || e); m.paused = true; m.stamp++;
      r.game = JSON.parse(fs.readFileSync(file(m.id, 'game'), 'utf8'));
      saveMeta(r); log('TURN FAILED', m.id, m.fault);
      return;
    }
    for (const P of g.pos) P.regent = false;
    for (const s of m.seats) { s.orders = []; s.sealed = false; s.table = freshTable(g.turn, (s.table?.rev || 0) + 1); }
    m.nextAt = courierAfter(now(), m.cadenceH, m.hour, m.tzOffset, m.days);
    if (g.over) m.status = 'over';
    m.stamp++;
    saveGame(r); saveMeta(r);
    for (const s of m.seats) { wake(s); stir(s); }
    log('courier', m.id, `turn ${g.turn - 1}`, why, g.over ? 'CLOSED' : '');
  }
  function due(r: Room): string {
    const m = r.meta;
    if (m.status !== 'running' || m.paused || !r.game || r.game.over) return '';
    if (m.cadenceH > 0 && now() >= m.nextAt) return 'the hour';
    const d = desks(r);
    if ((m.early || m.cadenceH <= 0) && d.length > 0 && d.every(s => s.sealed)) return 'all sealed';
    return '';
  }
  function tick() { for (const r of rooms.values()) { const why = due(r); if (why) ride(r, why); } }

  // ------------------------------------------------------------ what a desk may ask
  function newId(): string {
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (;;) { const id = Array.from(crypto.randomBytes(6), b => abc[b % abc.length]).join(''); if (!rooms.has(id)) return id; }
  }
  function seatFor(r: Room, body: { player: unknown; house?: unknown; faction?: unknown; arch?: unknown }, host: boolean): { seat: Seat; token: string } {
    const player = clean(body.player, 30) || refuse(400, 'Give your name.');
    const token = crypto.randomBytes(18).toString('base64url');
    const seat: Seat = { key: sha(token), player, house: '', faction: 0, arch: '', pos: 0, host, sealed: false, missed: 0, regent: false, orders: [], spent: {}, budgetMin: 0, seenAt: now() };
    return { seat, token };
  }
  function lobbySeat(r: Room, seat: Seat, body: JoinLobby) {
    const house = houseName(body.house) || refuse(400, 'Name your house.');
    const faction = Math.floor(+body.faction), arch = String(body.arch);
    if (!(faction >= 1 && faction <= 4)) refuse(400, 'Choose one of the four factions.');
    if (!Object.prototype.hasOwnProperty.call(ARCHETYPES, arch) || (arch === 'hero' && !r.meta.world)) refuse(400, 'Choose a kind of house.');
    seat.lead = mendLead(body.lead);
    if (r.game && r.game.pos.some(p => p.name.toLowerCase() === `house ${house}`.toLowerCase())) refuse(409, `There is already a House ${house} in this world.`);
    if (r.meta.world) { seat.house = house; seat.faction = faction; seat.arch = arch; return; }
    if (r.meta.seats.some(s => s.house.toLowerCase() === house.toLowerCase())) refuse(409, `There is already a House ${house} in this chronicle.`);
    if (r.meta.seats.filter(s => s.faction === faction).length >= 3) refuse(409, 'That faction already has three houses with a player.');
    seat.house = house; seat.faction = faction; seat.arch = arch;
  }
  function open(r: Room) {
    const m = r.meta;
    const g = newGame({ seed: m.seed, name: m.name, house: '', faction: 1, arch: 'warden', cadenceH: m.cadenceH, maxTurns: m.maxTurns, humans: m.seats.map(s => ({ house: s.house, faction: s.faction, arch: s.arch, player: s.player, lead: s.lead })) });
    initialReport(g);
    for (const s of m.seats) s.pos = g.pos.find(p => p.kind === 'player' && p.name === `House ${s.house}`)!.id;
    r.game = g; m.status = 'running'; m.nextAt = courierAfter(now(), m.cadenceH, m.hour, m.tzOffset, m.days); m.stamp++;
    saveGame(r); saveMeta(r);
    log('opened', m.id, m.name, `${m.seats.length} desks`);
  }

  type Req = { method: string; parts: string[]; body: any; token: string };
  function api(q: Req): unknown {
    const [, , id, verb] = q.parts;               // api / games / :id / :verb
    if (q.parts.length === 1) return { name: 'The Realm of Lewilyn', version: PROTOCOL, needsKey: !!opts.adminKey, games: rooms.size, build } satisfies ServerInfo;
    if (q.parts[1] !== 'games') refuse(404, 'No such thing here.');

    if (!id) {
      if (q.method === 'GET') return [...rooms.values()].map(info).sort((a, b) => a.name.localeCompare(b.name));
      if (q.method !== 'POST') refuse(405, 'Not that way.');
      const b = q.body as NewGame;
      if (opts.adminKey && b.adminKey !== opts.adminKey) refuse(403, 'This server needs its key to open a new chronicle.');
      if (rooms.size >= MAX_GAMES) refuse(503, 'This server holds as many chronicles as it can.');
      const world = !!b.world;
      const days = Array.isArray(b.days) ? [...new Set(b.days.map(d => Math.floor(+d)).filter(d => d >= 0 && d <= 6))].sort() : [];
      const cadenceH = days.length ? 84 : [0, 24, 72, 168].includes(+b.cadenceH) ? +b.cadenceH : 24;
      const maxTurns = world ? 0 : [24, 36, 60].includes(+b.maxTurns) ? +b.maxTurns : 36;
      const meta: Meta = {
        id: newId(), name: clean(b.name, 50) || 'A chronicle of Lewilyn', created: now(), status: 'lobby',
        cadenceH, maxTurns, early: !!b.early, paused: false,
        hour: Math.min(23, Math.max(0, Math.floor(+b.hour) || 0)), tzOffset: Math.min(840, Math.max(-840, Math.floor(+b.tzOffset) || 0)),
        word: b.word ? sha(clean(b.word, 60)) : '', seed: (Math.floor(+b.seed!) || crypto.randomInt(1, 2 ** 31 - 1)) | 0,
        nextAt: 0, stamp: 1, seats: [], letters: [], nextLetter: 1, world, days,
      };
      const r: Room = { meta, game: null };
      if (world && b.unfounded) {
        // A world opened for others: the stewards keep its first houses, and the first person to found a house there becomes its host.
        const g = createWorld({ seed: meta.seed, name: meta.name, cadenceH }, now());
        r.game = g; meta.status = 'running'; meta.nextAt = courierAfter(now(), cadenceH, meta.hour, meta.tzOffset, days);
        rooms.set(meta.id, r); saveGame(r); saveMeta(r);
        log('created', meta.id, meta.name, 'a living world with no founder');
        return { id: meta.id, token: '' } satisfies Joined;
      }
      const { seat, token } = seatFor(r, b, true);
      lobbySeat(r, seat, b);
      meta.seats.push(seat); rooms.set(meta.id, r);
      if (world) {
        // A living world has no lobby: it is running from the day it is founded, and others settle when they come.
        const g = createWorld({ seed: meta.seed, name: meta.name, cadenceH, founder: { house: seat.house, faction: seat.faction, arch: seat.arch, player: seat.player, lead: seat.lead } }, now());
        seat.pos = g.player; r.game = g; meta.status = 'running'; meta.nextAt = courierAfter(now(), cadenceH, meta.hour, meta.tzOffset, days);
        saveGame(r);
      }
      saveMeta(r);
      log('created', meta.id, meta.name, world ? 'a living world' : '');
      return { id: meta.id, token } satisfies Joined;
    }

    const r = rooms.get(String(id).toUpperCase()) ?? refuse(404, 'There is no such chronicle on this server.');
    const m = r.meta;
    if (!verb) return q.method === 'GET' ? info(r) : refuse(405, 'Not that way.');

    if (verb === 'join' && q.method === 'POST') {
      if (m.word && sha(clean(q.body.word, 60)) !== m.word) refuse(403, 'That is not the word for this chronicle.');
      if (m.status === 'over') refuse(409, 'This chronicle has closed.');
      const { seat, token } = seatFor(r, q.body, !m.seats.some(x => x.host));
      if (m.status === 'lobby') {
        if (m.seats.length >= 12) refuse(409, 'Every house is taken.');
        lobbySeat(r, seat, q.body as JoinLobby);
      } else if (m.world && !(+q.body.pos > 0)) {
        if (m.seats.length >= WORLD_DESKS) refuse(409, `This world holds ${WORLD_DESKS} desks and all are taken. A house the stewards keep can still be taken over.`);
        lobbySeat(r, seat, q.body as JoinWorld);
        const g = r.game!, id = settle(g, { house: seat.house, faction: seat.faction, arch: seat.arch, player: seat.player, lead: seat.lead });
        if (!id) refuse(500, 'The mapmakers could not find room for a new house.');
        welcome(g, id); seat.pos = id;
        saveGame(r);
        log('settled', m.id, `House ${seat.house}`, seat.player, `region ${g.world!.regions.length}`);
      } else {
        const b = q.body as JoinRunning, g = r.game!, P = g.pos[Math.floor(+b.pos)];
        if (!P || P.kind !== 'ai' || !P.alive || P.faction < 1 || P.faction > 4) refuse(409, 'That house is not free to take.');
        takeOver(g, P.id, seat.player);
        // whoever takes over a house that stood here before is new to it all the same
        seat.strategy = mendStrategy(undefined, { first: `new@${Math.max(0, g.pos[P.id].reports.length - 1)}` });
        seat.pos = P.id; seat.house = P.name.replace(/^House /, ''); seat.faction = P.faction; seat.arch = P.arch;
        saveGame(r);
        log('took over', m.id, P.name, seat.player);
      }
      m.seats.push(seat); m.stamp++; saveMeta(r);
      return { id: m.id, token } satisfies Joined;
    }

    return atDesk(r, seated(r, q.token), verb, q.method, q.body);
  }
  function seated(r: Room, token: string): Seat {
    const key = token ? sha(token) : '';
    const s = r.meta.seats.find(x => x.key === key) ?? refuse(401, 'This desk has no seat in that chronicle. The key may be wrong, or the seat was given up.');
    s.seenAt = now(); return s;
  }
  /** A desk that waits for news of the table: answered when `since` is no longer the latest, or after HOLD. False when this is not such a request. */
  function waitForNews(parts: string[], url: string, token: string, res: http.ServerResponse, answer: (d: TableNews) => void): boolean {
    const since = /[?&]since=(\d+)/.exec(url); if (parts[1] !== 'games' || parts[3] !== 'table' || !since) return false;
    const r = rooms.get(String(parts[2]).toUpperCase()) ?? refuse(404, 'There is no such chronicle on this server.'), s = seated(r, token);
    if (tableOf(r, s).rev !== +since[1]) { answer(news(r, s)); return true; }
    const mine = waiting.get(s) || new Set<() => void>(); waiting.set(s, mine);
    if (mine.size >= WAITERS) { const old = mine.values().next().value!; mine.delete(old); old(); }
    const done = () => { clearTimeout(t); waiting.get(s)?.delete(done); answer(news(r, s)); };
    const t = setTimeout(done, HOLD); t.unref();
    mine.add(done);
    res.on('close', () => { clearTimeout(t); waiting.get(s)?.delete(done); });
    return true;
  }

  /** What someone seated may ask. The desk itself asks through `api`; an assistant asks through /mcp, which allows it only some of this. */
  function atDesk(r: Room, s: Seat, verb: string, method: string, body: any): unknown {
    const m = r.meta, g = r.game, q = { method, body };

    if (verb === 'status' && q.method === 'GET') return status(r, s);
    if (verb === 'full' && q.method === 'GET') return full(r, s);
    if (verb === 'mail' && q.method === 'GET') return mailFor(r, s);
    if (verb === 'table' && q.method === 'GET') return news(r, s);
    if (verb === 'table' && q.method === 'PUT') return told(r, s, q.body as Told);

    if (verb === 'desk' && q.method === 'PUT') {
      if (!g || m.status !== 'running') refuse(409, 'The chronicle is not open for orders.');
      const b = q.body as Partial<Desk>;
      if (b.turn !== g!.turn) refuse(409, 'The courier has already ridden. Read the new report first.');
      const was = JSON.stringify([s.orders, s.sealed]);
      if (b.orders !== undefined) s.orders = cleanOrders(b.orders);
      if (b.sealed !== undefined) s.sealed = !!b.sealed;
      if (JSON.stringify([s.orders, s.sealed]) !== was) stir(s);
      if (b.regent !== undefined) s.regent = !!b.regent;
      if (b.budgetMin !== undefined) s.budgetMin = Math.min(600, Math.max(0, Math.floor(+b.budgetMin) || 0));
      if (b.spent && typeof b.spent === 'object') { const n = Math.floor(+(b.spent as any)[g!.turn]) || 0; if (n > 0 && n < 1e7) s.spent = { ...s.spent, [g!.turn]: Math.max(s.spent[g!.turn] || 0, n) }; }
      saveMeta(r);
      const why = due(r); if (why) ride(r, why);
      return status(r, s);
    }

    if (verb === 'mail' && q.method === 'POST') {
      if (!g || !s.pos) refuse(409, 'Letters travel once the chronicle has opened.');
      const text = String(q.body.text ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, 4000) || refuse(400, 'The letter is empty.');
      const scope = ['all', 'faction', 'house'].includes(q.body.scope) ? q.body.scope as Letter['scope'] : 'house';
      const to = scope === 'house' ? [...new Set((Array.isArray(q.body.to) ? q.body.to : []).map((x: unknown) => Math.floor(+(x as number))))].filter(p => p !== s.pos && g!.pos[p as number]?.kind === 'player') as number[] : [];
      if (scope === 'house' && !to.length) refuse(400, 'Choose a house with a player at its desk to write to.');
      if (m.letters.length >= MAX_LETTERS) m.letters.splice(0, m.letters.length - MAX_LETTERS + 1);
      m.letters.push({ id: m.nextLetter++, at: now(), turn: g!.turn, from: s.pos, scope, to, text });
      m.stamp++; saveMeta(r);
      return status(r, s);
    }

    if (verb === 'leave' && q.method === 'POST') {
      if (s.host && m.status === 'lobby') {
        rooms.delete(m.id); fs.rmSync(file(m.id, 'meta'), { force: true });
        log('withdrawn', m.id); return { ok: true };
      }
      if (g && s.pos) { giveUp(g, s.pos); saveGame(r); }
      m.seats = m.seats.filter(x => x !== s);
      if (s.host && m.seats.length) m.seats[0].host = true;
      m.stamp++; saveMeta(r);
      log('left', m.id, s.player);
      return { ok: true };
    }

    // A new token for a seat: the old link stops working at once. A player asks for their own; the host can ask for anyone's.
    if (verb === 'rekey' && q.method === 'POST') {
      const pos = q.body.pos === undefined ? 0 : Math.floor(+q.body.pos);
      const x = pos <= 0 || pos === s.pos ? s : (s.host ? m.seats.find(y => y.pos === pos) : undefined) ?? refuse(403, 'Only the host can issue a new link for another desk.');
      const token = crypto.randomBytes(18).toString('base64url');
      x.key = sha(token); delete x.aide; m.stamp++; saveMeta(r);      // a seat that needed a new key may have been in other hands: its assistant goes too
      log('rekeyed', m.id, x.player);
      return { id: m.id, token } satisfies Joined;
    }

    // The assistant's key. It is made here, shown once, and kept hashed. A new one replaces the old.
    if (verb === 'assistant') {
      if (q.method === 'POST') {
        const act = String(q.body.action);
        if (act === 'revoke') { delete s.aide; m.stamp++; saveMeta(r); log('assistant sent away', m.id, s.player); return { has: false, usedAt: s.aideAt || 0 } satisfies AideInfo; }
        if (act !== 'issue') refuse(400, 'No such action.');
        const token = crypto.randomBytes(18).toString('base64url');
        s.aide = sha(token); m.stamp++; saveMeta(r);
        log('assistant seated', m.id, s.player);
        return { has: true, usedAt: s.aideAt || 0, token } satisfies AideInfo;
      }
      if (q.method === 'GET') return { has: !!s.aide, usedAt: s.aideAt || 0 } satisfies AideInfo;
    }

    if (verb === 'suggestions' && q.method === 'GET') {
      if (!s.host) refuse(403, 'Only the host of the chronicle reads the book of suggestions.');
      return suggestionsOf(m.id);
    }

    if (verb === 'host' && q.method === 'POST') {
      if (!s.host) refuse(403, 'Only the host of the chronicle can do that.');
      const act = String(q.body.action);
      if (act === 'start') { if (m.status !== 'lobby') refuse(409, 'The chronicle is already open.'); open(r); }
      else if (m.status !== 'running' || !g) refuse(409, 'The chronicle is not running.');
      else if (act === 'ride') ride(r, 'host');
      else if (act === 'pause') { m.paused = true; m.stamp++; saveMeta(r); }
      else if (act === 'resume') { m.paused = false; delete m.fault; if (m.cadenceH > 0 && m.nextAt <= now()) m.nextAt = courierAfter(now(), m.cadenceH, m.hour, m.tzOffset, m.days); m.stamp++; saveMeta(r); }
      else if (act === 'delay') { if (m.cadenceH > 0) { m.nextAt += 86400000; m.stamp++; saveMeta(r); } }
      else if (act === 'remove') {
        const x = m.seats.find(x => x.pos === Math.floor(+q.body.pos) && !x.host) ?? refuse(404, 'No such desk.');
        giveUp(g, x.pos); m.seats = m.seats.filter(y => y !== x); m.stamp++; saveGame(r); saveMeta(r);
        log('removed', m.id, x.player);
      } else refuse(400, 'No such action.');
      return status(r, s);
    }
    return refuse(404, 'No such thing here.');
  }

  // ------------------------------------------------------------ the book of suggestions
  // A player's assistant may note what would make the game better. The notes go in one file beside the chronicles
  // and change nothing: the host reads them and decides. This is the only thing an assistant can write outside its own desk.
  const bookFile = path.join(opts.dir, 'suggestions.jsonl');
  const suggested = new Map<string, number[]>();
  function suggestionsOf(id: string): Suggestion[] {
    let text = ''; try { text = fs.readFileSync(bookFile, 'utf8'); } catch { return []; }
    const out: Suggestion[] = [];
    for (const line of text.split('\n')) { if (!line) continue; try { const x = JSON.parse(line) as Suggestion; if (x.game === id) out.push(x); } catch { /* a torn line */ } }
    return out;
  }
  function suggest(r: Room, s: Seat, b: { kind: unknown; title: unknown; text: unknown }): Suggestion {
    const text = String(b.text ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, 3000) || refuse(400, 'The suggestion is empty.');
    const k = `${r.meta.id}:${r.meta.seats.indexOf(s)}`, day = now() - 86400000, mine = (suggested.get(k) || []).filter(t => t > day);
    if (mine.length >= SUGGEST_DAY) refuse(429, `This desk has made ${SUGGEST_DAY} suggestions in a day. The host reads them all; more can be written tomorrow.`);
    let size = 0; try { size = fs.statSync(bookFile).size; } catch { /* the book is not begun */ }
    if (size > SUGGEST_BYTES) refuse(503, 'The book of suggestions is full until the host has read it.');
    const kind = ['bug', 'rules', 'balance', 'interface', 'assistant', 'idea'].includes(String(b.kind)) ? String(b.kind) : 'idea';
    const x: Suggestion = { at: now(), game: r.meta.id, turn: r.game ? r.game.turn : 0, house: r.game && s.pos ? r.game.pos[s.pos].name : `House ${s.house}`, player: s.player, kind, title: clean(b.title, 120), text, build };
    fs.appendFileSync(bookFile, JSON.stringify(x) + '\n');
    mine.push(now()); suggested.set(k, mine);
    log('suggestion', r.meta.id, s.player, kind, x.title);
    return x;
  }

  // ------------------------------------------------------------ the assistant's door
  // An assistant comes in by /mcp with its own key. It is handed the same view the desk gets, and it can do four
  // things as the player: write the orders, seal them, write a letter, and make a suggestion. It cannot leave the
  // chronicle, issue keys, or use the host's keys, and nothing it sends reaches the rules except as orders on the desk.
  const calls = new Map<string, number[]>();
  const aideFor = (r: Room, s: Seat): Aide => ({
    game: r.meta.id, player: s.player, host: s.host,
    info: () => info(r),
    view: () => {
      if (!r.game || !s.pos) return null;
      // A copy, so that nothing reckoned for the assistant can touch the chronicle itself.
      const v = JSON.parse(JSON.stringify(viewFor(r.game, s.pos))) as Game;
      v.pos[s.pos].orders = JSON.parse(JSON.stringify(s.orders)); v.nextAt = r.meta.nextAt; v.cadenceH = r.meta.cadenceH; v.sealed = s.sealed;
      return v;
    },
    desk: () => deskOf(r, s),
    mail: () => mailFor(r, s),
    put: d => { atDesk(r, s, 'desk', 'PUT', { turn: d.turn, ...(d.orders !== undefined ? { orders: d.orders } : {}), ...(d.sealed !== undefined ? { sealed: d.sealed } : {}) }); s.aideRev = (s.aideRev || 0) + 1; lay(r, s, {}); },
    write: l => { atDesk(r, s, 'mail', 'POST', { scope: l.scope, to: l.to, text: l.text }); },
    suggest: b => suggest(r, s, b),
    suggestions: () => (s.host ? suggestionsOf(r.meta.id) : refuse(403, 'Only the host of the chronicle reads the book of suggestions.')),
    table: () => tableOf(r, s), strategy: () => s.strategy || NO_STRATEGY, lay: t => lay(r, s, t),
    resolve: v => { s.strategy = v; saveMeta(r); return v; },
    eye: () => { const e = eyes.get(s); return e && (waiting.get(s)?.size || now() - e.at < 60000) ? { what: e.what, id: e.id } : null; },
    last: () => sights.get(s) || null,
    hark: ms => hark(r, s, ms),
    looked: () => { const t = tableOf(r, s), e = eyes.get(s); sights.set(s, { turn: t.turn, orders: JSON.parse(JSON.stringify(s.orders)), eye: e ? { what: e.what, id: e.id } : null, taken: t.taken ? `${t.taken.key}:${t.taken.uids.join()}` : '', chapter: t.chapter, way: s.strategy?.way || '', course: s.strategy?.course || '', sealed: s.sealed, said: t.said?.n || 0, first: s.strategy?.first || '' }); },
  });
  const mcp = createMcp({ build });
  type Answered = { code: number; data?: unknown };
  function aideDoor(parts: string[], bearer: string, body: unknown): Answered | Promise<Answered> {
    const m = /^([A-Za-z0-9]{6})(?:\.([A-Za-z0-9_-]{10,}))?$/.exec(parts[1] || '');
    const r = m && rooms.get(m[1].toUpperCase()), key = (m && m[2]) || bearer;
    const s = r && key ? r.meta.seats.find(x => x.aide && x.aide === sha(key)) : undefined;
    if (!r || !s) return { code: 401, data: { error: 'No assistant is seated here with that key. The player makes the key at their desk, under Letters, and can take it away again.' } };
    const k = `${r.meta.id}:${s.key}`, since = now() - 300000, mine = (calls.get(k) || []).filter(t => t > since);
    if (mine.length >= AIDE_CALLS) return { code: 429, data: { error: 'The assistant asks too much at once. Wait a few minutes.' } };
    mine.push(now()); calls.set(k, mine);
    s.aideAt = now();
    return mcp.answer(aideFor(r, s), body);
  }

  // ------------------------------------------------------------ http
  const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
  const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS', 'access-control-max-age': '86400' };
  function send(req: http.IncomingMessage, res: http.ServerResponse, code: number, type: string, body: Buffer | string, extra: Record<string, string> = {}) {
    let buf = typeof body === 'string' ? Buffer.from(body) : body;
    const head: Record<string, string> = { 'content-type': type, 'x-content-type-options': 'nosniff', ...extra };
    if (buf.length > 1400 && /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) { buf = zlib.gzipSync(buf); head['content-encoding'] = 'gzip'; head.vary = 'accept-encoding'; }
    head['content-length'] = String(buf.length);
    res.writeHead(code, head); res.end(buf);
  }
  function serveFile(req: http.IncomingMessage, res: http.ServerResponse, url: string) {
    if (!opts.dist) return send(req, res, 404, 'text/plain; charset=utf-8', 'This server answers desks only. It has no pages of its own.');
    const rel = decodeURIComponent(url.split('?')[0]);
    const f = path.resolve(opts.dist, '.' + (rel === '/' ? '/index.html' : rel));
    if (!f.startsWith(path.resolve(opts.dist) + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return send(req, res, 404, 'text/plain; charset=utf-8', 'Not found.');
    send(req, res, 200, TYPES[path.extname(f)] || 'application/octet-stream', fs.readFileSync(f), { 'cache-control': f.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache' });
  }
  const server = http.createServer((req, res) => {
    const url = req.url || '/', method = req.method || 'GET';
    const door = /^\/mcp(\/|$)/.test(url);
    if (door && method !== 'POST') return send(req, res, 405, 'application/json; charset=utf-8', JSON.stringify({ error: 'The assistant\u2019s door takes one message at a time, by POST.' }), { allow: 'POST', 'cache-control': 'no-store' });
    if (!door && !url.startsWith('/api')) { if (method !== 'GET' && method !== 'HEAD') return send(req, res, 405, 'text/plain', ''); return serveFile(req, res, url); }
    if (method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
    const chunks: Buffer[] = []; let size = 0, tooBig = false;
    req.on('data', (c: Buffer) => { size += c.length; if (size > MAX_BODY) tooBig = true; else chunks.push(c); });
    req.on('end', () => {
      const reply = (code: number, data: unknown) => send(req, res, code, 'application/json; charset=utf-8', JSON.stringify(data), { ...CORS, 'cache-control': 'no-store' });
      try {
        if (tooBig) refuse(413, 'That is more than a courier can carry.');
        let body: any = {};
        if (chunks.length) { try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { refuse(400, 'The message could not be read.'); } }
        if (!body || typeof body !== 'object') body = {};
        if (Array.isArray(body) && !door) body = {};
        const parts = url.split('?')[0].split('/').filter(Boolean);
        const token = /^Bearer (.+)$/.exec(String(req.headers.authorization || ''))?.[1] || '';
        tick();
        if (door) {
          // The assistant's key may travel in the address, so the address is never written to the log, and no page in a browser is let in.
          const a = aideDoor(parts, token, body), tell = (a: Answered) => {
            if (res.writableEnded || res.destroyed) return;
            if (a.data === undefined) { res.writeHead(a.code, { 'cache-control': 'no-store' }); res.end(); }
            else send(req, res, a.code, 'application/json; charset=utf-8', JSON.stringify(a.data), { 'cache-control': 'no-store' });
          };
          if (a instanceof Promise) a.then(tell, e => { log('ERROR', method, '/mcp', e?.stack || e); tell({ code: 500, data: { error: 'The server stumbled. Nothing was changed.' } }); }); else tell(a);
          return;
        }
        if (method === 'GET' && waitForNews(parts, url, token, res, d => { if (!res.writableEnded && !res.destroyed) reply(200, d); })) return;
        reply(200, api({ method, parts, body, token }));
      } catch (e: any) {
        if (e instanceof Refusal) reply(e.code, { error: e.message });
        else { log('ERROR', method, door ? '/mcp' : url, e?.stack || e); reply(500, { error: 'The server stumbled. Nothing was changed.' }); }
      }
    });
  });
  const timer = setInterval(tick, 15000); timer.unref();

  return {
    server, tick, rooms,
    listen: (port: number, host: string) => new Promise<number>(ok => server.listen(port, host, () => ok((server.address() as any).port))),
    close: () => new Promise<void>(ok => { clearInterval(timer); for (const s of [...waiting.keys()]) wake(s); for (const s of [...ears.keys()]) stir(s); server.close(() => ok()); }),
  };
}
