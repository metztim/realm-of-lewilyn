import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ARCHETYPES, FACTIONS, courierReady, createGame, dateStr, fmt, runCourier, verdictFor, type Game, type Order } from '../engine';
import { Btn, Pill, SLOT_NAMES, UICtx, orderSlot, type Pick, type Tab, type UI } from './ctx';
import { cadenceName, desk, flush, fmtDur, fmtWhen, isDesktop, listChronicles, loadChronicle, safeName, saveSoon, type Summary } from './store';
import { MapView } from './Map';
import { OrdersTab, pickOnMap, settle } from './Orders';
import { ReportTab } from './Report';
import { RealmTab, ReachTab } from './Realm';
import { AlmanacTab } from './Almanac';

export function App() {
  const [g, setG] = useState<Game | null>(null);
  if (!g) return <Menu onOpen={setG} />;
  return <GameScreen key={g.name} g={g} onClose={async () => { saveSoon(g); await flush(); setG(null); }} />;
}

// ------------------------------------------------------------------ the desk

function GameScreen(p: { g: Game; onClose: () => void }) {
  const g = p.g, P = g.pos[g.player];
  const [ver, setVer] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [sel, setSel] = useState<[number, number] | null>(null);
  const [center, setCenter] = useState<{ x: number; y: number; n: number } | null>(null);
  const [tab, setTab] = useState<Tab>('report');
  const [draft, setDraft] = useState<Order | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [pick, setPick] = useState<Pick | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [arrived, setArrived] = useState(false);
  const locked = g.sealed || !!g.over;

  const ui: UI = useMemo(() => ({
    g, P, ver, sel, center, tab, draft, editing, pick, locked,
    act: fn => { fn(g); saveSoon(g); setVer(v => v + 1); },
    select: (x, y, c) => { setSel([x, y]); if (c) setCenter({ x, y, n: Date.now() }); },
    setTab, setDraft, setEditing, setPick,
    compose: (who, code) => { setTab('orders'); if (g.sealed || g.over) return; setEditing(null); setPick(null); setDraft(settle(g, { uid: 0, code: code || '', who, p: {} })); },
  }), [g, ver, sel, center, tab, draft, editing, pick, locked]);

  const ride = () => {
    runCourier(g); saveSoon(g); flush();
    setDraft(null); setEditing(null); setPick(null); setTab('report'); setArrived(true); setVer(v => v + 1);
  };
  const tick = useRef(0);
  useEffect(() => {
    const id = setInterval(() => {
      const t = Date.now(); setNow(t);
      if (!g.over && !g.sealed && document.hasFocus()) { g.spent[g.turn] = (g.spent[g.turn] || 0) + 1; if (++tick.current % 20 === 0) saveSoon(g); }
      if (courierReady(g, t)) ride();
    }, 1000);
    if (courierReady(g)) ride();
    const bye = () => { saveSoon(g); flush(); };
    window.addEventListener('beforeunload', bye);
    return () => { clearInterval(id); window.removeEventListener('beforeunload', bye); };
  }, [g]);

  const seal = () => { setConfirm(false); setPick(null); setDraft(null); setEditing(null); ui.act(g => { g.sealed = true; }); if (courierReady(g)) ride(); };
  const spent = g.spent[g.turn] || 0, budget = (g.budgetMin || 0) * 60, timed = g.cadenceH > 0, waiting = timed && now >= g.nextAt;
  const tabs: [Tab, string][] = [['report', 'Report'], ['orders', `Orders${P.orders.length ? ` (${P.orders.length})` : ''}`], ['realm', 'Realm'], ['reach', 'The Reach'], ['almanac', 'Almanac']];

  return (
    <UICtx.Provider value={ui}>
      <div class="app">
        <header class="top noprint">
          <div class="brand"><span class="t">Sealed Orders</span></div>
          <div class="top-item"><b class="t">{P.name}</b><span class="t muted wide">{FACTIONS[P.faction].name}</span></div>
          <div class="top-item"><b class="t">{dateStr(g)}</b><span class="t muted mid">turn {Math.min(g.turn, g.maxTurns)} of {g.maxTurns}</span></div>
          <div class="top-item"><b class="t">{fmt(P.crowns)} crowns</b><span class="t muted wide">{P.income >= 0 ? '+' : ''}{fmt(P.income)} last month · renown {P.renown}</span></div>
          <div class={`top-item candle ${budget && spent > budget ? 'over' : ''}`} title="Time at the desk this turn">
            <b class="t">{Math.floor(spent / 60)}{budget ? ` of ${g.budgetMin}` : ''} min<span class="mid"> at the desk</span></b>
            {budget > 0 && <span class="candle-bar mid"><span style={{ width: `${Math.min(100, spent / budget * 100)}%` }} /></span>}
          </div>
          <span class="grow" />
          <div class="top-item">
            {g.over ? <b class="t">The chronicle is closed</b>
              : g.sealed ? <><b class="t">Orders sealed</b><span class="t muted">the courier rides {fmtWhen(g.nextAt)}, in {fmtDur(g.nextAt - now)}</span></>
              : !timed ? <span class="t muted">Untimed: the courier rides when you seal</span>
              : waiting ? <b class="t">The courier is waiting for your orders</b>
              : <><b class="t">The courier rides {fmtWhen(g.nextAt)}</b><span class="t muted mid">in {fmtDur(g.nextAt - now)}</span></>}
          </div>
          {!g.over && (g.sealed
            ? <Btn onClick={() => ui.act(g => { g.sealed = false; })}>Break the seal</Btn>
            : <Btn kind="seal" onClick={() => setConfirm(true)}>{!timed || waiting ? 'Seal and send' : 'Seal the orders'}</Btn>)}
          <Btn kind="quiet" onClick={p.onClose}>Chronicles</Btn>
        </header>
        <main class="main">
          <MapView onCell={(x, y, shift) => { if (pick && draft) pickOnMap(ui, x, y, shift); else setSel([x, y]); }} />
          <aside class="panel">
            <nav class="tabs noprint">{tabs.map(([k, l]) => <button key={k} type="button" class={tab === k ? 'on' : ''} onClick={() => setTab(k)}><span>{l}</span></button>)}</nav>
            {tab === 'report' && <ReportTab />}
            {tab === 'orders' && <OrdersTab />}
            {tab === 'realm' && <RealmTab />}
            {tab === 'reach' && <ReachTab />}
            {tab === 'almanac' && <AlmanacTab />}
          </aside>
        </main>
        {confirm && (
          <div class="veil noprint" onClick={() => setConfirm(false)}>
            <div class="dialog" onClick={e => e.stopPropagation()}>
              <h2>Seal the orders for {dateStr(g)}?</h2>
              {P.orders.length === 0
                ? <p>You have written no orders. Your holdings will keep working as they are and your forces will hold their ground.</p>
                : <ul>{SLOT_NAMES.map((n, i) => { const c = P.orders.filter(o => orderSlot(o) === i).length; return c ? <li key={n}>{n}: {c}</li> : null; })}</ul>}
              <p class="muted">{!timed || waiting ? 'The courier leaves at once. The month turns and the report comes straight back.' : `The courier rides ${fmtWhen(g.nextAt)}. Until then you can break the seal and change anything.`}</p>
              <div class="actions"><Btn kind="seal" onClick={seal}>Press the seal</Btn><Btn kind="quiet" onClick={() => setConfirm(false)}>Keep writing</Btn></div>
            </div>
          </div>
        )}
        {arrived && (
          <div class="veil noprint" onClick={() => setArrived(false)}>
            <div class="dialog" onClick={e => e.stopPropagation()}>
              <h2>{g.over ? 'The chronicle has closed' : 'The courier has returned'}</h2>
              <p>{g.over ? verdictFor(g, P) : `The report for ${P.reports[P.reports.length - 1]?.date} is on your desk. It is now ${dateStr(g)}.`}</p>
              {!g.over && timed && <p class="muted">The next courier rides {fmtWhen(g.nextAt)}. Read, write your orders when it suits you, and seal them before then, or after: the courier waits.</p>}
              <div class="actions"><Btn kind="primary" onClick={() => setArrived(false)}>Read the report</Btn></div>
            </div>
          </div>
        )}
      </div>
    </UICtx.Provider>
  );
}

