import { JOBS, TROOPS, charsIn, commander, dateStr, dist, forecast, locAt, ownChars, ownForces, soldiers, type Game, type Order, type Outlook, type Position, type Report } from '../src/engine/index';
import { BEATS, BEAT_ASKS, BEAT_NAME, MODE_NAME, type Beat, type Book, type DeskPlan, type GameInfo, type Look, type SitMode, type Sitting } from '../src/net/protocol';
import { SEATS, alarms, endOf, first, follow, idle, seatsOf, type Seat } from '../src/ui/counsel';
import { COURSES, advised, calm, courseOf, coursesFor, matters, pickOf, pursued, type Matter, type Option, type Plan } from '../src/ui/advisors';
import { AHEAD, aheadOf, effectsOf, warningsOf, whenOf, withOrders } from '../src/ui/ahead';
import { plain, slidesOf, type Slide } from '../src/ui/stops';

// A month at the table with an assistant. The game is the table: the map, the pictures, the orders as they lie.
// The assistant is the council: it tells, reckons, and writes at the player's word. A month is taken in five beats,
// always in the same order, and the split of work is the point of it: the player decides the few things that are
// really theirs, and the council keeps the books for everything else.
//
//   the courier   what happened            the screen shows the month in pictures, the assistant tells it
//   the course    is the plan still sound  the house book, the goals, and the months ahead
//   the moves     what do we do            the handful of decisions that are the player's, the host first
//   the keeping   the rest                 everything the council would do unasked, taken in one word, and the fine print
//   the seal      check, and seal          what the orders do to the months ahead, a line in the book, the seal
//
// Everything here is reckoned on the view of the player's own house and on nothing else.

const r0 = (n: number) => Math.round(n);

/** The plan as the council reads it: a course this kind of house cannot set counts as none. */
export const planFor = (P: Position, raw: DeskPlan): Plan => ({ course: coursesFor(P).some(c => c.id === raw.course) ? raw.course : '', goals: raw.goals || [] });

// ---------------------------------------------------------------- whose decision a matter is
/** Orders that cost crowns the house may want elsewhere. */
const COSTLY = new Set(['C2', 'C4', 'C7', 'C8', 'E1', 'E2', 'E3', 'E4']);
/** The step of the moves a matter belongs to, in the order they are taken: the host, the people, the land, the house. */
const STEPS = ['the host', 'your people', 'the land', 'the house'] as const;
type Step = typeof STEPS[number];
const stepOf = (m: Matter): Step => (m.unitKind === 'force' ? 'the host' : m.unitKind === 'char' ? 'your people' : m.unitKind === 'holding' ? 'the land' : 'the house');
export interface Move { m: Matter; step: Step; why: string; weight: number; urgent: boolean }

