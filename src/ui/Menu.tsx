import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { ARCHETYPES, FACTIONS, createGame, createWorld, type Game } from '../engine';
import type { GameInfo, ServerInfo, Status } from '../net/protocol';
import { roleOf } from '../net/roles';
import { Shield } from './art';
import { Btn, Pill } from './ctx';
import { Icon } from './Act';
import { ART } from './pictures';
import { roomUrl } from './paint';
import { ModeSwitch, useDark } from './theme';
import { Doors, Maker, type Made } from './Maker';
import { Refused, api, cleanServer, homeServer, lastServer, myName, parseSeatKey, seats, type SeatRef } from './remote';
import { cadenceName, desk, fmtWhen, isDesktop, listChronicles, loadChronicle, safeName, type Summary } from './store';
import './start.css';

// The way in. The realm lies there, and on the table before it the tales already begun, as cards, and one that is still
// blank. Whoever takes the blank one is asked who they are before anything else: how it is played, with whom and how
// fast, has an answer that suits a newcomer, and stands under one word for whoever wants another.

/** How a new chronicle is played: with whom, in which world, and how fast. */
interface Manner { shared: boolean; world: boolean; pace: number; days: number; turns: number; budget: number; seed: number; name: string; hour: number; early: boolean; word: string; adminKey: string }
const PACES: [number, string, string][] = [[0, 'At my own pace', 'The month turns when you seal it.'], [24, 'A turn a day', 'The courier leaves at four each morning.'], [72, 'Every three days', 'Two sittings a week.'], [168, 'Once a week', 'The pace of the old postal games.']];
/** The paces of a living world on a server: the courier keeps fixed weekdays, by the host's clock. */
const WORLD_PACES: { h: number; days?: number[]; name: string; note: string }[] = [
  { h: 84, days: [1, 4], name: 'Monday and Thursday', note: 'Time to write letters and plan in between.' },
  { h: 24, name: 'Every day', note: 'A quick world. It asks for a sitting each day.' },
  { h: 168, days: [1], name: 'Every Monday', note: 'The pace of the old postal games.' },
];
const YEARS: [number, string][] = [[24, 'Two years'], [36, 'Three years'], [60, 'Five years']];
const hourName = (h: number) => `${String(h).padStart(2, '0')}:00`;
const said = (e: any, d: string) => (e instanceof Error && e.message) || d;
const lower = (s: string) => s[0].toLowerCase() + s.slice(1);
const howLine = (m: Manner) => `${m.shared ? 'With others' : 'Alone'}, ${m.world ? 'in a living world' : `among twelve houses, for ${lower((YEARS.find(y => y[0] === m.turns) || YEARS[1])[1])}`}, ${m.shared && m.world ? lower(WORLD_PACES[m.days].name).replace(/monday|thursday/g, d => d[0].toUpperCase() + d.slice(1)) : lower((PACES.find(x => x[0] === m.pace) || PACES[0])[1]).replace('my own', 'your own')}.`;

interface Conn { server: string; info: ServerInfo; games: GameInfo[] }
/** Whether a house can still be founded there, and whether one that the stewards run can be taken. */
const canFound = (g: GameInfo) => g.status === 'lobby' || (g.status === 'running' && g.world), canTake = (g: GameInfo) => g.status === 'running' && g.open.length > 0;

