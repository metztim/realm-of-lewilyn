import {
  ATTRS, FACTIONS, ITEMS, RACES, SKILLS, SPELLS, fmt, forcesAt, ownChars, ownForces, soldiers, stat, warKey,
  type Character, type Skill,
} from '../engine';
import { Btn, Pill, useUI } from './ctx';
import { Shield, glassOf, glyphFor, lookOf } from './art';
import { Lancet } from './glass';
import { useSlowMotion } from './iso';
import { Gauge, Gone } from './Army';
import { Actions, Given, Icon } from './Act';
import { actsOf, plannedActs } from './counsel';
import { Ask } from './Seats';
import { SEATS, SEAT_LIST } from './advisors';

// A character and the house itself as glass to look at: each person stands in a window of their own, on the
// tiles of a hall, the grass of a camp, or the flags of a cell, with a candle beneath it for every action they
// have this month; and the house is the wall those windows are set in.

/** A role as the start of a sentence: "A marshal", "An elder". */
const first1 = (role: string) => `${/^[aeiou]/i.test(role) ? 'An' : 'A'} ${role.toLowerCase()}`;

function Dial(p: { name: string; v: number; max?: number; note?: string }) {
  const max = p.max ?? 10;
  return <div class="dial" title={p.note}><span class="dial-l">{p.name}</span><span class="pips">{Array.from({ length: max }, (_, i) => <i key={i} class={i < p.v ? 'on' : ''} />)}</span><b class="dial-n">{p.v}</b></div>;
}

/** What each attribute and skill is good for, as the rules have it. */
const STAT_NOTE: Record<string, string> = {
  cmb: 'Their own strength in a fight, and what decides a duel.',
  tac: 'In command, each point adds 2% to the strength of the whole force. It also sets how many soldiers they muster in one action and how far they can drill them.',
  inf: 'Sways elders, wins over other houses and wanderers. A steward’s Influence keeps unrest down.',
  steward: 'As steward, each point adds 2% to everything the holding makes. It also adds to what their public works do.',
  arcana: 'Mana for spells: a point more each month for every point, and three times this held at most.',
  faith: 'Favour for prayers, gained by praying at a shrine.',
  shadow: 'Each point adds six in a hundred to spying, theft, sabotage, and rescue.',
  wood: 'At 4, a force they are in sees a province farther, and a force they command marches farther. At 3, they brew healing draughts.',
  commerce: 'Wares sold from their force fetch 4% more for each point, up to 40%.',
  engineer: 'As steward, each point speeds building by 3%. Helps to breach walls and to survey the land.',
  lore: 'Finds legends, and adds to swaying elders and to sowing unrest.',
};
/** What a character is, by the sign they are drawn with, and what that is good for. */
const KIND: Record<string, [string, string]> = {
  crown: ['the head of the house', 'The head has three actions a month where the others have two, and can do anything they can.'],
  sword: ['a fighter and a leader of soldiers', 'Does most in command of a force or at the head of one of its companies, where Tactics adds to the soldiers’ strength. At a holding, musters and drills.'],
  staff: ['a mage', 'Learns spells at a Mages’ lodge, readies one for battle, and casts the others by order. Spells are paid in mana.'],
  sun: ['a priest', 'Prays at a shrine for favour, learns prayers there, and readies one for battle. Prayers are paid in favour.'],
  dagger: ['one who works in the shadows', 'Spies, breaches walls, sows unrest, steals, and breaks captives out, in the province where they stand. Guarded holdings are hard marks.'],
  bow: ['a ranger', 'With Woodcraft 4, a force they are in sees a province farther, and one they command marches farther. Surveys the land and brews healing draughts.'],
  coin: ['a trader', 'Wares sold from a force they travel with fetch more at market.'],
  hammer: ['a builder', 'As steward of a holding, speeds every work in the builders’ yard.'],
  quill: ['a steward or a scholar', 'Keeps a holding as its steward, pays for public works, sways elders, and listens for legends.'],
};

