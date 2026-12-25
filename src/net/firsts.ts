import { SPECS, atTheDoor, dateStr, fmt, originOf, ownChars, ownForces, soldiers, type Character, type Force, type Game, type Position, type Rumour } from '../engine';
import { actsOf, endOf, first, marchOf, milOf, plannedActs, reachOf, seatsOf } from '../ui/counsel';
import type { Guest, Strategy } from './table';
import type { Role, RoleId } from './roles';

// The first months of a house. Whoever sits beside the player shows them round: a squire at the chart, a steward in the
// hall, a friend at the fire, or a bard on the road. Each begins somewhere else and asks for something else first, and
// the table fills up as it is explained. The desk plays these scenes, and an assistant that has come to the table is
// given the same scene to lead, so both tell one story in one voice. Everything here is words and a look at the house.

// ---------------------------------------------------------------- who sits beside the player
/** The one beside the player: somebody of the house, or a guest who wears its cloth. */
export interface Mate { who: number; name: string; guest?: Guest }
const SQUIRES = { f: ['Wren', 'Tansy', 'Linnet', 'Posy'], m: ['Perrin', 'Tam', 'Hob', 'Robin'] }, BARDS = { f: ['Finch', 'Larkin', 'Maris', 'Isot'], m: ['Corwin', 'Alder', 'Jory', 'Dunstan'] };
const sum = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
/** A warden has a steward and a company its own singer. A captain and a hero are given somebody who is not on the rolls, always the same one for the same house. */
export function mateOf(g: Game, P: Position): Mate {
  const cs = ownChars(g, P.id).filter(c => c.state === 'ok' && !c.main), of = (r: string) => cs.find(c => c.role === r), c = P.arch === 'captain' || P.arch === 'hero' ? undefined : P.arch === 'company' ? of('Bard') || seatsOf(g, P).name : of('Steward') || seatsOf(g, P).land;
  if (c && !c.main) return { who: c.id, name: first(c) };
  const h = sum(`${P.name}/${P.id}`), sex = h % 2 ? 'f' : 'm', bard = P.arch === 'hero' || P.arch === 'company', taken = new Set(ownChars(g, P.id).map(first)), list = (bard ? BARDS : SQUIRES)[sex].filter(n => !taken.has(n)), name = list[(h >>> 3) % list.length];
  return { who: 0, name, guest: { name, race: 'marchfolk', trade: bard ? 'bard' : 'squire', look: `${bard ? 'bard' : 'squire'}-${sex}0`, faction: P.faction } };
}

// ---------------------------------------------------------------- what a scene knows of the house
export interface Here {
  g: Game; P: Position; role: Role; mate: Mate;
  /** The head of the house, its first holding, and the force it goes about with. */
  me?: Character; home?: Force; band?: Force;
  strategy: Strategy;
  /** The month of the house, counted from the one in which it began to be shown round. */
  month: number;
  /** The game is on a server, and an assistant holds a key to this desk. */
  shared: boolean; seated: boolean;
  /** When the courier rides, in words. Empty where the month ends with the seal. */
  due: string;
}
export function hereOf(g: Game, P: Position, role: Role, strategy: Strategy, o: { shared: boolean; seated: boolean; due: string }): Here {
  const fs = ownForces(g, P.id), fields = fs.filter(f => f.type === 'field').sort((a, b) => soldiers(b) - soldiers(a) || a.id - b.id);
  return { g, P, role, mate: mateOf(g, P), me: ownChars(g, P.id).find(c => c.main), home: fs.find(f => f.id === P.home) || fs.find(f => f.type === 'location'), band: fields[0], strategy, month: P.reports.length - baseOf(strategy.first), ...o };
}
const you = (x: Here) => x.role.address || (x.me ? first(x.me) : 'friend');
const heard = (x: Here) => originOf(x.me?.origin)?.heard || '';
const named = (x: Here, r: string) => { const c = ownChars(x.g, x.P.id).find(c => c.role === r && c.state === 'ok'); return c ? first(c) : ''; };
const upper = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1);
const WAYS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** The way from one province to another, in a word. */
export const wayTo = (dx: number, dy: number) => WAYS[(Math.round(Math.atan2(dx, -dy) / (Math.PI / 4)) + 8) % 8];
const wayOf = (x: Here) => { const o = x.band && marchOf(x.P, x.band.id); if (!o || !x.band) return ''; const e = endOf(x.band, String(o.p.path || '')); return wayTo(e[0] - x.band.x, e[1] - x.band.y); };
const lastMonth = (x: Here) => (x.P.reports[x.P.reports.length - 1]?.date || dateStr(x.g)).split(',')[0];
const moved = (x: Here) => !!x.band && (!!marchOf(x.P, x.band.id) || !!milOf(x.P, x.band.id));
const busy = (x: Here) => x.P.orders.some(o => x.g.chars[o.who] && (SPECS[o.code]?.acts || 0) > 0);
const idlers = (x: Here) => ownChars(x.g, x.P.id).filter(c => plannedActs(x.P, c) < actsOf(c)).length;
const door = (x: Here) => atTheDoor(x.g, x.P);
const given = (x: Here, code: string) => x.P.orders.some(o => o.code === code);
/** The newest word from afar that nobody has settled yet. */
const word = (x: Here): Rumour | undefined => [...(x.P.rumours || [])].filter(r => !r.state).sort((a, b) => b.heard - a.heard || a.trust - b.trust || b.id - a.id)[0];
/** A road for a house that would rather be told where to go: as near as a month's march comes to the nearest thing somebody has heard of. */
export function roadFor(g: Game, P: Position, f: Force): { x: number; y: number; to: Rumour | null } | null {
  const reach = [...reachOf(g, f, P.explored).keys()].map(i => [i % g.w, (i / g.w) | 0]), away = (x: number, y: number, a: number, b: number) => Math.max(Math.abs(x - a), Math.abs(y - b));
  for (const r of [...(P.rumours || [])].filter(r => !r.state).sort((a, b) => away(a.x, a.y, f.x, f.y) - away(b.x, b.y, f.x, f.y))) {
    const best = reach.map(([x, y]) => ({ x, y, d: away(x, y, r.x, r.y) + Math.hypot(x - r.x, y - r.y) / 100 })).sort((a, b) => a.d - b.d)[0];
    if (best && away(best.x, best.y, f.x, f.y) >= 2) return { x: best.x, y: best.y, to: r };
  }
  const far = reach.map(([x, y]) => ({ x, y, d: away(x, y, f.x, f.y) })).sort((a, b) => b.d - a.d)[0]; return far && far.d ? { x: far.x, y: far.y, to: null } : null;
}

