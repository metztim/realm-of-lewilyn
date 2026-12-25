import { createContext, type ComponentChildren } from 'preact';
import { useContext, useEffect, useState } from 'preact/hooks';
import { DIRS, SPECS, type Character, type Ev, type Force, type Game, type Order, type Position } from '../engine';
import type { GameInfo, Letter } from '../net/protocol';
import type { Role } from '../net/roles';
import type { Chapter, Strategy, Table, Told } from '../net/table';
import type { SeatRef } from './remote';
import type { Mate, Where } from '../net/firsts';
import type { Stranger } from './paint';
import type { Matter, Plan, Seat } from './advisors';
import type { Ahead } from './ahead';

export type Tab = 'council' | 'report' | 'orders' | 'reach' | 'heralds' | 'letters' | 'almanac';
/** What fills the stage: the map, or a closer look at one thing on it. */
export type Scene =
  | { k: 'map' }
  | { k: 'city'; id: number; part?: string }
  | { k: 'army'; id: number }
  | { k: 'char'; id: number }
  | { k: 'people' }
  | { k: 'house' }
  /** Whoever waits for an answer this month: at the gate, on the road, or past the firelight. */
  | { k: 'door' }
  /** A painted place with people of the house standing in it, while something is told. */
  | { k: 'stage'; cast?: number[]; art?: string }
  | { k: 'battle'; rep: number; i: number };

/** The line to the game server, when the chronicle is shared. */
export interface Net {
  seat: SeatRef; info: GameInfo; mail: Letter[];
  /** The server has stopped answering. Orders are kept on this desk until it does. */
  offline: boolean;
  /** The server now hands out a newer build of the game than this page runs. */
  stale?: boolean;
  unread: number; markRead: () => void;
  regent: boolean; setRegent: (v: boolean) => void;
  /** The desk changed: send it to the server after this many milliseconds. */
  changed: (ms?: number) => void;
  send: (scope: Letter['scope'], to: number[], text: string) => Promise<void>;
  host: (action: string, pos?: number) => Promise<void>;
  leave: () => Promise<void>;
}
/** The desk's side of the table it shares with an assistant. Without a server the table stands in this browser, and only the council sits at it. */
export interface TableLink {
  table: Table; strategy: Strategy;
  /** An assistant has a key to this desk. */
  seated: boolean;
  /** When the assistant last did something at the table, or 0. */
  heard: number;
  tell: (t: Told) => void;
}
export interface Pick { type: 'path' | 'spot'; key: string }

export interface UI {
  g: Game; P: Position; ver: number;
  /** Who sits beside the player, in what room, and what everything is called there: it follows from the kind of the house. */
  role: Role;
  /** The one beside the player, who also speaks where nobody else does, and who is speaking just now. */
  mate: Mate; talking: number;
  /** Where the first scene that is on is played, while the player is being shown round. */
  led: Where | '';
  /** Asks for the assistant’s key, or how the courier rides. */
  ask: (what: 'assistant' | 'courier') => void;
  /** Changes the game and saves it. */
  act: (fn: (g: Game) => void) => void;
  sel: [number, number] | null;
  select: (x: number, y: number, center?: boolean) => void;
  center: { x: number; y: number; n: number; s?: number; /** Only if it is out of sight. */ soft?: boolean } | null;
  /** Turns the chart to a place that is out of sight, and leaves it where it is otherwise. */
  look: (x: number, y: number) => void;
  /** The eye stands high above the whole chart. */
  eye: 'far' | null;
  /** Which of the things told of far places is being looked at on the chart. */
  word: number | null; hear: (id: number | null) => void;
  /** The page the books of the house are open at, or null while they are shut. */
  tab: Tab | null; setTab: (t: Tab | null) => void;
  draft: Order | null; setDraft: (o: Order | null) => void;
  editing: number | null; setEditing: (uid: number | null) => void;
  pick: Pick | null; setPick: (p: Pick | null) => void;
  compose: (who: number, code?: string) => void;
  locked: boolean;
  scene: Scene; open: (s: Scene) => void;
  /** The field force of the house that the map takes its commands for. */
  focus: number | null; setFocus: (id: number | null) => void;
  /** Gives an order at once: it takes the place of the order it supersedes, and a line says what was done. */
  give: (code: string, who: number, p?: Record<string, any>, say?: string) => void;
  strike: (uid: number) => void;
  say: (text: string, undo?: () => void) => void;
  net?: Net;
  /** What the player has told the council: the course of the house and its goals. */
  plan: Plan; setPlan: (p: Plan) => void;
  /** Who of the house speaks for the land, the host, the purse, and the name. */
  seats: Record<Seat, Character | undefined>;
  /** Every decision open this month, with the council's choices. Empty once the orders are sealed. */
  ms: Matter[];
  /** The table shared with an assistant, the strategy of the house, and the chapter of the month the player is at. */
  link: TableLink; chapter: Chapter; turnTo: (ch: Chapter) => void;
  /** The orders of the plan being weighed, drawn on the map and among the people before anyone gives them. */
  ghost: Order[]; setGhost: (os: Order[]) => void;
  /** A line said at the table by someone of the house, by nobody in particular (0), or by a stranger. */
  speak: (who: number, text: string, guest?: Stranger) => void;
  /** Whose choices lie on the table while the people of the house are on the stage. */
  person: number | null; setPerson: (id: number | null) => void;
  /** The months ahead as the orders on the desk stand, and when each goal would be reached. */
  ahead: Ahead;
  /** The tour of a month in pictures: which report, and which stop of it. Null when no tour is open. */
  recap: { rep: number; i: number } | null; tour: (rep: number | null, i?: number) => void;
  /** Asks whether to end the month. */
  seal: () => void;
  /** Plays a month's events back on the map. */
  play: (evs: Ev[]) => void;
  playing: { evs: Ev[]; n: number } | null;
  stopPlay: () => void;
  /** What a stop of the month's tale shows on the chart itself: its marches are walked once, and then stay drawn. */
  onChart: { evs: Ev[]; at: number[][]; n: number } | null; showOnChart: (evs: Ev[] | null, at?: number[][]) => void;
}

