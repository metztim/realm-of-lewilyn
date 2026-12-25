import type { Character, Force, Game, Meeting, Position, Race, Skill, Attr } from './types';
import { STATNAME, personName } from './data';
import { add, allForces, charsIn, clamp, cname, dist, fmt, humans, inb, newChar, ownChars, ownForces, pick, prov, renown, rnd, say, stat, throwDie } from './util';
import { putTroops } from './orders';
import { troop } from './worldgen';
import { taleOf, settle, travellers } from './rumour';

// Chance meetings. Now and then somebody is at the gate, or on the road, or past the edge of the firelight, and wants an
// answer before the month is out. Each answer names the one of your people best fitted to give it, and what the die must
// show. The stakes are small: a purse, a wound, a song, a name in a village. No answer is an answer too.
//
// Which meeting comes, and to whom, falls from dice of its own, like the rumours; the throw itself is the chronicle's.

type Key = Skill | Attr;
interface Gain { crowns?: number; food?: number; wounds?: number; renown?: number; unrest?: number; prosper?: number; pop?: number; men?: number; regard?: number; horses?: number; draughts?: number; favour?: 1; mana?: 1; rumour?: 'new' | 'settle'; map?: 1; follower?: string; learn?: Key; item?: 1 }
interface End { t: string; g?: Gain }
interface Way { l: string; by?: Key; base?: number; cost?: { crowns?: number; food?: number }; ok: End; no?: End }
interface Scene { art: string; at: 'hall' | 'road'; title: string; folk?: string; t: string; ways: Way[]; when?: (g: Game, P: Position, f: Force) => boolean }

