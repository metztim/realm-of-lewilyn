import { useEffect, useState } from 'preact/hooks';
import { ARCHETYPES, FACTIONS, createGame, createWorld, type Game } from '../engine';
import type { GameInfo, ServerInfo, Status } from '../net/protocol';
import { Shield } from './art';
import { Btn, Pill } from './ctx';
import { ModeSwitch } from './theme';
import { LOAD, Meter } from './Guide';
import { Refused, api, cleanServer, homeServer, lastServer, myName, parseSeatKey, seats, type SeatRef } from './remote';
import { cadenceName, desk, fmtWhen, isDesktop, listChronicles, loadChronicle, safeName, turnLine, type Summary } from './store';

const HOUSE_IDEAS = ['Aldermere', 'Brackwater', 'Tolland', 'Hesketh', 'Marlowe', 'Pendry', 'Ravenhal', 'Strand'];
const PACES: [number, string, string, string][] = [
  [24, 'One turn a day', 'Write today, read tomorrow. The courier leaves at four each morning.', 'Write today, read tomorrow.'],
  [72, 'One turn every three days', 'Two sittings a week.', 'Two sittings a week.'],
  [168, 'One turn a week', 'The pace of the old postal games.', 'The pace of the old postal games.'],
  [0, 'Untimed', 'The month turns as soon as you seal. For practice and for learning the orders.', 'The month turns as soon as every desk has sealed. For an evening at one table.'],
];
/** The paces of a living world on a server: the courier keeps fixed weekdays, by the host's clock. */
const WORLD_PACES: { h: number; days?: number[]; name: string; note: string }[] = [
  { h: 84, days: [1, 4], name: 'Monday and Thursday', note: 'Two turns a week, on fixed mornings. Time to write letters and plan in between.' },
  { h: 24, name: 'Every day', note: 'A quick world. It asks for a sitting each day.' },
  { h: 168, days: [1], name: 'Every Monday', note: 'One turn a week, the pace of the old postal games.' },
];
const span = (turns: number, h: number) => { const d = turns * h / 24; return d <= 0 ? 'as fast as you play' : d < 60 ? `about ${Math.round(d / 7)} weeks` : d < 730 ? `about ${Math.round(d / 30.4)} months` : `about ${(d / 365).toFixed(1)} years`; };
const hourName = (h: number) => `${String(h).padStart(2, '0')}:00`;
const said = (e: any, d: string) => (e instanceof Error && e.message) || d;

interface Conn { server: string; info: ServerInfo; games: GameInfo[] }

function FactionChoice(p: { value: number; onPick: (f: number) => void; full?: number[]; house?: string; cols?: string }) {
  return (
    <div class={`wiz-cards grow ${p.cols || ''}`}>{[1, 2, 3, 4].map(f => (
      <button type="button" key={f} disabled={p.full?.includes(f)} class={`wiz-card ${p.value === f ? 'on' : ''}`} onClick={() => p.onPick(f)}>
        <span class="wiz-art"><Shield name={p.house?.trim() || 'Lewilyn'} faction={f} size={64} /></span>
        <b>{FACTIONS[f].name}</b><span>{p.full?.includes(f) ? 'Three houses here already have a player.' : FACTIONS[f].blurb}</span>
      </button>))}
    </div>
  );
}
function ArchChoice(p: { value: string; onPick: (a: string) => void; world?: boolean; cols?: string }) {
  return (
    <div class="grow">
      <div class={`wiz-cards ${p.cols || (p.world ? '' : 'three')}`}>{Object.entries(ARCHETYPES).filter(([k]) => p.world || k !== 'hero').sort((a, b) => LOAD[a[0]].run - LOAD[b[0]].run).map(([k, a]) => (
        <button type="button" key={k} class={`wiz-card ${p.value === k ? 'on' : ''}`} onClick={() => p.onPick(k)}>
          <b>{a.name}</b>
          {LOAD[k].first && <em class="rec">Recommended for a first game</em>}
          <span>{a.blurb}</span>
          <span class="meters"><Meter label="To run" n={LOAD[k].run} /><Meter label="Time a turn" n={LOAD[k].time} note={LOAD[k].sitting} /></span>
        </button>))}
      </div>
      <p class="muted small archnote">The bars compare the houses with each other: how much there is to run, and how long a turn takes. A Captain has a little of everything and not too much of anything, which makes it the easiest house to learn the game with.</p>
    </div>
  );
}
const STEPS = ['The table', 'Your house', 'Its kind', 'The pace'];

