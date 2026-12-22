import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ARCHETYPES, FACTIONS } from '../engine';
import { courierAfter, type Book, type Desk, type DeskPlan, type Full, type Letter, type Look, type Status } from '../net/protocol';
import { glassOf } from './art';
import { Btn, type Net } from './ctx';
import { GameScreen } from './Game';
import { DeskPill, Twice } from './Letters';
import { Refused, api, saved, seats, unsent, type SeatRef } from './remote';
import { ReturnLink, SaveLink } from './Guide';
import { cadenceName, fmtWhen } from './store';

const readKey = (s: SeatRef) => `lewilyn-read:${s.server}#${s.id}`;
/** The assistant asked something within the last few minutes: it is at the table. */
const hereNow = (at: number | undefined, within = 4 * 60000) => !!at && Date.now() - at < within;

/** A seat in a shared chronicle: keeps the desk in step with the server, and shows the lobby or the game. */
export function SharedGame(p: { seat: SeatRef; onClose: () => void }) {
  const seat = p.seat;
  const [full, setFull] = useState<Full | null>(null);
  const [gone, setGone] = useState('');
  const [offline, setOffline] = useState(false);
  const [stale, setStale] = useState(false);
  const build = useRef('');
  const [regent, setRegentState] = useState(false);
  const [nudge, setNudge] = useState(() => !saved.has(seat));
  const [read, setRead] = useState(() => +(localStorage.getItem(readKey(seat)) || 0));
  const cur = useRef<Full | null>(null); cur.current = full;
  const reg = useRef(false);
  const timer = useRef<any>(null), busy = useRef(false), dirty = useRef(false), dead = useRef(false), seen = useRef('');
  const [plan, setPlanState] = useState<DeskPlan | null>(null), [book, setBookState] = useState<Book | null>(null);

  const fail = (e: unknown) => {
    if (e instanceof Refused && (e.code === 401 || e.code === 404)) { setGone(e.message); dead.current = true; }
    else setOffline(true);
  };
  const load = async () => {
    const f = await api.full(seat);
    if (f.view) {
      // Orders written here that the server never confirmed are put back on the desk and sent again.
      const u = unsent.get(seat);
      if (u && u.turn === f.view.turn) {
        if (u.orders) f.view.pos[f.you] = { ...f.view.pos[f.you], orders: u.orders };
        if (u.sealed !== undefined) f.view.sealed = u.sealed;
        dirty.current = true; clearTimeout(timer.current); timer.current = setTimeout(push, 300);
      } else if (u) unsent.clear(seat);
      seats.keep({ ...seat, name: f.info.name, house: f.view.pos[f.you].name });
    }
    reg.current = f.desk.regent; setRegentState(f.desk.regent);
    setPlanState(f.desk.plan || { course: '', goals: [] }); setBookState(f.desk.book || { intent: '', limits: '', entries: [] });
    seen.current = ''; setOffline(false); setFull(f);
  };
  const onStatus = async (st: Status) => {
    const f = cur.current; setOffline(false);
    // The server hands out a newer game than this page is running: offer a reload (only a page that came from that server can get it that way).
    if (st.build) { if (!build.current) build.current = st.build; else if (st.build !== build.current && location.origin === seat.server) setStale(true); }
    if (!f || st.info.turn !== f.info.turn || st.info.status !== f.info.status || st.you !== f.you) return load();
    // The desk's assistant has written orders or sealed since this page last read the desk: read it again, unless the player is writing this moment.
    if ((st.aide || 0) !== (f.aide || 0) && !dirty.current) return load();
    let mail = f.mail;
    if (st.letters !== f.mail.length) { try { mail = await api.mail(seat); } catch { /* next time */ } }
    const now = cur.current;
    if (now && now.info.turn === st.info.turn) {
      if (now.view) now.view.nextAt = st.info.nextAt;
      // With an assistant at the table this is asked every second or two. The desk is drawn again only when something changed.
      const sig = JSON.stringify([st.info, st.stamp, st.letters, st.seat, st.sitting || 0, st.point?.n || 0, hereNow(st.aideAt), mail.length]);
      if (sig === seen.current) return;
      seen.current = sig;
      setFull({ ...now, info: st.info, stamp: st.stamp, letters: st.letters, seat: st.seat, mail, aideAt: st.aideAt, sitting: st.sitting, point: st.point });
    }
  };
  /** Sends one part of the desk that is not the orders: the course, the book, or where the player is looking. */
  const tell = (part: Partial<Desk>, quiet = false) => {
    const g = cur.current?.view; if (!g || dead.current || cur.current?.info.status !== 'running') return;
    api.desk(seat, { turn: g.turn, ...part }).then(st => { if (!quiet) onStatus(st); }).catch(() => { /* the next one will do */ });
  };
  const deskNow = (): Partial<Desk> | null => {
    const g = cur.current?.view; if (!g) return null;
    return { turn: g.turn, orders: g.pos[g.player].orders, sealed: g.sealed, spent: g.spent, budgetMin: g.budgetMin || 0, regent: reg.current };
  };
  async function push() {
    const d = deskNow();
    if (!d || dead.current) return;
    if (busy.current) { clearTimeout(timer.current); timer.current = setTimeout(push, 400); return; }
    busy.current = true; dirty.current = false;
    try {
      const st = await api.desk(seat, d);
      if (!dirty.current) unsent.clear(seat);
      await onStatus(st);
    } catch (e) {
      if (e instanceof Refused && e.code === 409) { unsent.clear(seat); try { await load(); } catch (x) { fail(x); } }
      else { dirty.current = true; fail(e); }
    } finally { busy.current = false; }
  }
  const changed = (ms = 600) => {
    const d = deskNow(); if (!d || cur.current?.info.status !== 'running') return;
    unsent.set(seat, { turn: d.turn, orders: d.orders, sealed: d.sealed });
    dirty.current = true; clearTimeout(timer.current); timer.current = setTimeout(push, ms);
  };

  useEffect(() => {
    load().catch(fail);
    const poll = async () => {
      if (dead.current) return;
      try { await onStatus(await api.status(seat)); if (dirty.current && !busy.current) push(); } catch (e) { fail(e); }
    };
    // Alone at the desk, a look every quarter minute is enough. With an assistant at the table the desk listens closely,
    // so that what the assistant writes and shows is on the screen while it is still speaking of it.
    let id: any, stop = false;
    const loop = async () => {
      await poll();
      if (stop) return;
      const f = cur.current, quick = !!f && document.visibilityState === 'visible' && hereNow(f.aideAt, 10 * 60000);
      id = setTimeout(loop, quick ? 1500 : 15000);
    };
    id = setTimeout(loop, 1500);
    const wake = () => { if (document.visibilityState === 'visible') poll(); };
    document.addEventListener('visibilitychange', wake); window.addEventListener('focus', wake);
    // Leaving the desk: whatever is still unsent goes to the server now, not at the next visit.
    return () => { stop = true; clearTimeout(id); clearTimeout(timer.current); if (dirty.current && !dead.current) push(); document.removeEventListener('visibilitychange', wake); window.removeEventListener('focus', wake); };
  }, [seat.server, seat.id, seat.token]);

  const you = full?.you || 0;
  const net: Net | undefined = useMemo(() => full ? {
    seat, info: full.info, mail: full.mail, offline, regent, stale,
    unread: full.mail.filter(l => l.id > read && l.from !== you).length,
    markRead: () => { const top = full.mail.reduce((m, l) => Math.max(m, l.id), 0); if (top > read) { localStorage.setItem(readKey(seat), String(top)); setRead(top); } },
    setRegent: v => { reg.current = v; setRegentState(v); changed(0); },
    changed,
    send: async (scope: Letter['scope'], to: number[], text: string) => { await onStatus(await api.write(seat, { scope, to, text })); },
    host: async (action: string, pos?: number) => { await onStatus(await api.host(seat, action, pos)); },
    leave: async () => { await api.leave(seat); seats.drop(seat); dead.current = true; p.onClose(); },
    aide: { has: !!full.info.seats[full.seat]?.aide, here: hereNow(full.aideAt), sitting: full.sitting || null, point: full.point || null },
    plan: plan || { course: '', goals: [] },
    setPlan: (v: DeskPlan) => { setPlanState(v); tell({ plan: v }); },
    book: book || { intent: '', limits: '', entries: [] },
    setBook: (b: { intent?: string; limits?: string }) => { setBookState(o => ({ intent: b.intent ?? o?.intent ?? '', limits: b.limits ?? o?.limits ?? '', entries: o?.entries || [] })); tell({ book: b as Book }); },
    look: (l: Omit<Look, 'at'>) => tell({ look: l as Look }, true),
  } : undefined, [full, offline, regent, read, stale, plan, book]);

  if (gone) return (
    <div class="menu"><div class="menu-inner">
      <h1>The seat is gone</h1>
      <p class="lede">{gone}</p>
      <div class="actions"><Btn kind="primary" onClick={() => { seats.drop(seat); p.onClose(); }}>Take it off my shelf</Btn><Btn kind="quiet" onClick={p.onClose}>Back</Btn></div>
    </div></div>
  );
  if (!full || !net) return (
    <div class="menu"><div class="menu-inner">
      <h1>{seat.name || 'A shared chronicle'}</h1>
      <p class="lede">{offline ? `The game server at ${seat.server} does not answer. This desk will keep asking.` : 'Asking the game server…'}</p>
      <div class="actions"><Btn kind="quiet" onClick={p.onClose}>Back</Btn></div>
    </div></div>
  );
  const keep = nudge && <SaveLink seat={{ ...seat, name: full.info.name }} onDone={() => setNudge(false)} />;
  if (!full.view) return <><Lobby net={net} seat={full.seat} onClose={p.onClose} />{keep}</>;
  return <><GameScreen key={seat.id} g={full.view} net={net} onClose={p.onClose} hold={!!keep} />{keep}</>;
}

