import type { Terrain, Race, Skill, Job, Attr, Faction } from './types';

export const TERRAIN: Record<Terrain, { name: string; cost: number; def: number; color: string }> = {
  plains: { name: 'Plains', cost: 5, def: 0, color: '#d3d6a0' },
  forest: { name: 'Forest', cost: 7, def: 10, color: '#a9c08a' },
  deep: { name: 'Deepwood', cost: 10, def: 20, color: '#7fa173' },
  hills: { name: 'Hills', cost: 9, def: 15, color: '#cdbb8c' },
  mountain: { name: 'Mountains', cost: 15, def: 30, color: '#b3a79a' },
  moor: { name: 'Moor', cost: 7, def: 0, color: '#bfc3a3' },
  swamp: { name: 'Fen', cost: 10, def: 10, color: '#9db5a4' },
  waste: { name: 'Ashwaste', cost: 7, def: 0, color: '#cbbfb2' },
  water: { name: 'Water', cost: 999, def: 0, color: '#a9c7d6' },
};

export const RACES: Record<Race, { name: string; folk: string; cf: number; df: number; mis: number; growth: number; home: Terrain[]; blurb: string }> = {
  marchfolk: { name: 'Marchfolk', folk: 'Marchfolk', cf: 0, df: 0, mis: 0, growth: 1, home: ['plains'], blurb: 'Farmers and levies of the open marches. No great strengths, no weaknesses.' },
  durn: { name: 'Durn', folk: 'Durn', cf: 1, df: 2, mis: -1, growth: 0.7, home: ['hills', 'mountain'], blurb: 'Stone-patient hill clans. Hard to kill, slow to multiply.' },
  sylren: { name: 'Sylren', folk: 'Sylren', cf: 0, df: -1, mis: 2, growth: 0.8, home: ['forest', 'deep'], blurb: 'Wood-dwellers and bowmen who fight best under leaves.' },
  tidekin: { name: 'Tidekin', folk: 'Tidekin', cf: -1, df: 0, mis: 0, growth: 1.1, home: ['swamp', 'moor'], blurb: 'River traders and fen-walkers. Poor soldiers, rich towns.' },
  orrok: { name: 'Orrok', folk: 'Orrok', cf: 2, df: -1, mis: 0, growth: 1.3, home: ['waste'], blurb: 'Raiders of the Ashwaste. Fierce, reckless, numerous.' },
  beast: { name: 'Beast', folk: 'beasts', cf: 0, df: 0, mis: 0, growth: 0, home: [], blurb: '' },
};

