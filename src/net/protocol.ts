import type { Game, Order } from '../engine/types';
import type { Lead } from '../engine/origins';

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
}

export interface NewGame {
  name: string; cadenceH: number; maxTurns: number; early: boolean;
  /** The hour the courier leaves, and the creator's offset from UTC in minutes (as Date.getTimezoneOffset gives it). */
  hour: number; tzOffset: number;
  word?: string; seed?: number; adminKey?: string;
  player: string; house: string; faction: number; arch: string; lead?: Lead;
  world?: boolean; days?: number[];
  /** A living world opened with no house of the opener's own. Whoever founds the first house becomes its host. */
  unfounded?: boolean;
}
/** `lead` is the head of the house as the player made them up: a name, a painted likeness, and what is said of them. */
export interface JoinLobby { player: string; house: string; faction: number; arch: string; lead?: Lead; word?: string }
export interface JoinRunning { player: string; pos: number; word?: string }
/** Founding a new house in a living world that is already running. */
export interface JoinWorld { player: string; house: string; faction: number; arch: string; lead?: Lead; word?: string }

export interface Joined { id: string; token: string }
export interface ServerInfo { name: string; version: number; needsKey: boolean; games: number; build?: string }
/** `you` is your house once the chronicle is open; `seat` is your place in info.seats. */
export interface Status { info: GameInfo; stamp: number; letters: number; you: number; seat: number; build?: string; /** Rises whenever the desk's assistant changes the orders or the seal, so an open desk reads them again. */ aide?: number }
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