/** In the words below, {name} is the stranger, {who} the one of your people who answers, {place} the nearest settlement, {n} how many. */
export const SCENES: Record<string, Scene> = {
  // ---------- at the gate and in the hall ----------
  miller: { art: 'hall', at: 'hall', title: 'The miller’s scales', folk: 'a miller', t: 'A crowd has dragged {name} the miller before you by the apron. They say the scales are wrong. The miller says the crowd is.', ways: [
    { l: 'Weigh the sacks in front of everyone', by: 'steward', base: 35, ok: { t: '{who} weighed forty sacks in the yard. The scales were wrong by the width of a thumb, and the thumb has been fined.', g: { unrest: -10, prosper: 5, learn: 'steward' } }, no: { t: '{who} weighed forty sacks in the yard and they all came out right. Now the miller is angry as well.', g: { unrest: 5 } } },
    { l: 'Fine the miller and be done', ok: { t: 'The miller paid the fine, and the price of flour went up by the same amount.', g: { crowns: 70, prosper: -3 } } },
    { l: 'Talk them all home', by: 'inf', base: 40, ok: { t: '{who} let each of them speak until they were hungry, and then they went home.', g: { unrest: -5 } }, no: { t: '{who} talked for an hour. Someone threw a loaf. It was a light one.', g: { unrest: 4 } } }] },
  walkers: { art: 'hunger', at: 'hall', title: 'People with their beds on their backs', folk: 'a cooper', t: 'Some {n} people are sitting on their bundles outside {place}. They have walked from a town that is not there any more. {name}, who speaks for them, asks for nothing, very carefully.', ways: [
    { l: 'Open the gate to them', cost: { food: 120 }, ok: { t: 'They have moved into the empty cottages by the wall. One of them turns out to be a smith, and all of them know how to work.', g: { pop: 1, prosper: 4, renown: 2 } } },
    { l: 'Take the strong ones into the levy', by: 'tac', base: 40, ok: { t: '{who} picked out {n} who could hold a line, and found that they already knew how to run.', g: { men: 1 } }, no: { t: '{who} asked for soldiers. They had seen enough of those, and walked on in the night.', g: { unrest: 4 } } },
    { l: 'Give them bread and the name of a town', cost: { food: 40 }, ok: { t: 'They left a carved spoon on the gatepost. The watch has hung it up.', g: { renown: 1, unrest: -2 } } }] },
  pig: { art: 'hall', at: 'hall', title: 'Two families and a pig', folk: 'a farmer', t: 'Two families of {place} have been at law about a pig since spring. Yesterday somebody was struck with it. {name} would like you to know that the pig is well.', ways: [
    { l: 'Hear the case from the beginning', by: 'inf', base: 35, ok: { t: '{who} heard it through to the end and found that both families were owed an apology by a third. There was a feast.', g: { unrest: -12, renown: 1 } }, no: { t: '{who} heard it through to the end and gave judgment. Now there are three families in it.', g: { unrest: 6 } } },
    { l: 'Buy the pig', cost: { crowns: 30 }, ok: { t: 'You own a pig. Peace reigns in {place}.', g: { unrest: -6 } } },
    { l: 'Look up what the old law says', by: 'lore', base: 35, ok: { t: '{who} found a judgment from the time of the first Warden. It concerned a goose, but it held.', g: { unrest: -8, learn: 'lore' } }, no: { t: '{who} found four judgments, no two alike, and read out all of them.', g: { unrest: 3 } } }] },
  fever: { art: 'hall', at: 'hall', title: 'Fever in the river lanes', folk: 'a physician', t: 'There is fever in the lanes by the water. {name}, who has been in there all night, washes both hands twice before speaking to you.', ways: [
    { l: 'Shut the lanes and carry in food', by: 'steward', base: 35, cost: { food: 60 }, ok: { t: '{who} had the lanes shut by noon, and bread over the ropes twice a day. It went no further.', g: { unrest: -4, renown: 1 } }, no: { t: '{who} had the ropes up a day too late.', g: { pop: -1, unrest: 6 } } },
    { l: 'Go in and nurse them', by: 'faith', base: 40, ok: { t: '{who} sat up nine nights in the river lanes. They have started to name children after it.', g: { renown: 3, unrest: -10, favour: 1 } }, no: { t: '{who} sat up nine nights in the river lanes, and was carried out on the tenth.', g: { wounds: 35, renown: 2, unrest: -6 } } },
    { l: 'Wait for the frost', by: 'inf', base: 20, ok: { t: 'It burned itself out before the week did.', g: {} }, no: { t: 'It did not wait for the frost.', g: { pop: -1, unrest: 10 } } }] },
  digging: { art: 'cell', at: 'hall', title: 'Somebody is digging', folk: 'a night watchman', t: '{name} of the night watch has had an ear to the cellar floor for three nights. Somebody is digging, and they are digging this way.', ways: [
    { l: 'Wait for them in the dark', by: 'cmb', base: 35, ok: { t: '{who} was sitting on a barrel when the floor opened. They had been to other cellars first, and had it all with them.', g: { crowns: 140, renown: 1 } }, no: { t: '{who} was sitting on the wrong barrel.', g: { crowns: -70, wounds: 15 } } },
    { l: 'Let water into the tunnel', by: 'engineer', base: 40, ok: { t: '{who} turned the mill stream for one hour. A great many surprised people came up in the churchyard.', g: { crowns: 60, prosper: 3, learn: 'engineer' } }, no: { t: '{who} turned the mill stream for one hour. It found the wine cellar.', g: { food: -60 } } },
    { l: 'Find out who drew them the plan', by: 'shadow', base: 35, ok: { t: '{who} followed the mud home, to a clerk with new boots. The clerk is very helpful now.', g: { rumour: 'settle', crowns: 40, learn: 'shadow' } }, no: { t: '{who} followed the mud home, and it was your own mason’s.', g: { unrest: 3 } } }] },
  cup: { art: 'hall', at: 'hall', title: 'A cup of very good wine', folk: 'an envoy', t: 'An envoy, {name}, pours two cups and drinks to old friendship between your houses. The wine is very fine, and the envoy is watching you not drink it.', when: g => g.pos.some(p => p.kind === 'ai' && p.alive && p.faction !== 5), ways: [
    { l: 'Drink', by: 'cmb', base: 45, ok: { t: 'It was only wine. {who} asked for another, and the envoy laughed for the first time in a month.', g: { regard: 14 } }, no: { t: 'It was only wine, the physician says, and does not look sure. {who} was in bed for a week.', g: { wounds: 30, regard: 6 } } },
    { l: 'Change the cups about', by: 'shadow', base: 35, ok: { t: '{who} dropped a ring, and bent, and rose. The envoy drank to the dregs without a blink, and thinks the better of you for it.', g: { regard: 9, learn: 'shadow' } }, no: { t: 'The envoy watched {who} do it, set down the cup, and asked for a horse.', g: { regard: -12 } } },
    { l: 'Speak of a vow, and pour it out for the dead', by: 'faith', base: 40, ok: { t: '{who} poured it out and named the dead of both houses. The envoy wept, quite properly.', g: { regard: 8, renown: 1 } }, no: { t: '{who} named the wrong dead.', g: { regard: -6 } } }] },
  singer: { art: 'hall', at: 'hall', title: 'Somebody wants to sing about you', folk: 'a singer', t: '{name} has walked three weeks to sing in your hall, and has nearly finished a song about your house. It wants an ending, and supper.', ways: [
    { l: 'Hear it as it is', by: 'inf', base: 35, ok: { t: 'It was a good song, and {who} knew when to look modest. They are whistling it in {place}.', g: { renown: 4 } }, no: { t: 'It was a long song, and most of it was about the nose of {who}. They are whistling it in {place}.', g: { renown: -1, unrest: -3 } } },
    { l: 'Pay for a better one', cost: { crowns: 60 }, ok: { t: 'The better one has you on a taller horse.', g: { renown: 3 } } },
    { l: 'Ask what else is sung on the road', ok: { t: 'The singer knew a good deal, and some of it was even in tune.', g: { rumour: 'new' } } }] },
  mason: { art: 'hall', at: 'hall', title: 'A soft place in the wall', folk: 'a mason', t: '{name} the mason put one hand flat on the north wall this morning, and the wall moved. The mason would like some money and nobody to lean on anything.', ways: [
    { l: 'Pay for it to be done properly', cost: { crowns: 90 }, ok: { t: 'It is done properly. The mason has cut a small face into the new stone, and it looks like yours.', g: { prosper: 7 } } },
    { l: 'Look at it yourselves first', by: 'engineer', base: 40, ok: { t: '{who} found a blocked drain and unblocked it. The wall has stopped moving, and the mason has stopped talking.', g: { prosper: 6, learn: 'engineer' } }, no: { t: '{who} found that the wall could move a good deal further.', g: { crowns: -60, prosper: -4 } } },
    { l: 'Have the children sing somewhere else', ok: { t: 'Nobody leans on it. So far nobody has had to.', g: { unrest: 2 } } }] },

  // ---------- on the road and at the fire ----------
  rope: { art: 'road', at: 'road', title: 'A rope across the road', folk: 'a man with a rope', t: 'Six men and a rope. {name}, who holds the end of it, says the road belongs to the lord of this valley, and that there is a toll. They are not all agreed on which lord.', ways: [
    { l: 'Look at them until they let go', by: 'inf', base: 35, ok: { t: '{who} said nothing at all for as long as it took. They have given back what they took from the last people, too.', g: { crowns: 60, renown: 1 } }, no: { t: '{who} looked at them. They looked back, and there were eleven of them by then.', g: { crowns: -50, wounds: 10 } } },
    { l: 'Cut the rope', by: 'cmb', base: 35, ok: { t: 'It took {who} one stroke for the rope and none for the men.', g: { renown: 2, crowns: 30, learn: 'cmb' } }, no: { t: '{who} cut the rope, and then the men behind the hedge stood up.', g: { wounds: 25 } } },
    { l: 'Pay the toll', cost: { crowns: 25 }, ok: { t: 'They took the money and wished you a good road. It was not a bad one.', g: {} } }] },
  milestone: { art: 'way', at: 'road', title: 'The child on the milestone', folk: 'a child', t: 'A child of about seven, {name}, is sitting on a milestone in the rain, waiting, she says, for the king. There has been no king here for three hundred years.', ways: [
    { l: 'Find out where she lives', by: 'wood', base: 35, ok: { t: '{who} read her own small tracks back to an inn, where a grandmother was tearing her hair. You will not be let pay for a meal in that valley again.', g: { renown: 3, food: 60 } }, no: { t: '{who} followed the small tracks round three hills, back to the milestone. She was gone.', g: { food: -30 } } },
    { l: 'Sit down and wait with her', by: 'faith', base: 30, ok: { t: '{who} waited with her until it was dark. Somebody did come. Nobody who was there will say more, but they all sleep better.', g: { favour: 1, mana: 1, renown: 2 } }, no: { t: 'Nobody came. She thanked {who} very politely, and went home.', g: { renown: 1 } } },
    { l: 'Leave her a loaf and ride on', cost: { food: 10 }, ok: { t: 'When you looked back from the ridge the milestone was empty.', g: {} } }] },
  bridge: { art: 'rider', at: 'road', title: 'The knight at the bridge', folk: 'an old knight', t: '{name} has kept this bridge for a year and a day, by a vow, against all comers. There have been two. The knight’s armour is rusted at every joint, and the shield has been painted over.', ways: [
    { l: 'Take up the challenge', by: 'cmb', base: 25, ok: { t: '{who} put {name} into the river in three passes and pulled {name} out again in one. It is a good story already.', g: { renown: 6, learn: 'cmb' } }, no: { t: '{who} is out of the river now, and most of the armour is as well.', g: { wounds: 35, renown: 1 } } },
    { l: 'Ask what the vow was for', by: 'inf', base: 25, ok: { t: 'It was for somebody who is dead. {who} listened to all of it. In the morning {name} was saddled and waiting, and rides with you now.', g: { follower: 'Old knight' } }, no: { t: 'It was a long story, and {who} asked the wrong question near the end.', g: {} } },
    { l: 'Cross downstream', ok: { t: 'The water was cold. The knight saluted you from the bridge.', g: { food: -15 } } }] },
  grave: { art: 'barrow', at: 'road', title: 'An open grave', folk: 'a gravedigger', t: 'There is a grave by the road, freshly dug, with the spade still standing in it. {name}, who dug it, is sitting well back, and says that it was not empty when the sun went down.', ways: [
    { l: 'Look inside', by: 'arcana', base: 35, ok: { t: '{who} went down with a light and came up with a small box that hummed. It has stopped now.', g: { crowns: 130, mana: 1, learn: 'arcana' } }, no: { t: '{who} went down with a light. The light went out.', g: { wounds: 25 } } },
    { l: 'Say the words over it and fill it in', by: 'faith', base: 45, ok: { t: '{who} said the words, all of them, and something under the earth said the last one.', g: { favour: 1, renown: 2, learn: 'faith' } }, no: { t: '{who} said the words. You could hear the digging start again before you were over the hill.', g: {} } },
    { l: 'Walk faster', ok: { t: 'You made very good time that day.', g: {} } }] },
  cart: { art: 'road', at: 'road', title: 'A cart in the ford', folk: 'a wine carter', t: 'A cart of wine has gone over in the ford. {name}, up to the waist in it, is trying to save the barrels, the mule, and what is left of a good name.', ways: [
    { l: 'Put your shoulders to it', by: 'cmb', base: 45, ok: { t: '{who} got under the axle and stood up. The carter has nothing to pay with but wine, and pays.', g: { food: 90, renown: 1 } }, no: { t: '{who} got under the axle, and then so did the mule.', g: { wounds: 15, food: 20 } } },
    { l: 'Rig a rope and a tree', by: 'engineer', base: 45, ok: { t: '{who} looked at it for a while, asked for a rope, and had the cart out before the rope was wet.', g: { food: 110, learn: 'engineer' } }, no: { t: '{who} had the cart halfway out when the tree came too.', g: { food: 10 } } },
    { l: 'Buy what floats', cost: { crowns: 35 }, ok: { t: 'A good deal floated.', g: { food: 130 } } }] },
  hermit: { art: 'fire', at: 'road', title: 'A hermit who knows your name', folk: 'a hermit', t: 'The hermit, {name}, greets each of you by name and offers you the good stone to sit on. There is soup. There is also, it turns out, a riddle.', ways: [
    { l: 'Answer the riddle', by: 'lore', base: 30, ok: { t: '{who} said that it was the sea. The hermit was so pleased that you were told a thing or two for nothing.', g: { rumour: 'settle', map: 1, learn: 'lore' } }, no: { t: '{who} said that it was the sea. It was a door. It is always a door.', g: {} } },
    { l: 'Ask to be taught instead', by: 'inf', base: 35, ok: { t: '{who} stayed up all night by the coals and has been very quiet since.', g: { mana: 1, favour: 1 } }, no: { t: 'The hermit said that this was the lesson, and went to bed.', g: {} } },
    { l: 'Eat the soup', ok: { t: 'It was excellent soup.', g: { wounds: -15 } } }] },
  eyes: { art: 'wolves', at: 'road', title: 'Eyes past the firelight', folk: 'a sentry', t: '{name}, on watch, wakes you by touching your sleeve. There are eyes past the firelight. The one with the most teeth has sat down, like a dog that has been asked in.', ways: [
    { l: 'Go out to meet them', by: 'cmb', base: 35, ok: { t: '{who} walked out with a brand in one hand. There are three good pelts on the cart, and it has been quiet since.', g: { crowns: 70, renown: 1, learn: 'cmb' } }, no: { t: '{who} walked out with a brand in one hand, and it was raining.', g: { wounds: 25, food: -30 } } },
    { l: 'Throw it a bone and see', by: 'wood', base: 35, ok: { t: 'It took the bone from the hand of {who}, and they went in front of you for three days. Nothing else came near.', g: { food: 40, map: 1, learn: 'wood' } }, no: { t: 'It took the bone, and then the ham.', g: { food: -60 } } },
    { l: 'Build up the fire and sing', ok: { t: 'You sang until dawn. The wolves left at the third verse.', g: { food: -10 } } }] },
  badges: { art: 'host', at: 'road', title: 'Men with the badges cut off their coats', folk: 'a sergeant', t: 'A score of soldiers are sitting under the trees with the badges cut off their coats. {name}, who was a sergeant until Tuesday, asks who you are before saying who they were.', ways: [
    { l: 'Offer them pay and a new badge', by: 'tac', base: 35, cost: { crowns: 40 }, ok: { t: '{who} walked down the line once and straightened one strap. They fell in behind you without being told.', g: { men: 1 } }, no: { t: 'They took the pay, slept by your fire, and were gone in the morning with the good kettle.', g: { food: -30 } } },
    { l: 'Ask what they ran from', by: 'inf', base: 45, ok: { t: 'They told {who} all of it, twice, and drew it in the dirt.', g: { rumour: 'settle' } }, no: { t: 'They told {who} it was wolves. Nobody runs from wolves with a drum.', g: { rumour: 'new' } } },
    { l: 'Give them bread and point them home', cost: { food: 40 }, ok: { t: 'The sergeant saluted, from habit.', g: { renown: 2 } } }] },
  smoke: { art: 'burning', at: 'road', title: 'Smoke over the next hill', folk: 'a farmer’s child', t: '{name} comes down the hill at a run, without shoes, and cannot get the words out. There is smoke behind the hill, and it is not chimney smoke.', ways: [
    { l: 'Ride in with swords out', by: 'cmb', base: 30, ok: { t: '{who} came over the hill at a gallop. There had been four of them. The barn is lost, and everybody who had been inside it is not.', g: { renown: 5, crowns: 40, learn: 'cmb' } }, no: { t: '{who} came over the hill at a gallop. There were fourteen of them.', g: { wounds: 35, renown: 2 } } },
    { l: 'Make them think you are an army', by: 'shadow', base: 35, ok: { t: '{who} had every horn blown from every side at once. They ran, and left their horses.', g: { horses: 3, renown: 3, learn: 'shadow' } }, no: { t: '{who} had every horn blown at once. They listened, counted, and came to look.', g: { wounds: 20 } } },
    { l: 'Take the child up and ride for help', ok: { t: 'The child has an aunt two villages on. There was nothing left to help by then.', g: { renown: -1, food: 10 } } }] },
  ferry: { art: 'pyre', at: 'road', title: 'The ferry takes no coin', folk: 'a ferry keeper', t: '{name}, who keeps the ferry, has the last boat over tonight, and takes no money for it. The fare is a secret, and it has to be a true one.', ways: [
    { l: 'Tell a true one', by: 'faith', base: 55, ok: { t: '{who} told it so low that nobody else heard. The ferry keeper was silent halfway over, and then gave one back.', g: { rumour: 'settle', favour: 1 } }, no: { t: '{who} told a true one. The ferry keeper had heard it already, from the last boat.', g: {} } },
    { l: 'Tell a very good lie', by: 'shadow', base: 35, ok: { t: 'The ferry keeper laughed so hard that the boat went in a circle, and said that for a lie like that there was change.', g: { crowns: 80, learn: 'shadow' } }, no: { t: '{who} told a very good lie. It is a cold river.', g: { wounds: 15 } } },
    { l: 'Sleep on this side', ok: { t: 'The boat went over by itself about midnight. Nobody slept much.', g: { food: -10 } } }] },
  maps: { art: 'inn', at: 'road', title: 'A map of somewhere', folk: 'a mapmaker', t: 'In the corner of the inn {name} is selling a map. It is a beautiful map. The mapmaker is less clear about what it is a map of.', ways: [
    { l: 'Look it over first', by: 'lore', base: 35, ok: { t: '{who} turned it the other way up, and there was a river you knew. It is honest work, and it was half price by the end.', g: { map: 1, crowns: -30, learn: 'lore' } }, no: { t: '{who} was sure of it. It is a map of a tablecloth.', g: { crowns: -50 } } },
    { l: 'Trade it for a better story', by: 'inf', base: 35, ok: { t: '{who} told the one about the bridge. The mapmaker has drawn it in, and given you the map.', g: { map: 1 } }, no: { t: '{who} told the one about the bridge. The mapmaker had been there, and it was not like that.', g: {} } },
    { l: 'Buy it and hope', cost: { crowns: 60 }, ok: { t: 'It is a map of somewhere.', g: { map: 1 } } }] },
  saddle: { art: 'rider', at: 'road', title: 'A horse with nobody on it', folk: 'a groom', t: 'A war horse is standing in the road, saddled, with blood on the saddle and none on the horse. {name} the groom has got hold of the bridle and is talking to it.', ways: [
    { l: 'Follow its tracks back', by: 'wood', base: 35, ok: { t: '{who} followed the tracks to a ditch, and there was a knight in it, alive and very rude. The family has sent a purse and a letter.', g: { crowns: 120, renown: 2, learn: 'wood' } }, no: { t: '{who} followed the tracks to a river, and that was the end of them.', g: { food: -20 } } },
    { l: 'Keep the horse', ok: { t: 'It is a good horse. It looks behind you sometimes.', g: { horses: 1 } } },
    { l: 'Let it go where it wants to', by: 'faith', base: 35, ok: { t: 'It took you a way that is on no map, and stopped at a small shrine with the lamp lit.', g: { favour: 1, map: 1 } }, no: { t: 'It wanted to go to a field of oats.', g: { food: 10 } } }] },
};
const FOLK = Object.fromEntries(Object.entries(SCENES).map(([k, s]) => [k, s.folk || 'a stranger']));

