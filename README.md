# The Realm of Lewilyn

A deep, turn-based strategy game for people with little time. You head a house in a fantasy realm, write a month of orders in one sitting, seal them, and read the report when the courier returns. On a server the courier rides twice a week, so the game fits around a job and a family, and nobody is rushed.

It is an old mechanic brought into a modern multiplayer game. Before the internet, people played vast strategy games by post: you mailed in a sheet of orders, a moderator ran the turn for hundreds of players, and weeks later a long report came back. The Realm of Lewilyn keeps what made those games good (simultaneous turns, written orders, a report per player, hidden information, diplomacy by letter, and days to think) and adds what the post never could: a map in relief, a playback of each month, letters that arrive at once, a server that runs the turn on the hour, and a world anyone can join from a browser.

There are two kinds of game. A closed chronicle has twelve houses, a last turn, and a winner; you play it alone against eleven houses run by the computer, or with up to eleven other people. A living world has no last turn: it keeps running on a game server, anyone can join at any time, and the map grows by a region for every house that settles. You can also keep a living world on your own computer and play it alone.

The game's page, with the worlds you can join right now, is at [timmetz.nl/realm-of-lewilyn](https://timmetz.nl/realm-of-lewilyn/).

The game is an original design in the play-by-mail tradition, inspired by the game Legends. It is not affiliated with that game or its publishers and uses none of its names, setting, text, or art.

## Running the game

The packaged Mac app is built with:

```bash
npm install
```

```bash
npm run package
```

The app lands in `release/The Realm of Lewilyn-darwin-arm64/The Realm of Lewilyn.app`. It is unsigned. Built on the Mac that runs it, it opens with a double-click. Chronicles are saved as JSON files in `~/Library/Application Support/The Realm of Lewilyn/chronicles`.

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
| `npm run advice` | Plays houses of every kind on the council's advice alone, under each course, and counts the advised orders the field refused. Add `-v` to list them. |
| `npm run outlook` | Plays houses on peaceful orders and compares what the clerks forecast for the month (treasury, granaries) with what the month then brings. Add `-v` to list the misses. |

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
| `REALM_DATA` | `./data` | The folder where chronicles are kept, two JSON files each. Back this folder up to keep the games. |
| `REALM_DIST` | `./dist` | The built game the server hands to browsers. |
| `REALM_ADMIN_KEY` | none | When set, only someone who knows this key can open a new chronicle on the server. |

Open the server's address in a browser, choose "With others" under "Begin a chronicle", and open the lobby. You set the pace, the courier's hour, the length, and an optional word that people need to join. Then give the others the server's address, the chronicle's code, and the word.

The server has no accounts and no encryption of its own. For play over the internet, put it behind a reverse proxy or tunnel that serves HTTPS, set `REALM_ADMIN_KEY`, and give every chronicle a word.

### Keeping a server running

`deploy/` holds what a host needs to keep the server up on a Mac:

- `deploy/run.sh` starts the bundled server (`npm run server:bundle` builds it) and reads its settings from `~/.config/realm-of-lewilyn/env`, one `NAME=value` per line, so no key lives in the repository.
- `deploy/com.lewilyn.server.plist` is a launchd service that runs it at login and restarts it if it stops.

On Linux, a systemd unit that runs `deploy/run.sh` does the same job.

### Opening a world for others

A host who wants a public world without playing the first house can open one with no founder. The stewards keep its four regions until people arrive, and the first person to found a house there becomes the host of that world:

```bash
curl -X POST http://localhost:5184/api/games -H 'content-type: application/json' -d '{"name":"The first realm","world":true,"unfounded":true,"days":[1,4],"hour":21,"tzOffset":-420,"adminKey":"YOUR_KEY"}'
```

`days` are the weekdays the courier rides (0 is Sunday), `hour` is the courier's hour, and `tzOffset` is the host's offset from UTC in minutes as JavaScript gives it (`-420` is UTC+7).

### Improving a game that is running

A world does not have to end for the game to change. The server keeps each world as plain JSON and reads it again when it starts, so a new version of the game takes over every world on that server, old and new, at the next restart:

