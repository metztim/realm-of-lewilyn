// Core data model. Everything in Game is plain JSON so a save is JSON.stringify(game).

export type Terrain = 'plains' | 'forest' | 'deep' | 'hills' | 'mountain' | 'moor' | 'swamp' | 'waste' | 'water';
export type Race = 'marchfolk' | 'durn' | 'sylren' | 'tidekin' | 'orrok' | 'beast';
export type Skill = 'steward' | 'arcana' | 'faith' | 'shadow' | 'wood' | 'commerce' | 'engineer' | 'lore';
export type Attr = 'cmb' | 'tac' | 'inf';
export type Job = 'farm' | 'mine' | 'wood' | 'quarry' | 'craft' | 'smith' | 'armour' | 'herd' | 'labour';

export interface Province {
  t: Terrain; fert: number; iron: number; timber: number; stone: number; gems: number; road: number; river: number;
  /** In a living world: land beyond the edge of the known regions. Nothing is there yet and nothing can be seen of it. */
  v?: 1;
}

export interface Troop { race: Race; kind: string; n: number; lvl: number; morale: number; xp: number }
export interface Guild { kind: string; lvl: number }
export interface Work { kind: string; need: number; done: number }

export interface Loc {
  kind: 'hamlet' | 'village' | 'town' | 'castle' | 'city';
  seat: boolean;
  walls: number; breach: number;
  pop: number; race: Race;
  alloc: Record<Job, number>;
  smith: string; armour: string; wares: boolean;
  rations: number; tax: number;
  prosperity: number; unrest: number;
  guilds: Guild[];
  market: Record<string, number> | null;
  steward: number;
  works: Work[];
  sway: Record<number, number>;
  siege: number;
  held: number;
  waresSold: number;
  bounty?: number;
  last?: Record<string, number>;
}

export interface Lair { monster: string; tier: number; depth: number; relic: string; ruin: boolean }

export interface Force {
  id: number; name: string;
  type: 'field' | 'location' | 'lair';
  pos: number; x: number; y: number;
  slots: (Troop | null)[];
  stock: Record<string, number>;
  wares: Record<string, number>;
  mp: number; retreat: number;
  enc: { resp: string; max: number };
  mil: string; mode: string; moved: boolean; milDone: boolean;
  /** A band sworn to guard this holding for the month. */
  guard?: number;
  loc?: Loc; lair?: Lair;
}

export interface Character {
  id: number; name: string; pos: number; race: Race; main: boolean;
  cmb: number; tac: number; inf: number;
  skills: Partial<Record<Skill, number>>;
  xp: Record<string, number>;
  mods: Record<string, number>;
  wounds: number;
  state: 'ok' | 'captive' | 'dead';
  force: number; slot: number;
  acts: number;
  mana: number; favour: number;
  spells: string[]; battleSpell: string;
  gear: string[];
  renown: number; titles: string[];
  feats: Record<string, number>;
  role: string;
  fee: number;
  /** The head of a house as the player made them: the painted likeness they chose, and what is said of them. */
  look?: string; origin?: string;
}

export interface Seen {
  turn: number; x: number; y: number; name: string; type: string; pos: number; size: number; kind: string; detail?: string;
}

export interface Order { uid: number; code: string; who: number; when?: 'pre' | 'post'; p: Record<string, any> }

export interface Position {
  id: number; name: string; faction: number;
  kind: 'player' | 'ai' | 'free' | 'wild';
  persona: string; arch: string;
  home: number; crowns: number;
  regard: Record<number, number>;
  explored: number[];
  seen: Record<number, Seen>;
  renown: number;
  feats: Record<string, number>;
  orders: Order[];
  alive: boolean;
  vote: Record<number, number>;
  income: number;
  vis?: number[];
  /** The reports written for this house, oldest first. Only human houses get them. */
  reports: Report[];
  /** The person who plays this house, as they named themselves. */
  player?: string;
  /** A human house whose steward writes this month's orders, because the desk was left empty. */
  regent?: boolean;
  /** In a living world: what this house has learned of the world's beasts, relics, spells, and deeds. Key by kind and id, value the turn it was learned. */
  known?: Record<string, number>;
  /** A bounty the house has taken: the lair, the holding that posted it, and the crowns promised. */
  quest?: { lair: number; from: number; crowns: number };
  /** Yearly marks for the reckoning: the standing of some counters when the year began. */
  year?: Record<string, number>;
  /** What travellers have told this house of far places, newest last. Some of it is wrong. */
  rumours?: Rumour[];
  /** Something that has come to the house's door this month and wants an answer. */
  meeting?: Meeting;
}

export type TaleKind = 'battle' | 'fall' | 'sack' | 'siege' | 'host' | 'ash' | 'lair' | 'death' | 'end' | 'land' | 'fair' | 'risen'
  | 'seat' | 'drake' | 'beast' | 'barrow' | 'ruin' | 'relic' | 'wander' | 'market' | 'hunger' | 'range' | 'sea' | 'wood' | 'waste';
