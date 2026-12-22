# Design

`directions/` holds the three visual directions explored for the game in December 2026: Leadlight, Tincture, and Postmark. Open `directions/index.html` to compare them.

Leadlight was chosen, with the lit relief map (`directions/1-leadlight/game-relief.html`), and is what the game and the site now use. The other two are kept for reference and are not maintained.

Every page is plain HTML and CSS with the game's own copy. `directions/tools/capture.cjs` retakes the screenshots with the repo's Electron.

`studio/` makes the painted pictures of people, towns, and hosts. See `studio/README.md`.
