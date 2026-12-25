import { useEffect, useState } from 'preact/hooks';
import { ATTRS, FACTIONS, ITEMS, RACES, SKILLS, SPELLS, STATNAME, ownChars, ownForces, soldiers, stat, warKey, type Character, type Skill } from '../engine';
import { useUI } from './ctx';
import { Shield, glassOf } from './art';
import { Likeness, Room } from './paint';
import { Gone } from './Army';
import { Actions, Given, Icon } from './Act';
import { Fact } from './Parts';
import { actsOf, first, mannerOf, plannedActs } from './counsel';

// A character and the house itself as places to look into: a person standing in the hall of the holding they
// are in, in camp with the host they march with, or in a cell when they are held, with their sheet beside them;
// and the room the house gathers in, with everyone who is there.

/** An attribute in its own frame, with the sign of it on a coin at the rim. What it does is told to whoever rests on it. */
const Ability = (p: { k: string; v: number }) => <div class="ability" title={STAT_NOTE[p.k]}><span>{STATNAME[p.k]}</span><b>{p.v}</b><i><Icon name={STAT_SIGN[p.k] || 'star'} flat size={15} /></i></div>;
/** A vessel with as much in it as the person has left, in a hundred. */
const Orb = (p: { k: string; full: number; n: number; name: string; title: string }) => <div class={`orb ${p.k}`} title={p.title}><i style={`--full:${Math.max(0, Math.min(100, p.full)).toFixed(0)}%`}><b>{p.n}</b></i><span>{p.name}</span></div>;
/** Where on a person each kind of gear is worn. */
const WORN: [string, string, string][] = [['weapon', 'sword', 'Weapon'], ['armour', 'shield', 'Armour'], ['mount', 'horse', 'Mount'], ['trinket', 'ring', 'Trinket']];
export const STAT_SIGN: Record<string, string> = { cmb: 'sword', tac: 'flag', inf: 'talk', steward: 'key', arcana: 'staff', faith: 'sun', shadow: 'dagger', wood: 'bow', commerce: 'coin', engineer: 'hammer', lore: 'book' };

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
/** Which side of the sheet was read last: it lies the same way up for the next person. */
let side: 'sheet' | 'orders' = 'sheet';
export function CharScene(p: { id: number }) {
  const ui = useUI(), { g, P, role } = ui, c = g.chars[p.id], [up, setUp] = useState(side);
  if (!c || c.pos !== P.id || c.state === 'dead') return <Gone what="This character is no longer with your house." />;
  const f = g.forces[c.force], used = plannedActs(P, c), all = actsOf(c), ok = c.state === 'ok', skills = (Object.keys(SKILLS) as Skill[]).filter(k => stat(c, k) > 0).sort((a, b) => stat(c, b) - stat(c, a));
  const slot = (() => { const o = P.orders.find(x => x.code === 'B1' && x.who === c.id); return o ? +o.p.slot : c.slot; })();
  const steward = !!f?.loc && f.loc.steward === c.id, post = !ok || !f ? '' : steward ? `steward of ${f.name}` : slot === 9 ? `commands ${f.name}` : slot ? `leads a company of ${f.name}` : '';
  const turn = (k: typeof side) => { side = k; setUp(k); }, leaf = ok ? up : 'sheet', arcana = stat(c, 'arcana'), manner = mannerOf(c);
  return (
    <div class="scene person-scene">
      <div class="scene-stage painted">
        <Room kind={!ok ? 'cell' : f?.type === 'field' ? 'camp' : role.room === 'way' ? 'way' : 'hall'} faction={g.pos[c.pos]?.faction ?? 0} />
        <Likeness c={c} g={g} />
        <div class="scrim" />
      </div>
      <aside class="charsheet">
        <header>
          <h2>{c.name}</h2>
          <p>{RACES[c.race]?.name} {c.role.toLowerCase()}{c.titles.map(t => `, ${t}`).join('')}{f && <>, <button type="button" class="place" onClick={() => ui.open(f.type === 'location' ? { k: 'city', id: f.id } : { k: 'army', id: f.id })} disabled={!ok}>{!ok ? `held by ${g.pos[f.pos]?.name}` : post || `at ${f.name}`}</button></>}</p>
          {ok && <nav class="leaves">
            <button type="button" class={leaf === 'sheet' ? 'on' : ''} onClick={() => turn('sheet')}><span>Character</span></button>
            <button type="button" class={leaf === 'orders' ? 'on' : ''} onClick={() => turn('orders')}><span>Orders</span><span class="flames" title={`${all - used} of ${all} actions free this month`}>{Array.from({ length: all }, (_, i) => <i key={i} class={i < all - used ? '' : 'spent'} />)}</span></button>
          </nav>}
        </header>
        {leaf === 'sheet' ? (
          <div class="leaf">
            <p class="manner">{manner[0].toUpperCase() + manner.slice(1)}.</p>
            <div class="abilities">{(Object.keys(ATTRS) as (keyof typeof ATTRS)[]).map(k => <Ability key={k} k={k} v={stat(c, k)} />)}</div>
            {skills.length > 0 && <ul class="skills">{skills.map(k => <li key={k} title={STAT_NOTE[k]}><b>{stat(c, k)}</b><span>{STATNAME[k]}</span></li>)}</ul>}
            <div class="orbs">
              <Orb k="life" full={100 - c.wounds} n={Math.round(100 - c.wounds)} name="Health" title={c.wounds > 0 ? `Wounds take ${Math.round(c.wounds)} in a hundred. A month of rest heals 25.` : 'Unhurt'} />
              {arcana > 0 && <Orb k="mana" full={c.mana / (arcana * 3) * 100} n={Math.round(c.mana)} name="Mana" title={`Mana for spells: ${arcana} more each month, and ${arcana * 3} at most.`} />}
              {stat(c, 'faith') > 0 && <Orb k="favour" full={c.favour / (stat(c, 'faith') * 10) * 100} n={Math.round(c.favour)} name="Favour" title="Favour for prayers, gained by praying at a shrine." />}
              <Orb k="fame" full={100} n={c.renown} name="Renown" title="Deeds, victories and contests are entered in the rolls." />
            </div>
            <div class="kit">{WORN.map(([k, sign, name]) => { const id = c.gear.find(i => ITEMS[i]?.slot === k), it = id ? ITEMS[id] : null; return <div key={k} class={`worn ${it ? 'has' : ''}`} title={it ? `${it.name}: ${it.desc}` : undefined}><i><Icon name={sign} flat size={26} /></i><span>{it ? it.name : name}</span></div>; })}</div>
            {c.spells.length > 0 && <ul class="spells">{c.spells.map(s => <li key={s} class={c.battleSpell === s ? 'ready' : ''} title={`${SPELLS[s]?.desc || ''}${c.battleSpell === s ? ' Readied for battle.' : ''}`}><Icon name={SPELLS[s]?.school === 'faith' ? 'sun' : 'staff'} flat size={14} /><span>{SPELLS[s]?.name || s}</span></li>)}</ul>}
            {!ok && <p class="plaque-note">Another of your people can attempt a rescue, or the house can pay a ransom.</p>}
          </div>
        ) : <div class="leaf"><Given who={c.id} /><Actions who={c.id} /></div>}
      </aside>
    </div>
  );
}