// ---------- the cards on the table ----------
function TaleCard(p: { art: string; title: string; sub?: string; line?: string; house?: string; faction?: number; tone?: string; seal?: boolean; onOpen: () => void; /** What taking it off the table is called, and how. */ away?: { word: string; sure: string; go: () => void } }) {
  const [sure, setSure] = useState(false);
  return (
    <div class={`talecard ${p.tone || ''} ${p.seal ? 'blank' : ''}`}>
      <button type="button" class="tale-face" onClick={p.onOpen}>
        <span class="tale-art" style={`background-image:url(${p.art})`}>{p.seal && <i class="wax"><Icon name="quill" flat size={34} /></i>}</span>
        {p.house && <Shield name={p.house} faction={p.faction || 0} size={52} />}
        <b>{p.title}</b>{p.sub && <span>{p.sub}</span>}{p.line && <i>{p.line}</i>}
      </button>
      {p.away && !sure && <button type="button" class="x" title={p.away.word} aria-label={`${p.away.word}: ${p.title}`} onClick={() => setSure(true)}><Icon name="cross" flat size={11} /></button>}
      {p.away && sure && <div class="tale-sure"><p>{p.away.sure}</p><Btn small kind="danger" onClick={p.away.go}>{p.away.word}</Btn><Btn small onClick={() => setSure(false)}>Keep it</Btn></div>}
    </div>
  );
}
/** A seat held in a shared chronicle, with what the server says about it right now. */
function SeatCard(p: { seat: SeatRef; onOpen: () => void; onChange: () => void }) {
  const s = p.seat, [st, setSt] = useState<Status | null>(null), [note, setNote] = useState('Asking the server…');
  useEffect(() => {
    let live = true;
    api.status(s).then(x => { if (live) setSt(x); }).catch(e => { if (live) setNote(e instanceof Refused && (e.code === 401 || e.code === 404) ? 'This seat no longer exists.' : 'The server does not answer.'); });
    return () => { live = false; };
  }, [s.server, s.id, s.token]);
  const i = st?.info, mine = i?.seats[st!.seat];
  const line = !i ? note : i.status === 'lobby' ? `In the lobby, ${i.seats.length} at the table` : i.status === 'over' ? 'Closed' : i.paused ? 'The clock is stopped' : `${mine?.sealed ? 'Sealed' : 'Orders are open'}${i.cadenceH > 0 ? `. Courier ${fmtWhen(i.nextAt)}` : ''}`;
  return <TaleCard art={roomUrl(roleOf(mine?.arch || '').room)} title={mine?.house || s.house || 'Your seat'} sub={i && i.status !== 'lobby' ? i.date : i?.name || s.name} line={line} house={mine?.house || s.house} faction={mine?.faction} tone={mine && !mine.sealed && i?.status === 'running' ? 'due' : ''} onOpen={p.onOpen}
    away={{ word: 'Forget', sure: 'This takes the seat off this table only. Keep your return link if you want to come back.', go: () => { seats.drop(s); p.onChange(); } }} />;
}

