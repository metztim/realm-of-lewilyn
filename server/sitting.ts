import { atTheDoor, bearing, dateStr, defStr, dist, needOf, TALES, forceStr, forecast, forcesAt, hostile, locAt, ownChars, ownForces, ownLocs, soldiers, stockWeight, capacity, JOBLIST, STATNAME, stat, type Game, type Order, type Outlook, type Position, type Rumour } from '../src/engine/index';
import { CHAPTERS, WAYS, isChapter, isWay, journalled, mendStrategy, type Chapter, type Place, type TablePlan, type Way } from '../src/net/table';
import { COURSES, courseOf, coursesFor, goalsOf, wouldAdd, type Matter, type Plan } from '../src/ui/advisors';
import { agendaOf, choiceId, chapterOf, fillIn, findChoice, marksFor, openIn, mattersIn, questionOf, takePlan } from '../src/ui/matters';
import { AHEAD, aheadOf, warningsOf, whenOf, withOrders } from '../src/ui/ahead';
import { SEATS, SEAT_LIST, actsOf, idle, plannedActs, seatsOf, voiceOf } from '../src/ui/counsel';
import { plain, slidesOf } from '../src/ui/stops';
import { DONE, FIRSTS, ANEW, beatNow, hereOf, markOf, type Beat, type Here } from '../src/net/firsts';
import { ROLES, roleOf, waysFor } from '../src/net/roles';
import { ORDER_SCHEMA, bad, brief, checkOrder, eyeName, int, meanwhile, need, obj, orderOf, r0, type Aide, type Tool } from './clerk';
import { partOf } from './parts';

// The sitting: the tools by which an assistant and a player go through a month together. The assistant talks in its own
// chat and turns the player's screen to what it is talking about; the player answers in the chat or with a click, and
// each sees what the other did. A plan laid on the table is drawn on the screen and writes nothing until it is taken.

const PLACES = ['map', 'past', 'holding', 'force', 'character', 'people', 'house', 'door', 'word'];
/** Where a scene can be played: the room the house gathers in, the cell, the camp, or a far place as somebody saw it. */
const ROOMS = ['room', 'hall', 'tent', 'fire', 'way', 'camp', 'cell'], SIGHTS = ['ash', 'barrow', 'burning', 'city', 'drake', 'fair', 'field', 'host', 'hunger', 'inn', 'pyre', 'range', 'relic', 'rider', 'road', 'ruin', 'ships', 'siege', 'wolves'];
/** What can be opened inside a holding: each trade, and the places where orders are given. */
const PARTS = [...JOBLIST, 'keep', 'walls', 'market', 'barracks', 'plot'];

const SAY = { type: 'string', maxLength: 160, description: 'A line for the screen, spoken by the character named in speaker. One sentence, at most 160 characters, and never what the picture already shows.' };
const SPEAKER = { type: 'integer', description: 'The id of the character of the house who says it. Their face stands beside the line. Leave out for no face.' };

// ---------------------------------------------------------------- how each way of playing goes
const HOW: Record<Way, string> = {
  guided: 'Go through the six chapters in order: past, course, host, people, land, seal. For each, call turn_to, say in the chat what matters in two to four sentences, and ask one question. Where there is a real choice, lay it out with propose and let two of the house\'s people argue for different plans; where there is none, say so and move on. Take the host before the people and the people before the land: where the force goes decides who is free, and both decide what must be fed, armed, and paid. In people and land, offer what they would do unasked (they_would) as one plan and ask only what they would change; go into labour shares and taxes only if they want to. End with seal: what is still open, the months ahead, one line for the journal, and seal when they say so.',
  brief: 'Five minutes. Tell last month in three sentences with show on its one most telling moment. Then lay the question of the month on the table with propose, two or three plans, each spoken for by the one who wants it, and say which you would take and why. When they choose, decide, then fill_in for everything else, name in one sentence what was filled in, write the journal line, and ask whether to seal.',
  steward: 'The player has no time this month and has given you leave for everything peaceful. Do not ask questions first. Read what you were given, decide by the strategy, fill_in the rest, and check the months ahead. Then report in three lines: what happened, what you ordered, and the one venture or danger you left for them. Start no fight and no march towards one, write no letters, and seal only if they told you to.',
  free: 'No order of business. Follow the player. Still turn the screen to whatever you are talking about, still lay choices out with propose, and if they ask what is left, look_at_table says which chapters are open.',
};

const signs = (g: Game, P: Position, base: Outlook, orders: Order[]) => marksFor(g, P, base, orders, 6).map(x => x.title);
function choicesOf(g: Game, P: Position, base: Outlook, m: Matter, max = 6) {
  const seats = seatsOf(g, P);
  return m.options.slice(0, max).map(o => ({ choice: choiceId(m, o), do: o.title, why: o.why, seat: `${o.seat}${seats[o.seat] ? `, ${seats[o.seat]!.name} (C${seats[o.seat]!.id})` : ''}`, changes: signs(g, P, base, o.orders), ...(o.bold ? { bold: true } : {}), ...(o.score >= 5 && !o.bold ? { they_would: true } : {}) }));
}
const decision = (g: Game, P: Position, base: Outlook, m: Matter, max?: number) => ({ decision: m.ask, about: m.unitName, settled: m.settled, choices: choicesOf(g, P, base, m, max) });
const planOf = (a: Aide): Plan => { const s = a.strategy(); return { course: s.course, goals: s.goals }; };

