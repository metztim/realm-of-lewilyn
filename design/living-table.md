# The living table

What the game should feel like, and how the pieces fit. Written for whoever works on it next.

## The idea

You sit at a table. On it lies the world, drawn on vellum. The land your people know stands up out of the sheet; the rest is ink, guesswork and hearsay. Round the rim sit the people who serve you, and one of them speaks for the others. Cards, dice and a seal are what you play with. When the month turns, things happen, and most of what happens in the world happens far from you: you hear of it late, second-hand, and not always truly.

Three games in one:

- **Strategy game:** the great chart, hosts as painted pieces, holdings, routes, seasons.
- **Role-playing game:** painted people with a face, wounds, gear and candles to spend; scenes you walk into; someone who talks to you.
- **Dungeons and dragons:** a d20 for whatever is not certain, a teller at the fire, tables of rumours, and a companion who fits who you are.

## Rules it keeps

1. What the picture shows is not also written out.
2. Nothing big is redrawn while the picture stands still. Living things are small, drawn on their own layer, and stop when nobody looks or when motion is unwanted.
3. A desk is shown only what its house may know. Ink beyond the known land is invented from noise, never from the hidden map.
4. Old saves open. New fields are optional.
5. Half a screen (about 900 points wide, beside a chat) comes first, then wide, then a phone.

## The world hears late

`src/engine/rumour.ts`. The engine writes a **tale** for whatever is worth telling, with its place and weight. Only the full state holds tales. Each month every human house may hear some of them, as a **rumour**: later the farther off it was, with the place blurred to a ring, numbers rounded to words, houses they never met described by their colours, and a teller who saw it, had it from someone who did, or heard it over a cup. Some are wrong. A second voice narrows the ring. Watching the place, or asking after it, settles it.

## Dice

Whatever used to be a hidden percentage is a throw of a d20: needs N or better. The throw is written in the month's report and rolled again before the player's eyes when they read it.

## Who speaks

`src/net/roles.ts` is the one table of roles; the screen, the server's tools and the skill read it.

| House | Who speaks | Where |
|---|---|---|
| Warden | the council of four | the hall |
| Captain | the squire | the war tent |
| Company | the fellowship | the fire |
| Hero | the bard | the road |