const fill = (t: string, m: { name: string; n: number }, place: string, who = 'your people') => t.replace(/\{name\}/g, m.name).replace(/\{who\}/g, who).replace(/\{place\}/g, place).replace(/\{n\}/g, fmt(m.n));
const nearest = (g: Game, P: Position, f: Force) => f.type === 'location' ? f : allForces(g).filter(x => x.type === 'location' && (x.pos === P.id || P.seen[x.id])).sort((a, b) => dist(a.x, a.y, f.x, f.y) - dist(b.x, b.y, f.x, f.y))[0];
const chance = (c: Character, w: Way) => clamp((w.base ?? 100) + stat(c, w.by!) * 4 - c.wounds * 0.15, 5, 95);

export interface Answer { i: number; l: string; /** Who would do it, by what gift, and how likely out of a hundred. None of these for an answer that cannot go wrong. */ who?: Character; by?: Key; odds?: number; cost?: { crowns?: number; food?: number }; /** The house cannot pay for this one. */ dear?: boolean }
export interface AtTheDoor { k: string; title: string; art: string; at: 'hall' | 'road'; t: string; name: string; folk: string; race: Race; force: Force; answers: Answer[] }
/** The meeting on the table this month, in words, with the best of your people for each answer. */
export function atTheDoor(g: Game, P: Position): AtTheDoor | null {
  const m = P.meeting, S = m && SCENES[m.k], f = m && g.forces[m.at]; if (!m || !S || !f || f.pos !== P.id || m.turn !== g.turn) return null;
  const here = charsIn(g, f.id).filter(c => c.pos === P.id); if (!here.length) return null;
  const place = nearest(g, P, f)?.name || 'the next village';
  return { k: m.k, title: S.title, art: S.art, at: S.at, t: fill(S.t, m, place), name: m.name, folk: FOLK[m.k], race: m.race, force: f, answers: S.ways.map((w, i) => {
    const who = w.by ? here.slice().sort((a, b) => chance(b, w) - chance(a, w))[0] : undefined;
    return { i, l: w.l, who, by: w.by, odds: who && Math.round(chance(who, w)), cost: w.cost, dear: (w.cost?.crowns || 0) > P.crowns || (w.cost?.food || 0) > (f.stock.food || 0) };
  }) };
}

