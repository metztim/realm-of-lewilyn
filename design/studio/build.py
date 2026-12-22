"""A small builder's kit: blocks, roofs, towers and trees, each face carrying its own measure of width and height for the masonry."""
import bpy, numpy as np, math
from bl import *
def Rz(d): a = math.radians(d); c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.]])
def Rx(d): a = math.radians(d); c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def Ry(d): a = math.radians(d); c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
class Kit:
    """x east, y north (away from the light), z up. The picture is seen from the south-east, lit from the south-west."""
    def __init__(s, seed=0): s.g = {}; s.rng = np.random.default_rng(seed); s.T = [(np.eye(3), np.zeros(3))]
    def push(s, at=(0, 0, 0), R=None): r0, t0 = s.T[-1]; R = np.eye(3) if R is None else R; s.T.append((r0 @ R, r0 @ np.array(at, float) + t0)); return s
    def pop(s): s.T.pop()
    def face(s, mat, P, uv=None):
        P = np.asarray(P, float); r, t = s.T[-1]; Q = P @ r.T + t; g = s.g.setdefault(mat, [[], [], [], 0])
        if uv is None: a = P[1] - P[0]; la = np.linalg.norm(a) + 1e-9; n = np.cross(a, P[-1] - P[0]); n /= np.linalg.norm(n) + 1e-9; b = np.cross(n, a / la); uv = np.stack([(P - P[0]) @ a / la, (P - P[0]) @ b], 1) + s.rng.random(2) * 0
        g[0].append(Q); g[1].append(np.c_[uv, np.full(len(P), s.rng.random())]); g[2].append(list(range(g[3], g[3] + len(P)))); g[3] += len(P)
    def box(s, mat, c, size, R=None, taper=0., skip=''):
        """c is the middle of the foot."""
        w, d, h = size; x, y = w / 2, d / 2; q = 1 - taper; V = np.array([[-x, -y, 0], [x, -y, 0], [x, y, 0], [-x, y, 0], [-x*q, -y*q, h], [x*q, -y*q, h], [x*q, y*q, h], [-x*q, y*q, h]]); V = (V @ R.T if R is not None else V) + np.array(c, float); u0 = s.rng.random() * 7
        for k, f in dict(s=(0, 1, 5, 4), e=(1, 2, 6, 5), n=(2, 3, 7, 6), w=(3, 0, 4, 7), t=(4, 5, 6, 7), b=(3, 2, 1, 0)).items():
            if k in skip: continue
            L = {'s': w, 'n': w, 'e': d, 'w': d}.get(k)
            s.face(mat, V[list(f)], np.array([[0, 0], [L, 0], [L, h], [0, h]]) + [u0, c[2] if R is None else 0] if L else None)
    def beam(s, mat, a, b, w, h=None):
        a, b = np.array(a, float), np.array(b, float); h = h or w; t = b - a; L = np.linalg.norm(t); t /= L; up = np.array([0, 0, 1.]) if abs(t[2]) < .95 else np.array([0, 1., 0]); x = np.cross(t, up); x /= np.linalg.norm(x); y = np.cross(x, t); c = [a + x*i*w/2 + y*j*h/2 for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; e = [p + t * L for p in c]
        for i in range(4): j = (i + 1) % 4; s.face(mat, [c[i], c[j], e[j], e[i]][::-1])
        s.face(mat, c); s.face(mat, e[::-1])
    def cyl(s, mat, c, r, h, r1=None, n=36, top=None, a0=0, a1=360, cap=True):
        r1 = r if r1 is None else r1; t = np.radians(np.linspace(a0, a1, n + 1)); c = np.array(c, float); lo = c + np.stack([np.cos(t) * r, np.sin(t) * r, 0 * t], 1); hi = c + np.stack([np.cos(t) * r1, np.sin(t) * r1, 0 * t + h], 1); u = np.radians(a0) * r + (t - t[0]) * r
        for i in range(n): s.face(mat, [lo[i], lo[i+1], hi[i+1], hi[i]] if r1 > .01 else [lo[i], lo[i+1], hi[i]], [[u[i], c[2]], [u[i+1], c[2]], [u[i+1], c[2]+h], [u[i], c[2]+h]] if r1 > .01 else [[u[i], c[2]], [u[i+1], c[2]], [u[i], c[2]+h]])
        if cap and r1 > .01: s.face(top or mat, hi[:-1] if a1 - a0 >= 360 else hi)
    def finish(s, mats, name='k', smooth=()):
        out = []
        for k, (V, U, F, n) in s.g.items():
            o = mesh(f'{name}-{k}', np.concatenate(V), F, mats[k], smooth=k in smooth, attrs=dict(uvw=np.concatenate(U))); out.append(o)
        return out
    # ---- parts
    def merlons(s, mat, a, b, w=2.2, h=2.6, t=1.6, gap=2.0):
        a, b = np.array(a, float), np.array(b, float); L = np.linalg.norm(b - a); n = max(2, int(round(L / (w + gap)))); d = (b - a) / L; ang = math.degrees(math.atan2(d[1], d[0]))
        for i in range(n): p = a + d * (L * (i + .5) / n); s.box(mat, p, (w * (.92 + .16 * s.rng.random()), t, h * (.94 + .12 * s.rng.random())), Rz(ang))
    def roofslope(s, mat, a, b, c, d, rows, over=.35, th=.55, jit=.08, seg=1):
        """Courses laid from the eave a-b up to the ridge d-c, each lapping the one below."""
        a, b, c, d = (np.array(p, float) for p in (a, b, c, d)); n = np.cross(b - a, d - a); n /= np.linalg.norm(n)
        for i in range(rows):
            t0, t1 = i / rows, min(1.0, (i + 1 + over) / rows); lift = n * th
            for q in range(seg):
                e0, e1 = q / seg, (q + 1) / seg; P = lambda e, t: (a + (b - a) * e) * (1 - t) + (d + (c - d) * e) * t; j = lambda: 1 + s.rng.normal() * jit; w = lift * j(); p0, p1, p2, p3 = P(e0, t0), P(e1, t0), P(e1, t1), P(e0, t1); u = (b - a); L = np.linalg.norm(u); s.face(mat, [p0 + w, p1 + w, p2 + n * .05, p3 + n * .05], [[e0*L, i*3.], [e1*L, i*3.], [e1*L, i*3.+3], [e0*L, i*3.+3]]); s.face(mat, [p0, p1, p1 + w, p0 + w])
        for p, q in ((a, d), (b, c)): s.face(mat, [p, q, q + n * th, p + n * th] if p is b else [q, p, p + n * th, q + n * th])
    def window(s, x, z, w=1.7, h=2.4, shut=None, lit=True, side=1):
        """On the wall in the x-z plane at y = 0, facing south."""
        s.box('timber', (x, -.05, z - .25), (w + .7, .5, h + .6)); s.face('pane', [(x - w/2, -.34, z), (x + w/2, -.34, z), (x + w/2, -.34, z + h), (x - w/2, -.34, z + h)]); s.box('timber', (x, -.36, z), (.2, .12, h)); s.box('timber', (x, -.36, z + h * .52), (w, .12, .2)); s.box('stone', (x, -.35, z - .5), (w + 1, .9, .35))
        if shut: [s.box(shut, (x + i * (w / 2 + .62), -.38, z), (.95, .2, h)) for i in (-1, 1)]
    def doorway(s, x, w=2.6, h=4.6, mat='door', step=True, stone=False):
        s.box('stone' if stone else 'timber', (x, -.05, 0), (w + 1., .7, h + .6)); s.box(mat, (x, -.35, 0), (w, .24, h)); [s.box('iron', (x, -.5, h * q), (w * .9, .08, .22)) for q in (.25, .75)]
        if step: s.box('stone', (x, -1.1, 0), (w + 1.2, 1.7, .45))
    def house(s, w, d, h, rh, roof='tile', wall='plaster', frame=True, chimney=1, jetty=0., win=3, door=.5, shut='shutter', over=1.5, rows=None, base='stone', gablewin=True, porch=False):
        """A gabled house, its ridge along x, standing on its own middle."""
        x, y = w / 2, d / 2; h1 = h if not jetty else h * .52; s.box(base, (0, 0, 0), (w + .6, d + .6, 1.1)); s.box(wall if not jetty else ('plaster' if frame else wall), (0, 0, 0), (w, d, h1), skip='tb'); top = h
        if jetty: s.box(wall, (0, -jetty / 2, h1), (w + jetty, d + jetty, h - h1)); s.box('timber', (0, -jetty / 2, h1 - .3), (w + jetty + .3, d + jetty + .3, .6)); x += jetty / 2; yf, yb = -y - jetty, y; 
        else: yf, yb = -y, y
        ym = (yf + yb) / 2; hd = (yb - yf) / 2
        for sx in (-1, 1): s.face(wall, ([(x, yf, h), (x, yb, h), (x, ym, h + rh)] if sx > 0 else [(-x, yb, h), (-x, yf, h), (-x, ym, h + rh)]))
        if frame:
            bw = .62; zs = (0.9, h1) if not jetty else (h1, h); X0 = x if jetty else w / 2; F0 = yf if jetty else -y
            for z0, z1, X, Y0, Y1 in ([(1., h1, w/2, -y, y)] + ([(h1, h, x, yf, yb)] if jetty else [])):
                nb = max(2, int(round(2 * X / 5.4))); 
                for i in range(nb + 1): xx = -X + 2 * X * i / nb; s.beam('timber', (xx, Y0 - .06, z0), (xx, Y0 - .06, z1), bw)
                nd = max(2, int(round((Y1 - Y0) / 5.)))
                for i in range(nd + 1): yy = Y0 + (Y1 - Y0) * i / nd; s.beam('timber', (X + .06, yy, z0), (X + .06, yy, z1), bw)
                for z in (z0 + (z1 - z0) * .5, z1 - .1): s.beam('timber', (-X, Y0 - .08, z), (X, Y0 - .08, z), bw * .8); s.beam('timber', (X + .08, Y0, z), (X + .08, Y1, z), bw * .8)
                s.beam('timber', (-X, Y0 - .1, z0), (-X + 2 * X / nb, Y0 - .1, z0 + (z1 - z0) * .5), bw * .75); s.beam('timber', (X + .1, Y1, z0), (X + .1, Y1 - (Y1 - Y0) / nd, z0 + (z1 - z0) * .5), bw * .75)
            s.beam('timber', (x + .1, ym, h), (x + .1, ym, h + rh * .92), bw); s.beam('timber', (x + .1, yf + hd * .5, h), (x + .1, yf + hd * .5, h + rh * .48), bw * .8); s.beam('timber', (x + .1, yb - hd * .5, h), (x + .1, yb - hd * .5, h + rh * .48), bw * .8); s.beam('timber', (x + .1, yf + hd * .45, h + rh * .45), (x + .1, yb - hd * .45, h + rh * .45), bw * .8)
        ov = over; k = rh / hd; ez = h - ov * k; rows = rows or max(5, int(math.hypot(hd + ov, rh + ov * k) / 1.75)); jt = .1 if roof != 'thatch' else .25; th = {'thatch': 1.1, 'slate': .42}.get(roof, .55)
        s.roofslope(roof, (-x - ov, yf - ov, ez), (x + ov, yf - ov, ez), (x + ov, ym, h + rh), (-x - ov, ym, h + rh), rows, th=th, jit=jt, seg=3); s.roofslope(roof, (x + ov, yb + ov, ez), (-x - ov, yb + ov, ez), (-x - ov, ym, h + rh), (x + ov, ym, h + rh), rows, th=th, jit=jt, seg=3)
        s.beam(roof if roof != 'tile' else 'ridge', (-x - ov, ym, h + rh + .35), (x + ov, ym, h + rh + .35), .95 if roof != 'thatch' else 1.7, .7)
        for sy in (-1, 1): s.beam('timber', (x + ov - .1, ym + sy * (hd + ov), ez - .15), (x + ov - .1, ym, h + rh - .15), .4, .75)
        s.push((0, -y, 0)); s.doorway((door - .5) * w * .8) if door is not None else 0
        for i in range(win):
            u = (i + .5) / win - .5
            if door is not None and abs(u - (door - .5) * .8) < .75 / win: continue
            s.window(u * w * .92, h1 * .36 if h1 > 6 else h1 * .34, shut=shut, h=min(2.6, h1 * .34))
        s.pop()
        if jetty:
            s.push((0, yf, 0)); [s.window(((i + .5) / (win + 0) - .5) * 2 * x * .9, h1 + (h - h1) * .32, shut=shut, h=min(2.6, (h - h1) * .45)) for i in range(win)]; s.pop()
        s.push((x if jetty else w / 2, ym, 0), Rz(90)); [s.window(u, (h1 + (h - h1) * .32) if jetty else h * .38, shut=shut, h=2.2) for u in (-hd * .42, hd * .42)] if d > 11 else s.window(0, h * .36, shut=shut, h=2.2); s.window(0, h + rh * .2, 1.3, 1.7, None) if gablewin and rh > 6 else 0; s.pop()
        for i in range(chimney): cx = (x * .55 if i == 0 else -x * .6); s.box('stone', (cx, ym + hd * .28, h + rh * .3), (2.5, 2.3, rh * .7 + 3.6)); s.box('stone', (cx, ym + hd * .28, h + rh + 3.3), (3., 2.8, .7)); s.box('soot', (cx, ym + hd * .28, h + rh + 4.), (1.5, 1.3, .25))
        return (x * .55, ym + hd * .28, h + rh + 4.2)
    def tower(s, c, r, h, roof=None, rh=None, mat='ashlar', slits=True, flare=.9, windows=False, n=40):
        c = np.array(c, float); s.cyl(mat, c, r * 1.12, h * .1, r * 1.03, n); s.cyl(mat, c + [0, 0, h * .1], r * 1.03, h * .9, r, n); s.cyl('stone', c + [0, 0, h - 1.4], r + .1, 1.4, r + flare, n)
        if roof:
            s.cyl(mat, c + [0, 0, h], r + flare, 1.6, n=n); rh = rh or r * 2.4; rows = max(5, int(rh / 1.9)); R0 = r + flare + 1.1
            for i in range(rows): a0, a1 = 1 - i / rows, 1 - min(1, (i + 1.3) / rows); s.cyl(roof, c + [0, 0, h + 1.6 + rh * i / rows], R0 * a0 + .35, rh * 1.3 / rows, max(.02, R0 * a1 + .1), n, cap=False)
            s.cyl('iron', c + [0, 0, h + 1.6 + rh], .16, 3.0, .05, 8)
        else:
            s.cyl(mat, c + [0, 0, h], r + flare, 1.5, n=n, top='flag'); m = max(7, int(2 * math.pi * (r + flare) / 4.2))
            for i in range(m): a = 360 * i / m; s.box(mat, c + Rz(a) @ np.array([r + flare - .7, 0, h + 1.5]), (1.4, 2.2, 2.3), Rz(a))
        if slits: [s.box('soot', c + Rz(a) @ np.array([r * 1.0, 0, h * z]), (.5, .55, 2.8), Rz(a)) for a, z in ((-70, .6), (-20, .4), (-110, .35))]
        if windows: 
            for a, z in windows: s.push(c + Rz(a) @ np.array([r * 1.01, 0, 0]), Rz(a + 90)); s.window(0, h * z, 1.4, 2.6); s.pop()
    def flag(s, at, h, mat='banner', w=6., t=3.6):
        at = np.array(at, float); s.cyl('timber', at, .22, h, .16, 8); n = 14; u = np.linspace(0, 1, n + 1); f = lambda q, v: at + np.array([.82 * q * w, -.57 * q * w * .6 + math.sin(q * 6.5) * .55 * q, h - .3 - v * t * (1 - .12 * q) - q * q * .9])
        for i in range(n): a, b = u[i], u[i+1]; k = lambda q: 1 - (.5 * max(0, q - .72) / .28); s.face(mat, [f(a, 1), f(b, 1), f(b, .5), f(a, .5)] if b < .75 else [f(a, 1), f(b, 1), f(b, .5 + .5 * (b - .72) / .28 * .9), f(a, .5 + .5 * max(0, a - .72) / .28 * .9)]); s.face(mat, [f(a, .5), f(b, .5), f(b, 0), f(a, 0)] if b < .75 else [f(a, .5 - .5 * max(0, a - .72) / .28 * .9), f(b, .5 - .5 * (b - .72) / .28 * .9), f(b, 0), f(a, 0)])

# ---- materials; `snow` whitens whatever faces the sky
def mats(snow=0., banner=(.55, .55, .55)):
    def fin(m, col, rough=.9, nr=None, **k):
        if snow: g = m.n('NewGeometry'); sx = m.n('SeparateXYZ'); m.set(sx, 'Vector', g.outputs['Normal']); n = m.noise(.35, 3, .6, g.outputs['Position']); f = m.ramp(m.math('ADD', sx.outputs[2], m.math('MULTIPLY', m.math('SUBTRACT', n, .5), .7)), [(.42, (0, 0, 0)), (.62, (1, 1, 1))]); col = m.mix(m.math('MULTIPLY', f, snow), col, (.8, .83, .88))
        a = dict(Base_Color=col, Roughness=rough, Specular_IOR_Level=.25, **k); 
        if nr is not None: a['Normal'] = nr
        m.bsdf(**a); return m.m
    pos = lambda m: m.n('NewGeometry').outputs['Position']; T = lambda c, k: tuple(np.minimum(1, np.array(c) * k)); M = {}
    def rnd(m): sx = m.n('SeparateXYZ'); m.set(sx, 'Vector', m.attr('uvw', True)); return sx.outputs[2]
    def plain(name, c, var=.35, sc=.5, rough=.9, bump=.25, **k):
        m = N(name); p = pos(m); a = m.mix(m.ramp(m.noise(sc, 5, .65, p), [(.3, (0, 0, 0)), (.7, (1, 1, 1))]), T(c, 1 - var), T(c, 1 + var * .7)); a = m.mix(m.math('MULTIPLY', rnd(m), .5), a, T(c, 1 - var * .9)); M[name] = fin(m, a, rough, m.bump(m.noise(2.2, 4, .6, p), bump, .3), **k)
    def brick(name, c, w, h, var=.3, mort=.35, sc=1., bump=.6, off=.5):
        m = N(name); b = m.n('TexBrick', Scale=sc, Mortar_Size=.09, Mortar_Smooth=.5, Bias=-.1, Brick_Width=w, Row_Height=h); b.offset = off; m.set(b, 'Vector', m.attr('uvw', True)); m.set(b, 'Color1', T(c, 1 - var)); m.set(b, 'Color2', T(c, 1 + var * .6)); m.set(b, 'Mortar', T(c, mort)); p = pos(m); a = m.mix(m.math('MULTIPLY', m.noise(.22, 5, .65, p), .55), b.outputs['Color'], T(c, .62)); st = m.ramp(m.noise(.09, 4, .6, p), [(.5, (0, 0, 0)), (.75, (1, 1, 1))]); a = m.mix(m.math('MULTIPLY', st, .35), a, (.16, .17, .09)); h_ = m.math('ADD', m.math('MULTIPLY', b.outputs['Fac'], -1.), m.math('MULTIPLY', m.noise(1.8, 4, .6, p), .5)); M[name] = fin(m, a, .92, m.bump(h_, bump, .35))
    brick('ashlar', (.47, .42, .34), 2.6, 1.25); brick('stone', (.4, .36, .3), 1.7, .85, .35); brick('rubble', (.36, .32, .26), 1.5, .9, .4, .5)
    m = N('plaster'); p = pos(m); a = m.mix(m.noise(.3, 5, .65, p), (.56, .47, .33), (.72, .64, .49)); a = m.mix(m.ramp(m.noise(.16, 4, .6, p), [(.52, (0, 0, 0)), (.75, (1, 1, 1))]), a, (.42, .34, .23)); M['plaster'] = fin(m, a, .93, m.bump(m.noise(1.5, 4, .6, p), .25, .3))
    plain('ochre', (.6, .4, .18), .25, .3); plain('rose', (.55, .33, .23), .25, .3)
    for nm, c in (('tile', (.33, .135, .075)), ('slate', (.165, .18, .2)), ('shingle', (.23, .165, .11)), ('violet', (.17, .115, .2)), ('ridge', (.25, .1, .06)), ('copper', (.16, .3, .25))):
        m = N(nm); b = m.n('TexBrick', Scale=1., Mortar_Size=.05, Mortar_Smooth=.6, Brick_Width=1.25 if nm != 'shingle' else .9, Row_Height=3.); b.offset = .5; m.set(b, 'Vector', m.attr('uvw', True)); m.set(b, 'Color1', T(c, .62)); m.set(b, 'Color2', T(c, 1.35)); m.set(b, 'Mortar', T(c, .3)); p = pos(m); a = m.mix(m.math('MULTIPLY', rnd(m), .55), b.outputs['Color'], T(c, .55)); a = m.mix(m.math('MULTIPLY', m.ramp(m.noise(.2, 5, .65, p), [(.5, (0, 0, 0)), (.72, (1, 1, 1))]), .45), a, (.13, .14, .06)); M[nm] = fin(m, a, .8, m.bump(m.math('MULTIPLY', b.outputs['Fac'], -1.), .5, .2))
    m = N('thatch'); p = pos(m); w = m.n('Mapping'); m.set(w, 'Vector', m.attr('uvw', True)); w.inputs['Scale'].default_value = (3.2, .25, 1); a = m.mix(m.noise(1.6, 5, .7, w.outputs[0]), (.2, .145, .08), (.47, .37, .22)); a = m.mix(m.math('MULTIPLY', rnd(m), .5), a, (.24, .19, .115)); M['thatch'] = fin(m, a, .95, m.bump(m.noise(2.5, 5, .7, w.outputs[0]), .7, .5))
    plain('timber', (.13, .075, .04), .4, .8); plain('plank', (.3, .19, .1), .4, .6); plain('door', (.15, .08, .04), .3); plain('shutter', (.16, .23, .2), .3); plain('iron', (.07, .07, .075), .3, rough=.5); plain('soot', (.012, .01, .009), .2); plain('flag', (.36, .33, .28), .3); plain('soil', (.25, .17, .1), .35, .3); plain('canvas', (.66, .58, .44), .2); plain('red', (.34, .1, .07), .25); plain('blue', (.1, .17, .34), .25); plain('gold', (.7, .43, .09), .2, rough=.45); plain('green', (.12, .24, .12), .25); plain('hay', (.6, .43, .16), .3, .9); plain('rock', (.33, .31, .28), .4, .16, bump=.9); plain('water', (.06, .13, .15), .2, rough=.12, bump=.1); plain('white', (.7, .68, .62), .15)
    m = N('banner'); M['banner'] = fin(m, banner, .85); 
    m = N('pane'); b = m.bsdf(Base_Color=(.035, .04, .05), Roughness=.15, Specular_IOR_Level=.6); M['pane'] = m.m
    m = N('fire'); e = m.n('Emission', Color=(1, .42, .1), Strength=9); m.t.links.new(e.outputs[0], m.out.inputs[0]); M['fire'] = m.m
    for nm, c in (('leaf', (.17, .21, .06)), ('leaf2', (.27, .25, .075)), ('pine', (.08, .125, .065)), ('dead', (.2, .16, .12)), ('heath', (.22, .12, .16)), ('bush', (.115, .13, .05))):
        m = N(nm); oi = m.n('ObjectInfo').outputs['Random']; p = pos(m); a = m.mix(oi, T(c, .65), T(c, 1.5)); a = m.mix(m.noise(.55, 4, .7, p), a, T(c, .45)); a = m.mix(m.math('MULTIPLY', m.math('GREATER_THAN', oi, .8), .5), a, T((c[0] * 1.9, c[1] * 1.1, c[2]), 1.1)); M[nm] = fin(m, a, .95, m.bump(m.noise(1.6, 5, .75, p), .9, .7), Sheen_Weight=.15)
    return M

def blob(r, sub=3, amp=.28, f=1.6, seed=0, squash=(1, 1, 1)):
    import bmesh; bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.); V = np.array([v.co[:] for v in bm.verts]); F = [[v.index for v in q.verts] for q in bm.faces]; bm.free(); from mathutils import noise; o = np.array([seed * 7.3, seed * 3.1, seed * 1.7]); d = np.array([noise.fractal(Vector(v * f + o), 1., 2.2, 5) for v in V]); return V * (1 + amp * d)[:, None] * r * np.array(squash), F