function strategyOf(a: Aide, g: Game, P: Position) {
  const s = a.strategy(), plan = planOf(a), c = courseOf(P, plan), ah = aheadOf(g, P), goals = goalsOf(g, P);
  return {
    course: c ? { id: c.id, name: c.name, means: c.means(roleOf(P.arch)) } : 'none set yet', note: s.note || 'nothing written yet',
    goals: goals.filter(x => x.course === plan.course || plan.goals.includes(x.id)).map(x => ({ id: x.id, goal: x.title, now: x.now, target: x.target, ...(x.id in ah.eta ? { reached: whenOf(ah.eta[x.id]) } : {}) })),
    journal: s.journal.slice(-8).map(j => `${j.date}: ${j.text}`),
  };
}
/** A row of the report without the clerks' marks. */
const tidy = (row: Record<string, string | number>) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === 'string' ? plain(v) : v]));
const troubles = (o: Outlook) => warningsOf(o).map(w => w.text);

const SURE = ['', 'talk of the road, from nobody who was there', 'second hand', 'from one who was there'];
/** Word of a far place, as it was told. It may be old, misplaced, or untrue, and nothing here says which. */
export const wordOf = (g: Game, P: Position, r: Rumour) => { const h = g.forces[P.home]; return { rumour: r.id, about: TALES[r.k].title, words: r.t, told_by: r.by, how_sure: SURE[r.trust], months_old: r.ago, lies: h ? `${bearing(g, P, r.x, r.y)}, about ${dist(h.x, h.y, r.x, r.y)} provinces` : 'far off', somewhere_within: `${r.r} provinces of ${r.x},${r.y}`, ...(r.voices > 1 ? { heard_from: `${r.voices} people` } : {}), ...(r.state ? { settled: r.state === 'true' ? 'it proved true' : 'it was never so' } : {}) }; };
/** Whoever is waiting for an answer this month, and what each answer asks of the die or the purse. */
export function doorOf(g: Game, P: Position) {
  const D = atTheDoor(g, P); if (!D) return undefined; const given = P.orders.find(o => o.code === 'B21');
  return {
    title: D.title, who: `${D.name}, ${D.folk}`, where: D.at === 'hall' ? 'at the door' : 'on the road', scene: D.t,
    answers: D.answers.map(a => ({ answer: a.i, say: a.l, ...(a.who ? { done_by: `${a.who.name} (C${a.who.id})` } : {}), ...(a.odds != null ? { needs: `${needOf(a.odds)} or better on a d20`, chance: `${a.odds}%` } : { needs: 'nothing: it simply happens' }), ...(a.cost ? { costs: a.cost } : {}), ...(a.dear ? { cannot_afford: true } : {}) })),
    given: given ? D.answers[Number(given.p.answer)]?.l : 'no answer yet', to_answer: 'Order B21 with who 0 and p {answer: n}, by decide. Tell the scene as a scene, and never say what an answer would bring: nobody knows.',
  };
}
/** Where last month's change in the chest came from. */
const purse = (s: { income: number | null; pay: number; made: { name: string; n: number }[] }) => {
  const other = s.income == null ? 0 : s.income - s.made.reduce((n, x) => n + x.n, 0) + s.pay;
  return { from_holdings: Object.fromEntries(s.made.map(x => [x.name, x.n])), pay: -s.pay, ...(other ? { [other > 0 ? 'spoils_sales_gifts' : 'works_purchases_fees_this_once']: other } : {}) };
};
/** What a chapter needs: its facts, and the choices open in it. */
function chapterFacts(a: Aide, ch: Chapter): Record<string, unknown> {
  const { g, P } = need(a), plan = planOf(a), ms = agendaOf(g, P, plan), base = forecast(g, P.id, P.orders, AHEAD);
  if (ch === 'past') {
    const r = P.reports[P.reports.length - 1]; if (!r) return { note: 'No report has come yet.' };
    return {
      report: `${r.date}, turn ${r.turn}`,
      stops: slidesOf(g, P, r, P.reports[P.reports.length - 2]).map((s, i) => ({
        stop: i, title: s.title, what: s.kicker, ...(s.tone && s.tone !== 'info' ? { tone: s.tone } : {}),
        ...(s.k === 'purse' ? { crowns: s.crowns, change: s.income, ...purse(s), renown: s.renown, rank: s.rank } : {}),
        ...(s.k === 'battle' ? { sides: s.fight.names, began: s.fight.n0, left: s.fight.left, end: s.fight.end } : {}),
        ...('row' in s ? { now: tidy(s.row), before: s.prev && tidy(Object.fromEntries(Object.entries(s.prev).filter(([k, v]) => s.row[k] !== v))) } : {}),
        ...(s.k === 'people' ? { folk: s.folk.filter(f => f.lines.length).map(f => f.lines.map(l => l.t).join(' ')) } : {}),
        ...(s.k === 'word' ? { word: P.rumours?.filter(x => x.id === s.id).map(x => wordOf(g, P, x))[0] } : {}),
        ...(s.k === 'people' && r.rolls?.length ? { dice: r.rolls.map(x => `${x.who}, to ${x.what}: needed ${x.need}, threw ${x.d}`) } : {}),
        ...(s.k === 'news' ? { cries: s.cries.slice(0, 8).map(l => l.t) } : {}),
        ...(s.k === 'watch' ? { seen: s.rows.map(tidy) } : {}),
        ...('lines' in s && s.lines.length ? { lines: s.lines.slice(0, 6).map(l => `${l.tone === 'bad' ? '(bad) ' : l.tone === 'good' ? '(good) ' : ''}${l.t}`) } : {}),
      })),
      waiting_for_an_answer: doorOf(g, P),
      to_show_one: 'show {what: "past", stop: n}. The screen draws the numbers; you say what they mean.',
    };
  }
  if (ch === 'course') {
    const q = questionOf(g, P, ms, base);
    return {
      strategy: strategyOf(a, g, P), courses: coursesFor(P).map(c => ({ id: c.id, name: c.name, about: c.blurb })),
      goals_to_add: goalsOf(g, P).filter(x => x.course !== plan.course && !plan.goals.includes(x.id)).map(x => ({ id: x.id, goal: x.title, now: x.now, target: x.target })),
      months_ahead: base.months.map(m => ({ month: m.date.split(',')[0], crowns: r0(m.crowns), food: m.holdings.reduce((s, h) => s + h.food, 0), pay: r0(m.pay) })), trouble: troubles(base),
      question_of_the_month: q ? { ask: q.ask, why: q.why, choices: choicesOf(g, P, base, { ...q.m, options: q.options }) } : 'Nothing presses. Ask what they would like to try.',
    };
  }
  if (ch === 'host') {
    const threats = Object.values(g.forces).filter(f => f.type === 'field' && f.x >= 0 && hostile(g, P.id, f.pos) && ownForces(g, P.id).some(o => Math.max(Math.abs(o.x - f.x), Math.abs(o.y - f.y)) <= 5));
    return {
      forces: ownForces(g, P.id).filter(f => f.type === 'field').map(f => { const L = locAt(g, f.x, f.y), n = soldiers(f); return { id: f.id, name: f.name, at: L ? L.name : [f.x, f.y], soldiers: n, strength: r0(forceStr(g, f)), months_of_food: n ? +((f.stock.food || 0) / n).toFixed(1) : 'none eaten', overburdened: stockWeight(f) > capacity(g, f) || undefined, orders: P.orders.filter(o => o.who === f.id).map(o => brief(g, o)) }; }),
      walls_at_home: ownLocs(g, P.id).map(L => ({ id: L.id, name: L.name, garrison: soldiers(L), walls: L.loc!.walls, defence: r0(defStr(g, L)), under_siege: !!L.loc!.siege })),
      enemies_near: threats.map(f => ({ id: f.id, name: f.name, of: g.pos[f.pos]?.name, at: [f.x, f.y], strength: r0(forceStr(g, f)), last_seen_turn: P.seen[f.id]?.turn })),
      decisions: mattersIn(ms, 'host').map(m => decision(g, P, base, m, 7)), trouble: troubles(base),
    };
  }
  if (ch === 'people') return {
    people: ownChars(g, P.id).map(c => ({ id: c.id, name: c.name, role: c.role, state: c.state, wounds: r0(c.wounds) || undefined, in: g.forces[c.force]?.name, good_at: Object.keys(STATNAME).map(k => [STATNAME[k], stat(c, k)] as const).filter(x => x[1] > 0).sort((x, y) => y[1] - x[1]).slice(0, 3).map(x => `${x[0]} ${x[1]}`), free_actions: actsOf(c) - plannedActs(P, c), orders: P.orders.filter(o => o.who === c.id).map(o => brief(g, o)) })),
    decisions: mattersIn(ms, 'people').map(m => decision(g, P, base, m, 5)),
  };
  if (ch === 'land') return {
    holdings: ownLocs(g, P.id).map(L => { const h = base.months[0]?.holdings.find(x => x.id === L.id); return { id: L.id, name: L.name, people: r0(L.loc!.pop), prosperity: r0(L.loc!.prosperity), unrest: r0(L.loc!.unrest), food: r0(L.stock.food || 0), food_made: h && r0(h.made), food_eaten: h && r0(h.eaten), labour_percent: L.loc!.alloc, tax: L.loc!.tax, rations: L.loc!.rations, works: L.loc!.works.map(w => `${w.kind} ${r0(100 * w.done / Math.max(1, w.need))}%`), steward: g.chars[L.loc!.steward]?.name || 'none', orders: P.orders.filter(o => o.who === L.id).map(o => brief(g, o)) }; }),
    decisions: mattersIn(ms, 'land').map(m => decision(g, P, base, m, 6)), trouble: troubles(base),
    finer: 'Labour shares can be set to the last hand: order P1 with p.alloc, percent by job, adding up to 100. Try one with propose before you decide.',
  };
  return {
    orders: P.orders.map(o => { const c = checkOrder(g, P, o, P.orders); return { uid: o.uid, says: brief(g, o), ...(c.warnings ? { warnings: c.warnings } : {}) }; }),
    without_orders: idle(g, P).map(i => `${i.name}: ${i.note}`),
    they_would_add: wouldAdd(g, P, plan).map(x => x.o.title),
    months_ahead: base.months.map(m => ({ month: m.date.split(',')[0], crowns: r0(m.crowns), food: m.holdings.reduce((s, h) => s + h.food, 0) })), trouble: troubles(base),
    sealed: a.desk().sealed, then: 'fill_in for what is open, a journal line with seal_orders, and seal only at their word.',
  };
}