// ---------------------------------------------------------------- the scenes
/** What lies on the table only once it has been explained. */
export type Part = 'tools' | 'lands' | 'folk' | 'door' | 'word' | 'agenda' | 'seal' | 'purse' | 'seat' | 'books';
/** Where a scene is played: the chart from high above it, the chart at the house's door or at its host, a room with some or all of the house in it, or a place in the game. */
export type Where = 'far' | 'home' | 'band' | 'alone' | 'room' | 'town' | 'door' | 'people' | 'course' | 'host' | 'land' | 'seal' | 'word' | 'tale' | 'chart';
/** Something an answer has done on the desk. */
export type Deed = 'march' | 'fill' | 'assistant' | 'ways' | 'courier' | 'skip';
export interface Answer { l: string; /** What is said to it, before anything else. A deed tells how many orders it gave. */ then?: string | ((n: number) => string); deed?: Deed; /** The scene it leads to, where that is not the next. */ go?: string; quiet?: boolean }
export interface Beat {
  id: string; month: number; at: Where;
  say: (x: Here) => string; talk?: (x: Here) => Answer[];
  /** The player has done what the scene asks for, and what is said to that. */
  until?: (x: Here) => boolean; after?: (x: Here) => string;
  /** The scene is left out where this does not hold. One that only an answer leads to is an aside. */
  when?: (x: Here) => boolean; aside?: boolean;
  shows?: Part[];
  /** Which cards lie on the table: none, those of the place, or those of one decision. */
  cards?: 'place' | ((x: Here) => string);
  /** What to look at. */
  point?: string;
  /** For an assistant that leads the scene in a chat: what the player should come away with. */
  teach: string;
}

const KNOWS: Answer = { l: 'I know my way about.', deed: 'skip', quiet: true };
const LATER = 'Not this month.';
const words = (n: number) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'][n] || fmt(n);
const count = (n: number) => `${upper(words(n))} ${n === 1 ? 'order' : 'orders'}`;
/** What every kind of house is taught about the same thing, whatever words it comes in. */
const TEACH = {
  far: 'The chart is the realm. Land in colour is land the house has seen; ink is hearsay. Past the ink lies more, and only travellers tell of it.',
  march: 'A force is ordered by pointing at a place on the chart. Wherever it walks, the chart fills in. They can also ask you to choose a road.',
  door: 'Once in a while somebody waits for an answer, at the gate or on the road. Each answer is a card; some hang on a die of twenty sides, and the number on the card is what it must show, or more. What comes of it is told when the month is over.',
  folk: 'Each person of the house has two actions a month, the head of the house three. A flame is an action still free. The house gives its own peaceful orders for whatever is left open, if it is told to.',
  seal: 'Nothing happens until the month is sealed. Then every house’s orders are carried out at once and cannot be taken back.',
  tale: 'A month is told as a tale, one page after another: the money, the marches on the chart, what the die said, what was heard from afar. The way on is at the foot of the table.',
  word: 'Word of far places is late, blurred, and sometimes wrong. The ring on the chart says how wide it might be off. Somebody can be sent to ask after it, which hangs on a die.',
  course: 'The course says what the house is for. Whatever the player leaves open is then done in that spirit, and its goals can be seen coming nearer.',
  books: 'The books hold every report, every order, the heralds’ contests, and the almanac with all the rules.',
  ways: 'There are four ways to play a month: only the one big question, all six stops, leave it all to the house, or in no order at all. It can be changed at any time at the foot of the table.',
  host: 'Cards for the host: a red edge is a fight, and the number on it says how strong the house is against the other side. Nobody but the player orders a fight.',
  seat: 'The assistant can come to the table: the player makes an address for it under the bell and adds it to their chat as a connector.',
};

