import {
  ATTRS, DEEDS, FACTIONS, GOODS, GUILDS, ITEMS, JOBLIST, JOBS, LOCKIND, RACES, SKILLS, SPELLS, TROOPS, capacity, charsIn, captivesIn, coord, leanOf, defStr, efficiency, factionScore, fmt,
  forceKind, forceStr, hostile, met, knows, deedLimit, regionsSeen, marketPrice, maxMP, ownChars, ownForces, soldiers, stat, stewardOf, stockWeight, warKey, workName,
  type Character, type Force, type Seen, type Skill,
} from '../engine';
import { Btn, Pill, useUI } from './ctx';
import { Shield, glassOf } from './art';
import { Face } from './paint';
import { planned } from './Orders';

const label = (k: string) => GOODS[k]?.name || ITEMS[k]?.name || k;
const LAST: Record<string, string> = { crowns: 'crowns', eat: 'food eaten', grow: 'people gained', labour: 'days of building', wares: 'wares' };
const stockLine = (s: Record<string, number>) => Object.entries(s).filter(([, n]) => n > 0).map(([k, n]) => `${label(k)} ${fmt(n)}`).join(' · ');

function CharCard(p: { c: Character }) {
  const ui = useUI(), { g } = ui, c = p.c, f = g.forces[c.force];
  const skills = (Object.keys(SKILLS) as Skill[]).filter(k => stat(c, k) > 0);
  return (
    <div class="card">
      <div class="card-head">
        <div class="who"><Face c={c} g={g} /><div><b>{c.name}</b> <span class="muted">C{c.id} · {c.role}{c.main ? ' · head of house' : ''} · {RACES[c.race].name}</span></div></div>
        {c.state === 'ok' ? <Btn small onClick={() => ui.compose(c.id)}>Orders</Btn> : <Pill tone="bad">Captive</Pill>}
      </div>
      <div class="stats">{(Object.keys(ATTRS) as (keyof typeof ATTRS)[]).map(k => <span key={k}><i>{ATTRS[k]}</i> {stat(c, k)}</span>)}{skills.map(k => <span key={k}><i>{SKILLS[k]}</i> {stat(c, k)}</span>)}</div>
      <div class="muted">
        {c.state === 'ok' ? <>In <a href="#" class="coord" onClick={e => { e.preventDefault(); if (f) ui.select(f.x, f.y, true); }}>{f?.name}</a>{c.slot === 9 ? ', commanding' : c.slot ? `, leading slot ${c.slot}` : ''} · {planned(ui, c)} of {c.main ? 3 : 2} actions planned</> : `Held by ${g.pos[f?.pos ?? 0]?.name}`}
        {c.wounds > 0 ? ` · wounds ${Math.round(c.wounds)}%` : ''}{stat(c, 'arcana') > 0 ? ` · mana ${c.mana}` : ''}{stat(c, 'faith') > 0 ? ` · favour ${c.favour}` : ''}{c.renown ? ` · renown ${c.renown}` : ''}
      </div>
      {(c.spells.length > 0 || c.gear.length > 0 || c.titles.length > 0) && (
        <div class="muted small">
          {c.titles.length > 0 && <div>Deeds: {c.titles.join(', ')}</div>}
          {c.gear.length > 0 && <div>Carries: {c.gear.map(i => `${ITEMS[i]?.name} (${ITEMS[i]?.desc})`).join(', ')}</div>}
          {c.spells.length > 0 && <div>Knows: {c.spells.map(s => SPELLS[s]?.name + (c.battleSpell === s ? ' (readied)' : '')).join(', ')}</div>}
        </div>
      )}
    </div>
  );
}

function Slots(p: { f: Force }) {
  const ui = useUI(), cs = charsIn(ui.g, p.f.id);
  return (
    <div class="slots">
      {p.f.slots.map((t, i) => {
        const lead = cs.find(c => c.slot === i + 1);
        return (
          <div key={i} class={`slot ${i >= 5 ? 'reserve' : ''} ${t || lead ? '' : 'empty'}`}>
            <div class="slot-n">{i + 1}{i >= 5 ? ' · reserve' : ''}</div>
            {t ? <><b>{fmt(t.n)}</b> {TROOPS[t.kind].name}<div class="muted small">level {t.lvl} · morale {Math.round(t.morale)}</div></> : <span class="muted small">{lead ? 'no soldiers' : 'empty'}</span>}
            {lead && <div class="small lead">{lead.name}</div>}
          </div>
        );
      })}
    </div>
  );
}

