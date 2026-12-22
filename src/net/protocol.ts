import type { Game, Order } from '../engine/types';

// What the game server and a desk say to each other. Plain JSON over HTTP; a desk asks, the server answers.

export interface SeatInfo {
  /** The house this person plays. 0 while the chronicle has not opened. */
  pos: number;
  player: string; house: string; faction: number; arch: string;
  host: boolean; sealed: boolean;
  /** Months in a row in which this desk wrote nothing. From three on, the steward writes for the house. */
  missed: number;
  alive: boolean;
  /** The player has brought an assistant to this desk. Every desk can see who has. */
  aide?: boolean;
}
/** A house the computer runs, which a newcomer may take over. */
export interface OpenHouse { pos: number; name: string; faction: number; arch: string; renown: number }

export interface GameInfo {
  id: string; name: string;
  status: 'lobby' | 'running' | 'over';
  turn: number; maxTurns: number; date: string;
  cadenceH: number; nextAt: number;
  /** The hour the courier leaves, in the host's own time, and the host's offset from UTC in minutes. */
  hour: number; tzOffset: number;
  /** The courier leaves as soon as every desk has sealed. */
  early: boolean;
  paused: boolean;
  /** A living world: no last turn, no lobby, and a newcomer may found a house of their own. */
  world: boolean;
  /** The weekdays the courier rides on (0 is Sunday), in the host's own time. Empty when the pace is a plain number of days. */
  days: number[];
  regions: number; houses: number;
  /** A word is needed to join. */
  locked: boolean;
  seats: SeatInfo[];
  open: OpenHouse[];
}

export interface Letter {
  id: number; at: number; turn: number;
  /** The house that wrote it. */
  from: number;
  /** 'all' is a proclamation, 'faction' goes to the writer's own faction, 'house' to the houses in `to`. */
  scope: 'all' | 'faction' | 'house';
  to: number[];
  text: string;
}

export interface Desk {
  turn: number; orders: Order[]; sealed: boolean;
  spent: Record<number, number>; budgetMin: number;
  /** Let the steward write the orders in any month this desk is left empty. */
  regent: boolean;
  /** The course of the house and its goals. Kept with the desk, so the player's assistant advises towards the same course the screen shows. */
  plan?: DeskPlan;
  /** The house book: what the house is trying to do, in the player's words, and a line for each month at the table. */
  book?: Book;
  /** What the player's screen shows. Only ever sent by the desk; the server keeps it for the assistant. */
  look?: Look;
}

/** What the player has told the council: the course of the house, and goals added from other courses. */
export interface DeskPlan { course: string; goals: string[] }

// ---------------------------------------------------------------- a month at the table with an assistant
/** The five parts of a month at the table, in the order they are taken. */
export type Beat = 'courier' | 'course' | 'moves' | 'keeping' | 'seal';
export const BEATS: Beat[] = ['courier', 'course', 'moves', 'keeping', 'seal'];
export const BEAT_NAME: Record<Beat, string> = { courier: 'The courier', course: 'The course', moves: 'The moves', keeping: 'The keeping', seal: 'The seal' };
export const BEAT_ASKS: Record<Beat, string> = { courier: 'What happened?', course: 'Is the plan still sound?', moves: 'What do we do?', keeping: 'The rest, and the fine print', seal: 'Check, and seal' };
/** How the player wants the month taken: the assistant rules in their name, the council sits with them and walks the month in order, or the assistant waits to be asked. */
export type SitMode = 'rule' | 'sit' | 'call';
export const MODE_NAME: Record<SitMode, string> = { rule: 'Rule in my name', sit: 'Sit with me', call: 'At my call' };
/** Where a sitting stands. It belongs to one month: when the courier rides, a new one begins. */
export interface Sitting { turn: number; mode: SitMode; beat: Beat | ''; done: Beat[]; at: number }
/** Something the assistant asks the player's screen to show. `n` rises with each new one. */
export interface Pointer {
  n: number; at: number;
  /** The month it was made in. A pointer does not outlive its month. */
  turn?: number;
  what: 'map' | 'holding' | 'force' | 'person' | 'house' | 'month' | 'battle' | 'playback' | 'orders' | 'report';
  id?: number; x?: number; y?: number;
  /** For the month in pictures: the key of the stop. */
  stop?: string;
  /** A few words shown with it, so the player knows why the screen moved. */
  note?: string;
}
/** What the player's screen shows, as the desk last told the server. */
export interface Look { at: number; what: string; id?: number; x?: number; y?: number; stop?: string; tab?: string }
export interface BookEntry { turn: number; date: string; at: number; text: string }
export interface Book {
  /** What the house is trying to do over the coming months, in the player's own words. */
  intent: string;
  /** What the assistant may and may not do when it rules in the player's name. */
  limits: string;
  /** A line or two for each month at the table, newest last. */
  entries: BookEntry[];
}

