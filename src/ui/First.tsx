import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { dateStr, isWinter, ownChars, type Character, type Game, type Position } from '../engine';
import { DONE, beatNow, begins, finished, hereOf, markOf, roadFor, selfOf, veiled, type Answer, type Beat, type Here } from '../net/firsts';
import type { Role } from '../net/roles';
import type { Show, Table } from '../net/table';
import { useUI, type Scene, type TableLink, type UI } from './ctx';
import { Gathered } from './Court';
import { Room, roomUrl, type RoomKind } from './paint';
import { fillIn } from './matters';
import { plotMarch } from './counsel';
import { ART } from './pictures';
import type { Talk } from './Hand';

// The first months on the desk. The scenes stand in net/firsts.ts; here they are played: the screen turns to the place,
// whoever sits beside the player speaks, and the player picks an answer or does what was asked for. A player who walks
// off to look at something else is left alone, and finds the scene again under a tab at the foot of the table.

export interface Showing { x: Here; beat: Beat | null; /** What nobody has explained yet, as a list for the page to hide. */ veil: string; /** All of it has been said. */ over: boolean }
export function useShowing(g: Game, P: Position, role: Role, link: TableLink, o: { ver: number; shared: boolean; due: string; hold: boolean }): Showing {
  const { strategy: s, seated } = link, x = useMemo(() => hereOf(g, P, role, s, { shared: o.shared, seated, due: o.due }), [g, o.ver, role, s, seated, o.shared, o.due]);
  // that it has begun is written down at once, so that a house whose first scene was left standing is not taken for an old one a month later
  useEffect(() => { if (s.first === undefined && !o.hold) link.tell({ strategy: { first: begins(g, P, s) } }); }, [s.first, o.hold]);
  return useMemo(() => { const beat = o.hold ? null : beatNow(x); return { x, beat, veil: veiled(x).join(' '), over: finished(x) }; }, [x, o.hold]);
}

/** Whether the desk is where a scene is played. */
function there(b: Beat, ui: UI, sheet: boolean): boolean {
  const s = ui.scene, map = s.k === 'map' && !ui.recap;
  switch (b.at) {
    case 'alone': case 'room': return s.k === 'stage' && !ui.recap;
    case 'town': case 'land': return s.k === 'city' && !ui.recap;
    case 'door': return s.k === 'door' && !ui.recap;
    case 'people': return s.k === 'people' && !ui.recap;
    case 'tale': return !!ui.recap;
    case 'course': case 'seal': return map && sheet && ui.chapter === b.at;
    case 'word': return map && ui.word != null;
    default: return map;
  }
}
/** Turns the desk to where a scene is played. */
function turn(b: Beat, x: Here, ui: UI, show: (s: Show) => void) {
  const { P, me, mate, band } = x, home = x.home || band, folk = ownChars(x.g, P.id).filter(c => c.state === 'ok');
  if (b.at === 'alone') { show({ n: 0, what: 'stage', cast: x.role.id === 'bard' ? (me ? [me.id] : []) : mate.who ? [mate.who] : [] }); return; }
  // a council and its officers are looked at from the head of the table; a company and its captain stand round one fire
  if (b.at === 'room') { const own = x.role.id === 'fellowship' || x.role.id === 'bard'; show({ n: 0, what: 'stage', cast: folk.filter(c => own || !c.main).sort((a, c) => +(c.id === mate.who) - +(a.id === mate.who)).map(c => c.id) }); return; }
  if (b.at === 'home' && home) { show({ n: 0, what: 'map', id: home.id, x: home.x, y: home.y }); if (home.type === 'field') ui.setFocus(null); return; }
  if (b.at === 'band' && band) { show({ n: 0, what: 'map', id: band.id, x: band.x, y: band.y }); return; }
  if (b.at === 'town' && x.home) { show({ n: 0, what: 'holding', id: x.home.id }); return; }
  if (b.at === 'door' || b.at === 'people') { show({ n: 0, what: b.at }); return; }
  if (b.at === 'word') { const r = [...(P.rumours || [])].filter(r => !r.state).sort((a, c) => c.heard - a.heard || a.trust - c.trust || c.id - a.id)[0]; if (r) ui.hear(r.id); return; }
  if (b.at === 'tale') { ui.turnTo('past'); return; }
  if (b.at === 'course' || b.at === 'host' || b.at === 'land' || b.at === 'seal') { ui.turnTo(b.at); return; }
  show({ n: 0, what: 'map' });
}

