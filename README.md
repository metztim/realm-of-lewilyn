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
| `npm run rumours` | Lets two worlds run for years and checks the news that travels in them: when it arrives, how blurred it is, how often it proves true, and that no desk is ever sent the tale behind it. |
| `npm run table` | Opens a practice chronicle on port 5190 for trying the game with an assistant (see below). |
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

Open the server's address in a browser, pick up "A new tale", choose who you are, and press the line at the foot of the sheet that says how it is played. There you choose "With others", the pace, the courier's hour, the length, and an optional word that people need to join. Then give the others the server's address, the chronicle's code, and the word.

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

To see first how the new version takes the chronicles a server holds, run `npm run test:saves -- DATA_FOLDER`. It works on a copy: it opens every desk, checks that the world, the orders, and the courier's hour are as they were, seats an assistant, and has the courier ride once.

Three things keep this safe:

- **Saves stay readable.** A change to the game must load every save an older version wrote. New fields are optional or are filled in by `adopt` in `src/engine/world.ts`, which runs on every save the server or a desk loads.
- **Every month is kept.** Before the courier rides, the server writes the month to `months/` in the data folder and keeps the last 24 for each world. If a new version breaks a turn, the server puts the world back as it was and stops its clock, and an older month can be restored by hand.
- **Rules change from the next turn.** A turn that has been carried out is never run again, so an update changes what happens from the next month on.

### Listing your server

The game's site shows the servers in [`servers.json`](servers.json) and asks each one for its worlds, so the list is always current. To add yours, open a pull request that adds an entry, or fill in the "List my game server" issue form. The address must start with `https://`, because the site cannot ask a plain HTTP server.

### Joining

Open the address the host gave you in a browser, or start the desktop app, take the card "With others", and type the address there. Pick the chronicle and make your character. At most three houses in a faction can have a player.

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

The game is made to be played with an AI assistant such as Claude open beside it. The two share one table. The assistant is the voice: it says what happened and what it means, lets the council argue, and keeps the forecasts, the charts, and the long reports in its own chat. The game is the stage: it shows the land, the people, and what moved, and it turns to whatever the assistant is talking about. A decision can be made on either side, with a word in the chat or a click on the screen, and the other side knows at once.

Without an assistant the same month can be played alone. Your own people then put the questions on the screen, and the reports, the forecast, and the reckoning are in the book of the house (the book at the top of the screen).

### A part that fits your house

Who the assistant is depends on who you are. `src/net/roles.ts` holds the four parts, and the screen, the server, and the skill all read them from there.

| You are | The assistant is | What that is like |
|---|---|---|
| **A warden** | your council | Four advisers in the hall who do not always agree. You hear them out and decide. |
| **A captain** | your squire | One pair of quick feet in the war tent: brings the reports, says what the soldiers say, and carries your orders. |
| **A company** | the fellowship | Your own people round the fire, each with a voice, a grudge, and an idea. |
| **A hero** | your bard | Tells your story as it happens, sets the scene, asks what you do, and lets the dice answer. |

It can play a scene on your screen: a painted place, whoever stands in it, one of them speaking, and answers to choose from. What you click or type there is what it hears, so the two of you can go through a month without leaving the picture. It also reads you the rumours of the month in the voice of whoever brought them.

### A month at the table

There are four ways to play a month, and a player may change from one to another at any time:

| Way | What it is |
|---|---|
| **Just the big question** | What happened, the one decision that matters, and the council does the rest. |
| **Walk me through it** | Six stops in order, a question at each. |
| **Take the month for me** | Everything peaceful is ordered by the strategy the house has written down. It never starts a war. |
| **Freestyle** | Any order, any subject. |

The six stops go from the outside in: **last month**, the **course** of the house and the question of the month, the **host**, the **people**, the **land**, and the **seal**. The host comes before the people and the people before the land, because where the force goes decides who is free, and both decide what must be fed, armed, and paid.

To try it on your own computer without touching any other chronicle, run `npm run table`. It opens a practice chronicle on a port of its own and prints a link for the browser and an address for the assistant.

### Seating one

1. Open the game, press Assistant at the top of the screen, and make an address for your assistant. It looks like `https://your.server/mcp/ABC123.a-long-key` and is shown once.
2. Give the address to your assistant as a remote MCP server:
   - **Claude (web, desktop, phone):** Settings, Connectors, add a custom connector, paste the address.
   - **Claude Code:** `claude mcp add --transport http lewilyn "ADDRESS"`
   - **Codex:** `codex mcp add lewilyn --url "ADDRESS"`
   - Any other assistant that speaks the Model Context Protocol over HTTP takes the same address.
