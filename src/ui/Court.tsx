import {
  ATTRS, FACTIONS, ITEMS, SKILLS, SPELLS, STATNAME, fmt, ownChars, ownForces, soldiers, stat, warKey,
  type Character, type Skill,
} from '../engine';
import { Btn, useNarrow, useUI } from './ctx';
import { Shield, glassOf } from './art';
import { Likeness, Room } from './paint';
import { Gone } from './Army';
import { Actions, Given, Icon } from './Act';
import { actsOf, plannedActs } from './counsel';
import { Ask } from './Seats';

// A character and the house itself as places to look into: a person standing in the hall of the holding they
// are in, in camp with the host they march with, or in a cell when they are held; and the house's great hall,
// with its court gathered in it.

/** One thing a person is good at: a sign, how good, and its name. What it does is told to whoever rests on it. */
const Gift = (p: { k: string; v: number; big?: boolean }) => <div class={`gift ${p.big ? 'big' : ''}`} title={`${STATNAME[p.k]} ${p.v}. ${STAT_NOTE[p.k] || ''}`}><Icon name={STAT_SIGN[p.k] || 'star'} size={p.big ? 34 : 26} tone={p.big ? 'gold' : ''} /><b>{p.v}</b><span>{STATNAME[p.k]}</span></div>;
const STAT_SIGN: Record<string, string> = { cmb: 'sword', tac: 'flag', inf: 'talk', steward: 'key', arcana: 'staff', faith: 'sun', shadow: 'dagger', wood: 'bow', commerce: 'coin', engineer: 'hammer', lore: 'book' };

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
export function CharScene(p: { id: number }) {
  const ui = useUI(), { g, P } = ui, c = g.chars[p.id];
  if (!c || c.pos !== P.id || c.state === 'dead') return <Gone what="This character is no longer with your house." />;
  const f = g.forces[c.force], used = plannedActs(P, c), all = actsOf(c), ok = c.state === 'ok', skills = (Object.keys(SKILLS) as Skill[]).filter(k => stat(c, k) > 0).sort((a, b) => stat(c, b) - stat(c, a));
  const slot = (() => { const o = P.orders.find(x => x.code === 'B1' && x.who === c.id); return o ? +o.p.slot : c.slot; })();
  const steward = !!f?.loc && f.loc.steward === c.id, post = !ok || !f ? '' : steward ? `Steward of ${f.name}` : slot === 9 ? `Commands ${f.name}` : slot ? `Leads a company of ${f.name}` : '';
  const given = P.orders.some(o => o.who === c.id);
  return (
    <div class="scene sheet person-scene">
      <div class="scene-stage painted">
        <Room kind={!ok ? 'cell' : f?.type === 'field' ? 'camp' : 'hall'} faction={g.pos[c.pos]?.faction ?? 0} />
        <Likeness c={c} g={g} />
        <div class="scrim" />
        <div class="gifts">
          {(Object.keys(ATTRS) as (keyof typeof ATTRS)[]).map(k => <Gift key={k} k={k} v={stat(c, k)} big />)}
          {skills.map(k => <Gift key={k} k={k} v={stat(c, k)} />)}
        </div>
        <Btn small onClick={() => ui.open({ k: 'map' })}>To the map</Btn>
        <div class="nameplate">
          <h2>{c.name}</h2>
          <p>{c.main ? 'Head of the house' : c.role}{c.titles.map(t => `, ${t}`).join('')}{f && <> · <button type="button" class="place" onClick={() => ui.open(f.type === 'location' ? { k: 'city', id: f.id } : { k: 'army', id: f.id })} disabled={!ok}>{!ok ? `held by ${g.pos[f.pos]?.name}` : post || f.name}</button></>}</p>
          <div class="worn">
            {ok && <span class="candles" title={`${all - used} of ${all} actions free this month`}>{Array.from({ length: all }, (_, i) => <i key={i} class={i < used ? 'spent' : ''} />)}</span>}
            {c.wounds > 0 && <span class="phial hurt" title={`Wounds: ${Math.round(c.wounds)} in a hundred`}><Icon name="heart" flat size={15} /><s><i style={{ width: `${Math.min(100, c.wounds)}%` }} /></s></span>}
            {stat(c, 'arcana') > 0 && <span class="phial mana" title={`Mana: ${Math.round(c.mana)}`}><Icon name="staff" flat size={15} />{Math.round(c.mana)}</span>}
            {stat(c, 'faith') > 0 && <span class="phial favour" title={`Favour: ${Math.round(c.favour)}`}><Icon name="sun" flat size={15} />{Math.round(c.favour)}</span>}
            {c.renown > 0 && <span class="phial" title={`Renown: ${c.renown}`}><Icon name="star" flat size={15} />{c.renown}</span>}
            {c.gear.map(i => <span class="phial" key={i} title={ITEMS[i]?.desc}><Icon name="ring" flat size={15} />{ITEMS[i]?.name || i}</span>)}
            {c.spells.map(s => <span class={`phial ${c.battleSpell === s ? 'ready' : ''}`} key={s} title={`${SPELLS[s]?.desc || ''}${c.battleSpell === s ? ' Readied for battle.' : ''}`}><Icon name="book" flat size={15} />{SPELLS[s]?.name || s}</span>)}
          </div>
        </div>
      </div>
      <aside class="plaque">
        {ok && <Ask unit={c.id} />}
        {given && <><h4>Ordered this month</h4><Given who={c.id} /></>}
        {ok ? <Actions who={c.id} /> : <p class="plaque-note">Another of your people can attempt a rescue, or the house can pay a ransom.</p>}
      </aside>
    </div>
  );
}

