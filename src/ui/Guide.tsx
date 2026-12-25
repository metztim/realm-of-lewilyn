import { useEffect, useState } from 'preact/hooks';
import type { GameInfo } from '../net/protocol';
import { Btn, useUI } from './ctx';
import { Icon } from './Act';
import { Likeness, Room, StrangerLikeness } from './paint';
import { ART } from './pictures';
import { api, assistantLink, saved, seatLink, type SeatRef } from './remote';
import { fmtDur, fmtWhen } from './store';

// What stands beside the game itself: the way back to the seat, the assistant's place at the table, when the courier
// rides, and how much each kind of house asks. How the game goes is shown at the table; see First.tsx.

/** How much each kind of house asks of its player, on a scale of four. */
export const LOAD: Record<string, { run: number; time: number; sitting: string; first?: boolean }> = {
  hero: { run: 1, time: 1, sitting: 'A short sitting' },
  captain: { run: 2, time: 2, sitting: 'A modest sitting', first: true },
  company: { run: 3, time: 3, sitting: 'A fuller sitting' },
  warden: { run: 4, time: 4, sitting: 'A long sitting' },
};

/** The link that is the seat, with the two easy ways to put it somewhere safe. */
export function ReturnLink(p: { seat: SeatRef; onErr?: (m: string) => void }) {
  const [copied, setCopied] = useState(false);
  const link = seatLink(p.seat);
  const mail = `mailto:?subject=${encodeURIComponent(`My seat in ${p.seat.name || 'The Realm of Lewilyn'}`)}&body=${encodeURIComponent(`Open this link to sit down at my desk again. It is my seat, so I keep it to myself.\n\n${link}\n`)}`;
  return (
    <div class="row">
      <span class="lbl">Return link</span>
      <input type="text" readOnly value={link} onFocus={e => (e.target as HTMLInputElement).select()} />
      <Btn small onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); saved.set(p.seat); setTimeout(() => setCopied(false), 2000); } catch { p.onErr?.('Select the link and copy it by hand.'); } }}>{copied ? 'Copied' : 'Copy'}</Btn>
      <a class="btn small quiet" href={mail} onClick={() => saved.set(p.seat)}><span>Email it to me</span></a>
    </div>
  );
}

/** One thing to copy, with a sign that it was. */
function Copy(p: { text: string; l?: string; onErr: (m: string) => void }) {
  const [done, setDone] = useState(false);
  return <Btn small onClick={async () => { try { await navigator.clipboard.writeText(p.text); setDone(true); setTimeout(() => setDone(false), 2000); } catch { p.onErr('Select it and copy it by hand.'); } }}>{done ? 'Copied' : p.l || 'Copy'}</Btn>;
}
/**
 * Bringing an assistant to the table, in three steps. The player makes a key for it here; the key opens the server's
 * /mcp door for this house alone, and is shown once. The assistant sees what the desk sees, writes orders and letters as
 * the player, and can do nothing else: the seat itself, the host's keys, and the rules stay out of its reach. It takes
 * the part of whoever sits beside the player, whose face is on the card.
 */