/** Sorts the month's open decisions into the moves, which are the player's, and the keeping, which the council does unasked. */
export function split(g: Game, P: Position, plan: Plan): { moves: Move[]; keeping: { m: Matter; o: Option }[]; ms: Matter[] } {
  const ms = matters(g, P, plan), urgent = new Set(alarms(g, P).filter(a => a.tone === 'bad').map(a => a.unit));
  let moves: Move[] = [];
  const keeping: { m: Matter; o: Option }[] = [];
  for (const m of ms) {
    if (m.settled || !m.options.length) continue;
    const fam = m.key.split(':')[0], pick = pickOf(m), top = m.options.filter(advised), bold = m.options.some(o => o.bold);
    const head = m.unitKind === 'char' && !!g.chars[m.unit]?.main;
    const costly = !!pick && pick.orders.some(o => COSTLY.has(o.code));
    let why = '', weight = 0;
    if (fam === 'month') { why = bold ? 'Where the host goes, and whether it fights, is the largest choice of the month.' : 'What the host does this month is yours to say; it may also march anywhere you name.'; weight = bold ? 45 : 35; }
    else if (bold && (fam === 'house' || m.options.some(o => o.bold && advised(o)))) { why = fam === 'house' ? 'A pledge stakes crowns on a contest. Nobody has to enter.' : 'A venture: it risks a fight or an enemy made, so the council will not order it for you.'; weight = 28; }
    else if (fam === 'build') { why = 'A work takes months and stores, and a holding has one in hand at a time.'; weight = 30; }
    else if (fam === 'levy' && pick) { why = 'Rations and taxes touch every person in the holding.'; weight = 20; }
    else if (costly) { why = 'It costs crowns the house may want elsewhere.'; weight = 15; }
    else if (head) { why = 'The head of the house acts for you, and has three actions a month where the others have two.'; weight = 12; }
    else if (top.length >= 2 && top[0].score - top[1].score < 1) { why = 'The council is of two minds.'; weight = 5; }
    if (urgent.has(m.unit)) weight += 50;
    if (why) moves.push({ m, step: stepOf(m), why, weight, urgent: urgent.has(m.unit) });
    else if (pick && !pick.bold) keeping.push({ m, o: pick });
  }
  // A sitting is no place for twenty questions. The weightiest are asked; the rest go the way the council would have them.
  const MAX = 6;
  if (moves.length > MAX) {
    const keep = new Set(moves.slice().sort((a, b) => b.weight - a.weight).slice(0, MAX));
    for (const x of moves) if (!keep.has(x)) { const o = x.m.options.find(o => !o.bold && advised(o)); if (o) keeping.push({ m: x.m, o }); }
    moves = moves.filter(x => keep.has(x));
  }
  moves.sort((a, b) => +b.urgent - +a.urgent || STEPS.indexOf(a.step) - STEPS.indexOf(b.step) || b.weight - a.weight);
  return { moves, keeping, ms };
}

const speaks = (g: Game, P: Position, seat: Seat) => { const c = seatsOf(g, P)[seat]; return c ? `${first(c)}, ${SEATS[seat].title}` : `the council, ${SEATS[seat].title}`; };
/** What the screen should show for a matter: the thing it is about. */
const showFor = (m: { unit: number; unitKind: string }) => (m.unitKind === 'char' ? { what: 'person', id: m.unit } : m.unitKind === 'holding' ? { what: 'holding', id: m.unit } : m.unitKind === 'force' ? { what: 'force', id: m.unit } : { what: 'house' });
const unitTag = (m: { unit: number; unitName: string; unitKind: string }) => `${m.unitName}${m.unit ? ` (${m.unitKind === 'char' ? 'C' : 'F'}${m.unit})` : ''}`;

function optionOut(g: Game, P: Position, base: Outlook | null, o: Option, pick: boolean) {
  let ahead: string[] = [];
  if (base) { try { ahead = effectsOf(base, forecast(g, P.id, withOrders(P, o.orders), AHEAD), 3).map(e => `${e.tone === 'bad' ? '(bad) ' : e.tone === 'good' ? '(good) ' : ''}${plain(e.text)}`); } catch { /* an order the clerks cannot reckon */ } }
  // a march is told by where it ends, since "six provinces" says nothing to a player
  const v = o.orders.find(x => x.code === 'V1'), f = v ? g.forces[v.who] : undefined;
  let goes: Record<string, unknown> = {};
  if (v && f) {
    const [ex, ey] = endOf(f, String(v.p.path || '')), here = locAt(g, ex, ey);
    const near = here ? undefined : Object.values(g.forces).filter(q => q.type !== 'field' && q.x >= 0 && P.explored[q.y * g.w + q.x]).map(q => ({ q, d: dist(ex, ey, q.x, q.y) })).sort((a, b) => a.d - b.d)[0];
    goes = { march_ends_at: [ex, ey], ...(here ? { there: here.name } : near && near.d <= 4 ? { there: `open country, ${near.d} ${near.d === 1 ? 'province' : 'provinces'} from ${near.q.name}` } : { there: 'open country' }) };
  }
  return {
    option: o.key, title: o.title, why: o.why, speaks: speaks(g, P, o.seat), ...(pick ? (o.bold ? { urged_by_the_council_but_a_venture: true } : { the_councils_choice: true }) : {}), ...(o.bold ? { venture: true } : {}),
    ...goes, ...(ahead.length ? { in_the_months_ahead: ahead } : {}),
  };
}

