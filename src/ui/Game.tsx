import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { FACTIONS, SPECS, openContests, courierReady, dateStr, describe, fmt, locAt, ownForces, runCourier, verdictFor, type Ev, type Game, type Order } from '../engine';
import { Btn, SLOT_NAMES, UICtx, orderSlot, type Net, type Pick, type Scene, type Tab, type UI } from './ctx';
import { flush, fmtDur, fmtWhen, saveSoon, turnLine } from './store';
import { HeraldsTab } from './World';
import { Packet } from './Packet';
import { Shield } from './art';
import { MapView } from './Map';
import { OrdersTab, pickOnMap, settle } from './Orders';
import { ReportTab } from './Report';
import { ReachTab } from './Realm';
import { AlmanacTab } from './Almanac';
import { LettersTab } from './Letters';
import { ModeSwitch } from './theme';
import { HowTo, howToSeen } from './Guide';
import { InHand } from './Act';
import { actsOf, councilAuto, endOf, firstSeen, marchOf, place, plannedActs, plotMarch, rival, tell } from './counsel';
import { calm, matters, planStore, seatsOf, stopsOf, takeAll, type Plan } from './advisors';
import { Counsel, RoundBar } from './Seats';
import { Rail } from './Rail';
import { CommandBar } from './Command';
import { CouncilTab } from './Council';
import { CityScene } from './City';
import { ArmyScene } from './Army';
import { CharScene, HouseScene } from './Court';
import { BattleScene, fightsIn } from './Battle';
import { RecapBar, RecapScene } from './Recap';
import { Foresight, SealOutlook, useGist } from './Outlook';
import { aheadOf } from './ahead';
import { slidesOf } from './stops';
import { ChatCouncilTab, SittingBar, followPref, quietPref } from './Sitting';
import type { Look, Pointer } from '../net/protocol';
import './game.css';

// ------------------------------------------------------------------ the desk

/** The treasury in the bar across the top, with where it stands when this month ends and whether trouble is on the way. */
function Purse(p: { onOpen: () => void }) {
  const ui = useContext(UICtx), { g, P } = ui, gist = useGist();
  return (
    <button type="button" class="top-item purse" onClick={p.onOpen} title={g.over ? 'The treasury' : gist.first || 'The months ahead, as the orders on your desk stand. Click for the whole outlook.'}>
      <b class="t">{fmt(P.crowns)} crowns</b>
      {!g.over && <span class="t muted mid">{fmt(gist.next)} when the month ends</span>}
      {!g.over && gist.trouble > 0 && <span class="mark bad" />}
      <span class="t muted wide">renown {P.renown}</span>
    </button>
  );
}