/** The scenes that go alike for every house, in the words of the one beside the player. */
interface Voice { word: (x: Here, r: Rumour) => string; let: string; course: (x: Here) => string; courseNo: string; books: string; booksYes: string; ways: (x: Here) => string; rest: (x: Here) => string; tale: (x: Here) => string; voice: string; voiceNo: string; host: (x: Here) => string }
const later = (k: string, v: Voice, also: Beat[] = []): Beat[] => [
  { id: `${k}-tale`, month: 2, at: 'tale', shows: ['agenda'], say: v.tale, point: 'next', teach: TEACH.tale },
  { id: `${k}-voice`, month: 2, at: 'chart', shows: ['seat'], when: x => x.shared && !x.seated, say: () => v.voice, talk: () => [{ l: 'How?', deed: 'assistant' }, { l: 'Later.', then: v.voiceNo }], point: 'seat', teach: TEACH.seat },
  { id: `${k}-host`, month: 2, at: 'host', cards: 'place', when: x => !!x.band && !moved(x), say: v.host, until: moved, talk: () => [{ l: LATER }], teach: TEACH.host },
  ...also,
  { id: `${k}-rest`, month: 2, at: 'chart', say: v.rest, talk: () => [{ l: 'Understood.' }], point: 'seal', teach: 'From here on they lead. What is left open can be given to the house, and the seal ends the month.' },
  { id: `${k}-word`, month: 3, at: 'word', shows: ['word'], when: x => !!word(x), say: x => v.word(x, word(x)!), until: x => given(x, 'C26'), after: () => 'They leave in the morning.', talk: () => [{ l: 'Let them talk.', then: v.let }], point: 'ask', teach: TEACH.word },
  { id: `${k}-course`, month: 3, at: 'course', when: x => !x.strategy.course, say: v.course, until: x => !!x.strategy.course, talk: () => [{ l: 'We shall see.', then: v.courseNo }], teach: TEACH.course },
  { id: `${k}-books`, month: 4, at: 'chart', shows: ['books'], say: () => v.books, talk: () => [{ l: v.booksYes }], point: 'books', teach: TEACH.books },
  { id: `${k}-ways`, month: 4, at: 'chart', say: v.ways, talk: () => [{ l: 'Show me.', deed: 'ways' }, { l: 'As they are.' }], teach: TEACH.ways },
];
const old = (r: Rumour) => (r.ago < 1 ? 'It is fresh, which is rare' : r.ago === 1 ? 'It is a month old' : `It is ${words(r.ago)} months old`);

// ---------- the captain: the chart first, and somewhere to march
const CAPTAIN: Beat[] = [
  { id: 'c-hello', month: 1, at: 'far', say: x => `There you are, ${you(x)}. I am ${x.mate.name}. I carry your shield, your letters, and most of the opinions in this camp. ${heard(x)}`,
    talk: x => (heard(x) ? [{ l: 'They say right.', then: 'I knew it. I had money on it.' }, { l: 'They make things up.', then: 'That is what I told them. Nobody wanted to hear it.' }, KNOWS] : [{ l: 'Good. What have we got?' }, KNOWS]),
    teach: 'You are the squire: young, quick, practical, and full of what the soldiers say. Introduce yourself, and say what you have heard about them.' },
  { id: 'c-realm', month: 1, at: 'far', say: () => 'This is the realm, as far as anyone has drawn it. Which is not very far.',
    talk: x => [{ l: 'What lies past the ink?', then: `Only what travellers say, ${you(x)}. Some of it is even true.` }, { l: 'Where are we?' }], teach: TEACH.far },
  { id: 'c-home', month: 1, at: 'home', shows: ['tools', 'lands'], say: x => `And this is us. ${x.home?.name || 'The camp'}: one good wall, ${fmt(x.home?.loc?.pop || 0)} people, and a view of people who want it.`, talk: () => [{ l: 'And the soldiers?' }], point: 'home', teach: 'This is their keep. Everything they have stands down the left edge.' },
  { id: 'c-march', month: 1, at: 'band', when: x => !!x.band, say: x => `${x.band!.name}, ${fmt(soldiers(x.band!))} of them. They have sharpened the same swords every day since the thaw. Point at a place and we march there. Wherever we go, the chart fills in.`,
    until: moved, after: x => { const w = wayOf(x); return w ? `${upper(w)}, then. I will tell the cook.` : 'Right. I will tell the cook.'; },
    talk: x => [{ l: `You choose, ${x.mate.name}.`, deed: 'march' }, { l: 'They stay where they are.', then: 'They will be sorry to hear it. No, they will not.' }], teach: TEACH.march },
  { id: 'c-door', month: 1, at: 'chart', shows: ['door'], when: x => !!door(x) && !given(x, 'B21'), say: x => (door(x)!.at === 'hall' ? 'And somebody is at the gate. They will not say what it is about, which usually means money.' : 'And the scouts want you to come and look at something. They would not tell me what. They always tell me what.'), talk: () => [{ l: 'Show me.' }], point: 'door', teach: TEACH.door },
  { id: 'c-answer', month: 1, at: 'door', cards: 'place', when: x => !!door(x) && !given(x, 'B21'), say: x => door(x)!.t, until: x => given(x, 'B21'), after: () => 'That is that, then. How it went we hear when the month is over.', teach: TEACH.door },
  { id: 'c-folk', month: 1, at: 'people', shows: ['folk'], when: x => idlers(x) > 0, say: () => 'These are your officers. Each has two things to give in a month, and you have three: the flames are what is left. They have ideas of their own, if you let them.',
    talk: () => [{ l: 'Let them get on with it.', deed: 'fill', then: n => `${count(n)}. I have never seen them so happy.` }, { l: 'I will see to it myself.', go: 'c-own' }], point: 'flames', teach: TEACH.folk },
  { id: 'c-own', month: 1, at: 'people', cards: 'place', aside: true, say: () => 'Right. Pick a flame, and tell them what to do. I will hold the list.', talk: () => [{ l: 'That will do.' }], point: 'flames', teach: TEACH.folk },
  { id: 'c-seal', month: 1, at: 'seal', shows: ['seal', 'purse'], say: x => (x.due ? `Nothing we decided has happened yet. The courier takes it ${x.due}. Until then you can change your mind as often as you like. Captains do.` : 'Nothing we decided has happened yet. It happens when you press the seal, and then there is no taking it back.'),
    talk: x => (x.due ? [{ l: 'And if I am late?', deed: 'courier', quiet: true }] : []), until: x => x.g.sealed, after: () => 'Sealed. Go and have supper, Captain. I will keep an eye on things.', point: 'press', teach: TEACH.seal },
  ...later('c', {
    tale: x => `That was ${lastMonth(x)}. This is what came of it, a page at a time. You turn them down there.`,
    voice: 'There is more of me than fits in here, Captain. Bring me into your chat, and I will talk the month through with you while the table shows it.', voiceNo: 'I will be here, then, giving you the short version.',
    host: x => `What do we do with ${x.band?.name || 'the soldiers'}? A card with a red edge is a fight, and the number on it is how we stand. Two to one is good. One to two is a song about us.`,
    rest: () => 'You know the rest: the officers, the seat, the seal. Do them in any order, or let the officers do them. I will not say it all again.',
    word: (x, r) => `Word came in with ${r.by}, out of the ${x.home || x.band ? wayTo(r.x - (x.home || x.band)!.x, r.y - (x.home || x.band)!.y) : 'dark'}. ${old(r)}, and about half of it is true. We could send somebody to ask.`, let: 'It will grow, Captain. They always do.',
    course: () => 'The soldiers keep asking what we are for. I said I would ask you.', courseNo: 'I will tell them you are thinking. They will like that you are thinking.',
    books: 'Everything that ever happened to us is in that book, spelled badly. Reports, the heralds, and an almanac for when you want to win an argument.', booksYes: 'Good to know.',
    ways: () => 'That is all I know, Captain, and I would deny half of it. How do you like your months from now on?',
  }),
];