// ---------------------------------------------------------------- charts
/** Numbers laid out for drawing: one row of months, and a line for each thing counted. */
export interface Chart { title: string; unit: string; months: string[]; series: { name: string; values: number[]; dashed?: boolean }[]; marks?: { month: number; text: string; tone: 'bad' | 'good' }[] }
const monthsOf = (o: Outlook) => o.months.map(m => m.date.split(',')[0]);
function purseChart(now: number, lines: { name: string; o: Outlook; dashed?: boolean }[]): Chart {
  const o = lines[0].o;
  return {
    title: 'Crowns in the treasury', unit: 'crowns', months: ['now', ...monthsOf(o)],
    series: lines.map(l => ({ name: l.name, values: [r0(now), ...l.o.months.map(m => r0(m.crowns))], ...(l.dashed ? { dashed: true } : {}) })),
    marks: warningsOf(o).filter(w => w.key === 'unpaid').map(w => ({ month: w.month + 1, text: plain(w.text), tone: 'bad' as const })),
  };
}
function foodChart(g: Game, P: Position, o: Outlook): Chart | null {
  const locs = ownForces(g, P.id).filter(f => f.type === 'location'); if (!locs.length) return null;
  return {
    title: 'Food in the granaries', unit: 'food', months: ['now', ...monthsOf(o)],
    series: locs.map(L => ({ name: L.name, values: [r0(L.stock.food || 0), ...o.months.map(m => r0(m.holdings.find(h => h.id === L.id)?.food ?? 0))] })),
    marks: warningsOf(o).filter(w => w.key.startsWith('hunger')).map(w => ({ month: w.month + 1, text: plain(w.text), tone: 'bad' as const })),
  };
}

// ---------------------------------------------------------------- the five beats
export interface Table { info: GameInfo; g: Game; P: Position; plan: Plan; book: Book; sitting: Sitting | null; look: Look | null; sealed: boolean }

const lastReport = (P: Position): [Report | undefined, Report | undefined] => [P.reports[P.reports.length - 1], P.reports[P.reports.length - 2]];

const clean = (row: Record<string, string | number>) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === 'string' ? plain(v) : v]));
/** What a stop of the month in pictures holds, in a few facts the assistant can tell from. */
function stopOut(s: Slide) {
  const base = { stop: s.key, title: s.title, about: s.kicker, ...(s.tone && s.tone !== 'info' ? { tone: s.tone } : {}) };
  const say = (ls: { t: string; tone?: string }[]) => ls.map(l => `${l.tone === 'bad' ? '(bad) ' : l.tone === 'good' ? '(good) ' : ''}${l.t}`);
  switch (s.k) {
    case 'purse': return { ...base, crowns: s.crowns, change: s.income, pay: s.pay, made_by: s.made.map(x => `${x.name} ${x.n}`), renown: s.renown, rank: s.rank, lines: say(s.lines), ...(s.story.length ? { story: s.story } : {}) };
    case 'failed': return { ...base, lines: say(s.lines) };
    case 'battle': return { ...base, sides: s.fight.names, began_with: s.fight.n0, left_with: s.fight.left, attacker_won: s.fight.atkWon, how_it_went: s.fight.intro, how_it_ended: s.fight.end };
    case 'force': return { ...base, marched: !!s.march, now: clean(s.row), lines: say(s.lines) };
    case 'holding': return { ...base, now: clean(s.row), made: s.made.map(x => `${x.n} ${x.what}`), food_eaten: s.eaten, people_gained: s.grew, ...(s.work ? { work_in_hand: `${s.work.what}, ${s.work.pct}% done` } : {}), lines: say(s.lines) };
    case 'people': return { ...base, who_did_what: s.folk.filter(f => f.lines.length).map(f => ({ who: plain(String(f.row.Character)), lines: say(f.lines) })), lines: say(s.lines) };
    case 'watch': return { ...base, seen: s.rows.slice(0, 12).map(clean) };
    case 'news': return { ...base, lines: say(s.cries).slice(0, 12) };
    default: return base;
  }
}