export interface TroopDef { name: string; cf: number; df: number; mis: number; chg: number; hp: number; braced?: boolean; mounted?: boolean; gear: Record<string, number>; pay: number; needs?: string; monster?: boolean; dread?: boolean }
export const TROOPS: Record<string, TroopDef> = {
  militia: { name: 'Militia', cf: 6, df: 5, mis: 0, chg: 0, hp: 1, gear: {}, pay: 0.3 },
  spearmen: { name: 'Spearmen', cf: 9, df: 9, mis: 0, chg: 0, hp: 1, braced: true, gear: { spears: 1, shields: 1 }, pay: 0.75 },
  swordsmen: { name: 'Swordsmen', cf: 13, df: 10, mis: 0, chg: 10, hp: 1, gear: { swords: 1, shields: 1, mail: 1 }, pay: 1.2 },
  archers: { name: 'Archers', cf: 5, df: 5, mis: 9, chg: 0, hp: 1, gear: { bows: 1 }, pay: 0.9 },
  riders: { name: 'Riders', cf: 11, df: 8, mis: 0, chg: 50, hp: 1, mounted: true, gear: { horses: 1, spears: 1 }, pay: 1.5 },
  knights: { name: 'Knights', cf: 18, df: 13, mis: 0, chg: 60, hp: 1, mounted: true, gear: { horses: 1, swords: 1, mail: 1 }, pay: 2.5, needs: 'hall' },
  wardens: { name: 'Wardens', cf: 10, df: 8, mis: 8, chg: 0, hp: 1, gear: { bows: 1, swords: 1 }, pay: 1.5, needs: 'rangers' },
  guards: { name: 'Oathguard', cf: 15, df: 14, mis: 0, chg: 10, hp: 1, gear: {}, pay: 1.2 },
  wisps: { name: 'Bound wisps', cf: 12, df: 12, mis: 4, chg: 0, hp: 1, gear: {}, pay: 0 },
  raiders: { name: 'Ash raiders', cf: 10, df: 6, mis: 2, chg: 25, hp: 1, gear: {}, pay: 0.3 },
  // monsters
  bear: { name: 'Cave bears', cf: 26, df: 9, mis: 0, chg: 10, hp: 3, gear: {}, pay: 0, monster: true },
  harpy: { name: 'Harpies', cf: 9, df: 4, mis: 5, chg: 35, hp: 1, gear: {}, pay: 0, monster: true },
  serpent: { name: 'Bog serpents', cf: 60, df: 12, mis: 0, chg: 0, hp: 6, gear: {}, pay: 0, monster: true },
  revenant: { name: 'Revenant knights', cf: 34, df: 24, mis: 0, chg: 30, hp: 3, gear: {}, pay: 0, monster: true, dread: true },
  wolf: { name: 'Dire wolves', cf: 8, df: 5, mis: 0, chg: 30, hp: 1, gear: {}, pay: 0, monster: true },
  bandit: { name: 'Outlaws', cf: 8, df: 7, mis: 3, chg: 0, hp: 1, gear: {}, pay: 0, monster: true },
  spider: { name: 'Web-lurkers', cf: 11, df: 6, mis: 0, chg: 0, hp: 2, gear: {}, pay: 0, monster: true },
  troll: { name: 'Fen trolls', cf: 55, df: 15, mis: 0, chg: 0, hp: 5, gear: {}, pay: 0, monster: true },
  ogre: { name: 'Hill ogres', cf: 45, df: 14, mis: 4, chg: 20, hp: 4, gear: {}, pay: 0, monster: true },
  wight: { name: 'Barrow wights', cf: 30, df: 22, mis: 0, chg: 0, hp: 3, gear: {}, pay: 0, monster: true, dread: true },
  wraith: { name: 'Ash wraiths', cf: 26, df: 20, mis: 0, chg: 0, hp: 3, gear: {}, pay: 0, monster: true, dread: true },
  wyvern: { name: 'Wyverns', cf: 130, df: 24, mis: 0, chg: 40, hp: 14, gear: {}, pay: 0, monster: true },
  giant: { name: 'Stone giants', cf: 160, df: 30, mis: 30, chg: 0, hp: 18, gear: {}, pay: 0, monster: true },
  drake: { name: 'The Great Drake', cf: 900, df: 40, mis: 300, chg: 0, hp: 90, gear: {}, pay: 0, monster: true, dread: true },
};

