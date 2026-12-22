import { useEffect, useMemo, useState } from 'preact/hooks';
import { fmt, type Order } from '../engine';
import type { Mark } from '../net/table';
import { Btn, useUI, type UI } from './ctx';
import { lookOf } from './art';
import { Bust } from './figure';
import { ICON_OF, Icon } from './Act';
import { chapterOf, fillIn, marksFor, openIn, plansFrom, questionOf, takePlan } from './agenda';
import { pickOf, type Matter, type Option } from './advisors';

// The cards on the table. Every choice in the game is made here: the plans an assistant lays out, or, where nobody has
// laid any, what the council would do with whatever is on the stage. A card is a face, a name, and a few signs. What
// speaks for it is said aloud by whoever wants it when the card is lifted, and drawn on the stage as a ghost.

interface Card { key: string; name: string; line: string; who: number; orders: Order[]; marks: Mark[]; bold?: boolean; pick?: boolean }
interface Deck { id: string; ask: string; cards: Card[]; m?: Matter; theirs?: boolean }

/** The matters on the stage: those of the holding, the force, or the person looked at, or of the force under command. */
function onStage(ui: UI): Matter[] {
  const s = ui.scene;
  if (s.k === 'battle') return [];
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
  if (t.plans.length) return [{ id: `t${t.rev}`, ask: t.question, cards: t.plans, theirs: true }];
  if (ui.chapter === 'course' && ui.scene.k === 'map' && ui.focus == null) {
    const q = questionOf(g, P, ui.ms, ui.ahead.outlook);
    return q ? [{ id: `q${q.m.key}`, ask: q.ask, cards: plansFrom(g, P, q, ui.ahead.outlook).map((c, i) => ({ ...c, bold: q.options[i].bold, pick: q.options[i] === pickOf(q.m) })), m: q.m }] : [];
  }
  return onStage(ui).filter(m => !m.settled && m.options.length).map(m => {
    // the council's own choice, then the boldest thing that could be done instead, then the rest
    const pick = pickOf(m), dare = m.options.find(o => o.bold && o.score >= 3), first = [pick, dare].filter((o): o is Option => !!o), list = [...first, ...m.options.filter(o => !first.includes(o))];
    return { id: m.key, ask: m.ask, m, cards: list.map((o, i) => ({ key: String(i), name: o.title, line: o.why, who: ui.seats[o.seat]?.id || 0, orders: o.orders, marks: [], bold: o.bold, pick: o === pick })) };
  });
}

export function Marks(p: { marks: Mark[] }) {
  return <span class="marks">{p.marks.map((m, i) => <span key={i} class={`sig ${m.tone}`} title={m.title} aria-label={m.title}><Icon name={m.icon} flat size={13} /><b>{m.text}</b></span>)}</span>;
}
export function Face(p: { who: number; size: number }) {
  const { g } = useUI(), c = g.chars[p.who];
  return c ? <Bust look={lookOf(g, c)} size={p.size} title={c.name} /> : <Icon name="scroll" size={p.size} />;
}