// ------------------------------------------------------------------ the shelf of chronicles

const HOUSE_IDEAS = ['Aldermere', 'Brackwater', 'Tolland', 'Hesketh', 'Marlowe', 'Pendry', 'Ravenhal', 'Strand'];
const PACES: [number, string, string][] = [
  [24, 'One turn a day', 'Write today, read tomorrow. The courier leaves at four each morning.'],
  [72, 'One turn every three days', 'Two sittings a week.'],
  [168, 'One turn a week', 'The pace of the old postal games.'],
  [0, 'Untimed', 'The month turns as soon as you seal. For practice and for learning the orders.'],
];
const span = (turns: number, h: number) => { const d = turns * h / 24; return d <= 0 ? 'as fast as you play' : d < 60 ? `about ${Math.round(d / 7)} weeks` : d < 730 ? `about ${Math.round(d / 30.4)} months` : `about ${(d / 365).toFixed(1)} years`; };

function Menu(p: { onOpen: (g: Game) => void }) {
  const [list, setList] = useState<Summary[] | null>(null);
  const [gone, setGone] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [house, setHouse] = useState(HOUSE_IDEAS[Math.floor(Math.random() * HOUSE_IDEAS.length)]);
  const [faction, setFaction] = useState(1);
  const [arch, setArch] = useState('warden');
  const [pace, setPace] = useState(24);
  const [turns, setTurns] = useState(36);
  const [budget, setBudget] = useState(30);
  const [seed, setSeed] = useState(Math.floor(Math.random() * 90000) + 10000);
  const refresh = () => listChronicles().then(setList);
  useEffect(() => { refresh(); }, []);
  const start = async () => {
    const taken = new Set((list || []).map(s => s.file));
    let nm = safeName(name || `The chronicle of ${house}`), n = 2;
    while (taken.has(nm)) nm = `${safeName(name || `The chronicle of ${house}`)} ${n++}`;
    const g = createGame({ seed, name: nm, house: safeName(house).slice(0, 24) || 'Aldermere', faction, arch, cadenceH: pace, maxTurns: turns });
    g.budgetMin = budget;
    await desk.write(nm, JSON.stringify(g));
    p.onOpen(g);
  };
  const now = Date.now();
  return (
    <div class="menu">
      <div class="menu-inner">
        <header>
          <h1>Sealed Orders</h1>
          <p class="lede">A strategy game played by courier. Write a month of orders for your house, seal them, and read what came of it when the courier returns: tomorrow, or next week. One sitting a turn, and the Reach waits for you.</p>
        </header>
        {list && list.length > 0 && (
          <section>
            <h2>Your chronicles</h2>
            {list.map(s => (
              <div class="card shelf" key={s.file}>
                <div class="grow">
                  <div class="shelf-head">
                    <b class="t">{s.name}</b><Pill>{cadenceName(s.cadenceH)}</Pill><span class="grow" />
                    <Btn kind="primary" onClick={async () => { const g = await loadChronicle(s.file); if (g) p.onOpen(g); }}>Open</Btn>
                    {gone === s.file
                      ? <Btn kind="danger" onClick={async () => { await desk.remove(s.file); setGone(null); refresh(); }}>Burn it for good</Btn>
                      : <Btn kind="quiet" onClick={() => setGone(s.file)}>Burn</Btn>}
                  </div>
                  <div class="muted">{s.house}, {FACTIONS[s.faction].name} · {s.date} · turn {Math.min(s.turn, s.maxTurns)} of {s.maxTurns}</div>
                  <div class="muted">{s.over ? 'Closed.' : s.cadenceH <= 0 ? 'Untimed.' : s.sealed ? (now >= s.nextAt ? 'The courier has ridden. A report is waiting.' : `Sealed. The courier rides ${fmtWhen(s.nextAt)}.`) : now >= s.nextAt ? 'The courier is waiting for your orders.' : `Orders are due ${fmtWhen(s.nextAt)}.`}</div>
                </div>
              </div>
            ))}
          </section>
        )}
        <section>
          <h2>Begin a chronicle</h2>
          <div class="form">
            <label class="row"><span class="lbl">Your house</span><input type="text" value={house} maxLength={24} onInput={e => setHouse((e.target as HTMLInputElement).value)} /></label>
            <label class="row"><span class="lbl">Chronicle name</span><input type="text" value={name} placeholder={`The chronicle of ${house}`} maxLength={50} onInput={e => setName((e.target as HTMLInputElement).value)} /></label>
            <div class="row start"><span class="lbl">Faction</span>
              <div class="choices">{[1, 2, 3, 4].map(f => (
                <button type="button" key={f} class={`choice ${faction === f ? 'on' : ''}`} onClick={() => setFaction(f)}>
                  <b><span class="dot" style={{ background: FACTIONS[f].color }} /> {FACTIONS[f].name}</b><span>{FACTIONS[f].blurb}</span>
                </button>))}
              </div>
            </div>
            <div class="row start"><span class="lbl">Kind of house</span>
              <div class="choices three">{Object.entries(ARCHETYPES).map(([k, a]) => (
                <button type="button" key={k} class={`choice ${arch === k ? 'on' : ''}`} onClick={() => setArch(k)}><b>{a.name}</b><span>{a.blurb}</span></button>))}
              </div>
            </div>
            <div class="row start"><span class="lbl">Pace</span>
              <div class="choices">{PACES.map(([h, l, d]) => (
                <button type="button" key={h} class={`choice ${pace === h ? 'on' : ''}`} onClick={() => setPace(h)}><b>{l}</b><span>{d}</span></button>))}
              </div>
            </div>
            <div class="row start"><span class="lbl">Length</span>
              <div class="choices three">{[[24, 'Two years of the Reach'], [36, 'Three years'], [60, 'Five years']].map(([t, l]) => (
                <button type="button" key={t} class={`choice ${turns === t ? 'on' : ''}`} onClick={() => setTurns(t as number)}><b>{t} turns</b><span>{l}. At this pace: {span(t as number, pace)}.</span></button>))}
              </div>
            </div>
            <label class="row"><span class="lbl">Candle</span>
              <select value={budget} onChange={e => setBudget(+(e.target as HTMLSelectElement).value)}>
                <option value="0">No limit on desk time</option>
                {[15, 20, 30, 45, 60, 90].map(m => <option key={m} value={m}>{m} minutes a turn</option>)}
              </select>
              <span class="muted small">A gentle limit. The top bar shows when you have sat long enough.</span>
            </label>
            <label class="row"><span class="lbl">World seed</span><input type="number" value={seed} onInput={e => setSeed(+(e.target as HTMLInputElement).value || 1)} /><span class="muted small">The same seed draws the same map.</span></label>
            <div class="actions"><Btn kind="seal" onClick={start}>Open the chronicle</Btn></div>
          </div>
        </section>
        <footer class="muted small">{isDesktop ? 'Chronicles are kept as files on this computer.' : 'Running in a browser: chronicles are kept in this browser’s storage.'}</footer>
      </div>
    </div>
  );
}
