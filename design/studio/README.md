# The studio

These scripts make the painted pictures in `src/art/`. The game does not need them to run or to build; they are here so that a picture can be made again or a new one added in the same hand.

Everything is modelled in Python, lit and rendered with Blender's Cycles through the `bpy` module, and then painted over by `brush.py`, which lays down strokes that follow the forms. The cloth of a house is rendered in a neutral tone and saved with a mask, so the game can dye it in any house's colour.

## Setting up

    python3 -m venv venv && venv/bin/pip install bpy numpy scipy opencv-python-headless pillow
    git clone https://github.com/makehumancommunity/makehuman

The people start from MakeHuman's base mesh and targets, which are released under CC0. Say where they are with `MH_DATA=makehuman/makehuman/data`.

## Making pictures

Each script writes PNG files into a working folder, here `lab/`. No graphics card is needed; on four processor cores a portrait takes about three minutes and a landscape about four.

| What | Command |
|---|---|
| People | `folk.py lab/full 1000 20 marchfolk-crown-f0 …` (`cast.everyone()` lists them all) |
| Rooms behind them | `scenes.py lab/scenes-full hall 1800 1200 12`, also `camp` and `cell` |
| Buildings and walls | `town.py lab/town-summer summer all`, and the same for winter |
| The land round a holding | `land.py lab/land/plains-summer.png plains summer` |
| Battlefields: every land in summer and winter | `sights.py lab/wars war-plains-summer …`, then `export.py lab ../.. war` |
| Soldiers and camp gear | `troop.py lab/troop all` |
| Miniatures for a fight at close quarters: the ten callings from behind and in front, thirteen kinds of monster, and their dens | `minis.py lab/minis all` (`ROUGH=.6` for a quick look), then `export.py lab ../.. mini field` |
| Far places as travellers tell of them, the war tent, the camp fire, the road, the title | `sights.py lab/sights all` |
| Still lifes for the cards: one for every kind of order | `stills.py lab/stills all` |
| The oak of the table, the beam and the grain of vellum | `textures.py lab/textures` |
| Everything into the game | `export.py lab ../..`, or only some of it: `export.py lab ../.. sights stills` |

`THREADS` sets how many processor threads a render uses, `SPP` how many samples, and `AGAIN=1` makes a picture that exists already once more.

## Where things are

- `bl.py`, `build.py`: shorthand for Blender, building materials, houses, towers, trees, the camera and the sun.
- `human.py`, `person.py`, `hair.py`, `wear.py`, `outfit.py`, `cast.py`: a person from bones to buttons, and who there is.
- `cast.OWN` holds the few who are nobody's character: the steward, the squire and the bards who stand beside a new player. They are rendered like everyone else, by name.
- `sights.py` and `stills.py` are lists of small scenes, each a function that builds the place and says where the light, the air and the eye are. A new one is a new function; `SIZE=.5` gives a quick look at it.
- `minis.py` casts its figures from the same bodies as the portraits. `mini` makes one that is seen from both sides and carries the colours of its house, `foe` one that is only met from the front, `den` the place it lives in.
- `town.py` and `Town.tsx` share one ground plan: a step on the ground is three points of the picture, and the wall stands 130 steps out.