// ---------- the house itself ----------
/** How many can stand side by side in what is left free: beside a sheet of the given width, or on the whole stage. */
function useAbreast(sheet: number): number {
  const count = () => { const w = window.innerWidth; return w <= 640 ? 3 : Math.max(3, Math.min(7, Math.floor((w - 82 - sheet) / (sheet ? 118 : 150)))); }, [n, setN] = useState(count);
  useEffect(() => { const f = () => setN(count()); f(); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, [sheet]);
  return n;
}
/** Everyone who is there, as they would stand for a painter: the head of the house in front, the others beside and behind. On a stage they can be asked who they are, and the one who speaks stands in the light. The figures overlap, so each has a place of their own to be touched at, from the chest to over the head. */
export function Gathered(p: { cast?: Character[]; onPick?: (c: Character) => void; asked?: number[] }) {
  const ui = useUI(), { g, P } = ui, abreast = useAbreast(p.cast ? 0 : 440), all = p.cast || ownChars(g, P.id).filter(c => c.state === 'ok'), head = all.find(c => c.main) || all[0], speaks = p.cast && all.length > 1 && all.some(c => c.id === ui.talking) ? ui.talking : 0, [over, setOver] = useState(0);
  if (!head) return null;
  const rows: Character[][] = []; for (let rest = [head, ...all.filter(c => c !== head)]; rest.length;) { const n = rows.length % 2 ? abreast - 1 : abreast; rows.push(rest.slice(0, n)); rest = rest.slice(n); }
  // the head stands in the middle, and each row spreads out from there. Those behind look out between those in front
  const step = Math.min(100 / abreast, 24), odd = rows[0].length % 2, placed = rows.flatMap((row, r) => row.map((c, i) => { const d = Math.ceil(i / 2) * (i % 2 ? -1 : 1), shift = row.length % 2 ? 0 : 0.5, between = r % 2 && row.length % 2 === odd ? 0.5 : 0; return { c, r, d, left: 50 + (d + shift + between) * step }; }));
  return (
    <div class={`gathered ${p.cast ? `cast n${Math.min(all.length, 7)}` : ''} ${speaks ? 'told' : ''}`}>
      {placed.map(({ c, r, d, left }) => <span key={c.id} class={`stands ${r ? 'behind' : ''} ${speaks === c.id ? 'speaks' : ''} ${over === c.id ? 'over' : ''}`} style={`left:${left}%;--row:${r};z-index:${30 - r * 10 - Math.abs(d)}`}><Likeness c={c} g={g} /></span>)}
      {p.cast && <div class="footlights" />}
      {placed.map(({ c, r, left }) => (
        <button type="button" key={c.id} class={`zone ${r ? 'behind' : ''} ${speaks === c.id ? 'speaks' : ''}`} disabled={!!p.cast && !p.onPick} style={`left:${left}%;width:${step}%;--row:${r}`} title={`${c.name}, ${c.role}`} aria-label={`${c.name}, ${c.role}`} onPointerEnter={() => setOver(c.id)} onPointerLeave={() => setOver(0)} onClick={() => (p.cast ? p.onPick?.(c) : ui.open({ k: 'char', id: c.id }))}>
          {p.onPick && !p.asked?.includes(c.id) && <span class="unasked"><i /><i /><i /></span>}<b>{first(c)}{p.cast && <i>{c.role}</i>}</b>
        </button>))}
    </div>
  );
}

export function HouseScene() {
  const ui = useUI(), { g, P, role } = ui, chars = ownChars(g, P.id), held = chars.filter(c => c.state === 'captive').length;
  const people = ownForces(g, P.id).reduce((s, f) => s + (f.loc?.pop || 0), 0), men = ownForces(g, P.id).reduce((s, f) => s + soldiers(f), 0);
  return (
    <div class="scene house-scene">
      <div class="scene-stage painted"><Room kind={role.room} faction={P.faction} /><Gathered /><div class="scrim" /></div>
      <aside class="charsheet">
        <header class="arms"><Shield name={P.name} faction={P.faction} size={74} /><div><h2>{P.name}</h2><p>{FACTIONS[P.faction].name}</p></div></header>
        <div class="leaf">
          <div class="tallywall">
            <Fact icon="coin" tone="gold" what="Crowns, and what last month brought" n={P.crowns} d={P.income} up="good" />
            <Fact icon="crown" tone="gold" what="Renown" n={P.renown} />
            {people > 0 && <Fact icon="people" what="People on your land" n={people} />}
            <Fact icon="sword" tone="ruby" what="Soldiers" n={men} />
            <Fact icon="star" what={held ? `People of your house, ${held} held by others` : 'People of your house'} n={chars.length} bad={held > 0} />
          </div>
          <ul class="banners">{[1, 2, 3, 4, 5].filter(k => FACTIONS[k]).map(k => { const own = k === P.faction, war = !own && (k === 5 || !!g.war[warKey(P.faction, k)]); return (
            <li key={k} class={own ? 'own' : war ? 'war' : ''} title={own ? 'Your faction' : war ? 'At war with yours' : 'At peace with yours'}><i style={{ background: glassOf(k) }}><Icon name={own ? 'crown' : war ? 'sword' : 'talk'} flat size={17} /></i><span>{FACTIONS[k].name.replace(/^The /, '')}</span></li>); })}
          </ul>
          <Given who={0} />
          <Actions who={0} />
        </div>
      </aside>
    </div>
  );
}