export function GameScreen(p: { g: Game; onClose: () => void; net?: Net; hold?: boolean }) {
  const g = p.g, P = g.pos[g.player], net = p.net;
  const [ver, setVer] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [sel, setSel] = useState<[number, number] | null>(null);
  const [center, setCenter] = useState<{ x: number; y: number; n: number } | null>(null);
  // With an assistant seated, the council sits in the chat and the desk is kept quiet: the screen shows, the chat tells.
  const [quietOn, setQuietOn] = useState(() => quietPref.get());
  const quiet = !!net?.aide.has && quietOn;
  const [chatView, setChatView] = useState(false);
  const [follow, setFollowRaw] = useState(() => followPref.get());
  const [fresh, setFresh] = useState<number[]>([]);
  const [tab, setTab] = useState<Tab>(quiet ? 'orders' : 'council');
  const [draft, setDraft] = useState<Order | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [pick, setPickRaw] = useState<Pick | null>(null);
  const [scene, setScene] = useState<Scene>({ k: 'map' });
  const [focusRaw, setFocus] = useState<number | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: () => void; n: number } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [auto, setAuto] = useState(() => councilAuto.get());
  const [arrived, setArrived] = useState(false);
  const [guide, setGuide] = useState(() => !howToSeen.get());
  const closeGuide = () => { howToSeen.set(); setGuide(false); };
  const [playing, setPlaying] = useState<{ evs: Ev[]; n: number } | null>(null);
  const locked = g.sealed || !!g.over || (!!net && !P.alive);
  // what the player has told the council, and what the council makes of the month
  // In a shared chronicle the course is kept with the desk on the server, so that the assistant reads and sets the same one.
  const [planHere, setPlanRaw] = useState<Plan>(() => planStore.get(g, P));
  const plan: Plan = net ? net.plan : planHere;
  useEffect(() => { if (net && !net.plan.course && !net.plan.goals.length && (planHere.course || planHere.goals.length)) net.setPlan(planHere); }, [!!net]);
  const [round, setRound] = useState<number | null>(null);
  const ms = useMemo(() => (locked ? [] : matters(g, P, plan)), [g, ver, locked, plan]);
  const seats = useMemo(() => seatsOf(g, P), [g, ver]);
  const ahead = useMemo(() => aheadOf(g, P), [g, ver]);
  const [recap, setRecap] = useState<{ rep: number; i: number } | null>(null);
  const ff = focusRaw != null ? g.forces[focusRaw] : undefined, focus = ff && ff.pos === P.id && ff.type === 'field' ? ff.id : null;

  const ui: UI = useMemo(() => {
    const act: UI['act'] = fn => { fn(g); if (net) net.changed(); else saveSoon(g); setVer(v => v + 1); };
    const say: UI['say'] = (text, undo) => setToast({ text, undo, n: Date.now() });
    const setPick = (k: Pick | null) => { if (k) setScene({ k: 'map' }); setPickRaw(k); };
    return {
      g, P, ver, sel, center, tab, draft, editing, pick, locked, net, playing, scene, focus, act, say, setPick, quiet, fresh,
      plan, ms, seats, round, ahead, recap, seal: () => setConfirm(true),
      tour: (rep, i = 0) => { if (rep == null) { setRecap(null); return; } setRound(null); setPickRaw(null); setDraft(null); setEditing(null); setPlaying(null); setRecap({ rep, i }); },
      setPlan: v => { planStore.set(g, P, v); setPlanRaw(v); net?.setPlan(v); },
      walk: i => {
        if (i == null) { setRound(null); return; }
        const stops = stopsOf(g, P), k = Math.max(0, Math.min(stops.length - 1, i)), s = stops[k];
        setRound(k); setRecap(null); setPickRaw(null); setDraft(null); setEditing(null);
        if (s.kind === 'holding') setScene({ k: 'city', id: s.id });
        else if (s.kind === 'char') setScene({ k: 'char', id: s.id });
        else if (s.kind === 'force') setScene({ k: 'army', id: s.id });
        else if (s.kind === 'house') setScene({ k: 'house' });
        else { setScene({ k: 'map' }); setTab(s.kind === 'report' ? 'report' : s.kind === 'course' ? 'council' : 'orders'); }
      },
      play: evs => { if (evs.length) { setSel(null); setScene({ k: 'map' }); setPlaying({ evs, n: Date.now() }); } }, stopPlay: () => setPlaying(null),
      select: (x, y, c) => { setSel([x, y]); if (c) { setScene({ k: 'map' }); setCenter({ x, y, n: Date.now() }); } },
      setTab, setDraft, setEditing, setFocus,
      open: s => { if (s.k !== 'map') setPickRaw(null); setScene(s); },
      compose: (who, code) => {
        if (code) { if (locked) return; setEditing(null); setPickRaw(null); setDraft(settle(g, { uid: 0, code, who, p: {} })); return; }
        const c = g.chars[who], f = g.forces[who];
        setScene(c ? { k: 'char', id: who } : f ? (f.type === 'location' ? { k: 'city', id: who } : { k: 'army', id: who }) : { k: 'house' });
      },
      give: (code, who, params = {}, line) => {
        const spec = SPECS[code], c = g.chars[who]; if (locked || !spec) return;
        const o: Order = { uid: 0, code, who, p: { ...params } }, old = rival(P, o), before = old ? { ...old, p: { ...old.p } } : null;
        if (spec.acts && c && !old && plannedActs(P, c) + spec.acts > actsOf(c)) { say(`${c.name} has no actions left this month.`); return; }
        let uid = 0;
        act(g => { uid = place(g.pos[g.player], o); });
        if (line === '') return;
        const d = tell(g, { ...o, uid }), whoName = c ? c.name : g.forces[who]?.name || P.name;
        say(line || `${whoName}: ${spec.name.toLowerCase()}${d ? ` (${d})` : ''}`, () => act(g => { const list = g.pos[g.player].orders, i = list.findIndex(x => x.uid === uid); if (i < 0) return; if (before) list[i] = before; else list.splice(i, 1); }));
      },
      strike: uid => {
        const i = P.orders.findIndex(x => x.uid === uid); if (i < 0 || locked) return;
        const o = P.orders[i];
        act(g => { g.pos[g.player].orders.splice(i, 1); });
        say(`Taken back: ${SPECS[o.code]?.name.toLowerCase() || 'the order'}.`, () => act(g => { const list = g.pos[g.player].orders; if (!list.some(x => x.uid === o.uid)) list.splice(Math.min(i, list.length), 0, o); }));
      },
    };
  }, [g, ver, sel, center, tab, draft, editing, pick, locked, net, playing, scene, focus, plan, ms, seats, round, ahead, recap, quiet, fresh]);

  useEffect(() => { if (scene.k === 'city') firstSeen.mark('city'); if (scene.k === 'army' || focus != null) firstSeen.mark('army'); }, [scene.k, focus]);
  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(t => (t && t.n === toast.n ? null : t)), 6000); return () => clearTimeout(id); }, [toast?.n]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || confirm || arrived) return;
      if (recap) { setRecap(null); return; }
      if (draft) { setDraft(null); setEditing(null); setPickRaw(null); } else if (scene.k !== 'map') setScene({ k: 'map' }); else if (focus != null) setFocus(null); else setSel(null);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [draft, scene, focus, confirm, arrived, recap]);

  const ride = () => {
    runCourier(g); saveSoon(g); flush();
    setDraft(null); setEditing(null); setPickRaw(null); setScene({ k: 'map' }); setFocus(null); setToast(null); setRound(null); setRecap(null); setTab('report'); setArrived(true); setVer(v => v + 1);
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
    if (net && g.turn !== seenTurn.current) { setDraft(null); setEditing(null); setPickRaw(null); setConfirm(false); setScene({ k: 'map' }); setFocus(null); setRound(null); setRecap(null); setTab('report'); setArrived(true); }
    seenTurn.current = g.turn;
  }, [g.turn]);

  // ---- the table shared with an assistant: it is told what this screen shows, and may turn the screen to what it speaks of
  const lookNow = (): Omit<Look, 'at'> => {
    if (recap) { const r = P.reports[recap.rep], stops = r ? slidesOf(g, P, r, P.reports[recap.rep - 1]) : []; return { what: 'month', stop: stops[recap.i]?.key }; }
    if (scene.k === 'city') return { what: 'holding', id: scene.id };
    if (scene.k === 'army') return { what: 'force', id: scene.id };
    if (scene.k === 'char') return { what: 'person', id: scene.id };
    if (scene.k === 'house') return { what: 'house' };
    if (scene.k === 'battle') return { what: 'battle', id: scene.i };
    return { what: 'map', tab, ...(focus != null ? { id: focus } : {}), ...(sel ? { x: sel[0], y: sel[1] } : {}) };
  };
  const seated = !!net?.aide.has, lookKey = seated ? JSON.stringify(lookNow()) : '';
  useEffect(() => {
    if (!net || !seated || g.over) return;
    const send = () => { if (document.visibilityState === 'visible') net.look(JSON.parse(lookKey)); };
    const first = setTimeout(send, 350), beat = setInterval(send, 40000);
    document.addEventListener('visibilitychange', send);
    return () => { clearTimeout(first); clearInterval(beat); document.removeEventListener('visibilitychange', send); };
  }, [lookKey, seated, g.turn]);

  const point = net?.aide.point || null, pointSeen = useRef<number | null>(null);
  const goTo = (pt: Pointer) => {
    const rep = P.reports.length - 1, last = P.reports[rep];
    setArrived(false); setRound(null); setPlaying(null);
    const leave = () => { setRecap(null); setPickRaw(null); };
    if (pt.what === 'holding' && pt.id != null && g.forces[pt.id]) { leave(); setScene({ k: 'city', id: pt.id }); }
    else if (pt.what === 'force' && pt.id != null && g.forces[pt.id]) { leave(); setScene({ k: 'army', id: pt.id }); }
    else if (pt.what === 'person' && pt.id != null && g.chars[pt.id]) { leave(); setScene({ k: 'char', id: pt.id }); }
    else if (pt.what === 'house') { leave(); setScene({ k: 'house' }); }
    else if (pt.what === 'month' && last) { const i = slidesOf(g, P, last, P.reports[rep - 1]).findIndex(s => s.key === pt.stop); ui.tour(rep, Math.max(0, i)); }
    else if (pt.what === 'battle' && last) { leave(); setScene({ k: 'battle', rep, i: pt.id || 0 }); }
    else if (pt.what === 'playback' && last?.events?.length) { leave(); ui.play(last.events); }
    else if (pt.what === 'orders' || pt.what === 'report') { leave(); setScene({ k: 'map' }); setTab(pt.what); }
    else if (pt.what === 'map') {
      leave(); setScene({ k: 'map' });
      const f = pt.id != null ? g.forces[pt.id] : undefined, x = pt.x ?? f?.x, y = pt.y ?? f?.y;
      if (f && f.pos === P.id && f.type === 'field') setFocus(f.id);
      if (x != null && y != null) { setSel([x, y]); setCenter({ x, y, n: Date.now() }); }
    }
  };
  useEffect(() => {
    if (!point) return;
    const was = pointSeen.current; pointSeen.current = point.n;
    if (was === point.n) return;
    // A pointer left from an earlier visit is not followed when the game is opened; one made a moment ago is.
    if (was == null && Date.now() - point.at > 60000) return;
    // Nothing is taken out of the player's hand: with an order half written, or the seal in front of them, the screen stays.
    if (!follow || draft || confirm) return;
    goTo(point);
  }, [point?.n]);

  // Orders the assistant wrote arrive with a fresh copy of the desk. Say so, and mark them for a while.
  const desk = useRef({ g, turn: g.turn, uids: P.orders.map(o => o.uid), sealed: g.sealed });
  useEffect(() => {
    const was = desk.current, uids = P.orders.map(o => o.uid);
    if (net && was.g !== g && was.turn === g.turn) {
      const added = uids.filter(u => !was.uids.includes(u)), gone = was.uids.filter(u => !uids.includes(u)).length;
      if (added.length || gone) {
        setFresh(added);
        const parts = [added.length ? `wrote ${added.length === 1 ? 'an order' : `${added.length} orders`}` : '', gone ? `took back ${gone === 1 ? 'one' : gone}` : ''].filter(Boolean).join(' and ');
        ui.say(`Your council ${parts}.${added.length && tab !== 'orders' ? ' They are marked under Plan.' : ''}`);
      } else if (!was.sealed && g.sealed) ui.say('Your council sealed the orders in your name.');
    }
    desk.current = { g, turn: g.turn, uids, sealed: g.sealed };
  }, [g]);
  useEffect(() => { if (!fresh.length) return; const id = setTimeout(() => setFresh([]), 90000); return () => clearTimeout(id); }, [fresh]);
  useEffect(() => { setFresh([]); }, [g.turn]);
  const setQuiet = (v: boolean) => { quietPref.set(v); setQuietOn(v); };
  const setFollow = (v: boolean) => { followPref.set(v); setFollowRaw(v); if (v && point) goTo(point); };
  const toCouncil = () => { setRecap(null); setScene({ k: 'map' }); setTab('council'); };

  // what the council would add at sealing: peaceful orders for whatever was left open
  const fill = useMemo(() => (confirm && auto && !locked ? calm(ms).map(x => x.o) : []), [confirm, auto, ms, locked]);
  const seal = () => {
    setConfirm(false); setPickRaw(null); setDraft(null); setEditing(null); setToast(null);
    ui.act(g => { if (auto) takeAll(g, g.pos[g.player], plan); g.sealed = true; });
    if (net) net.changed(0); else if (courierReady(g)) ride();
  };
  const spent = g.spent[g.turn] || 0, budget = (g.budgetMin || 0) * 60, timed = g.cadenceH > 0, waiting = !net && timed && now >= g.nextAt;
  const left = g.nextAt - now;
  const desks = net ? net.info.seats.filter(s => s.alive) : [], sealedN = desks.filter(s => s.sealed).length;
  const heraldN = openContests(g, P.id).length;
  const lastRep = P.reports[P.reports.length - 1], lastFights = useMemo(() => fightsIn(lastRep), [lastRep]);
  const tabs: [Tab, string][] = [['council', 'Council'], ['report', 'Report'], ['orders', `Plan${P.orders.length ? ` (${P.orders.length})` : ''}`], ['reach', g.world ? 'World' : 'Realm'], ['heralds', `Heralds${heraldN ? ` (${heraldN})` : ''}`], ...(net ? [['letters', `Letters${net.unread ? ` (${net.unread})` : ''}`] as [Tab, string]] : []), ['almanac', 'Almanac']];

  // a click on the map: the focused force marches there; otherwise the province is looked at, and a force in it takes the focus
  const march = (fid: number, x: number, y: number, more: boolean) => {
    const f = g.forces[fid]; if (!f || locked) return;
    const old = marchOf(P, fid), before = old ? { ...old, p: { ...old.p } } : null;
    let ok = false;
    ui.act(g => { ok = plotMarch(g, g.pos[g.player], f, x, y, more); });
    if (!ok) { ui.say(P.explored[y * g.w + x] ? 'No road leads there.' : 'Nobody of your house has mapped that province.'); return; }
    const o = marchOf(P, fid)!, e = endOf(f, String(o.p.path)), L = locAt(g, e[0], e[1]);
    setSel([e[0], e[1]]);
    ui.say(`${f.name} marches ${L ? `to ${L.name}` : `to ${e[0]},${e[1]}`}.`, () => ui.act(g => { const list = g.pos[g.player].orders, i = list.findIndex(z => z.uid === o.uid); if (i < 0) return; if (before) list[i] = before; else list.splice(i, 1); }));
  };
  const onCell = (x: number, y: number, shift: boolean) => {
    if (pick && draft) { pickOnMap(ui, x, y, shift); return; }
    const fo = focus != null ? g.forces[focus] : undefined, mine = ownForces(g, P.id).filter(f => f.x === x && f.y === y), field = mine.find(f => f.type === 'field');
    if (fo && !locked) {
      if (fo.x === x && fo.y === y && !shift) { setSel([x, y]); return; }
      march(fo.id, x, y, shift); return;
    }
    if (field) { setFocus(field.id); setSel([x, y]); return; }
    if (sel && sel[0] === x && sel[1] === y && mine[0]?.type === 'location') { setScene({ k: 'city', id: mine[0].id }); return; }
    setSel([x, y]);
  };

  return (
    <UICtx.Provider value={ui}>
      <div class={`app ${quiet ? 'quiet' : ''}`}>
        <header class="top noprint">
          <div class="brand"><span class="t">The Realm of Lewilyn</span></div>
          <button type="button" class="top-item house" onClick={() => setScene({ k: 'house' })} title="The house itself: votes, gifts, captives, contests"><Shield name={P.name} faction={P.faction} size={24} /><b class="t">{P.name}</b><span class="t muted wide">{FACTIONS[P.faction].name}</span></button>
          <div class="top-item"><b class="t">{dateStr(g)}</b><span class="t muted mid">{turnLine(g.turn, g.maxTurns)}</span></div>
          <Purse onOpen={toCouncil} />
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
              : !timed ? <span class="t muted mid">The month turns when you end it</span>
              : waiting ? <b class="t">The courier is waiting for your orders</b>
              : <><b class="t">The courier rides {fmtWhen(g.nextAt)}</b><span class="t muted mid">in {fmtDur(g.nextAt - now)}</span></>}
          </div>
          {!g.over && (!net || P.alive) && (g.sealed
            ? <Btn onClick={() => ui.act(g => { g.sealed = false; })}>Break the seal</Btn>
            : <Btn kind="seal" onClick={() => setConfirm(true)}>{!net && (!timed || waiting) ? 'End the month' : 'Seal the orders'}</Btn>)}
          <ModeSwitch />
          <Btn kind="quiet" title="How a turn works, when it is due, and what happens if you miss one" onClick={() => setGuide(true)}>Guide</Btn>
          <Btn kind="quiet" onClick={() => { if (net) net.changed(0); p.onClose(); }}>Chronicles</Btn>
        </header>
        <main class={`main ${scene.k !== 'map' || recap ? 'in-scene' : ''}`}>
          <Rail />
          <div class="board">
            <SittingBar follow={follow} setFollow={setFollow} note={point?.note || ''} onOpen={toCouncil} />
            <RoundBar />
            <RecapBar />
            <div class="board-in">
            <div class="desk-map">
              <div class="stage">
                <MapView onCell={onCell} onDrag={(fid, x, y) => march(fid, x, y, false)} />
                <CommandBar />
              </div>
              <aside class="panel">
                <nav class="tabs noprint">{tabs.map(([k, l]) => <button key={k} type="button" class={tab === k ? 'on' : ''} onClick={() => setTab(k)}><span>{l}</span></button>)}</nav>
                {tab === 'council' && net && (quiet || chatView) && <ChatCouncilTab quiet={quietOn} setQuiet={v => { setQuiet(v); if (!v) setChatView(false); }} onBack={quiet ? undefined : () => setChatView(false)} />}
                {tab === 'council' && !(net && (quiet || chatView)) && <>
                  {net && !g.over && <button type="button" class="chat-door noprint" onClick={() => setChatView(true)}><span class={`presence ${net.aide.here ? 'on' : ''}`} /><span>{net.aide.has ? <><b>Your council also sits in the chat.</b> How to talk to it, and a quieter screen</> : <><b>Play with an assistant beside the game.</b> Seat a council in your chat</>}</span></button>}
                  <CouncilTab auto={auto} setAuto={v => { councilAuto.set(v); setAuto(v); }} onSeal={() => setConfirm(true)} />
                </>}
                {tab === 'report' && <ReportTab />}
                {tab === 'orders' && <OrdersTab />}
                {tab === 'reach' && <ReachTab />}
                {tab === 'heralds' && <HeraldsTab />}
                {tab === 'letters' && net && <LettersTab />}
                {tab === 'almanac' && <AlmanacTab />}
              </aside>
            </div>
            {scene.k === 'city' && <CityScene id={scene.id} part={scene.part} />}
            {scene.k === 'army' && <ArmyScene id={scene.id} />}
            {scene.k === 'char' && <CharScene id={scene.id} />}
            {scene.k === 'house' && <HouseScene />}
            {scene.k === 'battle' && <BattleScene rep={scene.rep} i={scene.i} />}
            <RecapScene />
            {draft && draft.code && !playing && !recap && <InHand float>{!quiet && <Counsel />}{!quiet && <Foresight />}</InHand>}
            {toast && !confirm && (
              <div class="toast noprint" role="status" key={toast.n}>
                <span>{toast.text}</span>
                {toast.undo && <Btn small onClick={() => { toast.undo!(); setToast(null); }}>Undo</Btn>}
                <button type="button" class="x" aria-label="Dismiss" onClick={() => setToast(null)}>×</button>
              </div>
            )}
            </div>
          </div>
        </main>
        <Packet />
        {confirm && (
          <div class="veil noprint" onClick={() => setConfirm(false)}>
            <div class="dialog" onClick={e => e.stopPropagation()}>
              <h2>{!net && (!timed || waiting) ? `End ${dateStr(g)}?` : `Seal the orders for ${dateStr(g)}?`}</h2>
              {P.orders.length === 0
                ? <p>You have given no orders. Your holdings will keep working as they are and your forces will hold their ground.</p>
                : <ul>{SLOT_NAMES.map((n, i) => { const c = P.orders.filter(o => orderSlot(o) === i).length; return c ? <li key={n}>{n}: {c}</li> : null; })}</ul>}
              <label class="check"><input type="checkbox" checked={auto} onChange={e => { const v = (e.target as HTMLInputElement).checked; councilAuto.set(v); setAuto(v); }} /><span>Let the council fill in what I left open. <span class="muted">Peaceful orders only: it never starts a fight or marches off to one.</span></span></label>
              {auto && fill.length > 0 && <ul class="fill">{fill.slice(0, 7).map(a => <li key={a.key}>{a.title}</li>)}{fill.length > 7 && <li>and {fill.length - 7} more</li>}</ul>}
              {auto && fill.length === 0 && <p class="muted">The council has nothing to add.</p>}
              {!locked && !quiet && <SealOutlook extra={auto ? fill.flatMap(a => a.orders) : []} />}
              {net
                ? <p class="muted">{timed ? `The courier rides ${fmtWhen(g.nextAt)}, whether you have sealed or not. Sealing tells the other houses you are done.${net.info.early ? ' If every desk has sealed, the courier leaves at once.' : ''} Until it rides you can break the seal and change anything.` : 'The courier rides as soon as every desk has sealed. Until then you can break the seal and change anything.'}</p>
                : <p class="muted">{!timed || waiting ? 'The courier leaves at once. The month turns and the report comes straight back.' : `The courier rides ${fmtWhen(g.nextAt)}. Until then you can break the seal and change anything.`}</p>}
              <div class="actions"><Btn kind="seal" onClick={seal}>Press the seal</Btn><Btn kind="quiet" onClick={() => setConfirm(false)}>Not yet</Btn></div>
            </div>
          </div>
        )}
        {guide && !p.hold && !arrived && !g.over && <HowTo shared={!!net} timed={timed} nextAt={g.nextAt} early={net?.info.early} info={net?.info} server={net?.seat.server} onClose={closeGuide} />}
        {arrived && (
          <div class="veil noprint" onClick={() => setArrived(false)}>
            <div class="dialog" onClick={e => e.stopPropagation()}>
              <h2>{g.over ? 'The chronicle has closed' : 'The courier has returned'}</h2>
              <p>{g.over ? verdictFor(g, P) : `The report for ${P.reports[P.reports.length - 1]?.date} is on your desk. It is now ${dateStr(g)}.`}</p>
              {!g.over && lastFights.length > 0 && <p>{lastFights.length === 1 ? 'A battle was fought' : `${lastFights.length} battles were fought`}: {lastFights.map(x => x.fight.title.replace(/^The /, 'the ')).join(', ')}.</p>}
              {!g.over && seated && <p>Your council is in the chat. Say <q>sit with me</q> and it takes you through the month, or <q>rule in my name</q> if you have no time for it.</p>}
              {!g.over && !quiet && <p class="muted">See the month takes you through it in pictures, one stop at a time: the purse, each force, each holding, your people.</p>}
              {!g.over && timed && <p class="muted">{net ? `The next courier rides ${fmtWhen(g.nextAt)}. It keeps its hour: whatever lies on your desk then is carried out.` : `The next courier rides ${fmtWhen(g.nextAt)}. Read, give your orders when it suits you, and seal them before then, or after: the courier waits.`}</p>}
              <div class="actions wrap">
                {!g.over && <Btn kind="seal" onClick={() => { setArrived(false); ui.tour(P.reports.length - 1); }}>See the month</Btn>}
                {!g.over && !!lastRep?.events?.length && <Btn onClick={() => { setArrived(false); ui.play(lastRep.events!); }}>Play it on the map</Btn>}
                <Btn kind={g.over ? 'primary' : 'quiet'} onClick={() => setArrived(false)}>Read the written report</Btn>
              </div>
            </div>
          </div>
        )}
      </div>
    </UICtx.Provider>
  );
}