3. Say: "Let's play the month."

The server must be reachable from where the assistant runs. Claude's connectors call from the internet, so the server needs a public HTTPS address; a server on your own computer works with Claude Code and other assistants that run there.

To send the assistant away, press "Send the assistant away" in the same place. Making a new address puts the old one out.

### What the assistant can do

| Tool | What it does |
|---|---|
| `sit_down` | Opens a sitting: how the player wants to play, the strategy and the journal, what happened, what lies ahead, and the question of the month. |
| `tell`, `listen` | Play a scene on the player's screen, with someone of the house, the stranger at the door, or the teller of a rumour speaking, and wait for what the player answers there. |
| `show_round` | Leads a newcomer through the first months, scene by scene, in the part that fits the house. |
| `turn_to`, `show` | Turn the player's screen to a stop of the month, or to a place, a force, a person, or a moment of last month, with a line spoken by someone of the house. |
| `propose`, `decide` | Lay up to three plans on the table, as cards on the screen and side by side over six months in the chat, and carry out the one the player takes. |
| `fill_in` | The council gives its peaceful orders for whatever is still open. It passes over anything that would empty the chest. |
| `set_strategy` | Writes down the course, the goals, and the strategy in the player's own words, and keeps a journal with a line a month. |
| `look_at_table` | What the player sees and what they have done with their own hands. |
| `get_briefing` | Where the house stands, when the courier rides, what needs an eye. |
| `read_report` | Any monthly report the house has, whole or by section. |
| `get_house`, `get_world`, `look_at_map` | The house's holdings, forces, and characters; the houses it has met, the wars, the Seats, the contests; the land it has mapped. |
| `council` | The four seats of the council, who holds each, how each speaks, and what each advises, with orders ready to write. |
| `order_catalog`, `order_options`, `plan_march` | Every order, the valid choices of one order as things stand, and a road for a march. |
| `forecast` | The months ahead for the desk as it is, or for any set of orders the player wants to try, without writing anything. Made for comparing plans and drawing charts. |
| `get_orders`, `write_orders`, `remove_orders`, `seal_orders` | The desk: read it, write on it, clear it, seal it. |
| `read_letters`, `send_letter` | Letters between the players. |
| `suggest_improvement` | A note to the host on how the game could be better. |

In a chat that shows MCP apps, a proposal comes with a card that draws the plans side by side.

The server also offers ready-made prompts (begin, walk me through it, just the big question, take the month for me, hold a council, speak as one of my people, what if), and [`assistant/lewilyn-advisor`](assistant/lewilyn-advisor/SKILL.md) is a skill for Claude with the same working method, for players who want to install it.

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

## The table, and word from afar

The game is laid out as a table by candlelight. On it lies the great chart, a sheet of vellum far larger than the land you know. What your people have explored stands up out of the sheet in lit relief, in the colours of the season, by day or by night. Beyond it is only ink, guessed at by whoever drew it. Hosts, monsters, and companies stand on the land as painted miniatures. The chart zooms and pans with the mouse or with two fingers, and a right drag turns it.

- **Rumours.** Most of what happens, happens far from you. A battle, a burning town, a great death, or a beast on the move sets out on foot, and reaches your house a month or a season late, told by someone who saw it, had it from a cousin, or made it up. You get a picture in the smoke, a voice, and a ring on the chart instead of a place. Some of it is wrong. Three flames say how sure the teller was. A second voice narrows the ring. Going there to look, or sending somebody to ask (order C26), settles it, and the picture is stamped as proved or never so.
- **A stranger at the door.** Now and then somebody waits for an answer: a pedlar, a deserter, a widow with a map. Each answer names the one of your people best fitted to give it and what the die must show.
- **An honest d20.** Whatever is uncertain is a throw of a twenty-sided die that needs a number or better. The throw is made when the month turns, written in the report, and rolled again before your eyes when you read it.
- **The month told back.** When the courier returns, the month is told in pictures: the marches on the chart, the battles, the throws, what the smoke showed, and who is at the door. Battles between armies are fought on painted fields with your leaders in the line. A party against monsters is fought in miniature. Any past month can be told again from the Report page in the book.
- **The written report** is still the full account. It lies in the book with the officers, the orders, the realm, the heralds, and the almanac.

The turn packet prints a flat painted sheet of the same land, and a machine without WebGL 2 shows that sheet as its map.