function courier(t: Table) {
  const { g, P } = t, [rep, prev] = lastReport(P);
  if (!rep) return { beat: 'courier', nothing: 'No courier has ridden yet. There is no month to tell.' };
  const slides = slidesOf(g, P, rep, prev).filter(s => s.k !== 'end');
  const stops = slides.map(stopOut), failed = slides.find(s => s.k === 'failed');
  const said = t.book.entries.filter(e => e.turn === rep.turn).pop();
  return {
    beat: 'courier', month: rep.date, turn: rep.turn, first_month: rep.turn === 0 || !!rep.briefing,
    ...(said ? { what_we_set_out_to_do: said.text } : {}),
    in_one_look: { stops: stops.length, battles: slides.filter(s => s.k === 'battle').length, orders_that_failed: failed && failed.k === 'failed' ? failed.lines.length : 0, bad_news: slides.filter(s => s.tone === 'bad').map(s => s.title), good_news: slides.filter(s => s.tone === 'good').map(s => s.title) },
    stops,
    how: 'The player\'s screen can show each stop as a picture: call show with what "month" and the stop. Tell the month, do not read it out: for each stop worth a word, show it, then say in one or two sentences what the picture cannot (why it happened, what it means for the plan). Failed orders and battles first, then anything marked bad or good; pass over quiet stops in a single line together. If the book says what the house set out to do, say whether it came off. End by asking whether to go on to the course.',
  };
}

function course(t: Table) {
  const { g, P, plan } = t, c = courseOf(P, plan), ahead = aheadOf(g, P), goals = c ? pursued(g, P, plan) : [];
  const warn = warningsOf(ahead.outlook), food = foodChart(g, P, ahead.outlook);
  return {
    beat: 'course',
    the_book: { what_the_house_is_trying_to_do: t.book.intent || 'Nothing is written yet. Ask the player what they want from the next few months, and write it down with write_in_book.', ...(t.book.limits ? { when_ruling_in_their_name: t.book.limits } : {}), last_months: t.book.entries.slice(-3).map(e => `${e.date}: ${e.text}`) },
    course: c ? { id: c.id, name: c.name, means: c.means, spoken_for_by: speaks(g, P, c.seat) } : 'No course is set. The council advises towards a course, so offer the courses below and set one with set_course.',
    goals: goals.map(x => ({ goal: x.title, now: r0(x.now), target: r0(x.target), note: x.note, ...(x.now >= x.target ? { reached: true } : ahead.eta[x.id] != null ? { on_this_course: `reached ${whenOf(ahead.eta[x.id])}` } : {}) })),
    months_ahead: {
      if_nothing_changes: `${r0(ahead.outlook.months[AHEAD - 1]?.crowns ?? P.crowns)} crowns in ${AHEAD} months, from ${r0(P.crowns)} now`,
      trouble: warn.filter(w => w.tone === 'bad').map(w => plain(w.text)), good: warn.filter(w => w.tone === 'good').map(w => plain(w.text)),
      charts: [purseChart(P.crowns, [{ name: 'As things stand', o: ahead.outlook }]), ...(food ? [food] : [])],
    },
    needs_an_eye: alarms(g, P).map(a => a.text),
    other_courses: coursesFor(P).filter(x => x.id !== c?.id).map(x => ({ id: x.id, name: x.name, what: x.blurb })),
    how: 'One question is asked here: does the plan still hold after what the courier brought? Say in two or three sentences where the house stands against what the book says it is trying to do, show the months ahead (draw the charts if your client can), and name the one thing that most threatens the plan. Then ask: keep the course, or change it? If they change their mind, set_course and write the new intent with write_in_book. Do not start on orders here.',
  };
}

