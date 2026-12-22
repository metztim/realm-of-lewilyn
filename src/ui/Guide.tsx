import { useEffect, useState } from 'preact/hooks';
import type { GameInfo } from '../net/protocol';
import { Btn } from './ctx';
import { api, assistantLink, saved, seatLink, type SeatRef } from './remote';
import { fmtDur, fmtWhen } from './store';

// What a newcomer needs before the first turn: the way back to the seat, how a turn goes, and how much each kind of house asks.

/** How much each kind of house asks of its player, on a scale of four. */
export const LOAD: Record<string, { run: number; time: number; sitting: string; first?: boolean }> = {
  hero: { run: 1, time: 1, sitting: 'A short sitting' },
  captain: { run: 2, time: 2, sitting: 'A modest sitting', first: true },
  company: { run: 3, time: 3, sitting: 'A fuller sitting' },
  warden: { run: 4, time: 4, sitting: 'A long sitting' },
};

export function Meter(p: { label: string; n: number; note?: string }) {
  return (
    <span class="meter" role="img" aria-label={`${p.label}: ${p.n} of 4`}>
      <span class="meter-l">{p.label}</span>
      <span class="pips">{[1, 2, 3, 4].map(i => <i key={i} class={i <= p.n ? 'on' : ''} />)}</span>
      {p.note && <span class="meter-n">{p.note}</span>}
    </span>
  );
}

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

/**
 * Bringing an assistant to the desk. The player makes a key for it here; the key opens the server's /mcp door for this
 * house alone, and is shown once. The assistant sees what the desk sees, writes orders and letters as the player, and
 * can do nothing else: the seat itself, the host's keys, and the rules stay out of its reach.
 */
export function AssistantLink(p: { seat: SeatRef; onErr?: (m: string) => void }) {
  const [has, setHas] = useState<boolean | null>(null);
  const [usedAt, setUsedAt] = useState(0);
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; api.assistant(p.seat).then(a => { if (live) { setHas(a.has); setUsedAt(a.usedAt); } }).catch(() => { if (live) setHas(false); }); return () => { live = false; }; }, [p.seat.server, p.seat.id, p.seat.token]);
  const run = async (action: 'issue' | 'revoke') => {
    if (busy) return; setBusy(true);
    try { const a = await api.assistant(p.seat, action); setHas(a.has); setUsedAt(a.usedAt); setLink(a.token ? assistantLink(p.seat, a.token) : ''); }
    catch (e: any) { p.onErr?.(e?.message || 'That could not be done.'); }
    setBusy(false);
  };
  return (
    <>
      <h3>An assistant at your desk</h3>
      <p class="muted">Put Claude or another assistant beside this window and play the month together. It talks, this screen shows, and either of you can carry out what you decide. It sees what your desk sees and no more, so every house that brings one plays on the same footing.</p>
      {link ? (
        <div class="note">
          <p>This is your assistant’s address. In Claude, open Settings, then Connectors, add a custom connector, and paste it. Then say to it: “Let’s play the month.” The address is shown this once; if you lose it, make a new one.</p>
          <div class="row">
            <input type="text" readOnly value={link} onFocus={e => (e.target as HTMLInputElement).select()} />
            <Btn small onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { p.onErr?.('Select the address and copy it by hand.'); } }}>{copied ? 'Copied' : 'Copy'}</Btn>
            <Btn small kind="quiet" onClick={() => setLink('')}>Done</Btn>
          </div>
          <p class="muted small">Whoever has this address can write your orders and letters, so give it to your own assistant only. It cannot open your seat, leave the chronicle, or use the host’s keys.</p>
        </div>
      ) : (
        <div class="actions wrap">
          <Btn small kind={has ? 'quiet' : undefined} disabled={busy || has === null} onClick={() => run('issue')}>{has ? 'Make a new address (the old one stops working)' : 'Make an address for my assistant'}</Btn>
          {has && <Btn small kind="quiet" disabled={busy} onClick={() => run('revoke')}>Send the assistant away</Btn>}
          {has && <span class="muted small">{usedAt ? `An assistant has a key to this desk. It last asked ${new Date(usedAt).toLocaleString()}.` : 'An assistant has a key to this desk and has not used it yet.'}</span>}
        </div>
      )}
    </>
  );
}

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

/** The turn, explained once: what you do, when it is due, and what happens if you miss it. */
export function HowTo(p: { shared: boolean; timed: boolean; nextAt: number; early?: boolean; info?: GameInfo; server?: string; onClose: () => void }) {
  const left = p.nextAt - Date.now();
  return (
    <div class="veil noprint" onClick={p.onClose}>
      <div class="dialog wide" onClick={e => e.stopPropagation()}>
        <h2>How a turn works</h2>
        <ol class="steps">
          <li><b>Look</b><span>The month opens on what the last one brought, in pictures.</span></li>
          <li><b>Decide</b><span>The strip below the picture leads through the month: the course of the house, the host, the people, the land. Take a card, leave the rest to the council, or click anything and change it yourself.</span></li>
          <li><b>Seal</b><span>The courier carries every house’s orders off at the same moment.</span></li>
        </ol>
        <p>It plays best with an assistant such as Claude open beside it: press Assistant at the top. The assistant talks the month through with you and turns this screen to whatever you are talking about.</p>
        {p.timed ? (
          <>
            <div class="duebox"><span class="duebox-l">{p.shared ? 'Your orders are due' : 'The next courier'}</span><b>{fmtWhen(p.nextAt)}</b>{left > 0 && <span class="duebox-n">{fmtDur(left)} from now</span>}</div>
            {p.shared
              ? <p>Think of chess by post. Nobody waits at the board for you: until the deadline you can take all the time you like, come back as often as you like, and change anything, even after sealing. At the deadline the month turns for everyone at once. The top bar always shows when that is.</p>
              : <p>Think of chess by post: there is no clock running while you sit here. Give your orders when it suits you. Alone, the courier waits for your seal if you are late.</p>}
          </>
        ) : <p>{p.shared ? 'This chronicle has no clock. The month turns as soon as every desk has sealed.' : 'This chronicle has no clock. The month turns as soon as you seal.'}</p>}
        {p.shared && p.timed && (
          <>
            <h3>If you miss a turn</h3>
            <p>Nothing is taken from you. Your holdings keep working as they were set, your forces hold their ground, and the month turns without new orders from you. After three empty months in a row your steward writes the orders until you return. Under Letters, Your seat, you can ask the steward to cover every month you leave empty.</p>
            <p class="muted">Sealing is a courtesy, not a requirement: whatever lies on your desk at the deadline is carried out.{p.early ? ' In this chronicle the courier leaves early once every desk has sealed.' : ''}</p>
            {p.info && p.server && <CalendarAsk info={p.info} server={p.server} />}
          </>
        )}
        <div class="actions"><Btn kind="primary" onClick={p.onClose}>To my desk</Btn></div>
      </div>
    </div>
  );
}

const SEEN = 'lewilyn-howto';
export const howToSeen = { get: () => { try { return localStorage.getItem(SEEN) === '1'; } catch { return true; } }, set: () => { try { localStorage.setItem(SEEN, '1'); } catch { /* no storage */ } } };