export const MONSTERS: Record<string, { lair: string; troop: string; n: [number, number]; tier: number; hoard: [number, number]; terr: Terrain[] }> = {
  wolf: { lair: 'Wolf den', troop: 'wolf', n: [14, 30], tier: 1, hoard: [40, 120], terr: ['forest', 'deep', 'hills', 'moor'] },
  bandit: { lair: 'Outlaw camp', troop: 'bandit', n: [25, 70], tier: 1, hoard: [120, 320], terr: ['forest', 'hills', 'moor', 'plains'] },
  spider: { lair: 'Webbed hollow', troop: 'spider', n: [10, 24], tier: 1, hoard: [60, 200], terr: ['deep', 'forest', 'swamp'] },
  bear: { lair: 'Bear cave', troop: 'bear', n: [4, 9], tier: 1, hoard: [50, 160], terr: ['hills', 'forest', 'mountain'] },
  harpy: { lair: 'Harpy roost', troop: 'harpy', n: [16, 34], tier: 1, hoard: [80, 220], terr: ['hills', 'mountain', 'moor'] },
  serpent: { lair: 'Serpent pool', troop: 'serpent', n: [2, 5], tier: 2, hoard: [280, 650], terr: ['swamp', 'moor', 'forest'] },
  revenant: { lair: 'Fallen chapel', troop: 'revenant', n: [5, 10], tier: 3, hoard: [550, 1100], terr: ['plains', 'moor', 'waste', 'hills'] },
  troll: { lair: 'Troll mere', troop: 'troll', n: [3, 7], tier: 2, hoard: [250, 600], terr: ['swamp', 'moor'] },
  ogre: { lair: 'Ogre steading', troop: 'ogre', n: [4, 9], tier: 2, hoard: [300, 700], terr: ['hills', 'mountain'] },
  wight: { lair: 'Barrow field', troop: 'wight', n: [5, 11], tier: 2, hoard: [350, 800], terr: ['moor', 'hills', 'plains'] },
  wraith: { lair: 'Cinder shrine', troop: 'wraith', n: [8, 16], tier: 3, hoard: [500, 1000], terr: ['waste'] },
  wyvern: { lair: 'Wyvern eyrie', troop: 'wyvern', n: [1, 3], tier: 3, hoard: [600, 1300], terr: ['mountain', 'hills'] },
  giant: { lair: 'Giant’s hold', troop: 'giant', n: [1, 3], tier: 3, hoard: [700, 1500], terr: ['mountain'] },
  drake: { lair: 'The Drake’s Deep', troop: 'drake', n: [1, 1], tier: 4, hoard: [3000, 4000], terr: ['mountain'] },
};

export const GOODS: Record<string, { name: string; price: number }> = {
  food: { name: 'Food', price: 1 }, iron: { name: 'Iron', price: 6 }, timber: { name: 'Timber', price: 3 }, stone: { name: 'Stone', price: 3 },
  gems: { name: 'Gems', price: 60 }, spears: { name: 'Spears', price: 8 }, swords: { name: 'Swords', price: 16 }, bows: { name: 'Bows', price: 10 },
  shields: { name: 'Shields', price: 8 }, mail: { name: 'Mail', price: 30 }, horses: { name: 'Horses', price: 25 }, draughts: { name: 'Healing draughts', price: 30 },
};

export interface ItemDef { name: string; slot: 'weapon' | 'armour' | 'mount' | 'trinket'; mods: Record<string, number>; price: number; desc: string }
export const ITEMS: Record<string, ItemDef> = {
  fineblade: { name: 'Fine blade', slot: 'weapon', mods: { cmb: 2 }, price: 150, desc: '+2 Combat' },
  runeblade: { name: 'Runeblade', slot: 'weapon', mods: { cmb: 4 }, price: 0, desc: '+4 Combat' },
  emberaxe: { name: 'Ember axe', slot: 'weapon', mods: { cmb: 3, tac: 1 }, price: 0, desc: '+3 Combat, +1 Tactics' },
  hauberk: { name: 'Ring hauberk', slot: 'armour', mods: { tough: 3 }, price: 120, desc: '+3 Toughness' },
  wyrmscale: { name: 'Wyrmscale coat', slot: 'armour', mods: { tough: 7 }, price: 0, desc: '+7 Toughness' },
  courser: { name: 'Courser', slot: 'mount', mods: { mp: 8 }, price: 100, desc: '+8 movement when every rider in a party has one' },
  signet: { name: 'Signet of office', slot: 'trinket', mods: { inf: 2 }, price: 0, desc: '+2 Influence' },
  ledger: { name: 'Steward’s ledger', slot: 'trinket', mods: { steward: 2 }, price: 180, desc: '+2 Stewardship' },
  knot: { name: 'Pilgrim’s knot', slot: 'trinket', mods: { faith: 2 }, price: 0, desc: '+2 Faith' },
  staff: { name: 'Ashwood staff', slot: 'weapon', mods: { arcana: 2, mana: 6 }, price: 0, desc: '+2 Arcana, +6 mana' },
  cloak: { name: 'Shadowcloak', slot: 'trinket', mods: { shadow: 3 }, price: 0, desc: '+3 Shadowcraft' },
  horn: { name: 'Horn of the March', slot: 'trinket', mods: { tac: 2 }, price: 0, desc: '+2 Tactics' },
  farglass: { name: 'Farglass', slot: 'trinket', mods: { sight: 1 }, price: 220, desc: '+1 sighting range for the bearer’s force' },
  lyre: { name: 'Silver lyre', slot: 'trinket', mods: { lore: 2, inf: 1 }, price: 0, desc: '+2 Lore, +1 Influence' },
  crown: { name: 'Drake-gold circlet', slot: 'trinket', mods: { inf: 4, tac: 1 }, price: 0, desc: '+4 Influence, +1 Tactics' },
};
export const RELICS = ['runeblade', 'emberaxe', 'wyrmscale', 'signet', 'knot', 'staff', 'cloak', 'horn', 'lyre', 'hauberk', 'fineblade', 'farglass', 'ledger'];

