import { useEffect, useMemo, useState } from 'preact/hooks';
import { SPECS, atTheDoor, commander, fmt, type AtTheDoor, type Order } from '../engine';
import type { Mark } from '../net/table';
import { HINTS } from '../net/firsts';
import { Btn, useUI, type UI } from './ctx';
import { Face as Portrait, Likeness, StrangerFace, StrangerLikeness, type Stranger } from './paint';
import { Icon } from './Act';
import { answerArt, planArt } from './cards';
import { doorGuest, doorMarks } from './Afar';
import { chapterOf, fillIn, marksFor, openIn, plansFrom, questionOf, takePlan } from './matters';
import { pickOf, type Matter, type Option } from './advisors';
import { firstSeen } from './counsel';

// The cards on the table, and whoever stands behind them. Every choice in the game is made here: the plans an assistant
// lays out, or, where nobody has laid any, what the house's own people would do with whatever is on the stage. A card
// is a painted picture, a face, and a name. The one it is about puts the question; when a card is lifted, whoever wants
// it speaks up for it, and it is drawn on the stage as a ghost.

interface Card { key: string; name: string; line: string; who: number; orders: Order[]; marks: Mark[]; bold?: boolean; pick?: boolean; /** A picture of its own, where the order alone does not tell enough. */ art?: string }
interface Deck { id: string; ask: string; cards: Card[]; m?: Matter; theirs?: boolean; door?: AtTheDoor }

/** The matters on the stage: those of the holding, the force, or the person looked at, or of the force under command. */
function onStage(ui: UI): Matter[] {
  const s = ui.scene;
  if (s.k === 'battle' || s.k === 'door' || s.k === 'stage') return [];
  if (s.k === 'house') return ui.ms.filter(m => m.unit === 0);
  if (s.k === 'people') { const ms = ui.person != null ? ui.ms.filter(m => m.unit === ui.person) : openIn(ui.ms, 'people'); return ms; }
  if (s.k !== 'map') {
    const fam = s.k === 'city' && s.part ? (s.part === 'keep' ? 'levy' : s.part === 'market' ? 'market' : s.part === 'barracks' ? 'soldiers' : /^(walls|plot|guild)/.test(s.part) ? 'build' : 'work') : '';
    const ms = ui.ms.filter(m => m.unit === s.id); return fam ? [...ms].sort((a, b) => +(b.key.startsWith(fam)) - +(a.key.startsWith(fam))) : ms;
  }
  return ui.focus != null ? ui.ms.filter(m => m.unit === ui.focus) : ui.chapter === 'host' ? openIn(ui.ms, 'host') : [];
}

/** What could lie on the table now, the most pressing first. */
function decksOf(ui: UI): Deck[] {
  const { g, P, link } = ui, t = link.table;
  if (ui.locked || ui.recap || ui.draft || ui.playing || ui.pick) return [];
  if (ui.scene.k === 'door') { const D = atTheDoor(g, P); return D ? [{ id: `door${g.turn}`, ask: D.t, door: D, cards: D.answers.map(a => ({ key: String(a.i), name: a.l, line: '', who: a.who?.id || 0, orders: [{ uid: 0, code: 'B21', who: 0, p: { answer: a.i } }], marks: doorMarks(D, a.i), art: answerArt(a) })) }] : []; }
  if (t.plans.length) return [{ id: `t${t.rev}`, ask: t.question, cards: t.plans, theirs: true }];
  if (ui.chapter === 'course' && ui.scene.k === 'map' && ui.focus == null) {
    const q = questionOf(g, P, ui.ms, ui.ahead.outlook);
    return q ? [{ id: `q${q.m.key}`, ask: q.ask, cards: plansFrom(g, P, q, ui.ahead.outlook).map((c, i) => ({ ...c, bold: q.options[i].bold, pick: q.options[i] === pickOf(q.m) })), m: q.m }] : [];
  }
  return onStage(ui).filter(m => !m.settled && m.options.length).map(m => {
    // the council's own choice, then the boldest thing that could be done instead, then the rest
    const pick = pickOf(m), dare = m.options.find(o => o.bold && o.score >= 3), first = [...new Set([pick, dare])].filter((o): o is Option => !!o);
    return deckOf(ui, m, [...first, ...m.options.filter(o => !first.includes(o))]);
  });
}
const deckOf = (ui: UI, m: Matter, list: Option[]): Deck => ({ id: m.key, ask: m.ask, m, cards: list.map((o, i) => ({ key: String(i), name: o.title, line: o.why, who: ui.seats[o.seat]?.id || 0, orders: o.orders, marks: [], bold: o.bold, pick: o === pickOf(m) })) });
/** One decision, brought to the table by those who want it differently: first what each seat wants most, then the rest. */
function argued(ui: UI, key: string): Deck[] {
  const m = ui.ms.find(m => m.key === key); if (!m || m.settled || !m.options.length || ui.locked) return [];
  const each = m.options.filter((o, i) => m.options.findIndex(z => z.seat === o.seat) === i); return [deckOf(ui, m, [...each, ...m.options.filter(o => !each.includes(o))])];
}