export interface Stage { talk: Talk | null; /** The scene waits elsewhere, and this leads back to it. */ wait: { l: string; go: () => void } | null; point: string }
/** Plays the scene that is on, and gives what is said in it and what may be answered. */
export function useStage(ui: UI, sh: Showing, o: { sheet: boolean; busy: boolean; show: (s: Show) => void; ask: (what: 'assistant' | 'courier') => void; ways: () => void }): Stage {
  const { x, beat } = sh, { link, g } = ui, [kept, setKept] = useState({ t: '', turn: 0 }), carry = kept.turn === g.turn ? kept.t : '', setCarry = (t: string) => setKept({ t, turn: g.turn }), arrived = useRef(''), id = beat?.id || '';
  /** The scene is over: the next may begin with what is said to the answer. */
  const pass = (b: Beat, then = '', to = '') => { ui.speak(0, ''); setCarry(then); link.tell({ strategy: { first: markOf(to ? `to-${to}` : b.id, x) } }); };
  const at = !!beat && there(beat, ui, o.sheet), answered = x.P.orders.some(o => o.code === 'B21'), busy = ui.scene.k === 'door' && !ui.recap && !answered && beat?.at !== 'door';
  if (at || (beat && busy)) arrived.current = id;
  useEffect(() => {
    // a player who is hearing somebody out at the door is not called away from it
    if (beat) { if (!busy) turn(beat, x, ui, o.show); return; }
    if (carry) { ui.speak(x.mate.who, carry, x.mate.guest); setCarry(''); }
  }, [id]);
  useEffect(() => { if (answered && beat && !at && ui.scene.k === 'door') turn(beat, x, ui, o.show); }, [answered]);
  // what was asked for has been done
  useEffect(() => { if (beat?.until?.(x)) pass(beat, beat.after?.(x)); }, [x, id]);
  // the tale tells itself once the first page has been turned, and its scene is over when the player has come to the end of it
  const told = beat?.at === 'tale' && arrived.current === id && !ui.recap;
  useEffect(() => { if (told && beat) pass(beat); }, [told]);
  if (beat?.at === 'tale' && ui.recap && ui.recap.i > 0) return { talk: null, wait: null, point: '' };
  if (!beat || o.busy) return { talk: null, wait: null, point: '' };
  if (!at && arrived.current === id) return { talk: null, wait: { l: beat.at === 'door' ? 'Somebody is waiting for an answer' : `${x.mate.name} is waiting`, go: () => turn(beat, x, ui, o.show) }, point: beat.at === 'door' ? 'door' : '' };
  // whoever is at the door speaks for themselves
  if (beat.at === 'door') return { talk: null, wait: null, point: '' };
  const pick = (a: Answer) => {
    const then = (n = 0) => (typeof a.then === 'function' ? a.then(n) : a.then || '');
    if (a.deed === 'skip') { setCarry(''); link.tell({ strategy: { first: markOf(DONE, x) } }); return; }
    if (a.deed === 'courier') { o.ask('courier'); return; }
    if (a.deed === 'march' && x.band) { const r = roadFor(x.g, x.P, x.band), band = x.band; if (r) { ui.act(g => { plotMarch(g, g.pos[g.player], band, r.x, r.y); }); return; } }
    if (a.deed === 'fill') { let n = 0; ui.act(g => { n = fillIn(g, g.pos[g.player], ui.plan).length; }); pass(beat, then(n)); return; }
    pass(beat, then(), a.go);
    if (a.deed === 'assistant') o.ask('assistant');
    if (a.deed === 'ways') o.ways();
  };
  return {
    talk: { key: id, who: x.mate.who, guest: x.mate.guest, text: [carry, beat.say(x)].filter(Boolean).join(' '), cards: typeof beat.cards === 'function' ? beat.cards(x) : beat.cards, answers: (beat.talk?.(x) || []).map(a => ({ l: a.l, quiet: a.quiet, act: () => pick(a) })) },
    wait: null, point: beat.point || '',
  };
}

// ---------------------------------------------------------------- a painted place with people in it
const ROOMS: Record<string, RoomKind> = { hall: 'hall', camp: 'camp', cell: 'cell', tent: 'tent', fire: 'fire', way: 'way' };
/** Somebody stands before the player and speaks: one of the house, or all of it. Whoever is asked says who they are. */
export function StageScene(p: { cast?: number[]; art?: string }) {
  const ui = useUI(), { g, P, role } = ui, [asked, setAsked] = useState<number[]>([]), cast = (p.cast || []).map(id => g.chars[id]).filter((c): c is Character => !!c && c.pos === P.id);
  const far = p.art && !ROOMS[p.art] ? ART[`sight-${p.art}`] : '', ask = (c: Character) => { setAsked(l => (l.includes(c.id) ? l : [...l, c.id])); ui.speak(c.id, selfOf(c) || c.role); };
  return (
    <div class="scene stage-scene">
      <div class="scene-stage painted">
        {far ? <div class="room far" style={`background-image:url(${far})`} /> : <Room kind={ROOMS[p.art || ''] || role.room} faction={P.faction} />}
        {cast.length > 0 && <Gathered cast={cast} onPick={cast.length > 1 ? ask : undefined} asked={asked} />}
        <div class="scrim" />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- the turn of the month
/** A new month comes in with its own land and light, and is gone again before anyone has to click. */
export function MonthCard(p: { onGone: () => void }) {
  const { g, P } = useUI(), at = g.forces[P.home] || Object.values(g.forces).find(f => f.pos === P.id && f.x >= 0), t = at ? g.map[at.y * g.w + at.x].t : 'plains', [month, year] = dateStr(g).split(', ');
  const land = ART[`${t}-${isWinter(g) ? 'winter' : 'summer'}`] || ART[`plains-${isWinter(g) ? 'winter' : 'summer'}`] || ART['sight-title'] || roomUrl('way');
  useEffect(() => { const id = setTimeout(p.onGone, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1100 : 2300); return () => clearTimeout(id); }, []);
  return <button type="button" class="monthcard noprint" aria-label={`${month}, ${year}`} onClick={p.onGone}><i style={`background-image:url(${land})`} /><span><b>{month}</b><em>{year}</em></span></button>;
}

/** The eye stands high above the whole chart while somebody tells of it. */
export const eyeFor = (sh: Showing, scene: Scene, recap: boolean): 'far' | null => (sh.beat?.at === 'far' && scene.k === 'map' && !recap ? 'far' : null);
export type { Table };
