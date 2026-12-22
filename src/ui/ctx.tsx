import { createContext, type ComponentChildren } from 'preact';
import { useContext, useEffect, useState } from 'preact/hooks';
import { DIRS, SPECS, type Character, type Ev, type Force, type Game, type Order, type Position } from '../engine';
import type { Book, DeskPlan, GameInfo, Letter, Look, Pointer, Sitting } from '../net/protocol';
import type { SeatRef } from './remote';
import type { Matter, Plan, Seat } from './advisors';
import type { Ahead } from './ahead';

export type Tab = 'council' | 'report' | 'orders' | 'reach' | 'heralds' | 'letters' | 'almanac';
/** What fills the stage: the map, or a closer look at one thing on it. */
export type Scene =
  | { k: 'map' }
  | { k: 'city'; id: number; part?: string }
  | { k: 'army'; id: number }
  | { k: 'char'; id: number }
  | { k: 'house' }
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
  /** The player's assistant, when one is seated at this desk. */
  aide: {
    /** An assistant has a key to this desk. */
    has: boolean;
    /** It has asked something in the last few minutes: it is at the table now. */
    here: boolean;
    /** The month at the table, as the assistant last left it. */
    sitting: Sitting | null;
    /** What the assistant last asked the screen to show. */
    point: Pointer | null;
  };
  /** The course of the house and the house book, kept with the desk on the server so the assistant reads the same ones. */
  plan: DeskPlan; setPlan: (p: DeskPlan) => void;
  book: Book; setBook: (b: { intent?: string; limits?: string }) => void;
  /** Tells the server what the screen shows, for the assistant. */
  look: (l: Omit<Look, 'at'>) => void;
}
export interface Pick { type: 'path' | 'spot'; key: string }

export interface UI {
  g: Game; P: Position; ver: number;
  /** Changes the game and saves it. */
  act: (fn: (g: Game) => void) => void;
  sel: [number, number] | null;
  select: (x: number, y: number, center?: boolean) => void;
  center: { x: number; y: number; n: number } | null;
  tab: Tab; setTab: (t: Tab) => void;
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
  /** The stop of the inspection the player is at, or null when no inspection is under way. */
  round: number | null; walk: (i: number | null) => void;
  /** The months ahead as the orders on the desk stand, and when each goal would be reached. */
  ahead: Ahead;
  /** The tour of a month in pictures: which report, and which stop of it. Null when no tour is open. */
  recap: { rep: number; i: number } | null; tour: (rep: number | null, i?: number) => void;
  /** Asks whether to end the month. */
  seal: () => void;
  /** The desk is kept quiet: the council sits in the chat, so its advice, the forecasts, and the explaining words are left off the screen. */
  quiet: boolean;
  /** Orders the assistant has just written, to be marked where the orders are listed. */
  fresh: number[];
  /** Plays a month's events back on the map. */
  play: (evs: Ev[]) => void;
  playing: { evs: Ev[]; n: number } | null;
  stopPlay: () => void;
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

export { sponsorForce } from './can';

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
export function useNarrow(max = 820): boolean {
  const [narrow, set] = useState(() => window.matchMedia(`(max-width: ${max}px)`).matches);
  useEffect(() => { const m = window.matchMedia(`(max-width: ${max}px)`), f = () => set(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [max]);
  return narrow;
}