/** Carries out the answer the house gave. Returns a refusal, or nothing. */
export function answer(g: Game, P: Position, i: number): string | void {
  const D = atTheDoor(g, P), m = P.meeting, a = D?.answers[i]; if (!D || !m || !a) return '!there is nobody waiting for an answer';
  if (a.dear) return '!you have not enough to give';
  const S = SCENES[m.k], w = S.ways[i], f = D.force, place = nearest(g, P, f)?.name || 'the next village', c = a.who || charsIn(g, f.id).find(x => x.pos === P.id && x.main) || charsIn(g, f.id)[0];
  if (w.cost?.crowns) P.crowns -= w.cost.crowns; if (w.cost?.food) add(f.stock, 'food', -w.cost.food);
  const ok = !w.by || throwDie(g, c, chance(c, w), S.title.toLowerCase()).ok, end = ok ? w.ok : w.no!, more = gain(g, P, f, c, m, end.g || {});
  say(g, P.id, 'chars', `${S.title}: ${fill(end.t, m, place, cname(c))}${more ? ` (${more})` : ''}`, ok ? 'good' : 'bad', `C${c.id}`);
  delete P.meeting;
}
function gain(g: Game, P: Position, f: Force, c: Character, m: Meeting, G: Gain): string {
  const out: string[] = [], L = f.loc, sg = (n: number, w: string) => out.push(`${n > 0 ? '+' : '−'}${fmt(Math.abs(n))} ${w}`);
  if (G.crowns) { const n = Math.max(-P.crowns, G.crowns); if (n) { P.crowns += n; sg(n, 'crowns'); } }
  if (G.food) { const n = Math.max(-(f.stock.food || 0), G.food); if (n) { add(f.stock, 'food', n); sg(n, 'food'); } }
  if (G.horses) { add(f.stock, 'horses', G.horses); sg(G.horses, G.horses > 1 ? 'horses' : 'horse'); }
  if (G.draughts) { add(f.stock, 'draughts', G.draughts); sg(G.draughts, 'draughts'); }
  if (G.wounds) { const w = clamp(c.wounds + G.wounds, 0, 90) - c.wounds; if (w) { c.wounds += w; out.push(`${c.name} is ${w > 0 ? 'hurt' : 'mending'}, wounds ${Math.round(c.wounds)}%`); } }
  if (G.renown) { const n = Math.max(-P.renown, G.renown); if (n) { renown(g, c, P.id, n); sg(n, 'renown'); } }
  if (L && G.unrest) { L.unrest = clamp(L.unrest + G.unrest, 0, 100); sg(G.unrest, 'unrest'); }
  if (L && G.prosper) { L.prosperity = clamp(L.prosperity + G.prosper, -100, 200); sg(G.prosper, 'prosperity'); }
  if (L && G.pop) { const n = Math.round(G.pop > 0 ? m.n : -L.pop * 0.02); L.pop = Math.max(50, L.pop + n); sg(n, 'people'); }
  if (G.men) { const n = Math.max(6, Math.round(m.n / (L ? 5 : 2))); if (putTroops(f, troop(m.race, L ? 'militia' : 'spearmen', n, L ? 1 : 3))) sg(n, L ? 'militia' : 'spearmen'); else out.push('there was no room for them in the ranks'); }
  if (G.favour && stat(c, 'faith')) { c.favour = stat(c, 'faith') * 3 + 6; out.push(`the favour of ${c.name} is full`); }
  if (G.mana && stat(c, 'arcana')) { c.mana = stat(c, 'arcana') * 3; out.push(`the mana of ${c.name} is full`); }
  if (G.regard) { const q = P.crowns >= 0 ? envoyOf(g, P, m) : undefined; if (q) { q.regard[P.id] = clamp((q.regard[P.id] || 0) + G.regard, -100, 100); out.push(`${q.name} thinks ${G.regard > 0 ? 'better' : 'worse'} of you`); } }
  if (G.learn) { c.xp[G.learn] = (c.xp[G.learn] || 0) + 25; out.push(`${c.name} learned something of ${STATNAME[G.learn]}`); }
  if (G.rumour === 'settle') { const r = (P.rumours || []).filter(x => !x.state).sort((a, b) => b.r - a.r)[0], T = r && taleOf(g, P, r); if (r && T) { settle(g, P, r, T); say(g, P.id, 'tidings', T.lie ? `You know now that there was nothing in what ${r.by} told you: “${r.t}”` : `You know now that ${r.by} spoke the truth, and where the place is: “${r.t}”`, T.lie ? 'info' : 'good'); out.push(T.lie ? 'one rumour laid to rest' : 'one rumour proved true'); } else travellers(g, P, 1); }
  if (G.rumour === 'new') travellers(g, P, 1);
  if (G.map) { const at = farSpot(g, P, f, m); if (at) { for (let y = at[1] - 3; y <= at[1] + 3; y++) for (let x = at[0] - 3; x <= at[0] + 3; x++) if (inb(g, x, y) && !prov(g, x, y).v) P.explored[y * g.w + x] = 1; out.push('new country on your chart'); } }
  if (G.follower && ownChars(g, P.id).length < 14) { const k = newChar(g, { name: m.name, pos: P.id, force: f.id, race: m.race, role: G.follower, cmb: 9, tac: 5, inf: 4, wounds: 20, acts: 0 }); out.push(`${cname(k)} has joined your house`); }
  return out.join(', ');
}
/** The house an envoy speaks for: the same one for as long as the envoy stands there. */
const envoyOf = (g: Game, P: Position, m: Meeting) => { const all = g.pos.filter(q => q.kind === 'ai' && q.alive && q.faction !== 5 && q.id !== P.id && P.id in q.regard); return all.length ? all[(m.n + m.turn) % all.length] : undefined; };
/** Country the house has never seen, not too far away to be of use. */
function farSpot(g: Game, P: Position, f: Force, m: Meeting): [number, number] | null {
  const R = { rng: m.n * 7919 + m.turn * 131 };
  for (let i = 0; i < 60; i++) { const x = f.x + Math.round((rnd(R) - 0.5) * 30), y = f.y + Math.round((rnd(R) - 0.5) * 30); if (inb(g, x, y) && !P.explored[y * g.w + x] && !prov(g, x, y).v && prov(g, x, y).t !== 'water') return [x, y]; }
  return null;
}