function moves(t: Table) {
  const { g, P, plan } = t, { moves, keeping } = split(g, P, plan);
  let base: Outlook | null = null; try { base = forecast(g, P.id, P.orders, AHEAD); } catch { /* no reckoning */ }
  return {
    beat: 'moves', crowns: r0(P.crowns),
    decisions: moves.map((x, i) => {
      const pick = pickOf(x.m), opts = [...(pick ? [pick] : []), ...x.m.options.filter(o => o !== pick)].slice(0, 4);
      return {
        n: i + 1, step: x.step, question: x.m.ask, about: unitTag(x.m), show: showFor(x.m), ...(x.urgent ? { urgent: true } : {}), why_it_is_yours: x.why,
        options: opts.map(o => optionOut(g, P, base, o, o === pick)),
        ...(pick ? {} : { the_council_would: 'leave it as it is' }),
        ...(x.m.options.length > opts.length ? { more_options: x.m.options.length - opts.length } : {}),
      };
    }),
    the_rest: `${keeping.length} smaller ${keeping.length === 1 ? 'matter' : 'matters'} wait in the keeping, where the council's choices are taken in one word.`,
    order_of_play: 'Anything urgent first. Then the host (where the banners go), then your people (what each does where they stand), then the land (which must feed and pay for the rest), then the house (pledges and votes). The player decides intent from the top down, because the council can make the books fit afterwards.',
    how: 'Take the decisions one at a time, in the order given. For each: call show with its "show" so the player sees who or what it is about, put the question, and lay out the options in a line each (who speaks for it, what it does, what it changes in the months ahead). Say which the council would choose and why, in the voice of the seat that speaks for it if the player likes the voices. The player may answer with an option, with something of their own (work it out with order_options, plan_march and forecast), or "leave it". Write each answer at once with take (or write_orders for an order of their own) and say in a few words what went on the desk. Never take a venture the player has not chosen in so many words.',
  };
}

