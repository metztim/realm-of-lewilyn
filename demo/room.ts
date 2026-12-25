import { courierReady, dateStr, runCourier, type Game } from '../src/engine';
import { viewFor } from '../src/engine/view';
import { NO_STRATEGY, freshTable, journalled, mendStrategy, type Strategy, type Table, type Told } from '../src/net/table';
import { toldTo } from '../src/ui/link';
import type { Aide, Sight } from '../server/clerk';

// The practice table in one browser: what a game server does for one desk and its assistant, kept in this page. The
// assistant's tools are the server's own and get the same view of the house as they would there.

const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
export interface Kept { game: Game; table: Table; strategy: Strategy }

export class Room {
  game: Game; table: Table; strategy: Strategy; heard = 0;
  private eye: { what: string; id: number } | null = null;
  private sight: Sight | null = null;
  private ears = new Set<() => void>(); private quiet = 0;
  /** Whether the chat beside the page takes whatever is said at the screen as if it had been typed there. */
  near = false; spoke: (text: string) => void = () => {};
  /** Called after every change, so the screen can be drawn again. */
  changed: () => void = () => {};
  constructor(k: { game: Game } & Partial<Kept>) { this.game = k.game; this.table = k.table || freshTable(k.game.turn); this.strategy = k.strategy || NO_STRATEGY; }

  keep(): Kept { return { game: this.game, table: this.table, strategy: this.strategy }; }
  private at(): Table { if (this.table.turn !== this.game.turn) this.table = freshTable(this.game.turn, this.table.rev + 1); return this.table; }

  /** What the player's screen says. */
  tell(b: Told) {
    if (b.eye) this.eye = b.eye;
    this.table = toldTo(this.at(), b);
    if (b.strategy) this.strategy = mendStrategy(this.strategy, b.strategy);
    if (b.journal !== undefined) this.strategy = journalled(this.strategy, this.game.turn, dateStr(this.game), b.journal);
    const alone = !this.ears.size;
    if (Object.keys(b).some(k => k !== 'eye')) { this.stir(); this.changed(); }
    if (b.said && alone && this.near) { this.sight && (this.sight.said = this.table.said?.n || 0); this.spoke(b.said); }
  }
  /** The player did something: an assistant that waits for it hears of it. */
  stir() { this.quiet = 0; for (const fn of [...this.ears]) fn(); this.ears.clear(); }

  /** The chat stands beside the page and hears everything said here, for as long as it is there. */
  beside(on: boolean) { this.near = on; this.aide.lay({ ear: on ? Date.now() + 12 * 3600000 : 0 }); }

  aide: Aide = {
    game: 'TABLE', player: 'You', host: false,
    info: () => ({
      id: 'TABLE', name: this.game.name, status: this.game.over ? 'over' : 'running', turn: this.game.turn, maxTurns: this.game.maxTurns, date: dateStr(this.game),
      cadenceH: 0, nextAt: 0, hour: 0, tzOffset: 0, early: true, paused: false, world: false, days: [], regions: 1, houses: 1, locked: false, seats: [], open: [],
    }),
    view: () => { const g = this.game, v = copy(viewFor(g, g.player)); v.pos[g.player].orders = copy(g.pos[g.player].orders); v.sealed = g.sealed; return v; },
    desk: () => { const g = this.game; return { turn: g.turn, orders: copy(g.pos[g.player].orders), sealed: g.sealed, spent: {}, budgetMin: 0, regent: false }; },
    mail: () => [],
    put: d => {
      if (d.turn !== this.game.turn) throw Object.assign(new Error('The courier has already ridden. Read the new report first.'), { code: 409 });
      // a new object, so that the screen draws the desk again
      const g = this.game = { ...this.game };
      if (d.orders) g.pos[g.player].orders = copy(d.orders);
      if (d.sealed !== undefined) g.sealed = d.sealed;
      if (courierReady(g)) runCourier(g);
      this.aide.lay({});
    },
    write: () => { throw Object.assign(new Error('Nobody else plays at the practice table, so there is nobody to write to.'), { code: 409 }); },
    suggest: () => { throw Object.assign(new Error('The practice table keeps no book of suggestions.'), { code: 409 }); },
    suggestions: () => [],
    table: () => this.at(), strategy: () => this.strategy,
    lay: t => { const was = this.at(); this.heard = Date.now(); this.table = { ...was, ...t, turn: was.turn, rev: was.rev + 1 }; this.changed(); return this.table; },
    resolve: s => { this.strategy = s; return s; },
    eye: () => this.eye,
    last: () => this.sight,
    hark: ms => new Promise(ok => {
      const done = (heard: boolean) => { clearTimeout(id); this.ears.delete(fn); this.quiet = heard ? 0 : this.quiet + 1; this.aide.lay({ ear: this.near ? Date.now() + 12 * 3600000 : 0 }); ok({ heard, quiet: this.quiet }); };
      const fn = () => { setTimeout(() => done(true), 400); }, id = setTimeout(() => done(false), ms); this.ears.add(fn); this.aide.lay({ ear: Date.now() + ms });
    }),
    looked: () => {
      const t = this.at();
      this.sight = { turn: t.turn, orders: copy(this.game.pos[this.game.player].orders), eye: this.eye, taken: t.taken ? `${t.taken.key}:${t.taken.uids.join()}` : '', chapter: t.chapter, way: this.strategy.way, course: this.strategy.course, sealed: this.game.sealed, said: t.said?.n || 0, first: this.strategy.first || '' };
    },
  };
}