/** Before the chronicle opens: who has sat down, and the host's button to begin. */
function Lobby(p: { net: Net; seat: number; onClose: () => void }) {
  const { net } = p, info = net.info;
  const [err, setErr] = useState('');
  const mine = info.seats[p.seat] || info.seats[0];
  const host = info.seats.find(s => s.host);
  const isHost = !!host && host === mine;
  const run = (fn: () => Promise<void>) => async () => { setErr(''); try { await fn(); } catch (e: any) { setErr(e?.message || 'That could not be done.'); } };
  const free = 12 - info.seats.length;
  return (
    <div class="menu"><div class="menu-inner">
      <header>
        <h1>{info.name}</h1>
        <p class="lede">The chronicle has not opened yet. {isHost ? 'Wait for the others to sit down, then open it. Houses nobody takes are run by their stewards, and a latecomer can take one over at any time.' : `${host?.player || 'The host'} opens the chronicle when the table is ready.`}</p>
      </header>
      {net.offline && <div class="note warn">The game server does not answer. This desk keeps asking.</div>}
      <section>
        <h2>At the table</h2>
        <div class="tblwrap"><table>
          <thead><tr><th>House</th><th>Faction</th><th>Kind of house</th><th>At the desk</th><th /></tr></thead>
          <tbody>{info.seats.map((s, i) => (
            <tr key={i} class={s === mine ? 'me' : ''}>
              <td>{s.house}</td>
              <td><span class="dot" style={{ background: glassOf(s.faction) }} /> {FACTIONS[s.faction].name}</td>
              <td>{ARCHETYPES[s.arch]?.name}</td>
              <td>{s.player}{s.host ? ' (host)' : ''}</td>
              <td><DeskPill s={s} running={false} /></td>
            </tr>))}</tbody>
        </table></div>
        <p class="muted">{free} of the twelve houses are still free. {cadenceName(info.cadenceH)}{info.cadenceH > 0 ? '' : ': the courier rides when every desk has sealed'}. {info.maxTurns} turns.</p>
      </section>
      <section>
        <h2>Bring the others in</h2>
        <p>Give them the server’s address and the chronicle’s code{info.locked ? ', and tell them the word' : ''}. They open the address in a browser, or type it into The Realm of Lewilyn under “Join a shared chronicle”.</p>
        <div class="form">
          <div class="row"><span class="lbl">Server</span><input type="text" readOnly value={net.seat.server} onFocus={e => (e.target as HTMLInputElement).select()} /></div>
          <div class="row"><span class="lbl">Chronicle code</span><input type="text" readOnly value={info.id} onFocus={e => (e.target as HTMLInputElement).select()} /></div>
          <ReturnLink seat={net.seat} onErr={setErr} />
        </div>
        <p class="muted small">The return link is yours alone, not for the others. It lets you sit down at this seat from any browser or device.</p>
      </section>
      <div class="actions">
        {isHost && <Btn kind="seal" onClick={run(() => net.host('start'))}>Open the chronicle with {info.seats.length} {info.seats.length === 1 ? 'desk' : 'desks'}</Btn>}
        <Btn kind="quiet" onClick={p.onClose}>Back to the shelf</Btn>
        <Twice big label={isHost ? 'Withdraw the chronicle' : 'Give up my seat'} sure={isHost ? 'Withdraw it for everyone at the table' : 'Give up the seat for good'} onDo={run(net.leave)} />
        {err && <span class="warn">{err}</span>}
      </div>
      {info.cadenceH > 0 && <p class="muted small" style={{ marginTop: '12px' }}>If the chronicle is opened now, the first courier rides {fmtWhen(courierAfter(Date.now(), info.cadenceH, info.hour, info.tzOffset))} by this computer’s clock.</p>}
    </div></div>
  );
}
