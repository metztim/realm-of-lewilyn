import { useEffect, useRef, useState } from 'preact/hooks';
import {
  FACTIONS, LOCKIND, TERRAIN, charsIn, fmt, forceKind, forceStr, friendly, hostile, maxMP, moveCost, ownForces, soldiers, trimPath,
  type Force, type Game, type Position, type Seen,
} from '../engine';
import { Btn, Pill, useUI, walk, sponsorForce, type UI } from './ctx';

const INK = '#2c2620';
const hash = (x: number, y: number, k: number) => { let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; h ^= h >>> 16; return ((h >>> 0) % 10000) / 10000; };
const facColor = (g: Game, pos: number) => FACTIONS[g.pos[pos]?.faction ?? 0]?.color || '#8a8577';

interface View { s: number; ox: number; oy: number }

function glyphs(c: CanvasRenderingContext2D, t: string, x: number, y: number, px: number, py: number, s: number) {
  const n = t === 'deep' ? 5 : t === 'forest' ? 3 : t === 'mountain' ? 2 : t === 'hills' ? 2 : 3;
  for (let k = 0; k < n; k++) {
    const gx = px + s * (0.18 + hash(x, y, k) * 0.64), gy = py + s * (0.22 + hash(x, y, k + 9) * 0.6), u = s * 0.11;
    c.beginPath();
    if (t === 'forest' || t === 'deep') {
      c.fillStyle = t === 'deep' ? '#557a52' : '#7d9c66';
      c.moveTo(gx, gy - u * 1.5); c.lineTo(gx + u, gy + u * 0.6); c.lineTo(gx - u, gy + u * 0.6); c.closePath(); c.fill();
    } else if (t === 'mountain') {
      c.fillStyle = '#978b7f'; c.moveTo(gx, gy - u * 2); c.lineTo(gx + u * 1.9, gy + u); c.lineTo(gx - u * 1.9, gy + u); c.closePath(); c.fill();
      c.beginPath(); c.fillStyle = '#efe9df'; c.moveTo(gx, gy - u * 2); c.lineTo(gx + u * 0.6, gy - u); c.lineTo(gx - u * 0.6, gy - u); c.closePath(); c.fill();
    } else if (t === 'hills') {
      c.strokeStyle = '#a08c60'; c.lineWidth = Math.max(1, s * 0.04); c.arc(gx, gy + u * 0.5, u * 1.4, Math.PI, 0); c.stroke();
    } else if (t === 'swamp') {
      c.strokeStyle = '#75917f'; c.lineWidth = 1; c.moveTo(gx - u, gy); c.lineTo(gx + u, gy); c.moveTo(gx - u * 0.5, gy + u * 0.6); c.lineTo(gx + u * 0.5, gy + u * 0.6); c.stroke();
    } else if (t === 'moor') {
      c.strokeStyle = '#9da283'; c.lineWidth = 1; c.moveTo(gx - u * 0.6, gy); c.lineTo(gx, gy - u * 0.8); c.lineTo(gx + u * 0.6, gy); c.stroke();
    } else if (t === 'waste') {
      c.fillStyle = '#ac9d8c'; c.arc(gx, gy, Math.max(0.8, s * 0.025), 0, 7); c.fill();
    } else if (t === 'water') {
      c.strokeStyle = '#8fb2c4'; c.lineWidth = 1; c.arc(gx, gy, u, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
    } else if (t === 'plains' && k === 0) {
      c.strokeStyle = '#b9bd84'; c.lineWidth = 1; c.moveTo(gx - u * 0.5, gy); c.lineTo(gx - u * 0.2, gy - u * 0.7); c.moveTo(gx + u * 0.2, gy); c.lineTo(gx + u * 0.5, gy - u * 0.7); c.stroke();
    }
  }
}

function drawHolding(c: CanvasRenderingContext2D, kind: string, seat: boolean, color: string, cx: number, cy: number, s: number, mine: boolean) {
  const u = s * (kind === 'city' ? 0.3 : kind === 'town' || kind === 'castle' ? 0.25 : 0.2);
  c.lineWidth = Math.max(1, s * 0.045); c.strokeStyle = INK; c.fillStyle = color; c.lineJoin = 'round';
  c.beginPath();
  if (kind === 'hamlet' || kind === 'village') {
    const d = kind === 'village' ? u * 0.55 : 0;
    for (const dx of kind === 'village' ? [-d, d] : [0]) {
      c.moveTo(cx + dx - u * 0.55, cy + u * 0.7); c.lineTo(cx + dx - u * 0.55, cy - u * 0.05); c.lineTo(cx + dx, cy - u * 0.75); c.lineTo(cx + dx + u * 0.55, cy - u * 0.05); c.lineTo(cx + dx + u * 0.55, cy + u * 0.7); c.closePath();
    }
  } else {
    const w = u * (kind === 'castle' ? 0.8 : 1.15), top = cy - u * (kind === 'castle' ? 1.05 : 0.6), n = kind === 'city' ? 4 : 3, cw = (w * 2) / (n * 2 - 1);
    c.moveTo(cx - w, cy + u * 0.75); c.lineTo(cx - w, top);
    for (let i = 0; i < n; i++) { const x0 = cx - w + i * 2 * cw; c.lineTo(x0 + cw, top); if (i < n - 1) { c.lineTo(x0 + cw, top + u * 0.3); c.lineTo(x0 + 2 * cw, top + u * 0.3); c.lineTo(x0 + 2 * cw, top); } }
    c.lineTo(cx + w, cy + u * 0.75); c.closePath();
  }
  c.fill(); c.stroke();
  if (mine) { c.beginPath(); c.strokeStyle = '#fffaf0'; c.lineWidth = Math.max(1.5, s * 0.05); c.arc(cx, cy, s * 0.42, 0, 7); c.stroke(); c.beginPath(); c.strokeStyle = INK; c.lineWidth = 1; c.arc(cx, cy, s * 0.42 + 1.5, 0, 7); c.stroke(); }
  if (seat) {
    const sx = cx + s * 0.3, sy = cy - s * 0.3, r = s * 0.13;
    c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr); } c.closePath();
    c.fillStyle = '#e2b23a'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1; c.stroke();
  }
}
function drawLair(c: CanvasRenderingContext2D, ruin: boolean, cx: number, cy: number, s: number) {
  const u = s * 0.2; c.strokeStyle = INK; c.lineWidth = Math.max(1, s * 0.04);
  if (ruin) { c.fillStyle = '#d9d2c3'; for (const dx of [-u * 0.8, 0, u * 0.8]) { const h = u * (dx === 0 ? 1.4 : 0.9); c.beginPath(); c.rect(cx + dx - u * 0.2, cy + u * 0.7 - h, u * 0.4, h); c.fill(); c.stroke(); } }
  else { c.fillStyle = '#4a4038'; c.beginPath(); c.arc(cx, cy + u * 0.5, u, Math.PI, 0); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#16120f'; c.beginPath(); c.arc(cx, cy + u * 0.5, u * 0.5, Math.PI, 0); c.closePath(); c.fill(); }
}
function drawBanner(c: CanvasRenderingContext2D, color: string, bx: number, by: number, s: number, mine: boolean, party: boolean) {
  const u = s * 0.17;
  c.lineWidth = Math.max(1, s * 0.045); c.strokeStyle = INK;
  if (mine) { c.beginPath(); c.fillStyle = '#fffaf0'; c.arc(bx + u * 0.5, by, u * 1.45, 0, 7); c.fill(); c.stroke(); }
  c.beginPath(); c.moveTo(bx - u * 0.4, by + u); c.lineTo(bx - u * 0.4, by - u); c.stroke();
  c.beginPath(); c.fillStyle = color;
  if (party) { c.moveTo(bx - u * 0.4, by - u); c.lineTo(bx + u * 1.3, by - u * 0.4); c.lineTo(bx - u * 0.4, by + u * 0.2); }
  else { c.rect(bx - u * 0.4, by - u, u * 1.6, u * 1.15); }
  c.closePath(); c.fill(); c.stroke();
}

function draw(c: CanvasRenderingContext2D, W: number, H: number, v: View, ui: UI, hover: [number, number] | null) {
  const { g, P } = ui, s = v.s;
  c.fillStyle = '#cfc4aa'; c.fillRect(0, 0, W, H);
  const x0 = Math.max(0, Math.floor(v.ox / s)), x1 = Math.min(g.w - 1, Math.floor((v.ox + W) / s));
  const y0 = Math.max(0, Math.floor(v.oy / s)), y1 = Math.min(g.h - 1, Math.floor((v.oy + H) / s));
  const vis = P.vis;
  const known = (x: number, y: number) => x >= 0 && y >= 0 && x < g.w && y < g.h && !!P.explored[y * g.w + x];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = Math.round(x * s - v.ox), py = Math.round(y * s - v.oy), i = y * g.w + x, p = g.map[i];
    if (!P.explored[i]) {
      c.fillStyle = (x + y) % 2 ? '#d5cbb2' : '#d3c9af'; c.fillRect(px, py, s + 1, s + 1);
      continue;
    }
    c.fillStyle = TERRAIN[p.t].color; c.fillRect(px, py, s + 1, s + 1);
    if (s >= 16) glyphs(c, p.t, x, y, px, py, s);
  }
  // rivers and roads
  for (const pass of ['river', 'road'] as const) {
    c.beginPath();
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!known(x, y)) continue;
      const p = g.map[y * g.w + x]; if (!p[pass]) continue;
      const cx = x * s - v.ox + s / 2, cy = y * s - v.oy + s / 2;
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1], [-1, 0], [0, -1], [-1, -1], [1, -1]]) {
        const nx = x + dx, ny = y + dy; if (!known(nx, ny)) continue;
        const q = g.map[ny * g.w + nx], same = !!q[pass], sea = pass === 'river' && q.t === 'water';
        if (!same && !sea) continue;
        if (same && (dy < 0 || (dy === 0 && dx < 0))) continue;
        if (dx && dy && (g.map[y * g.w + nx][pass] || g.map[ny * g.w + x][pass])) continue;
        if (sea && dx && dy) continue;
        c.moveTo(cx, cy); c.lineTo(cx + dx * s * (sea ? 0.5 : 1), cy + dy * s * (sea ? 0.5 : 1));
      }
    }
    if (pass === 'river') { c.strokeStyle = '#7fa9c2'; c.lineWidth = Math.max(1.5, s * 0.11); c.lineCap = 'round'; c.setLineDash([]); }
    else { c.strokeStyle = '#8a6a45'; c.lineWidth = Math.max(1, s * 0.06); c.setLineDash([s * 0.12, s * 0.1]); }
    c.stroke(); c.setLineDash([]);
  }
  // coast, fog, grid
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * g.w + x; if (!P.explored[i]) continue;
    const px = Math.round(x * s - v.ox), py = Math.round(y * s - v.oy), p = g.map[i];
    if (p.t !== 'water') {
      c.strokeStyle = '#6f8fa0'; c.lineWidth = Math.max(1, s * 0.05); c.beginPath();
      if (known(x + 1, y) && g.map[i + 1].t === 'water') { c.moveTo(px + s, py); c.lineTo(px + s, py + s); }
      if (known(x - 1, y) && g.map[i - 1].t === 'water') { c.moveTo(px, py); c.lineTo(px, py + s); }
      if (known(x, y + 1) && g.map[i + g.w].t === 'water') { c.moveTo(px, py + s); c.lineTo(px + s, py + s); }
      if (known(x, y - 1) && g.map[i - g.w].t === 'water') { c.moveTo(px, py); c.lineTo(px + s, py); }
      c.stroke();
    }
    if (vis && !vis[i]) { c.fillStyle = 'rgba(70,58,44,0.2)'; c.fillRect(px, py, s + 1, s + 1); }
    if (s >= 22) { c.strokeStyle = 'rgba(60,48,36,0.09)'; c.lineWidth = 1; c.strokeRect(px + 0.5, py + 0.5, s, s); }
  }
  // sites and banners
  const labels: { t: string; x: number; y: number; bold: boolean }[] = [];
  const banners = new Map<number, { color: string; mine: boolean; party: boolean; stale: boolean }[]>();
  const site = (x: number, y: number, kind: string, type: string, seat: boolean, pos: number, name: string, mine: boolean, stale: boolean, ruin: boolean) => {
    if (x < x0 || x > x1 || y < y0 || y > y1) return;
    const cx = x * s - v.ox + s / 2, cy = y * s - v.oy + s / 2;
    c.globalAlpha = stale ? 0.62 : 1;
    if (type === 'lair') drawLair(c, ruin, cx, cy, s); else drawHolding(c, kind, seat, facColor(g, pos), cx, cy, s, mine);
    c.globalAlpha = 1;
    if (type !== 'lair' && s >= 26) labels.push({ t: name, x: cx, y: cy + s * 0.5, bold: mine || seat });
  };
  const banner = (x: number, y: number, pos: number, mine: boolean, party: boolean, stale: boolean) => {
    const k = y * g.w + x; if (!banners.has(k)) banners.set(k, []); banners.get(k)!.push({ color: facColor(g, pos), mine, party, stale });
  };
  for (const f of ownForces(g, P.id)) {
    if (f.type === 'location') site(f.x, f.y, f.loc!.kind, 'location', f.loc!.seat, f.pos, f.name, true, false, false);
    else if (f.type === 'field') banner(f.x, f.y, f.pos, true, soldiers(f) === 0, false);
  }
  for (const [id, sn] of Object.entries(P.seen) as [string, Seen][]) {
    const f = g.forces[+id], stale = sn.turn < g.turn - 1;
    if (sn.type === 'field') banner(sn.x, sn.y, sn.pos, false, sn.kind === 'Party', stale);
    else site(sn.x, sn.y, f?.loc?.kind || sn.kind.toLowerCase(), sn.type, !!f?.loc?.seat, sn.pos, sn.name, false, stale, !!f?.lair?.ruin);
  }
  for (const [k, list] of banners) {
    const x = k % g.w, y = Math.floor(k / g.w); if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    list.sort((a, b) => +a.mine - +b.mine);
    list.slice(-3).forEach((b, i) => { c.globalAlpha = b.stale ? 0.6 : 1; drawBanner(c, b.color, x * s - v.ox + s * 0.72 - i * s * 0.2, y * s - v.oy + s * 0.26 + i * s * 0.1, s, b.mine, b.party); c.globalAlpha = 1; });
  }
  c.textAlign = 'center'; c.textBaseline = 'top';
  for (const l of labels) {
    c.font = `${l.bold ? '600 ' : ''}${Math.round(Math.min(13, s * 0.36))}px "Iowan Old Style", Palatino, Georgia, serif`;
    c.lineWidth = 3; c.strokeStyle = 'rgba(244,238,224,0.9)'; c.strokeText(l.t, l.x, l.y - 2); c.fillStyle = INK; c.fillText(l.t, l.x, l.y - 2);
  }
  // route being written
  const d = ui.draft, df = d && d.code === 'V1' ? sponsorForce(g, d.who) : undefined;
  const routes: { f: Force; path: string; mode: string; live: boolean }[] = [];
  for (const o of P.orders) if (o.code === 'V1' && g.forces[o.who] && o.uid !== ui.editing) routes.push({ f: g.forces[o.who], path: String(o.p.path || ''), mode: o.p.mode, live: false });
  if (df && d!.p.path) routes.push({ f: df, path: String(d!.p.path), mode: d!.p.mode, live: true });
  for (const r of routes) {
    const reach = trimPath(g, r.f, r.path, r.mode === 'forced' ? 1.3 : r.mode === 'stealth' ? 0.7 : 1).length, pts = walk(r.f, r.path);
    let px = r.f.x * s - v.ox + s / 2, py = r.f.y * s - v.oy + s / 2;
    pts.forEach(([x, y], i) => {
      const nx = x * s - v.ox + s / 2, ny = y * s - v.oy + s / 2;
      c.beginPath(); c.moveTo(px, py); c.lineTo(nx, ny);
      c.strokeStyle = r.live ? '#8c2f23' : 'rgba(140,47,35,0.55)'; c.lineWidth = Math.max(2, s * 0.08); c.setLineDash(i < reach ? [] : [s * 0.14, s * 0.14]); c.stroke(); c.setLineDash([]);
      if (i === reach - 1 || i === pts.length - 1) { c.beginPath(); c.fillStyle = i === reach - 1 ? '#8c2f23' : '#fffaf0'; c.arc(nx, ny, s * 0.11, 0, 7); c.fill(); c.strokeStyle = '#8c2f23'; c.lineWidth = 1.5; c.stroke(); }
      px = nx; py = ny;
    });
  }
  const ring = (x: number, y: number, color: string, w: number) => { c.strokeStyle = color; c.lineWidth = w; c.strokeRect(Math.round(x * s - v.ox) + w / 2, Math.round(y * s - v.oy) + w / 2, s - w, s - w); };
  if (hover) ring(hover[0], hover[1], 'rgba(44,38,32,0.45)', 1);
  if (ui.sel) { ring(ui.sel[0], ui.sel[1], '#fffaf0', 4); ring(ui.sel[0], ui.sel[1], INK, 2); }
  const spot = d && Object.values(d.p).find(x => Array.isArray(x) && x.length === 2);
  if (spot) ring(spot[0], spot[1], '#8c2f23', 3);
}

