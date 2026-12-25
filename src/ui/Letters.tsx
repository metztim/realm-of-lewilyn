import { useEffect, useState } from 'preact/hooks';
import { FACTIONS, type Game } from '../engine';
import type { Letter, SeatInfo } from '../net/protocol';
import { glassOf } from './art';
import { Btn, Pill, useUI } from './ctx';
import { api, seatLink } from './remote';
import { CalendarAsk, ReturnLink } from './Guide';
import { fmtWhen } from './store';

/** How a desk stands this month, as the other houses see it. */
export function DeskPill(p: { s: SeatInfo; running: boolean }) {
  const s = p.s;
  if (!p.running) return <Pill>Waiting</Pill>;
  if (!s.alive) return <Pill tone="bad">Fallen</Pill>;
  if (s.sealed) return <Pill tone="good">Sealed</Pill>;
  if (s.missed >= 3) return <Pill tone="gold" title="This desk has been silent for three months or more. Its steward writes the orders until the player returns.">Away, steward rules</Pill>;
  if (s.missed > 0) return <Pill title="Months in a row without orders">{`Silent ${s.missed} mo.`}</Pill>;
  return <Pill>Writing</Pill>;
}

function who(g: Game, l: Letter, me: number): string {
  const from = l.from === me ? 'You' : g.pos[l.from]?.name || 'A house';
  const to = l.scope === 'all' ? 'all the Realm' : l.scope === 'faction' ? `the ${FACTIONS[g.pos[l.from]?.faction || 0]?.name.slice(4) || 'faction'}` : l.to.map(p => (p === me ? 'you' : g.pos[p]?.name || 'a house')).join(', ');
  return `${from} to ${to}`;
}

/** Twice to be sure: the first press arms the button, the second does the thing. */
export function Twice(p: { label: string; sure: string; onDo: () => void; kind?: 'danger' | 'quiet'; big?: boolean }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 5000); return () => clearTimeout(t); }, [armed]);
  return armed ? <Btn small={!p.big} kind="danger" onClick={() => { setArmed(false); p.onDo(); }}>{p.sure}</Btn> : <Btn small={!p.big} kind="quiet" onClick={() => setArmed(true)}>{p.label}</Btn>;
}

