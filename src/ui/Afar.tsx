import { useEffect } from 'preact/hooks';
import { FREE, SPECS, TALES, askOdds, atTheDoor, bearing, needOf, ownChars, type AtTheDoor, type Rumour } from '../engine';
import type { Mark } from '../net/table';
import { Btn, useUI, type UI } from './ctx';
import { Face, Room, StrangerLikeness, roomUrl, type RoomKind, type Stranger } from './paint';
import { Gone } from './Army';
import { Icon } from './Act';
import { Need } from './Die';
import { ART } from './pictures';
import { sightUrl } from './word';
import { blocked } from './rules';
import { actsOf, plannedActs } from './counsel';

// What comes to the house from outside: word of far places, which hangs in the smoke for as long as somebody is telling
// it, and the stranger at the door who wants an answer. A picture is as clear as its teller was sure.

const upper = (s: string) => s[0].toUpperCase() + s.slice(1);
/** Who tells it: a trade and a people, and no name. Nobody asks a pedlar for a name. */
export const tellerOf = (r: Rumour): Stranger => ({ name: '', race: r.race, trade: r.by });
const SURE = ['', 'Talk of the road: nobody who tells it was there', 'Told by one who had it from somebody who was there', 'Told by one who was there'];

/** Which way it lies, how far off, how old the news is, and how sure the teller was. */
function Whereabouts(p: { r: Rumour }) {
  const { g, P } = useUI(), r = p.r, home = g.forces[P.home] || Object.values(g.forces).find(f => f.pos === P.id), dx = home ? r.x - home.x : 0, dy = home ? r.y - home.y : 0, far = Math.max(Math.abs(dx), Math.abs(dy)), way = bearing(g, P, r.x, r.y);
  return (
    <span class="signs whereabouts">
      <span class="fact" title={`${upper(way)} of you, somewhere within ${r.r} provinces of ${r.x},${r.y}`}><i class="needle" style={`rotate:${Math.round(Math.atan2(dx, -dy) * 180 / Math.PI)}deg`}><Icon name="north" flat size={20} /></i><b>{far < 2 ? 'close by' : `${far} provinces`}</b></span>
      <span class="fact" title="How old the news is"><Icon name="glass" flat size={18} /><b>{r.ago < 1 ? 'new' : r.ago === 1 ? 'a month' : `${r.ago} months`}</b></span>
      <span class="flames" title={r.state === 'true' ? 'It has proved true' : r.state === 'false' ? 'It was never so' : SURE[r.trust]}>{[1, 2, 3].map(i => <i key={i} class={i <= r.trust ? '' : 'spent'} />)}</span>
    </span>
  );
}

/** A stop of the month's tale: a far place, as a traveller tells of it. */
export function WordStop(p: { id: number }) {
  const ui = useUI(), { P } = ui, r = P.rumours?.find(x => x.id === p.id);
  useEffect(() => { if (r) ui.speak(0, r.t, tellerOf(r)); }, [p.id]);
  if (!r) return null;
  return (
    <div class="scene word-scene">
      <div class="scene-stage painted">
        <Room kind={ui.role.room} faction={P.faction} />
        <div class={`vision sure${r.trust}`} role="img" aria-label={TALES[r.k].title}><i style={`background-image:url(${sightUrl(r)})`} /></div>
        <div class="scene-bar"><span class="scene-title">{TALES[r.k].title}</span><Whereabouts r={r} /><Btn small onClick={() => { ui.tour(null); ui.hear(r.id); }}>On the chart</Btn></div>
      </div>
    </div>
  );
}