/** A number that only rises, so a desk turns its screen once for each time it was asked to. */
const next = (a: Aide) => a.table().rev + 1;
function sayOf(a: Aide, g: Game, P: Position, x: any) {
  const t = String(x.say ?? '').trim(); if (!t) return {};
  const who = int(x.speaker, 0), c = g.chars[who];
  if (who && (!c || c.pos !== P.id)) bad(`speaker must be the id of a character of this house. ${who} is not. Leave it out to speak as yourself.`);
  return { say: { n: next(a), who, text: t.slice(0, 160) } };
}
const heard = (a: Aide) => (a.eye() ? undefined : 'Their desk is not open just now, so nobody sees this yet. It is there when they open it.');

/** Plans with their months laid out, for the chat to draw. */
export function planCard(g: Game, P: Position, question: string, plans: TablePlan[], o: { taken?: string; months?: number; alone?: boolean } = {}) {
  const n = o.months || AHEAD, larder = r0(ownForces(g, P.id).reduce((s, f) => s + (f.loc ? f.stock.food || 0 : 0), 0));
  const row = (x: Outlook) => ({ crowns: [r0(x.crowns), ...x.months.map(m => r0(m.crowns))], food: [larder, ...x.months.map(m => m.holdings.reduce((s, h) => s + h.food, 0))], trouble: warningsOf(x).filter(w => w.tone === 'bad').map(w => ({ month: w.month + 1, text: w.text })) });
  const base = forecast(g, P.id, P.orders, n), empty = { ...P, orders: [] } as Position;
  return {
    card: 'plans', question, taken: o.taken || '', months: ['Now', ...base.months.map(m => m.date.split(',')[0])], as_it_stands: row(base),
    plans: plans.map(p => ({ key: p.key, name: p.name, line: p.line, speaker: g.chars[p.who]?.name || '', changes: p.marks.map(m => m.title), ...row(forecast(g, P.id, withOrders(o.alone ? empty : P, p.orders), n)) })),
  };
}