export function MapView(p: { onCell: (x: number, y: number, shift: boolean) => void }) {
  const ui = useUI();
  const { g, P } = ui;
  const wrap = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ s: 34, ox: 0, oy: 0 });
  const size = useRef({ w: 800, h: 600 });
  const [, bump] = useState(0);
  const [hover, setHover] = useState<[number, number] | null>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number; moved: boolean } | null>(null);

  const clampView = () => {
    const v = view.current, { w, h } = size.current, m = v.s * 2;
    v.ox = Math.max(-m, Math.min(g.w * v.s - w + m, v.ox)); v.oy = Math.max(-m, Math.min(g.h * v.s - h + m, v.oy));
    if (g.w * v.s + 2 * m < w) v.ox = (g.w * v.s - w) / 2;
    if (g.h * v.s + 2 * m < h) v.oy = (g.h * v.s - h) / 2;
  };
  const centerOn = (x: number, y: number) => { const v = view.current; v.ox = (x + 0.5) * v.s - size.current.w / 2; v.oy = (y + 0.5) * v.s - size.current.h / 2; clampView(); bump(n => n + 1); };

  useEffect(() => {
    const el = wrap.current!;
    const ro = new ResizeObserver(() => { size.current = { w: el.clientWidth, h: el.clientHeight }; clampView(); bump(n => n + 1); });
    ro.observe(el);
    size.current = { w: el.clientWidth, h: el.clientHeight };
    const home = g.forces[P.home] || ownForces(g, P.id)[0];
    if (home) centerOn(home.x, home.y);
    return () => ro.disconnect();
  }, [g.name]);
  useEffect(() => { if (ui.center) centerOn(ui.center.x, ui.center.y); }, [ui.center?.n]);

  useEffect(() => {
    const cv = canvas.current!, dpr = window.devicePixelRatio || 1, { w, h } = size.current;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const c = cv.getContext('2d')!; c.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(c, w, h, view.current, ui, hover);
  });

  const cellAt = (e: MouseEvent): [number, number] | null => {
    const r = canvas.current!.getBoundingClientRect(), v = view.current;
    const x = Math.floor((e.clientX - r.left + v.ox) / v.s), y = Math.floor((e.clientY - r.top + v.oy) / v.s);
    return x >= 0 && y >= 0 && x < g.w && y < g.h ? [x, y] : null;
  };
  const zoom = (f: number, mx = size.current.w / 2, my = size.current.h / 2) => {
    const v = view.current, ns = Math.max(12, Math.min(72, v.s * f)), wx = (mx + v.ox) / v.s, wy = (my + v.oy) / v.s;
    v.s = ns; v.ox = wx * ns - mx; v.oy = wy * ns - my; clampView(); bump(n => n + 1);
  };

  return (
    <div class={`map ${ui.pick ? 'picking' : ''}`} ref={wrap}>
      <canvas ref={canvas}
        onMouseDown={e => { drag.current = { x: e.clientX, y: e.clientY, ox: view.current.ox, oy: view.current.oy, moved: false }; }}
        onMouseMove={e => {
          const d = drag.current;
          if (d && (e.buttons & 1)) {
            if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 4) d.moved = true;
            if (d.moved) { view.current.ox = d.ox - (e.clientX - d.x); view.current.oy = d.oy - (e.clientY - d.y); clampView(); bump(n => n + 1); }
          } else { const c = cellAt(e); if (c?.[0] !== hover?.[0] || c?.[1] !== hover?.[1]) setHover(c); }
        }}
        onMouseUp={e => { const d = drag.current; drag.current = null; if (d && !d.moved) { const c = cellAt(e); if (c) p.onCell(c[0], c[1], e.shiftKey); } }}
        onMouseLeave={() => { drag.current = null; setHover(null); }}
        onWheel={e => { e.preventDefault(); const r = canvas.current!.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top); }}
      />
      <div class="map-tools">
        <Btn small onClick={() => zoom(1.25)} title="Zoom in">+</Btn>
        <Btn small onClick={() => zoom(0.8)} title="Zoom out">−</Btn>
        <Btn small onClick={() => { const h = g.forces[P.home] || ownForces(g, P.id)[0]; if (h) ui.select(h.x, h.y, true); }} title="Go to your home">Home</Btn>
      </div>
      {hover && <div class="map-hover">{hover[0]},{hover[1]}{P.explored[hover[1] * g.w + hover[0]] ? ` · ${TERRAIN[g.map[hover[1] * g.w + hover[0]].t].name}` : ' · unmapped'}</div>}
      {ui.pick && <div class="map-banner">{ui.pick.type === 'path' ? 'Click the province the force should march to. Shift-click adds a further leg.' : 'Click the province.'} <Btn small onClick={() => ui.setPick(null)}>Done</Btn></div>}
      <ProvinceCard />
    </div>
  );
}