export interface SpellDef { name: string; school: 'arcana' | 'faith'; lvl: number; cost: number; kind: 'battle' | 'ritual'; target: 'none' | 'force' | 'spot' | 'char' | 'loc'; desc: string }
export const SPELLS: Record<string, SpellDef> = {
  farsight: { name: 'Farsight', school: 'arcana', lvl: 1, cost: 2, kind: 'ritual', target: 'spot', desc: 'Reveals a distant province and everything within two provinces of it.' },
  readsoul: { name: 'Read Soul', school: 'arcana', lvl: 2, cost: 2, kind: 'ritual', target: 'char', desc: 'Lays bare the attributes and skills of a character in the same province.' },
  ward: { name: 'Ward', school: 'arcana', lvl: 2, cost: 3, kind: 'battle', target: 'none', desc: 'Battle spell. Your side’s defence rises by a fifth for the whole battle.' },
  mend: { name: 'Mend', school: 'arcana', lvl: 2, cost: 3, kind: 'ritual', target: 'char', desc: 'Heals 35 wounds on a character in the same province.' },
  firestorm: { name: 'Firestorm', school: 'arcana', lvl: 3, cost: 4, kind: 'battle', target: 'none', desc: 'Battle spell. Fire falls on the largest enemy slot before the lines meet.' },
  unseen: { name: 'Unseen Hands', school: 'arcana', lvl: 3, cost: 3, kind: 'ritual', target: 'none', desc: 'Spirits gather iron, timber, and stone from the province into your force.' },
  veil: { name: 'Veil', school: 'arcana', lvl: 4, cost: 4, kind: 'ritual', target: 'none', desc: 'Your force marches unseen this turn and gains surprise in its next battle.' },
  dread: { name: 'Dread', school: 'arcana', lvl: 5, cost: 4, kind: 'battle', target: 'none', desc: 'Battle spell. Every enemy slot loses morale before the charge.' },
  wisps: { name: 'Bind Wisps', school: 'arcana', lvl: 5, cost: 6, kind: 'ritual', target: 'none', desc: 'Summons bound wisps into an empty slot of your force. They fade after a few turns.' },
  windwalk: { name: 'Windwalk', school: 'arcana', lvl: 6, cost: 6, kind: 'ritual', target: 'spot', desc: 'Carries a party (no soldiers) to an explored province within twelve.' },
  quake: { name: 'Quake', school: 'arcana', lvl: 7, cost: 8, kind: 'ritual', target: 'loc', desc: 'Breaches the walls of a location in the same province by two levels.' },
  bless: { name: 'Bless the Host', school: 'faith', lvl: 1, cost: 2, kind: 'battle', target: 'none', desc: 'Battle prayer. Every slot on your side gains morale.' },
  heal: { name: 'Lay on Hands', school: 'faith', lvl: 2, cost: 3, kind: 'ritual', target: 'char', desc: 'Heals 50 wounds on a character in the same province.' },
  sanctify: { name: 'Sanctify', school: 'faith', lvl: 3, cost: 4, kind: 'ritual', target: 'loc', desc: 'Calms a location: unrest falls sharply and prosperity rises a little.' },
  bounty: { name: 'Bounty', school: 'faith', lvl: 4, cost: 5, kind: 'ritual', target: 'loc', desc: 'This month’s harvest at a location is half again as large.' },
  smite: { name: 'Smite', school: 'faith', lvl: 5, cost: 4, kind: 'battle', target: 'none', desc: 'Battle prayer. Terrible against monsters and summoned things, weak against soldiers.' },
  revive: { name: 'Call Back', school: 'faith', lvl: 8, cost: 10, kind: 'ritual', target: 'char', desc: 'Returns a character of yours who died this year to life, at a shrine.' },
};

