// Tincture: heraldry used as a flat modern design system. Two metals (argent, or) and four colours
// (gules, azure, vert, sable), never metal on metal or colour on colour. Terrain is drawn the way
// heralds draw a field: flat, with a repeating charge.
(function () {
  const R = window.REALM, S = 64, COLS = R.rows[0].length, ROWS = R.rows.length, W = COLS * S, H = ROWS * S;
  const ARGENT = '#ffffff', SABLE = '#0c0c0e', OR = '#ffc21a', GULES = '#e2231a', AZURE = '#1846d8', VERT = '#0c8a4d', PURPURE = '#6d28b8';
  // [field, charge] for each power, obeying the rule of tincture
  const POWER = [[ARGENT, SABLE], [OR, SABLE], [GULES, ARGENT], [VERT, ARGENT], [AZURE, ARGENT], [SABLE, ARGENT]];
  const FIELD = { p: '#fbfbf8', f: VERT, d: '#08663a', h: '#ffe38a', m: SABLE, o: '#dccdf4', s: '#cfe0ff', w: '#dcdcd7', '~': AZURE };
  let uid = 0;
  const f1 = n => (+n).toFixed(1);
  const line = pts => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x * S + S / 2},${y * S + S / 2}`).join('');

  const CHARGE = [
    '<path d="M23 15l8 9-8 9-8-9z"/>',
    '<circle cx="23" cy="23" r="7.500"/><path d="M21 8h4v6h-4zM21 32h4v6h-4zM8 21h6v4H8zM32 21h6v4h-6z"/>',
    '<path d="M9 34l14-23 14 23z"/><path d="M18 34l5-8 5 8z" class="cut"/>',
    '<path d="M23 8l8 11h-4l7 10H12l7-10h-4z"/><path d="M20.500 29h5v9h-5z"/>',
    '<path d="M8 15c5-4.500 10-4.500 15 0s10 4.500 15 0v5c-5 4.500-10 4.500-15 0s-10-4.500-15 0zM8 25c5-4.500 10-4.500 15 0s10 4.500 15 0v5c-5 4.500-10 4.500-15 0s-10-4.500-15 0z"/>',
    '<path d="M23 8c6 7 10 12 10 18a10 10 0 0 1-20 0c0-4 2-7 4-10 1 3 2.500 5 4 5 0-5 0-9 2-13z"/>',
  ];
  /** A power's arms: a flat field and one bold charge. */
  function arms(f, size) {
    const [a, c] = POWER[f] || POWER[0], h = Math.round(size * 52 / 46);
    return `<svg class="arms-svg" width="${size}" height="${h}" viewBox="0 0 46 52" role="img" aria-label="Arms of ${R.factions[f]}">
      <path d="M2 2h42v26c0 12-10 19-21 22C12 47 2 40 2 28z" fill="${a}" stroke="${SABLE}" stroke-width="${f === 5 ? 0 : 2.600}" stroke-linejoin="round"/>
      ${f === 5 ? `<path d="M2 2h42v26c0 12-10 19-21 22C12 47 2 40 2 28z" fill="none" stroke="${ARGENT}" stroke-width="1.200" transform="translate(2.300,2.400) scale(.9)"/>` : ''}
      <g fill="${c}">${(CHARGE[f] || '').replace('class="cut"', `fill="${a}"`)}</g></svg>`;
  }

  function charge(t, x, y) {
    const n = { f: 2, d: 4, m: 2, h: 2, o: 3, s: 2, w: 3, '~': 2, p: 2 }[t] || 0; let o = '';
    for (let k = 0; k < n; k++) {
      // charges sit on a loose lattice so a field reads as a pattern, not as scatter
      const gx = f1(x * S + S * (n > 2 ? 0.27 + (k % 2) * 0.46 : 0.3 + k * 0.4) + (R.hash(x, y, k) - 0.5) * 7), gy = f1(y * S + S * (n > 2 ? 0.3 + Math.floor(k / 2) * 0.42 : 0.36 + k * 0.3) + (R.hash(x, y, k + 9) - 0.5) * 7);
      if (t === 'f' || t === 'd') o += `<path d="M${gx},${gy}m0,-9l7,13h-14z" fill="${ARGENT}"/>`;
      else if (t === 'm') o += `<path d="M${gx},${gy}m-13,8l13,-18l13,18h-7l-6,-8.500l-6,8.500z" fill="${ARGENT}"/>`;
      else if (t === 'h') o += `<path d="M${gx},${gy}m-11,5a11,10 0 0 1 22,0" fill="none" stroke="${SABLE}" stroke-width="2.600"/>`;
      else if (t === 'o') o += `<path d="M${gx},${gy}m-1.500,-6h3v12h-3z" fill="${PURPURE}"/>`;
      else if (t === 's') o += `<path d="M${gx},${gy}m-13,-2h26v4h-26z" fill="${AZURE}"/>`;
      else if (t === 'w') o += `<path d="M${gx},${gy}m-1.500,-5.500h3v4h4v3h-4v4h-3v-4h-4v-3h4z" fill="#8f8f8a"/>`;
      else if (t === '~') o += `<path d="M${gx},${gy}m-14,0q7,-7 14,0t14,0" fill="none" stroke="${ARGENT}" stroke-width="3"/>`;
      else if (t === 'p') o += `<circle cx="${gx}" cy="${gy}" r="2.600" fill="${OR}"/>`;
    }
    return o;
  }
  const GLYPH = {
    town: 'M-10,9V-6h4v4h4v-4h4v4h4v-4h4V9z', city: 'M-11,9V-3h4v3h3v-9l4,-4l4,4v9h3v-3h4V9z',
    castle: 'M-7,9V-10h3.500v4H-1v-4h3.500v4H5v-4h2V9z', village: 'M-11,9V2l5,-6l5,6v7zM1,9V0l5,-7l5,7v9z', hamlet: 'M-7,9V0l7,-8l7,8v9z',
  };
  const label = (name, cx, y, inv) => {
    const w = Math.round(name.length * 7.800 + 14);
    return `<rect x="${cx - w / 2}" y="${y}" width="${w}" height="18" fill="${inv ? SABLE : ARGENT}" stroke="${SABLE}" stroke-width="1.600"/><text x="${cx}" y="${y + 13.400}" text-anchor="middle" textLength="${w - 12}" lengthAdjust="spacingAndGlyphs" font-family="Archivo, sans-serif" font-weight="800" font-size="12.500" style="font-stretch:75%" fill="${inv ? ARGENT : SABLE}">${name.toUpperCase()}</text>`;
  };

  function map(opts) {
    opts = opts || {}; let o = '';
    const hid = 'tch' + (++uid);
    o += `<defs><pattern id="${hid}" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#f6f6f4"/><path d="M0 0h1.200v8H0z" fill="#dedede"/></pattern></defs>`;
    o += `<rect width="${W}" height="${H}" fill="url(#${hid})"/>`;
    let cells = '', charges = '';
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const t = R.at(x, y); if (t === '.') continue;
      cells += `<rect x="${x * S + 1}" y="${y * S + 1}" width="${S - 2}" height="${S - 2}" fill="${FIELD[t]}"/>`;
      charges += charge(t, x, y);
    }
    o += `<g>${cells}</g><g>${charges}</g>`;
    for (const r of R.regions) {
      if (r.small) { const w = Math.round(r.name.length * 8.4 + 16); o += `<rect x="${r.x * S - w / 2}" y="${r.y * S - 14}" width="${w}" height="20" fill="${ARGENT}"/><text x="${r.x * S}" y="${r.y * S}" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-weight="500" font-size="11.5" letter-spacing="1.4" fill="${SABLE}">${r.name.toUpperCase()}</text>`; }
      else o += `<text x="${r.x * S}" y="${r.y * S}" text-anchor="middle" font-family="Archivo, sans-serif" font-weight="900" font-size="58" letter-spacing="22" style="font-stretch:125%" fill="${SABLE}" fill-opacity="0.16">${r.name.toUpperCase()}</text>`;
    }
    o += `<path d="${line(R.river)}" fill="none" stroke="${ARGENT}" stroke-width="12" stroke-linejoin="round" stroke-linecap="square"/><path d="${line(R.river)}" fill="none" stroke="${AZURE}" stroke-width="6" stroke-linejoin="round" stroke-linecap="square"/>`;
    for (const r of R.roads) o += `<path d="${line(r)}" fill="none" stroke="${SABLE}" stroke-width="2.600" stroke-dasharray="7 5" stroke-linejoin="round"/>`;
    const mp = R.march.map(([x, y]) => [x * S + S / 2, y * S + S / 2]), last = mp[mp.length - 1], prev = mp[mp.length - 2], ang = Math.atan2(last[1] - prev[1], last[0] - prev[0]) * 180 / Math.PI;
    o += `<path d="${line(R.march)}" fill="none" stroke="${ARGENT}" stroke-width="10" stroke-linejoin="round"/><path d="${line(R.march)}" fill="none" stroke="${GULES}" stroke-width="5" stroke-linejoin="round"/>`;
    o += `<path d="M-2,-10L15,0L-2,10z" fill="${GULES}" stroke="${ARGENT}" stroke-width="2" transform="translate(${last[0]},${last[1]}) rotate(${f1(ang)})"/>`;
    for (const l of R.lairs) {
      const cx = l.x * S + S / 2, cy = l.y * S + S / 2;
      o += l.ruin ? `<g transform="translate(${cx},${cy})" fill="${SABLE}"><path d="M-12,10v-12h5v12zM-2.500,10v-19h5v19zM7,10v-9h5v9z"/></g>`
        : `<g transform="translate(${cx},${cy})"><path d="M0,-15L15,0L0,15L-15,0z" fill="${PURPURE}" stroke="${ARGENT}" stroke-width="2.500"/><circle r="4" fill="${ARGENT}"/></g>`;
    }
    for (const h of R.holdings) {
      const cx = h.x * S + S / 2, cy = h.y * S + S / 2 - 6, [a, c] = POWER[h.f], r = h.kind === 'town' || h.kind === 'city' ? 19 : 16;
      o += `<g transform="translate(${cx},${cy})">`;
      if (h.mine) o += `<rect x="${-r + 5}" y="${-r + 5}" width="${r * 2}" height="${r * 2}" fill="${SABLE}"/>`;
      o += `<rect x="${-r}" y="${-r}" width="${r * 2}" height="${r * 2}" fill="${a}" stroke="${SABLE}" stroke-width="3"/><path d="${GLYPH[h.kind]}" fill="${c}" transform="translate(0,-.5)"/>`;
      if (h.seat) o += `<path d="M0,-11l3.200,7l7.600,.9l-5.600,5.200l1.500,7.500L0,5l-6.700,3.600l1.500,-7.500l-5.600,-5.200l7.600,-.9z" fill="${OR}" stroke="${SABLE}" stroke-width="2" stroke-linejoin="round" transform="translate(${r},${-r})"/>`;
      o += `</g>` + label(h.name, cx, h.y === ROWS - 1 ? cy - r - 24 : cy + r + (h.mine ? 9 : 5), h.mine);
    }
    for (const f of R.forces) o += `<g transform="translate(${f.x * S + S - 26},${f.y * S + 4})">${arms(f.f, 22).replace('class="arms-svg"', '')}</g>`;
    return `<svg class="map-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid ${opts.slice ? 'slice' : 'meet'}" role="img" aria-label="The region of Thornwold as flat heraldic fields: black mountains to the north, blue sea to the west, the grey Ashwaste to the east, and the holdings of House Corvane as gold squares.">${o}</svg>`;
  }

  /** One province of a terrain, for the legend. */
  const tile = t => `<svg viewBox="0 0 ${S} ${S}" role="img" aria-label="${t}"><rect width="${S}" height="${S}" fill="${FIELD[t]}"/>${charge(t, 0, 0)}</svg>`;
  window.KIT = { arms, map, tile, POWER, FIELD };
  for (const el of document.querySelectorAll('i.tile')) el.outerHTML = tile(el.dataset.t);
  for (const el of document.querySelectorAll('i.arms')) el.outerHTML = arms(+el.dataset.f, +(el.dataset.size || 40));
  for (const el of document.querySelectorAll('.realm-map')) el.innerHTML = map({ slice: el.dataset.slice === '1' });
})();