/** What was told of a far place, held up beside its mark on the chart, with a way to leaf through the rest. */
export function WordCard() {
  const ui = useUI(), { g, P } = ui, list = [...(P.rumours || [])].sort((a, b) => b.heard - a.heard || b.id - a.id), k = list.findIndex(x => x.id === ui.word), r = list[k];
  if (!r) return null;
  const go = (d: number) => ui.hear(list[(k + d + list.length) % list.length].id), asked = P.orders.find(o => o.code === 'C26' && +o.p.rumour === r.id);
  const askers = r.state || ui.locked ? [] : ownChars(g, P.id).filter(c => c.state === 'ok' && !blocked(ui, SPECS.C26, c.id) && (plannedActs(P, c) < actsOf(c) || asked?.who === c.id)).map(c => ({ c, odds: askOdds(g, c.id, r) ?? 0 })).sort((a, b) => b.odds - a.odds).slice(0, 4);
  return (
    <aside class="wordcard noprint">
      <div class={`wc-art sure${r.trust} ${r.state || ''}`}><i style={`background-image:url(${sightUrl(r)})`} /><h3>{TALES[r.k].title}</h3>{r.state && <span class={`stamp ${r.state}`}>{r.state === 'true' ? 'Proved true' : 'Never so'}</span>}<button type="button" class="x" aria-label="Close" onClick={() => ui.hear(null)}><Icon name="cross" flat size={12} /></button></div>
      <blockquote><p>{r.t}</p></blockquote>
      <div class="wc-by"><span class="wc-face"><StrangerLikeness {...tellerOf(r)} /></span><b>{upper(r.by)}</b>{r.voices > 1 && <span class="muted">and {r.voices - 1} more</span>}</div>
      <Whereabouts r={r} />
      {askers.length > 0 && <div class="wc-ask"><h4>Send somebody to ask</h4><div>{askers.map(({ c, odds }) => { const on = asked?.who === c.id; return <button type="button" key={c.id} class={`asker ${on ? 'on' : ''}`} title={on ? `${c.name} will ask. Click to take it back.` : `${c.name} asks after it`} onClick={() => { if (asked) ui.strike(asked.uid); if (!on) ui.give('C26', c.id, { rumour: r.id }, `${c.name} will ask after it.`); }}><span class="medal"><Face c={c} g={g} size={48} /></span><Need chance={odds} /></button>; })}</div></div>}
      {list.length > 1 && <footer><button type="button" class="turn back" aria-label="The word before" onClick={() => go(-1)}><i class="chev" /></button><b>{k + 1}/{list.length}</b><button type="button" class="turn" aria-label="The next word" onClick={() => go(1)}><i class="chev" /></button></footer>}
    </aside>
  );
}

// ---------- the stranger at the door ----------
const ROOMS: Record<string, RoomKind> = { hall: 'hall', cell: 'cell', way: 'way', fire: 'fire' };
export const doorArt = (D: AtTheDoor) => (ROOMS[D.art] ? roomUrl(ROOMS[D.art]) : ART[`sight-${D.art}`] || roomUrl('way'));
export const doorName = (D: AtTheDoor) => (D.at === 'hall' ? 'At the door' : 'On the road');
export const doorGuest = (D: AtTheDoor): Stranger => ({ name: D.name, race: D.race, trade: D.folk });
/** What each answer takes, and what the die must show for it. */
export function doorMarks(D: AtTheDoor, i: number): Mark[] {
  const a = D.answers[i], out: Mark[] = [];
  if (a.odds != null) out.push({ icon: 'die', text: `${needOf(a.odds)}+`, tone: a.odds >= 65 ? 'good' : a.odds < 40 ? 'bad' : 'info', title: `The die must show ${needOf(a.odds)} or better: about ${a.odds} in a hundred` });
  if (a.cost?.crowns) out.push({ icon: 'coin', text: `−${a.cost.crowns}`, tone: a.dear ? 'bad' : 'info', title: `Costs ${a.cost.crowns} crowns` });
  if (a.cost?.food) out.push({ icon: 'wheat', text: `−${a.cost.food}`, tone: a.dear ? 'bad' : 'info', title: `Costs ${a.cost.food} food` });
  return out;
}
/** Somebody is still waiting for an answer this month. */
export const waiting = (ui: UI): AtTheDoor | null => { const D = ui.locked ? null : atTheDoor(ui.g, ui.P); return D && !ui.P.orders.some(o => o.code === 'B21') ? D : null; };

export function DoorScene() {
  const { g, P } = useUI(), D = atTheDoor(g, P);
  if (!D) return <Gone what="Nobody is waiting for an answer." />;
  return (
    <div class="scene door-scene">
      <div class="scene-stage painted">
        {ROOMS[D.art] ? <Room kind={ROOMS[D.art]} faction={D.at === 'hall' ? P.faction : FREE} /> : <div class="room far" style={`background-image:url(${doorArt(D)})`} />}
        {!/child/.test(D.folk) && <StrangerLikeness {...doorGuest(D)} />}
        <div class="scrim" />
        <div class="scene-bar"><span class="scene-title">{D.title}</span></div>
      </div>
    </div>
  );
}