// ---------- the warden: the hall first, and a decision that four people want differently
const WARDEN: Beat[] = [
  { id: 'w-hello', month: 1, at: 'alone', say: x => `Good morning, ${you(x)}. ${x.mate.name}, your steward. I keep the keys, the grain and the peace, and two of the three are going well. ${heard(x)}`,
    talk: x => (heard(x) ? [{ l: 'All of it is true.', then: 'Then the council will mind its manners for a week.' }, { l: 'None of it is true.', then: 'A pity. It was doing wonders for your name.' }, KNOWS] : [{ l: 'Good morning.' }, KNOWS]),
    teach: 'You are the steward: dry, exact, older than the furniture, and on their side. Introduce yourself, and say what you have heard about them.' },
  { id: 'w-council', month: 1, at: 'room', say: () => 'This is your council. They have never agreed on anything, which is why there are so many of them. Ask them who they are. They like that.', talk: () => [{ l: 'Let us begin.' }], point: 'people', teach: 'They can touch each councillor to hear who they are. The council argues; the warden decides. Give each of them one line in their own voice.' },
  { id: 'w-build', month: 1, at: 'room', cards: x => `build:${x.home?.id || 0}`, when: x => !!x.home && !x.P.orders.some(o => o.code[0] === 'E'), say: x => `${x.home!.name} can afford to found one thing, and everybody at this table has brought a drawing. Lift a card to hear them out. Then it is your word.`,
    until: x => x.P.orders.some(o => o.code[0] === 'E'), after: x => { const m = named(x, 'Marshal'); return `So be it.${m ? ` ${m} will sulk, quietly, and near the wine.` : ''}`; }, talk: () => [{ l: LATER, then: 'Very wise. They will bring the drawings again.' }], teach: 'The first decision: what the town founds. Three councillors want three different things. Let each speak for their own card, then ask which it is to be.' },
  { id: 'w-door', month: 1, at: 'room', shows: ['door'], when: x => !!door(x) && !given(x, 'B21'), say: x => (door(x)!.at === 'hall' ? 'And there is somebody at the gate. The guard says they look harmless. The guard has been wrong before.' : 'And a rider has come in. There is something on the road that you had better see for yourself.'), talk: x => [{ l: door(x)?.at === 'hall' ? 'Let them in.' : 'Have my horse brought.' }], point: 'door', teach: TEACH.door },
  { id: 'w-answer', month: 1, at: 'door', cards: 'place', when: x => !!door(x) && !given(x, 'B21'), say: x => door(x)!.t, until: x => given(x, 'B21'), after: () => 'It is done. How it turns out we shall hear when the month is over.', teach: TEACH.door },
  { id: 'w-realm', month: 1, at: 'far', shows: ['tools'], say: () => 'Then there is the rest of it. What stands up in colour we have seen for ourselves. The ink is other people’s word.',
    talk: () => [{ l: 'What lies past the ink?', then: 'Travellers. They come in cold, they eat, and they tell us things. Some of it turns out to be so.' }, { l: 'Where are we?' }], teach: TEACH.far },
  { id: 'w-home', month: 1, at: 'home', shows: ['lands'], when: x => !!x.home, say: x => `${x.home!.name} is here: ${fmt(x.home!.loc?.pop || 0)} people, a wall, a market, and a smell we are looking into.${x.band ? ` ${x.band.name} is camped outside it, ${fmt(soldiers(x.band))} strong, and eats a good deal.` : ''}`, talk: () => [{ l: 'And everybody else?' }], point: 'home', teach: 'This is their town, and the host that guards it. Everything the house has stands down the left edge.' },
  { id: 'w-folk', month: 1, at: 'people', shows: ['folk'], when: x => idlers(x) > 0, say: () => 'Everybody here has two things to give in a month, and you have three. The flames are what is left of it. The council can see to all that, if you say so.',
    talk: () => [{ l: 'See to it.', deed: 'fill', then: n => `${count(n)}, and only two arguments.` }, { l: 'I will do it myself.', go: 'w-own' }], point: 'flames', teach: TEACH.folk },
  { id: 'w-own', month: 1, at: 'people', cards: 'place', aside: true, say: () => 'As you wish. Pick a flame, and tell them. They are listening. They are pretending not to.', talk: () => [{ l: 'That will do.' }], point: 'flames', teach: TEACH.folk },
  { id: 'w-seal', month: 1, at: 'seal', shows: ['seal', 'purse'], say: x => (x.due ? `None of this has happened yet. The courier takes it ${x.due}. Until then you may change every word of it, and in my experience you will.` : 'None of this has happened yet. It happens when you press the seal, Warden, and after that it is history.'),
    talk: x => (x.due ? [{ l: 'And if I am late?', deed: 'courier', quiet: true }] : []), until: x => x.g.sealed, after: () => 'Sealed. I will see that the lamps are put out.', point: 'press', teach: TEACH.seal },
  ...later('w', {
    tale: x => `${lastMonth(x)} is over, Warden. This is how it went, the good and the other. You turn the page at the foot of the table.`,
    voice: 'There is only so much I can say in a margin, Warden. Bring the council into your chat, and we will argue the month out in front of you while the table shows it.', voiceNo: 'Then I shall keep to the margin.',
    host: x => `${named(x, 'Marshal') || 'The marshal'} asks what ${x.band?.name || 'the host'} is for. A red edge on a card means a fight, and the number is how we stand against them. Anything under one to one, I would rather not have to write down.`,
    rest: () => 'The council does the rest if you let it, and nothing leaves this hall without your seal. You will manage, Warden. Most do.',
    word: (x, r) => `Somebody has come in with a story: ${r.by}, out of the ${x.home ? wayTo(r.x - x.home.x, r.y - x.home.y) : 'dark'}. ${old(r)}, and I would not swear to a word of it. We can send one of ours to ask.`, let: 'As you like. It will be in every kitchen by evening.',
    course: () => 'The council would like to know where we are going, so that it can disagree.', courseNo: 'Then we shall go on as we are, which is also a direction.',
    books: 'It is all written down in there: every report, every law, and what the heralds want of us. I wrote most of it. Nobody has ever thanked me.', booksYes: 'Thank you.',
    ways: () => 'You do not need me at your elbow for this any more. How would you like your months, Warden?',
  }, [
    { id: 'w-land', month: 2, at: 'land', cards: 'place', when: x => !!x.home && !given(x, 'P1'), say: x => `And the town. Every crowd down there is a trade: touch one, and you can move hands from the field to the forge. The council has a view of how ${x.home!.name} should work. It usually does.`, until: x => given(x, 'P1'), after: () => 'They will grumble, and then they will do it.', talk: () => [{ l: 'As they are.' }], teach: 'The people of a holding share out their labour over the trades. The council offers a sound way to do it; they can also set it by hand.' },
  ]),
];