**Turn packet** (Report page) prints the turn on paper: the map as your house knows it with numbered columns and rows, your forces and characters, what you have sighted, and an order sheet in the sequence the orders are carried out, with the orders you have already written filled in. It is for planning away from the screen. Orders are still written and sealed at the desk; reading a filled-in sheet back from a photo is not built.

## How it plays

You head one house of twelve, sworn to one of four factions in the Realm of Lewilyn. The High Warden is dead, seven walled Seats stand free, and a fifth power, the Ashen Host, raids out of the eastern waste. A faction that holds four Seats for three months together wins. Otherwise the highest score wins when the chronicle closes, and your own house is ranked among all houses by renown.

### The first months

"A new tale" on the title page asks one thing first: who are you? Four doors stand open, for a warden, a captain, a company, and a hero. Behind each you make a character: a painted face, a name, a people, arms, and what they say about you, which gives a gift and a flaw. A die picks for you if you would rather not. How it is played (alone or with others, in a living world or among twelve houses, and how fast) has an answer that suits a newcomer and can be changed under one line at the foot of the sheet.

Then somebody of your own takes you in hand. A captain meets a squire at the chart, a warden the steward and the council in the hall, a company its fellows at the fire, and a hero a bard on the road. The table is almost empty at first. What lies on it is put there one thing at a time, when you need it, over about four months of short scenes that follow what you really do: `src/net/firsts.ts` holds them. "I know my way about" ends it at once. With an assistant at the table, the assistant leads the same scenes in the same part. A house from before the overhaul is shown only what is new.

### A month

A turn is one month in the Realm and one sitting for you:

1. Read the turn report. It covers your treasury, holdings, forces, characters, battles round by round, sightings, the faction council, deeds, and the tidings of the Realm.
2. Give your orders on the picture. The medals on the left are the chart, your people together in their hall, tent, camp, or on the road, word from afar, the door, and then your holdings, your forces, and your people one by one. Each opens as a scene of its own:
   - A holding is a painted town that grows with its people. Click the fields, the mine, the keep, the walls, the barracks, the square, or a guild to set the people's labour, rations and taxes, building, mustering, and trade.
   - A force is its battle line. Place leaders in its slots and set how it marches, what it does when it meets an enemy, and when it gives ground.
   - A march is made on the chart. Pick a force, then click a province or drag from its banner; the dots show the month's reach, and on arrival the bar under the map offers what the force can do there (storm, sack, besiege, assail a lair).
   - A character stands in their room with a character sheet, their wounds and gear, and the deeds open to them this month. The candles beside each face are the hours they have left.
   There are 66 orders in all: assignments and transfers, building, character actions (study, muster, drill, parley, spy, sabotage, cast, claim a deed), trade, military orders, marches, and production settings. Any of them can still be given by name from the Orders page of the book, which also holds the month's plan in the sequence it is carried out.
3. Hear the council. Four of your own people sit on it and speak for the land, the host, the purse, and the name. Set a course for the house (tend the land, raise the host, take new land, or win a name; a hero band wins a name or fills the purse) and the council weighs its advice by it and shows the goals the course sets, with how far along each one is. For every decision they lay cards on the table, their own choice first, each with the face of the one who speaks for it. Take one, take all, or take none. A captain hears this from officers, a company from its fellows, and a hero from companions; the rules are the same. The same council can be asked in every holding, force, and character view, and it gives its opinion on any order you pick up. When the month ends the council can fill in what you left open. It gives peaceful orders only: it never starts a fight, and the only march it orders is the march home. A first chronicle opens with a five-step list for the first month.
4. The road along the foot of the screen takes the month in a fixed order: last month, the course, the host, the people, the land, and the seal, with what is still open at each stop. Walk it or ignore it.
5. Press the wax seal. In a timed chronicle the courier leaves at four in the morning. When you play alone and you are not ready, the courier waits. Nothing in the Realm moves until your orders are sealed, so an absence costs you nothing. In a shared chronicle the courier keeps its hour.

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

The people, towns, hosts, far-off sights, and miniatures are painted pictures made for this game. They are modelled and lit in Blender through its Python module, painted over by a small brush-stroke program, and shipped as WebP files in `src/art/`; the scripts are in `design/studio/`. The human figures start from the MakeHuman base mesh and its targets, which their authors released under CC0. While a scene stands open nothing in it is drawn again.

## Layout of the code

