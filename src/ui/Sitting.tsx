import { useEffect, useState } from 'preact/hooks';
import { BEATS, BEAT_ASKS, BEAT_NAME, MODE_NAME, type Beat, type SitMode } from '../net/protocol';
import { Btn, useUI } from './ctx';
import { Icon } from './Act';
import { AssistantLink } from './Guide';
import { CourseCard } from './Seats';

// The council in the chat. When a player has an assistant such as Claude at the desk, the game stops talking and
// starts showing: the advice, the forecasts, and the long reports are given in the chat, where there is room to
// ask back, and the screen keeps to pictures. This file is what the game shows of that arrangement: a bar that
// says where the month at the table stands, and the one panel that explains how to talk to the council.

/** Whether the desk is kept quiet while an assistant is seated. Kept for this browser; quiet unless the player says otherwise. */
const QUIET = 'lewilyn-quiet', FOLLOW = 'lewilyn-follow';
export const quietPref = {
  get: () => { try { return localStorage.getItem(QUIET) !== '0'; } catch { return true; } },
  set: (v: boolean) => { try { localStorage.setItem(QUIET, v ? '1' : '0'); } catch { /* no storage here */ } },
};
/** Whether the screen turns to what the assistant shows. */
export const followPref = {
  get: () => { try { return localStorage.getItem(FOLLOW) !== '0'; } catch { return true; } },
  set: (v: boolean) => { try { localStorage.setItem(FOLLOW, v ? '1' : '0'); } catch { /* no storage here */ } },
};

/** The three ways to take a month, each with the words that start it. */
export const WAYS: { mode: SitMode; say: string; what: string; time: string }[] = [
  { mode: 'sit', say: 'Sit with me', what: 'The council walks the month with you in five beats. You decide; it shows, reckons, and writes.', time: 'ten to twenty minutes' },
  { mode: 'rule', say: 'Rule in my name', what: 'No time this month. The council takes the whole month within the limits in the house book, and tells you in a few lines what it did.', time: 'a minute' },
  { mode: 'call', say: 'At my call', what: 'No agenda. Click around, and ask about whatever is on your screen: it sees what you are looking at.', time: 'as long as you like' },
];

function Copy(p: { text: string; children: preact.ComponentChildren }) {
  const [done, setDone] = useState(false);
  return <Btn small kind="quiet" title="Copy these words for your chat" onClick={async () => { try { await navigator.clipboard.writeText(p.text); setDone(true); setTimeout(() => setDone(false), 1600); } catch { /* the words can be typed as well */ } }}>{done ? 'Copied' : p.children}</Btn>;
}

/** The five beats as a row of marks: taken, in hand, or to come. */
function Beats(p: { beat: Beat | ''; done: Beat[]; names?: boolean }) {
  return (
    <ol class={`beats ${p.names ? 'named' : ''}`}>
      {BEATS.map((b, i) => {
        const st = p.beat === b ? 'at' : p.done.includes(b) ? 'done' : '';
        return <li key={b} class={st} title={`${BEAT_NAME[b]}: ${BEAT_ASKS[b].toLowerCase()}${st === 'done' ? ' (taken)' : st === 'at' ? ' (in hand)' : ''}`} aria-current={st === 'at' ? 'step' : undefined}><i>{st === 'done' ? <Icon name="check" flat size={11} /> : i + 1}</i><span class="t">{BEAT_NAME[b].replace(/^The /, '')}</span></li>;
      })}
    </ol>
  );
}

/** The bar across the board while an assistant is seated: who is at the table, where the month stands, and what the assistant is showing. */
export function SittingBar(p: { follow: boolean; setFollow: (v: boolean) => void; note: string; onOpen: () => void }) {
  const ui = useUI(), aide = ui.net?.aide;
  if (!aide?.has || ui.g.over) return null;
  const s = aide.sitting;
  return (
    <div class={`sitting noprint ${aide.here ? 'here' : ''}`} role="status" aria-label="Your council in the chat">
      <button type="button" class="sitting-who" onClick={p.onOpen} title={aide.here ? 'Your assistant is at the table. Click for how to talk to it.' : 'Your assistant has a seat but is not at the table just now. Open your chat and say how you want to take the month.'}>
        <span class={`presence ${aide.here ? 'on' : ''}`} />
        <b class="t">{s ? MODE_NAME[s.mode] : 'Your council is in the chat'}</b>
      </button>
      {s && s.mode !== 'call' ? <Beats beat={s.beat} done={s.done} names /> : !s ? <span class="sitting-hint t">Say <q>sit with me</q>, <q>rule in my name</q>, or just ask.</span> : <span class="sitting-hint t">Ask about anything on your screen.</span>}
      <span class="grow" />
      {p.note && <span class="sitting-note t" title="What your assistant turned the screen to">{p.note}</span>}
      <label class="sitting-follow t" title="When this is on, the screen turns to whatever your assistant speaks of."><input type="checkbox" checked={p.follow} onChange={e => p.setFollow((e.target as HTMLInputElement).checked)} /><span>Follow</span></label>
    </div>
  );
}

