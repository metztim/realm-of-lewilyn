import { useState } from 'preact/hooks';
import { Btn } from './ctx';
import { saved, seatLink, type SeatRef } from './remote';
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
export function HowTo(p: { shared: boolean; timed: boolean; nextAt: number; early?: boolean; onClose: () => void }) {
  const left = p.nextAt - Date.now();
  return (
    <div class="veil noprint" onClick={p.onClose}>
      <div class="dialog wide" onClick={e => e.stopPropagation()}>
        <h2>How a turn works</h2>
        <ol class="steps">
          <li><b>Read</b><span>The report tells you what the last month brought your house.</span></li>
          <li><b>Write</b><span>Give your people their orders for the coming month.</span></li>
          <li><b>Seal</b><span>The courier carries every house’s orders off at the same moment.</span></li>
        </ol>
        {p.timed ? (
          <>
            <div class="duebox"><span class="duebox-l">{p.shared ? 'Your orders are due' : 'The next courier'}</span><b>{fmtWhen(p.nextAt)}</b>{left > 0 && <span class="duebox-n">{fmtDur(left)} from now</span>}</div>
            {p.shared
              ? <p>Think of chess by post. Nobody waits at the board for you: until the deadline you can take all the time you like, come back as often as you like, and change anything, even after sealing. At the deadline the month turns for everyone at once. The top bar always shows when that is.</p>
              : <p>Think of chess by post: there is no clock running while you sit here. Write when it suits you. Alone, the courier waits for your seal if you are late.</p>}
          </>
        ) : <p>{p.shared ? 'This chronicle has no clock. The month turns as soon as every desk has sealed.' : 'This chronicle has no clock. The month turns as soon as you seal.'}</p>}
        {p.shared && p.timed && (
          <>
            <h3>If you miss a turn</h3>
            <p>Nothing is taken from you. Your holdings keep working as they were set, your forces hold their ground, and the month turns without new orders from you. After three empty months in a row your steward writes the orders until you return. Under Letters, Your seat, you can ask the steward to cover every month you leave empty.</p>
            <p class="muted">Sealing is a courtesy, not a requirement: whatever lies on your desk at the deadline is carried out.{p.early ? ' In this chronicle the courier leaves early once every desk has sealed.' : ''}</p>
          </>
        )}
        <div class="actions"><Btn kind="primary" onClick={p.onClose}>To my desk</Btn></div>
      </div>
    </div>
  );
}

const SEEN = 'lewilyn-howto';
export const howToSeen = { get: () => { try { return localStorage.getItem(SEEN) === '1'; } catch { return true; } }, set: () => { try { localStorage.setItem(SEEN, '1'); } catch { /* no storage */ } } };