export const GUILDS: Record<string, { name: string; teaches: string[]; desc: string }> = {
  shrine: { name: 'Shrine', teaches: ['faith', 'inf'], desc: 'Priests pray here for favour and learn prayers. Calms unrest.' },
  lodge: { name: 'Mages’ lodge', teaches: ['arcana', 'lore'], desc: 'Teaches Arcana and spells. Mages here regain mana faster.' },
  hall: { name: 'Knights’ hall', teaches: ['cmb', 'tac'], desc: 'Teaches Combat and Tactics. Knights can be mustered.' },
  rangers: { name: 'Rangers’ lodge', teaches: ['wood'], desc: 'Teaches Woodcraft. Wardens can be mustered. Wider sighting.' },
  den: { name: 'Shadow den', teaches: ['shadow'], desc: 'Teaches Shadowcraft and hardens the location against covert work.' },
  counting: { name: 'Counting house', teaches: ['commerce', 'steward'], desc: 'Teaches Commerce and Stewardship. Craft income rises.' },
  college: { name: 'College', teaches: ['lore', 'engineer', 'steward'], desc: 'Teaches Lore and Engineering. Labourers build faster.' },
};

export const SKILLS: Record<Skill, string> = {
  steward: 'Stewardship', arcana: 'Arcana', faith: 'Faith', shadow: 'Shadowcraft', wood: 'Woodcraft', commerce: 'Commerce', engineer: 'Engineering', lore: 'Lore',
};
export const ATTRS: Record<Attr, string> = { cmb: 'Combat', tac: 'Tactics', inf: 'Influence' };
export const STATNAME: Record<string, string> = { ...SKILLS, ...ATTRS };

export const JOBS: Record<Job, { name: string; out: string }> = {
  farm: { name: 'Farmers', out: 'food' }, mine: { name: 'Miners', out: 'iron and gems' }, wood: { name: 'Woodcutters', out: 'timber' },
  quarry: { name: 'Quarriers', out: 'stone' }, craft: { name: 'Craftsmen', out: 'crowns or wares' }, smith: { name: 'Weaponsmiths', out: 'weapons' },
  armour: { name: 'Armourers', out: 'shields or mail' }, herd: { name: 'Herders', out: 'horses' }, labour: { name: 'Labourers', out: 'building work' },
};
export const JOBLIST = Object.keys(JOBS) as Job[];

export const LOCKIND: Record<string, { name: string; cap: number }> = {
  hamlet: { name: 'Hamlet', cap: 900 }, village: { name: 'Village', cap: 2600 }, town: { name: 'Town', cap: 8000 }, castle: { name: 'Castle', cap: 4500 }, city: { name: 'City', cap: 20000 },
};