```bash
scripts/update.sh "launchctl kickstart -k gui/$(id -u)/com.lewilyn.server"
```

The script saves a copy of the data folder, pulls the newest code, type-checks, rebuilds, and runs the restart command you give it. Players who have the game open in a browser see a button that reloads the page into the new version. The desktop app is updated by building it again.

Three things keep this safe:

- **Saves stay readable.** A change to the game must load every save an older version wrote. New fields are optional or are filled in by `adopt` in `src/engine/world.ts`, which runs on every save the server or a desk loads.
- **Every month is kept.** Before the courier rides, the server writes the month to `months/` in the data folder and keeps the last 24 for each world. If a new version breaks a turn, the server puts the world back as it was and stops its clock, and an older month can be restored by hand.
- **Rules change from the next turn.** A turn that has been carried out is never run again, so an update changes what happens from the next month on.

### Listing your server

The game's site shows the servers in [`servers.json`](servers.json) and asks each one for its worlds, so the list is always current. To add yours, open a pull request that adds an entry, or fill in the "List my game server" issue form. The address must start with `https://`, because the site cannot ask a plain HTTP server.

### Joining

Open the address the host gave you in a browser, or start the desktop app and type the address under "Join a shared chronicle". Pick the chronicle, name your house, and choose a faction and a kind of house. At most three houses in a faction can have a player.

- **Return link:** taking a seat gives you a personal return link, shown when you sit down and under Letters. The link is your seat. Open it in any browser, on any device, to sit down there again, and keep it to yourself. If you lose it, the host can issue a new one, and the old link stops working.
- **Late arrivals:** the host opens the chronicle when the table is ready. Houses nobody took are run by their stewards, and a newcomer can take one over at any point. They get a briefing on the house in place of the reports they never read.
- **Leaving:** a player who leaves hands the house back to its stewards.

### How shared play differs

- **The courier waits for no one.** It rides at its hour and carries out whatever lies on each desk, sealed or not. Sealing only tells the others you are done. The host can let the courier leave early once every desk has sealed. An untimed chronicle turns when every desk has sealed.
- **Absence:** an empty desk means the house holds its ground for that month. A player can ask the steward to write the orders whenever their desk is empty, and after three silent months the steward takes over anyway until the player writes again.
- **What you see:** the server keeps the whole game and gives each desk only what its house knows: its own holdings, forces, and characters, what its scouts sighted, and what its faction shares. Reports are written per house.
- **Letters:** players write to one house, to their faction, or to everyone. Letters arrive at once. Stewards do not read them.
- **The host's keys:** the host can send the courier now, stop and start the clock, give everyone another day, and hand an absent player's house to its stewards.
- **If a turn fails:** the server puts the chronicle back as it was before the turn and stops its clock, so nothing is lost while the fault is looked at.

## Playing with an assistant

The game is made to be played with an AI assistant such as Claude open beside it. The two share the work: **the game is the table and shows; the assistant is the council and tells.** The assistant reads the reports, walks the player through the month, reckons and charts the months ahead, and writes the orders the player agrees on. The screen keeps to pictures. The assistant talks to the game server, never to the code, and it gets the same view as the player's own desk.

### Seating one

1. Open the game, go to Council (or Letters), and make an address for your assistant. It looks like `https://your.server/mcp/ABC123.a-long-key` and is shown once.
2. Give the address to your assistant as a remote MCP server:
   - **Claude (web, desktop, phone):** Settings, Connectors, add a custom connector, paste the address.
   - **Claude Code:** `claude mcp add --transport http lewilyn "ADDRESS"`
   - **Codex:** `codex mcp add lewilyn --url "ADDRESS"`
   - Any other assistant that speaks the Model Context Protocol over HTTP takes the same address.
3. Keep the game open in one window and the chat in another, and say how you want to take the month.

The server must be reachable from where the assistant runs. Claude's connectors call from the internet, so the server needs a public HTTPS address; a server on your own computer works with Claude Code and other assistants that run there.

To send the assistant away, press "Send the assistant away" in the same place. Making a new address puts the old one out.

### Three ways to take a month

