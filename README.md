# Sealed Orders

A turn-based strategy game for the desktop, played by courier. You write a month of orders for your house, seal them, and read the report when the courier returns: the next morning, three days later, or a week later. One sitting a turn, with a lot to decide in it.

The game is an original design inspired by the play-by-mail game Legends (Midnight Games, later Harlequin Games). It borrows the structure that made that game deep, and none of its names, setting, text, or art.

## Running the game

The packaged Mac app is built with:

```bash
npm install
```

```bash
npm run package
```

The app lands in `release/Sealed Orders-darwin-arm64/Sealed Orders.app`. It is unsigned. Built on the Mac that runs it, it opens with a double-click. Chronicles are saved as JSON files in `~/Library/Application Support/Sealed Orders/chronicles`.

Other ways to run it:

| Command | What it does |
|---|---|
| `npm start` | Builds and opens the game in an Electron window without packaging. |
| `npm run dev` | Serves the game in a browser on port 5183. Saves go to the browser's storage. |
| `npm run sim -- 7 60` | Plays seed 7 for 60 turns with every house run by the computer and prints the outcome. Add `-r 12` to print report 12. |
| `npm run smoke` | Writes every order the desk offers, for every sponsor, across three kinds of house, and fails loudly if any order throws. |
| `npm run typecheck` | Type-checks engine and interface. |

## How it plays

You head one house of twelve, sworn to one of four factions in the Reach of Ysmere. The High Warden is dead, seven walled Seats stand free, and a fifth power, the Ashen Host, raids out of the eastern waste. A faction that holds four Seats for three months together wins. Otherwise the highest score wins when the chronicle closes, and your own house is ranked among all houses by renown.

A turn is one month in the Reach and one sitting for you:

1. Read the turn report. It covers your treasury, holdings, forces, characters, battles round by round, sightings, the faction council, deeds, and the tidings of the Reach.
2. Write orders at the orders desk. There are 61 orders: assignments and transfers, building, character actions (study, muster, drill, parley, spy, sabotage, cast, claim a deed), trade, military orders (conquer, sack, besiege, patrol, assail a lair), marches plotted on the map, and production settings.
3. Seal the orders. In a timed chronicle the courier leaves at four in the morning. If you are not ready, the courier waits. Nothing in the Reach moves until your orders are sealed, so an absence costs you nothing.

An order that cannot be carried out is not refused at the desk. It fails in the field and the report says why, as in the postal games.

### Limits on your time

- **Pace:** one turn a day, one every three days, one a week, or untimed for practice.
- **Candle:** an optional limit on desk time per turn. The top bar counts the minutes and shows when the limit has passed. It never locks you out.
- **Length:** 24, 36, or 60 turns.

### Kinds of house

- **Warden:** a walled town, a levy, and an economy to run. The most to do each turn.
- **Captain:** a small castle and a trained company. Strong in the field, thin in the purse.
- **Company:** seven gifted characters and a hamlet. Lives by lairs, deeds, and covert work.

## What comes from Legends, and what does not

Taken as structure, from the Legends rulebook and the Harlequin Games site:

- Orders written in advance and resolved for everyone at once, in fixed phases, with character and military orders before or after movement.
- The pieces: characters, forces, holdings with guilds and markets, on a grid of provinces.
- Forces with eight battle slots (a front line of five, a reserve of three) and an overall commander, a set retreat threshold, and standing encounter orders.
- One military order per force per turn, movement points with terrain costs, and routes plotted province by province.
- A population split among trades, a harvest that follows the seasons, and wares worth more the farther they travel.
- Deeds that only a limited number of characters can claim, chances given in words, and long written reports.

Original to this game: the setting, factions, peoples, names, deeds, spells, items, map generator, combat formulas, economy, computer-run houses, the faction council that votes on war and peace, the waiting courier, and the candle.

## Layout of the code

| Path | Contents |
|---|---|
| `src/engine/` | The whole game as pure TypeScript with a seeded random generator. A save is the game object as JSON. |
| `src/engine/orders.ts` | Every order as data: its fields, help text, odds, and effect. The orders desk builds its forms from this list. |
| `src/engine/turn.ts` | Turn processing, production, upkeep, the council, sighting, victory, and the report. |
| `src/engine/ai.ts` | The computer-run houses. |
| `src/ui/` | The interface in Preact: map canvas, report, orders desk, realm, the Reach, and the almanac. |
| `electron/` | The desktop shell. The page runs sandboxed and reaches save files through a four-call bridge. |
| `scripts/` | The headless simulation and the order smoke test. |

## Known limits

- One player against computer-run houses. There is no multiplayer and no diplomacy by letter, which was half the life of the postal game.
- Balance is tuned by all-computer simulation over a handful of seeds, with little play by a person so far.
- The Mac app is built for Apple silicon and is unsigned.
- The interface is laid out for a desktop window at least 1,120 points wide.

## Sources

- [Legends (play-by-mail game), Wikipedia](https://en.wikipedia.org/wiki/Legends_(play-by-mail_game))
- [Harlequin Games](https://www.harlequingames.com/), including its [rules](https://www.harlequingames.com/rules/), [modules](https://www.harlequingames.com/modules/), and [advice](https://www.harlequingames.com/advice/) pages
- [Legends rulebook, version 2.7.12 (PDF)](https://www.harlequingames.com//wp-content/uploads/legends2.7.12.pdf)
