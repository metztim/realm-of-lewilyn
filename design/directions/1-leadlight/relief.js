// Leadlight, relief map: the same region as the glass map, modelled as lit terrain in WebGL.
// Heights, forests, settlements, roads, and water are all generated here from shared/realm-data.js;
// no image or model is loaded. Light moves a little: cloud shadows drift, water glints, trees and
// banners stir, the ring round your own holdings breathes, and by night the hearths are lit.
// Mount with <div class="relief" data-pitch="48" data-zoom="1" data-target="7,5" data-shift="0"></div>.
// data-style="chart" paints the same land the way an old map is drawn: pigment washes over vellum, hatched shade,
// inked outlines, lines along the shore, a compass rose, and bare vellum where nobody has been.
(function () {
  const R = window.REALM, COLS = R.rows[0].length, ROWS = R.rows.length, PAD = 6, N = 14;
  const X0 = -PAD, Z0 = -PAD, EW = COLS + 2 * PAD, EH = ROWS + 2 * PAD, GW = EW * N + 1, GH = EH * N + 1;

  // ---------- steady noise ----------
  const hash2 = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const vnoise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (x, y, o) => { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < (o || 4); i++) { s += a * vnoise(x * f, y * f); n += a; a *= 0.5; f *= 2.03; } return s / n; };
  const ridged = (x, y) => { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < 4; i++) { const v = 1 - Math.abs(2 * vnoise(x * f + 17.3, y * f + 5.1) - 1); s += a * v * v; n += a; a *= 0.5; f *= 2.1; } return s / n; };
  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;
  const lin = hex => [1, 3, 5].map(i => Math.pow(parseInt(hex.slice(i, i + 2), 16) / 255, 2.2));
  const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  // ---------- the land: a height and a ground colour for each kind of province ----------
  const K = {
    grass: lin('#8ea24a'), wheat: lin('#c8b257'), forest: lin('#4c7738'), deep: lin('#315a2d'), hill: lin('#a59a56'), hill2: lin('#8b7c4b'),
    rock: lin('#87868c'), rock2: lin('#6c6b73'), snow: lin('#f1f4f7'), moor: lin('#8b7b69'), heather: lin('#8f6b8b'), fen: lin('#5f8964'), fen2: lin('#3f7367'),
    ash: lin('#7b6f69'), ash2: lin('#59504d'), bed: lin('#8d9a84'), sand: lin('#d3c492'), blank: lin('#a9afa9'),
  };
  const T = {
    '~': { h: (x, z) => -0.09 - 0.17 * fbm(x * 0.9 + 3, z * 0.9 + 9, 3), c: () => K.bed },
    s: { h: (x, z) => 0.008 + 0.06 * (fbm(x * 2.6 + 11, z * 2.6 + 2, 3) - 0.47), c: (x, z) => mix3(K.fen, K.fen2, sstep(0.35, 0.65, fbm(x * 3 + 4, z * 3, 3))) },
    p: { h: (x, z) => 0.035 + 0.035 * fbm(x * 1.4, z * 1.4, 3), c: (x, z) => mix3(K.grass, K.wheat, sstep(0.42, 0.6, fbm(x * 1.9 + 8, z * 1.9 + 3, 3))) },
    o: { h: (x, z) => 0.07 + 0.08 * fbm(x * 1.8 + 5, z * 1.8, 3), c: (x, z) => mix3(K.moor, K.heather, sstep(0.4, 0.62, fbm(x * 3.3, z * 3.3 + 6, 3))) },
    f: { h: (x, z) => 0.05 + 0.05 * fbm(x * 1.6 + 9, z * 1.6 + 4, 3), c: () => K.forest },
    d: { h: (x, z) => 0.07 + 0.07 * fbm(x * 1.6 + 2, z * 1.6 + 14, 3), c: () => K.deep },
    h: { h: (x, z) => 0.09 + 0.27 * Math.pow(fbm(x * 2.1 + 1.7, z * 2.1 + 8.3, 4), 1.3) + 0.03 * fbm(x * 6, z * 6, 2), c: (x, z) => mix3(K.hill, K.hill2, fbm(x * 2.6, z * 2.6 + 9, 3)) },
    m: { h: (x, z) => 0.2 + 0.66 * ridged(x * 1.25, z * 1.25) + 0.06 * fbm(x * 5, z * 5, 2), c: (x, z) => mix3(K.rock, K.rock2, fbm(x * 4, z * 4, 3)) },
    w: { h: (x, z) => 0.05 + 0.07 * fbm(x * 2.2 + 13, z * 2.2, 3), c: (x, z) => mix3(K.ash, K.ash2, sstep(0.38, 0.62, fbm(x * 3.5 + 1, z * 3.5 + 21, 3))) },
    '.': { h: (x, z) => 0.05 + 0.04 * fbm(x * 1.5 + 40, z * 1.5 + 40, 3), c: () => K.blank },
  };
  // Land nobody has seen still has a shape under the mist: it carries on from the known land, then goes its own way.
  const HID = (() => {
    const A = new Array(EW * EH).fill(null), id = (ix, iz) => (iz - Z0) * EW + (ix - X0), inside = (ix, iz) => ix >= X0 && iz >= Z0 && ix < X0 + EW && iz < Z0 + EH;
    for (let iz = Z0; iz < Z0 + EH; iz++) for (let ix = X0; ix < X0 + EW; ix++) { const t = R.at(ix, iz); if (t !== '.') A[id(ix, iz)] = t; }
    for (let pass = 0; pass < 2; pass++) {
      const add = [];
      for (let iz = Z0; iz < Z0 + EH; iz++) for (let ix = X0; ix < X0 + EW; ix++) { if (A[id(ix, iz)]) continue; for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const t = inside(ix + dx, iz + dz) && A[id(ix + dx, iz + dz)]; if (t) { add.push([id(ix, iz), t]); break; } } }
      for (const [k, t] of add) A[k] = t;
    }
    for (let iz = Z0; iz < Z0 + EH; iz++) for (let ix = X0; ix < X0 + EW; ix++) {
      if (A[id(ix, iz)]) continue;
      const n = fbm(ix * 0.31 + 71.3, iz * 0.31 + 12.9, 2) + (ix > 12 ? 0.14 : 0);
      A[id(ix, iz)] = (ix < 0 && iz >= 1 && iz <= 9) || ix < -3 ? '~' : n < 0.38 ? 'p' : n < 0.46 ? 'f' : n < 0.54 ? 'h' : n < 0.62 ? 'm' : n < 0.7 ? 'o' : 'w';
    }
    return (ix, iz) => inside(ix, iz) ? A[id(ix, iz)] : 'p';
  })();
  // Province edges wander, so the land does not show the squares it is counted in.
  function blend(x, z) {
    const px = x + (fbm(x * 1.7 + 31.4, z * 1.7 + 7.9, 3) - 0.5) * 0.8, pz = z + (fbm(x * 1.7 + 3.1, z * 1.7 + 47.2, 3) - 0.5) * 0.8;
    const fx = px - 0.5, fz = pz - 0.5, ix = Math.floor(fx), iz = Math.floor(fz), tx = sstep(0.22, 0.78, fx - ix), tz = sstep(0.22, 0.78, fz - iz);
    const c = (i, j, w) => [HID(i, j), w, R.at(i, j) !== '.'];
    return [c(ix, iz, (1 - tx) * (1 - tz)), c(ix + 1, iz, tx * (1 - tz)), c(ix, iz + 1, (1 - tx) * tz), c(ix + 1, iz + 1, tx * tz)];
  }
  const smoothPath = pts => {
    const P = pts.map(([x, y]) => [x + 0.5, y + 0.5]), out = [P[0]];
    let cur = P[0];
    const quad = (a, c, b) => { for (let i = 1; i <= 14; i++) { const t = i / 14, u = 1 - t; out.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); } };
    for (let i = 1; i < P.length - 1; i++) { const m = [(P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2]; quad(cur, P[i], m); cur = m; }
    const l = P[P.length - 1]; for (let i = 1; i <= 8; i++) out.push([mix(cur[0], l[0], i / 8), mix(cur[1], l[1], i / 8)]);
    return out;
  };
  const nearPath = (path, x, z) => { let best = 1e9, bi = 0; for (let i = 0; i < path.length; i++) { const dx = path[i][0] - x, dz = path[i][1] - z, d = dx * dx + dz * dz; if (d < best) { best = d; bi = i; } } return [Math.sqrt(best), bi]; };

  let WORLD = null;
  function buildWorld() {
    const n = GW * GH, H = new Float32Array(n), E = new Float32Array(n), C = new Float32Array(n * 3), WAT = new Float32Array(n), ROCK = new Float32Array(n), SNOW = new Float32Array(n), ARA = new Float32Array(n), SHD = new Float32Array(n);
    const wx = i => X0 + i / N, wz = j => Z0 + j / N;
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
      const x = wx(i), z = wz(j), k = j * GW + i; let h = 0, e = 0; const c = [0, 0, 0];
      for (const [t, w, kn] of blend(x, z)) {
        if (w <= 0) continue; const tt = T[t], cc = tt.c(x, z);
        h += w * tt.h(x, z); c[0] += w * cc[0]; c[1] += w * cc[1]; c[2] += w * cc[2];
        if (kn) e += w; if (kn && t === 'p') ARA[k] += w; if (t === '~') WAT[k] += w; if (t === 'm') { ROCK[k] += w; SNOW[k] += w; } if (t === 'h') ROCK[k] += 0.45 * w;
      }
      H[k] = h; E[k] = e; C[k * 3] = c[0]; C[k * 3 + 1] = c[1]; C[k * 3 + 2] = c[2];
    }
    const at = (A, x, z) => {
      const gx = Math.min(GW - 1.001, Math.max(0, (x - X0) * N)), gz = Math.min(GH - 1.001, Math.max(0, (z - Z0) * N)), i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, k = j * GW + i;
      return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + GW] * (1 - u) + A[k + GW + 1] * u) * v;
    };
    // level ground under each holding, and a mound under a castle
    const sites = R.holdings.map(h => ({ ...h, cx: h.x + 0.5, cz: h.y + 0.5 }));
    for (const s of sites) {
      s.y = Math.max(0.03, at(H, s.cx, s.cz)) + (s.kind === 'castle' ? 0.06 : 0);
      const rad = s.kind === 'city' ? 0.46 : s.kind === 'town' ? 0.4 : 0.32;
      for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const d = Math.hypot(wx(i) - s.cx, wz(j) - s.cz); if (d < rad) { const k = j * GW + i; H[k] = mix(s.y, H[k], sstep(rad * 0.55, rad, d)); } }
    }
    // the river cuts a valley that only ever runs downhill
    const river = smoothPath(R.river), bed = []; let low = 1e9;
    for (const p of river) { low = Math.min(low, at(H, p[0], p[1]) - 0.02); bed.push(Math.max(-0.03, low)); }
    for (let pass = 0; pass < 6; pass++) for (let i = 1; i < bed.length - 1; i++) bed[i] = (bed[i - 1] + bed[i] * 2 + bed[i + 1]) / 4;
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
      const x = wx(i), z = wz(j); if (x < -0.5 || x > 6 || z < -0.5 || z > 7) continue;
      const [d, bi] = nearPath(river, x, z); if (d > 0.3) continue;
      const k = j * GW + i; if (H[k] > bed[bi]) H[k] = bed[bi] + (H[k] - bed[bi]) * sstep(0.055, 0.3, d);
    }
    // normals, a little shade in the hollows, and the shadows the sun throws
    const SUN = norm([-0.62, 0.55, 0.36]), NRM = new Float32Array(n * 3), SH = new Float32Array(n);
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
      const k = j * GW + i, l = H[j * GW + Math.max(0, i - 1)], r = H[j * GW + Math.min(GW - 1, i + 1)], u = H[Math.max(0, j - 1) * GW + i], d = H[Math.min(GH - 1, j + 1) * GW + i];
      const v = norm([(l - r) * N / 2, 1, (u - d) * N / 2]); NRM[k * 3] = v[0]; NRM[k * 3 + 1] = v[1]; NRM[k * 3 + 2] = v[2];
    }
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
      const k = j * GW + i, x = wx(i), z = wz(j), y = H[k] + 0.004; let s = 1;
      for (let t = 0.05; t < 1.7; t += 0.045) { const hh = at(H, x + SUN[0] * t, z + SUN[2] * t), py = y + SUN[1] * t; if (hh > py) { s = 0; break; } s = Math.min(s, 9 * (py - hh) / t); }
      SH[k] = Math.max(0, Math.min(1, s));
    }
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
      const k = j * GW + i, x = wx(i), z = wz(j), h = H[k], slope = 1 - NRM[k * 3 + 1];
      let c = [C[k * 3], C[k * 3 + 1], C[k * 3 + 2]];
      c = mix3(c, mix3(K.rock, K.rock2, fbm(x * 5, z * 5, 2)), sstep(0.1, 0.3, slope) * Math.min(1, ROCK[k] * 1.3));
      c = mix3(c, K.snow, Math.min(1, SNOW[k] * 1.4) * sstep(0.5, 0.64, h + 0.05 * fbm(x * 7, z * 7, 2)) * (1 - sstep(0.22, 0.5, slope)));
      if (WAT[k] > 0.04) c = mix3(c, K.sand, (1 - sstep(0.0, 0.035, Math.abs(h - 0.006))) * sstep(0.04, 0.2, WAT[k]) * E[k]);
      const i2 = Math.min(GW - 1, i + 2), i0 = Math.max(0, i - 2), j2 = Math.min(GH - 1, j + 2), j0 = Math.max(0, j - 2);
      const ao = Math.max(0.72, Math.min(1.1, 1 + (h - (H[j * GW + i0] + H[j * GW + i2] + H[j0 * GW + i] + H[j2 * GW + i]) / 4) * 9));
      C[k * 3] = c[0] * ao; C[k * 3 + 1] = c[1] * ao; C[k * 3 + 2] = c[2] * ao;
    }
    const ti = new Uint32Array((GW - 1) * (GH - 1) * 6); let q = 0;
    for (let j = 0; j < GH - 1; j++) for (let i = 0; i < GW - 1; i++) { const a = j * GW + i, b = a + 1, c = a + GW, d = c + 1; ti[q++] = a; ti[q++] = c; ti[q++] = b; ti[q++] = b; ti[q++] = c; ti[q++] = d; }
    // heights and what is known, as a texture for the water
    const field = new Float32Array(n * 4);
    for (let k = 0; k < n; k++) { field[k * 4] = H[k]; field[k * 4 + 1] = E[k]; field[k * 4 + 2] = Math.min(1, WAT[k] * 3); field[k * 4 + 3] = 1; }

    // ---------- things standing on the land ----------
    const splat = (x, z, amt) => { const gx = (x - X0) * N, gz = (z - Z0) * N, i = Math.floor(gx), j = Math.floor(gz); if (i < 0 || j < 0 || i >= GW - 1 || j >= GH - 1) return; const u = gx - i, v = gz - j, k = j * GW + i; SHD[k] += amt * (1 - u) * (1 - v); SHD[k + 1] += amt * u * (1 - v); SHD[k + GW] += amt * (1 - u) * v; SHD[k + GW + 1] += amt * u * v; };
    const cast = (x, z, h, amt) => { for (const f of [0.2, 0.55, 0.9]) splat(x - SUN[0] / SUN[1] * h * f, z - SUN[2] / SUN[1] * h * f, amt); };
    let ob = []; const obTall = [];
    const V = (p, nn, c, o, u, v) => ob.push(p[0], p[1], p[2], nn[0], nn[1], nn[2], c[0], c[1], c[2], 1, o.sh, o.kind || 0, o.sway || 0, u || 0, v || 0);
    const tri = (a, b, c, col, o, hint) => {
      let nn = norm(cross(sub(b, a), sub(c, a))); if (hint && dot(nn, sub(a, hint)) < 0) nn = [-nn[0], -nn[1], -nn[2]];
      V(a, nn, col, o); V(b, nn, col, o); V(c, nn, col, o);
    };
    const quad = (a, b, c, d, col, o, hint) => { tri(a, b, c, col, o, hint); tri(a, c, d, col, o, hint); };
    const rot = (cx, cz, r) => { const s = Math.sin(r), c = Math.cos(r); return (x, y, z) => [cx + x * c - z * s, y, cz + x * s + z * c]; };
    const box = (cx, y0, cz, w, h, d, r, col, o) => {
      const P = rot(cx, cz, r), hint = [cx, y0 + h / 2, cz], a = P(-w / 2, y0, -d / 2), b = P(w / 2, y0, -d / 2), c = P(w / 2, y0, d / 2), e = P(-w / 2, y0, d / 2);
      const up = p => [p[0], y0 + h, p[2]], A = up(a), B = up(b), Cc = up(c), Ee = up(e);
      quad(a, b, B, A, col, o, hint); quad(b, c, Cc, B, col, o, hint); quad(c, e, Ee, Cc, col, o, hint); quad(e, a, A, Ee, col, o, hint); quad(A, B, Cc, Ee, col, o, [cx, y0, cz]);
    };
    const gable = (cx, y0, cz, w, h, d, r, col, o) => {
      const P = rot(cx, cz, r), hint = [cx, y0 - 0.05, cz], a = P(-w / 2, y0, -d / 2), b = P(w / 2, y0, -d / 2), c = P(w / 2, y0, d / 2), e = P(-w / 2, y0, d / 2), r1 = P(0, y0 + h, -d / 2), r2 = P(0, y0 + h, d / 2);
      quad(a, r1, r2, e, col, o, hint); quad(b, c, r2, r1, col, o, hint); tri(a, b, r1, col, o, hint); tri(e, r2, c, col, o, hint);
    };
    const pyr = (cx, y0, cz, w, h, r, col, o) => {
      const P = rot(cx, cz, r), hint = [cx, y0 - 0.05, cz], a = P(-w / 2, y0, -w / 2), b = P(w / 2, y0, -w / 2), c = P(w / 2, y0, w / 2), e = P(-w / 2, y0, w / 2), t = [cx, y0 + h, cz];
      tri(a, b, t, col, o, hint); tri(b, c, t, col, o, hint); tri(c, e, t, col, o, hint); tri(e, a, t, col, o, hint);
    };
    const POWER = ['#c9d0c6', '#f0b429', '#c2262e', '#1f8a5b', '#2456cc', '#6b3fa0'].map(lin);
    const WALL = [lin('#ddd4bf'), lin('#cfc4aa'), lin('#e6dfcf')], ROOF = [lin('#9c5a3c'), lin('#8a6a40'), lin('#a8553a'), lin('#7d5a3a')], STONE = lin('#a9a59b'), STONE2 = lin('#8f8b83'), SLATE = lin('#5d6470'), WOOD = lin('#5a4634');
    const flag = (x, y, z, hgt, f, o) => {
      box(x, y, z, 0.008, hgt, 0.008, 0, WOOD, o);
      const c = POWER[f], w = hgt * 0.62, fh = hgt * 0.36, y1 = y + hgt, y0 = y1 - fh, oo = { sh: o.sh, kind: 3 };
      const P = (u, yy) => ob.push(x + u * w, yy, z, 0, 0, 1, c[0], c[1], c[2], 1, o.sh, 3, u, u, 0);
      P(0, y0); P(1, y0 + fh * 0.12); P(1, y1 - fh * 0.12); P(0, y0); P(1, y1 - fh * 0.12); P(0, y1); void oo;
    };
    const house = (x, z, r, s, o, rnd) => {
      const y = at(H, x, z) - 0.004, w = 0.042 * s, d = 0.06 * s, h = 0.028 * s; cast(x, z, 0.05 * s, 0.3);
      box(x, y, z, w, h, d, r, WALL[Math.floor(rnd() * 3)], { sh: o.sh, kind: 1 }); gable(x, y + h, z, w * 1.2, 0.026 * s, d * 1.1, r, ROOF[Math.floor(rnd() * 4)], o);
    };
    const ringWall = (s, side, hgt, thick, towers, o, r0) => {
      const P = rot(s.cx, s.cz, r0), hs = side / 2;
      for (let k = 0; k < 4; k++) { const a = r0 + k * Math.PI / 2, p = rot(s.cx, s.cz, a)(0, 0, hs); box(p[0], s.y - 0.006, p[2], side + thick, hgt, thick, a, STONE, o); }
      const spots = [[-hs, -hs], [hs, -hs], [hs, hs], [-hs, hs]].concat(towers > 4 ? [[0, -hs], [hs, 0], [0, hs], [-hs, 0]] : []);
      for (const [tx, tz] of spots) { const p = P(tx, 0, tz), tw = thick * 2.6; box(p[0], s.y - 0.006, p[2], tw, hgt * 1.7, tw, r0, STONE2, o); pyr(p[0], s.y - 0.006 + hgt * 1.7, p[2], tw * 1.25, hgt * 0.9, r0, SLATE, o); }
    };
    for (const s of sites) {
      const rnd = rng(s.x * 97 + s.y * 31 + 7), o = { sh: Math.max(0.35, at(SH, s.cx, s.cz)) }, r0 = (rnd() - 0.5) * 0.5;
      const scatter = (count, rad, keep) => { let made = 0, tries = 0; while (made < count && tries++ < 200) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * rad, x = s.cx + Math.cos(a) * d, z = s.cz + Math.sin(a) * d; if (keep && Math.hypot(x - s.cx, z - s.cz) < keep) continue; house(x, z, r0 + (rnd() < 0.5 ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.3, 0.85 + rnd() * 0.4, o, rnd); made++; } };
      if (s.kind === 'hamlet') scatter(4, 0.11);
      if (s.kind === 'village') { scatter(8, 0.17, 0.05); box(s.cx, s.y - 0.004, s.cz, 0.04, 0.05, 0.075, r0, WALL[2], { sh: o.sh, kind: 1 }); gable(s.cx, s.y + 0.046, s.cz, 0.05, 0.035, 0.082, r0, SLATE, o); const p = rot(s.cx, s.cz, r0)(0, 0, -0.05); box(p[0], s.y - 0.004, p[2], 0.03, 0.1, 0.03, r0, WALL[1], o); pyr(p[0], s.y + 0.096, p[2], 0.04, 0.05, r0, SLATE, o); }
      if (s.kind === 'town') { ringWall(s, 0.4, 0.04, 0.018, 4, o, r0); scatter(11, 0.16, 0.06); box(s.cx, s.y - 0.004, s.cz, 0.07, 0.11, 0.07, r0, STONE, o); pyr(s.cx, s.y + 0.106, s.cz, 0.086, 0.05, r0, ROOF[0], o); flag(s.cx, s.y + 0.15, s.cz, 0.1, s.f, o); }
      if (s.kind === 'city') {
        ringWall(s, 0.56, 0.05, 0.022, 8, o, r0); scatter(20, 0.24, 0.1);
        const P = rot(s.cx, s.cz, r0), k = P(-0.05, 0, 0.02), c = P(0.07, 0, -0.03);
        box(k[0], s.y - 0.004, k[2], 0.09, 0.15, 0.09, r0, STONE, o); pyr(k[0], s.y + 0.146, k[2], 0.11, 0.06, r0, SLATE, o); flag(k[0], s.y + 0.2, k[2], 0.12, s.f, o);
        box(c[0], s.y - 0.004, c[2], 0.06, 0.08, 0.14, r0, WALL[2], { sh: o.sh, kind: 1 }); gable(c[0], s.y + 0.076, c[2], 0.072, 0.05, 0.15, r0, SLATE, o);
        const sp = P(0.07, 0, -0.11); box(sp[0], s.y - 0.004, sp[2], 0.04, 0.17, 0.04, r0, WALL[1], o); pyr(sp[0], s.y + 0.166, sp[2], 0.05, 0.11, r0, SLATE, o);
      }
      if (s.kind === 'castle') { ringWall(s, 0.26, 0.06, 0.024, 4, o, r0); box(s.cx, s.y - 0.004, s.cz, 0.1, 0.18, 0.1, r0, STONE2, o); pyr(s.cx, s.y + 0.176, s.cz, 0.125, 0.06, r0, SLATE, o); flag(s.cx, s.y + 0.23, s.cz, 0.13, s.f, o); }
      if (s.kind !== 'hamlet' && s.kind !== 'village') cast(s.cx, s.cz, 0.2, 0.6);
      s.top = s.y + ({ city: 0.5, town: 0.4, castle: 0.46, village: 0.3, hamlet: 0.24 })[s.kind];
    }
    // camps of the forces in the field, a lair, and a ruin
    const camps = R.forces.map(f => ({ ...f, cx: f.x + 0.72, cz: f.y + 0.3 })), marks = R.lairs.map(l => ({ ...l, cx: l.x + 0.5, cz: l.y + 0.5 }));
    for (const c of camps) {
      const y = at(H, c.cx, c.cz) - 0.003, o = { sh: Math.max(0.4, at(SH, c.cx, c.cz)) }, rnd = rng(c.x * 13 + c.y * 71);
      for (let k = 0; k < 4; k++) { const a = k * 1.6 + rnd(), x = c.cx + Math.cos(a) * 0.07, z = c.cz + Math.sin(a) * 0.07; pyr(x, at(H, x, z) - 0.003, z, 0.045, 0.036, rnd() * 3, lin('#e9e1cd'), o); }
      flag(c.cx, y, c.cz, 0.2, c.f, o);
    }
    for (const m of marks) {
      const y = at(H, m.cx, m.cz) - 0.004, o = { sh: Math.max(0.3, at(SH, m.cx, m.cz)) }, rnd = rng(m.x * 5 + m.y * 3);
      if (m.ruin) { for (let k = 0; k < 6; k++) { const a = k * 1.047, x = m.cx + Math.cos(a) * 0.08, z = m.cz + Math.sin(a) * 0.08; box(x, at(H, x, z) - 0.004, z, 0.022, 0.03 + rnd() * 0.08, 0.022, a, lin('#cdc8ba'), o); } box(m.cx, y, m.cz, 0.09, 0.012, 0.03, 0.4, lin('#bdb8aa'), o); }
      else { for (let k = 0; k < 5; k++) { const a = k * 1.257 + 0.3, x = m.cx + Math.cos(a) * 0.06, z = m.cz + Math.sin(a) * 0.06; pyr(x, at(H, x, z) - 0.004, z, 0.07 + rnd() * 0.04, 0.07 + rnd() * 0.07, rnd() * 3, lin('#2b2530'), o); } }
    }
    // roads and the march: ribbons laid over the ground
    const ribbon = (path, width, lift, col, kind) => {
      let len = 0; const pts = path.map((p, i) => { if (i) len += Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]); const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], t = norm([b[0] - a[0], 0, b[1] - a[1]]); return { p, n: [-t[2], t[0]], len, t }; });
      const vert = (s, side) => { const x = s.p[0] + s.n[0] * width / 2 * side, z = s.p[1] + s.n[1] * width / 2 * side; ob.push(x, at(H, x, z) + lift, z, 0, 1, 0, col[0], col[1], col[2], 1, Math.max(0.3, at(SH, x, z)), kind, 0, s.len, kind === 2 ? (side + 1) / 2 : 0); };
      for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; vert(a, -1); vert(a, 1); vert(b, 1); vert(a, -1); vert(b, 1); vert(b, -1); }
      return pts;
    };
    const roads = R.roads.map(smoothPath); for (const r of roads) ribbon(r, 0.04, 0.005, lin('#b9a176'), 5);
    const marchPath = smoothPath(R.march), mp = ribbon(marchPath.slice(0, -5), 0.085, 0.04, lin('#f7d774'), 2), end = mp[mp.length - 1], tip = marchPath[marchPath.length - 1];
    { const gold = lin('#f7d774'), y = at(H, tip[0], tip[1]) + 0.045, a = [end.p[0] + end.n[0] * 0.1, y, end.p[1] + end.n[1] * 0.1], b = [end.p[0] - end.n[0] * 0.1, y, end.p[1] - end.n[1] * 0.1], c = [end.p[0] + end.t[0] * 0.2, y, end.p[1] + end.t[2] * 0.2];
      for (const p of [a, b, c]) ob.push(p[0], p[1], p[2], 0, 1, 0, gold[0], gold[1], gold[2], 1, 1, 2, 0, 0, 2); }
    // trees: thick in forest and deepwood, thin elsewhere, and none where people live or travel
    const DENS = { f: 1, d: 1.5, h: 0.07, p: 0.03, o: 0.035, m: 0.03, s: 0.04 }, rnd = rng(4242), clear = sites.map(s => [s.cx, s.cz, s.kind === 'city' ? 0.42 : s.kind === 'town' ? 0.34 : 0.22]).concat(camps.map(c => [c.cx, c.cz, 0.13]), marks.map(m => [m.cx, m.cz, 0.14]));
    const GREEN = [lin('#2f5b33'), lin('#3a6a37'), lin('#284f31')], LEAF = [lin('#4f8a3c'), lin('#5d9440'), lin('#6b8f3a'), lin('#44803a')];
    let trees = 0; const treeStart = ob.length;
    for (let k = 0; k < COLS * ROWS * 95; k++) {
      const x = rnd() * COLS, z = rnd() * ROWS; let dens = 0, deep = 0, known = 0;
      for (const [t, w, kn] of blend(x, z)) { dens += w * (DENS[t] || 0); if (t === 'd') deep += w; if (kn) known += w; }
      if (rnd() > dens || known < 0.7) continue;
      const y = at(H, x, z); if (y < 0.012 || y > 0.5) continue;
      if (clear.some(c => Math.hypot(x - c[0], z - c[1]) < c[2])) continue;
      if (nearPath(river, x, z)[0] < 0.13 || roads.some(r => nearPath(r, x, z)[0] < 0.055) || nearPath(marchPath, x, z)[0] < 0.05) continue;
      const conifer = rnd() < 0.3 + deep * 0.6, sh = at(SH, x, z) * 0.85 + 0.15, hgt = (conifer ? 0.12 : 0.085) * (0.75 + rnd() * 0.6), rad = (conifer ? 0.032 : 0.042) * (0.8 + rnd() * 0.5), y0 = y - 0.004, sides = 6, ph = rnd() * 6.283;
      const col = conifer ? GREEN[Math.floor(rnd() * 3)] : LEAF[Math.floor(rnd() * 4)], dark = [col[0] * 0.62, col[1] * 0.62, col[2] * 0.62], lite = [col[0] * 1.25, col[1] * 1.25, col[2] * 1.2], rn = a => norm([Math.cos(a), conifer ? 0.5 : 0.25, Math.sin(a)]);
      const emit = k => {
        const hh = hgt * k, rr = rad * k, mid = conifer ? y0 + hh * 0.12 : y0 + hh * 0.45, ring = a => [x + Math.cos(a) * rr, mid, z + Math.sin(a) * rr];
        for (let sI = 0; sI < sides; sI++) {
          const a0 = ph + sI / sides * 6.283, a1 = ph + (sI + 1) / sides * 6.283, o0 = { sh, sway: 0.25, kind: 4 }, o1 = { sh, sway: 1, kind: 4 };
          V(ring(a0), rn(a0), dark, o0); V(ring(a1), rn(a1), dark, o0); V([x, y0 + hh, z], [0, 1, 0], lite, o1);
          if (!conifer) { V(ring(a1), rn(a1), dark, o0); V(ring(a0), rn(a0), dark, o0); V([x, y0, z], [0, -1, 0], dark, { sh, sway: 0, kind: 4 }); }
        }
      };
      emit(1); if (trees % 3 === 0) { const all = ob; ob = obTall; emit(1.8); ob = all; } // the drawn style shows a third of the trees, larger
      cast(x, z, hgt, 0.3); trees++;
    }
    // terrain mesh, built last so the shade of trees and walls is in the ground colour
    const STR = 15, tv = new Float32Array(n * STR);
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
      const k = j * GW + i, o = k * STR, dk = 1 - Math.min(0.5, SHD[k]);
      tv[o] = wx(i); tv[o + 1] = H[k]; tv[o + 2] = wz(j); tv[o + 3] = NRM[k * 3]; tv[o + 4] = NRM[k * 3 + 1]; tv[o + 5] = NRM[k * 3 + 2];
      tv[o + 6] = C[k * 3] * dk; tv[o + 7] = C[k * 3 + 1] * dk; tv[o + 8] = C[k * 3 + 2] * dk; tv[o + 9] = E[k]; tv[o + 10] = SH[k]; tv[o + 14] = ARA[k];
    }
    // water: the sea as one sheet at height 0, and the river as a ribbon in its valley
    const wb = [], ex = [X0, Z0, X0 + EW, Z0 + EH];
    for (const [x, z] of [[ex[0], ex[1]], [ex[2], ex[1]], [ex[2], ex[3]], [ex[0], ex[1]], [ex[2], ex[3]], [ex[0], ex[3]]]) wb.push(x, 0, z, -1, 0);
    { const pts = river.map((p, i) => { const a = river[Math.max(0, i - 1)], b = river[Math.min(river.length - 1, i + 1)], t = norm([b[0] - a[0], 0, b[1] - a[1]]); return { p, n: [-t[2], t[0]], w: mix(0.05, 0.11, i / river.length), y: Math.max(0.002, bed[i] + 0.014) }; });
      const vert = (s, side) => wb.push(s.p[0] + s.n[0] * s.w / 2 * side, s.y, s.p[1] + s.n[1] * s.w / 2 * side, 0.085, side);
      for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; vert(a, -1); vert(a, 1); vert(b, 1); vert(a, -1); vert(b, 1); vert(b, -1); } }
    const lights = sites.map(s => [s.cx, s.cz, s.mine ? 1 : 0, s.kind === 'city' ? 0.5 : s.kind === 'town' ? 0.43 : s.kind === 'castle' ? 0.34 : 0.3]).concat(marks.filter(m => !m.ruin).map(m => [m.cx, m.cz, 2, 0]));
    for (const c of camps) c.y = at(H, c.cx, c.cz);
    return { tv, ti, field, ob: new Float32Array(ob), obChart: new Float32Array(ob.slice(0, treeStart).concat(obTall)), wb: new Float32Array(wb), sites, camps, lights, SUN, trees, heightAt: (x, z) => at(H, x, z), knownAt: (x, z) => at(E, x, z) };
  }

  // ---------- small vector and matrix kit ----------
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }

  const NOISE = `
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + vec2(7.1, 3.3); a *= .5; } return s / .9375; }`;
  const VS = `#version 300 es
    layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec3 aCol; layout(location=3) in vec4 aMisc; layout(location=4) in vec2 aUV;
    uniform mat4 uVP; uniform float uTime;
    out vec3 vW; out vec3 vN; out vec3 vC; out vec4 vM; out vec2 vUV;
    void main(){
      vec3 p = aPos; float sway = aMisc.w;
      if (aMisc.z > 2.5 && aMisc.z < 3.5) { p.z += sin(uTime * 4.2 - aUV.x * 6.0 + p.x * 3.0) * 0.016 * sway; p.y += cos(uTime * 3.1 - aUV.x * 5.0) * 0.004 * sway; }
      else if (sway > 0.0) { p.x += sin(uTime * 1.3 + aPos.x * 6.0 + aPos.z * 4.0) * 0.006 * sway; p.z += cos(uTime * 1.1 + aPos.x * 5.0 - aPos.z * 3.0) * 0.004 * sway; }
      vW = p; vN = aNor; vC = aCol; vM = aMisc; vUV = aUV; gl_Position = uVP * vec4(p, 1.);
    }`;
  const VEIL = `
      float fogN = fbm(g * .7 + uTime * vec2(.016, -.011)), vis = smoothstep(.3, .7, known + (fogN - .5) * .45);
      float wisp = fbm(g * .34 - uTime * vec2(.02, .008) + 11.);
      vec2 q = min(g - uExt.xy, uExt.xy + uExt.zw - g);
      float veil = max((1. - vis) * mix(uVeil.x, uVeil.y, smoothstep(.3, .68, wisp)), 1. - smoothstep(.2, 3.2, min(q.x, q.y)));
      col = mix(col, uFog * (.97 + .07 * fbm(g * .45 - uTime * .012)), veil);`;
  const FS = `#version 300 es
    precision highp float;
    in vec3 vW; in vec3 vN; in vec3 vC; in vec4 vM; in vec2 vUV; out vec4 o;
    uniform vec3 uSun, uSunCol, uAmb, uFog, uCam, uGrid, uPaper, uInk; uniform float uTime, uNight, uCloud, uGridA, uDist, uOld; uniform vec2 uHover, uVeil; uniform vec4 uHold[12], uExt; uniform int uHoldN;
    ${NOISE}
    void main(){
      int kind = int(vM.z + .5); vec3 n = normalize(vN); vec2 g = vW.xz; float known = vM.x;
      if (kind == 2) {
        if (vUV.y < 1.5 && fract(vUV.x * 5. - uTime * .8) > .6) discard;
        vec3 c = vec3(.94, .68, .16) * (1. + .5 * uNight) * (.92 + .08 * sin(uTime * 3.));
        if (vUV.y < 1.5 && abs(vUV.y - .5) > .3) c = vec3(.012, .016, .03);
        o = vec4(pow(c, vec3(1. / 2.2)), 1.); return;
      }
      float near = 0., ring = 0.; vec3 glow = vec3(0.);
      if (kind == 0) for (int i = 0; i < 12; i++) {
        if (i >= uHoldN) break;
        float r = distance(g, uHold[i].xy), t = uHold[i].z, fl = .86 + .14 * sin(uTime * 2.3 + float(i) * 1.7);
        if (t < 1.5) {
          near = max(near, 1. - smoothstep(.5, 1.05, r));
          glow += uNight * vec3(1., .6, .24) * .75 * exp(-r * r * 13.) * fl;
          if (t > .5) ring = max(ring, 1. - smoothstep(0., .022, abs(r - uHold[i].w - .012 * sin(uTime * 1.5 + float(i)))));
        } else glow += vec3(.85, .12, .06) * (.3 + .6 * uNight) * exp(-r * r * 28.) * (.6 + .4 * sin(uTime * 1.9));
      }
      vec3 alb = vC;
      if (kind == 0) {
        alb *= .9 + .2 * fbm(g * 16.);
        float m = vUV.y * near; // tilled fields round a holding, where the land is plain
        if (m > .01) {
          vec2 u = mat2(.94, .34, -.34, .94) * (g + .16 * vec2(fbm(g * 1.3), fbm(g * 1.3 + 9.))) * 5.2; float strip = floor(u.x);
          u.y = u.y * (.55 + .9 * hash(vec2(strip, 3.))) + 9. * hash(vec2(strip, 7.)); vec2 id = vec2(strip, floor(u.y)), f = fract(u);
          float pick = hash(id), furrow = .94 + .06 * sin(u.x * 50.);
          vec3 crop = pick < .3 ? vec3(.62, .47, .12) : pick < .52 ? vec3(.2, .36, .08) : pick < .74 ? vec3(.36, .25, .13) : pick < .9 ? vec3(.4, .46, .12) : vec3(.5, .5, .22);
          float hedge = 1. - smoothstep(.02, .07, min(min(f.x, 1. - f.x), min(f.y, 1. - f.y) * .5));
          alb = mix(alb, mix(crop * furrow, vec3(.07, .15, .05), hedge * .8), min(1., m * 1.4) * .72);
        }
      }
      float ndl = kind == 3 ? .8 : clamp((dot(n, uSun) + .18) / 1.18, 0., 1.);
      float cloud = smoothstep(.5, .74, fbm(g * .3 + uTime * vec2(.024, .01)));
      float light = ndl * mix(1., vM.y, .82) * (1. - uCloud * cloud);
      vec3 col = alb * (uAmb * (.72 + .28 * n.y) + uSunCol * light) + glow;
      if (uOld > .5) { // pigment laid thin over vellum, shade as hatching, the shore as an inked line
        float mx = max(alb.r, max(alb.g, alb.b)) + .001;
        vec3 c0 = alb / mx, tint = mix(vec3(1.), mix(vec3(dot(c0, vec3(.3, .5, .2))), c0, .6), .92) * mix(.6, .92, smoothstep(.02, .45, mx));
        if (kind == 4) tint *= vec3(.7, .8, .74);
        col = uPaper * tint * mix(.56, 1.03, smoothstep(0., .72, light)) + glow * .8;
        if (kind == 5) col = mix(uPaper * tint, uInk * vec3(2.6, .9, .7), step(fract(vUV.x * 11.), .5) * .85);
        if (kind == 0) {
          float dk = 1. - light, s1 = (g.x * .55 + g.y + vW.y * 1.4) * 15., s2 = (g.x - g.y * .5) * 15., w1 = fwidth(s1), w2 = fwidth(s2);
          float l1 = (1. - smoothstep(.5, 1.4, abs(fract(s1) - .5) / w1)) * (1. - smoothstep(.3, .5, w1)), l2 = (1. - smoothstep(.5, 1.4, abs(fract(s2) - .5) / w2)) * (1. - smoothstep(.3, .5, w2));
          col = mix(col, uInk, min(1., l1 * smoothstep(.5, .68, dk) + l2 * smoothstep(.74, .9, dk)) * .5);
          col = mix(col, uInk, (1. - smoothstep(.7, 1.8, abs(vW.y - .002) / (fwidth(vW.y) + 1e-6))) * .8);
        }
      }
      if (kind == 1) col += uNight * vec3(1., .66, .3) * .5 * (.82 + .18 * sin(uTime * 2.7 + g.x * 31. + g.y * 17.));
      col = mix(col, vec3(.95, .68, .14) * (1. + uNight), ring * .78);
      ${VEIL}
      if (kind == 0 && g.x > -.02 && g.x < ${COLS}.02 && g.y > -.02 && g.y < ${ROWS}.02) {
        vec2 d = min(fract(g), 1. - fract(g)), fw = fwidth(g);
        float line = 1. - smoothstep(0., 1.3, min(d.x / fw.x, d.y / fw.y));
        col = mix(col, uGrid, line * uGridA * mix(.5, 1., vis));
        if (floor(g) == uHover) { float edge = 1. - smoothstep(0., 3., min(d.x / fw.x, d.y / fw.y)); col = mix(col, vec3(1., .86, .4), .13 + .6 * edge); }
      }
      col = mix(col, uFog, clamp((distance(uCam, vW) - uDist) / uDist, 0., 1.) * .5);
      o = vec4(pow(col, vec3(1. / 2.2)), 1. - veil * .82);
    }`;
  const WVS = `#version 300 es
    layout(location=0) in vec3 aPos; layout(location=1) in vec2 aD; uniform mat4 uVP; out vec3 vW; out vec2 vD;
    void main(){ vW = aPos; vD = aD; gl_Position = uVP * vec4(aPos, 1.); }`;
  const WFS = `#version 300 es
    precision highp float;
    in vec3 vW; in vec2 vD; out vec4 o;
    uniform sampler2D uField; uniform vec4 uExt; uniform vec2 uVeil; uniform vec3 uSun, uSunCol, uAmb, uFog, uCam, uDeep, uShallow, uSky, uPaper, uInk; uniform float uTime, uNight, uCloud, uOld;
    ${NOISE}
    void main(){
      vec4 f = texture(uField, (vW.xz - uExt.xy) / uExt.zw); vec2 p = vW.xz, g = p; float t = uTime;
      float depth = vD.x >= 0. ? vD.x : -f.r, known = vD.x >= 0. ? 1. : f.g;
      if (depth <= 0.) discard;
      float n1 = fbm(p * 6. + vec2(t * .22, t * .1)), n2 = fbm(p * 11. - vec2(t * .16, -t * .19));
      vec3 n = normalize(vec3((n1 - .5) * .55 + (n2 - .5) * .3, 1., (n2 - .5) * .55 - (n1 - .5) * .3)), V = normalize(uCam - vW);
      float cloud = smoothstep(.5, .74, fbm(p * .3 + t * vec2(.024, .01)));
      vec3 col = mix(uShallow, uDeep, smoothstep(0., .2, depth)) * (uAmb * 1.25 + uSunCol * max(dot(n, uSun), 0.) * (1. - uCloud * cloud));
      col = mix(col, uSky, pow(1. - max(dot(n, V), 0.), 3.) * .55);
      float seen = smoothstep(.5, .9, known);
      float glint = smoothstep(.6, .72, noise(p * 26. + vec2(t * .7, -t * .5)) * noise(p * 19. - vec2(t * .45, t * .6)) + (n1 - .5) * .2);
      col += uSunCol * glint * (.4 - .27 * uNight) * (1. - cloud * .7) * seen;
      float foam = 1. - smoothstep(0., .011, depth - .003 - .004 * sin(t * 1.4 + n1 * 9.));
      col = mix(col, vec3(.93, .96, .97) * (1. - .55 * uNight), foam * .45 * step(vD.x, 0.) * seen * f.b);
      float alpha = smoothstep(0., .012, depth) * mix(.6, .96, smoothstep(0., .09, depth));
      if (uOld > .5) { // a blue wash, lines that follow the shore and creep outward, and small drawn waves
        col = mix(uPaper, vec3(dot(uPaper, vec3(.33))), .5) * mix(vec3(.5, .74, .82), vec3(.22, .43, .68), smoothstep(0., .2, depth)) * (.95 + .1 * n1);
        float band = depth * 30. - t * .07, shore = (1. - smoothstep(.5, 1.5, abs(fract(band) - .5) / fwidth(band))) * (1. - smoothstep(.03, .13, depth)) * step(vD.x, 0.);
        vec2 c = p * vec2(2.4, 5.2) + vec2(t * .04, 0.), id = floor(c), q2 = fract(c);
        float wave = abs(q2.y - .5 - .12 * sin(q2.x * 6.283 + t * 1.1 + id.x * 2.)) / fwidth(c.y);
        float tick = step(.6, hash(id)) * (1. - smoothstep(.5, 1.5, wave)) * smoothstep(.12, .24, q2.x) * (1. - smoothstep(.76, .88, q2.x)) * smoothstep(.07, .13, depth);
        col = mix(col, uInk * vec3(.5, 1.1, 2.6), max(max(shore * .75, tick * .6), step(0., vD.x) * smoothstep(.5, .8, abs(vD.y)) * .7));
        alpha = smoothstep(0., .006, depth);
      }
      ${VEIL}
      o = vec4(pow(col, vec3(1. / 2.2)), alpha);
    }`;

  const PVS = `#version 300 es
    void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
  const PFS = `#version 300 es
    precision highp float;
    uniform sampler2D uCol, uDep; uniform vec2 uPx, uNF; uniform float uStep, uScale, uNight, uEdge; uniform vec3 uInk; out vec4 o;
    ${NOISE}
    float lz(vec2 uv){ float z = texture(uDep, uv).r * 2. - 1.; return 2. * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
    void main(){
      vec2 uv = gl_FragCoord.xy * uPx * uScale, st = uPx * uStep; vec4 tx = texture(uCol, uv); vec3 c = tx.rgb; float d = lz(uv);
      float e = lz(uv + vec2(st.x, 0.)) + lz(uv - vec2(st.x, 0.)) + lz(uv + vec2(0., st.y)) + lz(uv - vec2(0., st.y)) - 4. * d;
      c = mix(c, uInk, smoothstep(.0007, .0022, max(0., e) / d) * uEdge * tx.a);
      vec2 px = gl_FragCoord.xy / uScale * .5;
      c *= .95 + .08 * fbm(px * .9);
      c *= 1. - .06 * smoothstep(.52, .8, fbm(uv * vec2(3.1, 2.6) + 4.));
      vec2 q = uv * 2. - 1.; float edge = smoothstep(.78, 1.42, length(q) + .12 * fbm(uv * 5.));
      c = mix(c, c * mix(vec3(.84, .76, .62), vec3(.5, .5, .62), uNight), edge * .7);
      o = vec4(c, 1.);
    }`;

  const NAMES = { p: 'Plains', f: 'Forest', d: 'Deepwood', h: 'Hills', m: 'Mountain', o: 'Moor', s: 'Fen', w: 'Waste', '~': 'Water' };
  const DAY = { veil: [0.5, 0.95], paper: [1, 1, 1], ink: [0, 0, 0], sunCol: [1.3, 1.2, 1.02], amb: [0.37, 0.43, 0.53], fog: lin('#dfe5ea'), grid: [0.03, 0.04, 0.08], gridA: 0.3, cloud: 0.34, deep: lin('#1c4c98'), shallow: lin('#3d8ea6'), sky: lin('#cfe3f5') };
  const NIGHT = { veil: [0.5, 0.95], paper: [1, 1, 1], ink: [0, 0, 0], sunCol: [0.2, 0.27, 0.46], amb: [0.05, 0.065, 0.12], fog: lin('#151a27'), grid: [0.55, 0.65, 0.9], gridA: 0.075, cloud: 0.25, deep: lin('#0a1d4a'), shallow: lin('#17506a'), sky: lin('#2a3a66') };
  const CHART_DAY = { ...DAY, veil: [0.84, 0.98], paper: lin('#f0ead9'), ink: lin('#3a2a1d'), fog: lin('#f0ead9'), grid: lin('#3a2a1d'), gridA: 0.26, cloud: 0.16 };
  const CHART_NIGHT = { ...NIGHT, veil: [0.84, 0.98], paper: lin('#4b4a58'), ink: lin('#0d0c12'), fog: lin('#4b4a58'), grid: lin('#0d0c12'), gridA: 0.3, cloud: 0.1 };
  const ROSE = (() => { // a compass rose in ink, its north point gilded
    const pt = (r, w, a, gold) => `<g transform="rotate(${a})"><path d="M0 ${-r} L${w} ${-w} L0 0 Z" fill="${gold ? '#e9a21e' : 'currentColor'}" stroke="currentColor" stroke-width=".8" stroke-linejoin="round"/><path d="M0 ${-r} L${-w} ${-w} L0 0 Z" fill="var(--rose-paper)" stroke="currentColor" stroke-width=".8" stroke-linejoin="round"/></g>`;
    return `<svg viewBox="-50 -50 100 100" aria-hidden="true"><circle r="33" fill="none" stroke="currentColor" stroke-width=".8"/><circle r="30" fill="none" stroke="currentColor" stroke-width=".5" stroke-dasharray="1 2.9"/>${[45, 135, 225, 315].map(a => pt(24, 4.5, a)).join('')}${[90, 180, 270].map(a => pt(38, 5.5, a)).join('')}${pt(40, 5.5, 0, true)}<circle r="2.2" fill="var(--rose-paper)" stroke="currentColor" stroke-width=".8"/><text y="-41" text-anchor="middle" font-size="10" font-weight="600" fill="currentColor">N</text></svg>`;
  })();
  const SHIP = `<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"><path d="M20 6 V26"/><path d="M13 10 H27 Q30 17 27 23 H13 Q16 17 13 10 Z" fill="var(--rose-paper)"/><path d="M20 6 l7 -2 l-7 -2 Z" fill="#c2262e"/><path d="M7 25 H33 Q30 32 24 32 H15 Q9 32 7 25 Z" fill="#8a6a40"/><path d="M3 36 q3 -3 6 0 t6 0 t6 0 t6 0 t6 0" stroke-width="1"/></g></svg>`;

  function mount(el) {
    const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true });
    if (!gl) { el.classList.add('flat'); if (window.KIT) el.innerHTML = window.KIT.map(); return; } // no WebGL 2: the glass map stands in
    WORLD = WORLD || buildWorld(); const Wd = WORLD, chart = el.dataset.style === 'chart', TD = chart ? CHART_DAY : DAY, TN = chart ? CHART_NIGHT : NIGHT;
    if (chart) el.classList.add('chart');
    const labels = document.createElement('div'); labels.className = 'rl-labels'; el.append(canvas, labels);
    const prog = (vs, fs) => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error('relief shader:', gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
      gl.linkProgram(p); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, name); }
      return { p, u };
    };
    const land = prog(VS, FS), water = prog(WVS, WFS), post = chart ? prog(PVS, PFS) : null, vNone = gl.createVertexArray();
    let fbo = null, colTex = null, depTex = null, fw = 0, fh = 0, ss = 1;
    const vao = (data, layout, stride, index) => {
      const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      let off = 0; layout.forEach((size, loc) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, off * 4); off += size; });
      if (index) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); }
      gl.bindVertexArray(null); return v;
    };
    const vTerrain = vao(Wd.tv, [3, 3, 3, 4, 2], 15, Wd.ti), OB = el.dataset.style === 'chart' ? Wd.obChart : Wd.ob, vObjects = vao(OB, [3, 3, 3, 4, 2], 15), vWater = vao(Wd.wb, [3, 2], 5);
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, GW, GH, 0, gl.RGBA, gl.FLOAT, Wd.field);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);

    // labels: a plate in the Leadlight manner over each holding, on a stem
    const marks = Wd.sites.map(s => {
      const d = document.createElement('div'); d.className = 'rl-label mk' + (s.mine ? ' own' : '') + (/town|city|castle/.test(s.kind) ? ' major' : ''); d.title = s.name;
      d.innerHTML = (window.KIT ? window.KIT.arms(s.f, 15) : '') + `<span class="t">${s.name}</span>`; labels.append(d); return { s, d };
    });
    const hosts = Wd.camps.map(c => { const d = document.createElement('div'); d.className = 'rl-force' + (c.mine ? ' own' : ''); d.title = c.name; d.innerHTML = window.KIT ? window.KIT.arms(c.f, 13) : ''; labels.append(d); return { c, d }; });
    const RPOS = { Thornwold: [5.9, 5.3], 'The Ashwaste': [12.5, 2.3] }, regions = R.regions.concat(chart ? [{ name: 'Lands unknown', x: 12, y: 9.25, small: true }] : []).map(r => ({ ...r, x: (RPOS[r.name] || [r.x])[0], y: (RPOS[r.name] || [0, r.y])[1] })).map(r => { const d = document.createElement('div'); d.className = 'rl-region' + (r.small ? ' small' : ''); d.textContent = r.name; labels.append(d); return { r, d }; });

    let rose = null, ship = null;
    if (chart) {
      rose = document.createElement('div'); rose.className = 'rl-rose'; rose.innerHTML = ROSE; ship = document.createElement('div'); ship.className = 'rl-ship'; ship.innerHTML = `<i>${SHIP}</i>`; labels.append(rose, ship);
    }
    function target() { // the drawn style is rendered off screen first, at two samples a pixel or more, then inked
      ss = dpr >= 2 ? 1 : 2; fw = canvas.width * ss; fh = canvas.height * ss;
      if (!fbo) { fbo = gl.createFramebuffer(); colTex = gl.createTexture(); depTex = gl.createTexture(); }
      const set = (t, f) => { gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); };
      set(colTex, gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, fw, fh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      set(depTex, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, fw, fh, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colTex, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depTex, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) console.error('relief: the off-screen target is incomplete');
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    const base = { pitch: +(el.dataset.pitch || 48), zoom: +(el.dataset.zoom || 1), target: (el.dataset.target || '7,5').split(',').map(Number), shift: +(el.dataset.shift || 0) };
    const cam = { yaw: 0, pitch: base.pitch, zoom: base.zoom }, hoverBox = el.parentElement.querySelector('.map-hover .t'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W = 0, Hh = 0, dpr = 1, fit = 20, night = document.documentElement.dataset.theme === 'dark' ? 1 : 0, hover = [-9, -9], drag = null, home = base.pitch, turned = false, VP = null, eye = [0, 0, 0], basis = null, raf = 0, lastT = 0;
    const FOV = 30 * Math.PI / 180;
    function view(dist, yaw, pitch) {
      const t = [base.target[0], 0.05, base.target[1]], cp = Math.cos(pitch), e = [t[0] + dist * Math.sin(yaw) * cp, t[1] + dist * Math.sin(pitch), t[2] + dist * Math.cos(yaw) * cp];
      const f = norm(sub(t, e)), s = norm(cross(f, [0, 1, 0])), u = cross(s, f), k = 1 / Math.tan(FOV / 2), near = 0.3, far = 90;
      const Vm = new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -dot(s, e), -dot(u, e), dot(f, e), 1]);
      const P = new Float32Array([k / (W / Hh), 0, 0, 0, 0, k, 0, 0, 0, -base.shift, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
      return { vp: mul(P, Vm), e, f, s, u };
    }
    const project = (m, x, y, z) => { const w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * W, (1 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5 + 0.5)) * Hh, w]; };
    function refit() { // the distance at which the whole known land sits inside the frame
      let lo = 3, hi = 80; const pitch = cam.pitch * Math.PI / 180;
      for (let i = 0; i < 24; i++) {
        const d = (lo + hi) / 2, m = view(d, 0, pitch).vp; let ok = true;
        for (const x of [0, COLS]) for (const z of [0, ROWS]) for (const y of [0, 0.7]) { const p = project(m, x, y, z); if (p[0] < W * 0.025 || p[0] > W * 0.975 || p[1] < Hh * 0.07 || p[1] > Hh * 0.9) ok = false; }
        if (ok) hi = d; else lo = d;
      }
      fit = hi;
    }
    function resize() {
      const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return;
      dpr = Math.min(2, window.devicePixelRatio || 1); W = r.width; Hh = r.height; canvas.width = Math.round(W * dpr); canvas.height = Math.round(Hh * dpr); home = W < 520 ? Math.max(base.pitch, 60) : base.pitch; if (!turned) cam.pitch = home; if (chart) target(); refit(); if (still) frame(performance.now());
    }
    function frame(now) {
      const t = now / 1000, dt = Math.min(0.1, t - lastT); lastT = t;
      const want = document.documentElement.dataset.theme === 'dark' ? 1 : 0; night += (want - night) * Math.min(1, dt * 3.5); if (Math.abs(want - night) < 0.002) night = want;
      const L = k => { const a = TD[k], b = TN[k]; return typeof a === 'number' ? mix(a, b, night) : a.map((v, i) => mix(v, b[i], night)); };
      const yaw = cam.yaw + (still || drag ? 0 : Math.sin(t * 0.13) * 0.03), dist = fit / cam.zoom, v = view(dist, yaw, cam.pitch * Math.PI / 180);
      VP = v.vp; eye = v.e; basis = v; const fog = L('fog'), fs = fog.map(c => Math.pow(c, 1 / 2.2));
      if (chart) { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, fw, fh); } else gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(fs[0], fs[1], fs[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      const common = (p) => { gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, VP); gl.uniform1f(p.u.uTime, still ? 4 : t); gl.uniform1f(p.u.uNight, night); gl.uniform1f(p.u.uCloud, L('cloud')); gl.uniform3fv(p.u.uSun, Wd.SUN); gl.uniform3fv(p.u.uSunCol, L('sunCol')); gl.uniform3fv(p.u.uAmb, L('amb')); gl.uniform3fv(p.u.uFog, fog); gl.uniform3fv(p.u.uCam, eye); gl.uniform4f(p.u.uExt, X0, Z0, EW, EH); gl.uniform1f(p.u.uDist, dist); gl.uniform1f(p.u.uOld, chart ? 1 : 0); gl.uniform2fv(p.u.uVeil, L('veil')); gl.uniform3fv(p.u.uPaper, L('paper')); gl.uniform3fv(p.u.uInk, L('ink')); };
      common(land); gl.uniform3fv(land.u.uGrid, L('grid')); gl.uniform1f(land.u.uGridA, L('gridA')); gl.uniform2fv(land.u.uHover, hover); gl.uniform1i(land.u.uHoldN, Wd.lights.length); gl.uniform4fv(land.u.uHold, new Float32Array(Wd.lights.flat()));
      gl.disable(gl.BLEND); gl.depthMask(true);
      gl.bindVertexArray(vTerrain); gl.drawElements(gl.TRIANGLES, Wd.ti.length, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(vObjects); gl.drawArrays(gl.TRIANGLES, 0, OB.length / 15);
      common(water); gl.uniform3fv(water.u.uDeep, L('deep')); gl.uniform3fv(water.u.uShallow, L('shallow')); gl.uniform3fv(water.u.uSky, L('sky'));
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(water.u.uField, 0);
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.bindVertexArray(vWater); gl.drawArrays(gl.TRIANGLES, 0, Wd.wb.length / 5); gl.depthMask(true);
      if (chart) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(post.p);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, colTex); gl.uniform1i(post.u.uCol, 1); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, depTex); gl.uniform1i(post.u.uDep, 2); gl.activeTexture(gl.TEXTURE0);
        gl.uniform2f(post.u.uPx, 1 / fw, 1 / fh); gl.uniform1f(post.u.uScale, ss); gl.uniform1f(post.u.uStep, 0.6 * ss * dpr); gl.uniform2f(post.u.uNF, 0.3, 90); gl.uniform1f(post.u.uNight, night); gl.uniform1f(post.u.uEdge, Math.min(0.85, Math.max(0.62, Hh / (2 * dist * Math.tan(FOV / 2)) / 130))); gl.uniform3fv(post.u.uInk, L('ink').map(c => Math.pow(c, 1 / 2.2)));
        gl.bindVertexArray(vNone); gl.drawArrays(gl.TRIANGLES, 0, 3);
        const k = Math.max(0.6, W / 840) * Math.pow(cam.zoom, 0.6), a = project(VP, 0.8, 0.01, 3.9);
        rose.style.transform = `rotate(${(yaw * 180 / Math.PI).toFixed(2)}deg)`; ship.style.transform = `translate(${a[0].toFixed(1)}px, ${a[1].toFixed(1)}px) translate(-50%, -86%) scale(${k.toFixed(3)})`;
      }
      for (const m of marks) {
        const a = project(VP, m.s.cx, m.s.top, m.s.cz), b = project(VP, m.s.cx, m.s.y + 0.06, m.s.cz);
        m.d.style.transform = `translate(${a[0].toFixed(1)}px, ${a[1].toFixed(1)}px) translate(-50%, -100%)`; m.d.style.setProperty('--stem', Math.max(4, b[1] - a[1]).toFixed(1) + 'px'); m.d.style.zIndex = Math.round(1000 - a[2] * 10);
      }
      for (const h of hosts) { const a = project(VP, h.c.cx, h.c.y + 0.3, h.c.cz), b = project(VP, h.c.cx, h.c.y + 0.2, h.c.cz); h.d.style.transform = `translate(${a[0].toFixed(1)}px, ${a[1].toFixed(1)}px) translate(-50%, -100%)`; h.d.style.setProperty('--stem', Math.max(2, b[1] - a[1]).toFixed(1) + 'px'); h.d.style.zIndex = Math.round(1000 - a[2] * 10); }
      for (const g of regions) { const a = project(VP, g.r.x, 0.05, g.r.y), k = Math.max(0.6, W / 840) * Math.pow(cam.zoom, 0.6); g.d.style.transform = `translate(${a[0].toFixed(1)}px, ${a[1].toFixed(1)}px) translate(-50%, -50%) scale(${k.toFixed(3)}, ${(k * Math.sin(cam.pitch * Math.PI / 180)).toFixed(3)})`; }
      if (!still) raf = requestAnimationFrame(frame);
    }
    function pick(ev) { // the province under the pointer: walk the ray until it meets the ground
      const r = canvas.getBoundingClientRect(), nx = ((ev.clientX - r.left) / r.width) * 2 - 1, ny = 1 - ((ev.clientY - r.top) / r.height) * 2 - base.shift, th = Math.tan(FOV / 2);
      const d = norm([basis.f[0] + basis.s[0] * nx * th * W / Hh + basis.u[0] * ny * th, basis.f[1] + basis.s[1] * nx * th * W / Hh + basis.u[1] * ny * th, basis.f[2] + basis.s[2] * nx * th * W / Hh + basis.u[2] * ny * th]);
      for (let t = 1; t < 80; t += 0.04) { const x = eye[0] + d[0] * t, y = eye[1] + d[1] * t, z = eye[2] + d[2] * t; if (y < Math.max(0, Wd.heightAt(x, z))) return [Math.floor(x), Math.floor(z)]; }
      return null;
    }
    canvas.addEventListener('pointermove', ev => {
      if (drag) { turned = true; cam.yaw = drag.yaw - (ev.clientX - drag.x) * 0.006; cam.pitch = Math.min(70, Math.max(28, drag.pitch + (ev.clientY - drag.y) * 0.15)); if (still) frame(performance.now()); return; }
      if (!basis) return; const c = pick(ev);
      if (c && c[0] >= 0 && c[1] >= 0 && c[0] < COLS && c[1] < ROWS) {
        hover = c; const t = R.at(c[0], c[1]), site = Wd.sites.find(s => s.x === c[0] && s.y === c[1]);
        if (hoverBox) hoverBox.textContent = (site ? site.name + ', ' : '') + (t === '.' ? 'Unknown land' : NAMES[t]) + ` at ${R.ox + c[0]},${R.oy + c[1]}` + (t === '.' ? '' : ' · Thornwold');
      } else hover = [-9, -9];
      if (still) frame(performance.now());
    });
    canvas.addEventListener('pointerdown', ev => { drag = { x: ev.clientX, y: ev.clientY, yaw: cam.yaw, pitch: cam.pitch }; canvas.setPointerCapture(ev.pointerId); canvas.classList.add('dragging'); });
    for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { drag = null; canvas.classList.remove('dragging'); });
    canvas.addEventListener('pointerleave', () => { hover = [-9, -9]; });
    const tools = el.parentElement.querySelectorAll('.map-tools .btn');
    if (tools.length === 3) {
      tools[0].addEventListener('click', () => { cam.zoom = Math.min(3.2, cam.zoom * 1.25); if (still) frame(performance.now()); });
      tools[1].addEventListener('click', () => { cam.zoom = Math.max(0.7, cam.zoom / 1.25); if (still) frame(performance.now()); });
      tools[2].addEventListener('click', () => { cam.zoom = base.zoom; cam.yaw = 0; cam.pitch = home; turned = false; if (still) frame(performance.now()); });
    }
    new ResizeObserver(resize).observe(el); resize();
    new MutationObserver(() => { if (still) { night = document.documentElement.dataset.theme === 'dark' ? 1 : 0; frame(performance.now()); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    if (!still) raf = requestAnimationFrame(frame);
    el.dataset.ready = '1'; el.dataset.trees = Wd.trees; void raf;
  }
  for (const el of document.querySelectorAll('.relief')) mount(el);
})();
