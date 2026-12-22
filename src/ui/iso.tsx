import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

// A small kit for drawing places in isometric view: the ground runs away to the upper left and the
// upper right, height goes straight up, and the light comes from the left. Every solid is drawn from
// three tones of one colour (top, lit side, shaded side), so a scene keeps its day, night, and winter
// palettes from the stylesheet. Nothing is outlined in ink: a face is edged with a darker tone of its own
// colour, the way the relief of the map is, and what separates one thing from the next is light and shadow.

export type P3 = [number, number, number];
export type Kids = ComponentChildren;
export const V = (n: string) => `var(--sc-${n})`;
export const INK = V('ink');
/** A colour pulled toward the light (above zero) or into shade (below zero), by so many parts in a hundred. */
export const tone = (c: string, t: number) => !t ? c : `color-mix(in srgb, ${c} ${100 - Math.abs(t)}%, ${t < 0 ? V('shade') : V('lit')})`;
export const hash = (a: number, b: number, k: number) => { let h = (a * 374761393 + b * 668265263 + k * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; h ^= h >>> 16; return ((h >>> 0) % 10000) / 10000; };
const f1 = (n: number) => Math.round(n * 10) / 10;
/** The edge of a face: its own colour, a little into shade. */
export const edge = (c: string) => c === 'none' || c === 'transparent' ? INK : tone(c, -20);

interface Stroke { sw?: number; op?: number; stroke?: string; cls?: string }

/** `k` is the zoom: how many points of the picture one step of ground takes. */
export function makeIso(ox: number, oy: number, k = 1) {
  /** Ground and height to the picture: one step east goes right and down, one step south goes left and down. */
  const pt = (x: number, y: number, z = 0): [number, number] => [ox + (x - y) * k, oy + ((x + y) / 2 - z) * k];
  /** The ground under a point of the picture. */
  const world = (sx: number, sy: number): [number, number] => { const dx = (sx - ox) / k, dy = (sy - oy) / k; return [dx / 2 + dy, dy - dx / 2]; };
  const pts = (a: P3[]) => a.map(p => { const [sx, sy] = pt(p[0], p[1], p[2]); return `${f1(sx)},${f1(sy)}`; }).join(' ');
  const poly = (key: string | number, a: P3[], fill: string, o: Stroke = {}) =>
    <polygon key={key} points={pts(a)} fill={fill} stroke={o.stroke ?? edge(fill)} stroke-width={o.sw ?? 0.5} stroke-linejoin="round" opacity={o.op} class={o.cls} />;
  const line = (key: string | number, a: P3[], o: Stroke = {}) =>
    <polyline key={key} points={pts(a)} fill="none" stroke={o.stroke ?? INK} stroke-width={o.sw ?? 0.7} opacity={o.op ?? 0.4} stroke-linecap="round" stroke-linejoin="round" class={o.cls} />;

  /** The shadow a solid throws on the ground, away from the light. */
  const shadow = (key: string | number, x: number, y: number, w: number, d: number, h: number) => {
    const a = h * 0.4, b = h * 0.78;
    return <polygon key={key} class="shd" points={pts([[x, y + d, 0], [x + w, y + d, 0], [x + w + a, y + d - b, 0], [x + w + a, y - b, 0], [x + a, y - b, 0], [x, y, 0]])} fill={V('shade')} opacity="0.22" />;
  };

  /** A block. `lines` adds stone courses or upright planks to its two sides. */
  const box = (key: string | number, x: number, y: number, w: number, d: number, h: number, c: string, o: { z?: number; lines?: 'stone' | 'plank'; top?: string; step?: number } = {}) => {
    const z = o.z || 0, t = z + h, out: Kids[] = [];
    out.push(poly('l', [[x, y + d, z], [x + w, y + d, z], [x + w, y + d, t], [x, y + d, t]], tone(c, 6)));
    out.push(poly('r', [[x + w, y, z], [x + w, y + d, z], [x + w, y + d, t], [x + w, y, t]], tone(c, -24)));
    out.push(poly('t', [[x, y, t], [x + w, y, t], [x + w, y + d, t], [x, y + d, t]], o.top ?? tone(c, 24)));
    if (o.lines === 'stone') { const s = o.step || 4.5; for (let k = 1; k * s < h - 1; k++) out.push(line('c' + k, [[x, y + d, z + k * s], [x + w, y + d, z + k * s], [x + w, y, z + k * s]], { op: 0.2 })); }
    if (o.lines === 'plank') {
      const s = o.step || 5;
      for (let i = s; i < w - 1; i += s) out.push(line('pl' + i, [[x + i, y + d, z], [x + i, y + d, t]], { op: 0.28 }));
      for (let i = s; i < d - 1; i += s) out.push(line('pr' + i, [[x + w, y + i, z], [x + w, y + i, t]], { op: 0.28 }));
    }
    return <g key={key}>{out}</g>;
  };

  /** A four-sided point: a spire, a tent, a haystack, or a crag. */
  const spire = (key: string | number, x: number, y: number, w: number, d: number, h: number, c: string, z = 0, o: Stroke = {}) => {
    const ap: P3 = [x + w / 2, y + d / 2, z + h];
    return <g key={key}>{poly('l', [[x, y + d, z], [x + w, y + d, z], ap], tone(c, 8), o)}{poly('r', [[x + w, y, z], [x + w, y + d, z], ap], tone(c, -24), o)}</g>;
  };

  /** A crag: faceted rock rising to a peak. `cap` whitens the top with snow. */
  const rock = (key: string | number, x: number, y: number, r: number, h: number, c: string, o: { n?: number; cap?: string; sides?: number } = {}) => {
    const n = o.sides || 7, seed = o.n || 0;
    const ring = (rad: number, z: number, kk: number): P3[] => Array.from({ length: n }, (_, i) => { const a = (i + hash(i, seed, kk) * 0.6) / n * Math.PI * 2, q = rad * (0.78 + hash(i, seed, kk + 1) * 0.44); return [x + Math.cos(a) * q, y + Math.sin(a) * q, z * (0.8 + hash(i, seed, kk + 2) * 0.4)] as P3; });
    const base = ring(r, 0, 1), mid = ring(r * 0.52, h * 0.56, 4), ap: P3 = [x + (hash(seed, 1, 9) - 0.5) * r * 0.3, y + (hash(seed, 2, 9) - 0.5) * r * 0.3, h];
    const faces: [number, P3[], number, boolean][] = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = Math.atan2((base[i][1] + base[j][1]) / 2 - y, (base[i][0] + base[j][0]) / 2 - x), t = 20 * Math.sin(a) - 24 * Math.cos(a) + (hash(i, seed, 12) - 0.5) * 10;
      faces.push([base[i][0] + base[j][0] + base[i][1] + base[j][1], [base[i], base[j], mid[j], mid[i]], t - 4, false]);
      faces.push([mid[i][0] + mid[j][0] + mid[i][1] + mid[j][1] + 0.01, [mid[i], mid[j], ap], t + 8, true]);
    }
    return <g key={key}>{faces.sort((a, b) => a[0] - b[0]).map((f, i) => poly(i, f[1], f[3] && o.cap ? tone(o.cap, Math.min(0, f[2] * 0.5)) : tone(c, Math.max(-34, Math.min(30, f[2])))))}</g>;
  };

  /** A door with a round head, on the lit side (`'l'`, facing south) or the shaded side (`'r'`, facing east). */
  const door = (key: string | number, side: 'l' | 'r', u: number, face: number, w: number, h: number, fill = V('door'), z = 0) => {
    const P = (a: number, b: number): P3 => side === 'l' ? [a, face, b] : [face, a, b], a: P3[] = [P(u - w / 2, z), P(u - w / 2, z + h * 0.62)];
    for (const deg of [150, 120, 90, 60, 30]) a.push(P(u + Math.cos(deg * Math.PI / 180) * w / 2, z + h * 0.62 + Math.sin(deg * Math.PI / 180) * h * 0.38));
    a.push(P(u + w / 2, z + h * 0.62), P(u + w / 2, z));
    return poly(key, a, fill);
  };
  /** A window on one side of a building. */
  const win = (key: string | number, side: 'l' | 'r', u: number, face: number, z: number, w = 3, h = 3.8, fill = V('pane')) => {
    const P = (a: number, b: number): P3 => side === 'l' ? [a, face, b] : [face, a, b];
    return poly(key, [P(u - w / 2, z), P(u + w / 2, z), P(u + w / 2, z + h), P(u - w / 2, z + h)], fill, { cls: 'pane' });
  };

  /** A house under a steep roof. The ridge runs east (`'x'`) or south (`'y'`); `frame` shows its timbers. */
  const gable = (key: string | number, x: number, y: number, w: number, d: number, h: number, wall: string, roof: string, o: { axis?: 'x' | 'y'; frame?: boolean; door?: boolean; win?: boolean; rh?: number; chimney?: boolean; stone?: boolean } = {}) => {
    const ax = o.axis ?? (w >= d ? 'x' : 'y'), span = ax === 'x' ? d : w, rh = o.rh ?? span * 0.66, e = 1.5, ed = e * rh / (span / 2), out: Kids[] = [], tm = { stroke: V('timber'), op: 0.75, sw: 0.8 };
    if (ax === 'x') {
      out.push(poly('l', [[x, y + d, 0], [x + w, y + d, 0], [x + w, y + d, h], [x, y + d, h]], tone(wall, 6)));
      out.push(poly('r', [[x + w, y, 0], [x + w, y + d, 0], [x + w, y + d, h], [x + w, y + d / 2, h + rh], [x + w, y, h]], tone(wall, -22)));
      if (o.frame) {
        for (const k of [0.34, 0.67]) out.push(line('fv' + k, [[x + w * k, y + d, 0], [x + w * k, y + d, h]], tm));
        out.push(line('fh', [[x, y + d, h * 0.52], [x + w, y + d, h * 0.52]], tm), line('fg', [[x + w, y, h], [x + w, y + d, h]], tm), line('fk', [[x + w, y + d / 2, h], [x + w, y + d / 2, h + rh]], tm));
      }
      if (o.stone) for (let k = 1; k * 4 < h; k++) out.push(line('s' + k, [[x, y + d, k * 4], [x + w, y + d, k * 4], [x + w, y, k * 4]], { op: 0.2 }));
      if (o.door !== false) out.push(door('d', 'l', x + w * 0.5, y + d, Math.min(4.2, w * 0.24), Math.min(7, h * 0.74)));
      if (o.win !== false) { if (w >= 13) out.push(win('w1', 'l', x + w * 0.17, y + d, h * 0.45), win('w2', 'l', x + w * 0.83, y + d, h * 0.45)); out.push(win('w3', 'r', y + d / 2, x + w, h * 0.5)); }
      out.push(poly('rf', [[x - e, y + d + e, h - ed], [x + w + e, y + d + e, h - ed], [x + w + e, y + d / 2, h + rh], [x - e, y + d / 2, h + rh]], tone(roof, 10)));
      for (const k of [0.36, 0.7]) out.push(line('rl' + k, [[x - e, y + d + e - (d / 2 + e) * k, h - ed + (rh + ed) * k], [x + w + e, y + d + e - (d / 2 + e) * k, h - ed + (rh + ed) * k]], { op: 0.22 }));
      if (o.chimney) out.push(box('ch', x + w * 0.68, y + d * 0.52, 3, 3, rh * 0.55 + 4, V('stone2'), { z: h + rh * 0.5 }));
    } else {
      out.push(poly('r', [[x + w, y, 0], [x + w, y + d, 0], [x + w, y + d, h], [x + w, y, h]], tone(wall, -22)));
      out.push(poly('l', [[x, y + d, 0], [x + w, y + d, 0], [x + w, y + d, h], [x + w / 2, y + d, h + rh], [x, y + d, h]], tone(wall, 6)));
      if (o.frame) {
        for (const k of [0.34, 0.67]) out.push(line('fv' + k, [[x + w, y + d * k, 0], [x + w, y + d * k, h]], { ...tm, op: 0.55 }));
        out.push(line('fg', [[x, y + d, h], [x + w, y + d, h]], tm), line('fk', [[x + w / 2, y + d, h], [x + w / 2, y + d, h + rh]], tm), line('fh', [[x, y + d, h * 0.52], [x + w, y + d, h * 0.52]], tm));
      }
      if (o.stone) for (let k = 1; k * 4 < h; k++) out.push(line('s' + k, [[x, y + d, k * 4], [x + w, y + d, k * 4], [x + w, y, k * 4]], { op: 0.2 }));
      if (o.door !== false) out.push(door('d', 'l', x + w * 0.5, y + d, Math.min(4.2, w * 0.3), Math.min(7, h * 0.74)));
      if (o.win !== false) { out.push(win('w3', 'l', x + w / 2, y + d, h + rh * 0.2, 2.2, 2.8)); if (d >= 13) out.push(win('w1', 'r', y + d * 0.25, x + w, h * 0.45), win('w2', 'r', y + d * 0.75, x + w, h * 0.45)); }
      out.push(poly('rf', [[x + w + e, y - e, h - ed], [x + w + e, y + d + e, h - ed], [x + w / 2, y + d + e, h + rh], [x + w / 2, y - e, h + rh]], tone(roof, -16)));
      for (const k of [0.36, 0.7]) out.push(line('rl' + k, [[x + w + e - (w / 2 + e) * k, y - e, h - ed + (rh + ed) * k], [x + w + e - (w / 2 + e) * k, y + d + e, h - ed + (rh + ed) * k]], { op: 0.22 }));
      if (o.chimney) out.push(box('ch', x + w * 0.52, y + d * 0.3, 3, 3, rh * 0.55 + 4, V('stone2'), { z: h + rh * 0.5 }));
    }
    return <g key={key}>{out}</g>;
  };

  /** Teeth along the top of a wall or a tower. */
  const merlons = (key: string | number, x: number, y: number, w: number, d: number, z: number, c: string) => {
    const out: Kids[] = [], s = 3, gap = 6.5;
    if (w >= d) { const n = Math.max(2, Math.round(w / gap)); for (let i = 0; i < n; i++) out.push(box(i, x + (w - s) * i / (n - 1), y + d - s, s, s, 3, c, { z })); }
    else { const n = Math.max(2, Math.round(d / gap)); for (let i = 0; i < n; i++) out.push(box(i, x + w - s, y + (d - s) * i / (n - 1), s, s, 3, c, { z })); }
    return <g key={key}>{out}</g>;
  };

  /** A square tower, toothed at the top or under a pointed roof. */
  const tower = (key: string | number, x: number, y: number, s: number, h: number, c: string, o: { roof?: string; slit?: boolean } = {}) => (
    <g key={key}>
      {box('b', x, y, s, s, h, c, { lines: 'stone' })}
      {o.slit !== false && poly('s1', [[x + s / 2 - 0.6, y + s, h * 0.55], [x + s / 2 + 0.6, y + s, h * 0.55], [x + s / 2 + 0.6, y + s, h * 0.55 + 4], [x + s / 2 - 0.6, y + s, h * 0.55 + 4]], V('door'), { sw: 0 })}
      {o.roof
        ? <>{box('e', x - 1, y - 1, s + 2, s + 2, 1.6, c, { z: h })}{spire('r', x - 1, y - 1, s + 2, s + 2, s * 1.15, o.roof, h + 1.6)}</>
        : <>{box('e', x - 1, y - 1, s + 2, s + 2, 2, c, { z: h })}{merlons('m1', x - 1, y - 1, s + 2, 3, h + 2, c)}{merlons('m2', x - 1, y - 1, 3, s + 2, h + 2, c)}</>}
    </g>
  );

  /** A pennon on a pole. It flutters. */
  const flag = (key: string | number, x: number, y: number, z: number, h: number, c: string, big = false) => {
    const [sx, sy] = pt(x, y, z), w = (big ? 15 : 10) * k, t = (big ? 9 : 6) * k; h *= k;
    return (
      <g key={key}>
        <path d={`M${f1(sx)},${f1(sy)} v${-h}`} stroke={V('timber')} stroke-width="1.1" />
        <path class="flag" style={`transform-origin:${f1(sx)}px ${f1(sy - h)}px`} d={`M${f1(sx)},${f1(sy - h)} q${w * 0.5},${-t * 0.3} ${w},${t * 0.1} l${-w * 0.28},${t * 0.42} l${w * 0.28},${t * 0.48} q${-w * 0.5},${-t * 0.4} ${-w},0 Z`} fill={c} stroke={edge(c)} stroke-width="0.6" stroke-linejoin="round" />
      </g>
    );
  };

  /** Smoke from a chimney: three puffs that rise and thin. */
  const smoke = (key: string | number, x: number, y: number, z: number, n = 0) => {
    const [sx, sy] = pt(x, y, z);
    return <g key={key} pointer-events="none">{[0, 1, 2].map(i => <circle key={i} class="puff" style={`animation-delay:${-(i * 1.7 + (n % 5) * 0.6)}s`} cx={f1(sx)} cy={f1(sy)} r={f1(3.4 * k)} fill={V('smoke')} />)}</g>;
  };

  /** A fire: a glow on the ground and flames that lick. `s` is its size. */
  const fire = (key: string | number, x: number, y: number, z = 0, s = 1) => {
    const [sx, sy] = pt(x, y, z), q = s * k;
    return (
      <g key={key} pointer-events="none">
        <g opacity="0.45"><ellipse class="ember" cx={f1(sx)} cy={f1(sy)} rx={13 * q} ry={6 * q} fill={V('glow')} /></g>
        {[[-3.2, 0.8, 0.9], [3.4, 0.6, 0.75], [0, 0, 1.2]].map(([dx, dy, m], i) => (
          <g key={i} class="flame" style={`animation-delay:${-i * 0.19}s`}>
            <path d={`M${f1(sx + (dx - 3.6 * m) * q)},${f1(sy + dy * q)} Q${f1(sx + (dx - 5 * m) * q)},${f1(sy + (dy - 6 * m) * q)} ${f1(sx + dx * q)},${f1(sy + (dy - 13 * m) * q)} Q${f1(sx + (dx + 5 * m) * q)},${f1(sy + (dy - 6 * m) * q)} ${f1(sx + (dx + 3.6 * m) * q)},${f1(sy + dy * q)} Z`} fill={V('flame')} />
            <path d={`M${f1(sx + (dx - 1.7 * m) * q)},${f1(sy + dy * q)} Q${f1(sx + (dx - 2.4 * m) * q)},${f1(sy + (dy - 3.4 * m) * q)} ${f1(sx + dx * q)},${f1(sy + (dy - 7.4 * m) * q)} Q${f1(sx + (dx + 2.4 * m) * q)},${f1(sy + (dy - 3.4 * m) * q)} ${f1(sx + (dx + 1.7 * m) * q)},${f1(sy + dy * q)} Z`} fill={V('glow')} />
          </g>))}
      </g>
    );
  };

  /** A tent: canvas walls under a pointed roof in a house's colour, with a dark doorway on the lit side. */
  const tent = (key: string | number, x: number, y: number, s: number, h: number, roof: string, o: { flag?: string; wall?: number } = {}) => {
    const wh = o.wall ?? h * 0.3, e = s * 0.05, ap: P3 = [x + s / 2, y + s / 2, wh + h];
    return (
      <g key={key}>
        {shadow('sh', x, y, s, s, wh + h * 0.6)}
        {box('w', x, y, s, s, wh, V('canvas'))}
        {spire('r', x - e, y - e, s + 2 * e, s + 2 * e, h, roof, wh)}
        {[0.25, 0.5, 0.75].map(t => line('a' + t, [ap, [x - e + (s + 2 * e) * t, y + s + e, wh]], { op: 0.22 }))}{[0.25, 0.5, 0.75].map(t => line('b' + t, [ap, [x + s + e, y - e + (s + 2 * e) * t, wh]], { op: 0.22 }))}
        {poly('d', [[x + s * 0.36, y + s, 0], [x + s * 0.5, y + s, wh * 1.5], [x + s * 0.64, y + s, 0]], V('door'))}
        {o.flag && flag('f', ap[0], ap[1], ap[2] - 1, 11, o.flag)}
      </g>
    );
  };

  /** A fir (`round` false) or a broad tree: three tones of leaf and the shade it throws, with no line around it. */
  const tree = (key: string | number, x: number, y: number, s: number, round = false, n = 0) => {
    s *= k;
    const [sx, sy] = pt(x, y), leaf = V(round ? 'leaf' : 'pine'), v = (hash(n, 3, 7) - 0.5) * 14;
    const lit = tone(leaf, 16 + v), mid = tone(leaf, v), dark = tone(leaf, -30 + v);
    return (
      <g key={key}>
        <ellipse class="shd" cx={f1(sx + 6.5 * s)} cy={f1(sy - 1.2 * s)} rx={8.5 * s} ry={3.3 * s} fill={V('shade')} opacity="0.2" />
        <path d={`M${f1(sx - 1.1 * s)},${f1(sy)} v${-6 * s} h${2.2 * s} v${6 * s} Z`} fill={tone(V('wood'), -18)} />
        {round
          ? <>
            <circle cx={f1(sx + 1.6 * s)} cy={f1(sy - 10.6 * s)} r={7.6 * s} fill={dark} />
            <circle cx={f1(sx - 1 * s)} cy={f1(sy - 12 * s)} r={6.5 * s} fill={mid} />
            <circle cx={f1(sx + 3.4 * s)} cy={f1(sy - 14.5 * s)} r={3.4 * s} fill={mid} />
            <circle cx={f1(sx - 2.8 * s)} cy={f1(sy - 14.2 * s)} r={3.9 * s} fill={lit} />
          </>
          : [0, 1, 2].map(i => { const b = sy - (3.5 + i * 6.2) * s, hw = (7.4 - i * 1.9) * s, top = b - (10.5 - i * 0.8) * s; return (
            <g key={i}>
              <path d={`M${f1(sx)},${f1(top)} L${f1(sx - hw)},${f1(b)} L${f1(sx)},${f1(b + hw * 0.34)} Z`} fill={i ? lit : mid} />
              <path d={`M${f1(sx)},${f1(top)} L${f1(sx + hw)},${f1(b)} L${f1(sx)},${f1(b + hw * 0.34)} Z`} fill={dark} />
            </g>); })}
      </g>
    );
  };

  /** One of the folk. `walk` sends them to and fro across so much ground; `bob` sets them working on the spot. */
  const man = (key: string | number, x: number, y: number, fill: string, o: { spear?: boolean; s?: number; walk?: [number, number]; bob?: boolean; n?: number; z?: number } = {}) => {
    const [sx, sy] = pt(x, y, o.z || 0), [gx, gy] = pt(x, y), s = (o.s || 1) * k, n = o.n || 0;
    let cls: string | undefined, st: string | undefined;
    if (o.walk) { const [ex, ey] = pt(x + o.walk[0], y + o.walk[1]); cls = 'walk'; st = `--dx:${f1(ex - sx)}px;--dy:${f1(ey - sy)}px;animation-duration:${9 + (n % 7) * 1.7}s;animation-delay:${-((n * 1.37) % 9)}s`; }
    else if (o.bob) { cls = 'bob'; st = `animation-delay:${-((n * 0.41) % 1.6)}s`; }
    return (
      <g key={key} class={cls} style={st}>
        {!o.z && <ellipse cx={f1(gx + 2.4 * s)} cy={f1(gy - 0.5)} rx={3.6 * s} ry={1.4 * s} fill={V('shade')} opacity="0.26" />}
        {o.spear && <path d={`M${f1(sx + 3.2 * s)},${f1(sy - 13 * s)} V${f1(sy - 0.5)}`} stroke={V('timber')} stroke-width={0.8 * s} />}
        <path d={`M${f1(sx - 2.7 * s)},${f1(sy - 0.4)} L${f1(sx - 2 * s)},${f1(sy - 6.4 * s)} Q${f1(sx)},${f1(sy - 8.4 * s)} ${f1(sx + 2 * s)},${f1(sy - 6.4 * s)} L${f1(sx + 2.7 * s)},${f1(sy - 0.4)} Z`} fill={fill} stroke={edge(fill)} stroke-width="0.5" stroke-linejoin="round" />
        <path d={`M${f1(sx)},${f1(sy - 0.4)} L${f1(sx)},${f1(sy - 7.4 * s)} Q${f1(sx + 1.2 * s)},${f1(sy - 7.6 * s)} ${f1(sx + 2 * s)},${f1(sy - 6.4 * s)} L${f1(sx + 2.7 * s)},${f1(sy - 0.4)} Z`} fill={V('shade')} opacity="0.2" />
        <circle cx={f1(sx)} cy={f1(sy - 9.4 * s)} r={2.1 * s} fill={V('skin')} stroke={tone(V('skin'), -30)} stroke-width="0.5" />
      </g>
    );
  };

  /** A patch of ground: a field, a yard, a square. */
  const patch = (key: string | number, x: number, y: number, w: number, d: number, fill: string, o: Stroke & { dash?: string } = {}) =>
    <polygon key={key} points={pts([[x, y, 0], [x + w, y, 0], [x + w, y + d, 0], [x, y + d, 0]])} fill={fill} stroke={o.stroke ?? (o.dash ? INK : edge(fill))} stroke-width={o.sw ?? 0.6} stroke-dasharray={o.dash} stroke-linejoin="round" opacity={o.op} class={o.cls} />;

  return { pt, world, pts, poly, line, shadow, box, spire, rock, fire, tent, door, win, gable, merlons, tower, flag, smoke, tree, man, patch };
}