export const MONTHS = ['Frostwane', 'Thaw', 'Seedfall', 'Greening', 'Brightmoon', 'Highsun', 'Goldgrass', 'Reaping', 'Emberfall', 'Mistmoon', 'Darkening', 'Deepfrost'];
export const FARMMOD = [0.3, 0.6, 0.9, 1.0, 1.2, 1.3, 1.6, 1.7, 1.4, 0.9, 0.5, 0.3];
export const START_MONTH = 2;
export const START_YEAR = 412;

export const FACTIONS: Faction[] = [
  { id: 0, name: 'The Free Folk', short: 'Free', color: '#8a8577', race: 'marchfolk', blurb: 'Unaligned towns and villages that answer to no banner.' },
  { id: 1, name: 'The Lantern Court', short: 'Lantern', color: '#b8862b', race: 'marchfolk', blurb: 'Heirs of the old stewards, keepers of law and granary in the open marches.' },
  { id: 2, name: 'The Deepforge Oath', short: 'Deepforge', color: '#8f4a3c', race: 'durn', blurb: 'Sworn hill clans whose smiths arm half the Realm and trust none of it.' },
  { id: 3, name: 'The Greenwake Kindred', short: 'Greenwake', color: '#4f7a4a', race: 'sylren', blurb: 'Forest houses bound by kinship, patient hunters with long memories.' },
  { id: 4, name: 'The Tidewater League', short: 'Tidewater', color: '#3f6f8f', race: 'tidekin', blurb: 'Merchant towns of fen and river. They would rather buy a wall than storm it.' },
  { id: 5, name: 'The Ashen Host', short: 'Ashen', color: '#5b4a5e', race: 'orrok', blurb: 'The raiders of the Ashwaste, at war with everyone and growing every season.' },
];

export const ARCHETYPES: Record<string, { name: string; blurb: string }> = {
  warden: { name: 'Warden', blurb: 'A walled town with a large population and a levy. Modest characters, a real economy to run. The most to do each turn.' },
  captain: { name: 'Captain', blurb: 'A small castle and a trained company of soldiers. A strong commander, a thin purse.' },
  company: { name: 'Company', blurb: 'Seven gifted characters and a hamlet to winter in. Few soldiers. You live by lairs, deeds, and other people’s need of you.' },
  hero: { name: 'Hero', blurb: 'One great fighter and three companions, with no hall, no land, and no levy. You ride far, take bounties, fight in the lists, hire out your swords, and answer to no steward. Only in a living world.' },
};