/** A seat on the shelf, with what the server says about it right now. */
function SeatRow(p: { seat: SeatRef; onOpen: () => void; onChange: () => void }) {
  const s = p.seat;
  const [st, setSt] = useState<Status | null>(null);
  const [note, setNote] = useState('Asking the server…');
  const [gone, setGone] = useState(false);
  const [sure, setSure] = useState(false);
  useEffect(() => {
    let live = true;
    api.status(s).then(x => { if (live) setSt(x); }).catch(e => { if (!live) return; if (e instanceof Refused && (e.code === 401 || e.code === 404)) { setGone(true); setNote('This seat no longer exists on the server.'); } else setNote(`The server at ${s.server} does not answer.`); });
    return () => { live = false; };
  }, [s.server, s.id, s.token]);
  const i = st?.info, mine = i?.seats[st!.seat];
  const line = !i ? note
    : i.status === 'lobby' ? `In the lobby with ${i.seats.length} ${i.seats.length === 1 ? 'desk' : 'desks'}. The host has not opened the chronicle yet.`
    : i.status === 'over' ? 'Closed.'
    : i.paused ? 'The host has stopped the clock.'
    : `${mine?.sealed ? 'Sealed.' : 'Orders not yet sealed.'} ${i.cadenceH > 0 ? `The courier rides ${fmtWhen(i.nextAt)}.` : 'The courier rides when every desk has sealed.'} ${i.seats.filter(x => x.sealed).length} of ${i.seats.length} sealed.`;
  return (
    <div class="card shelf">
      <div class="grow">
        <div class="shelf-head">
          <b class="t">{i?.name || s.name || 'A shared chronicle'}</b><Pill tone="gold">{i?.world ? 'Living world' : 'Shared'}</Pill>{i && <Pill>{cadenceName(i.cadenceH)}</Pill>}<span class="grow" />
          {!gone && <Btn kind="primary" onClick={p.onOpen}>Open</Btn>}
          {sure ? <Btn kind="danger" onClick={() => { seats.drop(s); p.onChange(); }}>Forget this seat</Btn> : <Btn kind="quiet" onClick={() => setSure(true)}>{gone ? 'Remove' : 'Forget'}</Btn>}
        </div>
        <div class="muted">{mine?.house || s.house || 'A seat'}{i && i.status !== 'lobby' ? ` · ${i.date} · ${turnLine(i.turn, i.maxTurns)}` : ''} · {s.server}</div>
        <div class="muted">{line}{sure && !gone ? ' Forgetting takes the seat off this shelf only. Your house stays in the chronicle; keep your return link if you want to come back.' : ''}</div>
      </div>
    </div>
  );
}