/** The ground of a picture: grass that varies as painted ground does, with the sun on it from the upper left.
 *  `id` keeps its gradients apart from another picture's; the mist that `Mist` lays over the edges is centred here. */
export function Ground(p: { id: string; cx: number; cy: number; r: number; w: number; h: number; tall?: number }) {
  const { id, w, h } = p, deep = tone(V('grass'), -16);
  return (
    <g>
      <defs>
        <radialGradient id={`${id}-mist`} gradientUnits="userSpaceOnUse" cx="0" cy="0" r={p.r} gradientTransform={`translate(${p.cx} ${p.cy}) scale(1 ${p.tall ?? 1.06})`}><stop offset="0.6" stop-color={V('haze')} stop-opacity="0" /><stop offset="0.8" stop-color={V('haze')} stop-opacity="0.5" /><stop offset="0.93" stop-color={V('haze')} stop-opacity="0.92" /><stop offset="1" stop-color={V('haze')} stop-opacity="1" /></radialGradient>
        <radialGradient id={`${id}-sun`} gradientUnits="userSpaceOnUse" cx={p.cx - p.r * 0.2} cy={p.cy - p.r * 0.2} r={p.r * 0.9}><stop offset="0" stop-color={V('lit')} stop-opacity="0.3" /><stop offset="1" stop-color={V('lit')} stop-opacity="0" /></radialGradient>
        <radialGradient id={`${id}-pale`}><stop offset="0" stop-color={V('grass2')} stop-opacity="0.85" /><stop offset="1" stop-color={V('grass2')} stop-opacity="0" /></radialGradient>
        <radialGradient id={`${id}-deep`}><stop offset="0" stop-color={deep} stop-opacity="0.7" /><stop offset="1" stop-color={deep} stop-opacity="0" /></radialGradient>
        <pattern id={`${id}-stipple`} width="150" height="130" patternUnits="userSpaceOnUse" patternTransform="rotate(-8)">{Array.from({ length: 26 }, (_, i) => <ellipse key={i} cx={(hash(i, 1, 3) * 150).toFixed(0)} cy={(hash(i, 2, 3) * 130).toFixed(0)} rx={(3 + hash(i, 3, 3) * 9).toFixed(1)} ry={(1.2 + hash(i, 4, 3) * 2.6).toFixed(1)} fill={i % 3 ? tone(V('grass'), -14) : V('grass2')} opacity={(0.25 + hash(i, 5, 3) * 0.35).toFixed(2)} />)}</pattern>
      </defs>
      <rect x="-3000" y="-3000" width="7000" height="7000" fill={V('grass')} />
      {Array.from({ length: 34 }, (_, i) => { const x = -300 + hash(i, 1, 8) * (w + 600), y = -100 + hash(i, 2, 8) * (h + 200), r = 90 + hash(i, 3, 8) * 210; return <ellipse key={i} cx={x.toFixed(0)} cy={y.toFixed(0)} rx={r.toFixed(0)} ry={(r * 0.52).toFixed(0)} fill={`url(#${id}-${i % 2 ? 'pale' : 'deep'})`} />; })}
      <rect x="-3000" y="-3000" width="7000" height="7000" fill={`url(#${id}-stipple)`} opacity="0.5" />
      <rect x="-3000" y="-3000" width="7000" height="7000" fill={`url(#${id}-sun)`} />
      {Array.from({ length: 60 }, (_, i) => { const x = -200 + hash(i, 5, 8) * (w + 400), y = 20 + hash(i, 6, 8) * (h - 30); return <path key={'t' + i} d={`M${x.toFixed(0)},${y.toFixed(0)} l2,-5 l1.5,5 l2.500,-4`} fill="none" stroke={tone(V('grass'), -24)} stroke-width="0.9" opacity="0.4" />; })}
    </g>
  );
}
/** The far ground going into mist, as it does on the map, and birds crossing. Goes last in a picture that began with `Ground`. */
export function Mist(p: { id: string }) {
  return (
    <g pointer-events="none">
      <rect x="-3000" y="-3000" width="7000" height="7000" fill={`url(#${p.id}-mist)`} />
      <g class="birds">{[[0, 0], [16, 9], [-13, 12]].map(([x, y], i) => <path key={i} class="bird" style={`animation-delay:${-i * 0.17}s`} d={`M${x - 5},${y} q2.500,-3.500 5,0 q2.500,-3.500 5,0`} fill="none" stroke={INK} stroke-width="1.2" stroke-linecap="round" opacity="0.6" />)}</g>
    </g>
  );
}

/** Runs a picture's small motions (smoke, pennons, people walking, candle flames) at a few frames a second instead of
 *  sixty. A picture is one large drawing, and the browser paints all of it again for every frame in which anything in
 *  it moves, so a town that drifts at ten frames a second costs a third of what it did and looks the same. Put the
 *  returned ref on the picture, or on whatever holds several of them. */
export function useSlowMotion<T extends Element>(fps = 10) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof el.getAnimations !== 'function' || typeof CSSAnimation === 'undefined') return;
    const t0 = performance.now();
    const tick = () => {
      if (document.hidden) return;
      const t = performance.now() - t0;
      for (const a of el.getAnimations({ subtree: true })) { if (!(a instanceof CSSAnimation)) continue; if (a.playState !== 'paused') a.pause(); a.currentTime = t; }
    };
    tick();
    const id = window.setInterval(tick, 1000 / fps);
    return () => window.clearInterval(id);
  }, [fps]);
  return ref;
}