export function Invite(p: { seat: SeatRef; onClose: () => void }) {
  const ui = useUI(), { g, P, link, role, mate } = ui, c = g.chars[mate.who];
  const [has, setHas] = useState<boolean | null>(null), [addr, setAddr] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useEffect(() => { let live = true; api.assistant(p.seat).then(a => { if (live) setHas(a.has); }).catch(() => { if (live) setHas(false); }); return () => { live = false; }; }, [p.seat.server, p.seat.id, p.seat.token]);
  const run = async (action: 'issue' | 'revoke') => {
    if (busy) return; setBusy(true); setErr('');
    try { const a = await api.assistant(p.seat, action); setHas(a.has); setAddr(a.token ? assistantLink(p.seat, a.token) : ''); } catch (e: any) { setErr(e?.message || 'That could not be done.'); }
    setBusy(false);
  };
  const whom = role.id === 'council' ? 'the council' : role.id === 'fellowship' ? 'your fellows' : mate.name, came = !!link.heard && Date.now() - link.heard < 20 * 60000, pic = (k: string) => <i class="iv-pic" style={`background-image:url(${ART[k] || ''})`} />;
  return (
    <div class="veil noprint" onClick={p.onClose}>
      <div class="dialog invite" role="dialog" aria-label={`Bring ${whom} into your chat`} onClick={e => e.stopPropagation()}>
        <button type="button" class="x dialog-x" aria-label="Close" onClick={p.onClose}><Icon name="cross" flat size={13} /></button>
        <div class="iv-who"><Room kind={role.room} faction={P.faction} />{c ? <Likeness c={c} g={g} /> : mate.guest ? <StrangerLikeness {...mate.guest} /> : null}</div>
        <div class="iv-in">
          <h2>Bring {whom} into your chat</h2>
          <p>{role.line}</p>
          <ol class="iv-steps">
            <li>{pic('still-keys')}<b>Make a key</b>{addr ? <><input type="text" readOnly aria-label="The address for your assistant" value={addr} onFocus={e => (e.target as HTMLInputElement).select()} /><Copy text={addr} onErr={setErr} /></> : <Btn small kind={has ? undefined : 'seal'} disabled={busy || has === null} onClick={() => run('issue')}>{has ? 'Make a new one' : 'Make it'}</Btn>}{has && !addr && <span>The old one stops working.</span>}{addr && <span>It is shown this once.</span>}</li>
            <li>{pic('still-letter')}<b>Give it to Claude</b><span>Settings, Connectors, Add custom connector. Paste it there.</span></li>
            <li>{pic('still-hearth')}<b>Say the word</b><q>{role.call}</q><Copy text={role.call} onErr={setErr} /></li>
          </ol>
          {(has || link.seated) && <p class={`iv-news ${came ? 'came' : ''}`}><span class="flames"><i class={came ? '' : 'spent'} /></span>{came ? `${upper(whom)} ${role.id === 'fellowship' ? 'have' : 'has'} come to the table.` : 'Nobody has knocked yet.'}</p>}
          {err && <p class="warn">{err}</p>}
          <p class="small muted">Whoever has the key can write your orders and letters, and sees what you see. It does not open your seat. {(has || link.seated) && <button type="button" class="aslink" disabled={busy} onClick={() => run('revoke')}>Take the key back</button>}</p>
        </div>
      </div>
    </div>
  );
}
const upper = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1);

// ---------------------------------------------------------------- the deadline, in the player's own calendar
const stampOf = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, '');
const DAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
/** How the courier's rides repeat, counted in universal time so every calendar places them right. */
export function rideRule(i: GameInfo): string {
  if (i.days?.length) {
    // The host's weekday, moved to the weekday it falls on in universal time.
    const hostMin = i.hour * 60 + i.tzOffset, shift = hostMin < 0 ? -1 : hostMin >= 1440 ? 1 : 0;
    return `FREQ=WEEKLY;BYDAY=${[...new Set(i.days.map(d => DAY[(d + shift + 7) % 7]))].join(',')}`;
  }
  const every = Math.max(1, Math.round(i.cadenceH / 24));
  return every === 7 ? 'FREQ=WEEKLY' : every === 1 ? 'FREQ=DAILY' : `FREQ=DAILY;INTERVAL=${every}`;
}
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\n/g, '\\n');
const calText = (i: GameInfo, server: string) => ({
  title: `Lewilyn: orders due in ${i.name}`,
  body: `The courier rides in ${i.name} (The Realm of Lewilyn). Whatever lies on your desk then is carried out, so write and seal your orders before this.\n\nOpen the game: ${server}/\nCode: ${i.id}`,
});
/** A calendar file with every ride as one repeating event, and a reminder a day and two hours ahead. It holds the game's address, never the return link. */
export function calendarFile(i: GameInfo, server: string): string {
  const t = calText(i, server);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//The Realm of Lewilyn//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:lewilyn-${i.id}@${server.replace(/^https?:\/\//, '')}`, `DTSTAMP:${stampOf(Date.now())}`,
    `DTSTART:${stampOf(i.nextAt)}`, `DTEND:${stampOf(i.nextAt + 900000)}`, `RRULE:${rideRule(i)}`,
    `SUMMARY:${esc(t.title)}`, `DESCRIPTION:${esc(t.body)}`, `URL:${server}/`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(`Orders are due tomorrow in ${i.name}: ${server}/`)}`, 'TRIGGER:-P1D', 'END:VALARM',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(`Orders are due in two hours in ${i.name}: ${server}/`)}`, 'TRIGGER:-PT2H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}