export const UICtx = createContext<UI>(null as any);
export const useUI = () => useContext(UICtx);

/** A button whose label sits on the cap-height centre of the shape. */
export function Btn(p: { onClick?: (e: MouseEvent) => void; kind?: 'primary' | 'quiet' | 'danger' | 'seal'; small?: boolean; disabled?: boolean; title?: string; children: ComponentChildren }) {
  return (
    <button type="button" class={`btn ${p.kind || ''} ${p.small ? 'small' : ''}`} onClick={p.onClick} disabled={p.disabled} title={p.title}>
      <span>{p.children}</span>
    </button>
  );
}
export function Pill(p: { tone?: string; title?: string; children: ComponentChildren }) {
  return <span class={`pill ${p.tone || ''}`} title={p.title}><span>{p.children}</span></span>;
}

/** The provinces a route passes through, starting after the force's own. */
export function walk(f: { x: number; y: number }, path: string): [number, number][] {
  const out: [number, number][] = []; let x = f.x, y = f.y;
  for (const ch of path) { const k = +ch - 1; if (!(k >= 0 && k < 8)) break; x += DIRS[k][0]; y += DIRS[k][1]; out.push([x, y]); }
  return out;
}

/** Where in the month an order is carried out: 0 basic, 1 actions before the march, 2 military before, 3 march, 4 military after, 5 actions after, 6 production. */
export function orderSlot(o: Order): number {
  const s = SPECS[o.code]; if (!s) return 0;
  if (s.phase === 'basic') return 0;
  if (s.phase === 'act') return (o.p.when || 'pre') === 'post' ? 5 : 1;
  if (s.phase === 'mil') return (o.p.when || 'post') === 'pre' ? 2 : 4;
  if (s.phase === 'move') return 3;
  return 6;
}
export const SLOT_NAMES = ['Basic orders', 'Character actions and trade, before the march', 'Military orders, before the march', 'The march', 'Military orders, after the march', 'Character actions and trade, after the march', 'Production'];

export { sponsorForce } from './rules';

/** Wraps province coordinates in the text in links that show them on the map. */
export function Linked(p: { t: string }) {
  const ui = useUI();
  const parts = p.t.split(/(\u2060\d{1,3},\d{1,3}|\b\d{1,2},\d{1,2}\b)/g);
  return (
    <>
      {parts.map((s, i) => {
        if (i % 2) {
          const [x, y] = s.replace('\u2060', '').split(',').map(Number);
          if (x < ui.g.w && y < ui.g.h) return <a key={i} class="coord" href="#" onClick={e => { e.preventDefault(); ui.select(x, y, true); }}>{s.replace('\u2060', '')}</a>;
        }
        return s;
      })}
    </>
  );
}

/** True while the window is as narrow as a phone, for pictures that are laid out differently there. */
export function useNarrow(max = 640): boolean {
  const [narrow, set] = useState(() => window.matchMedia(`(max-width: ${max}px)`).matches);
  useEffect(() => { const m = window.matchMedia(`(max-width: ${max}px)`), f = () => set(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [max]);
  return narrow;
}