/** What the player might answer, or what stands on the screen for them to pick. */
const saidIn = (b: Beat, x: Here) => (b.talk?.(x) || []).filter(z => z.deed !== 'skip').map(z => z.l);
/** The scene in which the player is being shown round, for the assistant to lead. */
function roundOf(a: Aide, g: Game, P: Position) {
  const role = roleOf(P.arch), info = a.info(), mine = info.seats.find(s => s.pos === P.id), due = info.cadenceH > 0 ? `at ${new Date(info.nextAt).toISOString()} (UTC)` : info.seats.filter(s => s.alive).length > 1 ? 'when every desk has sealed' : '';
  const x = hereOf(g, P, role, a.strategy(), { shared: true, seated: !!mine?.aide || true, due }), b = beatNow(x); if (!b) return { x, scene: null };
  const list = ANEW.includes(b) ? ANEW : FIRSTS[role.id].filter(z => z.month === b.month && !z.aside), answers = saidIn(b, x);
  return { x, scene: {
    scene: b.id, of: list === ANEW ? 'a short look about for a house that was here before' : `month ${b.month} of the first four, scene ${Math.max(1, list.indexOf(b) + 1)} of ${list.length}`,
    what_they_should_come_away_with: b.teach, the_screen_says: b.say(x), ...(answers.length ? { answers_on_the_screen: answers } : {}),
    it_is_over_when: b.until ? 'they have done it, by a click or by your hand. The next scene then begins by itself.' : 'they have answered. If they click an answer the next scene begins by itself; if they answer you, call show_round with next.',
  } };
}

