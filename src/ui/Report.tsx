import { useEffect, useRef, useState } from 'preact/hooks';
import { verdictFor, type Entry, type Report } from '../engine';
import { Btn, Linked, useUI } from './ctx';
import { printPacket } from './Packet';
import { fightsIn } from './Battle';

function EntryView(p: { e: Entry; watch?: () => void }) {
  const e = p.e;
  if (e.k === 'h') return <h4 class={p.watch ? 'with-btn' : ''}><span><Linked t={e.t} /></span>{p.watch && <Btn small kind="seal" onClick={p.watch}>Watch the battle</Btn>}</h4>;
  if (e.k === 'p') return <p class={e.tone || ''}><Linked t={e.t} /></p>;
  return (
    <div class="tblwrap">
      <table>
        <thead><tr>{e.head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{e.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{typeof c === 'number' ? c.toLocaleString('en-US') : <Linked t={String(c)} />}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function ReportTab() {
  const ui = useUI(), { g, P } = ui;
  const [at, setAt] = useState(ui.P.reports.length - 1);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { setAt(ui.P.reports.length - 1); }, [ui.P.reports.length]);
  const r: Report | undefined = ui.P.reports[Math.min(at, ui.P.reports.length - 1)];
  useEffect(() => { body.current?.scrollTo(0, 0); }, [at]);
  if (!r) return <div class="tabbody"><p class="muted">No report has arrived yet.</p></div>;
  const repAt = Math.min(at, ui.P.reports.length - 1), fights = fightsIn(r);
  const words = r.sections.reduce((s, x) => s + x.entries.reduce((n, e) => n + (e.k === 'tbl' ? e.rows.length * 6 : e.t.split(' ').length), 0), 0);
  return (
    <div class="tabbody report" ref={body}>
      <div class="report-bar noprint">
        <Btn small kind="quiet" disabled={at <= 0} onClick={() => setAt(at - 1)}>Earlier</Btn>
        <select value={at} onChange={e => setAt(+(e.target as HTMLSelectElement).value)}>
          {ui.P.reports.map((x, i) => <option key={i} value={i}>{x.briefing ? 'Briefing' : x.turn === 0 ? 'The opening' : `Turn ${x.turn}`} · {x.date}</option>)}
        </select>
        <Btn small kind="quiet" disabled={at >= ui.P.reports.length - 1} onClick={() => setAt(at + 1)}>Later</Btn>
        <span class="grow" />
        <Btn small kind="seal" onClick={() => ui.tour(repAt)} title="Walk through this month in pictures, one stop at a time">In pictures</Btn>
        {!!r.events?.length && <Btn small onClick={() => ui.play(r.events!)} title="Watch this month’s marches and battles on the map">Play the month</Btn>}
        <Btn small kind="quiet" onClick={() => window.print()} title="Print this report or save it as a PDF">Print</Btn>
        <Btn small kind="quiet" onClick={printPacket} title="Print the turn on paper: your map, your forces, what you have seen, and an order sheet to plan on">Turn packet</Btn>
      </div>
      <article class="paper">
        <header>
          <div class="kicker">{r.briefing ? 'A briefing for the new head of the house' : r.turn === 0 ? (g.world ? 'The founding of the house' : 'The opening of the chronicle') : `Turn report ${r.turn}`}</div>
          <h2>{P.name}</h2>
          <div class="dateline">{r.date} · about {Math.max(1, Math.round(words / 220))} min to read</div>
        </header>
        <nav class="toc noprint">{r.sections.map(s => <a key={s.id} href="#" onClick={e => { e.preventDefault(); document.getElementById('sec-' + s.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>{s.title}</a>)}</nav>
        {g.over && at === ui.P.reports.length - 1 && <p class="verdict">{verdictFor(g, ui.P)}</p>}
        {r.sections.map((s, si) => (
          <section key={s.id} id={'sec-' + s.id}>
            <h3>{s.title}</h3>
            {s.entries.map((e, i) => { const k = fights.findIndex(f => f.sec === si && f.at === i); return <EntryView key={i} e={e} watch={k >= 0 ? () => ui.open({ k: 'battle', rep: repAt, i: k }) : undefined} />; })}
          </section>
        ))}
      </article>
    </div>
  );
}
