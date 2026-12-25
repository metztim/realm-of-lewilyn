import type { Order, Race } from '../engine/types';

// The table a player and their assistant share. The assistant speaks in a chat; the game shows. What is on the table is
// what one of them wants the other to see: the chapter of the month they are at, the place the screen is turned to, a
// line spoken by someone of the house, and the plans laid out to choose between. Nothing here is an order: orders lie on
// the desk, and only a plan that was taken becomes some.

/** How a player wants to spend this month. */
export type Way = 'guided' | 'brief' | 'steward' | 'free';
export const WAYS: { id: Way; name: string; line: string; icon: string }[] = [
  { id: 'brief', name: 'Just the big question', line: 'One decision is yours. The council sees to the rest.', icon: 'star' },
  { id: 'guided', name: 'Walk me through it', line: 'Six stops, from the news to the seal.', icon: 'road' },
  { id: 'steward', name: 'Take the month for me', line: 'Everything peaceful, by the course you set.', icon: 'quill' },
  { id: 'free', name: 'Freestyle', line: 'Any order, any subject.', icon: 'talk' },
];

/** The stops of a guided month, from the outside in: what happened, what we want, where the host goes, who does what, what the land works on, and the seal. */
export type Chapter = 'past' | 'course' | 'host' | 'people' | 'land' | 'seal';
export const CHAPTERS: { id: Chapter; name: string; ask: string; icon: string }[] = [
  { id: 'past', name: 'Last month', ask: 'What happened, and what does it ask of us?', icon: 'scroll' },
  { id: 'course', name: 'Course', ask: 'Is our course still sound, and what is the question of this month?', icon: 'star' },
  { id: 'host', name: 'Host', ask: 'Where do our forces go?', icon: 'flag' },
  { id: 'people', name: 'People', ask: 'Who does what?', icon: 'people' },
  { id: 'land', name: 'Land', ask: 'What do our holdings work on?', icon: 'wheat' },
  { id: 'seal', name: 'Seal', ask: 'Is anything forgotten?', icon: 'quill' },
];

/** What the house has set itself, kept from month to month and shared by the desk and the assistant. */
export interface Strategy {
  course: string; goals: string[];
  /** The strategy in the player's own words, as the assistant wrote it down. */
  note: string;
  way: Way | '';
  /** The house journal: a line or two for each month, so that a new conversation knows the story so far. */
  journal: { turn: number; date: string; text: string }[];
  /** How far whoever sits beside the player has shown them round: the last thing they were told, or 'done'. See firsts.ts. */
  first?: string;
}
export const NO_STRATEGY: Strategy = { course: '', goals: [], note: '', way: '', journal: [] };

export type Place = 'map' | 'past' | 'holding' | 'force' | 'character' | 'people' | 'house' | 'battle' | 'door' | 'word' | 'stage';
/** Where the screen is turned to. `n` rises with every turn of it, so a desk acts on each one once. A stage is a painted place with people of the house standing in it, for a scene that is told. */
export interface Show { n: number; what: Place; id?: number; x?: number; y?: number; stop?: number; part?: string; art?: string; cast?: number[] }
/** Somebody of no house: a traveller with news, a stranger at the door, or whoever sits beside the player. */
export interface Guest { name: string; race: Race; trade: string; /** A likeness of their own, and the house whose cloth they wear. */ look?: string; faction?: number }
/** A line spoken at the table by a character of the house, by somebody of no house, or by whoever sits beside the player (0). */
export interface Say { n: number; who: number; text: string; guest?: Guest; /** What the player might answer. They may also type something else. */ talk?: string[] }
/** One thing a plan changes, small enough for a sign and a number. */
export interface Mark { icon: string; text: string; tone: 'good' | 'bad' | 'info'; title: string }
export interface TablePlan { key: string; name: string; line: string; who: number; orders: Order[]; marks: Mark[] }

export interface Table {
  turn: number;
  /** Rises with everything the desk should hear of, so a waiting desk knows there is news. */
  rev: number;
  chapter: Chapter; show: Show | null; say: Say | null;
  question: string; plans: TablePlan[];
  /** The plan that was taken, and the orders it put on the desk. */
  taken: { key: string; uids: number[]; by: 'desk' | 'assistant' } | null;
  /** What the player answered at the screen, and which line it was said to. */
  said?: { n: number; of: number; text: string } | null;
  /** Until when the assistant is waiting to hear something from the screen. */
  ear?: number;
}
export const freshTable = (turn: number, rev = 0): Table => ({ turn, rev, chapter: 'past', show: null, say: null, question: '', plans: [], taken: null });

/** What the desk tells the table: where the player looks, the chapter they turned to, a plan they took, or a change of strategy. */
export interface Told {
  eye?: { what: string; id: number }; chapter?: Chapter;
  taken?: { key: string; uids: number[] } | null; clear?: boolean;
  strategy?: Partial<Strategy>;
  /** A line for this month in the journal of the house. */
  journal?: string;
  /** What the player says to whoever sits beside them, picked or typed at the screen. */
  said?: string;
}
/** What a waiting desk hears. `aide` rises when the assistant wrote on the desk itself. */
export interface TableNews { table: Table; strategy: Strategy; aide: number }

// ---------------------------------------------------------------- what may be written down
export const line = (s: unknown, max: number) => String(s ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
const word = (s: unknown) => line(s, 24).replace(/[^a-z0-9]/gi, '');
export const JOURNAL = 60;
export const isChapter = (s: unknown): s is Chapter => CHAPTERS.some(c => c.id === s);
export const isWay = (s: unknown): s is Way => WAYS.some(w => w.id === s);

/** A strategy with changes laid over it, every field held to its size. */
export function mendStrategy(old: Strategy | undefined, b: Partial<Strategy>): Strategy {
  const out: Strategy = { ...NO_STRATEGY, ...old };
  if (b.course !== undefined) out.course = word(b.course);
  if (Array.isArray(b.goals)) out.goals = [...new Set(b.goals.map(word).filter(Boolean))].slice(0, 12);
  if (b.note !== undefined) out.note = line(b.note, 600);
  if (b.way !== undefined) out.way = isWay(b.way) ? b.way : '';
  if (b.first !== undefined) out.first = line(b.first, 32).replace(/[^a-z0-9@-]/g, '');
  return out;
}
/** Adds a line to the journal. A second line for the same month replaces the first. */
export function journalled(s: Strategy, turn: number, date: string, text: unknown): Strategy {
  const t = line(text, 300); if (!t) return s;
  return { ...s, journal: [...s.journal.filter(j => j.turn !== turn), { turn, date, text: t }].slice(-JOURNAL) };
}
