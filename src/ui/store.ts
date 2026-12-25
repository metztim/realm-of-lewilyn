import { dateStr, type Game, type Position } from '../engine';
import type { Plan } from './advisors';

/** Where chronicles are kept: files in the desktop app, localStorage in a browser. */
export interface Desk {
  list(): Promise<string[]>;
  read(name: string): Promise<string | null>;
  write(name: string, data: string): Promise<boolean>;
  remove(name: string): Promise<boolean>;
}

const PREFIX = 'lewilyn:';
const local: Desk = {
  async list() { return Object.keys(localStorage).filter(k => k.startsWith(PREFIX)).map(k => k.slice(PREFIX.length)); },
  async read(n) { return localStorage.getItem(PREFIX + n); },
  async write(n, d) { localStorage.setItem(PREFIX + n, d); return true; },
  async remove(n) { localStorage.removeItem(PREFIX + n); return true; },
};
export const desk: Desk = (globalThis as any).desk ?? local;
export const isDesktop = !!(globalThis as any).desk;

export const safeName = (name: string) => name.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 60) || 'chronicle';

export interface Summary {
  file: string; name: string; house: string; faction: number; turn: number; maxTurns: number; date: string;
  cadenceH: number; nextAt: number; sealed: boolean; over: boolean;
  /** The kind of house, and who leads it. */
  arch: string; lead: string;
}

export async function listChronicles(): Promise<Summary[]> {
  const out: Summary[] = [];
  for (const file of await desk.list()) {
    try {
      const g = JSON.parse((await desk.read(file)) || 'null') as Game | null;
      if (!g || !g.pos) continue;
      const P = g.pos[g.player], lead = Object.values(g.chars).find(c => c.pos === P.id && c.main);
      out.push({ arch: P.arch, lead: lead?.name || '', file, name: g.name, house: P.name, faction: P.faction, turn: g.turn, maxTurns: g.maxTurns, date: dateStr(g), cadenceH: g.cadenceH, nextAt: g.nextAt, sealed: g.sealed, over: !!g.over });
    } catch { /* an unreadable file is left alone and not listed */ }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export async function loadChronicle(file: string): Promise<Game | null> {
  const raw = await desk.read(file);
  if (!raw) return null;
  const g = JSON.parse(raw) as Game;
  // Chronicles written before houses kept their own reports: move the one shelf of reports to the player's house.
  const old = (g as any).reports;
  for (const P of g.pos) P.reports ||= [];
  if (Array.isArray(old)) { g.pos[g.player].reports = old; delete (g as any).reports; }
  return g;
}

let timer: any = null;
let pending: Game | null = null;
export function saveSoon(g: Game) {
  pending = g;
  if (timer) return;
  timer = setTimeout(() => { timer = null; flush(); }, 500);
}
export async function flush() {
  if (!pending) return;
  const g = pending; pending = null;
  await desk.write(safeName(g.name), JSON.stringify(g));
}

export function fmtDur(ms: number): string {
  if (ms <= 0) return 'now';
  const m = Math.ceil(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  if (d > 0) return `${d} d ${h} h`;
  if (h > 0) return `${h} h ${mm} min`;
  return `${mm} min`;
}
export function fmtWhen(t: number): string {
  const d = new Date(t), now = new Date(), tom = new Date(now.getTime() + 86400000);
  const day = d.toDateString() === now.toDateString() ? 'today' : d.toDateString() === tom.toDateString() ? 'tomorrow' : 'on ' + d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day} at ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`;
}
export const cadenceName = (h: number) => h <= 0 ? 'Untimed' : h <= 24 ? 'One turn a day' : h <= 72 ? 'One turn every three days' : h <= 84 ? 'Two turns a week' : 'One turn a week';
/** "turn 4 of 36", or just "turn 4" in a living world, which has no last turn. */
export const turnLine = (turn: number, max: number) => max > 0 ? `turn ${Math.min(turn, max)} of ${max}` : `turn ${turn}`;

const planKey = (g: Game, P: Position) => `lewilyn-plan:${g.name}:${P.name}`;
/** The course and goals an older build kept in this browser. They now stand with the strategy of the house. */
export const planStore = {
  get: (g: Game, P: Position): Plan => { try { const v = JSON.parse(localStorage.getItem(planKey(g, P)) || 'null'); return { course: String(v?.course || ''), goals: Array.isArray(v?.goals) ? v.goals.map(String) : [] }; } catch { return { course: '', goals: [] }; } },
};