def leaf(p, d, s):
    r = LEAVES; e = r.normal(size=3); e -= d * (e @ d) * .55; e /= np.linalg.norm(e); g = np.cross(d + r.normal(size=3) * .45, e); g /= np.linalg.norm(g); return [p - e * s, p + g * s * .6, p + e * s, p - g * s * .6]
LEAVES = np.random.default_rng(1)
def tree_mesh(kind, seed, M, H=20.):
    """One tree, standing at the origin."""
    r = np.random.default_rng(seed); V, F, mi = [], [], []; n = 0
    def add(v, f, m): nonlocal n; V.append(v); F.extend([[a + n for a in q] for q in f]); mi.extend([m] * len(f)); n += len(v)
    k = Kit(seed)
    if kind == 'pine':
        # boughs in whorls, longest at the foot, each drooping and ragged
        L = []; tr = H * .3; z = .1
        while z < .97:
            R = H * .23 * (1 - z) ** .85 + H * .012; nb = max(5, int(15 * (1 - z) + 4)); a0 = r.random() * 6
            for j in range(nb):
                a = a0 + j * 2 * math.pi / nb + r.normal() * .12; RR = R * (.78 + .4 * r.random()); o = np.array([math.cos(a), math.sin(a), 0]); q = np.array([-math.sin(a), math.cos(a), 0])
                for t in np.arange(.12, 1.01, .11):
                    c = o * RR * t + [0, 0, H * z + RR * (.32 - .62 * t * t)]; g = RR * (.34 * (1.1 - t)) + H * .012
                    for sd in (-1, 1): L.append([c - o * g * .3, c + q * sd * g + o * g * .35 - [0, 0, g * .35], c + o * g * 1.1 - [0, 0, g * .3], c + [0, 0, g * .12]])
            z += .046
        L = np.array(L).reshape(-1, 3); add(L, [[4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 3] for i in range(len(L) // 4)], 1); v, f = blob(1., 2, .1, 1, 1); add(np.stack([v[:, 0] * H * .12 * (1 - v[:, 2]) / 1.4, v[:, 1] * H * .12 * (1 - v[:, 2]) / 1.4, H * (.5 + .4 * v[:, 2])], 1), f, 1)
    elif kind == 'dead':
        tr = H * .5
        def br(p, d, L, w, dep):
            q = p + d * L; a = r.normal(size=3); x = np.cross(d, a); x /= np.linalg.norm(x); y = np.cross(d, x); c = np.arange(5) * 2 * np.pi / 5; v = np.r_[p + (np.cos(c)[:, None] * x + np.sin(c)[:, None] * y) * w, q + (np.cos(c)[:, None] * x + np.sin(c)[:, None] * y) * w * .6]; add(v, [[i, (i + 1) % 5, 5 + (i + 1) % 5, 5 + i] for i in range(5)], 0)
            if dep: [br(q, (lambda e: e / np.linalg.norm(e))(d + r.normal(size=3) * .55 + [0, 0, .15]), L * .68, w * .6, dep - 1) for _ in range(3)]
        br(np.zeros(3), np.array([0, 0, 1.]), H * .36, H * .035, 4)
    else:
        # a crown of clumps, each one ragged with leaves, dark within and pale where the light falls
        bush = kind in ('bush', 'heath'); tr = H * .3; cz, rx, rz = (H * .3, H * .42, H * .3) if bush else (H * .62, H * .36, H * .37); m = 9 if bush else 24; C = []
        for i in range(m): u = 1 - 2 * (i + .5) / m; a = i * 2.39996 + r.random() * .6; q = math.sqrt(1 - u * u) * (.75 + .3 * r.random()); C.append((np.array([math.cos(a) * q * rx * .72, math.sin(a) * q * rx * .72, cz + u * rz * .72]), H * (.11 + .055 * r.random()) * (1.3 if bush else 1)))
        C.append((np.array([0, 0, cz]), rx * .72))
        for i, (c, R) in enumerate(C): v, f = blob(R * .9, 2, .4, 2.2, seed * 11 + i, (1, 1, .85)); add(v + c, f, 1)
        L = []; w = H * (.019 if not bush else .036)
        for c, R in C[:-1]:
            for _ in range(210 if not bush else 90): d = r.normal(size=3); d[2] = abs(d[2]) * (1 if r.random() < .75 else -1); d /= np.linalg.norm(d); L.append(leaf(c + d * R * (.86 + .3 * r.random()) * [1, 1, .85], d, w * (.7 + .8 * r.random())))
        L = np.array(L).reshape(-1, 3); add(L, [[4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 3] for i in range(len(L) // 4)], 1)
    if kind not in ('dead', 'bush', 'heath'): c = np.arange(7) * 2 * np.pi / 7; w = H * .028; v = np.r_[np.stack([np.cos(c) * w * 1.4, np.sin(c) * w * 1.4, 0 * c], 1), np.stack([np.cos(c) * w, np.sin(c) * w, 0 * c + tr * 1.3], 1)]; add(v, [[i, (i + 1) % 7, 7 + (i + 1) % 7, 7 + i] for i in range(7)], 0)
    me = bpy.data.meshes.new(kind); me.from_pydata([tuple(x) for x in np.concatenate(V)], [], F); me.materials.append(M['timber']); me.materials.append(M[{'pine': 'pine', 'oak': 'leaf', 'elm': 'leaf2', 'bush': 'bush', 'heath': 'heath', 'dead': 'dead'}[kind]]); me.polygons.foreach_set('material_index', mi); me.polygons.foreach_set('use_smooth', [True] * len(F)); me.update(); return me
def plant(me, x, y, z=0., s=1., rot=0.): o = bpy.data.objects.new('t', me); o.location = (x, y, z); o.scale = (s, s, s * (1 if s else 1)); o.rotation_euler = (0, 0, rot); return link(o)

EL = math.radians(30)
def isocam(cx, cy, W, H, ppu):
    """Straight-on isometric camera: W x H pixels, `ppu` pixels for a step of ground across the picture (the game's k). The world's origin lands at (cx, cy)."""
    s = bpy.context.scene; s.render.resolution_x, s.render.resolution_y = int(W), int(H); q = ppu * math.sqrt(2); c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = max(W, H) / q; c.clip_end = 6000; o = link(bpy.data.objects.new('c', c)); d = np.array([math.cos(EL) / math.sqrt(2), -math.cos(EL) / math.sqrt(2), math.sin(EL)]); o.rotation_euler = Vector(-d).to_track_quat('-Z', 'Y').to_euler(); c.shift_x = -(cx - W / 2) / max(W, H); c.shift_y = (cy - H / 2) / max(W, H); o.location = d * 2500; s.camera = o; return o
def sun(snow=0.):
    l = light('SUN', (-1.0, -.62, 1.02), (0, 0, 0), 4.4 if not snow else 3.4, math.radians(1.6), (1., .84, .62) if not snow else (1., .88, .74)); world((.42, .55, .78) if not snow else (.55, .63, .78), .62 if not snow else .7); return l
def catcher(size=600): o = mesh('ground', [[-size, -size, 0], [size, -size, 0], [size, size, 0], [-size, size, 0]], [[0, 1, 2, 3]]); o.is_shadow_catcher = True; return o