const SHOWN = 3;
export function Hand() {
  const ui = useUI(), { g, P, link } = ui, decks = useMemo(() => decksOf(ui), [ui.ver, ui.ms, ui.scene, ui.focus, ui.chapter, ui.person, ui.recap, ui.draft, ui.playing, ui.pick, ui.locked, link.table]);
  const [at, setAt] = useState(0), [from, setFrom] = useState(0), [lifted, setLifted] = useState<string | null>(null), [put, setPut] = useState<Record<string, boolean>>({});
  const i = Math.min(at, Math.max(0, decks.length - 1)), d = decks[i] as Deck | undefined;
  const cards = useMemo(() => (d ? d.cards.slice(from, from + SHOWN).map(c => (c.marks.length || d.theirs ? c : { ...c, marks: marksFor(g, P, ui.ahead.outlook, c.orders, 3) })) : []), [d, from, ui.ahead]);
  useEffect(() => { setFrom(0); setLifted(null); ui.setGhost([]); }, [d?.id]);
  // the page of decks goes back to the first when the stage changes
  useEffect(() => { setAt(0); }, [ui.scene, ui.focus, ui.chapter, ui.person]);
  if (!d || !cards.length) return null;
  const taken = d.theirs ? link.table.taken?.key : undefined;
  // with an assistant at the table the council keeps its cards down until it is asked
  const up = put[d.theirs ? d.id : 'council'] ?? (d.theirs || !link.seated || !link.heard);
  if (!up) return <div class="hand down noprint"><button type="button" class="hand-tab" onClick={() => setPut({ ...put, [d.theirs ? d.id : 'council']: true })}><Icon name="talk" flat size={15} /><span>{d.ask}</span></button></div>;
  const lift = (c: Card) => { if (lifted === c.key) { setLifted(null); ui.setGhost([]); return; } setLifted(c.key); ui.setGhost(c.orders); if (c.line) ui.speak(c.who, c.line); };
  const take = (c: Card) => {
    const before = P.orders.map(o => ({ ...o, p: { ...o.p } })), was = link.table.taken; let uids: number[] = [];
    // the question answered is all that a player short of time is asked: the council sees to the rest
    const rest = !d.theirs && ui.chapter === 'course' && link.strategy.way === 'brief';
    ui.act(g => { const Q = g.pos[g.player]; uids = takePlan(Q, c, d.theirs ? was : null); if (rest) fillIn(g, Q, ui.plan); });
    if (d.theirs) link.tell({ taken: { key: c.key, uids } });
    setLifted(null); ui.setGhost([]);
    if (rest) ui.turnTo('seal');
    ui.say(c.name, () => { ui.act(g => { g.pos[g.player].orders = before; }); if (d.theirs) link.tell({ taken: was ? { key: was.key, uids: was.uids } : null }); });
  };
  const chapter = d.m ? chapterOf(d.m) : ui.chapter, open = d.theirs ? 0 : openIn(ui.ms, chapter).length;
  const asAdvised = () => { const before = P.orders.map(o => ({ ...o, p: { ...o.p } })); let n = 0; ui.act(g => { n = fillIn(g, g.pos[g.player], ui.plan, chapter).length; }); ui.say(`The council gave ${n} ${n === 1 ? 'order' : 'orders'}.`, () => ui.act(g => { g.pos[g.player].orders = before; })); };
  const down = () => { setLifted(null); ui.setGhost([]); if (d.theirs) link.tell({ clear: true }); else setPut({ ...put, council: false }); };
  return (
    <section class="hand noprint" aria-label="Choices on the table">
      <header class="hand-head">
        <h3>{d.ask}</h3>
        {decks.length > 1 && <span class="hand-page"><button type="button" class="turn back" aria-label="The decision before" disabled={i === 0} onClick={() => setAt(i - 1)}><i class="chev" /></button><b>{i + 1}/{decks.length}</b><button type="button" class="turn" aria-label="The next decision" disabled={i === decks.length - 1} onClick={() => setAt(i + 1)}><i class="chev" /></button></span>}
        {open > 1 && <Btn small kind="quiet" title="The council gives its own peaceful orders for everything still open here" onClick={asAdvised}>Leave all {fmt(open)} to the council</Btn>}
        <button type="button" class="x" aria-label="Put the cards away" title="Put the cards away" onClick={down}><Icon name="cross" flat size={12} /></button>
      </header>
      <div class="cardrow">
        {cards.map(c => {
          const on = lifted === c.key, has = taken === c.key;
          return (
            <div key={c.key} class={`plancard ${on ? 'up' : ''} ${has ? 'taken' : ''} ${taken && !has ? 'past' : ''} ${c.bold ? 'bold' : ''}`}>
              <button type="button" class="plan-face" aria-pressed={on} onClick={() => lift(c)}>
                <span class="plan-who"><Face who={c.who} size={46} />{c.orders.length > 0 && <Icon name={ICON_OF[c.orders[c.orders.length - 1].code] || 'star'} size={22} tone={c.bold ? 'ruby' : 'cobalt'} />}</span>
                <span class="plan-t"><b>{c.name}</b><Marks marks={c.marks} /></span>
                {has ? <span class="plan-s good" title="Taken"><Icon name="check" flat size={14} /></span> : c.bold ? <span class="plan-s bad" title="A venture: the council never orders this by itself"><Icon name="sword" flat size={14} /></span> : c.pick ? <span class="plan-s" title="The council’s choice"><Icon name="star" flat size={14} /></span> : null}
              </button>
              {on && !has && <Btn small kind="seal" onClick={() => take(c)}>{taken ? 'Take this one' : 'Do it'}</Btn>}
            </div>
          );
        })}
        {d.cards.length > SHOWN && <button type="button" class="turn more" aria-label="Other choices" title="Other choices" onClick={() => { setLifted(null); ui.setGhost([]); setFrom(from + SHOWN >= d.cards.length ? 0 : from + SHOWN); }}><i class="chev" /></button>}
      </div>
    </section>
  );
}

/** What was said last at the table: a face and one line over the stage. It leaves by itself. */
export function Voice(p: { who: number; text: string; n: number; stay?: boolean; onGone: () => void }) {
  const { g } = useUI(), c = g.chars[p.who];
  useEffect(() => { const id = setTimeout(p.onGone, (p.stay ? 14000 : 5000) + p.text.length * 70); return () => clearTimeout(id); }, [p.n]);
  return (
    <button type="button" class="voice noprint" key={p.n} title="Dismiss" onClick={p.onGone}>
      <Face who={p.who} size={54} />
      <span>{c && <em>{c.name}</em>}<b>{p.text}</b></span>
    </button>
  );
}