// ---------- how it is played ----------
const Pick = (p: { on: boolean; icon: string; name: string; note: string; disabled?: boolean; onClick: () => void }) => <button type="button" class={`manner ${p.on ? 'on' : ''}`} aria-pressed={p.on} disabled={p.disabled} onClick={p.onClick}><Icon name={p.icon} size={34} tone={p.on ? 'gold' : ''} /><span><b>{p.name}</b><i>{p.note}</i></span></button>;
function MannerSheet(p: { m: Manner; set: (m: Partial<Manner>) => void; conn: Conn | null; server: ComponentChildren; onClose: () => void }) {
  const { m, set } = p;
  return (
    <div class="veil" onClick={p.onClose}>
      <div class="dialog wide manners" role="dialog" aria-label="How it is played" onClick={e => e.stopPropagation()}>
        <h2>How it is played</h2>
        <div class="manner-row"><Pick on={!m.shared} icon="book" name="Alone" note="Every other house is run by its stewards." onClick={() => set({ shared: false })} /><Pick on={m.shared} icon="people" name="With others" note="Each at their own desk, on a game server." onClick={() => set({ shared: true })} /></div>
        {m.shared && <div class="form">{p.server}</div>}
        <div class="manner-row"><Pick on={m.world} icon="sun" name="A living world" note="No last turn. It grows with every house that comes." onClick={() => set({ world: true })} /><Pick on={!m.world} icon="tower" name="Twelve houses" note="Seven Seats, four factions, a last turn and a winner." onClick={() => set({ world: false })} /></div>
        <div class="manner-row four">{m.shared && m.world
          ? WORLD_PACES.map((w, i) => <Pick key={w.name} on={m.days === i} icon="horse" name={w.name} note={w.note} onClick={() => set({ days: i })} />)
          : PACES.map(([h, l, d]) => <Pick key={h} on={m.pace === h} icon={h ? 'horse' : 'glass'} name={l} note={m.shared && h === 0 ? 'The month turns when every desk has sealed.' : d} onClick={() => set({ pace: h })} />)}
        </div>
        <details class="fold">
          <summary>Finer points</summary>
          <div class="form">
            <label class="row"><span class="lbl">{m.world ? 'World name' : 'Chronicle name'}</span><input type="text" value={m.name} placeholder="Named after your house" maxLength={50} onInput={e => set({ name: (e.target as HTMLInputElement).value })} /></label>
            {!m.world && <label class="row"><span class="lbl">Length</span><select value={m.turns} onChange={e => set({ turns: +(e.target as HTMLSelectElement).value })}>{YEARS.map(([t, l]) => <option key={t} value={t}>{l}, {t} turns</option>)}</select></label>}
            {m.shared && (m.world || m.pace > 0) && <label class="row"><span class="lbl">Courier’s hour</span><select value={m.hour} onChange={e => set({ hour: +(e.target as HTMLSelectElement).value })}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourName(h)} by this computer’s clock</option>)}</select></label>}
            {m.shared && !m.world && m.pace > 0 && <label class="check"><input type="checkbox" checked={m.early} onChange={e => set({ early: (e.target as HTMLInputElement).checked })} /><span>Let the courier leave early when every desk has sealed.</span></label>}
            {!m.shared && <label class="row"><span class="lbl">Candle</span><select value={m.budget} onChange={e => set({ budget: +(e.target as HTMLSelectElement).value })}><option value="0">No limit on desk time</option>{[15, 20, 30, 45, 60, 90].map(n => <option key={n} value={n}>{n} minutes a turn</option>)}</select></label>}
            {!m.shared && <label class="row"><span class="lbl">World seed</span><input type="number" value={m.seed} onInput={e => set({ seed: +(e.target as HTMLInputElement).value || 1 })} /><span class="muted small">The same seed draws the same map.</span></label>}
            {m.shared && <label class="row"><span class="lbl">A word to join</span><input type="text" value={m.word} maxLength={60} placeholder="Only people who know it can sit down" onInput={e => set({ word: (e.target as HTMLInputElement).value })} /></label>}
            {m.shared && p.conn?.info.needsKey && <label class="row"><span class="lbl">Server key</span><input type="text" value={m.adminKey} placeholder="This server needs its key" onInput={e => set({ adminKey: (e.target as HTMLInputElement).value })} /></label>}
          </div>
        </details>
        <div class="actions"><Btn kind="primary" onClick={p.onClose}>That will do</Btn></div>
      </div>
    </div>
  );
}

// ---------- with others ----------
/** Sitting down at a house its stewards have kept, with its history and its neighbours. */
function TakeForm(p: { conn: Conn; game: GameInfo; onSeat: (s: SeatRef) => void; onCancel: () => void }) {
  const g = p.game, [player, setPlayer] = useState(myName.get()), [pos, setPos] = useState(g.open[0]?.pos || 0), [word, setWord] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true); setErr('');
    try {
      const j = await api.join(p.conn.server, g.id, { player, pos, word }); myName.set(player.trim());
      const seat: SeatRef = { server: p.conn.server, id: j.id, token: j.token, name: g.name, house: g.open.find(h => h.pos === pos)?.name || '', player: player.trim() };
      seats.keep(seat); p.onSeat(seat);
    } catch (e) { setErr(said(e, 'That did not work.')); setBusy(false); }
  };
  return (
    <div class="form join">
      <div class="takers">{g.open.slice(0, 12).map(h => <button type="button" key={h.pos} class={`tok ${pos === h.pos ? 'on' : ''}`} title={`${h.name}, ${FACTIONS[h.faction].name}: a ${ARCHETYPES[h.arch]?.name.toLowerCase() || h.arch}, renown ${h.renown}`} onClick={() => setPos(h.pos)}><span class="tok-pic"><Shield name={h.name} faction={h.faction} size={52} /></span><b>{h.name.replace(/^House /, '')}</b><i>{ARCHETYPES[h.arch]?.name || h.arch}</i></button>)}</div>
      <label class="row"><span class="lbl">Your name</span><input type="text" value={player} maxLength={30} placeholder="As the others will see it" onInput={e => setPlayer((e.target as HTMLInputElement).value)} /></label>
      {g.locked && <label class="row"><span class="lbl">The word</span><input type="text" value={word} maxLength={60} placeholder="Ask the host" onInput={e => setWord((e.target as HTMLInputElement).value)} /></label>}
      <div class="actions"><Btn kind="seal" disabled={busy || !player.trim() || !pos} onClick={go}>Take the house</Btn><Btn kind="quiet" onClick={p.onCancel}>Cancel</Btn>{err && <span class="warn">{err}</span>}</div>
    </div>
  );
}

