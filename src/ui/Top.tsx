import { useEffect, useRef, useState } from 'preact/hooks';
import { dateStr, fmt, month } from '../engine';
import { Btn, useUI } from './ctx';
import { Charge, Shield } from './art';
import { Face, StrangerFace } from './paint';
import { Icon } from './Act';
import { useGist } from './Outlook';
import { fmtDur, fmtWhen, turnLine } from './store';
import { ModeSwitch } from './theme';

// The beam across the top of the table: the arms of the house, the turning year, the purse, when the courier rides, who
// sits beside the player, and the seal. Whatever else the bar once held is a click away under the last sign.

/** The colours of the twelve months, from the frost through the green to the leaf-fall. */
const TINT = ['#c3d3dd', '#a9c0b0', '#9fc07a', '#84b155', '#a6b94a', '#e3bf45', '#eeb23a', '#df9336', '#cb6f2f', '#a65b33', '#8a8f97', '#a8bccb'];
/** The year as a wheel under a brass pin. It turns by one month at a time. */
export function YearWheel(p: { m: number; size?: number }) {
  const s = p.size ?? 38, at = (a: number, r: number) => `${(20 + Math.sin(a * Math.PI / 180) * r).toFixed(2)},${(20 - Math.cos(a * Math.PI / 180) * r).toFixed(2)}`;
  return (
    <svg class="yearwheel" width={s} height={s} viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="19" fill="#2a1a0e" stroke="#c9973f" stroke-width="1.6" />
      <g class="yw-in" style={`transform:rotate(${-p.m * 30}deg)`}>{TINT.map((c, i) => <path key={i} d={`M${at(i * 30 - 14, 10)} L${at(i * 30 - 14.4, 17)} A17,17 0 0 1 ${at(i * 30 + 14.4, 17)} L${at(i * 30 + 14, 10)} A10,10 0 0 0 ${at(i * 30 - 14, 10)} Z`} fill={c} opacity={i === p.m ? 1 : 0.42} />)}</g>
      <circle cx="20" cy="20" r="7.4" fill={p.m >= 10 || p.m === 0 ? '#dfe8ee' : '#f3c552'} stroke="#8d5f22" stroke-width="1" />
      <path d="M20,11.5 L23.4,1.6 H16.600 Z" fill="#fff0c4" stroke="#6b4314" stroke-width=".8" stroke-linejoin="round" />
    </svg>
  );
}

function Purse() {
  const ui = useUI(), { g, P } = ui, gist = useGist(), d = gist.next - P.crowns;
  return (
    <button type="button" class="top-item purse" onClick={() => ui.setTab('council')} title={g.over ? 'The treasury' : gist.first || `${fmt(gist.next)} crowns when the month ends, as your orders stand`}>
      <i class="crownpiece" /><b class="t">{fmt(P.crowns)}</b>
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
      <Icon name={g.sealed ? 'check' : 'horse'} flat size={17} /><b class="t">{left > 0 ? fmtDur(left) : 'waiting'}</b>
    </span>
  );
}

/** The place beside the player: a council, a squire, the fellows, or a bard. An assistant can take it, and then speaks in the chat. */
function Seat() {
  const ui = useUI(), { g, net, link, role, mate } = ui, c = g.chars[mate.who];
  if (!net) return null;
  const lively = link.heard && Date.now() - link.heard < 20 * 60000, hears = (link.table.ear || 0) > Date.now();
  return (
      <button type="button" class={`seatchip ${link.seated ? 'taken' : ''} ${lively ? 'lively' : ''} ${hears ? 'hears' : ''}`} onClick={() => ui.ask('assistant')} title={link.seated ? (lively ? `Your assistant is at the table. ${role.line}` : `Your assistant has a key. Say “${role.call}” to it.`) : `Play with an assistant such as Claude beside the game. ${role.line}`}>{c ? <Face c={c} g={g} size={28} /> : mate.guest ? <StrangerFace {...mate.guest} size={28} /> : <Icon name="bell" flat size={16} />}<span>{role.bell}</span></button>
  );
}

function More(p: { onRound: () => void; shown: boolean; timed: boolean; onClose: () => void; minutes: number }) {
  const { g, P, ask } = useUI(), [open, setOpen] = useState(false), ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const off = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); }; window.addEventListener('pointerdown', off); return () => window.removeEventListener('pointerdown', off); }, [open]);
  return (
    <div class="more" ref={ref}>
      <button type="button" class="iconbtn" aria-label="More" aria-expanded={open} title="More" onClick={() => setOpen(!open)}><span class="dots3"><i /><i /><i /></span></button>
      {open && (
        <div class="menu3">
          <span class="menu3-t">{turnLine(g.turn, g.maxTurns)} · renown {P.renown} · {p.minutes} min at the desk</span>
          <ModeSwitch />
          <button type="button" onClick={() => { setOpen(false); p.onRound(); }}>{p.shown ? 'Show me round' : 'I know my way about'}</button>
          {p.timed && <button type="button" onClick={() => { setOpen(false); ask('courier'); }}>When the courier rides</button>}
          <button type="button" onClick={p.onClose}>All chronicles</button>
        </div>
      )}
    </div>
  );
}

export function TopBar(p: { now: number; timed: boolean; /** They have been shown round already. */ shown: boolean; onRound: () => void; onClose: () => void }) {
  const ui = useUI(), { g, P, net } = ui, news = net?.unread || 0, [name, year] = dateStr(g).split(', ');
  return (
    <header class="top beam noprint">
      <button type="button" class="top-item house" onClick={() => ui.open({ k: 'house' })} title={`${P.name}: votes, gifts, captives, contests`}><Shield name={P.name} faction={P.faction} size={46} /><b class="t">{P.name}</b></button>
      <span class="top-item date" title={`${name}, ${year}`}><YearWheel m={month(g)} /><span><b class="t">{name}</b><i class="t">{year}</i></span></span>
      <Purse />
      <span class="grow" />
      <Courier now={p.now} />
      <Seat />
      <button type="button" class={`iconbtn t-books ${ui.tab ? 'on' : ''}`} aria-label="The books of the house" title="The books: council in full, reports, orders, the realm, heralds, letters, almanac" onClick={() => ui.setTab(ui.tab ? null : 'report')}><Icon name="book" flat size={19} />{news > 0 && <i class="ag-n">{news}</i>}</button>
      <More onRound={p.onRound} shown={p.shown} timed={p.timed} onClose={p.onClose} minutes={Math.floor((g.spent[g.turn] || 0) / 60)} />
      {!g.over && (!net || P.alive) && <button type="button" class={`waxseal ${g.sealed ? 'pressed' : ''}`} title={g.sealed ? 'The month is sealed' : 'Look over the month and seal it'} onClick={() => ui.turnTo('seal')}><i class="wax"><Charge name={P.name} faction={P.faction} /></i><b>{g.sealed ? 'Sealed' : 'Seal'}</b></button>}
    </header>
  );
}