// ---------- the house itself ----------
/** The great hall with the court gathered in it, the head of the house in the middle. */
function Hall() {
  const ui = useUI(), { g, P } = ui, narrow = useNarrow(), court = ownChars(g, P.id).filter(c => c.state === 'ok'), head = court.find(c => c.main) || court[0], rest = court.filter(c => c !== head);
  // they stand to the left and right of the head in turn, each a little farther back
  const most = Math.max(1, Math.ceil(rest.length / 2)), step = Math.min(narrow ? 22 : 19, 42 / most), tall = narrow ? 58 : 74;
  const at = (i: number) => { const d = Math.ceil(i / 2); return { d, left: `${50 + (i === 0 ? 0 : i % 2 ? -1 : 1) * d * step}%` }; }, name = (c: Character) => c.name.split(' ')[0], open = (c: Character) => ui.open({ k: 'char', id: c.id });
  const all = head ? [head, ...rest] : [];
  return (
    <>
      {all.map((c, i) => <button type="button" key={c.id} class={`courtier ${i ? '' : 'head'}`} style={`left:${at(i).left};height:${i ? tall * 1.02 - at(i).d * 2.6 : tall}%;z-index:${40 - at(i).d}`} onClick={() => open(c)} title={`${c.name}, ${c.role}`} aria-label={`${c.name}, ${c.role}`}><Likeness c={c} g={g} /></button>)}
      {all.map((c, i) => <b key={'n' + c.id} class={`courtier-n ${i ? '' : 'head'}`} style={`left:${at(i).left}`} onClick={() => open(c)}>{name(c)}</b>)}
    </>
  );
}

export function HouseScene() {
  const ui = useUI(), { g, P } = ui;
  const locs = ownForces(g, P.id).filter(f => f.type === 'location'), chars = ownChars(g, P.id), held = chars.filter(c => c.state === 'captive').length;
  const people = locs.reduce((s, f) => s + f.loc!.pop, 0), men = ownForces(g, P.id).reduce((s, f) => s + soldiers(f), 0);
  return (
    <div class="scene sheet">
      <div class="scene-stage painted under">
        <div class="painting"><Room kind="hall" faction={P.faction} /><Hall /><div class="scrim" /><Btn small onClick={() => ui.open({ k: 'map' })}>To the map</Btn></div>
        <div class="court-sheet">
          <div class="bigstats">
            <div><b>{fmt(P.crowns)}</b><span>crowns</span></div><div><b>{P.income >= 0 ? '+' : ''}{fmt(P.income)}</b><span>last month</span></div><div><b>{P.renown}</b><span>renown</span></div>
            <div><b>{fmt(people)}</b><span>people</span></div><div><b>{fmt(men)}</b><span>soldiers</span></div><div><b>{chars.length}</b><span>{held ? `characters, ${held} held` : 'characters'}</span></div>
          </div>
          <div class="folk factions">{[1, 2, 3, 4, 5].filter(k => FACTIONS[k]).map(k => { const own = k === P.faction, war = !own && (k === 5 || !!g.war[warKey(P.faction, k)]); return (
            <div class={`person still ${own ? 'own' : war ? 'war' : 'peace'}`} key={k} title={`${FACTIONS[k].name}: ${own ? 'your faction' : war ? 'at war with yours' : 'at peace with yours'}`}><span class="dot big" style={{ background: glassOf(k) }} /><span><b>{FACTIONS[k].name.replace(/^The /, '')}</b></span>{!own && <Icon name={war ? 'sword' : 'check'} flat size={18} />}</div>); })}
          </div>
        </div>
      </div>
      <aside class="plaque">
        <div class="plaque-head"><Shield name={P.name} faction={P.faction} size={38} /><div><h3>{P.name}</h3><span class="muted">{FACTIONS[P.faction].name}</span></div></div>
        <Ask unit={0} />
        {P.orders.some(o => !g.chars[o.who] && !g.forces[o.who]) && <><h4>Ordered this month</h4><Given who={0} /></>}
        <Actions who={0} />
      </aside>
    </div>
  );
}