function ForceCard(p: { f: Force }) {
  const ui = useUI(), { g } = ui, f = p.f, cs = charsIn(g, f.id), cmd = cs.find(c => c.slot === 9), caps = captivesIn(g, f.id);
  const w = stockWeight(f), cap = capacity(g, f);
  return (
    <div class="card">
      <div class="card-head">
        <div><b>{f.name}</b> <span class="muted">F{f.id} · {forceKind(f)} at <a href="#" class="coord" onClick={e => { e.preventDefault(); ui.select(f.x, f.y, true); }}>{coord(f.x, f.y)}</a></span></div>
        <Btn small onClick={() => ui.compose(f.id)}>Orders</Btn>
      </div>
      <div class="muted">{fmt(soldiers(f))} soldiers · strength {fmt(forceStr(g, f))} · {maxMP(g, f)} movement points · retreats at {f.retreat}% losses · {f.enc.resp === 'none' ? 'no encounter orders' : `${f.enc.resp}s forces up to ${f.enc.max}% of its strength`}{f.mil === 'siege' ? ' · besieging' : f.mil === 'patrol' ? ' · on patrol' : ''}</div>
      <div class="muted">{cmd ? `Commander: ${cmd.name}` : 'No commander'}{cs.filter(c => c !== cmd).length ? ` · with ${cs.filter(c => c !== cmd).map(c => c.name).join(', ')}` : ''}{caps.length ? ` · captives: ${caps.map(c => c.name).join(', ')}` : ''}</div>
      <Slots f={f} />
      <div class="muted small">Baggage ({fmt(w)} of {fmt(cap)} loads{w > cap ? ', overburdened' : ''}): {stockLine(f.stock) || 'nothing'}{Object.keys(f.wares).length ? ` · wares ${fmt(Object.values(f.wares).reduce((s, n) => s + n, 0))}` : ''}</div>
    </div>
  );
}

function HoldingCard(p: { f: Force }) {
  const ui = useUI(), { g } = ui, f = p.f, L = f.loc!, st = stewardOf(g, f), prov = g.map[f.y * g.w + f.x];
  const word = (v: number) => v >= 1.1 ? 'rich' : v >= 0.8 ? 'good' : v >= 0.5 ? 'middling' : v > 0.15 ? 'poor' : 'none';
  return (
    <div class="card">
      <div class="card-head">
        <div><b>{f.name}</b>{L.seat && <> <Pill tone="gold">Seat</Pill></>} <span class="muted">F{f.id} · {LOCKIND[L.kind].name} at <a href="#" class="coord" onClick={e => { e.preventDefault(); ui.select(f.x, f.y, true); }}>{coord(f.x, f.y)}</a></span></div>
        <Btn small onClick={() => ui.compose(f.id)}>Orders</Btn>
      </div>
      <div class="stats">
        <span><i>People</i> {fmt(L.pop)} of {fmt(LOCKIND[L.kind].cap)}</span><span><i>Prosperity</i> {Math.round(L.prosperity)}</span><span><i>Unrest</i> {Math.round(L.unrest)}</span>
        <span><i>Walls</i> {L.walls}{L.breach ? ` (breached ${L.breach})` : ''}</span><span><i>Output</i> {Math.round(efficiency(g, f) * 100)}%</span>
      </div>
      <div class="muted">{RACES[L.race].name} · steward: {st ? st.name : 'none'} · rations {L.rations < 1 ? 'lean' : L.rations > 1 ? 'generous' : 'ordinary'} · taxes {L.tax < 1 ? 'light' : L.tax > 1 ? 'heavy' : 'customary'}{L.siege ? ' · UNDER SIEGE' : ''}</div>
      <div class="muted small">The land: soil {word(prov.fert)}, iron {word(prov.iron)}, timber {word(prov.timber)}, stone {word(prov.stone)}{prov.gems > 0.15 ? ', gems' : ''}.</div>
      <div class="bars">
        {JOBLIST.filter(j => L.alloc[j] > 0).map(j => <div key={j} class="bar" style={{ flexGrow: L.alloc[j] }} title={`${JOBS[j].name}: ${L.alloc[j]}%`}><span>{JOBS[j].name} {L.alloc[j]}%</span></div>)}
        {JOBLIST.reduce((s, j) => s + L.alloc[j], 0) < 100 && <div class="bar idle" style={{ flexGrow: 100 - JOBLIST.reduce((s, j) => s + L.alloc[j], 0) }}><span>idle</span></div>}
      </div>
      <div class="muted small">Workshops: weaponsmiths make {label(L.smith).toLowerCase()}, armourers make {label(L.armour).toLowerCase()}, craftsmen make {L.wares ? 'wares for the road' : 'coin at home'}.</div>
      {L.last && <div class="muted small">Last month: {Object.entries(L.last).filter(([, n]) => n).map(([k, n]) => `${LAST[k] || label(k).toLowerCase()} ${fmt(n)}`).join(' · ') || 'nothing made'}</div>}
      <div class="muted small">In store: {stockLine(f.stock) || 'nothing'}{Object.keys(f.wares).length ? ` · wares ${fmt(Object.values(f.wares).reduce((s, n) => s + n, 0))}` : ''}</div>
      <div class="muted small">Guilds: {L.guilds.length ? L.guilds.map(x => `${GUILDS[x.kind].name} (level ${x.lvl})`).join(', ') : 'none'}{L.market ? ' · marketplace' : ''}</div>
      {L.works.length > 0 && <div class="muted small">Works: {L.works.map(w => `${workName(w.kind)} (${Math.round(w.done / w.need * 100)}%)`).join(', ')}</div>}
      {L.market && <div class="muted small">Market prices: {Object.keys(GOODS).map(k => `${GOODS[k].name.toLowerCase()} ${Math.round(marketPrice(f, k) * 10) / 10}`).join(' · ')}</div>}
      <div class="muted small">Garrison: {fmt(soldiers(f))} soldiers, strength behind the walls {fmt(defStr(g, f))}</div>
      <Slots f={f} />
    </div>
  );
}