// ---------- the company: the fire first, and something for one of them to do
const COMPANY: Beat[] = [
  { id: 'k-hello', month: 1, at: 'room', say: x => `There you are. We kept you the log that does not smoke. ${heard(x)}`,
    talk: x => (heard(x) ? [{ l: 'They say right.', then: 'I tell it better, but yes.' }, { l: 'Who told you that?', then: 'I did. To everybody.' }, KNOWS] : [{ l: 'Move over, then.' }, KNOWS]),
    teach: 'You are the company’s bard: an old friend, irreverent and fond of them. Say what is told of them round the fire. The other fellows can speak up too, each in their own voice.' },
  { id: 'k-round', month: 1, at: 'room', say: () => 'You know them all. Go round the fire once anyway. They like to be asked.', talk: () => [{ l: 'Good company.' }], point: 'people', teach: 'They can touch each fellow to hear who they are. Give each one line in their own voice.' },
  { id: 'k-realm', month: 1, at: 'far', say: () => 'And there is the world, drawn by somebody who stopped where the wine did.', talk: () => [{ l: 'What lies past that?', then: 'Stories. I live off them, so I would not trust one.' }, { l: 'And where are we?' }], teach: TEACH.far },
  { id: 'k-home', month: 1, at: 'home', shows: ['tools', 'lands'], when: x => !!x.home, say: x => `There. ${x.home!.name} took us in for the winter. We owe them a roof, and they owe us an explanation.`, talk: () => [{ l: 'What do we do first?' }], point: 'home', teach: 'A hamlet is their home. The company itself has no soldiers, only itself.' },
  { id: 'k-task', month: 1, at: 'people', cards: 'place', shows: ['folk'], when: x => !busy(x), say: () => 'Everybody here has two good things in them a month, and you have three. That is what the flames are. Pick a flame, and give somebody something to do.',
    until: busy, after: x => { const o = x.P.orders.find(o => x.g.chars[o.who] && SPECS[o.code]?.acts), c = o && x.g.chars[o.who]; return c && !c.main ? `${first(c)} is complaining already. That means yes.` : 'Leading from the front. I will put that in.'; }, talk: () => [{ l: 'They know what they are good at.', then: 'They do. It is getting them to stop.' }], point: 'flames', teach: TEACH.folk },
  { id: 'k-door', month: 1, at: 'room', shows: ['door'], when: x => !!door(x) && !given(x, 'B21'), say: x => (door(x)!.at === 'hall' ? 'Hush. There is somebody at the door, and they asked for you by name.' : 'Hush. There is something out there, past the firelight.'), talk: () => [{ l: 'Take a torch.' }], point: 'door', teach: TEACH.door },
  { id: 'k-answer', month: 1, at: 'door', cards: 'place', when: x => !!door(x) && !given(x, 'B21'), say: x => door(x)!.t, until: x => given(x, 'B21'), after: () => 'We will know how that went by the end of the month. So will everybody I meet.', teach: TEACH.door },
  { id: 'k-folk', month: 1, at: 'people', when: x => idlers(x) > 0, say: () => 'The others will find something to do. It goes better if you tell them to.', talk: () => [{ l: 'Find something to do.', deed: 'fill', then: n => `${count(n)}. Look at them go.` }, { l: 'One at a time.', go: 'k-own' }], point: 'flames', teach: TEACH.folk },
  { id: 'k-own', month: 1, at: 'people', cards: 'place', aside: true, say: () => 'Pick a flame, then. I will tune something while you think.', talk: () => [{ l: 'That will do.' }], point: 'flames', teach: TEACH.folk },
  { id: 'k-seal', month: 1, at: 'seal', shows: ['seal', 'purse'], say: x => (x.due ? `Nothing we said has happened yet. The courier takes it ${x.due}, and until then you can change what you like.` : 'Then we break camp. Nothing we said has happened until you press that, and after that it is a story.'),
    talk: x => (x.due ? [{ l: 'And if I am late?', deed: 'courier', quiet: true }] : []), until: x => x.g.sealed, after: () => 'Sealed. Somebody put the fire out. Not you, you did it last time.', point: 'press', teach: TEACH.seal },
  ...later('k', {
    tale: x => `${lastMonth(x)} gone, and this is the part where I tell you what you did. Turn the page down there.`,
    voice: 'I am better out loud. Let me into your chat and I will do all the voices, and the table will show what we are on about.', voiceNo: 'Then I shall hum.',
    host: () => 'And the road? Pick a card, or point at a place on the chart. A red edge means somebody gets hurt, and the number is how likely it is to be them.',
    rest: () => 'That is the whole trick: a road, something for everyone to do, and the seal. The rest we find something to do for ourselves.',
    word: (x, r) => `Listen to this. ${upper(r.by)} came by with it, from the ${x.home || x.band ? wayTo(r.x - (x.home || x.band)!.x, r.y - (x.home || x.band)!.y) : 'dark'}. ${old(r)}, and I have already improved it. One of us could go and ask.`, let: 'Let it ripen, then.',
    course: () => 'We ought to decide what we are. In the songs so far we are “also present”.', courseNo: 'Also present it is.',
    books: 'It is all in the book. I kept the reports, the heralds keep the contests, and nobody knows who keeps the almanac, but it is always right.', booksYes: 'Good to know.',
    ways: () => 'You can do this without me now. I will stay anyway. How do you want to spend your months?',
  }),
];

