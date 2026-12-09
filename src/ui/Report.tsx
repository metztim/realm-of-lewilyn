import { useEffect, useRef, useState } from 'preact/hooks';
import type { Entry, Report } from '../engine';
import { Btn, Linked, useUI } from './ctx';

function EntryView(p: { e: Entry }) {
  const e = p.e;
  if (e.k === 'h') return <h4><Linked t={e.t} /></h4>;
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
  const [at, setAt] = useState(g.reports.length - 1);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { setAt(g.reports.length - 1); }, [g.reports.length]);
  const r: Report | undefined = g.reports[Math.min(at, g.reports.length - 1)];
  useEffect(() => { body.current?.scrollTo(0, 0); }, [at]);
  if (!r) return <div class="tabbody"><p class="muted">No report has arrived yet.</p></div>;
  const words = r.sections.reduce((s, x) => s + x.entries.reduce((n, e) => n + (e.k === 'tbl' ? e.rows.length * 6 : e.t.split(' ').length), 0), 0);
  return (
    <div class="tabbody report" ref={body}>
      <div class="report-bar noprint">
        <Btn small kind="quiet" disabled={at <= 0} onClick={() => setAt(at - 1)}>Earlier</Btn>
        <select value={at} onChange={e => setAt(+(e.target as HTMLSelectElement).value)}>
          {g.reports.map((x, i) => <option key={i} value={i}>{x.turn === 0 ? 'The opening' : `Turn ${x.turn}`} · {x.date}</option>)}
        </select>
        <Btn small kind="quiet" disabled={at >= g.reports.length - 1} onClick={() => setAt(at + 1)}>Later</Btn>
        <span class="grow" />
        <Btn small kind="quiet" onClick={() => window.print()} title="Print this report or save it as a PDF">Print</Btn>
      </div>
      <article class="paper">
        <header>
          <div class="kicker">{r.turn === 0 ? 'The opening of the chronicle' : `Turn report ${r.turn}`}</div>
          <h2>{P.name}</h2>
          <div class="dateline">{r.date} · about {Math.max(1, Math.round(words / 220))} min to read</div>
        </header>
        <nav class="toc noprint">{r.sections.map(s => <a key={s.id} href="#" onClick={e => { e.preventDefault(); document.getElementById('sec-' + s.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>{s.title}</a>)}</nav>
        {g.over && at === g.reports.length - 1 && <p class="verdict">{g.over.text}</p>}
        {r.sections.map(s => (
          <section key={s.id} id={'sec-' + s.id}>
            <h3>{s.title}</h3>
            {s.entries.map((e, i) => <EntryView key={i} e={e} />)}
          </section>
        ))}
      </article>
    </div>
  );
}