export interface NewGame {
  name: string; cadenceH: number; maxTurns: number; early: boolean;
  /** The hour the courier leaves, and the creator's offset from UTC in minutes (as Date.getTimezoneOffset gives it). */
  hour: number; tzOffset: number;
  word?: string; seed?: number; adminKey?: string;
  player: string; house: string; faction: number; arch: string;
  world?: boolean; days?: number[];
  /** A living world opened with no house of the opener's own. Whoever founds the first house becomes its host. */
  unfounded?: boolean;
}
export interface JoinLobby { player: string; house: string; faction: number; arch: string; word?: string }
export interface JoinRunning { player: string; pos: number; word?: string }
/** Founding a new house in a living world that is already running. */
export interface JoinWorld { player: string; house: string; faction: number; arch: string; word?: string }

export interface Joined { id: string; token: string }
export interface ServerInfo { name: string; version: number; needsKey: boolean; games: number; build?: string }
/** `you` is your house once the chronicle is open; `seat` is your place in info.seats. */
export interface Status {
  info: GameInfo; stamp: number; letters: number; you: number; seat: number; build?: string;
  /** Rises whenever the desk's assistant changes the orders, the seal, the course, or the book, so an open desk reads them again. */
  aide?: number;
  /** When the desk's assistant last asked anything. 0 when it never has, or when no assistant is seated. */
  aideAt?: number;
  /** The month at the table, as the assistant last left it. */
  sitting?: Sitting | null;
  /** What the assistant last asked the screen to show. */
  point?: Pointer | null;
}
/** Whether a desk has an assistant's key, and when the assistant last asked anything. `token` is there only in the answer that made the key. */
export interface AideInfo { has: boolean; usedAt: number; token?: string }
/** A note for the host on how the game could be better, written by a player's assistant at the player's word. It changes nothing by itself. */
export interface Suggestion { at: number; game: string; turn: number; house: string; player: string; kind: string; title: string; text: string; build?: string }
export interface Full extends Status { view: Game | null; desk: Desk; mail: Letter[] }

export const PROTOCOL = 2;
export const WORLD_DESKS = 24;

/** The next time the courier leaves: the host's hour, then every N days for the slower paces, or on the next of the named weekdays. 0 for an untimed chronicle. */
export function courierAfter(now: number, cadenceH: number, hour: number, tzOffset: number, days?: number[]): number {
  if (cadenceH <= 0) return 0;
  const shift = -tzOffset * 60000;
  const d = new Date(now + shift); d.setUTCHours(hour, 0, 0, 0);
  let t = d.getTime() - shift;
  if (t <= now) t += 86400000;
  if (days && days.length) { for (let i = 0; i < 7 && !days.includes(new Date(t + shift).getUTCDay()); i++) t += 86400000; return t; }
  return t + (Math.max(1, Math.round(cadenceH / 24)) - 1) * 86400000;
}
