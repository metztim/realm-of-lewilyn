# Sealed Orders

A turn-based strategy game for the desktop, played by courier. You write a month of orders for your house, seal them, and read the report when the courier returns: the next morning, three days later, or a week later. One sitting a turn, with a lot to decide in it.

You can play alone against eleven houses run by the computer, or with up to eleven other people, each at their own desk, in a chronicle kept on a game server that one of you runs.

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
| `npm run typecheck` | Type-checks the engine, the interface, and the game server. |
| `npm run server` | Builds the game and starts the game server for shared chronicles on port 5184. |
| `npm run server:dev` | Starts the game server without rebuilding the game first. |
| `npm run server:bundle` | Builds the server into one file, `dist-server/server.mjs`, that runs with plain Node beside the `dist` folder. |
| `npm run test:mp` | Plays shared chronicles over HTTP with a controlled clock: lobby, views, orders, the courier's hour, letters, takeovers, absences, host powers, and a restart. |
| `npm run fuzz` | Throws malformed and hostile orders at the order desk and fails if one of them breaks the game state. |

## Playing with others

A shared chronicle lives on a game server. One person runs the server, and everyone else needs only a browser or the desktop app.

### Hosting

Start the server on the computer that will keep the chronicles:

```bash
npm run server
```

The server listens on this computer only, at `http://localhost:5184`, until you let other computers in:

```bash
HOST=0.0.0.0 npm run server
```

| Setting | Default | Meaning |
|---|---|---|
| `PORT` | `5184` | The port the server listens on. |
| `HOST` | `127.0.0.1` | The address it binds to. `0.0.0.0` lets other computers reach it. |
| `SEALED_DATA` | `./data` | The folder where chronicles are kept, two JSON files each. Back this folder up to keep the games. |
| `SEALED_DIST` | `./dist` | The built game the server hands to browsers. |
| `SEALED_ADMIN_KEY` | none | When set, only someone who knows this key can open a new chronicle on the server. |

Open the server's address in a browser, choose "With others" under "Begin a chronicle", and open the lobby. You set the pace, the courier's hour, the length, and an optional word that people need to join. Then give the others the server's address, the chronicle's code, and the word.

The server has no accounts and no encryption of its own. For play over the internet, put it behind a reverse proxy that serves HTTPS, set `SEALED_ADMIN_KEY`, and give every chronicle a word.

### Joining

Open the address the host gave you in a browser, or start the desktop app and type the address under "Join a shared chronicle". Pick the chronicle, name your house, and choose a faction and a kind of house. At most three houses in a faction can have a player.

- **Seat key:** taking a seat gives you a seat key, shown in the lobby and under Letters. The key is your seat. Paste it into the game on another computer to sit down there, and keep it to yourself.
- **Late arrivals:** the host opens the chronicle when the table is ready. Houses nobody took are run by their stewards, and a newcomer can take one over at any point. They get a briefing on the house in place of the reports they never read.
- **Leaving:** a player who leaves hands the house back to its stewards.

### How shared play differs

- **The courier waits for no one.** It rides at its hour and carries out whatever lies on each desk, sealed or not. Sealing only tells the others you are done. The host can let the courier leave early once every desk has sealed. An untimed chronicle turns when every desk has sealed.
- **Absence:** an empty desk means the house holds its ground for that month. A player can ask the steward to write the orders whenever their desk is empty, and after three silent months the steward takes over anyway until the player writes again.
- **What you see:** the server keeps the whole game and gives each desk only what its house knows: its own holdings, forces, and characters, what its scouts sighted, and what its faction shares. Reports are written per house.
- **Letters:** players write to one house, to their faction, or to everyone. Letters arrive at once. Stewards do not read them.
- **The host's keys:** the host can send the courier now, stop and start the clock, give everyone another day, and hand an absent player's house to its stewards.
- **If a turn fails:** the server puts the chronicle back as it was before the turn and stops its clock, so nothing is lost while the fault is looked at.

## How it plays