/** Sit down in a chronicle someone else opened: a free house in the lobby, or a steward-run house in a running one. */
function JoinForm(p: { conn: Conn; game: GameInfo; onSeat: (s: SeatRef) => void; onCancel: () => void }) {
  const g = p.game;
  const [found, setFound] = useState(true);
  const lobby = g.status === 'lobby' || (!!g.world && (found || g.open.length === 0));
  const full = g.world ? [] : [1, 2, 3, 4].filter(f => g.seats.filter(s => s.faction === f).length >= 3);
  const [player, setPlayer] = useState(myName.get());
  const [house, setHouse] = useState(HOUSE_IDEAS[Math.floor(Math.random() * HOUSE_IDEAS.length)]);
  const [faction, setFaction] = useState([1, 2, 3, 4].find(f => !full.includes(f)) || 1);
  const [arch, setArch] = useState('captain');
  const [pos, setPos] = useState(g.open[0]?.pos || 0);
  const [word, setWord] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true); setErr('');
    try {
      const j = await api.join(p.conn.server, g.id, lobby ? { player, house, faction, arch, word } : { player, pos, word });
      myName.set(player.trim());
      const seat: SeatRef = { server: p.conn.server, id: j.id, token: j.token, name: g.name, house: lobby ? `House ${house}` : g.open.find(h => h.pos === pos)?.name || '', player: player.trim() };
      seats.keep(seat);
      if (/^#join=/.test(location.hash)) { try { history.replaceState(null, '', location.pathname + location.search); } catch { /* the address stays */ } }
      p.onSeat(seat);
    } catch (e) { setErr(said(e, 'That did not work.')); setBusy(false); }
  };
  return (
    <div class="form join">
      <label class="row"><span class="lbl">Your name</span><input type="text" value={player} maxLength={30} placeholder="As the other players will see it" onInput={e => setPlayer((e.target as HTMLInputElement).value)} /></label>
      {g.world && g.open.length > 0 && (
        <div class="row start"><span class="lbl">How</span>
          <div class="choices">
            <button type="button" class={`choice ${found ? 'on' : ''}`} onClick={() => setFound(true)}><b>Found a new house</b><span>The world grows by a region, far from the old powers, and your house begins in it.</span></button>
            <button type="button" class={`choice ${!found ? 'on' : ''}`} onClick={() => setFound(false)}><b>Take over a house</b><span>Sit down at a house its stewards have kept, with its history and its neighbours.</span></button>
          </div>
        </div>)}
      {lobby ? (
        <>
          <label class="row"><span class="lbl">Your house</span><input type="text" value={house} maxLength={24} onInput={e => setHouse((e.target as HTMLInputElement).value)} /></label>
          <div class="row start"><span class="lbl">Faction</span><FactionChoice value={faction} onPick={setFaction} full={full} house={house} cols="two" /></div>
          <div class="row start"><span class="lbl">Kind of house</span><ArchChoice value={arch} onPick={setArch} world={!!g.world} cols="two" /></div>
        </>
      ) : (
        <label class="row"><span class="lbl">House to take</span>
          <select value={pos} onChange={e => setPos(+(e.target as HTMLSelectElement).value)}>
            {g.open.map(h => <option key={h.pos} value={h.pos}>{h.name}, {FACTIONS[h.faction].name.slice(4)}, {ARCHETYPES[h.arch]?.name.toLowerCase() || h.arch} (renown {h.renown})</option>)}
          </select>
        </label>
      )}
      {g.status === 'running' && g.cadenceH > 0 && <p class="note">One turn is one sitting: read your report, write your orders, seal them. The next courier rides <b>{fmtWhen(g.nextAt)}</b>, and until then your time is your own.{lobby && g.world ? ' Your house is founded as soon as you sit down.' : ''}</p>}
      {!lobby && <p class="muted small">You take the house as its stewards have left it at turn {g.turn}, with a briefing in place of the reports you never read.</p>}
      {g.locked && <label class="row"><span class="lbl">The word</span><input type="text" value={word} maxLength={60} placeholder="Ask the host" onInput={e => setWord((e.target as HTMLInputElement).value)} /></label>}
      <div class="actions"><Btn kind="seal" disabled={busy || !player.trim() || (lobby ? !house.trim() : !pos)} onClick={go}>{g.world && lobby ? 'Found the house' : lobby ? 'Sit down' : 'Take the house'}</Btn><Btn kind="quiet" onClick={p.onCancel}>Cancel</Btn>{err && <span class="warn">{err}</span>}</div>
    </div>
  );
}

