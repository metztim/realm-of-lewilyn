import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { SPECS, courierReady, locAt, ownChars, ownForces, runCourier, openContests, verdictFor, type Ev, type Game, type Order } from '../engine';
import { roleOf } from '../net/roles';
import type { Show, Way } from '../net/table';
import { Btn, UICtx, type Net, type Pick, type Scene, type Tab, type TableLink, type UI } from './ctx';
import { flush, fmtWhen, saveSoon } from './store';
import { HeraldsTab } from './World';
import { Packet } from './Packet';
import { MapView } from './Map';
import { OrdersTab, pickOnMap } from './Orders';
import { settle } from './rules';
import { ReportTab } from './Report';
import { ReachTab } from './Realm';
import { AlmanacTab } from './Almanac';
import { LettersTab } from './Letters';
import { CourierCard, Invite } from './Guide';
import { Icon, InHand } from './Act';
import { actsOf, councilAuto, endOf, marchOf, milOf, place, plannedActs, plotMarch, rival, tell } from './counsel';
import { pickOf, seatsOf, takeAll } from './advisors';
import { agendaOf, fillIn } from './matters';
import { Counsel } from './Seats';
import { Rail } from './Rail';
import { TopBar } from './Top';
import { CommandBar } from './Command';
import { CouncilTab } from './Council';
import { CityScene } from './City';
import { ArmyScene } from './Army';
import { CharScene, HouseScene } from './Court';
import { DoorScene, WordCard } from './Afar';
import { PeopleScene } from './People';
import { BattleScene } from './Battle';
import { RecapScene } from './Recap';
import { Foresight } from './Outlook';
import { Agenda, Ways } from './Agenda';
import { CourseSheet, SealSheet } from './Sheets';
import { Hand, type Said } from './Hand';
import { useLocalLink } from './link';
import { MonthCard, StageScene, eyeFor, useShowing, useStage } from './First';
import { greet } from './paint';
import { aheadOf } from './ahead';
import './game.css';
import './table.css';
import './paint.css';
import './party.css';
import './tale.css';
import './war.css';
import './tools.css';
import './talk.css';

// ------------------------------------------------------------------ the desk

/** Where the desk's eye rests, in the words the table uses. */
const eyeOf = (s: Scene, past: boolean): { what: string; id: number } => (past ? { what: 'past', id: 0 } : { what: ({ map: 'map', city: 'holding', army: 'force', char: 'character', people: 'people', house: 'house', battle: 'battle', door: 'door', stage: 'stage' } as const)[s.k], id: 'id' in s ? s.id : 0 });
/** The last month that was opened, so that each one comes in once with its own card and its tale. Kept for this browser. */
const began = { key: (g: Game) => `lewilyn-began:${g.name}:${g.player}`, get(g: Game) { try { return +(localStorage.getItem(began.key(g)) || -1) >= g.turn; } catch { return true; } }, set(g: Game) { try { localStorage.setItem(began.key(g), String(g.turn)); } catch { /* no storage here */ } } };

/** The sign on each ribbon of the books. */
const PAGE: Record<Tab, string> = { report: 'scroll', council: 'people', orders: 'quill', reach: 'sun', heralds: 'horn', letters: 'talk', almanac: 'book' };