export function CharScene(p: { id: number }) {
  const ui = useUI(), { g, P } = ui, c = g.chars[p.id], view = useSlowMotion<HTMLDivElement>();
  if (!c || c.pos !== P.id || c.state === 'dead') return <Gone what="This character is no longer with your house." />;
  const f = g.forces[c.force], used = plannedActs(P, c), all = actsOf(c), skills = (Object.keys(SKILLS) as Skill[]).filter(k => stat(c, k) > 0);
  const slot = (() => { const o = P.orders.find(x => x.code === 'B1' && x.who === c.id); return o ? +o.p.slot : c.slot; })();
  const mates = f ? forcesAt(g, f.x, f.y).filter(x => x.pos === P.id) : [], held = c.state !== 'ok', free = held ? 0 : all - used;
  const kind = KIND[glyphFor(c)] || KIND.sword, seat = SEAT_LIST.find(s => ui.seats[s]?.id === c.id);
  const post = held ? `Held by ${g.pos[f?.pos ?? 0]?.name}` : f?.loc && f.loc.steward === c.id ? 'Steward' : slot === 9 ? 'Commanding' : slot ? `Leading slot ${slot}` : '';
  const place = held ? 'cell' : f?.type === 'field' ? 'camp' : 'hall', acts = held ? 'held captive' : `${free} of ${all} actions free this month`;
  return (
    <div class="scene sheet portrait">
      <div class="scene-stage court side nave">
        <div ref={view} class="court-view tall" title={`${c.name}: ${acts}`}>
          <Lancet look={lookOf(g, c)} arms={<Shield name={P.name} faction={P.faction} size={30} />} acts={held ? 0 : all} free={free} place={place} label={`${c.name}, ${c.role}, ${acts}`} />
          <div class="scene-bar bare"><Btn small onClick={() => ui.open({ k: 'map' })}>To the map</Btn></div>
        </div>
        <div class="court-sheet wall">
          <h2 class="wall-name">{c.name}</h2>
          <p class="wall-role" title={c.main ? kind[1] : `${first1(c.role)} is ${kind[0]}. ${kind[1]}`}>{c.role}{c.main ? ', head of the house' : ''} · {RACES[c.race].name}{seat ? ` · speaks ${SEATS[seat].title}` : ''}</p>
          {f && <div class="folk">
            {(held ? [f] : mates).map(x => <button type="button" key={x.id} class="person" disabled={held} onClick={() => ui.open(x.type === 'location' ? { k: 'city', id: x.id } : { k: 'army', id: x.id })}><Icon name={held ? 'key' : x.type === 'location' ? 'tower' : 'flag'} size={30} tone={x.type === 'location' ? '' : 'ruby'} /><span><b>{x.name}</b>{x.id === f.id && post && <i>{post}</i>}</span></button>)}
          </div>}
          <div class="dials">
            {(Object.keys(ATTRS) as (keyof typeof ATTRS)[]).map(k => <Dial key={k} name={ATTRS[k]} v={stat(c, k)} note={STAT_NOTE[k]} />)}
            {skills.length > 0 && <hr />}
            {skills.map(k => <Dial key={k} name={SKILLS[k]} v={stat(c, k)} note={STAT_NOTE[k]} />)}
          </div>
          {c.wounds > 0 && <Gauge label="Wounds" value={c.wounds} max={100} text={`${Math.round(c.wounds)}%`} tone="bad" />}
          {stat(c, 'arcana') > 0 && <Gauge label="Mana" value={c.mana} max={Math.max(c.mana, stat(c, 'arcana') * 10)} text={String(Math.round(c.mana))} tone="blue" />}
          {stat(c, 'faith') > 0 && <Gauge label="Favour" value={c.favour} max={Math.max(c.favour, stat(c, 'faith') * 10)} text={String(Math.round(c.favour))} tone="gold" />}
          <div class="tags">
            {c.renown > 0 && <Pill tone="gold">Renown {c.renown}</Pill>}
            {c.titles.map(t => <Pill key={t}>{t}</Pill>)}
            {c.gear.map(i => <Pill key={i} title={ITEMS[i]?.desc}>{ITEMS[i]?.name || i}</Pill>)}
            {c.spells.map(s => <Pill key={s} tone={c.battleSpell === s ? 'blue' : ''} title={SPELLS[s]?.desc}>{SPELLS[s]?.name || s}{c.battleSpell === s ? ', readied' : ''}</Pill>)}
          </div>
        </div>
      </div>
      <aside class="plaque">
        {!held && <Ask unit={c.id} />}
        <h4>Ordered this month</h4>
        <Given who={c.id} empty={<span class="muted">Nothing yet.</span>} />
        {!held ? <Actions who={c.id} /> : <p class="plaque-note">A captive gives no orders. Another character of yours can attempt a rescue, or the house can pay a ransom.</p>}
      </aside>
    </div>
  );
}