function ProvinceCard() {
  const ui = useUI();
  const { g, P, sel } = ui;
  if (!sel) return null;
  const [x, y] = sel, i = y * g.w + x, p = g.map[i];
  if (!P.explored[i]) return <div class="prov"><h3>{x},{y}</h3><p class="muted">No one of your house has mapped this province.</p></div>;
  const mine = ownForces(g, P.id).filter(f => f.x === x && f.y === y);
  const seen = (Object.entries(P.seen) as [string, Seen][]).filter(([, s]) => s.x === x && s.y === y);
  const T = TERRAIN[p.t];
  const from = mine[0] ? null : ownForces(g, P.id).find(f => f.type === 'field' && Math.max(Math.abs(f.x - x), Math.abs(f.y - y)) === 1);
  return (
    <div class="prov">
      <h3>{x},{y} · {T.name}{p.river ? ', river' : ''}{p.road ? ', road' : ''}</h3>
      <p class="muted">{p.t === 'water' ? 'No force can cross open water.' : `Costs ${T.cost} movement points to enter${T.def ? `; defenders gain ${T.def}%` : ''}.`}{from ? ` From ${from.name}: ${Math.round(moveCost(g, from.x, from.y, x, y) * 10) / 10}.` : ''}{P.vis && !P.vis[i] ? ' Out of sight this month.' : ''}</p>
      {mine.map(f => <OwnRow key={f.id} f={f} />)}
      {seen.map(([id, s]) => <SeenRow key={id} id={+id} s={s} g={g} P={P} />)}
      {!mine.length && !seen.length && <p class="muted">Nothing is known to be here.</p>}
    </div>
  );
}