/** The house book, as the player may read and change it. The assistant reads it at the start of every conversation. */
function BookCard() {
  const ui = useUI(), net = ui.net!, book = net.book;
  const [intent, setIntent] = useState(book.intent), [limits, setLimits] = useState(book.limits);
  useEffect(() => { setIntent(book.intent); setLimits(book.limits); }, [book.intent, book.limits]);
  return (
    <div class="book-card">
      <span class="eyebrow">The house book</span>
      <label class="book-l"><b>What the house is trying to do</b>
        <textarea rows={3} maxLength={1200} value={intent} placeholder="Say it to your assistant, or write it here. For example: grow the host to 500 before winter, keep 300 crowns in hand, and find a lair worth clearing." onInput={e => setIntent((e.target as HTMLTextAreaElement).value)} onBlur={() => { if (intent !== book.intent) net.setBook({ intent }); }} />
      </label>
      <label class="book-l"><b>When it rules in your name</b>
        <textarea rows={2} maxLength={800} value={limits} placeholder="Left empty, it takes no venture, sends no letter, and does not seal. For example: you may seal; never let the treasury fall under 300." onInput={e => setLimits((e.target as HTMLTextAreaElement).value)} onBlur={() => { if (limits !== book.limits) net.setBook({ limits }); }} />
      </label>
      {book.entries.length > 0 && (
        <details class="fold more" open={book.entries.length <= 2}>
          <summary>Months at the table ({book.entries.length})</summary>
          <ul class="book-months">{book.entries.slice().reverse().map(e => <li key={e.turn}><b>{e.date}</b><span>{e.text}</span></li>)}</ul>
        </details>
      )}
    </div>
  );
}

/** The council's panel when the council sits in the chat: how to talk to it, the course, the book, and the key. */
export function ChatCouncilTab(p: { quiet: boolean; setQuiet: (v: boolean) => void; onBack?: () => void }) {
  const ui = useUI(), net = ui.net!, aide = net.aide, s = aide.sitting;
  const [err, setErr] = useState('');
  return (
    <div class="tabbody council chat-council">
      {p.onBack && <Btn small kind="quiet" onClick={p.onBack}>Back to the council on the screen</Btn>}
      {aide.has ? (
        <div class={`table-card ${aide.here ? 'here' : ''}`}>
          <div class="table-head"><span class={`presence ${aide.here ? 'on' : ''}`} /><h3>{aide.here ? 'Your council is at the table' : 'Your council has a seat'}</h3></div>
          {s && s.mode !== 'call' && <Beats beat={s.beat} done={s.done} names />}
          <p class="muted">{aide.here ? 'It hears you in the chat, sees what this screen shows, and can turn the screen to what it speaks of.' : 'Open your chat and say one of these.'}</p>
        </div>
      ) : (
        <div class="table-card">
          <div class="table-head"><h3>Seat a council in your chat</h3></div>
          <p class="muted">This game is made to be played with an assistant such as Claude beside it. The screen shows; the chat advises, reckons, and writes the orders you agree to.</p>
        </div>
      )}
      <div class="ways">
        {WAYS.map(w => (
          <div key={w.mode} class={`way ${s?.mode === w.mode ? 'on' : ''}`}>
            <div class="way-head"><b><q>{w.say}</q></b><span class="muted small">{w.time}</span><Copy text={w.say}>Copy</Copy></div>
            <span>{w.what}</span>
          </div>))}
      </div>
      {!ui.g.over && <CourseCard />}
      <BookCard />
      <AssistantLink seat={net.seat} onErr={setErr} />
      {err && <p class="warn">{err}</p>}
      {aide.has && <label class="check council-auto"><input type="checkbox" checked={!p.quiet} onChange={e => p.setQuiet(!(e.target as HTMLInputElement).checked)} /><span><b>Keep the council on the screen as well.</b> <span class="muted">Its advice, the forecasts, and the explaining words come back beside every town, force, and person.</span></span></label>}
    </div>
  );
}