| Say | What happens |
|---|---|
| "Sit with me" | The council walks the month with you in five beats. You decide; it shows, reckons, and writes. |
| "Rule in my name" | No time this month. The council takes the whole month inside the limits in the house book and reports in a few lines. Unless the book says otherwise it takes no venture, sends no letter, and does not seal. |
| "At my call" | No agenda. Click around the game and ask about whatever is on your screen. |

### A month in five beats

1. **The courier**: what happened. The screen plays the month in pictures; the chat tells it.
2. **The course**: is the plan still sound. Last month is held against the house book and the course of the house.
3. **The moves**: the handful of decisions that are really yours, taken in the order urgent, the host, your people, the land, the house. Intent first: the books can be made to fit it afterwards.
4. **The keeping**: everything the council would do unasked, taken in one word, and the fine print for those who want it.
5. **The seal**: the desk read back, the bill and the months ahead, a line in the house book, and the seal.

The bar across the top of the board shows where the month stands. The **house book** (under Council) holds what the house is trying to do in the player's own words, what the assistant may do when it rules in their name, and a line for each month. It is kept on the server, so a new conversation picks up where the last one stopped.

### Two screens, one table

- The assistant can **turn the game screen** to what it speaks of (`show`): a town, a force, one of the people, a province, a stop of the month in pictures, a battle. A note says why the screen moved, and "Follow" switches this off.
- The game **tells the assistant what the player is looking at** (`on_screen`), so "what should I do with this one?" has an answer.
- Orders the assistant writes appear on the desk within a second or two and are marked for a while.
- Where the chat can show MCP Apps, `draw` puts **boards in the chat**: the months ahead as charts, decisions as cards with a Choose button, the month's beats, the desk. Elsewhere the same facts come back as data for the assistant to draw or tabulate.

### The quiet desk

While an assistant is seated the screen drops what the chat now carries: the council's advice boxes, the forecasts beside each town and force, and the words that explain a picture or argue for an order. What is clear in the picture is not said again in text. "Keep the council on the screen as well" under Council brings it all back, and a desk with no assistant is unchanged.

### What the assistant can do

| Tool | What it does |
|---|---|
| `begin_sitting`, `beat` | The month laid out, the way of sitting, and each of the five beats with its facts and how to run it. |
| `take` | Writes the options the player chose, and on a word the whole keeping. |
| `show`, `on_screen` | Turns the player's screen to something; says what the player is looking at. |
| `house_book`, `write_in_book`, `set_course` | The standing plan, the limits for ruling in the player's name, a line a month, and the course of the house. |
| `draw` | A board in the chat: months ahead, decisions, the month, the desk, the courier at a glance. |
| `get_briefing`, `read_report` | Where the house stands, and any monthly report, whole or by section. |
| `get_house`, `get_world`, `look_at_map` | The house's holdings, forces, and characters; the houses it has met, the wars, the Seats, the contests; the land it has mapped. |
| `council` | The four seats of the council, who holds each, how each speaks, and what each advises, with orders ready to write. |
| `order_catalog`, `order_options`, `plan_march` | Every order, the valid choices of one order as things stand, and a road for a march. |
| `forecast` | The months ahead for the desk as it is, or for any set of orders the player wants to try, without writing anything. |
| `get_orders`, `write_orders`, `remove_orders`, `seal_orders` | The desk: read it, write on it, clear it, seal it. |
| `read_letters`, `send_letter` | Letters between the players. |
| `suggest_improvement` | A note to the host on how the game could be better. |

The server also offers ready-made prompts (sit with me, rule in my name, at my call, hold a council, speak as one of my people, what if, after the courier), and [`assistant/lewilyn-advisor`](assistant/lewilyn-advisor/SKILL.md) is a skill for Claude with the same working method, for players who want to install it.

### Why it cannot cheat