/** Things a player with time may set by hand, with where each stands now. */
function finePrint(g: Game, P: Position) {
  const out: { what: string; about: string; now: string; change_with: string; show: { what: string; id?: number } }[] = [];
  for (const f of ownForces(g, P.id)) {
    if (f.loc) {
      const L = f.loc, al = Object.entries(L.alloc).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${(JOBS as any)[k]?.name?.toLowerCase() || k} ${r0(n)}%`).join(', ');
      out.push({ what: 'How the people work', about: `${f.name} (F${f.id})`, now: al, change_with: 'P1, labour shares by job, summing to 100', show: { what: 'holding', id: f.id } });
      out.push({ what: 'Rations and taxes', about: `${f.name} (F${f.id})`, now: `rations ${L.rations}, tax ${L.tax}`, change_with: 'P3', show: { what: 'holding', id: f.id } });
      if (soldiers(f)) out.push({ what: 'When the garrison gives ground', about: `${f.name} (F${f.id})`, now: `at ${f.retreat}% losses`, change_with: 'B8', show: { what: 'holding', id: f.id } });
    } else if (f.type === 'field') {
      const cmd = commander(g, f), line = f.slots.map((s, i) => (s ? `slot ${i + 1}: ${s.n} ${TROOPS[s.kind]?.name.toLowerCase() || s.kind}` : '')).filter(Boolean).join('; ');
      out.push({ what: 'The battle line', about: `${f.name} (F${f.id})`, now: `${line || 'no soldiers'}; commander ${cmd ? cmd.name : 'none'}; leaders ${charsIn(g, f.id).filter(c => c.pos === P.id && c.slot > 0).map(c => `${first(c)} in slot ${c.slot}`).join(', ') || 'none placed'}`, change_with: 'B1 places a character in a battle slot, or in command', show: { what: 'force', id: f.id } });
      out.push({ what: 'When it gives ground, and what it does on meeting an enemy', about: `${f.name} (F${f.id})`, now: `retreats at ${f.retreat}% losses; on meeting an enemy: ${f.enc.resp}${f.enc.resp === 'attack' ? `, anything up to ${f.enc.max}% of its own strength` : ''}`, change_with: 'B8 and B9', show: { what: 'force', id: f.id } });
    }
  }
  for (const c of ownChars(g, P.id)) if (c.state === 'ok' && c.spells.length) out.push({ what: 'The spell readied for battle', about: `${c.name} (C${c.id})`, now: c.battleSpell || 'none', change_with: 'B11', show: { what: 'person', id: c.id } });
  return out;
}

function keeping(t: Table) {
  const { g, P, plan } = t, { keeping, moves } = split(g, P, plan);
  return {
    beat: 'keeping',
    the_council_would: keeping.map(x => ({ matter: x.m.key, for: unitTag(x.m), order: x.o.title, why: x.o.why, speaks: speaks(g, P, x.o.seat) })),
    still_yours: moves.map(x => x.m.ask),
    without_orders: idle(g, P).map(i => `${i.name} (${i.kind === 'char' ? 'C' : 'F'}${i.id}): ${i.note}`),
    fine_print: finePrint(g, P),
    how: 'First the keeping: read out what the council would do as one short list grouped by holding, force, and person (a table, if your client draws them), and ask for one word: "all of it", or all but some. Then call take with keep_house true and the matters to leave out. Then offer the fine print once, as a choice and not a duty: "Do you want to go through the details, or shall we check and seal?" If they do, go through the fine print one thing at a time, showing each on their screen, and change only what they change. If moves are still open under still_yours, say so before going on.',
  };
}

function seal(t: Table, describeDesk: () => unknown[]) {
  const { g, P, plan } = t, ahead = aheadOf(g, P);
  let bare: Outlook | null = null; try { bare = forecast(g, P.id, [], AHEAD); } catch { /* no reckoning */ }
  const warn = warningsOf(ahead.outlook), { moves, keeping } = split(g, P, plan), food = foodChart(g, P, ahead.outlook);
  const end = ahead.outlook.months[AHEAD - 1], bend = bare?.months[AHEAD - 1];
  // The line for a month with no orders is drawn only where it parts from the other.
  const differs = !!bare && bare.months.some((m, i) => Math.round(m.crowns) !== Math.round(ahead.outlook.months[i]?.crowns ?? m.crowns));
  return {
    beat: 'seal', sealed: t.sealed,
    courier: t.info.paused ? 'The host has stopped the clock.' : t.info.cadenceH > 0 ? `rides at ${new Date(t.info.nextAt).toISOString()} (UTC), sealed or not` : 'rides as soon as every desk has sealed',
    on_the_desk: describeDesk(),
    left_open: { moves: moves.map(x => x.m.ask), keeping: keeping.map(x => x.o.title), without_orders: idle(g, P).map(i => `${i.name}: ${i.note}`) },
    the_bill: {
      crowns: end ? `${r0(end.crowns)} in ${AHEAD} months with these orders${bend && differs ? `, ${r0(bend.crowns)} with none` : ''}; ${r0(P.crowns)} now` : 'not reckoned',
      this_month: ahead.outlook.months[0] ? { crowns_after: r0(ahead.outlook.months[0].crowns), change: r0(ahead.outlook.months[0].income), pay: r0(ahead.outlook.months[0].pay) } : null,
      what_the_orders_change: bare ? effectsOf(bare, ahead.outlook, 6).map(e => plain(e.text)) : [],
      trouble: warn.filter(w => w.tone === 'bad').map(w => plain(w.text)), good: warn.filter(w => w.tone === 'good').map(w => plain(w.text)),
      charts: [purseChart(P.crowns, [{ name: 'With these orders', o: ahead.outlook }, ...(bare && differs ? [{ name: 'With no orders', o: bare, dashed: true }] : [])]), ...(food ? [food] : [])],
      cannot_see: 'Battles, theft, spells, markets swinging, and anything another house does.',
    },
    needs_an_eye: alarms(g, P).map(a => a.text),
    the_book: { intent: t.book.intent, this_month: t.book.entries.find(e => e.turn === g.turn)?.text || '' },
    how: 'This is the check before the seal. Say what is on the desk in a short list grouped by who gives it (not order by order), then the bill: what the orders do to the months ahead, with the chart of crowns with and without them if your client can draw. Name every warning and every order with a warning, and offer the fix. Say what is left open and that it is fine to leave it. Then write one or two lines in the book with write_in_book (what the house set out to do this month, and what to look for when the courier returns), read them to the player, and ask: "Shall I seal?" Seal only on a yes. After sealing, call show with what "orders" so the screen ends on the sealed month.',
  };
}

const HOW: Record<SitMode, string> = {
  sit: 'SIT WITH ME. Walk the month in its five beats, in order, one beat at a time: call beat for each as you reach it, follow its "how", and end each beat by asking whether to go on. You lead; the player decides. Keep every turn of yours short: the screen carries the pictures, so say only what a picture cannot. A sitting of ten to twenty minutes is the aim. The player may skip a beat, go back, or say "finish it for me", at which point you rule the rest in their name.',
  rule: 'RULE IN MY NAME. The player has no time this month. Take all five beats yourself without asking, by calling beat for each in order: read the courier, hold the plan against the book, then in the moves take the council\'s choice for every decision that is not a venture and that the book\'s limits allow, take the keeping whole (take with keep_house true), and run the check of the seal. Mend whatever the check warns of with peaceful orders. Never take a venture, send a letter, or change course unless the book\'s limits say in so many words that you may. Write the month into the book. Seal only if the player said to seal, or the limits say you may; otherwise leave the desk unsealed, which is carried out all the same when the courier rides. Then answer once, in under ten lines: what the courier brought, what you ordered and why, what the months ahead look like, and what you left for them (every venture, by name). Call show with what "orders" at the end.',
  call: 'AT MY CALL. No agenda: the player asks and you answer. Use on_screen to know what they are looking at when they say "this" or "here", and show to put on their screen what you speak of. You may still use beat for its material (it is the quickest way to the month\'s report, the open decisions, and the check). Before they seal, offer the check of the seal once.',
};

/** The month laid out for the start of a sitting: where things stand in each beat, and how the chosen way of sitting runs. */
export function overview(t: Table, mode: SitMode, describeLook: (l: Look | null) => unknown) {
  const { g, P, plan } = t, [rep] = lastReport(P), c = courseOf(P, plan), { moves, keeping } = split(g, P, plan);
  const slides = rep ? slidesOf(g, P, rep, P.reports[P.reports.length - 2]).filter(s => s.k !== 'end') : [];
  const failed = slides.find(s => s.k === 'failed'), done = new Set(t.sitting?.done || []);
  const state = (b: Beat) => (t.sitting?.beat === b ? 'in hand' : done.has(b) ? 'taken' : 'to come');
  return {
    month: dateStr(g), turn: g.turn, house: P.name, crowns: r0(P.crowns),
    courier: t.info.paused ? 'The host has stopped the clock.' : t.info.cadenceH > 0 ? `rides at ${new Date(t.info.nextAt).toISOString()} (UTC) and waits for no desk` : 'rides as soon as every desk has sealed',
    way_of_sitting: MODE_NAME[mode], how_it_runs: HOW[mode],
    the_three_ways: 'The player chooses how to take a month, and may change at any time: "sit with me" (the five beats together), "rule in my name" (you do it all and report), "at my call" (no agenda). If they have not said, ask which, in one line.',
    screen: describeLook(t.look),
    the_book: { what_the_house_is_trying_to_do: t.book.intent || 'nothing written yet', ...(t.book.limits ? { when_ruling_in_their_name: t.book.limits } : {}), last_month: t.book.entries.slice(-1).map(e => `${e.date}: ${e.text}`)[0] || 'no entry' },
    beats: BEATS.map(b => ({
      beat: b, name: BEAT_NAME[b], asks: BEAT_ASKS[b], state: state(b),
      at_a_glance: b === 'courier' ? (rep ? `${rep.date}: ${slides.length} stops${failed && failed.k === 'failed' ? `, ${failed.lines.length} orders failed` : ''}${slides.some(s => s.k === 'battle') ? `, ${slides.filter(s => s.k === 'battle').length} battles` : ''}${slides.some(s => s.tone === 'bad') ? `, bad news: ${slides.filter(s => s.tone === 'bad').map(s => s.title).join(', ')}` : ''}` : 'no courier has ridden yet')
        : b === 'course' ? `${c ? c.name : 'no course set'}; ${alarms(g, P).filter(a => a.tone === 'bad').length} things need an eye`
        : b === 'moves' ? (moves.length ? `${moves.length} ${moves.length === 1 ? 'decision is' : 'decisions are'} yours: ${moves.map(x => x.m.unitName).join(', ')}` : 'nothing needs you: the council can keep the month')
        : b === 'keeping' ? `${keeping.length} ${keeping.length === 1 ? 'order' : 'orders'} the council would give unasked`
        : `${P.orders.length} ${P.orders.length === 1 ? 'order' : 'orders'} on the desk, ${t.sealed ? 'sealed' : 'not sealed'}`,
    })),
    next: mode === 'call' ? 'Ask the player what they want to look at.' : `Call beat with "${BEATS.find(b => !done.has(b)) || 'seal'}".`,
  };
}

export function beatOut(t: Table, b: Beat, describeDesk: () => unknown[]) {
  return b === 'courier' ? courier(t) : b === 'course' ? course(t) : b === 'moves' ? moves(t) : b === 'keeping' ? keeping(t) : seal(t, describeDesk);
}

/** Takes the player's choices and, if asked, the whole keeping. Returns the desk's new orders and what was taken. */
export function take(g: Game, P: Position, plan: Plan, x: { options: string[]; keepHouse: boolean; except: string[] }): { orders: Order[]; taken: string[]; missing: string[]; ventures: string[] } {
  const desk = { ...P, orders: P.orders.map(o => ({ ...o, p: { ...o.p } })) } as Position, view = { ...g, pos: g.pos.slice() } as Game;
  view.pos[P.id] = desk;
  const taken: string[] = [], missing: string[] = [], ventures: string[] = [];
  const all = matters(view, desk, plan).flatMap(m => m.options.map(o => ({ m, o })));
  for (const key of x.options) {
    const hit = all.find(z => z.o.key === key);
    if (!hit) { missing.push(key); continue; }
    follow(desk, hit.o); taken.push(hit.o.title); if (hit.o.bold) ventures.push(hit.o.title);
  }
  if (x.keepHouse) {
    const out = new Set(x.except);
    // The keeping is what the council does unasked. A matter that is a move stays the player's unless they have answered it.
    for (let pass = 0; pass < 3; pass++) {
      const s = split(view, desk, plan), todo = s.keeping.filter(z => !out.has(z.m.key) && !out.has(String(z.m.unit)));
      if (!todo.length) break;
      for (const z of todo) { follow(desk, z.o); taken.push(z.o.title); }
    }
  }
  return { orders: desk.orders, taken, missing, ventures };
}

/** The council's quiet choice for every move still open: what an assistant ruling in the player's name would take. */
export const quietMoves = (g: Game, P: Position, plan: Plan) => split(g, P, plan).moves.flatMap(x => { const o = x.m.options.find(o => !o.bold && advised(o)); return o ? [o.key] : []; });
export { COURSES, calm };