export function GameScreen(p: { g: Game; onClose: () => void; net?: Net; hold?: boolean; table?: TableLink }) {
  const g = p.g, P = g.pos[g.player], net = p.net, role = roleOf(P.arch);
  const own = useLocalLink(g, P), link = p.table || own, { table, strategy } = link, chapter = table.chapter;
  const [ver, setVer] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [sel, setSel] = useState<[number, number] | null>(null);
  const [center, setCenter] = useState<UI['center']>(null), [word, setWord] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab | null>(null);
  const [draft, setDraft] = useState<Order | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [pick, setPickRaw] = useState<Pick | null>(null);
  const [scene, setScene] = useState<Scene>({ k: 'map' });
  const [focusRaw, setFocus] = useState<number | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: () => void; n: number } | null>(null);
  const [auto, setAutoRaw] = useState(() => councilAuto.get());
  const setAuto = (v: boolean) => { councilAuto.set(v); setAutoRaw(v); };
  const [ended, setEnded] = useState(false);
  const [asking, setAsking] = useState<'assistant' | 'courier' | null>(null), [card, setCard] = useState(false);
  const [playing, setPlaying] = useState<{ evs: Ev[]; n: number } | null>(null), [onChart, setOnChart] = useState<UI['onChart']>(null);
  const locked = g.sealed || !!g.over || (!!net && !P.alive);
  // what the player has told the council, and what the council makes of the month
  const plan = useMemo(() => ({ course: strategy.course, goals: strategy.goals }), [strategy.course, strategy.goals.join()]);
  const [ghost, setGhostRaw] = useState<Order[]>([]), [person, setPerson] = useState<number | null>(null);
  const [voice, setVoice] = useState<Said | null>(null);
  const [sheet, setSheet] = useState(false);
  const ms = useMemo(() => (locked ? [] : agendaOf(g, P, plan)), [g, ver, locked, plan]);
  const seats = useMemo(() => seatsOf(g, P), [g, ver]);
  const ahead = useMemo(() => aheadOf(g, P), [g, ver]);
  const [recap, setRecap] = useState<{ rep: number; i: number } | null>(null);
  const [ways, setWays] = useState(false);
  const ff = focusRaw != null ? g.forces[focusRaw] : undefined, focus = ff && ff.pos === P.id && ff.type === 'field' ? ff.id : null;
  const clear = () => { setDraft(null); setEditing(null); setPickRaw(null); setGhostRaw([]); setPlaying(null); setVoice(v => (v?.stay ? v : null)); };

  // whoever sits beside the player shows a new house round, scene by scene
  const timed = g.cadenceH > 0, desks = net ? net.info.seats.filter(s => s.alive).length : 1, due = timed ? (g.nextAt ? fmtWhen(g.nextAt) : '') : desks > 1 ? 'when every desk has sealed' : '';
  const hold = !!p.hold || (!!net && (!p.table || !P.alive)), showing = useShowing(g, P, role, link, { ver, shared: !!net, due, hold }), mate = showing.x.mate;
  const eye = eyeFor(showing, scene, !!recap), talking = voice ? voice.who || (voice.guest ? 0 : mate.who) : showing.beat ? mate.who : 0;

  const ui: UI = useMemo(() => {
    const act: UI['act'] = fn => { fn(g); if (net) net.changed(); else saveSoon(g); setVer(v => v + 1); };
    const say: UI['say'] = (text, undo) => setToast({ text, undo, n: Date.now() });
    const setPick = (k: Pick | null) => { if (k) setScene({ k: 'map' }); setPickRaw(k); };
    const look = (x: number, y: number, s?: number) => setCenter({ x, y, s, n: Date.now() });
    return {
      g, P, ver, role, mate, talking, led: showing.beat?.at === 'tale' && recap && recap.i > 0 ? '' : showing.beat?.at || '', eye, ask: setAsking, sel, center, tab, draft, editing, pick, locked, net, playing, onChart, scene, focus, act, say, setPick,
      plan, ms, seats, ahead, recap, link, chapter, ghost, person, setPerson, seal: () => ui.turnTo('seal'),
      setGhost: os => setGhostRaw(old => (old.length || os.length ? os : old)),
      speak: (who, text, guest) => setVoice(text ? { who, text, n: Date.now(), guest } : null),
      showOnChart: (evs, at = []) => setOnChart(evs && { evs, at, n: Date.now() }),
      tour: (rep, i = 0) => { if (rep == null) { setRecap(null); return; } clear(); setRecap({ rep, i }); },
      setPlan: v => link.tell({ strategy: { course: v.course, goals: v.goals } }),
      turnTo: ch => {
        clear(); setTab(null); setRecap(null); setPerson(null); setSel(null); setWord(null); setSheet(true);
        if (ch !== chapter) link.tell({ chapter: ch, ...(table.taken ? { clear: true } : {}) });
        const forces = ownForces(g, P.id);
        if (ch === 'past') { setRecap({ rep: P.reports.length - 1, i: 0 }); return; }
        if (ch === 'people') { setScene({ k: 'people' }); return; }
        if (ch === 'land') { const holds = forces.filter(f => f.type === 'location'), h = holds.find(f => ms.some(m => m.unit === f.id && pickOf(m))) || holds[0]; setScene(h ? { k: 'city', id: h.id } : { k: 'map' }); return; }
        setScene({ k: 'map' }); setFocus(null);
        if (ch === 'host') { const fs = forces.filter(f => f.type === 'field'), f = fs.find(x => !marchOf(P, x.id) && !milOf(P, x.id)) || fs[0]; if (f) { setFocus(f.id); look(f.x, f.y); } }
        else { const h = g.forces[P.home] || forces[0]; if (h) ui.look(h.x, h.y); }
      },
      play: evs => { if (evs.length) { setSel(null); setRecap(null); setTab(null); setScene({ k: 'map' }); setPlaying({ evs, n: Date.now() }); } }, stopPlay: () => setPlaying(null),
      word, hear: id => {
        const r = id == null ? undefined : P.rumours?.find(x => x.id === id); setWord(r ? r.id : null); if (!r) return;
        setTab(null); setRecap(null); setSel(null); setPickRaw(null); setScene({ k: 'map' }); look(r.x, r.y);
      },
      look: (x, y) => setCenter({ x, y, soft: true, n: Date.now() }),
      select: (x, y, c) => { setSel(x < 0 ? null : [x, y]); setWord(null); if (c) { setScene({ k: 'map' }); look(x, y); } },
      setTab, setDraft, setEditing, setFocus,
      open: s => { setVoice(v => (v?.stay ? v : null)); if (s.k !== 'map') { setPickRaw(null); setTab(null); } if (s.k !== 'people') setPerson(null); setRecap(null); setScene(s); },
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
  }, [g, ver, sel, center, tab, draft, editing, pick, locked, net, playing, onChart, scene, focus, plan, ms, seats, ahead, recap, link, ghost, person, word, mate.who, mate.name, talking, eye, showing.beat?.at]);

  // ---------- the table: what the assistant lays on it, this desk shows
  const shownKey = p.table ? `lewilyn-shown:${net ? net.seat.id : g.name}` : '', shown = useRef(-1);
  const show = (s: Show) => {
    clear(); setTab(null); setRecap(null); setSheet(true); setWays(false); setWord(null);
    const f = s.id ? g.forces[s.id] : undefined;
    if (s.what === 'past') setRecap({ rep: P.reports.length - 1, i: s.stop || 0 });
    else if (s.what === 'holding' && f) setScene({ k: 'city', id: f.id, part: s.part });
    else if (s.what === 'force' && f) setScene({ k: 'army', id: f.id });
    else if (s.what === 'character' && s.id && g.chars[s.id]) setScene({ k: 'char', id: s.id });
    else if (s.what === 'people') { setPerson(null); setScene({ k: 'people' }); }
    else if (s.what === 'house') setScene({ k: 'house' });
    else if (s.what === 'door') setScene({ k: 'door' });
    else if (s.what === 'word' && s.id) ui.hear(s.id);
    else if (s.what === 'stage') { setSel(null); setScene({ k: 'stage', cast: s.cast, art: s.art }); }
    else {
      setScene({ k: 'map' }); setFocus(f && f.pos === P.id && f.type === 'field' ? f.id : null); setSel(null);
      if (s.x !== undefined && s.y !== undefined) { setCenter({ x: s.x, y: s.y, n: Date.now() }); if (!f || f.pos !== P.id) setSel([s.x, s.y]); }
    }
  };
  /** What the player says to the assistant at the screen. Whoever spoke is seen to think about it, if they are listening. */
  const sayBack = (text: string, to = table.say) => { link.tell({ said: text }); setVoice({ who: to?.who || 0, guest: to?.guest, text, n: Date.now(), stay: true, mine: (table.ear || 0) > Date.now() ? 'heard' : 'waits' }); };
  useEffect(() => {
    if (!shownKey) return;
    if (shown.current < 0) { try { shown.current = +(sessionStorage.getItem(shownKey) || 0); } catch { shown.current = 0; } }
    const s = table.show, v = table.say, was = shown.current, top = Math.max(was, s?.n || 0, v?.n || 0); if (top === was) return;
    shown.current = top; try { sessionStorage.setItem(shownKey, String(top)); } catch { /* no storage here */ }
    if (s && s.n > was) { began.set(g); show(s); }
    if (v && v.n > was) setVoice({ who: v.who, guest: v.guest, text: v.text, n: v.n, stay: true, answers: v.talk?.length ? v.talk.map(l => ({ l, act: () => sayBack(l, v) })) : undefined, open: !!v.talk?.length }); else if (s && s.n > was) setVoice(null);
  }, [table.rev, shownKey]);
  useEffect(() => { link.tell({ eye: eyeOf(scene, !!recap) }); }, [scene, !!recap, link.seated]);

  const startWay = (w: Way) => {
    setWays(false); link.tell({ strategy: { way: w } });
    if (w === 'free') { setRecap(null); setScene({ k: 'map' }); return; }
    if (w !== 'steward') { ui.turnTo('past'); return; }
    const before = P.orders.map(o => ({ ...o, p: { ...o.p } })); let n = 0;
    if (!locked) ui.act(g => { n = fillIn(g, g.pos[g.player], plan).length; });
    ui.turnTo('seal');
    ui.say(n ? `${role.They} gave ${n} ${n === 1 ? 'order' : 'orders'}.` : `There was nothing for ${role.they} to add.`, n ? () => ui.act(g => { g.pos[g.player].orders = before; }) : undefined);
  };

  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(t => (t && t.n === toast.n ? null : t)), 6000); return () => clearTimeout(id); }, [toast?.n]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || ended) return;
      if (asking) { setAsking(null); return; }
      if (ways) { setWays(false); return; }
      if (tab) { setTab(null); return; }
      if (recap) { setRecap(null); return; }
      if (word != null) { setWord(null); return; }
      if (draft) { setDraft(null); setEditing(null); setPickRaw(null); } else if (scene.k !== 'map') setScene({ k: 'map' }); else if (focus != null) setFocus(null); else setSel(null);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [draft, scene, focus, ended, recap, ways, asking, tab, word]);

  /** The desk as a new month finds it. */
  const fresh = () => { clear(); setScene({ k: 'map' }); setFocus(null); setSel(null); setToast(null); setVoice(null); setRecap(null); setTab(null); setPerson(null); setWord(null); if (g.over) setEnded(true); };
  const ride = () => { runCourier(g); saveSoon(g); flush(); fresh(); setVer(v => v + 1); };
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
  useEffect(() => { const id = setTimeout(() => greet(g, P, role.room), 700); return () => clearTimeout(id); }, [P.id, ownChars(g, P.id).length]);
  // In a shared chronicle the month turns on the server. When a new one arrives, the desk is cleared for it.
  const seenTurn = useRef(g.turn);
  useEffect(() => { if (g.turn !== seenTurn.current) fresh(); seenTurn.current = g.turn; }, [g.turn]);

  // ---------- the first scenes, and how a month begins
  const stage = useStage(ui, showing, { sheet, busy: !!(draft || pick || playing || ways || asking || ended), show, ask: setAsking, ways: () => setWays(true) });
  // a month comes in with its own card, and then the last one is told. A house in its first scenes has somebody beside it who opens the tale.
  // Both stand after the desk has been cleared, so that what they lay on it stays
  useEffect(() => { if (hold || g.over || began.get(g)) return; began.set(g); setCard(true); if (!showing.beat && !g.sealed) ui.turnTo('past'); }, [g.turn, hold]);

  const ends = !net && (!timed || now >= g.nextAt), heraldN = openContests(g, P.id).length;
  const seal = (journal: string) => {
    if (journal.trim()) link.tell({ journal });
    clear(); setToast(null); setVoice(null);
    ui.act(g => { if (auto) takeAll(g, g.pos[g.player], plan); g.sealed = true; });
    if (net) net.changed(0); else if (courierReady(g)) ride();
  };
  const tabs: [Tab, string][] = [['report', 'Report'], ['council', role.page], ['orders', 'Orders'], ['reach', g.world ? 'World' : 'Realm'], ['heralds', `Heralds${heraldN ? ` ${heraldN}` : ''}`], ...(net ? [['letters', `Letters${net.unread ? ` ${net.unread}` : ''}`] as [Tab, string]] : []), ['almanac', 'Almanac']];

  // a click on the map: the focused force marches there; otherwise the province is looked at, and a force in it takes the focus
  const march = (fid: number, x: number, y: number, more: boolean) => {
    const f = g.forces[fid]; if (!f || locked) return;
    const old = marchOf(P, fid), before = old ? { ...old, p: { ...old.p } } : null;
    let ok = false;
    ui.act(g => { ok = plotMarch(g, g.pos[g.player], f, x, y, more); });
    if (!ok) { ui.say(P.explored[y * g.w + x] ? 'No road leads there.' : 'Nobody of your house has mapped that province.'); return; }
    const o = marchOf(P, fid)!, e = endOf(f, String(o.p.path)), L = locAt(g, e[0], e[1]);
    ui.say(`${f.name} marches ${L ? `to ${L.name}` : `to ${e[0]},${e[1]}`}.`, () => ui.act(g => { const list = g.pos[g.player].orders, i = list.findIndex(z => z.uid === o.uid); if (i < 0) return; if (before) list[i] = before; else list.splice(i, 1); }));
  };
  const onCell = (x: number, y: number, shift: boolean) => {
    if (pick && draft) { pickOnMap(ui, x, y, shift); return; }
    const fo = focus != null ? g.forces[focus] : undefined, mine = ownForces(g, P.id).filter(f => f.x === x && f.y === y), field = mine.find(f => f.type === 'field');
    if (fo && !locked) {
      if (fo.x === x && fo.y === y && !shift) { setSel([x, y]); return; }
      march(fo.id, x, y, shift); return;
    }
    setWord(null);
    if (field) { setFocus(field.id); setSel(null); return; }
    if (sel && sel[0] === x && sel[1] === y && mine[0]?.type === 'location') { setScene({ k: 'city', id: mine[0].id }); return; }
    setSel([x, y]);
  };
  const bare = scene.k === 'map' && !recap && !playing && !draft && !pick, showSheet = sheet && bare && focus == null && (chapter === 'course' || chapter === 'seal');

  return (
    <UICtx.Provider value={ui}>
      <div class="app" data-veiled={showing.veil || undefined} data-point={stage.point || undefined}>
        <TopBar now={now} timed={timed} shown={showing.over} onRound={() => link.tell({ strategy: { first: showing.over ? 'anew@0' : `done@${P.reports.length - 1}` } })} onClose={() => { if (net) net.changed(0); p.onClose(); }} />
        <main class={`main ${(scene.k !== 'map' || recap) && !onChart ? 'in-scene' : ''}`}>
          <Rail />
          <div class="board">
            <div class="board-in">
              <div class="desk-map">
                <div class="stage">
                  <MapView onCell={onCell} onDrag={(fid, x, y) => march(fid, x, y, false)} />
                  <CommandBar />
                </div>
              </div>
              {!recap && scene.k === 'city' && <CityScene id={scene.id} part={scene.part} />}
              {!recap && scene.k === 'army' && <ArmyScene id={scene.id} />}
              {!recap && scene.k === 'char' && <CharScene id={scene.id} />}
              {!recap && scene.k === 'people' && <PeopleScene />}
              {!recap && scene.k === 'house' && <HouseScene />}
              {!recap && scene.k === 'door' && <DoorScene />}
              {!recap && scene.k === 'stage' && <StageScene cast={scene.cast} art={scene.art} />}
              {!recap && scene.k === 'battle' && <BattleScene rep={scene.rep} i={scene.i} />}
              <RecapScene />
              {bare && word != null && <WordCard />}
              {showSheet && chapter === 'course' && !table.plans.length && <CourseSheet onClose={() => setSheet(false)} />}
              {showSheet && chapter === 'seal' && <SealSheet auto={auto} setAuto={setAuto} onSeal={seal} onClose={() => setSheet(false)} ends={ends} />}
              {draft && draft.code && !playing && !recap && <InHand float><Counsel /><Foresight /></InHand>}
              {toast && (
                <div class="toast noprint" role="status" key={toast.n}>
                  <span>{toast.text}</span>
                  {toast.undo && <Btn small onClick={() => { toast.undo!(); setToast(null); }}>Undo</Btn>}
                  <button type="button" class="x" aria-label="Dismiss" onClick={() => setToast(null)}><Icon name="cross" flat size={12} /></button>
                </div>
              )}
              {tab && (
                <aside class="panel books">
                  <nav class="tabs noprint">{tabs.map(([k, l]) => <button key={k} type="button" class={tab === k ? 'on' : ''} onClick={() => setTab(k)}><Icon name={PAGE[k]} flat size={17} /><span>{l}</span></button>)}</nav><button type="button" class="x books-x" aria-label="Close the books" title="Close" onClick={() => setTab(null)}><Icon name="cross" flat size={13} /></button>
                  {tab === 'council' && <CouncilTab auto={auto} setAuto={setAuto} onSeal={() => ui.turnTo('seal')} />}
                  {tab === 'report' && <ReportTab />}
                  {tab === 'orders' && <OrdersTab />}
                  {tab === 'reach' && <ReachTab />}
                  {tab === 'heralds' && <HeraldsTab />}
                  {tab === 'letters' && net && <LettersTab />}
                  {tab === 'almanac' && <AlmanacTab />}
                </aside>
              )}
            </div>
            <Hand voice={ways || asking ? null : voice} onGone={() => setVoice(null)} onSay={t => sayBack(t)} talk={stage.talk} wait={stage.wait} />
            <Agenda onWays={() => setWays(true)} />
            {card && <MonthCard key={g.turn} onGone={() => setCard(false)} />}
          </div>
        </main>
        <Packet />
        {asking === 'courier' && <CourierCard shared={!!net} timed={timed} nextAt={g.nextAt} early={net?.info.early} info={net?.info} server={net?.seat.server} onClose={() => setAsking(null)} />}
        {asking === 'assistant' && net && <Invite seat={net.seat} onClose={() => setAsking(null)} />}
        {ways && !g.over && <Ways onPick={startWay} onClose={() => setWays(false)} />}
        {ended && (
          <div class="veil noprint" onClick={() => setEnded(false)}>
            <div class="dialog" onClick={e => e.stopPropagation()}>
              <h2>The chronicle has closed</h2>
              <p>{verdictFor(g, P)}</p>
              <div class="actions wrap"><Btn kind="seal" onClick={() => { setEnded(false); ui.tour(P.reports.length - 1); }}>See the last month</Btn><Btn kind="quiet" onClick={() => { setEnded(false); setTab('report'); }}>Read the report</Btn></div>
            </div>
          </div>
        )}
      </div>
    </UICtx.Provider>
  );
}