- **It sees what the desk sees.** Every tool works on the view the server sends to the player's own desk (`src/engine/view.ts`) and on nothing else. Unseen land, other houses' treasuries and orders, the seed, and the dice never cross the door. The forecast and the council's advice are reckoned on that view too.
- **It can only write orders.** What an assistant writes goes on the desk as orders. The rules run on the server when the courier rides, as they do for every desk, and an order that cannot be carried out fails in the field. There is no tool that changes a rule, a store, or a die.
- **Its key is not the seat.** The assistant's key opens `/mcp` for one house. It cannot open the seat, leave the chronicle, issue keys, or use the host's keys, and the desk's own API refuses it. The key is stored hashed, the player can take it away at any time, and a seat that is given a new return link loses its assistant too.
- **Everyone can do the same, and everyone can see who does.** The list of desks marks each player who has brought an assistant.
- **Players improve the game by suggesting, not by changing.** `suggest_improvement` writes a note to `suggestions.jsonl` in the data folder, at most twelve a day from one desk. The host reads the notes (in the file, at `GET /api/games/ID/suggestions` with the host's seat, or through the host's own assistant) and decides what goes into the game. Rules change only through the code, at the next restart, for every house at once.

## The living world

A living world is one persistent map that never closes. It differs from a closed chronicle in these ways:

- **It grows.** The world opens with four regions. Each player who founds a house brings a new region with it, stitched onto the frontier: a Seat, free settlements, lairs, a ruin, relics made for that world alone, and houses run by stewards. A newcomer starts far from the old powers. A player can also take over a steward-run house.
- **Nobody wins it.** At the end of each year the heralds count every house in four ways (realm, arms, deeds, and trade), name the first in each, and write the year into the annals. Then the count begins again.
- **Contests are the games inside it.** The heralds proclaim hunts, crusades against the Ashen Host, fairs, tourneys, and wagers, and a house can proclaim one too. Each runs a few months and ends with a victor and a purse. A house pledges (order B19) to the ones it likes and ignores the rest. Most are open only to houses with a banner nearby; a few are open to the whole world. Steward-run houses and wandering bands pledge as well. Contests also run in a closed chronicle.
- **A house knows only its corner.** The map shows what the house has explored, houses it has not met have no name, and the almanac holds only the beasts, relics, spells, and deeds the house has seen, owned, or heard of, with a count of what is still unknown. The rest comes by scouting, rumor, and letters.
- **The pace is set by weekdays.** A world on a server turns on Monday and Thursday mornings by default; the host can choose every day or every Monday. A world kept on your own computer uses the same paces as a closed chronicle, untimed included.

## The map, the playback, and paper

The map is the main stage: the land in lit relief, by day or by night, the arms of each house on its forces and holdings, region names across the land, and mist where nobody of your house has been. It zooms and pans with the mouse or with two fingers, and a right drag turns it. The turn packet prints a flat painted sheet of the same land, and a machine without WebGL 2 shows that sheet as its map.

When the courier returns, **Watch the month** plays the month back on the map: the marches your house made or witnessed, then each battle, capture, and cleared lair in turn, with a line of text for each. **Watch the battle** shows one battle as two lines of figures, round by round, with the losses the report recorded. The written report is still the full account, and any past report can be played again from the Report tab.

**Turn packet** (Report tab) prints the turn on paper: the map as your house knows it with numbered columns and rows, your forces and characters, what you have sighted, and an order sheet in the sequence the orders are carried out, with the orders you have already written filled in. It is for planning away from the screen. Orders are still written and sealed at the desk; reading a filled-in sheet back from a photo is not built.

## How it plays

You head one house of twelve, sworn to one of four factions in the Realm of Lewilyn. The High Warden is dead, seven walled Seats stand free, and a fifth power, the Ashen Host, raids out of the eastern waste. A faction that holds four Seats for three months together wins. Otherwise the highest score wins when the chronicle closes, and your own house is ranked among all houses by renown.

A new chronicle is set up in four steps (the table, your house, its kind, and the pace), each a choice between cards. "Play now" on the start screen skips them and opens a practice chronicle: a Captain's house, played alone and without a clock.

A turn is one month in the Realm and one sitting for you:

1. Read the turn report. It covers your treasury, holdings, forces, characters, battles round by round, sightings, the faction council, deeds, and the tidings of the Realm.
2. Give your orders on the picture. The roster on the left lists your holdings, your forces, and your people, and each opens as a view of its own:
   - A holding is a drawn town that grows with its people. Click the fields, the mine, the keep, the walls, the barracks, the square, or a guild to set the people's labour, rations and taxes, building, mustering, and trade.
   - A force is its battle line. Place leaders in its slots and set how it marches, what it does when it meets an enemy, and when it gives ground.
   - A march is made on the map. Pick a force, then click a province or drag from its banner; the dots show the month's reach, and on arrival the bar under the map offers what the force can do there (storm, sack, besiege, assail a lair).
   - A character is a portrait with the deeds open to them this month.
   There are 66 orders in all: assignments and transfers, building, character actions (study, muster, drill, parley, spy, sabotage, cast, claim a deed), trade, military orders, marches, and production settings. Any of them can still be given by name from the Plan tab, which also holds the month's plan in the sequence it is carried out.
3. Hear the council. Four of your own people sit on it and speak for the land, the host, the purse, and the name. Set a course for the house (tend the land, raise the host, take new land, or win a name; a hero band wins a name or fills the purse) and the council weighs its advice by it and shows the goals the course sets, with how far along each one is. For every decision the Council tab gives the council's choice and the other choices, each with who speaks and why. Take one, take all, or take none. The same council can be asked in every holding, force, and character view, and it gives its opinion on any order you pick up. When the month ends the council can fill in what you left open. It gives peaceful orders only: it never starts a fight, and the only march it orders is the march home. A first chronicle opens with a five-step list for the first month.
4. Or walk the inspection. It takes the month in a fixed order: the report, the course, every holding, every person, every force, the house, and the seal, with the council's choices at each stop and one button to take them.
5. End the month and seal the orders. In a timed chronicle the courier leaves at four in the morning. When you play alone and you are not ready, the courier waits. Nothing in the Realm moves until your orders are sealed, so an absence costs you nothing. In a shared chronicle the courier keeps its hour.

An order that cannot be carried out is not refused at the desk. It fails in the field and the report says why, as in the postal games.

### Limits on your time

- **Pace:** one turn a day, one every three days, one a week, or untimed for practice or for an evening at one table.
- **Candle:** an optional limit on desk time per turn. The top bar counts the minutes and shows when the limit has passed. It never locks you out. In a shared chronicle each player sets their own.
- **Length:** 24, 36, or 60 turns for a closed chronicle. A living world has none.

### Kinds of house

- **Warden:** a walled town, a levy, and an economy to run. The most to do each turn.
- **Captain:** a small castle and a trained company. Strong in the field, thin in the purse.
- **Company:** seven gifted characters and a hamlet. Lives by lairs, deeds, and covert work.
- **Hero:** a band of four with no hall and no land, only in a living world. It cannot conquer or sway a holding. It lives by bounties (C22), single combat (C23), service for pay at a settlement's gate (M12), lairs, and contests, and it travels farther than any house.

## Design

The game follows the play-by-mail tradition: orders are written in advance and carried out for every house at once in fixed phases, a turn is a long written report, and an order that cannot be carried out fails in the field instead of at the desk.

Everything in it was made for this game: the setting, factions, peoples, names, orders, deeds, spells, items, map generator, combat formulas, economy, computer-run houses, the faction council that votes on war and peace, the waiting courier, the stewards who keep an absent player's house, the candle, the living world with its regions, yearly reckoning, and contests, the hero band, the hidden almanac, the playback of the month, and the turn packet.

## Layout of the code

