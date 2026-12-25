import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { dateStr, type Game, type Position } from '../engine';
import { NO_STRATEGY, freshTable, journalled, line, mendStrategy, type Strategy, type Table, type TableNews, type Told } from '../net/table';
import type { TableLink } from './ctx';
import { Refused, api, type SeatRef } from './remote';
import { planStore } from './store';

// The desk's side of the table. In a shared chronicle the table stands on the server, where an assistant can sit at it:
// the desk keeps one question open there and hears at once when something is laid down. In a chronicle on this machine
// the table and the strategy of the house stand in this browser.

const houseKey = (g: Game, P: Position) => `lewilyn-house:${g.name}:${P.name}`;
const houseStore = {
  get: (g: Game, P: Position): Strategy => { try { const v = JSON.parse(localStorage.getItem(houseKey(g, P)) || 'null'); return v ? { ...NO_STRATEGY, ...v } : { ...NO_STRATEGY, ...planStore.get(g, P) }; } catch { return NO_STRATEGY; } },
  set: (g: Game, P: Position, s: Strategy) => { try { localStorage.setItem(houseKey(g, P), JSON.stringify(s)); } catch { /* no storage here */ } },
};

/** What the desk says, laid over the table as it stands. The server does the same with its own copy. */
export function toldTo(t: Table, b: Told): Table {
  let out = t;
  if (b.chapter && b.chapter !== t.chapter) out = { ...out, chapter: b.chapter };
  if (b.clear) out = { ...out, plans: [], question: '', taken: null };
  if (b.taken !== undefined) out = { ...out, taken: b.taken ? { ...b.taken, by: 'desk' } : null };
  if (b.said !== undefined) { const text = line(b.said, 300); if (text) out = { ...out, said: { n: (t.said?.n || 0) + 1, of: t.say?.n || 0, text } }; }
  return out;
}

/** A table that stands in this browser. */
export function useLocalLink(g: Game, P: Position): TableLink {
  const [table, setTable] = useState(() => freshTable(g.turn)), [strategy, setStrategy] = useState(() => houseStore.get(g, P));
  useEffect(() => { setTable(t => (t.turn === g.turn ? t : freshTable(g.turn, t.rev + 1))); }, [g.turn]);
  return useMemo(() => ({
    table, strategy, seated: false, heard: 0,
    tell: b => {
      setTable(t => toldTo(t, b));
      if (!b.strategy && b.journal === undefined) return;
      setStrategy(s => { let n = b.strategy ? mendStrategy(s, b.strategy) : s; if (b.journal !== undefined) n = journalled(n, g.turn, dateStr(g), b.journal); houseStore.set(g, P, n); return n; });
    },
  }), [table, strategy, g, P]);
}

/** The table on a game server. While an assistant has a key, the desk waits there for news; `onAide` is called when the assistant wrote on the desk itself. Undefined until the server has answered, and for good if it knows of no table. */
export function useServerLink(seat: SeatRef, on: boolean, seated: boolean, turn: number, onAide: (aide: number) => void, settled: () => Promise<void>): TableLink | undefined {
  const [news, setNews] = useState<TableNews | null>(null), [heard, setHeard] = useState(0);
  const rev = useRef(-1), call = useRef(onAide), desk = useRef(settled), eye = useRef<ReturnType<typeof setTimeout> | null>(null); call.current = onAide; desk.current = settled;
  const take = (n: TableNews, theirs: boolean) => { if (n.table.rev < rev.current) return; if (theirs && rev.current >= 0 && n.table.rev > rev.current) setHeard(Date.now()); rev.current = n.table.rev; setNews(n); if (theirs) call.current(n.aide); };
  useEffect(() => { if (on) api.table(seat).then(n => take(n, false)).catch(() => { /* the desk's own polling says when the server is gone */ }); }, [seat.server, seat.id, seat.token, on, turn]);
  useEffect(() => {
    if (!on || !seated) return;
    let live = true, wait = 1000;
    (async () => {
      while (live) {
        try {
          if (rev.current < 0) { await new Promise(ok => setTimeout(ok, 500)); if (rev.current < 0) take(await api.table(seat), false); continue; }
          const n = await api.table(seat, rev.current); if (!live) return;
          wait = 1000; if (n.table.rev !== rev.current) take(n, true);
        } catch (e) { if (e instanceof Refused && e.code < 500) return; await new Promise(ok => setTimeout(ok, wait)); wait = Math.min(30000, wait * 2); }
      }
    })();
    return () => { live = false; };
  }, [seat.server, seat.id, seat.token, on, seated]);
  return useMemo(() => {
    if (!news) return undefined;
    const send = (b: Told) => { api.tellTable(seat, b).then(n => { if (n.table.rev >= rev.current) take(n, false); }).catch(() => { /* told again with the next change */ }); };
    return {
      table: news.table, strategy: news.strategy, seated, heard,
      tell: b => {
        // where the player looks changes with every click: only where they come to rest is told
        if (Object.keys(b).length === 1 && b.eye) { if (!seated) return; if (eye.current) clearTimeout(eye.current); eye.current = setTimeout(() => send(b), 500); return; }
        setNews(n => (n ? { ...n, table: toldTo(n.table, b), strategy: b.strategy ? mendStrategy(n.strategy, b.strategy) : n.strategy } : n));
        // a plan taken here puts orders on the desk: they reach the server before the word that it was taken
        if (b.taken) desk.current().then(() => send(b)); else send(b);
      },
    };
  }, [news, seated, heard, seat.server, seat.id, seat.token]);
}