function OwnRow(p: { f: Force }) {
  const ui = useUI(), { g } = ui, f = p.f, cs = charsIn(g, f.id);
  return (
    <div class="prov-row">
      <div>
        <b>{f.name}</b> <span class="muted">F{f.id} · {forceKind(f)}{f.loc ? ` · ${fmt(f.loc.pop)} people · walls ${f.loc.walls}` : ''}</span>
        <div class="muted">{soldiers(f) ? `${fmt(soldiers(f))} soldiers, strength ${fmt(forceStr(g, f))}` : 'No soldiers'}{f.type === 'field' ? ` · ${maxMP(g, f)} movement points` : ''}</div>
        {cs.length > 0 && <div class="chips">{cs.map(c => <a key={c.id} href="#" class="chip" onClick={e => { e.preventDefault(); ui.compose(c.id); }} title={`Write an order for ${c.name}`}>{c.name}</a>)}</div>}
      </div>
      <Btn small onClick={() => ui.compose(f.id)}>Orders</Btn>
    </div>
  );
}
function SeenRow(p: { id: number; s: Seen; g: Game; P: Position }) {
  const { s, g, P, id } = p, f = g.forces[id], ally = friendly(g, P.id, s.pos), foe = hostile(g, P.id, s.pos);
  const age = g.turn - s.turn;
  return (
    <div class="prov-row">
      <div>
        <b>{s.name}</b> <span class="muted">F{id} · {s.type === 'location' && f?.loc ? LOCKIND[f.loc.kind].name : s.kind}{f?.loc?.seat ? ' · Seat' : ''}</span>{' '}
        {s.type !== 'lair' && <Pill tone={ally ? 'good' : foe ? 'bad' : ''}>{ally ? 'Ally' : foe ? 'Hostile' : s.pos === 0 ? 'Free' : 'At peace'}</Pill>}
        <div class="muted">{s.type !== 'lair' ? `${g.pos[s.pos].name} · ` : ''}{s.size ? `${s.detail ? '' : 'about '}${fmt(s.size)} ${s.type === 'lair' ? 'creatures' : 'soldiers'}` : s.type === 'lair' ? 'numbers unknown' : 'no soldiers seen'}{age > 1 ? ` · seen ${age - 1} month${age === 2 ? '' : 's'} ago` : ''}</div>
        {s.detail && <div class="muted small">{s.detail}</div>}
      </div>
    </div>
  );
}