| Path | Contents |
|---|---|
| `src/engine/` | The whole game as pure TypeScript with a seeded random generator. A save is the game object as JSON. |
| `src/engine/orders.ts` | Every order as data: its fields, help text, odds, and effect. The interface builds each order's particulars from this list, and every order's fields are cleaned here before the order runs. |
| `src/engine/turn.ts` | Turn processing, production, upkeep, the council, sighting, victory, and one report per house with a player. |
| `src/engine/world.ts` | The living world: regions, how a new one is made and joined to the map, and the hero band. |
| `src/engine/contests.ts` | Contests, the yearly reckoning, the annals, and what a house knows of the almanac. |
| `src/engine/view.ts` | What one house may know of the game. The server sends each desk this view and nothing more. |
| `src/engine/ai.ts` | The computer-run houses and the stewards of absent players. |
| `src/net/protocol.ts` | The shapes the server and the game exchange, and the courier's timetable. |
| `server/` | The game server: plain Node HTTP with no dependencies, JSON files on disk, and seats held by a key that is stored hashed. |
| `server/mcp.ts` | The assistant's door: the Model Context Protocol over HTTP, the tools an assistant is given, and the ready-made prompts. It works only on the view of the house the assistant's key belongs to. |
| `server/sitting.ts` | A month at the table with an assistant: the five beats, which decisions are the player's and which the council keeps, and what each beat tells. |
| `server/board.ts` | The board the assistant draws in the chat (an MCP App): charts of the months ahead, decisions as cards, the month's beats. One page that brings everything with it. |
| `assistant/` | A skill for Claude on how to sit as the council of a house through that door. |
| `src/ui/` | The interface in Preact: start screen, lobby, relief map with playback and marching, the views of a holding, a force, a character, the house, and a battle, the council, the report, the month's plan, the world, heralds, letters, the almanac, the turn packet, and the arms and seals drawn from names. |
| `src/ui/counsel.ts` | The council's advice, built on the same code that writes a steward-run house's orders, and the helpers that place and describe orders given from the picture. |
| `src/ui/advisors.ts` | The council's seats, the courses and their goals, the choices in each decision, the opinion on an order in hand, and the stops of the inspection. |
| `src/ui/Sitting.tsx` | What the game shows of the assistant: the bar with the five beats, the three ways to take a month, the house book. `Game.tsx` follows the assistant's pointer and tells the server what the screen shows. |
| `src/ui/can.ts`, `src/ui/fights.ts` | The parts of the interface's reckoning that the server shares, kept free of anything that needs a browser. |
| `electron/` | The desktop shell. The page runs sandboxed and reaches save files through a four-call bridge. |
| `site/` | The game's page, a single HTML file that lists the servers in `servers.json` and the worlds on each. |
| `deploy/` | What a host needs to keep the server running on a Mac. |
| `scripts/` | The update script for a server, the headless simulation, the living-world simulation, the order smoke test, the shared-play test, the assistant's test (`npm run test:mcp`), the fuzzer, and the replay of the council's advice. |

## Known limits

- The assistant's address carries its key, as the return link carries the seat's. Anyone who has it can write that player's orders and letters until the player makes a new one.
- An assistant is as honest as its player. The server keeps hidden things hidden from it, but it cannot know what a player tells their assistant from outside the game.
- The assistant's door has been tested by script and with the protocol's own client library. The panel under Letters has been type-checked and built but not yet used by a real table.
- Shared play has no accounts. The return link is the seat, so anyone who has a player's link can write that player's orders.
- The server has no rate limiting and speaks plain HTTP. It needs a reverse proxy or tunnel in front of it for HTTPS. See the note under Hosting before you put it on the internet.
- The courier's hour is fixed to the host's clock offset on the day the chronicle was made. When daylight saving time changes, the hour shifts by one.
- Stewards do not read letters, and their regard for other houses means nothing between two houses that both have a player.
- Shared play is tested by script and by hand at one computer with several browser windows. It has not been played yet by a real table over days.
- Balance is tuned by all-computer simulation over a handful of seeds, with little play by a person so far.
- A living world is tested by simulation up to 24 regions and 120 months, where a save is about 11 MB and the slowest turn about 160 ms. Nothing larger or longer has been run, and old regions are never retired.
- A war for a vacant Seat is not a contest kind yet. The kinds are hunt, crusade, fair, tourney, and wager.
- In a living world kept on your own computer, the save file holds the whole world, so the fog is a courtesy there. On a server each desk receives only what its house knows.
- The Mac app is built for Apple silicon and is unsigned.
- The interface is laid out for a desktop window. A phone gets a stacked layout that suits reading the report, watching the playback, letters, contests, sealing, and small changes to orders. Playing a full turn is easier on a desktop or tablet.

## License

MIT. See [LICENSE](LICENSE).
