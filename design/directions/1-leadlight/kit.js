// Leadlight: the realm as a stained-glass window. Every province is a pane of coloured glass held in
// lead, terrain is painted on in dark vitreous line, and the arms are heraldic glass panels.
(function () {
  const R = window.REALM, S = 64, COLS = R.rows[0].length, ROWS = R.rows.length, W = COLS * S, H = ROWS * S;
  const LEAD = '#0a0d14', PALE = '#f7f1dc', STAIN = '#f7d774';
  const GLASS = {
    p: ['#d6c65a', '#cbb94c', '#e0d270'], f: ['#2e9e62', '#27905a', '#3aaa6c'], d: ['#136b46', '#0f5f3e', '#19754e'],
    h: ['#c88a3c', '#bc7e33', '#d29646'], m: ['#8e90ac', '#8385a2', '#9a9cb6'], o: ['#b483a8', '#a8789c', '#be8fb2'],
    s: ['#3a8f8c', '#338482', '#459a96'], w: ['#77686c', '#6c5e62', '#827377'], '~': ['#2459cc', '#1f4fbd', '#2b63d8'],
    '.': ['#171c2a', '#151a27', '#1a2030'],
  };
  // glass for each power: [field, lighter piece]
  const POWER = [['#c9d0c6', '#e3e8e0'], ['#f0b429', '#f7d774'], ['#c2262e', '#de4a3c'], ['#1f8a5b', '#37a873'], ['#2456cc', '#4f8cf0'], ['#6b3fa0', '#8a5cc0']];
  let uid = 0;
  const f1 = n => (+n).toFixed(1);
  const smooth = pts => {
    const P = pts.map(([x, y]) => [x * S + S / 2, y * S + S / 2]);
    let d = `M${f1(P[0][0])},${f1(P[0][1])}`;
    for (let i = 1; i < P.length - 1; i++) d += ` Q${f1(P[i][0])},${f1(P[i][1])} ${f1((P[i][0] + P[i + 1][0]) / 2)},${f1((P[i][1] + P[i + 1][1]) / 2)}`;
    const l = P[P.length - 1]; return d + ` L${f1(l[0])},${f1(l[1])}`;
  };

  const CHARGE = [
    '<path d="M23 14l8 10-8 10-8-10z"/>',
    '<circle cx="23" cy="23" r="7"/><path d="M23 9.500v4.500M23 32v4.500M9.500 23h4.500M32 23h4.500" fill="none" stroke-width="3" stroke-linecap="round"/>',
    '<path d="M11 32l12-19 12 19z"/><path d="M19.500 32l3.500-6 3.500 6z" class="cut"/>',
    '<path d="M23 9l9 13h-5l6 9H13l6-9h-5z"/><path d="M21 31h4v7h-4z"/>',
    '<path d="M10 18c4-4 8-4 13 0s9 4 13 0v5c-4 4-8 4-13 0s-9-4-13 0zM10 29c4-4 8-4 13 0s9 4 13 0v5c-4 4-8 4-13 0s-9-4-13 0z"/>',
    '<path d="M23 9c5 6 9 11 9 16a9 9 0 0 1-18 0c0-3 2-6 3.500-9 1 3 2 4.500 3.500 4.500 0-4 0-8 2-11.500z"/>',
  ];
  /** A power's arms as a small panel of heraldic glass. */
  function arms(f, size) {
    const [a, b] = POWER[f] || POWER[0], id = 'lla' + (++uid), h = Math.round(size * 52 / 46);
    const out = 'M3 3h40v24c0 12-9 18-20 22C12 45 3 39 3 27z';
    return `<svg class="arms-svg" width="${size}" height="${h}" viewBox="0 0 46 52" role="img" aria-label="Arms of ${R.factions[f]}">
      <clipPath id="${id}"><path d="${out}"/></clipPath>
      <g clip-path="url(#${id})"><rect width="46" height="52" fill="${a}"/><path d="M23 0h23v24H23zM0 24h23v28H0z" fill="${b}"/>
      <path d="M23 0v52M0 24h46" stroke="${LEAD}" stroke-width="1.600"/><path d="M0 0h46v9H0z" fill="#fff" opacity=".16"/></g>
      <g fill="${f === 0 ? '#8d978c' : PALE}" stroke="${LEAD}" stroke-width="1.800" stroke-linejoin="round" class="charge">${CHARGE[f] || ''}</g>
      <path d="${out}" fill="none" stroke="${LEAD}" stroke-width="3.200" stroke-linejoin="round"/></svg>`.replace('class="cut"', `fill="${a}"`);
  }

  function paint(t, x, y) {
    const n = { f: 3, d: 4, m: 2, h: 2, o: 3, s: 2, w: 3, '~': 2, p: 1 }[t] || 0; let o = '';
    for (let k = 0; k < n; k++) {
      const gx = f1(x * S + S * (0.2 + R.hash(x, y, k) * 0.6)), gy = f1(y * S + S * (0.26 + R.hash(x, y, k + 9) * 0.52));
      if (t === 'f' || t === 'd') o += `<path d="M${gx},${gy}m0,-9l5.500,11h-11z" fill="rgba(10,13,20,${t === 'd' ? 0.34 : 0.16})"/><path d="M${gx},${gy}m0,2v5"/>`;
      else if (t === 'm') o += `<path d="M${gx},${gy}m-13,9l13,-21l13,21" /><path d="M${gx},${gy}m0,-12l4.500,7.300l-3,-1.400l-1.500,2l-1.600,-2l-2.900,1.400z" fill="rgba(255,255,255,.82)" stroke="none"/>`;
      else if (t === 'h') o += `<path d="M${gx},${gy}m-10,4q10,-13 20,0"/>`;
      else if (t === 'o') o += `<path d="M${gx},${gy}m-4,3l1.500,-6m2.500,6v-7m2.500,7l1.500,-6" stroke-width="1.300"/>`;
      else if (t === 's') o += `<path d="M${gx},${gy}m-8,3h16m-11,0v-7m4,7l1,-6m3,6v-5" stroke-width="1.300"/>`;
      else if (t === 'w') o += `<path d="M${gx},${gy}m-2,-2l4,4m0,-4l-4,4" stroke-width="1.200" opacity=".7"/>`;
      else if (t === '~') o += `<path d="M${gx},${gy}m-11,0q5.500,-5 11,0t11,0" stroke="rgba(255,255,255,.42)"/>`;
      else if (t === 'p') o += `<path d="M${gx},${gy}m-3,2l1.500,-5m3,5l1.500,-5" stroke-width="1.200" opacity=".45"/>`;
    }
    return o;
  }
  const GLYPH = {
    town: 'M-9,8V-5h3.600v3h3.600v-3h3.600v3h3.600v-3H9V8z', city: 'M-10,8V-3h4v3h3v-8l3,-4l3,4v8h3v-3h4V8z',
    castle: 'M-6,8V-9h3v3h1.500v-3h3v3H3v-3h3V8z', village: 'M-10,8V2l4,-5l4,5v6zM1,8V0l4.500,-6L10,0v8z', hamlet: 'M-6,8V0l6,-7l6,7v8z',
  };

  function map(opts) {
    opts = opts || {}; let o = '';
    const g = 'llg' + (++uid);
    o += `<defs><radialGradient id="${g}" cx="0.28" cy="0.22" r="0.95"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></radialGradient></defs>`;
    o += `<rect width="${W}" height="${H}" fill="${LEAD}"/>`;
    let panes = '', glow = '', detail = '';
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const t = R.at(x, y), k = Math.floor(R.hash(x, y, 77) * 3), c = GLASS[t][k];
      // a pane no light has reached takes its colour from the page: clear glass by day, dark by night
      panes += `<rect x="${x * S}" y="${y * S}" width="${S}" height="${S}" fill="${c}"${t === '.' ? ` class="u${k}"` : ''}/>`;
      if (t !== '.') { glow += `<rect x="${x * S}" y="${y * S}" width="${S}" height="${S}"/>`; detail += paint(t, x, y); }
    }
    o += panes + `<g fill="url(#${g})">${glow}</g>`;
    o += `<g fill="none" stroke="rgba(10,13,20,.62)" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round">${detail}</g>`;
    // the river: a ribbon of blue glass leaded on both banks; roads in pale dots
    o += `<path d="${smooth(R.river)}" fill="none" stroke="${LEAD}" stroke-width="10" stroke-linecap="round"/><path d="${smooth(R.river)}" fill="none" stroke="#5a94f2" stroke-width="5" stroke-linecap="round"/>`;
    for (const r of R.roads) o += `<path d="${smooth(r)}" fill="none" stroke="${PALE}" stroke-opacity=".8" stroke-width="2.600" stroke-dasharray=".1 7" stroke-linecap="round"/>`;
    // the leading
    // lead between two panes without colour is quieter by day, so the lit land stands out (.ulead in the stylesheet)
    const lit = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS && R.at(x, y) !== '.';
    let lead = '', ulead = '';
    for (let x = 0; x <= COLS; x++) for (let y = 0; y < ROWS; y++) { const d = `M${x * S},${y * S}v${S}`; if (lit(x - 1, y) || lit(x, y)) lead += d; else ulead += d; }
    for (let y = 0; y <= ROWS; y++) for (let x = 0; x < COLS; x++) { const d = `M${x * S},${y * S}h${S}`; if (lit(x, y - 1) || lit(x, y)) lead += d; else ulead += d; }
    o += `<path class="ulead" d="${ulead}" stroke="${LEAD}" stroke-width="4.500" stroke-linecap="square" fill="none"/><path d="${lead}" stroke="${LEAD}" stroke-width="4.500" stroke-linecap="square" fill="none"/><path d="${lead}" stroke="#fff" stroke-opacity=".07" stroke-width="1" fill="none" transform="translate(-1.500,-1.500)"/>`;
    for (const r of R.regions) o += `<text x="${(r.small ? r.x - 0.55 : r.x) * S}" y="${r.y * S}" text-anchor="middle" font-family="'Grenze Gotisch', serif" font-weight="500" font-size="${r.small ? 26 : 66}" letter-spacing="${r.small ? 3 : 16}" fill="#fff" opacity="${r.small ? 0.6 : 0.62}" style="mix-blend-mode:overlay">${r.name}</text>`;
    // the march, lairs, holdings, forces
    const mp = R.march.map(([x, y]) => [x * S + S / 2, y * S + S / 2]), last = mp[mp.length - 1], prev = mp[mp.length - 2], ang = Math.atan2(last[1] - prev[1], last[0] - prev[0]) * 180 / Math.PI;
    o += `<path d="${smooth(R.march)}" fill="none" stroke="${LEAD}" stroke-width="7" stroke-linecap="round"/><path d="${smooth(R.march)}" fill="none" stroke="${STAIN}" stroke-width="3" stroke-dasharray="8 6" stroke-linecap="round"/>`;
    o += `<path d="M0,-8L13,0L0,8z" fill="${STAIN}" stroke="${LEAD}" stroke-width="2" transform="translate(${last[0]},${last[1]}) rotate(${f1(ang)})"/>`;
    for (const l of R.lairs) {
      const cx = l.x * S + S / 2, cy = l.y * S + S / 2;
      o += l.ruin ? `<g transform="translate(${cx},${cy})" fill="${PALE}" stroke="${LEAD}" stroke-width="2"><path d="M-11,9v-11h5v11zM-2.500,9v-17h5v17zM6,9v-9h5v9z"/></g>`
        : `<g transform="translate(${cx},${cy})"><path d="M0,-14L13,0L0,14L-13,0z" fill="#1a1320" stroke="${LEAD}" stroke-width="3"/><path d="M0,-6L5.500,0L0,6L-5.500,0z" fill="#de4a3c"/></g>`;
    }
    for (const h of R.holdings) {
      const cx = h.x * S + S / 2, cy = h.y * S + S / 2 - 4, [a, b] = POWER[h.f], r = h.kind === 'town' || h.kind === 'city' ? 20 : 17, gid = 'llh' + (++uid);
      o += `<g transform="translate(${cx},${cy})"><defs><radialGradient id="${gid}" cx=".32" cy=".26" r=".9"><stop offset="0" stop-color="${b}"/><stop offset="1" stop-color="${a}"/></radialGradient></defs>`;
      if (h.mine) o += `<circle r="${r + 7}" fill="none" stroke="${LEAD}" stroke-width="6"/><circle r="${r + 7}" fill="none" stroke="${STAIN}" stroke-width="2.600"/>`;
      o += `<circle r="${r + 2.500}" fill="${LEAD}"/><circle r="${r}" fill="url(#${gid})"/><path d="${GLYPH[h.kind]}" fill="${h.f === 0 ? '#1a2030' : PALE}" stroke="${LEAD}" stroke-width="1.300" stroke-linejoin="round" transform="translate(0,-1)"/>`;
      if (h.seat) o += `<path d="M0,-9l2.600,5.700l6.200,.7l-4.600,4.200l1.300,6.100L0,3.600l-5.500,3.100l1.300,-6.100l-4.600,-4.200l6.200,-.7z" fill="${STAIN}" stroke="${LEAD}" stroke-width="1.600" stroke-linejoin="round" transform="translate(${r - 1},${-r + 1})"/>`;
      o += `<text y="${r + 21}" text-anchor="middle" font-family="'Alegreya Sans', sans-serif" font-weight="700" font-size="15" fill="${PALE}" stroke="${LEAD}" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${h.name}</text></g>`;
    }
    for (const f of R.forces) {
      const x = f.x * S + S - 25, y = f.y * S + 5;
      o += `<g transform="translate(${x},${y})">${arms(f.f, 21).replace('class="arms-svg"', '')}</g>`;
    }
    return `<svg class="map-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid ${opts.slice ? 'slice' : 'meet'}" role="img" aria-label="The region of Thornwold as a stained-glass window: mountains to the north, fen along the western sea, the Ashwaste to the east, and the holdings of House Corvane ringed in gold.">${o}</svg>`;
  }

  window.KIT = { arms, map, POWER, GLASS };
  for (const el of document.querySelectorAll('i.arms')) el.outerHTML = arms(+el.dataset.f, +(el.dataset.size || 40));
  for (const el of document.querySelectorAll('.realm-map')) el.innerHTML = map({ slice: el.dataset.slice === '1' });
})();
