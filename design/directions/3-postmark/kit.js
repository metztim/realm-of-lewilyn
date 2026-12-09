// Postmark: the game as the post it came from. The map is a surveyor's sheet engraved in one ink with
// red courier routes, numbered along its edges like the turn packet; each power issues a stamp
// bearing its arms; holdings are postmarks.
(function () {
  const R = window.REALM, S = 64, COLS = R.rows[0].length, ROWS = R.rows.length, M = 30, W = COLS * S + M + 10, H = ROWS * S + M + 10;
  const INK = '#16264a', BOND = '#fbfcfe', RED = '#d4392c', BLUE = '#2a4fa8', SOFT = '#5d6b8a';
  // one stamp ink for each power
  const POWER = ['#6e7480', '#b47a16', '#a8402c', '#2c7a4b', '#2a5f9a', '#5c4a78'];
  const WASH = { p: '#eef3dc', f: '#d5e8d2', d: '#bcd9bd', h: '#ebe6d6', m: '#dfe2ea', o: '#e7ddec', s: '#cfe6e2', w: '#e8e3e2', '~': '#cfe0f2' };
  let uid = 0;
  const f1 = n => (+n).toFixed(1);
  const cx = x => M + x * S + S / 2, cy = y => M + y * S + S / 2;
  const smooth = pts => {
    const P = pts.map(([x, y]) => [cx(x), cy(y)]);
    let d = `M${f1(P[0][0])},${f1(P[0][1])}`;
    for (let i = 1; i < P.length - 1; i++) d += ` Q${f1(P[i][0])},${f1(P[i][1])} ${f1((P[i][0] + P[i + 1][0]) / 2)},${f1((P[i][1] + P[i + 1][1]) / 2)}`;
    const l = P[P.length - 1]; return d + ` L${f1(l[0])},${f1(l[1])}`;
  };

  const CHARGE = [
    '<path d="M23 17l6 7-6 7-6-7z"/>',
    '<circle cx="23" cy="24" r="5"/><path d="M23 14v3.500M23 30.500V34M13 24h3.500M29.500 24H33" fill="none" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/>',
    '<path d="M14.500 31l8.500-14 8.500 14z"/>',
    '<path d="M23 14l6 8.500h-3.500l4.500 6.500H16l4.500-6.500H17z"/><path d="M21.700 29h2.600v5h-2.600z"/>',
    '<path d="M14 21c3-2.800 6-2.800 9 0s6 2.800 9 0M14 27c3-2.800 6-2.800 9 0s6 2.800 9 0" fill="none" stroke="#fff" stroke-width="2.400" stroke-linecap="round"/>',
    '<path d="M23 14c4 4.500 6.500 8 6.500 12a6.500 6.500 0 0 1-13 0c0-2.500 1.500-4.500 2.600-6.500.7 2 1.600 3 2.600 3 0-3 0-6 1.300-8.500z"/>',
  ];
  const DENOM = ['½', '1', '2', '3', '4', '5'];
  /** A power's stamp: perforated paper, one engraved ink, its arms in the paper's white. */
  function arms(f, size) {
    const ink = POWER[f] || POWER[0], id = 'pms' + (++uid), h = Math.round(size * 56 / 46);
    let holes = '';
    for (let x = 3; x <= 43; x += 5) holes += `<circle cx="${x}" cy="0" r="1.700"/><circle cx="${x}" cy="56" r="1.700"/>`;
    for (let y = 3; y <= 53; y += 5) holes += `<circle cx="0" cy="${y}" r="1.700"/><circle cx="46" cy="${y}" r="1.700"/>`;
    const small = size < 34;
    return `<svg class="arms-svg" width="${size}" height="${h}" viewBox="0 0 46 56" role="img" aria-label="Stamp of ${R.factions[f]}">
      <defs><mask id="${id}"><rect width="46" height="56" fill="#fff"/><g fill="#000">${holes}</g></mask>
      <pattern id="${id}l" width="46" height="1.600" patternUnits="userSpaceOnUse"><rect width="46" height=".55" fill="#fff" opacity=".2"/></pattern></defs>
      <rect width="46" height="56" fill="${BOND}" mask="url(#${id})"/><rect x=".4" y=".4" width="45.200" height="55.200" fill="none" stroke="${INK}" stroke-opacity=".12" stroke-width=".5" mask="url(#${id})"/>
      <rect x="4.500" y="4.500" width="37" height="47" fill="${ink}"/><rect x="4.500" y="4.500" width="37" height="47" fill="url(#${id}l)"/>
      <rect x="6.500" y="6.500" width="33" height="43" fill="none" stroke="#fff" stroke-width=".7"/>
      <path d="M12 ${small ? 13 : 11.500}h22v13.500c0 6.500-5 10-11 12-6-2-11-5.500-11-12z" fill="none" stroke="#fff" stroke-width="1.400" stroke-linejoin="round"/>
      <g fill="#fff">${CHARGE[f] || ''}</g>
      ${small ? '' : `<text x="23" y="46.300" text-anchor="middle" font-family="'Barlow Condensed', sans-serif" font-weight="700" font-size="5" letter-spacing=".9" fill="#fff">LEWILYN · ${DENOM[f]} CR</text>`}</svg>`;
  }

  function engrave(t, x, y) {
    const n = { f: 3, d: 5, m: 2, h: 2, o: 3, s: 2, w: 6, '~': 3, p: 1 }[t] || 0; let o = '';
    for (let k = 0; k < n; k++) {
      const gx = M + x * S + S * (0.18 + R.hash(x, y, k) * 0.64), gy = M + y * S + S * (0.26 + R.hash(x, y, k + 9) * 0.54), p = `M${f1(gx)},${f1(gy)}`;
      if (t === 'f') o += `<path d="${p}m0,6v-5m-4.500,-3.500a4.500,4.500 0 1,0 9,0a4.500,4.500 0 1,0 -9,0" />`;
      else if (t === 'd') o += k % 2 ? `<path d="${p}m0,7v-4m-4.500,0l4.500,-10l4.500,10z" fill="${INK}" fill-opacity=".22"/>` : `<path d="${p}m0,6v-5m-4.500,-3.500a4.500,4.500 0 1,0 9,0a4.500,4.500 0 1,0 -9,0" fill="${INK}" fill-opacity=".16"/>`;
      else if (t === 'm') o += `<path d="${p}m-13,9l13,-20l13,20"/><path d="${p}m2,-16l-1,17m4.500,-12.500l-1,12.500m4.500,-7.500l-.8,7.500m4,-3.600l-.5,3.600" stroke-width=".9"/>`;
      else if (t === 'h') o += `<path d="${p}m-10,3q10,-12 20,0"/><path d="${p}m-5,2.500l-1.200,3.500m5,-5l-.3,4m5.500,-3l1,3.500" stroke-width=".9"/>`;
      else if (t === 'o') o += `<path d="${p}m-4,3l1.500,-5.500m2.500,5.500v-6.500m2.500,6.500l1.500,-5.500" stroke-width=".9"/>`;
      else if (t === 's') o += `<path d="${p}m-9,3h7m3,0h8m-13,-4h4m4,0h6M${f1(gx)},${f1(gy)}m-2,3v-6m3,6l1.200,-5" stroke-width=".9"/>`;
      else if (t === 'w') o += `<circle cx="${f1(gx)}" cy="${f1(gy)}" r=".9" fill="${INK}" stroke="none"/>`;
      else if (t === 'p') o += `<path d="${p}m-3,2l1.500,-4.500m3,4.500l1.500,-4.500" stroke-width=".8" opacity=".55"/>`;
    }
    if (t === '~') for (let k = 0; k < 4; k++) { const yy = M + y * S + 10 + k * 15; o += `<path d="M${M + x * S + 4},${yy}q7,-3 14,0t14,0t14,0t14,0" stroke="${BLUE}" stroke-width=".8" opacity=".7"/>`; }
    return o;
  }
  const GLYPH = {
    town: 'M-6,5V-3.500h2.400v2h2.400v-2h2.400v2h2.400v-2H6V5z', city: 'M-6.500,5V-2h2.600v2h2v-5.500l1.900,-2.500l1.900,2.500V0h2V-2h2.600V5z',
    castle: 'M-4,5V-6h2v2h1v-2h2v2h1v-2h2V5z', village: 'M-6.500,5V1l2.800,-3.500L-1,1v4zM.5,5V0l3,-4l3,4v5z', hamlet: 'M-4,5V0l4,-4.500L4,0v5z',
  };

  function map(opts) {
    opts = opts || {}; let o = '';
    o += `<rect width="${W}" height="${H}" fill="${BOND}"/>`;
    let wash = '', eng = '', coast = '';
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const t = R.at(x, y); if (t === '.') continue;
      wash += `<rect x="${M + x * S}" y="${M + y * S}" width="${S}" height="${S}" fill="${WASH[t]}"/>`;
      eng += engrave(t, x, y);
      if (t !== '~') for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (R.at(x + dx, y + dy) === '~') {
        const x0 = M + (x + (dx > 0 ? 1 : 0)) * S, y0 = M + (y + (dy > 0 ? 1 : 0)) * S;
        coast += dx ? `M${x0},${M + y * S}v${S}` : `M${M + x * S},${y0}h${S}`;
      }
    }
    o += wash;
    // the survey grid, numbered along the top and the left like the printed turn packet
    let grid = '', nums = '';
    for (let x = 0; x <= COLS; x++) grid += `M${M + x * S},${M}V${M + ROWS * S}`;
    for (let y = 0; y <= ROWS; y++) grid += `M${M},${M + y * S}H${M + COLS * S}`;
    for (let x = 0; x < COLS; x++) nums += `<text x="${cx(x)}" y="${M - 10}" text-anchor="middle">${R.ox + x}</text>`;
    for (let y = 0; y < ROWS; y++) nums += `<text x="${M - 9}" y="${cy(y) + 5}" text-anchor="end">${R.oy + y}</text>`;
    o += `<path d="${grid}" fill="none" stroke="${BLUE}" stroke-opacity=".3" stroke-width=".8"/><rect x="${M}" y="${M}" width="${COLS * S}" height="${ROWS * S}" fill="none" stroke="${INK}" stroke-width="1.600"/>`;
    o += `<g font-family="'Barlow Condensed', sans-serif" font-weight="600" font-size="14" fill="${SOFT}">${nums}</g>`;
    o += `<g fill="none" stroke="${INK}" stroke-width="1.250" stroke-linecap="round" stroke-linejoin="round">${eng}</g>`;
    o += `<path d="${coast}" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="square"/>`;
    o += `<g font-family="'Courier Prime', monospace" font-size="13" letter-spacing="3" fill="${SOFT}" text-anchor="middle"><text x="${cx(11.500)}" y="${cy(0.300)}">NOT YET SURVEYED</text><text x="${cx(11.500)}" y="${cy(8.600)}">NOT YET SURVEYED</text></g>`;
    for (const r of R.regions) o += `<text x="${cx(r.x - 0.500)}" y="${cy(r.y - 0.500)}" text-anchor="middle" font-family="Besley, serif" font-style="italic" font-weight="600" font-size="${r.small ? 19 : 50}" letter-spacing="${r.small ? 2 : 15}" fill="${INK}" fill-opacity="${r.small ? 0.6 : 0.2}">${r.name}</text>`;
    o += `<path d="${smooth(R.river)}" fill="none" stroke="${BLUE}" stroke-width="3.200" stroke-linecap="round"/>`;
    for (const r of R.roads) o += `<path d="${smooth(r)}" fill="none" stroke="${RED}" stroke-width="1.800" stroke-dasharray="5 4"/>`;
    // the march, drawn like a route in red pencil
    const mp = R.march.map(([x, y]) => [cx(x), cy(y)]), last = mp[mp.length - 1], prev = mp[mp.length - 2], ang = Math.atan2(last[1] - prev[1], last[0] - prev[0]) * 180 / Math.PI;
    o += `<path d="${smooth(R.march)}" fill="none" stroke="${BOND}" stroke-width="7" stroke-linecap="round"/><path d="${smooth(R.march)}" fill="none" stroke="${RED}" stroke-width="3" stroke-linecap="round"/>`;
    o += `<path d="M-3,-8L13,0L-3,8z" fill="${RED}" stroke="${BOND}" stroke-width="1.500" transform="translate(${f1(last[0])},${f1(last[1])}) rotate(${f1(ang)})"/>`;
    for (const l of R.lairs) {
      const x = cx(l.x), y = cy(l.y);
      o += l.ruin ? `<g fill="${INK}"><circle cx="${x}" cy="${y - 6}" r="2.800"/><circle cx="${x - 6}" cy="${y + 5}" r="2.800"/><circle cx="${x + 6}" cy="${y + 5}" r="2.800"/></g>`
        : `<g transform="translate(${x},${y})"><circle r="12" fill="${BOND}" stroke="${INK}" stroke-width="1.600"/><path d="M-6,-6L6,6M6,-6L-6,6" stroke="${INK}" stroke-width="2.600" stroke-linecap="round"/></g>`;
    }
    for (const h of R.holdings) {
      const x = cx(h.x), y = cy(h.y) - 5, big = h.kind === 'town' || h.kind === 'city', r = big ? 17 : 14, ring = h.mine ? RED : INK;
      o += `<g transform="translate(${x},${y})"><circle r="${r}" fill="${BOND}" stroke="${ring}" stroke-width="${h.mine ? 2.400 : 1.700}"/><circle r="${r - 4.500}" fill="${POWER[h.f]}"/><path d="${GLYPH[h.kind]}" fill="#fff" transform="scale(${big ? 1.150 : 1})"/>`;
      if (h.seat) o += `<path d="M0,-8l2.300,5l5.500,.6l-4.100,3.700l1.100,5.400L0,4l-4.800,2.700l1.100,-5.400l-4.100,-3.700l5.500,-.6z" fill="${RED}" stroke="${BOND}" stroke-width="1.300" stroke-linejoin="round" transform="translate(${r - 1},${-r + 1})"/>`;
      o += `<text y="${r + 16}" text-anchor="middle" font-family="'Barlow Condensed', sans-serif" font-weight="700" font-size="14.500" letter-spacing="1.300" fill="${INK}" stroke="${BOND}" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${h.name.toUpperCase()}</text></g>`;
    }
    R.forces.forEach((f, i) => { o += `<g transform="translate(${M + f.x * S + S - 24},${M + f.y * S + 3}) rotate(${[-6, 5, -3][i % 3]} 10 12)">${arms(f.f, 20).replace('class="arms-svg"', '')}</g>`; });
    return `<svg class="map-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid ${opts.slice ? 'slice' : 'meet'}" role="img" aria-label="A survey sheet of the region of Thornwold, engraved in dark blue ink with numbered columns and rows: mountains to the north, sea to the west, the Ashwaste to the east, courier roads in red, and the holdings of House Corvane ringed in red.">${o}</svg>`;
  }

  /** A postmark: two rings, the place around the rim, the date across the middle. */
  function postmark(place, date, size, color) {
    const id = 'pmk' + (++uid), c = color || INK;
    return `<svg class="postmark" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true"><defs><path id="${id}" d="M50,50m-36,0a36,36 0 1,1 72,0"/><path id="${id}b" d="M50,50m-38,0a38,38 0 0,0 76,0"/></defs>
      <g fill="none" stroke="${c}" stroke-width="2.200"><circle cx="50" cy="50" r="46"/><circle cx="50" cy="50" r="29" stroke-width="1.400"/></g>
      <g font-family="'Barlow Condensed', sans-serif" font-weight="700" fill="${c}" text-anchor="middle"><text font-size="11.500" letter-spacing="2.200"><textPath href="#${id}" startOffset="50%">${place.toUpperCase()}</textPath></text>
      <text font-size="9" letter-spacing="1.800"><textPath href="#${id}b" startOffset="50%">BY COURIER</textPath></text>
      <text x="50" y="47" font-size="12.500" letter-spacing="1">${date[0].toUpperCase()}</text><text x="50" y="61" font-size="14" letter-spacing="1">${date[1]}</text></g></svg>`;
  }

  window.KIT = { arms, map, postmark, POWER, WASH };
  for (const el of document.querySelectorAll('i.arms')) el.outerHTML = arms(+el.dataset.f, +(el.dataset.size || 40));
  for (const el of document.querySelectorAll('i.postmark')) el.outerHTML = postmark(el.dataset.place || 'Thornwold', (el.dataset.date || 'Frostwane|414').split('|'), +(el.dataset.size || 110), el.dataset.color);
  for (const el of document.querySelectorAll('.realm-map')) el.innerHTML = map({ slice: el.dataset.slice === '1' });
  for (const el of document.querySelectorAll('i.wash')) el.style.background = WASH[el.dataset.t];
})();