// ---------- the hero: a scene on the road first, and the question that every such game begins with
const HERO: Beat[] = [
  { id: 'h-hello', month: 1, at: 'alone', say: x => `You are ${you(x)}. You have a sword, a horse, three friends, and ${fmt(x.P.crowns)} crowns, in that order of usefulness. ${heard(x)}`,
    talk: x => [{ l: 'And who are you?', then: `${x.mate.name}. I was there, or near it, and I mean to be nearer the next time.` }, { l: 'What else do they say?', then: `That you are taller. I put that about myself. ${x.mate.name}, at your service, and at your elbow.` }, KNOWS],
    teach: 'You are the bard: you tell their story to them as it happens, in the second person, like the one behind the screen in a tabletop game. Set the scene in a sentence or two, then ask: what do you do?' },
  { id: 'h-friends', month: 1, at: 'room', say: () => 'These are the ones who came along. Ask them why. I have, and got three different answers.', talk: () => [{ l: 'Onwards.' }], point: 'people', teach: 'They can touch each companion to hear who they are. Give each one line in their own voice.' },
  { id: 'h-door', month: 1, at: 'room', shows: ['door'], when: x => !!door(x) && !given(x, 'B21'), say: () => 'You are hardly out of sight of the last roof when you see that you are not alone on the road.', talk: () => [{ l: 'Who is there?' }], point: 'door', teach: TEACH.door },
  { id: 'h-answer', month: 1, at: 'door', cards: 'place', when: x => !!door(x) && !given(x, 'B21'), say: x => `${door(x)!.t} What do you do?`, until: x => given(x, 'B21'), after: () => 'You will find out what that was worth when the page turns. One always does.', teach: TEACH.door },
  { id: 'h-realm', month: 1, at: 'far', say: () => 'This is the world. The part in colour you have walked. The rest is ink, and things people told me in taverns.', talk: () => [{ l: 'And past the ink?', then: 'Songs. I wrote some of them, so be careful.' }, { l: 'And where am I?' }], teach: TEACH.far },
  { id: 'h-road', month: 1, at: 'band', shows: ['tools', 'lands'], when: x => !!x.band, say: () => 'You are here, with the light going. Point at a place, and that is where the road goes. Wherever you ride, the chart fills in. What do you do?',
    until: moved, after: x => { const w = wayOf(x); return w ? `${upper(w)} it is. I have a verse about the ${w}. It is mostly mud.` : 'Done. I shall find a rhyme for it.'; }, talk: x => [{ l: `Where would you go, ${x.mate.name}?`, deed: 'march' }, { l: 'We rest here.', then: 'A pause. Audiences like a pause.' }], teach: TEACH.march },
  { id: 'h-folk', month: 1, at: 'people', shows: ['folk'], when: x => idlers(x) > 0, say: () => 'Each of your friends can do two things before the page turns, and you can do three. Those are the flames. What do they do?', talk: () => [{ l: 'Whatever they do best.', deed: 'fill', then: n => `${count(n)}, it turns out.` }, { l: 'I will tell them.', go: 'h-own' }], point: 'flames', teach: TEACH.folk },
  { id: 'h-own', month: 1, at: 'people', cards: 'place', aside: true, say: () => 'Pick a flame, and say what they do. They have followed you this far.', talk: () => [{ l: 'That will do.' }], point: 'flames', teach: TEACH.folk },
  { id: 'h-seal', month: 1, at: 'seal', shows: ['seal', 'purse'], say: x => (x.due ? `This is where the page turns. It turns ${x.due}, whether you are ready or not. Until then you can still take back what you said.` : 'This is where the page turns. What you decided becomes what happened, and I cannot rub it out.'),
    talk: x => (x.due ? [{ l: 'And if I am late?', deed: 'courier', quiet: true }] : []), until: x => x.g.sealed, after: () => 'Done. Sleep, if you can. I will be sharpening a quill.', point: 'press', teach: TEACH.seal },
  ...later('h', {
    tale: () => 'So. This is what happened, and I have left out nothing but the swearing. The page turns down there.',
    voice: 'This is a small page for a big voice. Let me into your chat, and I will tell it properly: the rooms, the weather, the odds. You say what you do, in your own words, and we see what the die thinks of it.', voiceNo: 'Then I shall write small.',
    host: () => 'The road divides. A red edge on a card means blood, and the number is how you stand against it. Or point at a place on the chart. What do you do?',
    rest: () => 'You know how it goes now. A road, a few brave things, and the page turns. I only hold the pen.',
    word: (x, r) => `There is a story going round: ${r.by} had it, from the ${x.band ? wayTo(r.x - x.band.x, r.y - x.band.y) : 'dark'}. ${old(r)}. I have improved it only a little. One of yours could ask what is true in it.`, let: 'Good. It is better not knowing.',
    course: () => 'A song has to know what it is about. What is yours about?', courseNo: 'Then it is about somebody who did not say. That has been done, but well.',
    books: 'There is a book, for the parts that do not scan. Reports, contests, and an almanac that is right about everything and no fun at all.', booksYes: 'Good to know.',
    ways: () => 'You no longer need telling how this is played. How shall I tell it from here?',
  }),
];

