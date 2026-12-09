import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { FACTIONS, openContests, courierReady, dateStr, fmt, runCourier, verdictFor, type Ev, type Game, type Order } from '../engine';
import { Btn, SLOT_NAMES, UICtx, orderSlot, type Net, type Pick, type Tab, type UI } from './ctx';
import { flush, fmtDur, fmtWhen, saveSoon, turnLine } from './store';
import { HeraldsTab } from './World';
import { Packet } from './Packet';
import { Shield } from './art';
import { MapView } from './Map';
import { OrdersTab, pickOnMap, settle } from './Orders';
import { ReportTab } from './Report';
import { RealmTab, ReachTab } from './Realm';
import { AlmanacTab } from './Almanac';
import { LettersTab } from './Letters';
import { ModeSwitch } from './theme';
import { HowTo, howToSeen } from './Guide';

// ------------------------------------------------------------------ the desk

export function GameScreen(p: { g: Game; onClose: () => void; net?: Net; hold?: boolean }) {
  const g = p.g, P = g.pos[g.player], net = p.net;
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
  const [guide, setGuide] = useState(() => !howToSeen.get());
  const closeGuide = () => { howToSeen.set(); setGuide(false); };
  const [playing, setPlaying] = useState<{ evs: Ev[]; n: number } | null>(null);
  const locked = g.sealed || !!g.over || (!!net && !P.alive);

  const ui: UI = useMemo(() => ({
    g, P, ver, sel, center, tab, draft, editing, pick, locked, net, playing,
    play: evs => { if (evs.length) { setSel(null); setPlaying({ evs, n: Date.now() }); } }, stopPlay: () => setPlaying(null),
    act: fn => { fn(g); if (net) net.changed(); else saveSoon(g); setVer(v => v + 1); },
    select: (x, y, c) => { setSel([x, y]); if (c) setCenter({ x, y, n: Date.now() }); },
    setTab, setDraft, setEditing, setPick,
    compose: (who, code) => { setTab('orders'); if (locked) return; setEditing(null); setPick(null); setDraft(settle(g, { uid: 0, code: code || '', who, p: {} })); },
  }), [g, ver, sel, center, tab, draft, editing, pick, locked, net, playing]);

  const ride = () => {
    runCourier(g); saveSoon(g); flush();
    setDraft(null); setEditing(null); setPick(null); setTab('report'); setArrived(true); setVer(v => v + 1);
  };
  const tick = useRef(0);
  useEffect(() => {
    const id = setInterval(() => {
      const t = Date.now(); setNow(t);
      if (!g.over && !g.sealed && document.hasFocus()) {
        g.spent[g.turn] = (g.spent[g.turn] || 0) + 1;
        if (net) { if (++tick.current % 60 === 0) net.changed(0); } else if (++tick.current % 20 === 0) saveSoon(g);
      }
      if (!net && courierReady(g, t)) ride();
    }, 1000);
    if (!net && courierReady(g)) ride();
    const bye = () => { if (net) net.changed(0); else { saveSoon(g); flush(); } };
    window.addEventListener('beforeunload', bye);
    return () => { clearInterval(id); window.removeEventListener('beforeunload', bye); };
  }, [g]);
  // In a shared chronicle the month turns on the server. When a new one arrives, say so.
  const seenTurn = useRef(g.turn);
  useEffect(() => {
    if (net && g.turn !== seenTurn.current) { setDraft(null); setEditing(null); setPick(null); setConfirm(false); setTab('report'); setArrived(true); }
    seenTurn.current = g.turn;
  }, [g.turn]);

  const seal = () => { setConfirm(false); setPick(null); setDraft(null); setEditing(null); ui.act(g => { g.sealed = true; }); if (net) net.changed(0); else if (courierReady(g)) ride(); };
  const spent = g.spent[g.turn] || 0, budget = (g.budgetMin || 0) * 60, timed = g.cadenceH > 0, waiting = !net && timed && now >= g.nextAt;
  const left = g.nextAt - now;
  const desks = net ? net.info.seats.filter(s => s.alive) : [], sealedN = desks.filter(s => s.sealed).length;
  const heraldN = openContests(g, P.id).length;
  const lastRep = P.reports[P.reports.length - 1];
  const tabs: [Tab, string][] = [['report', 'Report'], ['orders', `Orders${P.orders.length ? ` (${P.orders.length})` : ''}`], ['realm', P.home ? 'Holdings' : 'Band'], ['reach', g.world ? 'World' : 'Realm'], ['heralds', `Heralds${heraldN ? ` (${heraldN})` : ''}`], ...(net ? [['letters', `Letters${net.unread ? ` (${net.unread})` : ''}`] as [Tab, string]] : []), ['almanac', 'Almanac']];

  return (
    <UICtx.Provider value={ui}>
      <div class="app">
        <header class="top noprint">
          <div class="brand"><span class="t">The Realm of Lewilyn</span></div>
          <div class="top-item"><Shield name={P.name} faction={P.faction} size={24} /><b class="t">{P.name}</b><span class="t muted wide">{FACTIONS[P.faction].name}</span></div>
          <div class="top-item"><b class="t">{dateStr(g)}</b><span class="t muted mid">{turnLine(g.turn, g.maxTurns)}</span></div>
          <div class="top-item"><b class="t">{fmt(P.crowns)} crowns</b><span class="t muted wide">{P.income >= 0 ? '+' : ''}{fmt(P.income)} last month · renown {P.renown}</span></div>
          <div class={`top-item candle ${budget && spent > budget ? 'over' : ''}`} title="Time at the desk this turn">
            <b class="t">{Math.floor(spent / 60)}{budget ? ` of ${g.budgetMin}` : ''} min<span class="mid"> at the desk</span></b>
            {budget > 0 && <span class="candle-bar mid"><span style={{ width: `${Math.min(100, spent / budget * 100)}%` }} /></span>}
          </div>
          <span class="grow" />
          <div class="top-item">
            {g.over ? <b class="t">The chronicle is closed</b>
              : net?.stale ? <Btn small onClick={() => location.reload()}>The game has been improved: reload</Btn>
              : net ? (net.offline ? <b class="t warn" title="Your orders are kept on this desk and are sent as soon as the server answers.">No word from the server</b>
                : net.info.paused ? <b class="t">The host has stopped the clock</b>
                : timed ? <><span class={`due ${g.sealed || !P.alive ? 'done' : left < 3 * 3600000 ? 'late' : left < 24 * 3600000 ? 'soon' : ''}`} title="The courier rides then for every house at once. Whatever lies on your desk is carried out."><span class="t due-l">{g.sealed ? 'Sealed. Courier rides' : 'Orders due'}</span><b class="t">{fmtWhen(g.nextAt)}</b><span class="t due-n">{fmtDur(left)} left</span></span><span class="t muted mid">{sealedN} of {desks.length} sealed</span></>
                : <><b class="t">The courier rides when all have sealed</b><span class="t muted mid">{sealedN} of {desks.length} sealed</span></>)
              : g.sealed ? <><b class="t">Orders sealed</b><span class="t muted">the courier rides {fmtWhen(g.nextAt)}, in {fmtDur(g.nextAt - now)}</span></>
              : !timed ? <span class="t muted">Untimed: the courier rides when you seal</span>
              : waiting ? <b class="t">The courier is waiting for your orders</b>
              : <><b class="t">The courier rides {fmtWhen(g.nextAt)}</b><span class="t muted mid">in {fmtDur(g.nextAt - now)}</span></>}
          </div>
          {!g.over && (!net || P.alive) && (g.sealed
            ? <Btn onClick={() => ui.act(g => { g.sealed = false; })}>Break the seal</Btn>
            : <Btn kind="seal" onClick={() => setConfirm(true)}>{!net && (!timed || waiting) ? 'Seal and send' : 'Seal the orders'}</Btn>)}
          <ModeSwitch />
          <Btn kind="quiet" title="How a turn works, when it is due, and what happens if you miss one" onClick={() => setGuide(true)}>Guide</Btn>
          <Btn kind="quiet" onClick={() => { if (net) net.changed(0); p.onClose(); }}>Chronicles</Btn>
        </header>
        <main class="main">
          <MapView onCell={(x, y, shift) => { if (pick && draft) pickOnMap(ui, x, y, shift); else setSel([x, y]); }} />
          <aside class="panel">
            <nav class="tabs noprint">{tabs.map(([k, l]) => <button key={k} type="button" class={tab === k ? 'on' : ''} onClick={() => setTab(k)}><span>{l}</span></button>)}</nav>
            {tab === 'report' && <ReportTab />}
            {tab === 'orders' && <OrdersTab />}
            {tab === 'realm' && <RealmTab />}
            {tab === 'reach' && <ReachTab />}
            {tab === 'heralds' && <HeraldsTab />}
            {tab === 'letters' && net && <LettersTab />}
            {tab === 'almanac' && <AlmanacTab />}
          </aside>
        </main>
        <Packet />
        {confirm && (
          <div class="veil noprint" onClick={() => setConfirm(false)}>
            <div class="dialog" onClick={e => e.stopPropagation()}>
              <h2>Seal the orders for {dateStr(g)}?</h2>
              {P.orders.length === 0
                ? <p>You have written no orders. Your holdings will keep working as they are and your forces will hold their ground.</p>
                : <ul>{SLOT_NAMES.map((n, i) => { const c = P.orders.filter(o => orderSlot(o) === i).length; return c ? <li key={n}>{n}: {c}</li> : null; })}</ul>}
              {net
                ? <p class="muted">{timed ? `The courier rides ${fmtWhen(g.nextAt)}, whether you have sealed or not. Sealing tells the other houses you are done.${net.info.early ? ' If every desk has sealed, the courier leaves at once.' : ''} Until it rides you can break the seal and change anything.` : 'The courier rides as soon as every desk has sealed. Until then you can break the seal and change anything.'}</p>
                : <p class="muted">{!timed || waiting ? 'The courier leaves at once. The month turns and the report comes straight back.' : `The courier rides ${fmtWhen(g.nextAt)}. Until then you can break the seal and change anything.`}</p>}
              <div class="actions"><Btn kind="seal" onClick={seal}>Press the seal</Btn><Btn kind="quiet" onClick={() => setConfirm(false)}>Keep writing</Btn></div>
            </div>
          </div>
        )}
        {guide && !p.hold && !arrived && !g.over && <HowTo shared={!!net} timed={timed} nextAt={g.nextAt} early={net?.info.early} info={net?.info} server={net?.seat.server} onClose={closeGuide} />}
        {arrived && (
          <div class="veil noprint" onClick={() => setArrived(false)}>
            <div class="dialog" onClick={e => e.stopPropagation()}>
              <h2>{g.over ? 'The chronicle has closed' : 'The courier has returned'}</h2>
              <p>{g.over ? verdictFor(g, P) : `The report for ${P.reports[P.reports.length - 1]?.date} is on your desk. It is now ${dateStr(g)}.`}</p>
              {!g.over && timed && <p class="muted">{net ? `The next courier rides ${fmtWhen(g.nextAt)}. It keeps its hour: whatever lies on your desk then is carried out.` : `The next courier rides ${fmtWhen(g.nextAt)}. Read, write your orders when it suits you, and seal them before then, or after: the courier waits.`}</p>}
              <div class="actions">{!g.over && !!lastRep?.events?.length && <Btn kind="seal" onClick={() => { setArrived(false); ui.play(lastRep.events!); }}>Watch the month</Btn>}<Btn kind="primary" onClick={() => setArrived(false)}>Read the report</Btn></div>
            </div>
          </div>
        )}
      </div>
    </UICtx.Provider>
  );
}