export function Menu(p: { onOpen: (g: Game) => void; onSeat: (s: SeatRef) => void }) {
  const [list, setList] = useState<Summary[] | null>(null);
  const [held, setHeld] = useState<SeatRef[]>(seats.list());
  const [gone, setGone] = useState<string | null>(null);
  const [mode, setMode] = useState<'alone' | 'shared'>('alone');
  const [name, setName] = useState('');
  const [house, setHouse] = useState(HOUSE_IDEAS[Math.floor(Math.random() * HOUSE_IDEAS.length)]);
  const [faction, setFaction] = useState(1);
  const [arch, setArch] = useState('captain');
  const [pace, setPace] = useState(24);
  const [world, setWorld] = useState(false);
  const [wpace, setWpace] = useState(0);
  const [turns, setTurns] = useState(36);
  const [budget, setBudget] = useState(30);
  const [seed, setSeed] = useState(Math.floor(Math.random() * 90000) + 10000);
  const [step, setStep] = useState(0);
  const [paced, setPaced] = useState(false);
  // shared
  const [server, setServer] = useState(lastServer.get());
  const [conn, setConn] = useState<Conn | null>(null);
  const [connErr, setConnErr] = useState('');
  const [asking, setAsking] = useState(false);
  const [player, setPlayer] = useState(myName.get());
  const [hour, setHour] = useState(4);
  const [early, setEarly] = useState(false);
  const [word, setWord] = useState('');
  const [adminKey, setAdminKey] = useState('');
  const [err, setErr] = useState('');
  const [joining, setJoining] = useState<string | null>(null);
  const [key, setKey] = useState('');
  const [keyErr, setKeyErr] = useState('');

  const refresh = () => { listChronicles().then(setList); setHeld(seats.list()); };
  // A first game alone is best played without a clock: the month turns when the player ends it.
  const first = !!list && list.length === 0 && held.length === 0;
  useEffect(() => { if (first && !paced) setPace(0); }, [first]);
  const connect = async (addr = server) => {
    const s = cleanServer(addr); if (!s) return;
    setAsking(true); setConnErr('');
    try { const info = await api.info(s); const games = await api.games(s); setConn({ server: s, info, games }); setServer(s); lastServer.set(s); }
    catch (e) { setConn(null); setConnErr(said(e, 'The server did not answer.')); }
    setAsking(false);
  };
  // A page that came from a game server leads with that server's worlds, and a link ending in #join=CODE opens that world's form.
  const [home, setHome] = useState(false);
  useEffect(() => { refresh(); homeServer().then(h => { if (h) { setHome(true); setServer(h); setMode('shared'); connect(h); const m = /join=([A-Za-z0-9]{6})/.exec(location.hash); if (m) setJoining(m[1].toUpperCase()); } }); }, []);

  const start = async (quick = false) => {
    const taken = new Set((list || []).map(s => s.file));
    if (quick) {
      let nm = safeName(`The chronicle of ${house}`), n = 2;
      while (taken.has(nm)) nm = `${safeName(`The chronicle of ${house}`)} ${n++}`;
      const g = createGame({ seed, name: nm, house: safeName(house).slice(0, 24) || 'Aldermere', faction, arch: 'captain', cadenceH: 0, maxTurns: 36 });
      g.budgetMin = 0;
      await desk.write(nm, JSON.stringify(g));
      p.onOpen(g); return;
    }
    let nm = safeName(name || `The chronicle of ${house}`), n = 2;
    while (taken.has(nm)) nm = `${safeName(name || `The chronicle of ${house}`)} ${n++}`;
    const hs = safeName(house).slice(0, 24) || 'Aldermere';
    const g = world ? createWorld({ seed, name: nm, cadenceH: pace, founder: { house: hs, faction, arch, player: '' } }) : createGame({ seed, name: nm, house: hs, faction, arch: arch === 'hero' ? 'captain' : arch, cadenceH: pace, maxTurns: turns });
    g.budgetMin = budget;
    await desk.write(nm, JSON.stringify(g));
    p.onOpen(g);
  };
  const startShared = async () => {
    if (!conn) return;
    setErr('');
    try {
      const wp = WORLD_PACES[wpace];
      const j = await api.create(conn.server, { name: name.trim() || (world ? `The world of ${house}` : `The chronicle of ${house}`), world: world || undefined, days: world ? wp.days : undefined, cadenceH: world ? wp.h : pace, maxTurns: turns, early: world ? false : early, hour, tzOffset: new Date().getTimezoneOffset(), word: word.trim() || undefined, adminKey: adminKey || undefined, player, house, faction, arch: !world && arch === 'hero' ? 'captain' : arch });
      myName.set(player.trim());
      const seat: SeatRef = { server: conn.server, id: j.id, token: j.token, name: name.trim() || (world ? `The world of ${house}` : `The chronicle of ${house}`), house: `House ${house}`, player: player.trim() };
      seats.keep(seat); p.onSeat(seat);
    } catch (e) { setErr(said(e, 'The server would not open the chronicle.')); }
  };
  const useKey = async () => {
    const k = parseSeatKey(key);
    if (!k) { setKeyErr('That does not read as a return link.'); return; }
    setKeyErr('');
    try {
      const seat: SeatRef = { ...k, name: '', house: '', player: '' };
      const st = await api.status(seat);
      seat.name = st.info.name; seat.house = st.info.seats[st.seat]?.house || ''; seat.player = st.info.seats[st.seat]?.player || '';
      seats.keep(seat); p.onSeat(seat);
    } catch (e) { setKeyErr(said(e, 'The server did not answer.')); }
  };

  const now = Date.now();
  const shared = mode === 'shared';
  const ok = [!shared || (!!conn && !!player.trim()), !!house.trim(), true, true];
  const reach = (n: number) => ok.slice(0, n).every(Boolean);
  const serverRow = (
    <div class="row"><span class="lbl">Game server</span>
      <input type="text" value={server} placeholder="The address the host gave you, such as http://192.168.1.20:5184" onInput={e => setServer((e.target as HTMLInputElement).value)} onKeyDown={e => { if (e.key === 'Enter') connect(); }} />
      <Btn onClick={() => connect()} disabled={asking || !server.trim()}>{conn && cleanServer(server) === conn.server ? 'Look again' : 'Connect'}</Btn>
    </div>
  );
  const serverNote = connErr ? <p class="warn">{connErr}</p>
    : conn ? <p class="muted small">Connected to {conn.server}. It holds {conn.games.length} {conn.games.length === 1 ? 'chronicle' : 'chronicles'}.</p>
    : <p class="muted small">A shared chronicle lives on a game server that someone at the table runs. The readme says how to start one.</p>;
  const joinable = (conn?.games || []).filter(g => g.status === 'lobby' || (g.status === 'running' && (g.world || g.open.length > 0)));
  const mineOn = (g: GameInfo) => held.some(s => s.server === conn?.server && s.id === g.id);

  return (
    <div class="menu">
      <div class={`menu-inner ${home ? 'home' : ''}`}>
        <div class="menu-bar"><ModeSwitch /></div>
        <header>
          <h1>The Realm of <em>Lewilyn</em></h1>
          <p class="lede">A strategy game played by courier. Write a month of orders for your house, seal them, and read what came of it when the courier returns: tomorrow, or next week. One sitting a turn. Play a closed chronicle of twelve houses, or settle in a living world that has no last turn and grows with every house that joins it.</p>
        </header>
        {((list && list.length > 0) || held.length > 0) && (
          <section>
            <h2>Your chronicles</h2>
            {held.map(s => <SeatRow key={s.server + s.id} seat={s} onOpen={() => p.onSeat(s)} onChange={refresh} />)}
            {(list || []).map(s => (
              <div class="card shelf" key={s.file}>
                <div class="grow">
                  <div class="shelf-head">
                    <b class="t">{s.name}</b><Pill>{cadenceName(s.cadenceH)}</Pill><span class="grow" />
                    <Btn kind="primary" onClick={async () => { const g = await loadChronicle(s.file); if (g) p.onOpen(g); }}>Open</Btn>
                    {gone === s.file
                      ? <Btn kind="danger" onClick={async () => { await desk.remove(s.file); setGone(null); refresh(); }}>Burn it for good</Btn>
                      : <Btn kind="quiet" onClick={() => setGone(s.file)}>Burn</Btn>}
                  </div>
                  <div class="muted">{s.house}, {FACTIONS[s.faction].name} · {s.date} · {turnLine(s.turn, s.maxTurns)}</div>
                  <div class="muted">{s.over ? 'Closed.' : s.cadenceH <= 0 ? 'Untimed.' : s.sealed ? (now >= s.nextAt ? 'The courier has ridden. A report is waiting.' : `Sealed. The courier rides ${fmtWhen(s.nextAt)}.`) : now >= s.nextAt ? 'The courier is waiting for your orders.' : `Orders are due ${fmtWhen(s.nextAt)}.`}</div>
                </div>
              </div>
            ))}
          </section>
        )}

        <section class="sec-begin">
          <h2>Begin a chronicle</h2>
          {!home && (
            <div class="quick">
              <div><b>New to Lewilyn?</b><span>Start a practice chronicle: House {house}, a Captain’s house, played alone and without a clock. The council advises you from the first month, and nothing you leave out can go badly wrong.</span></div>
              <Btn kind="seal" onClick={() => start(true)}>Play now</Btn>
            </div>)}
          <div class="wiz">
            <div class="wiz-steps">{STEPS.flatMap((l, i) => [
              i > 0 ? <span class="wiz-line" key={'l' + i} /> : null,
              <button type="button" key={l} class={`wiz-step ${step === i ? 'on' : ''} ${i < step ? 'done' : ''}`} disabled={!reach(i)} onClick={() => setStep(i)}><span class="n"><b>{i + 1}</b></span><span>{l}</span></button>,
            ])}
            </div>

            {step === 0 && (
              <>
                <h3>Who sits at the table?</h3>
                <p class="wiz-lede">Lewilyn is played a month at a time. You give your house its orders, the courier carries them off, and the report comes back.</p>
                <div class="wiz-cards two">
                  <button type="button" class={`wiz-card ${!shared ? 'on' : ''}`} onClick={() => setMode('alone')}><b>Alone</b>{first && <em class="rec">Recommended for a first game</em>}<span>You and eleven houses run by their stewards, kept on this computer. The courier waits for you.</span></button>
                  <button type="button" class={`wiz-card ${shared ? 'on' : ''}`} onClick={() => setMode('shared')}><b>With others</b><span>Up to twelve people, each at their own desk, on a game server. The courier keeps its hour and waits for no one.</span></button>
                </div>
                <h4>What kind of chronicle?</h4>
                <div class="wiz-cards two">
                  <button type="button" class={`wiz-card ${!world ? 'on' : ''}`} onClick={() => { setWorld(false); if (arch === 'hero') setArch('captain'); }}><b>Twelve houses</b><span>A closed chronicle with a last turn and a winner: seven Seats, four factions, and the Ashen Host.</span></button>
                  <button type="button" class={`wiz-card ${world ? 'on' : ''}`} onClick={() => setWorld(true)}><b>A living world</b><span>No last turn. Each year is reckoned, contests come and go, and {shared ? 'anyone can join at any time: the world grows by a region for each new house.' : 'the map is far larger than one house can know.'}</span></button>
                </div>
                {shared && (
                  <div class="form">
                    <h4>The game server</h4>
                    {serverRow}
                    {serverNote}
                    <label class="row"><span class="lbl">Your name</span><input type="text" value={player} maxLength={30} placeholder="As the other players will see it" onInput={e => setPlayer((e.target as HTMLInputElement).value)} /></label>
                  </div>)}
              </>
            )}

            {step === 1 && (
              <>
                <h3>Name your house</h3>
                <p class="wiz-lede">Its arms are drawn from its name, in the glass of its faction.</p>
                <div class="wiz-name">
                  <Shield name={house.trim() || 'Lewilyn'} faction={faction} size={132} />
                  <div>
                    <input type="text" value={house} maxLength={24} aria-label="The name of your house" onInput={e => setHouse((e.target as HTMLInputElement).value)} />
                    <div class="wiz-ideas">{HOUSE_IDEAS.map(n => <button type="button" key={n} class={`opt ${house === n ? 'on' : ''}`} onClick={() => setHouse(n)}><b>{n}</b></button>)}</div>
                  </div>
                </div>
                <h4>Which banner does it follow?</h4>
                <FactionChoice value={faction} onPick={setFaction} house={house} />
                <p class="wiz-banner">Houses of one faction are allies from the first month. The factions are not: wars between them are voted, and peace is too.</p>
              </>
            )}

            {step === 2 && (
              <>
                <h3>What kind of house is it?</h3>
                <p class="wiz-lede">The kind decides what you begin with, and how much there is to look after each month.</p>
                <ArchChoice value={arch} onPick={setArch} world={world} />
              </>
            )}

            {step === 3 && (
              <>
                <h3>How fast does the courier ride?</h3>
                <p class="wiz-lede">{shared ? 'The courier keeps the same hour for every desk. Between rides, everyone writes in their own time.' : 'With a clock, a month is a day or a week of your own time, and the game becomes a habit. Without one, the month turns as soon as you end it.'}</p>
                {shared && world
                  ? <div class="wiz-cards three">{WORLD_PACES.map((w, i) => (
                    <button type="button" key={w.name} class={`wiz-card ${wpace === i ? 'on' : ''}`} onClick={() => setWpace(i)}><b>{w.name}</b><span>{w.note}</span></button>))}
                  </div>
                  : <div class="wiz-cards">{PACES.map(([h, l, d, ds]) => (
                    <button type="button" key={h} class={`wiz-card ${pace === h ? 'on' : ''}`} onClick={() => { setPaced(true); setPace(h); }}><b>{l}</b>{!shared && h === 0 && first && <em class="rec">Recommended for a first game</em>}<span>{shared ? ds : d}</span></button>))}
                  </div>}
                <h4>Your chronicle</h4>
                <div class="wiz-sum">
                  <Shield name={house.trim() || 'Lewilyn'} faction={faction} size={72} />
                  <div>
                    <b>House {house.trim() || 'Lewilyn'}</b>
                    <p>{ARCHETYPES[!world && arch === 'hero' ? 'captain' : arch]?.name} of the {FACTIONS[faction].name.replace(/^The /, '')}. {world ? 'A living world with no last turn' : `Twelve houses, ${turns} turns`}, {shared ? 'with others' : 'alone'}, {shared && world ? WORLD_PACES[wpace].name.toLowerCase() : (PACES.find(x => x[0] === pace)?.[1] || '').toLowerCase()}.</p>
                  </div>
                </div>
                <details class="fold">
                  <summary>More options</summary>
                  <div class="form">
                    <label class="row"><span class="lbl">{world ? 'World name' : 'Chronicle name'}</span><input type="text" value={name} placeholder={world ? `The world of ${house}` : `The chronicle of ${house}`} maxLength={50} onInput={e => setName((e.target as HTMLInputElement).value)} /></label>
                    {shared && (world || pace > 0) && (
                      <label class="row"><span class="lbl">Courier’s hour</span>
                        <select value={hour} onChange={e => setHour(+(e.target as HTMLSelectElement).value)}>
                          {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourName(h)} by this computer’s clock</option>)}
                        </select>
                        <span class="muted small">Each player sees it in their own time.</span>
                      </label>)}
                    {shared && !world && pace > 0 && (
                      <label class="check"><input type="checkbox" checked={early} onChange={e => setEarly((e.target as HTMLInputElement).checked)} /><span>Let the courier leave early when every desk has sealed. <span class="muted">Faster, but the pace is then set by the quickest table, and the slow turns are the point.</span></span></label>)}
                    {!world && <div class="row start"><span class="lbl">Length</span>
                      <div class="choices three">{[[24, 'Two years of the Realm'], [36, 'Three years'], [60, 'Five years']].map(([t, l]) => (
                        <button type="button" key={t} class={`choice ${turns === t ? 'on' : ''}`} onClick={() => setTurns(t as number)}><b>{t} turns</b><span>{l}. At this pace: {span(t as number, pace)}.</span></button>))}
                      </div>
                    </div>}
                    {!shared && (
                      <label class="row"><span class="lbl">Candle</span>
                        <select value={budget} onChange={e => setBudget(+(e.target as HTMLSelectElement).value)}>
                          <option value="0">No limit on desk time</option>
                          {[15, 20, 30, 45, 60, 90].map(m => <option key={m} value={m}>{m} minutes a turn</option>)}
                        </select>
                        <span class="muted small">A gentle limit. The top bar shows when you have sat long enough.</span>
                      </label>)}
                    {!shared && <label class="row"><span class="lbl">World seed</span><input type="number" value={seed} onInput={e => setSeed(+(e.target as HTMLInputElement).value || 1)} /><span class="muted small">The same seed draws the same map.</span></label>}
                    {shared && <label class="row"><span class="lbl">A word to join</span><input type="text" value={word} maxLength={60} placeholder="Optional. Only people who know it can sit down." onInput={e => setWord((e.target as HTMLInputElement).value)} /></label>}
                    {shared && conn?.info.needsKey && <label class="row"><span class="lbl">Server key</span><input type="text" value={adminKey} placeholder="This server needs its key to open a chronicle" onInput={e => setAdminKey((e.target as HTMLInputElement).value)} /></label>}
                  </div>
                </details>
              </>
            )}

            <div class="wiz-foot">
              {step > 0 && <Btn onClick={() => setStep(step - 1)}>Back</Btn>}
              {step < 3
                ? <Btn kind="seal" disabled={!ok[step]} onClick={() => setStep(step + 1)}>Next: {STEPS[step + 1].toLowerCase()}</Btn>
                : shared
                  ? <Btn kind="seal" disabled={!conn || !player.trim() || !house.trim()} onClick={startShared}>{world ? 'Found the world' : 'Open the lobby'}</Btn>
                  : <Btn kind="seal" disabled={!house.trim()} onClick={() => start()}>{world ? 'Found the world' : 'Begin the chronicle'}</Btn>}
              {step === 0 && shared && !conn && <span class="muted">Connect to a game server first.</span>}
              {step === 0 && shared && conn && !player.trim() && <span class="muted">Give your name.</span>}
              {step === 1 && !house.trim() && <span class="muted">Give the house a name.</span>}
              {err && <span class="warn">{err}</span>}
            </div>
          </div>
        </section>

        <section class="sec-join">
          <h2>{home ? 'Worlds on this server' : 'Join a shared chronicle or a living world'}</h2>
          <div class="form">
            {serverRow}
            {serverNote}
            {conn && joinable.length === 0 && <p class="muted">Nothing on this server has room for a new house right now.</p>}
            {conn && joinable.map(g => (
              <div class="card shelf" key={g.id}>
                <div class="grow">
                  <div class="shelf-head">
                    <b class="t">{g.name}</b>{g.world && <Pill tone="gold">Living world</Pill>}<Pill>{cadenceName(g.cadenceH)}</Pill>{g.locked && <Pill>Needs the word</Pill>}<span class="grow" />
                    {mineOn(g) ? <Pill tone="good">You have a seat here</Pill>
                      : joining === g.id ? null
                      : <Btn kind="primary" onClick={() => setJoining(g.id)}>{g.world ? 'Settle here' : g.status === 'lobby' ? 'Join' : 'Take a house'}</Btn>}
                  </div>
                  <div class="muted">Code {g.id} · {g.status === 'lobby' ? `in the lobby, ${g.seats.length} at the table` : g.world ? `${g.date}, ${g.regions} regions, ${g.houses} houses, ${g.seats.length} with a player` : `${g.date}, turn ${g.turn} of ${g.maxTurns}, ${g.seats.length} at the table, ${g.open.length} houses run by stewards`}</div>
                  <div class="muted">{g.seats.map(s => `${s.player} (${s.house})`).join(', ')}</div>
                  {joining === g.id && <JoinForm conn={conn} game={g} onSeat={p.onSeat} onCancel={() => setJoining(null)} />}
                </div>
              </div>))}
            <div class="row"><span class="lbl">Return link</span>
              <input type="text" value={key} placeholder="Paste your return link to sit down at a seat you already hold" onInput={e => setKey((e.target as HTMLInputElement).value)} />
              <Btn onClick={useKey} disabled={!key.trim()}>Sit down</Btn>
            </div>
            {keyErr && <p class="warn">{keyErr}</p>}
          </div>
        </section>
        <footer class="muted small">{isDesktop ? 'Chronicles you play alone are kept as files on this computer.' : 'Running in a browser: chronicles you play alone are kept in this browser’s storage.'} Seats in shared chronicles are kept on this computer too; the chronicles themselves live on their server.</footer>
      </div>
    </div>
  );
}