export const SITTING: Tool[] = [
  { name: 'sit_down', title: 'Sit down to the month', write: true, inputSchema: obj({ way: { type: 'string', enum: WAYS.map(w => w.id), description: 'How the player wants to play this month: guided (step by step), brief (one big question, the house\'s people do the rest), steward (do it all for me), free (just talk). Leave out if they have not said: the answer gives the way they last chose.' } }),
    description: 'Start here whenever you and the player sit down to a month. One call gives you the part you play in this house, the strategy and the journal, what happened last month, who advises and how each speaks, the question of the month with its choices, what is open, and how to run the way of playing they chose. It also turns the player\'s screen to last month. For a player in their first months it gives the scene they are being shown round in, for you to lead.',
    run(a, x) {
      const info = a.info(); if (!a.view()) return { chronicle: info.name, status: info.status, note: 'The chronicle has not opened yet.' };
      const { g, P } = need(a);
      if (x.way !== undefined) { if (!isWay(x.way)) bad(`way is one of ${WAYS.map(w => w.id).join(', ')}.`); a.resolve(mendStrategy(a.strategy(), { way: x.way })); }
      const s = a.strategy(), way: Way = s.way || 'brief', plan = planOf(a), ms = agendaOf(g, P, plan), base = forecast(g, P.id, P.orders, AHEAD), q = questionOf(g, P, ms, base), seats = seatsOf(g, P), head = ownChars(g, P.id).find(c => c.main);
      // while they are shown round, the screen turns itself to each scene
      const round = roundOf(a, g, P).scene;
      a.lay(round ? { chapter: 'past' } : { chapter: 'past', show: { n: next(a), what: way === 'free' ? 'map' : 'past', stop: 0 } });
      const manners = new Set<string>();
      return {
        your_part: partOf(g, P),
        ...(round ? { showing_round: { ...round, how: 'They are new to this. Before anything else, lead them through these scenes, one at a time, in your part and in your own words: say it better than the screen does, answer what they ask, and never give them the rules in a lump. The screen turns to each place, points at what you speak of, and hides what nobody has explained yet. When they would rather find their own way, call show_round with stop. The rest of this answer can wait until they are through.' } } : {}),
        chronicle: info.name, date: dateStr(g), turn: g.turn, courier: info.paused ? 'the clock is stopped' : info.cadenceH > 0 ? `rides at ${new Date(info.nextAt).toISOString()} (UTC)` : 'rides when every desk has sealed', sealed: a.desk().sealed, orders_on_the_desk: P.orders.length, ...(a.desk().sealed ? { already_sealed: 'This month is sealed and waits for the courier. Say so first. They can still look back, talk strategy, or break the seal to change something.' } : {}),
        way: { id: way, name: WAYS.find(w => w.id === way)!.name, chosen: !!s.way, ...(s.way ? {} : { ask: 'They have not said how they like to play. Unless their words already tell you, name the four ways in one line, say you would begin with this one, and pass their answer to sit_down.' }), how: HOW[way], others: s.way ? undefined : waysFor(roleOf(P.arch)).map(w => `${w.id}: ${w.name}. ${w.line}`) },
        strategy: strategyOf(a, g, P),
        house: { name: P.name, head: head?.name, crowns: r0(P.crowns), when_the_month_ends: r0(base.months[0]?.crowns ?? P.crowns), renown: P.renown, holdings: ownLocs(g, P.id).map(L => `${L.name} (F${L.id})`), forces: ownForces(g, P.id).filter(f => f.type === 'field').map(f => `${f.name} (F${f.id}), ${soldiers(f)} soldiers${forcesAt(g, f.x, f.y).some(z => z.type === 'location') ? ` at ${locAt(g, f.x, f.y)?.name}` : ''}`), people: ownChars(g, P.id).length },
        advisers: SEAT_LIST.map(k => ({ seat: k, cares_for: SEATS[k].cares, id: seats[k]?.id, voice: seats[k] ? voiceOf(seats[k]!, manners) : 'empty' })),
        last_month: chapterFacts(a, 'past'), trouble_ahead: troubles(base),
        question_of_the_month: q ? { ask: q.ask, why: q.why, choices: choicesOf(g, P, base, { ...q.m, options: q.options }) } : 'Nothing presses this month.',
        still_open: Object.fromEntries((['host', 'people', 'land'] as Chapter[]).map(c => [c, openIn(ms, c).map(m => m.unitName)])),
        waiting_for_an_answer: doorOf(g, P),
        word_from_afar: (P.rumours || []).filter(r => !r.state).slice(-4).map(r => wordOf(g, P, r)),
        screen: heard(a) || (round ? 'Their desk is open, and the scene is on it.' : 'Their desk is open and has turned to last month.'),
      };
    } },

  { name: 'turn_to', title: 'Turn to a chapter of the month', write: true, inputSchema: obj({ chapter: { type: 'string', enum: CHAPTERS.map(c => c.id) }, say: SAY, speaker: SPEAKER }, ['chapter']),
    description: 'Turns the player\'s screen to one chapter of the month and gives you all it needs: the facts, every open decision, and the choices in each with what they change and an id for propose and decide. Chapters, in the order that works best: past (what happened), course (the strategy and the question of the month), host (where forces go), people (who does what), land (holdings), seal (the last check).',
    run(a, x) {
      if (!isChapter(x.chapter)) bad(`chapter is one of ${CHAPTERS.map(c => c.id).join(', ')}.`);
      const { g, P } = need(a), ch = x.chapter as Chapter, n = next(a), c = CHAPTERS.find(z => z.id === ch)!;
      const force = ownForces(g, P.id).find(f => f.type === 'field'), hold = ownLocs(g, P.id)[0];
      a.lay({ chapter: ch, plans: [], question: '', taken: null, show: ch === 'past' ? { n, what: 'past', stop: 0 } : ch === 'people' ? { n, what: 'people' } : ch === 'land' && hold ? { n, what: 'holding', id: hold.id } : { n, what: 'map', ...(ch === 'host' && force ? { id: force.id, x: force.x, y: force.y } : {}) }, ...sayOf(a, g, P, x) });
      const at = CHAPTERS.findIndex(z => z.id === ch), nx = CHAPTERS[at + 1];
      return { chapter: ch, asks: c.ask, ...chapterFacts(a, ch), next_chapter: nx ? nx.id : 'none: this is the last', screen: heard(a) };
    } },

  { name: 'show', title: 'Show something on the player\'s screen', write: true, inputSchema: obj({ what: { type: 'string', enum: PLACES, description: 'map takes x and y, or the id of a force or holding to centre on. past takes stop, from the past chapter. holding may take part, to open one trade or place there with its settings beside the picture. door is whoever waits for an answer this month. word is a thing told of a far place, by its rumour id: the chart turns to where it is said to be.' }, id: { type: 'integer', description: 'The holding, force, character, or rumour.' }, part: { type: 'string', enum: PARTS }, x: { type: 'integer' }, y: { type: 'integer' }, stop: { type: 'integer' }, say: SAY, speaker: SPEAKER }, ['what']),
    description: 'Turns the player\'s screen to a place, a force, a holding, a character, or a moment of last month, with a line spoken by someone of the house if you give one. Do this whenever you begin to talk about something, so they see it while you say what it means. It changes nothing in the game.',
    run(a, x) {
      const { g, P } = need(a), what = String(x.what) as Place, id = int(x.id, 0), f = g.forces[id], c = g.chars[id], part = what === 'holding' && PARTS.includes(String(x.part)) ? String(x.part) : '';
      if (!PLACES.includes(what)) bad(`what is one of: ${PLACES.join(', ')}.`);
      if (what === 'holding' && !(f && f.pos === P.id && f.type === 'location')) bad('id must be one of your holdings. For a place that is not yours, show the map there.');
      if (what === 'force' && !(f && f.pos === P.id && f.type === 'field')) bad('id must be one of your field forces.');
      if (what === 'character' && !(c && c.pos === P.id)) bad('id must be one of your characters.');
      if (what === 'door' && !atTheDoor(g, P)) bad('Nobody is waiting for an answer this month.');
      if (what === 'word' && !P.rumours?.some(r => r.id === id)) bad('id must be a rumour this house has heard. sit_down lists the latest.');
      let at: { x?: number; y?: number } = {};
      if (what === 'map') { if (f && f.x >= 0) at = { x: f.x, y: f.y }; else if (x.x !== undefined && x.y !== undefined) at = { x: int(x.x, 0), y: int(x.y, 0) }; if (at.x !== undefined && !(at.x >= 0 && at.x < g.w && at.y! >= 0 && at.y! < g.h)) bad(`${at.x},${at.y} is off the map.`); }
      a.lay({ show: { n: next(a), what, ...(id ? { id } : {}), ...(part ? { part } : {}), ...at, ...(what === 'past' ? { stop: Math.max(0, int(x.stop, 0)) } : {}) }, ...sayOf(a, g, P, x) });
      return { shown: what, screen: heard(a) || 'They see it now.' };
    } },

  { name: 'tell', title: 'Play a scene on the player\'s screen', write: true, inputSchema: obj({
    text: { type: 'string', maxLength: 320, description: 'What is said, in the voice of whoever says it: one to three sentences, as they would be spoken. Nothing the picture shows, and no numbers beyond one.' },
    speaker: SPEAKER, as: { type: 'string', enum: ['door', 'teller'], description: 'Instead of a character of the house: door is the one who waits for an answer this month, teller is whoever told a rumour (give rumour).' }, rumour: { type: 'integer' },
    place: { type: 'string', enum: ['here', ...ROOMS, ...SIGHTS], description: 'Where it is played. room is the place this house gathers in; the later ones are far places as somebody saw them, for a vision, a memory, or a story. Leave out, or here, to leave the screen where it is.' },
    cast: { type: 'array', items: { type: 'integer' }, maxItems: 7, description: 'Characters of the house who stand there. The one who speaks is lit. Leave out for the speaker alone.' },
    answers: { type: 'array', items: { type: 'string', maxLength: 60 }, maxItems: 3, description: 'Up to three things the player might say to it, short and in their mouth. They can always say something else. Leave out where nothing is asked.' } }, ['text']),
    description: 'Plays a short scene on the player\'s screen: a painted place, whoever stands in it, one of them speaking, and what the player may answer with a click or in words of their own. This is how you make the month feel lived: a councillor asks for a word, a companion wants something, a far place is seen in the smoke. It changes nothing in the game. When you have asked something, follow it with listen.',
    run(a, x) {
      const { g, P } = need(a), text = String(x.text ?? '').trim().slice(0, 320); if (!text) bad('text is what is said.');
      const who = int(x.speaker, 0), c = g.chars[who]; if (who && (!c || c.pos !== P.id)) bad(`speaker must be the id of a character of this house. ${who} is not. Leave it out to speak as yourself.`);
      const D = x.as === 'door' ? atTheDoor(g, P) ?? bad('Nobody is waiting for an answer this month.') : null, r = x.as === 'teller' ? P.rumours?.find(z => z.id === int(x.rumour, 0)) ?? bad('rumour must be one this house has heard. sit_down lists the latest.') : null;
      const guest = D ? { name: D.name, race: D.race, trade: D.folk } : r ? { name: '', race: r.race, trade: r.by } : undefined, place = String(x.place || 'here'); if (place !== 'here' && !ROOMS.includes(place) && !SIGHTS.includes(place)) bad(`place is one of: here, ${ROOMS.join(', ')}, ${SIGHTS.join(', ')}.`);
      const cast = (Array.isArray(x.cast) ? x.cast.map((n: unknown) => int(n, 0)) : who ? [who] : []).filter((n: number) => g.chars[n]?.pos === P.id && g.chars[n].state === 'ok').slice(0, 7), talk = (Array.isArray(x.answers) ? x.answers : []).map((t: unknown) => String(t).trim().slice(0, 60)).filter(Boolean).slice(0, 3), n = next(a);
      a.lay({ ...(place === 'here' ? {} : { show: { n, what: 'stage' as const, ...(place === 'room' ? {} : { art: place }), ...(cast.length ? { cast } : {}) } }), say: { n, who: guest ? 0 : who, text, ...(guest ? { guest } : {}), ...(talk.length ? { talk } : {}) } });
      return { told: true, ...(talk.length ? { then: 'Call listen, to hear what they answer at the screen. If they are quiet, ask in the chat.' } : {}), screen: heard(a) || 'They see and hear it now.' };
    } },

  { name: 'listen', title: 'Wait for the player at the screen', inputSchema: obj({ seconds: { type: 'integer', minimum: 5, maximum: 50, description: '30 if left out.' } }),
    description: 'Waits until the player answers, takes a card, gives an order, turns a page, or seals at the screen, and tells you what it was. Use it after tell, propose, or show_round while their desk is open, so that the two of you can go on at the screen without a word typed in the chat. After two quiet rounds, stop: say in the chat what you are waiting for, and end your turn.',
    async run(a, x) {
      need(a); const soon = meanwhile(a, false); if (soon.length) return { heard: soon };
      if (!a.eye()) return { heard: [], note: 'Their desk is not open just now, so there is nobody to hear. Go on in the chat.' };
      const h = await a.hark(Math.min(50, Math.max(5, int(x.seconds, 30))) * 1000), what = h.heard ? meanwhile(a, false) : [];
      return what.length ? { heard: what, ...(roundOf(a, need(a).g, need(a).P).scene ? { showing_round: roundOf(a, need(a).g, need(a).P).scene } : {}) } : { heard: [], quiet_rounds: h.quiet, note: h.quiet >= 2 ? 'They are quiet. Say in the chat what you are waiting for, and end your turn.' : 'Nothing yet. They may be reading.' };
    } },

  { name: 'show_round', title: 'Show a newcomer round', write: true, inputSchema: obj({ next: { type: 'boolean', description: 'true when the scene has been played and the next should begin.' }, stop: { type: 'boolean', description: 'true when they would rather find their own way. Everything is then on their table at once.' }, again: { type: 'boolean', description: 'true to be shown the new table again from the start, briefly.' } }),
    description: 'The first months of a new house are shown in short scenes, and the screen fills up as things are explained. This gives you the scene that is on: what the player should come away with, what the screen says, and what they may answer. Say it in your own words and in your part, answer their questions, then go on with next.',
    run(a, x) {
      const { g, P } = need(a), was = roundOf(a, g, P), keep = (first: string) => { a.resolve(mendStrategy(a.strategy(), { first })); a.lay({}); };
      if (x.stop) { keep(markOf(DONE, was.x)); return { done: true, note: 'They find their own way from here. Everything is on their table.' }; }
      if (x.again) { keep('anew@0'); return { ...roundOf(a, g, P).scene, screen: heard(a) }; }
      if (x.next && was.scene) keep(markOf(was.scene.scene, was.x));
      const on = x.next ? roundOf(a, g, P).scene : was.scene;
      return on ? { ...on, screen: heard(a) || 'The screen has turned to it.' } : { done: true, note: P.reports.length > 5 ? 'They know their way about.' : 'That was all for this month. Go on with the month itself, or let them seal it.' };
    } },

  { name: 'propose', title: 'Lay plans on the table', write: true, inputSchema: obj({
    question: { type: 'string', maxLength: 140, description: 'The question the plans answer, as the player would ask it.' },
    plans: { type: 'array', minItems: 1, maxItems: 3, items: { type: 'object', additionalProperties: false, required: ['name'], properties: { name: { type: 'string', maxLength: 40, description: 'Two to five words.' }, line: { type: 'string', maxLength: 140, description: 'Why, in one sentence, in the voice of the one who speaks for it.' }, speaker: { type: 'integer', description: 'The character who speaks for this plan.' }, choices: { type: 'array', items: { type: 'string' }, description: 'Choice ids from turn_to or sit_down.' }, orders: { type: 'array', items: ORDER_SCHEMA, maxItems: 60, description: 'Any other orders, written out.' } } } },
    say: SAY, speaker: SPEAKER }, ['question', 'plans']),
    description: 'Lays one to three plans on the table. The player sees them as cards, with the marches drawn on the map, and can take one with a click; or they answer you in the chat and you call decide. Nothing is ordered until then. The answer compares the plans over six months, with warnings for anything that would fail. Use one plan to offer a set of assignments, two or three where there is a real choice.',
    run(a, x) {
      const { g, P } = need(a); if (!Array.isArray(x.plans) || !x.plans.length) bad('plans is a list of one to three plans.');
      const ms = agendaOf(g, P, planOf(a)), base = forecast(g, P.id, P.orders, AHEAD), missing: string[] = [];
      const plans: TablePlan[] = x.plans.slice(0, 3).map((q: any, i: number) => {
        const orders: Order[] = [];
        for (const id of Array.isArray(q.choices) ? q.choices.map(String) : []) { const hit = findChoice(ms, id); if (hit) orders.push(...hit.o.orders.map(o => ({ ...o, uid: 0 }))); else missing.push(id); }
        for (const o of Array.isArray(q.orders) ? q.orders : []) orders.push(orderOf(o));
        const who = int(q.speaker, 0);
        return { key: 'ABC'[i], name: String(q.name || `Plan ${'ABC'[i]}`).slice(0, 40), line: String(q.line || '').slice(0, 140), who: g.chars[who]?.pos === P.id ? who : 0, orders, marks: marksFor(g, P, base, orders, 5) };
      });
      if (missing.length) bad(`These choices are not on offer now: ${missing.join(', ')}. Call turn_to for the choices as they stand.`);
      a.lay({ question: String(x.question || '').slice(0, 140), plans, taken: null, ...sayOf(a, g, P, x) });
      const after = (p: TablePlan) => { const all = withOrders(P, p.orders); return p.orders.flatMap(o => checkOrder(g, P, o, all).warnings || []); };
      const card = planCard(g, P, String(x.question || ''), plans);
      return { ...card, plans: card.plans.map((p, i) => ({ ...p, orders: plans[i].orders.map(o => brief(g, o)), warnings: after(plans[i]) })), next: 'Say which you would take and why, then wait for their answer. They may also click a plan on the screen.', screen: heard(a) };
    },
    card: (_a, _x, out) => out },

  { name: 'decide', title: 'Carry out a decision', write: true, inputSchema: obj({ plan: { type: 'string', enum: ['A', 'B', 'C'], description: 'A plan on the table.' }, choices: { type: 'array', items: { type: 'string' }, description: 'Choice ids, when no plan was laid out.' }, orders: { type: 'array', items: ORDER_SCHEMA, maxItems: 100 }, remove: { type: 'array', items: { type: 'integer' }, description: 'Uids of orders to take off the desk.' } }),
    description: 'Writes what the player decided on the desk: a plan from the table, choices by id, or orders written out. Only at their word, given in the chat, or for everything peaceful when they asked you to take the month for them. The screen shows it at once, and any of it can be changed until the courier rides.',
    run(a, x) {
      const { g, P } = need(a), t = a.table(), before = t.taken; let key = '', orders: Order[] = [], name = '';
      if (a.info().status !== 'running') bad('The chronicle is not open for orders.');
      if (x.plan) { const p = t.plans.find(q => q.key === x.plan) ?? bad(`There is no plan ${x.plan} on the table.`); key = p.key; name = p.name; orders = p.orders; }
      if (Array.isArray(x.choices)) { const ms = agendaOf(g, P, planOf(a)); for (const id of x.choices.map(String)) orders = [...orders, ...(findChoice(ms, id) ?? bad(`The choice ${id} is not on offer now. Call turn_to for the choices as they stand.`)).o.orders]; }
      if (Array.isArray(x.orders)) orders = [...orders, ...x.orders.map(orderOf)];
      const gone = new Set((Array.isArray(x.remove) ? x.remove : []).map((u: unknown) => int(u, -1)));
      if (!orders.length && !gone.size) bad('Name a plan, some choices, or orders.');
      const desk = { orders: P.orders.filter(o => !gone.has(o.uid)).map(o => ({ ...o })) } as Position;
      const uids = takePlan(desk, { orders }, key && before && before.key !== key ? before : null);
      a.put({ turn: g.turn, orders: desk.orders });
      if (key) a.lay({ taken: { key, uids, by: 'assistant' } });
      const after = need(a);
      return { done: name || `${orders.length} orders`, desk: after.P.orders.map(o => { const c = checkOrder(after.g, after.P, o, after.P.orders); return { uid: o.uid, says: brief(after.g, o), ...(c.warnings ? { warnings: c.warnings } : {}) }; }), trouble: troubles(forecast(after.g, after.P.id, after.P.orders, AHEAD)) };
    } },

  { name: 'fill_in', title: 'Let the house see to the rest', write: true, inputSchema: obj({ chapter: { type: 'string', enum: ['host', 'people', 'land'], description: 'Only this chapter. Leave out for everything still open.' } }),
    description: 'Those who advise the house give their own peaceful orders for whatever is still open, by the course the house has set: study, drill, building, labour, sales. They never start a fight or march towards one, and they leave every order already on the desk alone. Use it when the player says to do the rest, or has asked you to take the month.',
    run(a, x) {
      const { g, P } = need(a); if (a.info().status !== 'running') bad('The chronicle is not open for orders.');
      const said = fillIn(g, P, planOf(a), isChapter(x.chapter) ? x.chapter : undefined);
      if (said.length) a.put({ turn: g.turn, orders: P.orders });
      const after = need(a);
      return { filled_in: said, still_open: idle(after.g, after.P).map(i => `${i.name}: ${i.note}`), trouble: troubles(forecast(after.g, after.P.id, after.P.orders, AHEAD)) };
    } },

  { name: 'set_strategy', title: 'Write down the strategy', write: true, inputSchema: obj({ course: { type: 'string', enum: COURSES.map(c => c.id), description: 'The course the house serves. The course chapter lists what each means.' }, goals: { type: 'array', items: { type: 'string' }, description: 'Goal ids to pursue beside those of the course. Replaces the list.' }, note: { type: 'string', maxLength: 600, description: 'The strategy in the player\'s own terms: what they are after, whom they trust, what they will not do. Replaces the note.' }, way: { type: 'string', enum: WAYS.map(w => w.id), description: 'How they like to play from now on.' }, journal: { type: 'string', maxLength: 300, description: 'One or two sentences for this month in the house journal: what was decided and why.' } }),
    description: 'Keeps the strategy of the house: the course it serves, the goals, a note in the player\'s own terms, and a journal with a line a month. It stays with the house from month to month, so the next conversation begins where this one ended. Write it when the player settles or changes something.',
    run(a, x) {
      const { g, P } = need(a);
      if (x.course !== undefined && !coursesFor(P).some(c => c.id === x.course)) bad(`This house can set one of these courses: ${coursesFor(P).map(c => c.id).join(', ')}.`);
      let s = mendStrategy(a.strategy(), { course: x.course, goals: x.goals, note: x.note, way: x.way });
      if (x.journal) s = journalled(s, g.turn, dateStr(g), x.journal);
      a.resolve(s); a.lay({});
      return strategyOf(a, g, P);
    } },

  { name: 'look_at_table', title: 'See what the player sees', inputSchema: obj(),
    description: 'What is on the table and on the player\'s screen: the chapter, what they are looking at, the plans laid out and which was taken, what they changed with their own hands, and what is still open. When they say "this" or "here", this is what they mean.',
    run(a) {
      const { g, P } = need(a), t = a.table(), ms = agendaOf(g, P, planOf(a));
      return {
        chapter: t.chapter, looking_at: eyeName(g, a.eye()), question: t.question || undefined, plans: t.plans.map(p => `${p.key}: ${p.name}`), taken: t.taken ? `${t.taken.key}, by ${t.taken.by === 'desk' ? 'the player on the screen' : 'you at their word'}` : 'none',
        since_you_last_looked: meanwhile(a), desk: P.orders.map(o => ({ uid: o.uid, says: brief(g, o) })), sealed: a.desk().sealed,
        still_open: Object.fromEntries((['host', 'people', 'land'] as Chapter[]).map(c => [c, openIn(ms, c).map(m => m.unitName)])),
      };
    } },
];