/** Something that happened, or stands, somewhere in the world. Kept in the full Game only: no desk is ever sent one. */
export interface Tale {
  id: number; k: TaleKind; turn: number; x: number; y: number;
  /** The houses in it, how many there were, the force or holding it is about, and a name or a kind of goods. */
  a?: number; b?: number; n?: number; f?: number; name?: string; what?: string;
  /** Nobody ever saw it. It was made up on the road. */
  lie?: 1;
  /** Which houses have had word of it, and the number of the rumour it became there. 0 for a house that knew at once. */
  told: Record<number, number>;
}
/** What one house was told of a far place, as it was told: late, and never quite exact. */
export interface Rumour {
  id: number; k: TaleKind;
  /** The turn it was last heard, and how many months old the thing was by then. */
  heard: number; ago: number;
  /** It lies somewhere within `r` provinces of here. */
  x: number; y: number; r: number;
  /** The teller's own words, who the teller is, and which people they come of. */
  t: string; by: string; race: Race;
  /** 3: the teller saw it. 2: had it from someone who did. 1: talk. */
  trust: 1 | 2 | 3;
  /** How many have told it. */
  voices: number;
  /** Settled, and when: the house has seen for itself or asked until it was sure. */
  state?: 'true' | 'false'; since?: number;
}
/** A chance meeting: who is at the door, and which of the house's people stands nearest. */
export interface Meeting { k: string; turn: number; who: number; at: number; name: string; race: Race; n: number }
/** One throw of the twenty-sided die for one of the house's people, kept so the table can roll it again. */
export interface Roll { who: string; ref: number; what: string; need: number; d: number; ok: boolean; x: number; y: number; /** Which line of the report on the house's characters tells what came of it. */ line?: number }

export interface Faction { id: number; name: string; short: string; color: string; race: Race; blurb: string }

export type Entry =
  | { k: 'p'; t: string; tone?: 'good' | 'bad' | 'info'; ref?: string; /** In a battle: what each company threw in this round, as side (0 attacks), slot, and the number on a die of twenty. */ dice?: [number, number, number][]; /** Also in a battle: the leaders whose state has changed, as side, slot, and how many quarters of their health are left. */ hearts?: [number, number, number][]; /** And what is left in a few great beasts, as side and hundredths, where it has changed. */ vigour?: [number, number][] }
  | { k: 'h'; t: string }
  | { k: 'tbl'; head: string[]; rows: (string | number)[][] };

export interface Section { id: string; title: string; entries: Entry[] }
/** Something that happened on the map this month, kept so the month can be played back. */
export type Ev =
  | { k: 'march'; name: string; own: boolean; pts: number[][] }
  | { k: 'battle'; x: number; y: number; t: string; won: boolean }
  | { k: 'mark'; x: number; y: number; t: string; tone?: 'good' | 'bad' | 'info' };
export interface Report { turn: number; date: string; sections: Section[]; /** Written for a player who took the house over in mid-chronicle. */ briefing?: boolean; events?: Ev[]; /** The dice thrown for this house's people this month, in the order they fell. */ rolls?: Roll[] }

/** One block of a living world, made when the world was founded or when a house settled there. */
export interface Region { rx: number; ry: number; name: string; founded: number; seat: number }
export interface WorldItem { name: string; slot: 'weapon' | 'armour' | 'mount' | 'trinket'; mods: Record<string, number>; price: number; desc: string }
export interface Annal { turn: number; year: number; lines: string[] }
/** A living world: it has no last turn, and it grows by a region when a new house settles. */
export interface World {
  id: string;
  rw: number; rh: number;
  regions: Region[];
  /** Relics made for this world alone. */
  items: Record<string, WorldItem>;
  annals: Annal[];
  anchor: number[];
}
/** A finite game inside the world: a hunt, a crusade, a fair, a tourney, a wager. Houses pledge to it or leave it be. */
export interface Contest {
  id: number; kind: 'hunt' | 'crusade' | 'fair' | 'tourney' | 'wager';
  name: string; where: string;
  x: number; y: number; r: number;
  start: number; close: number; end: number;
  fee: number; purse: number; renown: number; relic: string;
  /** Who called it: 0 for the heralds. */
  by: number;
  /** Every pledged house and where its count stood when it pledged. */
  entrants: Record<number, number>;
  scores?: Record<number, number>;
  done?: { winner: number; text: string; turn: number };
}

export interface Game {
  v: number; name: string;
  seed: number; rng: number;
  w: number; h: number; map: Province[];
  turn: number; maxTurns: number;
  cadenceH: number; nextAt: number; sealed: boolean;
  factions: Faction[];
  pos: Position[];
  chars: Record<number, Character>;
  forces: Record<number, Force>;
  nextId: number;
  /** The house at this desk. 0 in the full state of a shared chronicle, which has no single desk. */
  player: number;
  war: Record<string, number>;
  peaceSince: Record<string, number>;
  seats: number[];
  seatHold: { faction: number; turns: number };
  deeds: Record<string, number[]>;
  over: null | { winner: number; text: string };
  spent: Record<number, number>;
  budgetMin?: number;
  cur?: Record<number, Report>;
  /** In a player's view of a shared chronicle: how their council leans towards each other faction. */
  lean?: Record<number, number>;
  /** Set in a living world. A closed chronicle has none. */
  world?: World;
  contests?: Contest[];
  /** What has happened in the world of late, true and false, on its way to those who have not heard. Never sent to a desk. */
  tales?: Tale[];
}

export const FREE = 0;
export const WILD = 1;