export interface DeedDef { id: string; name: string; desc: string; limit: number; renown: number; reward: string }
export const DEEDS: DeedDef[] = [
  { id: 'lairbreaker', name: 'Lairbreaker', desc: 'Take part in clearing a monster lair.', limit: 6, renown: 10, reward: 'Title: Lairbreaker (+1 Combat)' },
  { id: 'drakeslayer', name: 'Drakeslayer', desc: 'Take part in slaying the Great Drake.', limit: 1, renown: 45, reward: 'Title: Drakeslayer (+2 Combat, +2 Influence)' },
  { id: 'wallbreaker', name: 'Wallbreaker', desc: 'Command a force that storms a location with walls of level 3 or more.', limit: 3, renown: 25, reward: 'Title: Wallbreaker (+1 Tactics)' },
  { id: 'cartographer', name: 'Cartographer', desc: 'Your position has explored a third of the Realm (in a living world, five hundred provinces).', limit: 3, renown: 15, reward: '300 crowns' },
  { id: 'pilgrim', name: 'Pilgrim', desc: 'Pray at three different shrines.', limit: 4, renown: 15, reward: 'Pilgrim’s knot (+2 Faith)' },
  { id: 'coinmaster', name: 'Master of Coin', desc: 'Hold 4,000 crowns in your treasury with Commerce 4 or more.', limit: 2, renown: 20, reward: 'Title: Master of Coin (+2 Commerce)' },
  { id: 'archmage', name: 'Archmage', desc: 'Reach Arcana 9 and know six arcane spells.', limit: 2, renown: 30, reward: 'Ashwood staff (+2 Arcana, +6 mana)' },
  { id: 'shadowhand', name: 'Shadow Hand', desc: 'Succeed at three covert missions.', limit: 3, renown: 15, reward: 'Shadowcloak (+3 Shadowcraft)' },
  { id: 'threehalls', name: 'Lord of Three Halls', desc: 'Your position holds three locations.', limit: 5, renown: 20, reward: '120 Oathguard join the claimant’s force' },
  { id: 'champion', name: 'Champion', desc: 'Reach Combat 11 and win three battles as a commander or slot leader.', limit: 3, renown: 25, reward: 'Title: Champion (+1 Combat, +1 Tactics)' },
  { id: 'peacemaker', name: 'Peacemaker', desc: 'Bring a free location under your banner by persuasion alone.', limit: 4, renown: 20, reward: 'Title: Peacemaker (+2 Influence)' },
  { id: 'highwarden', name: 'High Warden', desc: 'Your position has held one of the seven Seats for six turns running.', limit: 3, renown: 40, reward: 'Title: High Warden (+2 Influence, +1 Tactics)' },
  { id: 'delver', name: 'Ruin-delver', desc: 'Take part in clearing the last depth of a ruin.', limit: 3, renown: 35, reward: 'Title: Ruin-delver (+1 Combat, +1 Lore)' },
  { id: 'ashbane', name: 'Ashbane', desc: 'Win a battle against the Ashen Host as a commander or slot leader.', limit: 5, renown: 25, reward: 'Title: Ashbane (+1 Tactics)' },
  { id: 'loremaster', name: 'Loremaster', desc: 'Reach Lore 7 and uncover five legends.', limit: 2, renown: 15, reward: 'Silver lyre (+2 Lore, +1 Influence)' },
  { id: 'liberator', name: 'Liberator', desc: 'Rescue a captive from an enemy hold.', limit: 3, renown: 15, reward: 'Title: Liberator (+1 Shadowcraft, +1 Influence)' },
  { id: 'duelist', name: 'Duelist', desc: 'Win three single combats.', limit: 3, renown: 20, reward: 'Title: Duelist (+1 Combat)' },
  { id: 'bountyman', name: 'Bounty-taker', desc: 'Take part in collecting three bounties.', limit: 4, renown: 15, reward: '250 crowns' },
  { id: 'listvictor', name: 'Victor of the Lists', desc: 'Win a tourney.', limit: 3, renown: 25, reward: 'Title: Victor of the Lists (+1 Combat, +1 Influence)' },
  { id: 'wayfarer', name: 'Wayfarer', desc: 'A field force of your house has stood in four different regions.', limit: 4, renown: 15, reward: 'Farglass (+1 sighting range)' },
  { id: 'crusader', name: 'Crusader', desc: 'Your house has won a crusade against the Ashen Host.', limit: 3, renown: 30, reward: 'Title: Crusader (+1 Tactics, +1 Faith)' },
];