// ---------- the house itself ----------
/** The house as a wall of glass: a window for every one of its people, the head of the house in the middle of the first row. */
function Hall() {
  const ui = useUI(), { g, P } = ui, wall = useSlowMotion<HTMLDivElement>();
  const court = ownChars(g, P.id).filter(c => c.state !== 'dead'), head = court.find(c => c.main), rest = court.filter(c => c !== head);
  const n = court.length, nRows = n <= 4 ? 1 : n <= 10 ? 2 : 3, per = Math.ceil(n / nRows), k = Math.min(rest.length, per - (head ? 1 : 0)), half = Math.floor(k / 2);
  const rows: Character[][] = [[...rest.slice(0, half), ...(head ? [head] : []), ...rest.slice(half, k)]];
  for (let i = k; i < rest.length; i += per) rows.push(rest.slice(i, i + per));
  return (
    <div ref={wall} class="court-view wide windows" style={`--cols:${per};--rows:${rows.length}`}>
      {rows.map((row, r) => <div class="win-row" key={r}>{row.map(c => { const held = c.state !== 'ok', all = actsOf(c), free = held ? 0 : all - plannedActs(P, c), f = g.forces[c.force]; return (
        <button type="button" key={c.id} class={`win ${c === head ? 'head' : ''}`} onClick={() => ui.open({ k: 'char', id: c.id })} title={held ? `${c.name}, held captive` : `${c.name}, ${c.role}: ${free} of ${all} actions free`}>
          <Lancet bare look={lookOf(g, c)} arms={c === head ? <Shield name={P.name} faction={P.faction} size={30} /> : undefined} acts={held ? 0 : all} free={free} place={held ? 'cell' : f?.type === 'field' ? 'camp' : 'hall'} label={`${c.name}, ${c.role}`} />
          <b>{c.name.split(' ')[0]}</b><i>{c === head ? 'Head of the house' : c.role}</i>
        </button>); })}</div>)}
    </div>
  );
}

export function HouseScene() {
  const ui = useUI(), { g, P } = ui;
  const locs = ownForces(g, P.id).filter(f => f.type === 'location'), chars = ownChars(g, P.id), held = chars.filter(c => c.state === 'captive').length;
  const people = locs.reduce((s, f) => s + f.loc!.pop, 0), men = ownForces(g, P.id).reduce((s, f) => s + soldiers(f), 0);
  return (
    <div class="scene sheet house">
      <div class="scene-stage court under nave">
        <div class="scene-bar"><Btn small onClick={() => ui.open({ k: 'map' })}>To the map</Btn><span class="scene-title">{P.name}</span><span class="scene-sub">{FACTIONS[P.faction].name}</span></div>
        <Hall />
      </div>
      <aside class="plaque">
        <div class="bigstats">
          <div><b>{fmt(P.crowns)}</b><span>crowns</span></div><div><b>{P.income >= 0 ? '+' : ''}{fmt(P.income)}</b><span>last month</span></div><div><b>{P.renown}</b><span>renown</span></div>
          <div><b>{fmt(people)}</b><span>people</span></div><div><b>{fmt(men)}</b><span>soldiers</span></div><div><b>{chars.length}</b><span>{held ? `characters, ${held} held` : 'characters'}</span></div>
        </div>
        <ul class="powers">{[1, 2, 3, 4, 5].filter(k => FACTIONS[k]).map(k => { const own = k === P.faction, war = !own && (k === 5 || !!g.war[warKey(P.faction, k)]); return (
          <li key={k} class={war ? 'war' : ''} title={own ? 'Your faction' : war ? 'At war with yours' : 'At peace with yours'}><span class="dot big" style={{ background: glassOf(k) }} /><b>{FACTIONS[k].name}</b>{own ? <i>yours</i> : war ? <Pill tone="bad">At war</Pill> : null}</li>); })}
        </ul>
        <Ask unit={0} />
        <h4>Ordered this month</h4>
        <Given who={0} empty={<span class="muted">Nothing yet.</span>} />
        <Actions who={0} />
      </aside>
    </div>
  );
}