export const FIRSTS: Record<RoleId, Beat[]> = { squire: CAPTAIN, council: WARDEN, fellowship: COMPANY, bard: HERO };

// ---------- a house that was here before the table was laid anew
const FRESH: Record<RoleId, { hello: (x: Here) => string; word: string; folk: string; end: string }> = {
  squire: { hello: x => `You have been away, ${you(x)}, and somebody has put the whole realm on the table. What stands up in colour we have seen. The ink is hearsay. I am ${x.mate.name}, by the way. I carry your shield now.`, word: 'Word from far off, brought in by whoever came down the road. It is late, and half of it is wrong. Touch one, and send somebody to ask.', folk: 'All that is ours hangs down that side. The books are up there, and the seal is where it was, only heavier.', end: 'Lead on, Captain.' },
  council: { hello: x => `Welcome back, ${you(x)}. While you were out we had the realm laid out on the table. What stands up in colour we have seen for ourselves. The ink is other people’s word.`, word: 'Those pictures in the smoke are what travellers tell of far places. They are late, and some of them are wrong. Touch one, and we can send somebody to ask.', folk: 'What is ours hangs down the side there, the books are at the top, and the month still waits for your seal.', end: 'Carry on.' },
  fellowship: { hello: () => 'Look who is back. We found a table, and somebody had drawn the world on it. What stands up in colour we have walked. The ink is stories.', word: 'And that is what they are saying, out past the edge. It is late, and I would not swear to it. Touch one, and one of us will go and ask.', folk: 'We are all down that side, the books are up there, and nothing happens until you press the seal.', end: 'Good to be back.' },
  bard: { hello: x => `And here ${you(x)} comes back into the story. This is the world, on a table. The part in colour you have walked. The rest is ink. I am ${x.mate.name}, and I am writing this down.`, word: 'Those are the stories going round. They are late, and some are not true, which has never hurt a story. Touch one, and somebody can ask after it.', folk: 'Your friends hang down that side, the book is up there, and the page still turns at the seal.', end: 'Go on, then.' },
};
export const ANEW: Beat[] = [
  { id: 'a-hello', month: 0, at: 'far', say: x => FRESH[x.role.id].hello(x), talk: () => [{ l: 'And the smoke at the edges?' }, KNOWS], teach: 'They have played before, but the game looks new: the realm lies on a table as a chart. Welcome them back in your own voice and say what changed.' },
  { id: 'a-word', month: 0, at: 'far', when: x => (x.P.rumours || []).length > 0, say: x => FRESH[x.role.id].word, talk: () => [{ l: 'And the rest?' }], teach: TEACH.word },
  { id: 'a-door', month: 0, at: 'home', when: x => !!door(x) && !given(x, 'B21'), say: x => (door(x)!.at === 'hall' ? 'And people come to the door now, and want an answer. There is one waiting.' : 'And there are things to be met on the road now, and they want an answer. There is one waiting.'), talk: () => [{ l: 'Later.' }, { l: 'Show me.', go: 'a-answer' }], point: 'door', teach: TEACH.door },
  { id: 'a-answer', month: 0, at: 'door', cards: 'place', aside: true, say: x => door(x)?.t || '', until: x => given(x, 'B21') || !door(x), after: () => 'How it went we hear when the month is over.', teach: TEACH.door },
  { id: 'a-rest', month: 0, at: 'home', say: x => FRESH[x.role.id].folk, talk: x => [{ l: FRESH[x.role.id].end }], teach: 'Everything the house has is down the left edge, the books are at the top, and the month ends with the seal.' },
];