type Page = { k: 'title' } | { k: 'join' } | { k: 'doors'; at?: GameInfo } | { k: 'you'; arch: string; at?: GameInfo };
export function Menu(p: { onOpen: (g: Game) => void; onSeat: (s: SeatRef) => void }) {
  const [page, setPage] = useState<Page>({ k: 'title' }), [list, setList] = useState<Summary[] | null>(null), [held, setHeld] = useState<SeatRef[]>(seats.list());
  const [m, setM] = useState<Manner>(() => ({ shared: false, world: true, pace: 0, days: 0, turns: 36, budget: 0, seed: Math.floor(Math.random() * 90000) + 10000, name: '', hour: 4, early: false, word: '', adminKey: '' })), [how, setHow] = useState(false);
  const [server, setServer] = useState(lastServer.get()), [conn, setConn] = useState<Conn | null>(null), [connErr, setConnErr] = useState(''), [asking, setAsking] = useState(false), [home, setHome] = useState(false);
  const [taking, setTaking] = useState<string | null>(null), [key, setKey] = useState(''), [keyErr, setKeyErr] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);

  const dark = useDark(), refresh = () => { listChronicles().then(setList); setHeld(seats.list()); };
  const connect = async (addr = server): Promise<Conn | null> => {
    const s = cleanServer(addr); if (!s) return null;
    setAsking(true); setConnErr(''); let c: Conn | null = null;
    try { const info = await api.info(s), games = await api.games(s); c = { server: s, info, games }; setServer(s); lastServer.set(s); }
    catch (e) { setConnErr(said(e, 'The server did not answer.')); }
    setConn(c); setAsking(false); return c;
  };
  // a page that came from a game server shows that server's worlds beside one's own, and a link ending in #join=CODE goes straight to that world's door
  useEffect(() => {
    refresh();
    homeServer().then(async h => {
      if (!h) return; setHome(true); setServer(h); const c = await connect(h), code = /join=([A-Za-z0-9]{6})/.exec(location.hash)?.[1].toUpperCase(), g = code && c?.games.find(x => x.id === code);
      if (g && canFound(g)) setPage({ k: 'doors', at: g }); else if (g) { setPage({ k: 'join' }); setTaking(g.id); }
    });
  }, []);

  /** The first day of a new tale: on this desk, on a server, or in a world that is already there. */
  const begin = async (b: Made, at?: GameInfo) => {
    setBusy(true); setErr('');
    try {
      if (at || m.shared) {
        const c = conn; if (!c) throw new Error('Connect to a game server first.');
        const title = at?.name || m.name.trim() || (m.world ? `The world of ${b.house}` : `The chronicle of ${b.house}`), wp = WORLD_PACES[m.days];
        const j = at ? await api.join(c.server, at.id, { player: b.player, house: b.house, faction: b.faction, arch: b.arch, lead: b.lead, word: b.word })
          : await api.create(c.server, { name: title, world: m.world || undefined, days: m.world ? wp.days : undefined, cadenceH: m.world ? wp.h : m.pace, maxTurns: m.turns, early: m.world ? false : m.early, hour: m.hour, tzOffset: new Date().getTimezoneOffset(), word: m.word.trim() || undefined, adminKey: m.adminKey || undefined, player: b.player, house: b.house, faction: b.faction, arch: b.arch, lead: b.lead });
        myName.set(b.player);
        const seat: SeatRef = { server: c.server, id: j.id, token: j.token, name: title, house: `House ${b.house}`, player: b.player };
        seats.keep(seat); if (/^#join=/.test(location.hash)) { try { history.replaceState(null, '', location.pathname + location.search); } catch { /* the address stays */ } }
        p.onSeat(seat); return;
      }
      const taken = new Set((list || []).map(s => s.file)), title = m.name || (m.world ? `The world of ${b.house}` : `The chronicle of ${b.house}`), house = safeName(b.house).slice(0, 24) || 'Aldermere';
      let nm = safeName(title), n = 2; while (taken.has(nm)) nm = `${safeName(title)} ${n++}`;
      const g = m.world ? createWorld({ seed: m.seed, name: nm, cadenceH: m.pace, founder: { house, faction: b.faction, arch: b.arch, lead: b.lead } }) : createGame({ seed: m.seed, name: nm, house, faction: b.faction, arch: b.arch, lead: b.lead, cadenceH: m.pace, maxTurns: m.turns });
      g.budgetMin = m.budget; await desk.write(nm, JSON.stringify(g)); p.onOpen(g);
    } catch (e) { setErr(said(e, 'That did not work.')); setBusy(false); }
  };
  const useKey = async () => {
    const k = parseSeatKey(key); if (!k) { setKeyErr('That does not read as a return link.'); return; }
    setKeyErr('');
    try { const seat: SeatRef = { ...k, name: '', house: '', player: '' }, st = await api.status(seat); seat.name = st.info.name; seat.house = st.info.seats[st.seat]?.house || ''; seat.player = st.info.seats[st.seat]?.player || ''; seats.keep(seat); p.onSeat(seat); }
    catch (e) { setKeyErr(said(e, 'The server did not answer.')); }
  };

  const now = Date.now(), mineOn = (g: GameInfo) => held.some(s => s.server === conn?.server && s.id === g.id), here = (conn?.games || []).filter(g => canFound(g) || canTake(g));
  const serverRow = (
    <>
      <div class="row"><span class="lbl">Game server</span><input type="text" value={server} placeholder="The address the host gave you" onInput={e => setServer((e.target as HTMLInputElement).value)} onKeyDown={e => { if (e.key === 'Enter') connect(); }} /><Btn onClick={() => connect()} disabled={asking || !server.trim()}>{conn && cleanServer(server) === conn.server ? 'Look again' : 'Connect'}</Btn></div>
      <p class={connErr ? 'warn' : 'muted small'}>{connErr || (conn ? `Connected to ${conn.server}.` : 'A shared world lives on a game server that somebody at the table runs. The readme says how to start one.')}</p>
    </>
  );
  const at = page.k === 'doors' || page.k === 'you' ? page.at : undefined, hero = at ? at.world : m.world;

  if (page.k === 'doors') return <Doors hero={hero} onBack={() => setPage({ k: 'title' })} onPick={arch => { setErr(''); setPage({ k: 'you', arch, at }); }} />;
  if (page.k === 'you') return (
    <>
      <Maker arch={page.arch} full={at && !at.world ? [1, 2, 3, 4].filter(f => at.seats.filter(s => s.faction === f).length >= 3) : undefined} shared={!!at || m.shared} locked={at?.locked} player={myName.get()} busy={busy} err={err}
        how={at ? `In ${at.name}. ${at.cadenceH > 0 ? `The next courier rides ${fmtWhen(at.nextAt)}.` : cadenceName(at.cadenceH)}` : howLine(m)} onHow={at ? undefined : () => setHow(true)} onBack={() => { setBusy(false); setPage({ k: 'doors', at }); }} onBegin={b => begin(b, at)} />
      {how && <MannerSheet m={m} set={x => setM(o => { const n = { ...o, ...x }; if (!n.world && page.arch === 'hero') setPage({ k: 'you', arch: 'captain' }); return n; })} conn={conn} server={serverRow} onClose={() => setHow(false)} />}
    </>
  );
  return (
    <div class="begin title">
      <div class="title-pic" style={`background-image:url(${(dark && ART['sight-title-night']) || ART['sight-title']})`} />
      <header><h1><span>The Realm of</span>Lewilyn</h1></header>
      <div class="title-mode"><ModeSwitch /></div>
      <div class="title-table">
        <div class="tales">{list && <>
          {held.map(s => <SeatCard key={s.server + s.id} seat={s} onOpen={() => p.onSeat(s)} onChange={refresh} />)}
          {list.map(s => <TaleCard key={s.file} art={roomUrl(roleOf(s.arch).room)} title={s.house} sub={s.date} line={s.over ? 'Closed' : s.cadenceH <= 0 ? s.lead : s.sealed ? (now >= s.nextAt ? 'A report is waiting' : `Sealed. Courier ${fmtWhen(s.nextAt)}`) : `Orders are due ${fmtWhen(s.nextAt)}`} house={s.house} faction={s.faction} onOpen={async () => { const g = await loadChronicle(s.file); if (g) p.onOpen(g); }}
            away={{ word: 'Burn', sure: 'This burns the whole chronicle. Nothing brings it back.', go: async () => { await desk.remove(s.file); refresh(); } }} />)}
          <TaleCard art={ART['sight-road']} title="A new tale" seal onOpen={() => setPage({ k: 'doors' })} />
          {here.filter(g => canFound(g) && !mineOn(g)).slice(0, 3).map(g => <TaleCard key={g.id} art={ART['sight-city']} title={g.name} sub={g.status === 'lobby' ? `${g.seats.length} at the table` : `${g.date}`} line={g.seats.length ? g.seats.map(s => s.player).slice(0, 4).join(', ') : 'Nobody has settled here yet'} onOpen={() => setPage({ k: 'doors', at: g })} />)}
          <TaleCard art={ART['sight-inn']} title="With others" line="Join a table that is already laid" onOpen={() => { setPage({ k: 'join' }); if (server && !conn) connect(); }} />
        </>}</div>
      </div>
      {page.k === 'join' && (
        <div class="veil" onClick={() => setPage({ k: 'title' })}>
          <div class="dialog wide" role="dialog" aria-label="Play with others" onClick={e => e.stopPropagation()}>
            <button type="button" class="x dialog-x" aria-label="Close" onClick={() => setPage({ k: 'title' })}><Icon name="cross" flat size={13} /></button>
            <h2>{home ? 'Worlds on this server' : 'Join others'}</h2>
            <div class="form">{serverRow}</div>
            {conn && here.length === 0 && <p class="muted">Nothing here has room for a new house right now.</p>}
            {here.map(g => (
              <div class="worldrow" key={g.id}>
                <span class="wr-pic" style={`background-image:url(${ART[g.world ? 'sight-city' : 'sight-field']})`} />
                <div><b>{g.name}</b><span>{g.status === 'lobby' ? `In the lobby, ${g.seats.length} at the table` : `${g.date}${g.world ? `, ${g.houses} houses in ${g.regions} regions` : ''}`}. {cadenceName(g.cadenceH)}.{g.locked ? ' Needs the word.' : ''}</span>{g.seats.length > 0 && <span class="muted">{g.seats.map(s => `${s.player} (${s.house})`).join(', ')}</span>}</div>
                {mineOn(g) ? <Pill tone="good">Your seat</Pill> : <span class="wr-do">{canFound(g) && <Btn small kind="seal" onClick={() => setPage({ k: 'doors', at: g })}>{g.world ? 'Settle here' : 'Sit down'}</Btn>}{canTake(g) && <Btn small onClick={() => setTaking(taking === g.id ? null : g.id)}>Take over a house</Btn>}</span>}
                {taking === g.id && <TakeForm conn={conn!} game={g} onSeat={p.onSeat} onCancel={() => setTaking(null)} />}
              </div>))}
            <h3>Come back to a seat</h3>
            <div class="form"><div class="row"><span class="lbl">Return link</span><input type="text" value={key} placeholder="Paste the link you kept" onInput={e => setKey((e.target as HTMLInputElement).value)} /><Btn onClick={useKey} disabled={!key.trim()}>Sit down</Btn></div>{keyErr && <p class="warn">{keyErr}</p>}</div>
            <p class="muted small">{isDesktop ? 'Tales you play alone are kept as files on this computer.' : 'Tales you play alone are kept in this browser’s storage.'} Shared ones live on their server; this desk only remembers your seat.</p>
          </div>
        </div>)}
    </div>
  );
}
