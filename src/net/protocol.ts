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
}
/** A house the computer runs, which a newcomer may take over. */
export interface OpenHouse { pos: number; name: string; faction: number; arch: string; renown: number }

export interface GameInfo {
  id: string; name: string;
  status: 'lobby' | 'running' | 'over';
  turn: number; maxTurns: number; date: string;
  cadenceH: number; nextAt: number;
  /** The courier leaves as soon as every desk has sealed. */
  early: boolean;
  paused: boolean;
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
  player: string; house: string; faction: number; arch: string;
}
export interface JoinLobby { player: string; house: string; faction: number; arch: string; word?: string }
export interface JoinRunning { player: string; pos: number; word?: string }

export interface Joined { id: string; token: string }
export interface ServerInfo { name: string; version: number; needsKey: boolean; games: number }
export interface Status { info: GameInfo; stamp: number; letters: number; you: number }
export interface Full extends Status { view: Game | null; desk: Desk; mail: Letter[] }

export const PROTOCOL = 1;