// ---------------------------------------------------------------- how far along they are
/** The state is the id of the last scene that was played, and the reports the house already had when it began: “c-door@0”. */
const partsOf = (s?: string) => { const [id = '', n = ''] = (s || '').split('@'); return { id, base: +n || 0 }; };
const baseOf = (s?: string) => partsOf(s).base;
export const DONE = 'done';
export const markOf = (id: string, x: Here) => `${id}@${baseOf(x.strategy.first)}`;
/** Where the showing round begins: with the first scene for a new house, and with a short look about for one that was here before. */
export const begins = (g: Game, P: Position, s: Strategy) => s.first === undefined ? (P.reports.length <= 1 ? 'new@0' : 'anew@0') : s.first;
const listOf = (x: Here) => { const id = partsOf(begins(x.g, x.P, x.strategy)).id; return id === 'anew' || id.startsWith('a-') ? ANEW : FIRSTS[x.role.id]; };
/** The scene that is on, or nothing: when all of it has been played, or when the next one belongs to a month that has not come yet. */
export function beatNow(x: Here): Beat | null {
  const { id } = partsOf(begins(x.g, x.P, x.strategy)); if (id === DONE || x.g.over) return null;
  const list = listOf(x), was = list.findIndex(b => b.id === id), old = list === ANEW;
  // an answer may have led to an aside, which is then the scene
  if (id.startsWith('to-')) { const b = list.find(b => `to-${b.id}` === id); if (b) return b; }
  for (const b of list.slice(was + 1)) {
    if (b.aside || (!old && b.month < x.month)) continue;
    if (!old && b.month > x.month) return null;
    if (b.when && !b.when(x)) continue;
    return b;
  }
  return null;
}
/** Everything has been said: the last scene of the last month is behind them. */
export const finished = (x: Here) => { const id = partsOf(begins(x.g, x.P, x.strategy)).id; return id === DONE || (!beatNow(x) && (listOf(x) === ANEW || x.month > Math.max(...listOf(x).map(b => b.month)) || listOf(x).slice(-1)[0].id === id)); };
/** What does not lie on the table yet, because nobody has said what it is. */
export function veiled(x: Here): Part[] {
  if (finished(x) || listOf(x) === ANEW) return [];
  const list = listOf(x), b = beatNow(x), id = partsOf(x.strategy.first).id.replace(/^to-/, ''), k = b ? list.indexOf(b) : Math.max(list.findIndex(z => z.id === id), list.reduce((m, z, i) => (z.month <= x.month ? i : m), -1));
  return [...new Set(list.slice(k + 1).filter(z => z.month >= x.month).flatMap(z => z.shows || []))].filter(p => p !== 'seat' || !x.seated);
}
/** The scenes in the order they are played, for a test and for whoever wants to read them. */
export const allBeats = () => [...Object.values(FIRSTS).flat(), ...ANEW];

// ---------------------------------------------------------------- who is who
type Line = [string, string];
/** What somebody says for themselves when they are asked who they are. */
const SELF: Record<string, Line> = {
  Marshal: ['I keep the host. Give me a month and something to hit, and I will give you a frontier.', 'I have lost two battles, and I can tell you why, if you have the afternoon.'],
  Steward: ['The keys are mine, the grain is mine, and the complaints, it seems, are also mine.', 'I can tell you what anything costs. It is not the gift people think.'],
  Priest: ['I bless what I am asked to bless. I have views on some of it.', 'I pray for all of them. It takes most of the night.'],
  Mage: ['Yes, I can. No, not indoors.', 'I know forty words that would ruin your evening. I use about six.'],
  Scout: ['I have been further than the map has. It is mostly weather.', 'Somebody ought to know the way. It had better be me.'],
  Lieutenant: ['You say it. I say it louder. Then they do it.', 'I have served under four captains. You have the best boots so far.'],
  Quartermaster: ['We have what we have. I can show you the list, and I can show you the other list.', 'An army marches on its stomach, and then it comes to me about its shoes.'],
  Chaplain: ['I do funerals and morale. Some weeks it is hard to tell which.', 'I pray before the battle. After it they mostly want soup.'],
  Blade: ['I hit things. People say it as if it were simple.', 'I was the best sword in a very small town.'],
  Rogue: ['Nothing is missing. Count it again, if you like.', 'I open things. Doors, mostly. People, if I have to.'],
  Ranger: ['There are more people within a mile of this fire than you think. Two of them are badgers.', 'I know every path out of here. It is how I come to be here.'],
  Bard: ['I am writing this down, so do try to say something.', 'I know one song that stops a fight, and four that start one.'],
  Shieldbearer: ['I stand on your left. Please stop swinging at it.', 'You do the brave things. I do the left side.'],
  'Hedge priest': ['The gods and I are on speaking terms. They do most of the speaking.', 'I was thrown out of a better class of temple.'],
};
export function selfOf(c: Character): string {
  if (c.main) return originOf(c.origin)?.says || '';
  const l = SELF[c.role] || ['I do what is needed. It is generally I who find out what that is.', 'I came for a week. That was some time ago.']; return l[c.id % 2];
}

// ---------------------------------------------------------------- a word at the moment it is needed
/** Said once, the first time a sign is met: that a number is a die, and that a red edge is a fight. */
export const HINTS: Record<RoleId, Record<'die' | 'fight', string>> = {
  squire: { die: 'That sign is a die with twenty sides, Captain. Roll the number on the card or better, and it goes our way.', fight: 'Red edge, Captain. That one can get people killed, so nobody orders it but you.' },
  council: { die: 'That is a die with twenty sides. It must show the number on the card, or more. I do not throw it. I only report it.', fight: 'A red edge means a fight. The council may want it, but only you can order it.' },
  fellowship: { die: 'Twenty sides. That number or better, and we tell it proudly. Less, and we tell it anyway.', fight: 'Red edge. Somebody gets hurt. We do not do those unless you say so.' },
  bard: { die: 'There is a die in this. Twenty sides: that number or better, and it goes your way.', fight: 'Red means blood. Nobody draws a sword in this story unless you say so.' },
};