const googleLink = (i: GameInfo, server: string) => { const t = calText(i, server); return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(t.title)}&dates=${stampOf(i.nextAt)}/${stampOf(i.nextAt + 900000)}&recur=${encodeURIComponent('RRULE:' + rideRule(i))}&details=${encodeURIComponent(t.body)}&location=${encodeURIComponent(server + '/')}`; };

/** Puts the deadlines in the player's calendar: a file for Apple and Outlook, a link for Google. */
export function CalendarAsk(p: { info: GameInfo; server: string }) {
  const i = p.info;
  if (!(i.cadenceH > 0) || !i.nextAt) return null;
  const save = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([calendarFile(i, p.server)], { type: 'text/calendar' }));
    a.download = `lewilyn-${i.id}.ics`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  return (
    <div class="calask">
      <b>Want the deadlines in your calendar?</b>
      <span class="muted">One repeating event for every ride of the courier, with a link back to this game. The calendar file also reminds you a day and two hours ahead; in Google Calendar you set the reminder yourself.</span>
      <span class="actions wrap"><Btn small onClick={save}>Add to my calendar</Btn><a class="btn small quiet" href={googleLink(i, p.server)} target="_blank" rel="noopener noreferrer"><span>Google Calendar</span></a></span>
    </div>
  );
}

/** Shown once after sitting down: this browser remembers the seat, and nothing else does. */
export function SaveLink(p: { seat: SeatRef; onDone: () => void }) {
  const done = () => { saved.set(p.seat); p.onDone(); };
  return (
    <div class="veil over noprint">
      <div class="dialog wide">
        <h2>Keep your way back</h2>
        <p>This browser now remembers your seat. Another browser, another device, or this one after its storage is cleared, does not.</p>
        <p>The link below is your seat. Open it anywhere and you sit down at your desk again, with no account and no password.</p>
        <div class="form"><ReturnLink seat={p.seat} /></div>
        <p class="muted">Keep it to yourself: anyone who has it can write your orders. If you lose it, the host can issue a new one, and the old link then stops working. You find it again under Letters, Your seat.</p>
        <div class="actions"><Btn kind="primary" onClick={done}>I have saved it</Btn><Btn kind="quiet" onClick={p.onDone}>Remind me next time</Btn></div>
      </div>
    </div>
  );
}

/** When the courier rides, and what happens to a desk that was late. */
export function CourierCard(p: { shared: boolean; timed: boolean; nextAt: number; early?: boolean; info?: GameInfo; server?: string; onClose: () => void }) {
  const left = p.nextAt - Date.now();
  return (
    <div class="veil noprint" onClick={p.onClose}>
      <div class="dialog wide" onClick={e => e.stopPropagation()}>
        <h2>The courier</h2>
        {p.timed ? <div class="duebox"><span class="duebox-l">{p.shared ? 'Your orders are due' : 'The next ride'}</span><b>{fmtWhen(p.nextAt)}</b>{left > 0 && <span class="duebox-n">{fmtDur(left)} from now</span>}</div> : <p>{p.shared ? 'The courier rides as soon as every desk has sealed.' : 'The courier rides as soon as you seal.'}</p>}
        {p.shared && p.timed ? <>
          <p>It goes like chess by post. Until the courier rides you can come back as often as you like and change anything, even after sealing. Then the month turns for everyone at once.</p>
          <h3>If you are late</h3>
          <p>Nothing is taken from you. Whatever lies on your desk is carried out, your holdings work on as they were set, and your forces hold their ground. After three empty months in a row your steward writes the orders until you are back.{p.early ? ' In this chronicle the courier leaves early once every desk has sealed.' : ''}</p>
          {p.info && p.server && <CalendarAsk info={p.info} server={p.server} />}
        </> : p.timed ? <p>There is no hurry. Alone, the courier waits for your seal if you are late.</p> : null}
        <div class="actions"><Btn kind="primary" onClick={p.onClose}>Good</Btn></div>
      </div>
    </div>
  );
}
