// One corner of the realm, shared by all three directions so the maps can be compared like for like.
// Thornwold as House Corvane knows it: p plains, f forest, d deepwood, h hills, m mountain, o moor,
// s fen, w waste, ~ water, . not yet explored. The top left province is 30,27.
window.REALM = {
  ox: 30, oy: 27,
  rows: [
    '..mmmmmmh.....',
    '.hmmmmmhhhp...',
    '~fhmmhhhppphw.',
    '~ffhhpppppphww',
    '~~foopppphhwww',
    '~sfooppppfhhww',
    '~ssoopphffdhw.',
    '~~sopphhfddh..',
    '.~sspphffdd...',
    '..~spph.fd....',
  ],
  // f: faction (0 free, 1 Lantern, 2 Deepforge, 3 Greenwake, 4 Tidewater, 5 Ashen); mine: held by House Corvane
  holdings: [
    { name: 'Ashmouth', kind: 'town', x: 6, y: 4, f: 1, mine: true },
    { name: 'Coldmoot', kind: 'village', x: 3, y: 6, f: 1, mine: true },
    { name: 'Greymere', kind: 'village', x: 4, y: 8, f: 1, mine: true },
    { name: 'Stonehallow', kind: 'village', x: 6, y: 9, f: 1, mine: true },
    { name: 'Larkwall', kind: 'hamlet', x: 7, y: 7, f: 1, mine: true },
    { name: 'Colddale', kind: 'hamlet', x: 10, y: 5, f: 1, mine: true },
    { name: 'Redmarch', kind: 'castle', x: 9, y: 3, f: 2 },
    { name: 'Caer Vannoch', kind: 'city', x: 5, y: 2, f: 0, seat: true },
  ],
  lairs: [{ x: 9, y: 7, ruin: false }, { x: 8, y: 1, ruin: true }],
  forces: [
    { name: 'Corvane host', x: 7, y: 5, f: 1, mine: true },
    { name: 'Pencroft riders', x: 10, y: 3, f: 2 },
    { name: 'Ashen warband', x: 12, y: 4, f: 5 },
  ],
  march: [[7, 5], [8, 5], [9, 4], [10, 4]],
  river: [[4, 0], [4, 1], [4, 2], [3, 3], [3, 4], [2, 5], [1, 5], [0, 5]],
  roads: [
    [[6, 4], [5, 5], [4, 6], [3, 6]],
    [[6, 4], [7, 5], [7, 6], [7, 7]],
    [[6, 4], [7, 3], [8, 3], [9, 3]],
    [[3, 6], [4, 7], [4, 8]],
  ],
  regions: [{ name: 'Thornwold', x: 5.6, y: 5.9 }, { name: 'The Ashwaste', x: 12.1, y: 2.5, small: true }],
  factions: ['The Free Folk', 'The Lantern Court', 'The Deepforge Oath', 'The Greenwake Kindred', 'The Tidewater League', 'The Ashen Host'],
};
// A steady pseudo-random number from a province's place, so a map looks the same on every load.
window.REALM.hash = function (x, y, k) {
  let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return ((h >>> 0) % 10000) / 10000;
};
window.REALM.at = function (x, y) {
  const r = window.REALM.rows[y]; return r && x >= 0 && x < r.length ? r[x] : '.';
};
