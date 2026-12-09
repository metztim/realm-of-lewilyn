import { GUILDS, ITEMS, PHASE_NAME, RACES, SPELLS, SPEC_LIST, TERRAIN, TROOPS, STATNAME } from '../engine';

const mods = (m: Record<string, number>) => Object.entries(m).map(([k, v]) => `${v > 0 ? '+' : ''}${v} ${STATNAME[k] || k}`).join(', ');

export function AlmanacTab() {
  const troops = Object.entries(TROOPS).filter(([, t]) => !t.monster);
  return (
    <div class="tabbody almanac">
      <details open>
        <summary>How a month goes</summary>
        <p>You never move a piece directly. You write orders, seal them, and a courier carries them off. When the month turns, every house’s orders are carried out together, and a report comes back telling you what happened. Then you write again.</p>
        <p>Orders are carried out in a fixed sequence: basic orders (assignments, transfers, building, votes), character actions before the march, military orders before the march, the march itself, military orders after the march, character actions after the march, and last of all production. After that soldiers are fed and paid, the people grow or starve, councils vote, and your watchers report what they saw.</p>
        <p>A character has two actions a month, and the head of your house three. A force carries out one military order a month. An order that cannot be carried out is not refused at your desk. It fails in the field and the report says why, so read the order’s terms before you seal.</p>
        <p>Holdings keep their labour, workshop, ration, and tax settings until you change them. Forces keep their encounter orders and retreat threshold. A quiet month can be three orders. A campaign month can be thirty.</p>
      </details>
      <details>
        <summary>The courier and the candle</summary>
        <p>In a timed chronicle the courier leaves at four in the morning and not before, once a day, every three days, or once a week. Seal your orders any time before then. If you are not ready, the courier waits for you: nothing in the Reach moves until your orders are sealed, and no one gains by your absence.</p>
        <p>The candle in the top bar counts the time you have spent at the desk this turn against the limit you set when the chronicle began. It never locks you out. It tells you when you have sat long enough.</p>
      </details>
      <details>
        <summary>Winning</summary>
        <p>There are seven Seats. A faction that holds four of them for three months together wins the Reach, and every house in it shares the victory. If no faction manages it, the chronicle closes at its last turn and the faction with the highest score wins: the renown of its houses, plus 30 for each Seat.</p>
        <p>Your own house is ranked among all the houses by renown. Renown comes from deeds, cleared lairs, battles won, and Seats taken. A small house in a winning faction can still top the roll.</p>
      </details>
      <details>
        <summary>Battle</summary>
        <p>A force has eight slots. Slots 1 to 5 stand in the front line, 6 to 8 wait in reserve and step forward as front slots break. A character assigned to a slot leads it and fights beside it; a character in slot 9 commands the whole force and lends Tactics to everyone.</p>
        <p>A battle opens with readied spells and prayers, then a volley from every archer, then up to ten rounds of melee. Riders and knights charge in the first round unless they meet braced spearmen or a wall. A slot whose morale breaks runs. A force that loses its retreat threshold withdraws in good order, and one that is broken is scattered and may lose characters to capture.</p>
        <p>Walls add 30% to the garrison for each level and stop charges. Terrain helps the defender. A siege starves a garrison’s morale month by month, and a breach made by a saboteur or an engineer lowers the walls until it is mended.</p>
      </details>
      <details>
        <summary>Holdings and the economy</summary>
        <p>The people of a holding are divided among nine trades. Farmers feed everyone, and the harvest swings with the seasons: thin in winter, fat in Goldgrass and Reaping. Miners, woodcutters, and quarriers bring in materials according to the land. Smiths and armourers turn iron and timber into arms. Craftsmen make coin, or wares that sell for up to three times as much in a far market. Labourers build what you have queued.</p>
        <p>Prosperity multiplies everything. Unrest eats it, and enough unrest ends in revolt. Soldiers must be fed and paid every month. Soldiers quartered at a holding of your own draw half pay, so an army at home is cheap and an army on campaign is not. Unpaid soldiers lose heart, and unfed soldiers desert.</p>
      </details>
      <details>
        <summary>Troops</summary>
        <div class="tblwrap"><table>
          <thead><tr><th>Troop</th><th>Attack</th><th>Defence</th><th>Missile</th><th>Charge</th><th>Arms needed</th><th>Pay</th><th>Notes</th></tr></thead>
          <tbody>{troops.map(([k, t]) => <tr key={k}><td>{t.name}</td><td>{t.cf}</td><td>{t.df}</td><td>{t.mis || ''}</td><td>{t.chg ? `+${t.chg}%` : ''}</td><td>{Object.keys(t.gear).join(', ') || 'none'}</td><td>{t.pay}</td><td>{[t.braced ? 'braced against charges' : '', t.mounted ? 'mounted' : '', t.needs ? `needs a ${GUILDS[t.needs]?.name}` : ''].filter(Boolean).join('; ')}</td></tr>)}</tbody>
        </table></div>
        <p class="muted small">Each level of training adds 1.2 to attack. The peoples differ: {Object.values(RACES).filter(r => r.blurb).map(r => `${r.name}: ${r.blurb}`).join(' ')}</p>
      </details>
      <details>
        <summary>Terrain</summary>
        <div class="tblwrap"><table>
          <thead><tr><th>Terrain</th><th>Movement cost</th><th>Defender’s bonus</th></tr></thead>
          <tbody>{Object.values(TERRAIN).filter(t => t.cost < 100).map(t => <tr key={t.name}><td>{t.name}</td><td>{t.cost}</td><td>{t.def ? `${t.def}%` : ''}</td></tr>)}</tbody>
        </table></div>
        <p class="muted small">Diagonal steps cost 40% more, a river adds 2, winter adds a quarter. A road between two provinces costs 3.</p>
      </details>
      <details>
        <summary>Guilds</summary>
        <div class="tblwrap"><table>
          <thead><tr><th>Guild</th><th>Teaches</th><th>Effect</th></tr></thead>
          <tbody>{Object.values(GUILDS).map(x => <tr key={x.name}><td>{x.name}</td><td>{x.teaches.map(t => STATNAME[t]).join(', ')}</td><td>{x.desc}</td></tr>)}</tbody>
        </table></div>
      </details>
      <details>
        <summary>Spells and prayers</summary>
        <div class="tblwrap"><table>
          <thead><tr><th>Name</th><th>School</th><th>Level</th><th>Cost</th><th>Cast</th><th>Effect</th></tr></thead>
          <tbody>{Object.values(SPELLS).map(s => <tr key={s.name}><td>{s.name}</td><td>{s.school === 'arcana' ? 'Arcana' : 'Faith'}</td><td>{s.lvl}</td><td>{s.cost}</td><td>{s.kind === 'battle' ? 'in battle' : 'by order'}</td><td>{s.desc}</td></tr>)}</tbody>
        </table></div>
      </details>
      <details>
        <summary>Items</summary>
        <div class="tblwrap"><table>
          <thead><tr><th>Item</th><th>Worn as</th><th>Gives</th></tr></thead>
          <tbody>{Object.values(ITEMS).map(i => <tr key={i.name}><td>{i.name}</td><td>{i.slot}</td><td>{i.desc || mods(i.mods)}</td></tr>)}</tbody>
        </table></div>
      </details>
      {(['basic', 'act', 'mil', 'move', 'prod'] as const).map(ph => (
        <details key={ph}>
          <summary>Orders: {PHASE_NAME[ph].toLowerCase()}</summary>
          {SPEC_LIST.filter(s => s.phase === ph).map(s => <p key={s.code}><b>{s.code} · {s.name}.</b> <span class="muted">Given by {s.sponsor === 'char' ? 'a character' : s.sponsor === 'pos' ? 'the house' : s.sponsor === 'loc' ? 'a holding' : s.sponsor === 'field' ? 'a force in the field' : 'a force or holding'}{s.acts ? ', one action' : ''}.</span> {s.help}</p>)}
        </details>
      ))}
    </div>
  );
}