export function RealmTab() {
  const ui = useUI(), { g, P } = ui;
  const chars = ownChars(g, P.id), forces = ownForces(g, P.id);
  return (
    <div class="tabbody">
      <h3>Holdings</h3>
      {forces.filter(f => f.type === 'location').map(f => <HoldingCard key={f.id} f={f} />)}
      {!forces.some(f => f.type === 'location') && <p class="muted">{P.arch === 'hero' ? 'Yours is a band without a hall. It holds no ground and needs none: it lives by bounties (C22), single combat (C23), service for pay (M12), lairs, and contests.' : 'Your house holds no ground.'}</p>}
      <h3>Forces in the field</h3>
      {forces.filter(f => f.type === 'field').map(f => <ForceCard key={f.id} f={f} />)}
      {!forces.some(f => f.type === 'field') && <p class="muted">No force of yours is in the field. A character can raise a new banner with order B6.</p>}
      <h3>Characters</h3>
      {chars.map(c => <CharCard key={c.id} c={c} />)}
    </div>
  );
}

export function ReachTab() {
  const ui = useUI(), { g, P } = ui;
  const known = (id: number) => g.forces[id]?.pos === P.id || !!P.seen[id];
  const shared = !!ui.net, world = !!g.world;
  const seen = (Object.entries(P.seen) as [string, Seen][]);
  const fields = seen.filter(([, s]) => s.type === 'field').sort((a, b) => b[1].turn - a[1].turn);
  const lairs = seen.filter(([, s]) => s.type === 'lair');
  const go = (x: number, y: number) => (e: Event) => { e.preventDefault(); ui.select(x, y, true); };
  return (
    <div class="tabbody">
      <h3>{world ? 'Seats your house knows of' : 'The seven Seats'}</h3>
      <p class="muted">{world ? `Each region has a Seat. The world has ${g.world!.regions.length} regions now; your house has walked ${regionsSeen(P)} of them. A Seat makes a house great in the yearly reckoning, and nothing more: nobody wins the world.` : 'A faction that holds four Seats for three months together wins the Realm.'} {!world && g.seatHold.faction ? `${FACTIONS[g.seatHold.faction].name} has held four for ${g.seatHold.turns} month${g.seatHold.turns === 1 ? '' : 's'}.` : ''}</p>
      <div class="tblwrap"><table>
        <thead><tr><th>Seat</th><th>Held by</th><th>At</th></tr></thead>
        <tbody>{g.seats.filter(id => g.forces[id] && (!world || known(id))).map(id => { const f = g.forces[id]; return <tr key={id}><td>{f.name}</td><td>{known(id) ? g.pos[f.pos].name : 'unknown'}</td><td>{known(id) ? <a href="#" class="coord" onClick={go(f.x, f.y)}>{coord(f.x, f.y)}</a> : 'not yet found'}</td></tr>; })}</tbody>
      </table></div>
      <h3>The factions</h3>
      <div class="tblwrap"><table>
        <thead><tr><th>Faction</th><th>Seats</th>{!world && <th>Score</th>}<th>With you</th><th>Your faction’s council</th></tr></thead>
        <tbody>{[1, 2, 3, 4, 5].map(f => {
          const own = f === P.faction, war = !own && (f === 5 || !!g.war[warKey(P.faction, f)]), l = own || f === 5 ? 0 : leanOf(g, P.faction, f);
          return <tr key={f}><td><span class="dot" style={{ background: glassOf(f) }} /> {FACTIONS[f].name}</td><td>{g.seats.filter(s => g.forces[s] && (!world || known(s)) && g.pos[g.forces[s].pos].faction === f).length}</td>{!world && <td>{factionScore(g, f)}</td>}<td>{own ? 'Your faction' : war ? 'At war' : 'At peace'}</td><td>{own || f === 5 ? '' : l > 0.7 ? 'set on war' : l > 0.3 ? 'leaning to war' : l < -0.3 ? 'for peace' : 'undecided'}</td></tr>;
        })}</tbody>
      </table></div>
      {!world && <p class="muted small">Score is the renown of a faction’s houses plus 30 for each Seat. If no faction holds four Seats, the highest score wins when the chronicle closes at turn {g.maxTurns}.</p>}
      {world && <p class="muted small">Seats are counted among those you know of.</p>}
      <h3>{world ? 'Houses you have met' : 'The houses'}</h3>
      <div class="tblwrap"><table>
        <thead><tr><th>House</th><th>Faction</th><th>Regard for you</th><th>Renown</th>{shared && <th>At the desk</th>}</tr></thead>
        <tbody>{g.pos.filter(Q => Q.id > 1 && Q.faction >= 1 && Q.faction <= 4 && Q.name !== 'a house unknown' && (!world || shared || Q.id === P.id || met(g, P, Q))).sort((a, b) => b.renown - a.renown).map(Q => <tr key={Q.id} class={Q.id === P.id ? 'me' : ''}><td><Shield name={Q.name} faction={Q.faction} size={14} /> {Q.name}{Q.alive ? '' : ' (fallen)'}</td><td>{FACTIONS[Q.faction].short}</td><td>{Q.id === P.id || Q.kind === 'player' ? '' : Math.round(Q.regard[P.id] ?? 0)}</td><td>{Q.renown}</td>{shared && <td>{Q.kind === 'player' ? Q.player || 'a player' : <span class="muted">stewards</span>}</td>}</tr>)}</tbody>
      </table></div>
      <h3>Foreign forces sighted</h3>
      {fields.length ? (
        <div class="tblwrap"><table>
          <thead><tr><th>Force</th><th>Of</th><th>Soldiers</th><th>At</th><th>Seen</th></tr></thead>
          <tbody>{fields.map(([id, s]) => <tr key={id}><td>{s.name}{hostile(g, P.id, s.pos) ? ' (hostile)' : ''}</td><td>{g.pos[s.pos].name}</td><td>{s.size ? `${s.detail ? '' : 'about '}${fmt(s.size)}` : 'none'}</td><td><a href="#" class="coord" onClick={go(s.x, s.y)}>{coord(s.x, s.y)}</a></td><td>{g.turn - s.turn <= 1 ? 'this month' : `${g.turn - s.turn - 1} mo. ago`}</td></tr>)}</tbody>
        </table></div>
      ) : <p class="muted">None.</p>}
      <h3>Lairs and ruins found</h3>
      {lairs.length ? (
        <div class="tblwrap"><table>
          <thead><tr><th>Name</th><th>Kind</th><th>At</th></tr></thead>
          <tbody>{lairs.map(([id, s]) => <tr key={id}><td>{s.name}</td><td>{s.kind}</td><td><a href="#" class="coord" onClick={go(s.x, s.y)}>{coord(s.x, s.y)}</a></td></tr>)}</tbody>
        </table></div>
      ) : <p class="muted">None yet. Explore (M6), survey (C21), or seek legends (C20).</p>}
      <h3>Deeds</h3>
      <div class="tblwrap"><table>
        <thead><tr><th>Deed</th><th>Terms</th><th>Reward</th><th>Left</th></tr></thead>
        <tbody>{DEEDS.filter(d => knows(g, P, `d:${d.id}`)).map(d => <tr key={d.id}><td>{d.name}</td><td>{d.desc}</td><td>{d.reward}; {d.renown} renown</td><td>{Math.max(0, deedLimit(g, d) - (g.deeds[d.id]?.length || 0))} of {deedLimit(g, d)}</td></tr>)}</tbody>
      </table></div>
      {world && <p class="muted small">Only the deeds your house has heard of are listed. The almanac says how many more there are.</p>}
    </div>
  );
}