export function LettersTab() {
  const ui = useUI(), { g, P } = ui, net = ui.net!;
  const info = net.info, me = P.id;
  const mine = info.seats.find(s => s.pos === me);
  const others = info.seats.filter(s => s.pos !== me);
  const [to, setTo] = useState<string>(others.length ? String(others[0].pos) : 'faction');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [fresh, setFresh] = useState<{ who: string; link: string } | null>(null);
  useEffect(() => { net.markRead(); }, [net.mail.length]);

  const send = async () => {
    if (!text.trim() || busy) return;
    setBusy(true); setErr('');
    try {
      if (to === 'all' || to === 'faction') await net.send(to, [], text);
      else await net.send('house', [+to], text);
      setText('');
    } catch (e: any) { setErr(e?.message || 'The letter could not be sent.'); }
    setBusy(false);
  };
  const run = (fn: () => Promise<void>) => async () => { setErr(''); try { await fn(); } catch (e: any) { setErr(e?.message || 'That could not be done.'); } };
  const mates = others.filter(s => s.faction === P.faction).length;
  const letters = net.mail.slice().sort((a, b) => b.id - a.id);

  return (
    <div class="tabbody">
      <h3>The desks</h3>
      <p class="muted">
        {info.paused ? 'The host has stopped the clock. No courier rides until it is started again.'
          : info.cadenceH > 0 ? `The courier rides ${fmtWhen(info.nextAt)} and waits for no house: whatever lies on a desk then is carried out.${info.early ? ' If every desk has sealed, it leaves at once.' : ''}`
          : 'The courier rides as soon as every desk has sealed.'}
      </p>
      <div class="tblwrap"><table>
        <thead><tr><th>House</th><th>Faction</th><th>At the desk</th><th>This month</th>{mine?.host && <th />}</tr></thead>
        <tbody>{info.seats.map(s => (
          <tr key={s.pos} class={s.pos === me ? 'me' : ''}>
            <td>{s.house}</td>
            <td><span class="dot" style={{ background: glassOf(s.faction) }} /> {FACTIONS[s.faction].short}</td>
            <td>{s.player}{s.host ? ' (host)' : ''}{s.aide ? <span class="muted small" title="This player has brought an assistant to the desk. It sees what the desk sees and no more."> with an assistant</span> : ''}</td>
            <td><DeskPill s={s} running /></td>
            {mine?.host && <td>{s.pos !== me && <span class="actions wrap"><Twice label="New link" sure="Issue it: the old link stops working" onDo={run(async () => { const j = await api.rekey(net.seat, s.pos); setFresh({ who: s.player, link: seatLink({ server: net.seat.server, id: j.id, token: j.token }) }); })} /><Twice label="Remove" sure="Give the house to its stewards" onDo={run(() => net.host('remove', s.pos))} /></span>}</td>}
          </tr>))}</tbody>
      </table></div>
      {fresh && <div class="note"><p>A new return link for {fresh.who}. Send it to them yourself; the old one no longer works.</p><div class="row"><input type="text" readOnly value={fresh.link} onFocus={e => (e.target as HTMLInputElement).select()} /><Btn small kind="quiet" onClick={() => setFresh(null)}>Done</Btn></div></div>}
      <p class="muted small">{info.open.length} other {info.open.length === 1 ? 'house is' : 'houses are'} run by stewards. A newcomer can take one over at any time: give them the server’s address and the chronicle’s code, <b>{info.id}</b>{info.locked ? ', and the word' : ''}.</p>

      <h3>Write a letter</h3>
      <div class="row">
        <span class="lbl">To</span>
        <select value={to} onChange={e => setTo((e.target as HTMLSelectElement).value)}>
          {others.map(s => <option key={s.pos} value={s.pos}>{s.house} ({s.player}, {FACTIONS[s.faction].short})</option>)}
          <option value="faction">Your faction, the {FACTIONS[P.faction].name.slice(4)} ({mates} other {mates === 1 ? 'desk' : 'desks'})</option>
          <option value="all">Everyone: a proclamation</option>
        </select>
      </div>
      <textarea rows={4} maxLength={4000} value={text} placeholder="Letters arrive at once. Only houses with a player at the desk can read them." onInput={e => setText((e.target as HTMLTextAreaElement).value)} />
      <div class="actions"><Btn kind="primary" disabled={!text.trim() || busy || (to === 'faction' && mates === 0)} onClick={send}>Send the letter</Btn>{err && <span class="warn">{err}</span>}</div>

      <h3>Letters</h3>
      {letters.length === 0 && <p class="muted">No letter has been written yet.</p>}
      {letters.map(l => (
        <div key={l.id} class={`card letter ${l.from === me ? 'mine' : ''}`}>
          <div class="letter-head"><b>{who(g, l, me)}</b><span class="muted small">turn {l.turn} · {fmtWhen(l.at)}</span></div>
          <p class="letter-text">{l.text}</p>
          {l.from !== me && g.pos[l.from]?.kind === 'player' && <Btn small kind="quiet" onClick={() => setTo(String(l.from))}>Answer</Btn>}
        </div>))}

      <h3>Your seat</h3>
      <label class="check"><input type="checkbox" checked={net.regent} onChange={e => net.setRegent((e.target as HTMLInputElement).checked)} /><span>If I write nothing in a month, let my steward write the orders. <span class="muted">Without this, an empty desk means the house holds its ground. After three silent months the steward takes over anyway, until you write again.</span></span></label>
      <div class="row">
        <span class="lbl">Candle</span>
        <select value={g.budgetMin || 0} onChange={e => { const v = +(e.target as HTMLSelectElement).value; ui.act(g => { g.budgetMin = v; }); }}>
          <option value="0">No limit on desk time</option>
          {[15, 20, 30, 45, 60, 90].map(m => <option key={m} value={m}>{m} minutes a turn</option>)}
        </select>
      </div>
      <ReturnLink seat={net.seat} onErr={setErr} />
      <p class="muted small">The link is your seat. Open it in any browser, on any device, to sit down there. Anyone who has it can write your orders, so keep it to yourself. If you lose it, ask the host for a new one.</p>
      <CalendarAsk info={info} server={net.seat.server} />
      <div class="actions">
        <Twice label="Leave this chronicle" sure="Leave for good: stewards take the house" onDo={run(net.leave)} />
      </div>

      <h3>Your assistant</h3>
      <p>{ui.role.line}</p>
      <div class="actions"><Btn small onClick={() => ui.ask('assistant')}>{ui.link.seated ? 'The key to this desk' : 'Bring an assistant to the table'}</Btn></div>

      {mine?.host && (
        <>
          <h3>The host’s keys</h3>
          <div class="actions wrap">
            <Twice label="Send the courier now" sure="Turn the month now, for everyone" onDo={run(() => net.host('ride'))} />
            {info.paused ? <Btn small onClick={run(() => net.host('resume'))}>Start the clock</Btn> : <Btn small kind="quiet" onClick={run(() => net.host('pause'))}>Stop the clock</Btn>}
            {info.cadenceH > 0 && !info.paused && <Btn small kind="quiet" onClick={run(() => net.host('delay'))}>Give everyone another day</Btn>}
          </div>
        </>
      )}
    </div>
  );
}
