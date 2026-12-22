import { useEffect, useRef, useState } from 'preact/hooks';
import { dateStr, fmt } from '../engine';
import { Btn, useUI } from './ctx';
import { Shield } from './art';
import { Icon } from './Act';
import { AssistantLink } from './Guide';
import { useGist } from './Outlook';
import { fmtDur, fmtWhen, turnLine } from './store';
import { ModeSwitch } from './theme';

// The bar across the top: the house, the month, the purse, when the courier rides, who sits at the table, and the seal.
// Whatever else the bar once held is a click away under the last sign.

function Purse() {
  const ui = useUI(), { g, P } = ui, gist = useGist(), d = gist.next - P.crowns;
  return (
    <button type="button" class="top-item purse" onClick={() => ui.setTab('council')} title={g.over ? 'The treasury' : gist.first || `${fmt(gist.next)} crowns when the month ends, as your orders stand`}>
      <Icon name="coin" flat size={16} /><b class="t">{fmt(P.crowns)}</b>
      {!g.over && d !== 0 && <span class={`t trend ${d > 0 ? 'up' : 'dn'}`}>{d > 0 ? '+' : '−'}{fmt(Math.abs(d))}</span>}
      {!g.over && gist.trouble > 0 && <span class="mark bad" />}
    </button>
  );
}

function Courier(p: { now: number }) {
  const ui = useUI(), { g, P, net } = ui, timed = g.cadenceH > 0, left = g.nextAt - p.now;
  if (g.over) return <b class="t">The chronicle is closed</b>;
  if (net?.stale) return <Btn small onClick={() => location.reload()}>Reload: the game is improved</Btn>;
  if (net?.offline) return <b class="t warn" title="Your orders are kept on this desk and are sent as soon as the server answers.">No word from the server</b>;
  if (net?.info.paused) return <b class="t">The clock is stopped</b>;
  const desks = net ? net.info.seats.filter(s => s.alive) : [], sealed = desks.filter(s => s.sealed).length, tally = net && desks.length > 1 ? `${sealed} of ${desks.length} sealed. ` : '';
  if (!timed) return desks.length > 1 ? <span class="t muted" title="The courier rides when every desk has sealed.">{sealed}/{desks.length} sealed</span> : null;
  return (
    <span class={`due ${g.sealed || !P.alive ? 'done' : left < 3 * 3600000 ? 'late' : left < 24 * 3600000 ? 'soon' : ''}`} title={`${tally}The courier rides ${fmtWhen(g.nextAt)}. Whatever lies on your desk then is carried out.`}>
      <Icon name={g.sealed ? 'check' : 'horse'} flat size={16} /><b class="t">{left > 0 ? fmtDur(left) : 'waiting'}</b>
    </span>
  );
}

/** The assistant's place at the table: empty, or taken. */
function Seat() {
  const ui = useUI(), { net, link } = ui, [open, setOpen] = useState(false), [err, setErr] = useState('');
  if (!net) return null;
  const lively = link.heard && Date.now() - link.heard < 20 * 60000;
  return (
    <>
      <button type="button" class={`seatchip ${link.seated ? 'taken' : ''} ${lively ? 'lively' : ''}`} onClick={() => setOpen(true)} title={link.seated ? (lively ? 'Your assistant is at the table' : 'Your assistant has a key. Say “Let’s play the month” to it.') : 'Play with an assistant such as Claude beside the game'}><Icon name="talk" flat size={15} /><span>{link.seated ? 'Assistant' : 'Seat an assistant'}</span></button>
      {open && <div class="veil over noprint" onClick={() => setOpen(false)}><div class="dialog wide" onClick={e => e.stopPropagation()}><AssistantLink seat={net.seat} onErr={setErr} />{err && <p class="warn">{err}</p>}<div class="actions"><Btn kind="primary" onClick={() => setOpen(false)}>Back to the game</Btn></div></div></div>}
    </>
  );
}

function More(p: { onGuide: () => void; onClose: () => void; minutes: number }) {
  const { g, P } = useUI(), [open, setOpen] = useState(false), ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const off = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); }; window.addEventListener('pointerdown', off); return () => window.removeEventListener('pointerdown', off); }, [open]);
  return (
    <div class="more" ref={ref}>
      <button type="button" class="iconbtn" aria-label="More" aria-expanded={open} title="More" onClick={() => setOpen(!open)}><span class="dots3"><i /><i /><i /></span></button>
      {open && (
        <div class="menu3">
          <span class="menu3-t">{turnLine(g.turn, g.maxTurns)} · renown {P.renown} · {p.minutes} min at the desk</span>
          <ModeSwitch />
          <button type="button" onClick={() => { setOpen(false); p.onGuide(); }}>How a turn works</button>
          <button type="button" onClick={p.onClose}>All chronicles</button>
        </div>
      )}
    </div>
  );
}

export function TopBar(p: { now: number; onGuide: () => void; onClose: () => void }) {
  const ui = useUI(), { g, P, net } = ui, news = net?.unread || 0, [month, year] = dateStr(g).split(', ');
  return (
    <header class="top lean noprint">
      <button type="button" class="top-item house" onClick={() => ui.open({ k: 'house' })} title={`${P.name}: votes, gifts, captives, contests`}><Shield name={P.name} faction={P.faction} size={26} /><b class="t">{P.name}</b></button>
      <span class="top-item date"><b class="t">{month}</b><span class="t muted">{year}</span></span>
      <Purse />
      <span class="grow" />
      <span class="top-item"><Courier now={p.now} /></span>
      <Seat />
      <button type="button" class={`iconbtn ${ui.tab ? 'on' : ''}`} aria-label="The books of the house" title="The books: council in full, reports, orders, the realm, heralds, letters, almanac" onClick={() => ui.setTab(ui.tab ? null : 'report')}><Icon name="book" flat size={18} />{news > 0 && <i class="ag-n">{news}</i>}</button>
      {!g.over && (!net || P.alive) && <Btn kind={g.sealed ? undefined : 'seal'} onClick={() => ui.turnTo('seal')}>{g.sealed ? 'Sealed' : 'Seal'}</Btn>}
      <More onGuide={p.onGuide} onClose={p.onClose} minutes={Math.floor((g.spent[g.turn] || 0) / 60)} />
    </header>
  );
}