export function Marks(p: { marks: Mark[] }) {
  return <span class="marks">{p.marks.map((m, i) => <span key={i} class={`sig ${m.tone}`} title={m.title} aria-label={m.title}><Icon name={m.icon} flat size={13} /><b>{m.text}</b></span>)}</span>;
}
export function Face(p: { who: number; size: number }) {
  const { g } = useUI(), c = g.chars[p.who];
  return c ? <Portrait c={c} g={g} size={p.size} title={c.name} /> : <Icon name="scroll" size={p.size} />;
}

/** The marks that fit under a picture of this width, the first ones first. */
function fitting(marks: Mark[], room: number): Mark[] { let w = 0; return marks.filter(m => (w += 32 + m.text.length * 7.2) <= room || w < room * 0.5); }
/** Who puts the question: the one it is about, the commander of the host, or whoever speaks for such things. */
function askerOf(ui: UI, d: Deck): number {
  const { g } = ui, u = d.m?.unit ?? 0; if (g.chars[u]) return u;
  const f = g.forces[u]; if (f) return (f.type === 'field' ? commander(g, f) || ui.seats.host : ui.seats.land)?.id || 0;
  return d.cards.find(c => c.pick)?.who || d.cards[0]?.who || 0;
}
/** A card carries the face of the one it is for, so its title begins with the deed. */
function deedOf(ui: UI, d: Deck, c: Card): string {
  const { g } = ui, u = d.m?.unit ?? 0, of = g.chars[u] || g.forces[u]; if (!of || d.theirs) return c.name;
  const names = [of.name, of.name.split(' ')[0]], n = names.find(n => c.name.startsWith(n + ' ')), t = n ? c.name.slice(n.length + 1) : c.name; return t[0].toUpperCase() + t.slice(1);
}
/** How many actions a plan takes of those who carry it out. */
const costOf = (orders: Order[]) => orders.reduce((n, o) => n + (SPECS[o.code]?.acts || 0), 0);