const SYL: Record<string, { a: string[]; b: string[]; c: string[] }> = {
  marchfolk: { a: ['Al', 'Ber', 'Cor', 'Ed', 'Hal', 'Jor', 'Mar', 'Os', 'Per', 'Ros', 'Wil', 'Yse', 'Ter', 'Gis'], b: ['a', 'e', 'i', 'o', 'an', 'en', 'il', 'ar'], c: ['ric', 'wyn', 'da', 'mund', 'lin', 'bert', 'ne', 'ra', 'ton', 'ys'] },
  durn: { a: ['Bor', 'Dag', 'Grun', 'Hild', 'Kar', 'Mor', 'Thra', 'Ulf', 'Brak', 'Sig'], b: ['a', 'u', 'o', 'i', 'ga', 'ru'], c: ['nir', 'da', 'grim', 'la', 'mar', 'dun', 'ka', 'vik'] },
  sylren: { a: ['Ae', 'Cael', 'Ely', 'Fae', 'Ila', 'Lo', 'Nai', 'Syl', 'Tha', 'Vae'], b: ['ri', 'la', 'the', 'na', 'li', 'ra'], c: ['el', 'wen', 'ith', 'or', 'as', 'ien', 'ah'] },
  tidekin: { a: ['Ba', 'Do', 'Fen', 'Ga', 'Ka', 'Mi', 'Ne', 'Pol', 'Ri', 'Sa', 'Tu'], b: ['lo', 'ri', 'na', 've', 'sso', 'mi'], c: ['k', 'no', 'ra', 'sh', 'vo', 'le', 'ta'] },
  orrok: { a: ['Az', 'Gor', 'Kra', 'Mog', 'Ruk', 'Sha', 'Urz', 'Zag'], b: ['a', 'u', 'ga', 'ra', 'o'], c: ['th', 'k', 'dak', 'zul', 'mash', 'g'] },
};
const PLACE_A = ['Ash', 'Black', 'Bright', 'Cold', 'Crow', 'Deep', 'Elm', 'Fair', 'Grey', 'Hart', 'High', 'Iron', 'Lark', 'Long', 'Mill', 'Moss', 'North', 'Oak', 'Raven', 'Red', 'Salt', 'Stone', 'Thorn', 'West', 'White', 'Wind', 'Wolf', 'Yew', 'Amber', 'Reed', 'Marsh', 'Gold'];
const PLACE_B = ['bridge', 'bury', 'combe', 'dale', 'fall', 'field', 'ford', 'gate', 'hallow', 'ham', 'haven', 'holt', 'mere', 'mouth', 'reach', 'stead', 'ton', 'wall', 'water', 'wick', 'wood', 'crest', 'march', 'moot'];
const BYNAME = ['the Grey', 'Ashhand', 'of the Fen', 'Longstride', 'the Quiet', 'Ironbrow', 'the Younger', 'Half-Sworn', 'of the Hollow', 'the Lame', 'Farseer', 'the Bold', 'Rookwise', 'the Red', 'Oathless', 'Wintersown'];

export function personName(r: () => number, race: Race): string {
  const s = SYL[race] || SYL.marchfolk;
  const p = (a: string[]) => a[Math.floor(r() * a.length)];
  let n = p(s.a) + p(s.b) + p(s.c);
  if (r() < 0.35) n += ' ' + p(BYNAME);
  return n;
}
export function placeName(r: () => number, used: Set<string>): string {
  for (let i = 0; i < 50; i++) {
    const n = PLACE_A[Math.floor(r() * PLACE_A.length)] + PLACE_B[Math.floor(r() * PLACE_B.length)];
    if (!used.has(n)) { used.add(n); return n; }
  }
  const n = 'Holding ' + used.size; used.add(n); return n;
}
export const SEAT_NAMES = ['Harrowmere', 'Caer Vannoch', 'Marrowgate', 'Tessany', 'Dunhallow', 'Orlith', 'Saint Brannoc'];
export const HOUSES = ['Varrow', 'Kestrel', 'Dunmoor', 'Halloran', 'Braithe', 'Ostrick', 'Thane', 'Merrivale', 'Corbin', 'Aldous', 'Wynter', 'Sorrel', 'Garrick', 'Elowen'];

// Orders name things by key, and a desk can write any key it likes. A table without a prototype answers
// "no such thing" to keys like "constructor" or "toString" instead of handing back a built-in.
for (const t of [TERRAIN, RACES, TROOPS, MONSTERS, GOODS, ITEMS, SPELLS, GUILDS, SKILLS, ATTRS, STATNAME, JOBS, LOCKIND, ARCHETYPES]) Object.setPrototypeOf(t, null);