You head one house of twelve, sworn to one of four factions in the Reach of Ysmere. The High Warden is dead, seven walled Seats stand free, and a fifth power, the Ashen Host, raids out of the eastern waste. A faction that holds four Seats for three months together wins. Otherwise the highest score wins when the chronicle closes, and your own house is ranked among all houses by renown.

A turn is one month in the Reach and one sitting for you:

1. Read the turn report. It covers your treasury, holdings, forces, characters, battles round by round, sightings, the faction council, deeds, and the tidings of the Reach.
2. Write orders at the orders desk. There are 61 orders: assignments and transfers, building, character actions (study, muster, drill, parley, spy, sabotage, cast, claim a deed), trade, military orders (conquer, sack, besiege, patrol, assail a lair), marches plotted on the map, and production settings.
3. Seal the orders. In a timed chronicle the courier leaves at four in the morning. When you play alone and you are not ready, the courier waits. Nothing in the Reach moves until your orders are sealed, so an absence costs you nothing. In a shared chronicle the courier keeps its hour.

An order that cannot be carried out is not refused at the desk. It fails in the field and the report says why, as in the postal games.

### Limits on your time

- **Pace:** one turn a day, one every three days, one a week, or untimed for practice or for an evening at one table.
- **Candle:** an optional limit on desk time per turn. The top bar counts the minutes and shows when the limit has passed. It never locks you out. In a shared chronicle each player sets their own.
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

Original to this game: the setting, factions, peoples, names, deeds, spells, items, map generator, combat formulas, economy, computer-run houses, the faction council that votes on war and peace, the waiting courier, the stewards who keep an absent player's house, and the candle.

## Layout of the code

| Path | Contents |
|---|---|
| `src/engine/` | The whole game as pure TypeScript with a seeded random generator. A save is the game object as JSON. |
| `src/engine/orders.ts` | Every order as data: its fields, help text, odds, and effect. The orders desk builds its forms from this list, and every order's fields are cleaned here before the order runs. |
| `src/engine/turn.ts` | Turn processing, production, upkeep, the council, sighting, victory, and one report per house with a player. |
| `src/engine/view.ts` | What one house may know of the game. The server sends each desk this view and nothing more. |
| `src/engine/ai.ts` | The computer-run houses and the stewards of absent players. |
| `src/net/protocol.ts` | The shapes the server and the game exchange, and the courier's timetable. |
| `server/` | The game server: plain Node HTTP with no dependencies, JSON files on disk, and seats held by a key that is stored hashed. |
| `src/ui/` | The interface in Preact: start screen, lobby, map canvas, report, orders desk, realm, the Reach, letters, and the almanac. |
| `electron/` | The desktop shell. The page runs sandboxed and reaches save files through a four-call bridge. |
| `scripts/` | The headless simulation, the order smoke test, the shared-play test, and the fuzzer. |

## Known limits

- Shared play has no accounts. The seat key is the seat, so anyone who has a player's key can write that player's orders.
- The server has no rate limiting and speaks plain HTTP. See the note under Hosting before you put it on the internet.
- The courier's hour is fixed to the host's clock offset on the day the chronicle was made. When daylight saving time changes, the hour shifts by one.
- Stewards do not read letters, and their regard for other houses means nothing between two houses that both have a player.
- Shared play is tested by script and by hand at one computer with several browser windows. It has not been played yet by a real table over days.
- Balance is tuned by all-computer simulation over a handful of seeds, with little play by a person so far.
- The Mac app is built for Apple silicon and is unsigned.
- The interface is laid out for a desktop window. A narrow window or a phone gets a simpler stacked layout that is enough to read a report, write orders, and seal them.

## Sources

- [Legends (play-by-mail game), Wikipedia](https://en.wikipedia.org/wiki/Legends_(play-by-mail_game))
- [Harlequin Games](https://www.harlequingames.com/), including its [rules](https://www.harlequingames.com/rules/), [modules](https://www.harlequingames.com/modules/), and [advice](https://www.harlequingames.com/advice/) pages
- [Legends rulebook, version 2.7.12 (PDF)](https://www.harlequingames.com//wp-content/uploads/legends2.7.12.pdf)
