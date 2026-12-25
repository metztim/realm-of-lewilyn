import { CHAPTERS, WAYS, type Chapter } from './table';

// Who a player is, and who sits beside them. A warden has a council, a captain has officers and a squire, a company
// has fellows round a fire, and a hero has companions and a bard. The room, the words on the desk and the part the
// assistant plays all follow from the kind of the house. The game, its server and the practice page read it from here.

export type RoleId = 'council' | 'squire' | 'fellowship' | 'bard';
export interface Role {
  id: RoleId;
  /** The painted room this house plays its month in. */
  room: 'hall' | 'tent' | 'fire' | 'way';
  /** The house's own people, who advise on the desk and see to what was left open. */
  They: string; they: string;
  /** Whether they are several, for the verb that goes with them. */
  many: boolean;
  /** What the book calls the page they fill. */
  page: string;
  /** The assistant's part: the word on its bell, what the player says to it, and a line on what it does for them. */
  bell: string; call: string; line: string;
  /** What the player is called by those at the table; empty where they go by their own name. */
  address: string;
  /** The stops of the month under the names this house has for them. */
  stops: Partial<Record<Chapter, { name: string; ask: string }>>;
}

export const ROLES: Record<RoleId, Role> = {
  council: {
    id: 'council', room: 'hall', They: 'The council', they: 'the council', many: false, page: 'Council', bell: 'Council', call: 'Let’s hold council.',
    line: 'Four advisers who do not always agree. You hear them out and decide.', address: 'Warden',
    stops: {},
  },
  squire: {
    id: 'squire', room: 'tent', They: 'Your officers', they: 'your officers', many: true, page: 'Officers', bell: 'Squire', call: 'Squire, what news?',
    line: 'One pair of quick feet: brings the reports, says what the soldiers say, and carries your orders.', address: 'Captain',
    stops: {
      past: { name: 'Reports', ask: 'What did the riders bring in?' }, course: { name: 'Campaign', ask: 'What are we fighting for this month?' },
      host: { name: 'The march', ask: 'Where do we march?' }, people: { name: 'Officers', ask: 'Who does what?' }, land: { name: 'The seat', ask: 'What do those at home work on?' },
    },
  },
  fellowship: {
    id: 'fellowship', room: 'fire', They: 'Your fellows', they: 'your fellows', many: true, page: 'Fellows', bell: 'Fireside', call: 'What does everyone think?',
    line: 'Your own people round the fire, each with a voice, a grudge and an idea.', address: '',
    stops: {
      past: { name: 'The day’s talk', ask: 'What did we live through?' }, course: { name: 'The plan', ask: 'What do we do next?' },
      host: { name: 'The road', ask: 'Where do we go?' }, people: { name: 'Fellows', ask: 'Who does what?' }, land: { name: 'Lodgings', ask: 'What do they work on at home?' }, seal: { name: 'Break camp', ask: 'Has anyone left anything behind?' },
    },
  },
  bard: {
    id: 'bard', room: 'way', They: 'Your companions', they: 'your companions', many: true, page: 'Companions', bell: 'Bard', call: 'Go on. What happens next?',
    line: 'Tells your story as it happens, sets the scene, asks what you do, and lets the dice answer.', address: '',
    stops: {
      past: { name: 'The tale so far', ask: 'What will they sing about this month?' }, course: { name: 'Crossroads', ask: 'What do you do?' },
      host: { name: 'The road', ask: 'Where does the road go?' }, people: { name: 'Companions', ask: 'Who does what?' }, land: { name: 'Home', ask: 'What do they work on at home?' }, seal: { name: 'Turn the page', ask: 'Is anything left undone?' },
    },
  },
};
/** The part that goes with a kind of house. */
export const roleOf = (arch: string): Role => ROLES[arch === 'captain' ? 'squire' : arch === 'company' ? 'fellowship' : arch === 'hero' ? 'bard' : 'council'];
/** A verb in the number that fits whoever advises this house: the council sees, your officers see. */
export const does = (r: Role, verb: string) => (r.many ? verb : verb === 'do' ? 'does' : `${verb}s`);
export const theyDo = (r: Role, verb: string) => `${r.They} ${does(r, verb)}`;
/** The ways to play a month, in the words of this kind of house. */
export const waysFor = (r: Role) => WAYS.map(w => (w.id === 'brief' ? { ...w, line: `One decision is yours. ${theyDo(r, 'see')} to the rest.` } : w));
/** The stops of the month as a kind of house names them. A house without land has no use for the stop that looks after it. */
export const stopsFor = (role: Role, landed = true) => CHAPTERS.filter(c => landed || c.id !== 'land').map(c => ({ ...c, ...role.stops[c.id] }));
