import { CATS, contestScore, contestUnit, contestWhat, coord, fmt, inReach, monthName, regionsSeen, type Contest, type Entry } from '../engine';
import { Btn, Linked, Pill, useUI } from './ctx';
import { Shield } from './art';

const KIND: Record<Contest['kind'], string> = { hunt: 'Hunt', crusade: 'Crusade', fair: 'Fair', tourney: 'Tourney', wager: 'Wager' };

function ContestCard(p: { c: Contest }) {
  const ui = useUI(), { g, P } = ui, c = p.c;
  const mine = P.id in c.entrants, written = P.orders.find(o => o.code === 'B19' && +o.p.contest === c.id);
  const open = !c.done && g.turn <= c.close, near = inReach(g, c, P.id);
  const board = Object.keys(c.entrants).map(Number).map(id => ({ id, n: contestScore(g, c, id) })).sort((a, b) => b.n - a.n);
  const pledge = () => ui.act(() => { P.orders.push({ uid: P.orders.reduce((m, o) => Math.max(m, o.uid), 0) + 1, code: 'B19', who: P.id, p: { contest: c.id } }); });
  const unpledge = () => ui.act(() => { P.orders = P.orders.filter(o => o !== written); });
  return (
    <div class={`card contest ${c.done ? 'done' : ''}`}>
      <div class="card-head">
        <div><b>{c.name}</b> <Pill tone="gold">{KIND[c.kind]}</Pill> {c.r <= 0 && <Pill>World-wide</Pill>} {mine && <Pill tone="good">Pledged</Pill>}</div>
        {!c.done && !mine && open && near && !ui.locked && (written ? <Btn small onClick={unpledge}>Withdraw the pledge</Btn> : <Btn small kind="primary" disabled={P.crowns < c.fee} title={P.crowns < c.fee ? 'Your treasury cannot pay the fee' : 'Writes order B19 for this month'} onClick={pledge}>Pledge, {fmt(c.fee)} crowns</Btn>)}
      </div>
      {c.done
        ? <p><Linked t={c.done.text} /></p>
        : <>
          <p>{contestWhat(c)}</p>
          <div class="facts">
            <span><i>Where</i> {c.where} (<Linked t={coord(c.x, c.y)} />){c.r > 0 ? `, open to houses with a banner within ${c.r} provinces` : ''}</span>
            <span><i>Purse</i> {fmt(c.purse)} crowns, shared 60, 25, and 15 in a hundred among the first three{c.relic ? `, and ${c.relic === '?' ? 'a relic your clerks cannot name' : 'a relic'} for the victor` : ''}</span>
            <span><i>Pledging</i> {open ? `until the end of ${monthName(g, c.close)}` : 'closed'} · <i>Ends</i> with {monthName(g, c.end)}{c.end - g.turn >= 0 ? `, ${c.end - g.turn + 1} month${c.end - g.turn === 0 ? '' : 's'} from now` : ''}</span>
            {c.by > 0 && <span><i>Called by</i> {g.pos[c.by]?.name}</span>}
          </div>
          {written && <p class="muted small">Your pledge is written and leaves with the courier. From then on, what your house does is counted.</p>}
          {!mine && !written && open && !near && <p class="muted small">Your house has no banner near enough to pledge.</p>}
          {board.length > 0 && (
            <div class="tblwrap"><table>
              <thead><tr><th>Pledged house</th><th>{c.kind === 'tourney' ? 'Standing' : contestUnit(c)}</th></tr></thead>
              <tbody>{board.map(b => <tr key={b.id} class={b.id === P.id ? 'me' : ''}><td><Shield name={g.pos[b.id].name} faction={g.pos[b.id].faction} size={14} /> {g.pos[b.id].name}</td><td>{c.kind === 'tourney' ? 'fights when the lists open' : fmt(b.n)}</td></tr>)}</tbody>
            </table></div>)}
          {board.length === 0 && <p class="muted small">No house has pledged yet.</p>}
        </>}
    </div>
  );
}

function EntryView(p: { e: Entry }) {
  const e = p.e;
  if (e.k === 'h') return <h4><Linked t={e.t} /></h4>;
  if (e.k === 'p') return <p><Linked t={e.t} /></p>;
  return <div class="tblwrap"><table><thead><tr>{e.head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead><tbody>{e.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{typeof c === 'number' ? fmt(c) : String(c)}</td>)}</tr>)}</tbody></table></div>;
}

/** The heralds: contests to pledge to, the year's reckoning, and the annals of the world. */
export function HeraldsTab() {
  const ui = useUI(), { g, P } = ui;
  const all = (g.contests || []).filter(c => P.id in c.entrants || c.by === P.id || inReach(g, c, P.id)), live = all.filter(c => !c.done), done = all.filter(c => c.done).sort((a, b) => b.done!.turn - a.done!.turn).slice(0, 6);
  const last = [...P.reports].reverse().find(r => r.sections.some(s => s.id === 'reckoning'));
  const annals = [...(g.world?.annals || [])].reverse();
  return (
    <div class="tabbody heralds">
      <h3>Contests</h3>
      <p class="muted">A contest is a game inside the game: it opens, runs a few months, and ends with a victor. Nobody has to pledge. A house that does pays the fee into the purse and is counted from that month on.</p>
      {live.map(c => <ContestCard key={c.id} c={c} />)}
      {live.length === 0 && <p class="muted">The heralds have proclaimed nothing your house has heard of. They call a new contest every few months.</p>}
      {!ui.locked && <p><Btn small onClick={() => ui.compose(P.id, 'B20')}>Proclaim a contest of your own</Btn></p>}
      {done.length > 0 && <><h3>Lately ended</h3>{done.map(c => <ContestCard key={c.id} c={c} />)}</>}
      {g.world && (
        <>
          <h3>The year so far</h3>
          <p class="muted">A living world has no last turn and no winner. At the end of each year the heralds count every house in four ways and write the year into the annals. The first house in each reckoning gains 10 renown.</p>
          <div class="tblwrap"><table>
            <thead><tr><th>Reckoning</th><th>Your house</th></tr></thead>
            <tbody>
              {CATS.map(c => <tr key={c.id}><td>{c.name}</td><td>{fmt(c.of(g, P))} {c.unit}</td></tr>)}
              <tr><td>Travels</td><td>{regionsSeen(P)} of {g.world.regions.length} regions walked</td></tr>
            </tbody>
          </table></div>
          {last && <><h3>The last reckoning</h3>{last.sections.find(s => s.id === 'reckoning')!.entries.map((e, i) => <EntryView key={i} e={e} />)}</>}
          <h3>The annals</h3>
          {annals.filter(a => a.lines.length).map((a, i) => (
            <details key={i} open={i === 0}>
              <summary>{a.turn ? `The year ${a.year}` : 'This year, so far'}</summary>
              {a.lines.map((l, j) => <p key={j}><Linked t={l} /></p>)}
            </details>))}
          {!annals.some(a => a.lines.length) && <p class="muted">Nothing has been written yet.</p>}
        </>)}
    </div>
  );
}