| Path | Contents |
|---|---|
| `src/engine/` | The whole game as pure TypeScript with a seeded random generator. A save is the game object as JSON. |
| `src/art/` | The painted pictures: `people` and `faces`, `rooms`, `town` and `land` for the holdings, `host` for soldiers, miniatures, tokens, and lairs, `war` for battlefields, `sights` for the title page and what is told of far places, `stills` for the still lifes on the cards, `stuff` for oak and vellum. |
| `src/engine/rumour.ts` | Tales and rumours: what is worth telling, how word of it travels, and how it goes wrong. |
| `src/engine/meeting.ts` | Chance meetings: who waits at the door, what can be answered, and what comes of it. |
| `src/engine/origins.ts` | Who the head of a house was before the first month, with the gift and the flaw. |
| `src/engine/orders.ts` | Every order as data: its fields, help text, odds, and effect. The interface builds each order's particulars from this list, and every order's fields are cleaned here before the order runs. |
| `src/engine/turn.ts` | Turn processing, production, upkeep, the council, sighting, victory, and one report per house with a player. |
| `src/engine/world.ts` | The living world: regions, how a new one is made and joined to the map, and the hero band. |
| `src/engine/contests.ts` | Contests, the yearly reckoning, the annals, and what a house knows of the almanac. |
| `src/engine/view.ts` | What one house may know of the game. The server sends each desk this view and nothing more. |
| `src/engine/ai.ts` | The computer-run houses and the stewards of absent players. |
| `src/net/protocol.ts` | The shapes the server and the game exchange, and the courier's timetable. |
| `server/` | The game server: plain Node HTTP with no dependencies, JSON files on disk, and seats held by a key that is stored hashed. |
| `server/mcp.ts` | The assistant's door: the Model Context Protocol over HTTP, the tools an assistant is given, and the ready-made prompts. It works only on the view of the house the assistant's key belongs to. |
| `assistant/` | A skill for Claude on how to advise a house through that door. |
| `server/sitting.ts`, `server/clerk.ts`, `server/card.ts` | The tools for playing a month together, what the assistant's tools share, and the card that draws plans side by side in the chat. |
| `src/net/table.ts`, `src/ui/link.ts` | The table a player and an assistant share, and the desk's side of it. |
| `demo/` | The practice page: the game beside a chat in one browser page, with no server (`npm run table:page` builds it into `dist-demo/`). |
| `src/net/roles.ts`, `src/net/firsts.ts` | The part played by whoever sits beside the player, and the scenes of the first months. |
| `design/living-table.md` | What the game should feel like and the rules its look keeps, for whoever works on it next. |
| `src/ui/` | The interface in Preact: title page, doors and character making, lobby, the great chart with playback and marching, the scenes of a holding, a force, a character, the house, and a battle, the cards and the hand they are dealt to, the month told back, the book of the house, letters, the turn packet, and the arms and seals drawn from names. |
| `src/ui/relief.ts`, `src/ui/chart.ts`, `src/ui/overland.ts`, `src/ui/life.ts` | The chart: the land in relief, the inked vellum beyond it, what stands and moves on both. |
| `src/ui/counsel.ts` | The council's advice, built on the same code that writes a steward-run house's orders, and the helpers that place and describe orders given from the picture. |
| `src/ui/advisors.ts` | The council's seats, the courses and their goals, the choices in each decision, the opinion on an order in hand, and the stops of the inspection. |
| `electron/` | The desktop shell. The page runs sandboxed and reaches save files through a four-call bridge. |
| `site/` | The game's page: one HTML file with its pictures and short clips, which lists the servers in `servers.json` and the worlds on each. `npm run site:publish` copies it into a `timmetz-nl` checkout beside this one. The trailer is kept only there, in `public/realm-of-lewilyn/trailer/`, because of its size. |
| `deploy/` | What a host needs to keep the server running on a Mac. |
| `scripts/` | The update script for a server, the headless simulation, the living-world simulation, the order smoke test, the shared-play test, the assistant's test (`npm run test:mcp`), the fuzzer, and the replay of the council's advice. |

## Known limits

- The assistant's address carries its key, as the return link carries the seat's. Anyone who has it can write that player's orders and letters until the player makes a new one.
- An assistant is as honest as its player. The server keeps hidden things hidden from it, but it cannot know what a player tells their assistant from outside the game.
- The table shared with an assistant has been tested by script and in a browser on a practice chronicle, and not yet by several players at once.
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
- The interface is laid out for a window of about 900 points beside a chat first, then for a wide one, then for a phone. A whole month can be played on a phone, but reading a battle line or a long report is easier on something larger.
- The rumours, the chance meetings, and the first months are tested by simulation and by hand on a handful of seeds.

## License

MIT. See [LICENSE](LICENSE).