/** Decides who, if anyone, is at a house's door: next month, or on the `first` day of a house at once. */
export function caller(g: Game, P: Position, first = false) {
  delete P.meeting; if (!P.alive) return;
  const R = { rng: (Math.imul(g.seed | 0, 0x27d4eb2f) ^ Math.imul(g.turn + 3, 0x165667b1) ^ Math.imul(P.id + 11, 0x9e3779b1)) | 0 }; rnd(R); rnd(R);
  const turn = g.turn + (first ? 0 : 1), road = P.arch === 'hero' ? 0.85 : P.arch === 'company' ? 0.75 : 0.6;
  if (!first && rnd(R) > road) return;
  const at = ownForces(g, P.id).filter(f => charsIn(g, f.id).some(c => c.pos === P.id)); if (!at.length) return;
  // where most of the house's people are, they are most likely to be met
  const s = at.reduce((n, f) => n + charsIn(g, f.id).length, 0); let u = rnd(R) * s; const f = at.find(x => (u -= charsIn(g, x.id).length) <= 0) || at[0];
  const kinds = Object.keys(SCENES).filter(k => SCENES[k].at === (f.type === 'location' ? 'hall' : 'road') && (!SCENES[k].when || SCENES[k].when!(g, P, f)));
  // each is met once before any is met twice, and the longest ago comes round first
  const low = Math.min(...kinds.map(k => P.feats[`met_${k}`] || 0)), k = pick(R, kinds.filter(x => (P.feats[`met_${x}`] || 0) <= low));
  P.feats[`met_${k}`] = turn;
  const L = nearest(g, P, f), race = (L?.loc?.race || 'marchfolk') as Race;
  P.meeting = { k, turn, who: 0, at: f.id, name: personName(() => rnd(R), race).split(' ')[0], race, n: 20 + Math.floor(rnd(R) * 60) };
}
export const callers = (g: Game, first = false) => humans(g).forEach(P => caller(g, P, first));