/** Something the player can say back. */
export interface Reply { l: string; quiet?: boolean; act: () => void }
export interface Said { who: number; text: string; n: number; stay?: boolean; /** Somebody of no house is speaking. */ guest?: Stranger; /** What may be answered, and whether the player may say it in words of their own. */ answers?: Reply[]; open?: boolean; /** These are the player's own words, said to an assistant that is listening, or one that will hear them later. */ mine?: 'heard' | 'waits' }
/** What whoever sits beside the player has to say about the place, for as long as it is on, with the cards that belong to it: none, those of the place, or one decision by its key. */
export interface Talk { key: string; who: number; guest?: Stranger; text: string; cards?: string; answers: Reply[] }
const SHOWN = 3;
/** Words of one's own, for somebody who is listening. */
function Own(p: { onSay: (t: string) => void }) {
  const [t, setT] = useState(''), say = () => { const x = t.trim(); if (x) { p.onSay(x); setT(''); } };
  return <form class="own" onSubmit={e => { e.preventDefault(); say(); }}><input type="text" maxLength={300} placeholder="Say something else" aria-label="Say something else" value={t} onInput={e => setT((e.target as HTMLInputElement).value)} /><button type="submit" class="answer" disabled={!t.trim()} aria-label="Say it"><i class="chev" /></button></form>;
}
/** The cards, and the one who speaks: whoever shows the player round, the question while nobody has said anything else, or the last line said at the table. */
export function Hand(p: { voice: Said | null; onGone: () => void; /** Says something to the assistant at the table. */ onSay: (text: string) => void; talk: Talk | null; /** Somebody waits in another place, and this leads there. */ wait: { l: string; go: () => void } | null }) {
  const ui = useUI(), { g, P, link, role, mate } = ui, v = p.voice, [hushed, setHushed] = useState(''), talk = p.talk && p.talk.key !== hushed ? p.talk : null;
  // shown round among the people of the house, somebody has to be picked before there is anything to choose
  const unpicked = !!talk && ui.scene.k === 'people' && ui.person == null, decks = useMemo(() => (unpicked ? [] : !talk || talk.cards === 'place' ? decksOf(ui) : talk.cards ? argued(ui, talk.cards) : []), [ui.ver, ui.ms, ui.scene, ui.focus, ui.chapter, ui.person, ui.recap, ui.draft, ui.playing, ui.pick, ui.locked, link.table, talk?.key, talk?.cards]);
  const [at, setAt] = useState(0), [from, setFrom] = useState(0), [lifted, setLifted] = useState<string | null>(null), [put, setPut] = useState<Record<string, boolean>>({});
  const i = Math.min(at, Math.max(0, decks.length - 1)), d = decks[i] as Deck | undefined;
  const cards = useMemo(() => (d ? d.cards.slice(from, from + SHOWN).map(c => (c.marks.length || d.theirs || d.door ? c : { ...c, marks: marksFor(g, P, ui.ahead.outlook, c.orders, 3) })) : []), [d, from, ui.ahead]);
  useEffect(() => { setFrom(0); setLifted(null); ui.setGhost([]); }, [d?.id]);
  // the chart turns to whomever the question is about, where they are out of sight
  useEffect(() => { const u = d?.m?.unit, f = u ? g.forces[g.chars[u]?.force ?? u] : undefined; if (f && ui.scene.k === 'map' && ui.focus == null) ui.look(f.x, f.y); }, [d?.id]);
  // the page of decks goes back to the first when the stage changes
  useEffect(() => { setAt(0); }, [ui.scene, ui.focus, ui.chapter, ui.person]);
  // a line said at the table leaves by itself, and the question comes back. One that asks something waits
  useEffect(() => { if (!v || v.answers?.length || v.open) return; const id = setTimeout(p.onGone, v.mine === 'heard' ? 45000 : (v.stay ? 14000 : 5000) + v.text.length * 70); return () => clearTimeout(id); }, [v?.n]);
  const on = !!d && cards.length > 0, answered = d?.door ? P.orders.find(o => o.code === 'B21') : undefined, taken = d?.theirs ? link.table.taken?.key : answered ? String(answered.p.answer) : undefined, key = d?.theirs || d?.door ? d.id : 'council';
  // with an assistant at the table the house keeps its cards down until it is asked
  const up = on && (talk ? true : put[key] ?? (d!.theirs || !!d!.door || !link.seated || !link.heard));
  // whoever stands beside the player tells them, and shows their own line again once a person has been picked and spoken
  const tells = talk && !(up && ui.scene.k === 'people' && ui.person != null) ? talk : null, answers = v?.mine ? [] : v?.answers || (talk ? talk.answers : []), hears = (link.table.ear || 0) > Date.now(), open = !v?.mine && (!!v?.open || hears);
  const down = () => { setLifted(null); ui.setGhost([]); if (talk) setHushed(talk.key); else if (d?.theirs) link.tell({ clear: true }); else setPut({ ...put, [key]: false }); };
  const lift = (c: Card) => {
    if (lifted === c.key) { setLifted(null); ui.setGhost([]); return; }
    setLifted(c.key); ui.setGhost(c.orders);
    // the first die and the first red edge are explained as they are met
    const seen = firstSeen.get(), k = c.bold && !seen.fight ? 'fight' : c.marks.some(m => m.icon === 'die') && !seen.die ? 'die' : '';
    if (k) { firstSeen.mark(k); ui.speak(mate.who, HINTS[role.id][k], mate.guest); } else if (c.line) ui.speak(c.who, c.line);
  };
  const take = (c: Card) => {
    if (d!.door) { setLifted(null); ui.setGhost([]); ui.give('B21', 0, { answer: +c.key }, ui.led ? '' : c.name); return; }
    const before = P.orders.map(o => ({ ...o, p: { ...o.p } })), was = link.table.taken; let uids: number[] = [];
    // the question answered is all that a player short of time is asked: the council sees to the rest
    const rest = !d!.theirs && !talk && ui.chapter === 'course' && link.strategy.way === 'brief';
    ui.act(g => { const Q = g.pos[g.player]; uids = takePlan(Q, c, d!.theirs ? was : null); if (rest) fillIn(g, Q, ui.plan); });
    if (d!.theirs) link.tell({ taken: { key: c.key, uids } });
    setLifted(null); ui.setGhost([]); if (v && !v.stay) p.onGone();
    if (rest) ui.turnTo('seal');
    if (!talk) ui.say(c.name, () => { ui.act(g => { g.pos[g.player].orders = before; }); if (d!.theirs) link.tell({ taken: was ? { key: was.key, uids: was.uids } : null }); });
  };
  // an answer can be given by its number
  useEffect(() => {
    if (!answers.length) return;
    const press = (e: KeyboardEvent) => { if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('.veil') || (e.target as HTMLElement)?.closest?.('input, select, textarea')) return; const a = answers[+e.key - 1]; if (a) { e.preventDefault(); a.act(); } };
    window.addEventListener('keydown', press); return () => window.removeEventListener('keydown', press);
  }, [answers]);
  const chapter = d?.m ? chapterOf(d.m) : ui.chapter, left = !d || d.theirs || talk ? 0 : openIn(ui.ms, chapter).length;
  const asAdvised = () => { const before = P.orders.map(o => ({ ...o, p: { ...o.p } })); let n = 0; ui.act(g => { n = fillIn(g, g.pos[g.player], ui.plan, chapter).length; }); ui.say(`${role.They} gave ${n} ${n === 1 ? 'order' : 'orders'}.`, () => ui.act(g => { g.pos[g.player].orders = before; })); };
  // what waits under a tab at the foot of the table: a scene in another place, one that was put away, or cards that were
  const back = p.wait || (p.talk && !talk ? { l: `${mate.name} is waiting`, go: () => setHushed('') } : null), tab = back && <button type="button" class="hand-tab wait" onClick={back.go}>{mate.guest ? <StrangerFace {...mate.guest} size={26} /> : <Face who={mate.who} size={26} />}<span>{back.l}</span></button>;
  if (!up && !v && !talk) return on || tab ? <div class="hand down noprint">{tab}{on && <button type="button" class="hand-tab" onClick={() => setPut({ ...put, [key]: true })}><Icon name="talk" flat size={15} /><span>{d!.ask}</span></button>}</div> : null;
  // who speaks: a line that was said, the one beside the player, or whoever puts the question. Where it is nobody in particular, or the player's own person, it is the one beside the player
  const by = v || tells, stranger = by ? by.guest : d!.door && doorGuest(d!.door), asks = by ? by.who : stranger ? 0 : askerOf(ui, d!), self = !by && !d!.theirs && !!g.chars[asks]?.main && d!.m?.unit === asks && d!.m.key.startsWith('do');
  const whose = self ? 0 : asks, nobody = !whose && !stranger, who = nobody ? mate.who : whose, guest = nobody ? mate.guest : stranger;
  const c = g.chars[who], name = c ? c.name : guest ? guest.name || guest.trade[0].toUpperCase() + guest.trade.slice(1) : '', own = !by && !d!.theirs && !!c && d!.m?.unit === c.id && d!.m.key.startsWith('do'), text = by ? by.text : self ? `And you${role.address ? `, ${role.address}` : ''}? What do you do yourself this month?` : own ? 'What would you have me do this month?' : d!.ask;
  // whoever fills the stage is not drawn a second time beside the cards
  const there = (ui.scene.k === 'char' && ui.scene.id === who) || (ui.scene.k === 'door' && !ui.recap && !!guest && !!d?.door && !v) || (ui.scene.k === 'stage' && !ui.recap && !!who && !!ui.scene.cast?.includes(who));
  return (
    <section class={`hand noprint ${up ? 'up' : 'aside'} ${talk ? 'led' : ''}`} aria-label={up ? 'Choices on the table' : 'Said at the table'}>
      {tab}
      <div class={`hand-in ${there ? 'there' : ''}`}>
        {!there && <button type="button" key={`b${who}${guest?.trade || ''}`} class="talk-bust" disabled={!c} title={c ? `${c.name}, ${c.role}` : undefined} onClick={() => c && ui.open({ k: 'char', id: c.id })}>{c ? <Likeness c={c} g={g} /> : guest ? <StrangerLikeness {...guest} /> : <Icon name="scroll" size={76} />}</button>}
        <div class={`talk ${v ? 'said' : ''} ${answers.length || open || v?.mine ? 'asks' : ''}`} key={v ? v.n : tells ? tells.key : d!.id} aria-live="polite">
          {name && <b class="talk-n">{name}</b>}
          {v?.mine ? <p class="mine">“{text}”</p> : <p class={text.length > (answers.length ? 190 : 150) ? 'long' : ''}>{text}</p>}
          {up && !by && decks.length > 1 && <span class="hand-page"><button type="button" class="turn back" aria-label="The decision before" disabled={i === 0} onClick={() => setAt(i - 1)}><i class="chev" /></button><b>{i + 1}/{decks.length}</b><button type="button" class="turn" aria-label="The next decision" disabled={i === decks.length - 1} onClick={() => setAt(i + 1)}><i class="chev" /></button></span>}
          <button type="button" class="x" aria-label={v ? 'Dismiss' : talk ? 'Later' : 'Put the cards away'} title={v ? 'Dismiss' : talk ? 'Later' : 'Put the cards away'} onClick={v ? p.onGone : down}><Icon name="cross" flat size={12} /></button>
          {v?.mine && <div class="answers">{v.mine === 'heard' ? <span class="thinking" aria-label={`${name} is thinking`}><i /><i /><i /></span> : <em class="unheard">Write in the chat, and {name || mate.name} will take it up.</em>}</div>}
          {(answers.length > 0 || open) && <div class="answers">{answers.map(a => <button type="button" key={a.l} class={`answer ${a.quiet ? 'quiet' : ''}`} onClick={a.act}>{a.l}</button>)}{open && <Own onSay={p.onSay} />}</div>}
        </div>
        {up && <div class="cardrow">
          {cards.map(c => {
            const on = lifted === c.key, has = taken === c.key, cost = costOf(c.orders), art = c.art || planArt(g, c.orders), deed = deedOf(ui, d!, c);
            return (
              <div key={c.key} class={`plancard ${on ? 'up' : ''} ${has ? 'taken' : ''} ${taken && !has ? 'past' : ''} ${c.bold ? 'bold' : ''}`}>
                <button type="button" class="plan-face" aria-pressed={on} onClick={() => lift(c)}>
                  <span class="plan-art" style={art ? `background-image:url(${art})` : ''}><Marks marks={fitting(c.marks, c.bold || c.pick || has ? 138 : 160)} /></span>
                  {(c.who > 0 || !d!.door) && <span class="plan-who"><Face who={c.who} size={38} /></span>}
                  {cost > 0 && <span class="flames" title={cost === 1 ? 'Takes one action' : `Takes ${fmt(cost)} actions`}>{Array.from({ length: Math.min(4, cost) }, (_, i) => <i key={i} />)}</span>}
                  <b class={`plan-t ${deed.length > 40 ? 'long' : ''}`}>{deed}</b>
                  {has ? <span class="plan-s good" title="Taken"><Icon name="check" flat size={15} /></span> : c.bold ? <span class="plan-s bad" title="A venture: nobody orders this for you"><Icon name="sword" flat size={15} /></span> : c.pick ? <span class="plan-s" title={`What ${role.they} would do`}><Icon name="star" flat size={15} /></span> : null}
                </button>
                {on && !has && <Btn small kind="seal" disabled={!!d!.door?.answers[+c.key]?.dear} title={d!.door?.answers[+c.key]?.dear ? 'You have not enough to give' : undefined} onClick={() => take(c)}>{taken ? 'Take this one' : 'Do it'}</Btn>}
              </div>
            );
          })}
          <span class="hand-more">
            {d!.cards.length > SHOWN && <button type="button" class="turn more" aria-label="Other choices" title="Other choices" onClick={() => { setLifted(null); ui.setGhost([]); setFrom(from + SHOWN >= d!.cards.length ? 0 : from + SHOWN); }}><i class="chev" /></button>}
            {left > 1 && <button type="button" class="hand-rest" title={`Leave everything still open here to ${role.they}: they start no fight`} onClick={asAdvised}><Icon name="people" flat size={17} /><b>Leave all {fmt(left)}</b></button>}
          </span>
        </div>}
      </div>
    </section>
  );
}
