"""Far places as a traveller tells of them, the rooms a role is played in, and the great view of the title page.
sights.py OUTDIR name... | all      (SPP, THREADS, SIZE=.5 for a quick look, AGAIN=1)

Every sight is a function that builds the place and says where the light, the air and the eye are.
The sky, the mist, smoke, rain and birds are laid in afterwards by hand, from the distance of every point."""
import sys, os, time, math
from build import *; import cv2, brush
from troop import Fig, man, horse, quad, spear, sword, heater, more
from scenes import tent, cloth, arch
from bpy_extras.object_utils import world_to_camera_view
S = {}
def sight(name, w=1200, h=800, **o): return lambda f: S.__setitem__(name, (f, w, h, o)) or f
C = lambda *c: np.array(c, np.float32)
st = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
mx = lambda a, b, t: a * (1 - t) + b * t
def fbm(n, cells, seed, oct=5):
    r = np.random.default_rng(seed); o = np.zeros((n, n), np.float32); a, t = 1., 0
    for i in range(oct): c = min(n, int(cells * 2 ** i) + 3); o += a * cv2.resize(r.random((c, c)).astype(np.float32), (n, n), interpolation=cv2.INTER_CUBIC); t += a; a *= .55
    return o / t

# ---- ground, and things that stand on it
def flames(M):
    m = N('fire'); p = m.n('NewGeometry').outputs['Position']; e = m.n('Emission', Strength=3.); m.set(e, 'Color', m.ramp(m.noise(.35, 4, .7, p), [(.34, (.75, .07, .01)), (.5, (1., .24, .03)), (.66, (1., .55, .12))])); m.t.links.new(e.outputs[0], m.out.inputs[0]); M['fire'] = m.m
def hull(q, L, W, H, mat='plank', rise=9., n=22, m=10):
    """A ship's side: planks bent from stem to stern, open above."""
    def P(i, j): t = i / n * 2 - 1; w = W * (1 - abs(t) ** 2.6) ** .7 + .3; a = j / m * math.pi; return (t * L, -math.cos(a) * w, H * (1 - math.sin(a) ** .8) - H * .45 + rise * abs(t) ** 2.8)
    for i in range(n):
        for j in range(m): q.face(mat if j % 3 else 'timber', [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]); q.face('timber', [P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j)])
def crags(M, n=3):
    """Standing rocks, each of its own shape."""
    o = []
    for i in range(n): v, f = blob(1., 4, .5, 1.3, i + 2); v = v * np.array([.34, .3, 1.]) * (1.25 - .55 * np.clip(v[:, 2:], -1, 1.2)); o.append(proto(lambda: mesh('crag', v, f, M['rock'], smooth=False)))
    return o
def soil(name, a, b, c, snow=0., wet=0., sc=.05):
    m = N(name); p = m.n('NewGeometry').outputs['Position']; q = m.mix(m.noise(sc, 6, .7, p), a, b); q = m.mix(m.ramp(m.noise(sc * 2.3, 5, .7, p), [(.52, (0, 0, 0)), (.68, (1, 1, 1))]), q, c); g = m.n('SeparateXYZ'); m.set(g, 'Vector', m.n('NewGeometry').outputs['Normal'])
    steep = m.ramp(m.math('ADD', g.outputs[2], m.math('MULTIPLY', m.math('SUBTRACT', m.noise(sc * 3, 5, .7, p), .5), .4)), [(.62, (1, 1, 1)), (.82, (0, 0, 0))]); q = m.mix(steep, q, (.2, .185, .165))
    if snow: z = m.n('SeparateXYZ'); m.set(z, 'Vector', p); f = m.math('MULTIPLY', m.ramp(m.math('ADD', g.outputs[2], m.math('MULTIPLY', m.math('SUBTRACT', m.noise(sc * 1.6, 6, .7, p), .5), .55)), [(.5, (0, 0, 0)), (.66, (1, 1, 1))]), 1. if snow == 1 else m.ramp(m.math('MULTIPLY', z.outputs[2], 1 / snow / 2), [(.42, (0, 0, 0)), (.62, (1, 1, 1))])); q = m.mix(f, q, (.78, .82, .88))
    m.bsdf(Base_Color=q, Roughness=.96 - .6 * wet, Specular_IOR_Level=.12 + .4 * wet, Normal=m.bump(m.noise(1.4, 5, .75, p), .6, .9)); return m.m
def ground(f, x0, x1, y0, y1, mat, n=240):
    X, Y = np.meshgrid(np.linspace(x0, x1, n), np.linspace(0, 1, n) ** 1.7 * (y1 - y0) + y0, indexing='ij'); Z = f(X, Y); return mesh('ground', np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1), [[i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1, i * n + j + 1] for i in range(n - 1) for j in range(n - 1)], mat)
def wavy(seed, amp, size, oct=4):
    """Rolling ground: a height for any point, the same one every time."""
    r = np.random.default_rng(seed); w = [(r.normal(size=2) * 2 ** i / size, r.random() * 6.3, .5 ** i) for i in range(oct) for _ in range(4)]
    return lambda X, Y: amp * sum(a * np.sin(X * d[0] + Y * d[1] + p) for d, p, a in w) / 4
def water(z, x0, x1, y0, y1, col=(.03, .05, .06), rough=.12, wave=.5):
    m = N('sea'); p = m.n('NewGeometry').outputs['Position']; mp = m.n('Mapping'); m.set(mp, 'Vector', p); mp.inputs['Scale'].default_value = (.35, 1., 1.); m.bsdf(Base_Color=col, Roughness=rough, Specular_IOR_Level=.6, Normal=m.bump(m.noise(.28, 5, .6, mp.outputs[0]), wave, 1.6)); return mesh('sea', [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [[0, 1, 2, 3]], m.m)
def track(w, f, y0, y1, wd, mat, n=260):
    """A beaten way over the ground, `w` telling where it lies."""
    r = np.random.default_rng(5); V = []; e = lambda s: brush.sm(r.normal(size=(1, n)).astype(np.float32), 4)[0] * 1.3
    L, R = e(0), e(1); Y = np.linspace(y0, y1, n)
    for i, y in enumerate(Y):
        x = float(w(y)); d = (float(w(y + 1)) - x); q = 1 / math.hypot(1, d)
        for j in range(7): t = (j / 6 - .5) * 2; o = t * wd / 2 + (L[i] if t < 0 else R[i]) * abs(t) * wd * .2; a, b = x + o * q, y - o * d * q; V.append((a, b, float(f(a, b)) + .22 - .5 * abs(t) ** 6 - .16 * math.exp(-((abs(t) - .5) / .16) ** 2)))
    return mesh('track', V, [[i * 7 + j, i * 7 + j + 1, (i + 1) * 7 + j + 1, (i + 1) * 7 + j] for i in range(n - 1) for j in range(6)], mat)
def proto(fn):
    """Builds a thing once, so that it can stand in many places."""
    b = set(bpy.data.objects); fn(); c = bpy.data.collections.new('p')
    for o in set(bpy.data.objects) - b: [u.objects.unlink(o) for u in list(o.users_collection)]; c.objects.link(o)
    return c
def put(c, x, y, z=0., s=1., rot=0.): e = bpy.data.objects.new('i', None); e.instance_type = 'COLLECTION'; e.instance_collection = c; e.location = (x, y, z); e.scale = (s,) * 3 if np.isscalar(s) else s; e.rotation_euler = (0, 0, rot); return link(e)
def kit(M, fn, seed=1):
    def f(): k = Kit(seed); fn(k); k.finish(M)
    return proto(f)
def figure(M, fn, rot=0.): return proto(lambda: (more(M), fn(Fig(M, Rz(rot)))))
def houses(M): return [kit(M, lambda k, a=a: k.house(*a[0], **a[1]), i) for i, a in enumerate((((17, 11, 8, 8.5), {}), ((13, 10, 9, 8), dict(roof='slate', wall='ochre', win=2)), ((20, 12, 13, 9), dict(jetty=1.4)), ((15, 11, 7, 9), dict(roof='thatch', chimney=1)), ((12, 10, 14, 8), dict(roof='tile', wall='rose', win=2, jetty=1.))))]
def trees(M, *kinds): return [tree_mesh(k, 3 + i * 5, M, h) for i, (k, h) in enumerate(kinds)]
def wood(T, f, n, box, r, s=(.8, 1.3), keep=None):
    x0, x1, y0, y1 = box; c = 0
    for _ in range(n * 6):
        if c >= n: break
        x, y = r.uniform(x0, x1), r.uniform(y0, y1)
        if keep and not keep(x, y): continue
        plant(T[r.integers(len(T))], x, y, float(f(x, y)) - .6, r.uniform(*s), r.random() * 6.3); c += 1
def fire(k, c, r=1.4, n=9, h=4., seed=0): q = np.random.default_rng(abs(int(seed)) + 1); c = np.array(c, float); [k.cyl('fire', c + [q.normal() * r * .5, q.normal() * r * .5, 0], r * (.35 + .3 * q.random()), h * (.45 + .75 * q.random()), .03, 8) for _ in range(n)]
def glow(c, p, col=(1., .46, .15), r=1.): return light('POINT', tuple(c), (0, 0, 0), p, r, col)
def townhill(k, M, f, cx, cy, R, r, n=70, wall=14, towers=9, keep=True, flags=False, gate=True):
    """A walled town on its hill."""
    H = houses(M); done = []
    for _ in range(n * 30):
        if len(done) >= n: break
        a, u = r.random() * 6.3, r.random() ** .5 * .86; x, y = cx + math.cos(a) * R * u, cy + math.sin(a) * R * u
        if (keep and u < .3) or any((x - p) ** 2 + (y - q) ** 2 < 210 for p, q in done): continue
        done.append((x, y)); put(H[r.integers(len(H))], x, y, float(f(x, y)) - .4, .95 + .3 * r.random(), round(r.random() * 8) * math.pi / 4 + r.normal() * .1)
    t = np.linspace(0, 2 * math.pi, towers + 1) - math.pi / 2 + math.pi / towers
    for a, b in zip(t[:-1], t[1:]):
        p, q = (np.array([cx + math.cos(v) * R, cy + math.sin(v) * R]) for v in (a, b)); L = np.linalg.norm(q - p); m = max(3, int(L / 9)); ang = math.degrees(math.atan2(*(q - p)[::-1]))
        for i in range(m): c = p + (q - p) * (i + .5) / m; z = float(f(*c)); k.box('ashlar', (c[0], c[1], z - 6), (L / m + .4, 3.4, wall + 6), Rz(ang)); k.box('ashlar', (c[0], c[1], z + wall), (L / m * .5, 1.4, 2.2), Rz(ang))
        z = float(f(*p)); k.tower((p[0], p[1], z - 6), 6.2, wall + 13, 'slate' if r.random() < .75 else None, 14, n=22, slits=False); flags and k.flag((p[0], p[1], z + wall + 23), 8, w=9., t=5.)
    if keep:
        z = float(f(cx, cy)); [k.tower((cx + x, cy + y, z - 4), w, h, 'slate', w * 2.6, n=22) for x, y, w, h in ((-13, -9, 6.5, 40), (13, -9, 6.5, 46), (-13, 12, 6.5, 48), (13, 12, 8, 62))]; k.box('ashlar', (cx, cy, z - 4), (25, 21, 32)); k.box('slate', (cx, cy, z + 28), (25, 21, 9), taper=.6); flags and k.flag((cx + 13, cy + 12, z + 84), 12, w=14., t=8.)
def range_(M, mat, y, xs, hs, r, seed, w=1., z=0.):
    """A chain of mountains across the view."""
    from mathutils import noise as mn
    n = 150; X, Y = np.meshgrid(np.linspace(xs[0], xs[1], n), np.linspace(-1, 1, 46), indexing='ij'); Z = np.zeros_like(X); r = np.random.default_rng(seed); P = [(r.uniform(*xs), r.uniform(.45, 1.) * hs, r.uniform(.05, .13) * (xs[1] - xs[0])) for _ in range(9)]
    for i in range(n):
        for j in range(46):
            x, v = X[i, j], Y[i, j]; h = max(q * max(0, 1 - abs(x - c) / d) ** 1.15 for c, q, d in P); rid = mn.ridged_multi_fractal(Vector((x * 5 / hs, v * 2.2, seed)), .9, 2.1, 6, 1., 2.) * .3; Z[i, j] = (h * (.72 + .5 * rid) + hs * .12 * rid) * max(0, 1 - abs(v)) ** .8
    return mesh('range', np.stack([X.ravel(), (y + Y * hs * .9 * w).ravel(), z + Z.ravel()], 1), [[i * 46 + j, (i + 1) * 46 + j, (i + 1) * 46 + j + 1, i * 46 + j + 1] for i in range(n - 1) for j in range(45)], mat)

# ---- what is laid in by hand
def clouds(W, H, hy, seed, sc=1.):
    """How thick the cloud is at every point of the picture, drawn out towards the horizon."""
    n = fbm(1024, 7, seed, 6); y, x = np.mgrid[:H, :W].astype(np.float32); e = np.maximum((hy * H - y) / H, 0) + .055; d = 1 / e; return cv2.remap(n, np.mod((x / W - .5) * d * 210 * sc + 300, 1023).astype(np.float32), np.mod(d * 62 * sc + 90, 1023).astype(np.float32), cv2.INTER_LINEAR)
def sky(W, H, hy, stops, seed=1, cl=None, cover=(.5, .7), k=.8, sun=None, stars=0, sc=1.):
    y = np.arange(H, dtype=np.float32) / H; z = np.clip((hy - y) / hy, 0, 1); p = [s[0] for s in stops]; im = np.stack([np.interp(z, p, [s[1][c] for s in stops]) for c in range(3)], 1).astype(np.float32)[:, None].repeat(W, 1); r = np.random.default_rng(seed)
    if stars:
        for _ in range(stars): x_, y_ = r.random() * W, r.random() ** 1.3 * hy * H * .95; cv2.circle(im, (int(x_), int(y_)), 1 if r.random() < .94 else 2, [float(v) for v in C(.95, .88, .8) * (.25 + .6 * r.random() ** 2)], -1)
        im = brush.sm(im, .7)
    if sun: x, y_, rad, col, spread, pw = sun; yy, xx = np.mgrid[:H, :W].astype(np.float32); d = np.hypot(xx - x * W, (yy - y_ * H)) / H; im += C(*col) * (np.exp(-(d / spread) ** 1.1) * pw)[..., None]; im = mx(im, C(*col) * 1.06, st(rad, rad * .9, d)[..., None]) if rad else im
    if cl is not None: c = clouds(W, H, hy, seed, sc); a = st(cover[0], cover[1], c) * st(.02, .2, z)[:, None]; lit = np.clip((c - brush.sm(c, 14)) * 6 + .5, 0, 1); im = mx(im, C(*cl[0]) * (1 - lit[..., None]) + C(*cl[1]) * lit[..., None], (a * k)[..., None])
    return np.clip(im, 0, 1.2)
def plume(im, x, y, h, w, col, seed=0, lean=.35, k=.85, glow=None, n=170):
    """Smoke going up from a point of the picture, thick below and torn above."""
    H, W = im.shape[:2]; q = .5; A = np.zeros((int(H * q), int(W * q)), np.float32); G = np.zeros_like(A)
    # laid down puff by puff, each a soft disc
    r = np.random.default_rng(seed); px = 0.
    for i in range(n):
        t = i / n; px += r.normal() * .02; cx = (x + (lean * t ** 1.4 + px * .3 + r.normal() * .02 * (1 + 3 * t)) * h) * W * q; cy = (y - t * h + r.normal() * .008) * H * q; R = max(2., (w * (.25 + 1.4 * t) * (.6 + .7 * r.random())) * W * q); X0, Y0, X1, Y1 = max(0, int(cx - R * 2)), max(0, int(cy - R * 2)), min(A.shape[1], int(cx + R * 2) + 1), min(A.shape[0], int(cy + R * 2) + 1)
        if X1 <= X0 or Y1 <= Y0: continue
        yy, xx = np.mgrid[Y0:Y1, X0:X1].astype(np.float32); d = ((xx - cx) ** 2 + (yy - cy) ** 2) / (R * R); a = np.exp(-d * 1.6) * (.36 * (1 - t) ** .7 + .05); A[Y0:Y1, X0:X1] = 1 - (1 - A[Y0:Y1, X0:X1]) * (1 - a); G[Y0:Y1, X0:X1] = np.maximum(G[Y0:Y1, X0:X1], a * (1 - t) ** 5)
    nz = cv2.resize(fbm(512, 14, seed + 5, 5), (A.shape[1], A.shape[0])); A = np.clip(A * (.45 + 1.1 * nz), 0, 1); lit = cv2.resize(np.clip((nz - brush.sm(nz, 9)) * 5 + .5, 0, 1), (W, H)); A, G = cv2.resize(A, (W, H)), cv2.resize(G, (W, H)); c = C(*col) * (.7 + .6 * lit[..., None])
    if glow is not None: c = c + C(*glow) * (G * 2.2)[..., None]
    return mx(im, c, (A * k)[..., None])
def bloom(im, th=.82, k=.5):
    b = np.clip(im - th, 0, 1); q = cv2.resize(b, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA); g = sum(cv2.resize(brush.sm(q, s), (im.shape[1], im.shape[0])) * w for s, w in ((2, .9), (7, .8), (20, .7))); return im + g * k * 3
def burn(im, hot, K):
    """Flames: straw yellow at the heart, orange at the rim, licking a little beyond their shape."""
    if hot.max() < .05: return im
    H, W = hot.shape; n = cv2.resize(fbm(512, 40, 3, 4), (W, H)); yy, xx = np.mgrid[:H, :W].astype(np.float32); h = cv2.remap(hot, xx + (n - .5) * 26 * K, yy + (n[:, ::-1] - .5) * 20 * K + 3 * K, cv2.INTER_LINEAR); h = np.maximum(brush.sm(h, 1.2 * K), hot * .7); core = np.clip(brush.sm(hot, 5 * K) * 1.25 - .3 + (n - .5) * .7, 0, 1)
    c = mx(C(.03, .26, .98), C(.36, .78, 1.), st(.05, .7, core)[..., None]); g = cv2.resize(sum(brush.sm(cv2.resize(hot, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA), s * K) * w for s, w in ((3, .5), (10, .45), (28, .5))), (W, H)); return mx(im, c, np.clip(h * 1.15, 0, 1)[..., None]) + C(.05, .26, .8) * (g * .75)[..., None]
def birds(im, pts, col=(.05, .05, .06), seed=0):
    r = np.random.default_rng(seed); H, W = im.shape[:2]
    for x, y, s in pts: a = r.uniform(.15, .8); p = np.array([(-1, -a), (-.45, -.55 * a - .12), (0, 0), (.45, -.55 * a - .12), (1, -a * r.uniform(.7, 1.2))]) * s * W + [x * W, y * H]; cv2.polylines(im, [(p * 8).astype(np.int32)], False, col, max(1, int(s * W * .16)), cv2.LINE_AA, 3)
    return im
def flock(cx, cy, w, h, n, s, seed): r = np.random.default_rng(seed); return [(cx + r.normal() * w, cy + r.normal() * h, s * r.uniform(.6, 1.4)) for _ in range(n)]
def rain(im, n, seed, k=.25, L=.05, lean=.18, col=(.7, .76, .85)):
    H, W = im.shape[:2]; r = np.random.default_rng(seed); o = np.zeros((H, W), np.float32)
    for _ in range(n): x, y, l = r.random() * W, r.random() * H, L * H * r.uniform(.5, 1.4); cv2.line(o, (int(x), int(y)), (int(x - l * lean), int(y + l)), float(r.uniform(.25, 1)), 1, cv2.LINE_AA)
    return mx(im, C(*col), (o * k)[..., None])
def rays(im, x, y, a0, a1, col, k, seed=3, n=11):
    H, W = im.shape[:2]; yy, xx = np.mgrid[:H, :W].astype(np.float32); a = np.degrees(np.arctan2(yy - y * H, xx - x * W)); d = np.hypot(xx - x * W, yy - y * H) / H; r = np.random.default_rng(seed); q = np.interp(a, np.linspace(a0, a1, n), np.r_[0, .45 + .55 * r.random(n - 2), 0], left=0, right=0).astype(np.float32); return im + C(*col) * (brush.sm(q, 5) * np.exp(-d * 1.1) * k)[..., None]
def golden(x):
    """Clean yellow turns to gold, so that a flame is still fire when the picture is dimmed behind somebody. White stays white."""
    b, g, r = x[..., 0], x[..., 1], x[..., 2]; o = x.copy(); o[..., 1] = g - np.maximum(0, g - r * (.8 + .2 * b / np.maximum(r, 1e-3))) * st(.72, .92, r); return o
def grade(im, g=.8, sat=1.15, con=.25, tint=None, vig=.35):
    x = np.clip(im, 0, 1) ** g; l = (x @ C(.11, .59, .3))[..., None]; x = np.clip(l + (x - l) * sat, 0, 1); x += (x * x * (3 - 2 * x) - x) * con; H, W = x.shape[:2]; yy, xx = np.mgrid[:H, :W].astype(np.float32); d = np.hypot((xx / W - .5) * 1.1, yy / H - .5); x *= (1 - vig * st(.35, .85, d))[..., None]
    return golden(np.clip(x if tint is None else x * C(*tint), 0, 1))
bgr = lambda c: tuple(c[::-1])

# ---------------------------------------------------------------- the sights
@sight('burning')
def _(k, M, r):
    f0 = wavy(2, 5, 120); f = lambda X, Y: f0(X, Y) * .5 + 62 * np.exp(-(((X - 25) / 190) ** 2 + ((Y - 420) / 150) ** 2)) - 4; ground(f, -700, 700, -20, 1300, soil('g', (.05, .055, .04), (.09, .085, .05), (.1, .075, .05)))
    townhill(k, M, f, 25, 420, 92, r, 80, 13, 10); T = trees(M, ('oak', 27), ('dead', 24), ('pine', 36)); wood(T, f, 130, (-420, 440, 60, 380), r, keep=lambda x, y: (x - 25) ** 2 + (y - 420) ** 2 > 118 ** 2 and abs(x + 34 - (y + 6) * .14) > 34 + y * .2)
    for x, y, s in ((-22, 372, 1.5), (62, 378, 1.7), (30, 430, 2.3), (-34, 440, 1.6), (84, 436, 1.5), (8, 352, 1.1)): z = float(f(x, y)); fire(k, (x, y, z + 8), 6 * s, 11, 24 * s, int(x)); glow((x, y - 8, z + 26), 240000 * s * s, r=9)
    w = lambda y: -30 + .16 * (y + 6) + 9 * math.sin(y * .02); track(w, f, -14, 320, 13, soil('t', (.12, .09, .06), (.16, .12, .08), (.09, .07, .05), sc=.16)); more(M); up = [((-2.6, 0, 13.2), (-3.4, -.4, 10.6), (-1.6, -2.4, 10.8)), ((2.6, 0, 13.2), (3.4, -.4, 10.6), (1.6, -2.4, 10.8))]
    P_ = [figure(M, lambda F, h=h, c=c: (man(F, 'brown', False, h, up, coat=c, cloak=c), F.ball((0, 2.6, 11), (2.4, 1.8, 2.8), 'wool'))) for h, c in (('hood', 'brown'), ('cap', 'wool'), ('hood', 'black'), ('hood', 'moss'))]; [put(P_[i % 4], float(w(y)) + o, y, float(f(w(y) + o, y)), s, a) for i, (y, o, s, a) in enumerate(((52, 3, 1.05, .2), (60, -4, 1., -.1), (63, -1, .62, .1), (84, 2, 1., .1), (92, -3, 1., 0), (118, 1, 1., .2), (126, -4, .7, 0), (150, 2, 1., .1), (176, -2, 1., 0), (182, 3, 1., .1), (220, 0, 1., 0), (232, 4, 1., 0)))]; glow((float(w(66)) + 5, 60, 12), 2600, (1., .55, .22), .5); fire(k, (float(w(84)) + 5, 84, float(f(w(84) + 5, 84)) + 19), .5, 5, 2.6, 2); glow((float(w(84)) + 5, 82, 24), 5200, r=.6)
    light('SUN', (-.6, .8, .5), (0, 0, 0), .5, .05, (.55, .68, 1.)); world((.18, .24, .42), .36); camera((-34, -6, 13), (16, 420, 58), 50)
    P = [(a, float(f(*a)) + 12) for a in ((-22, 372), (62, 378), (30, 430))]
    def after(im, pt, sm):
        for i, ((x, y), z) in enumerate(P): u, v = pt((x, y, z)); im = plume(im, u, v, .62, .05 + .015 * i, bgr((.09, .075, .08)), i + 3, .42, .9, bgr((.95, .33, .08)))
        return birds(im, flock(.32, .28, .12, .06, 16, .008, 2), bgr((.02, .02, .03)))
    return dict(hy=.6, sky=dict(stops=[(0, bgr((.42, .17, .09))), (.18, bgr((.2, .1, .11))), (.6, bgr((.06, .07, .13))), (1, bgr((.03, .04, .08)))], seed=4, cl=(bgr((.05, .05, .08)), bgr((.24, .12, .1))), stars=160), fog=(560, bgr((.23, .11, .1)), .75), after=after, grade=dict(g=.72, sat=1.2, con=.3))

def soldiers(M):
    more(M); a = [((-2.6, 0, 13.2), (-3.7, -.6, 11.2), (-2.7, -3., 10.6)), ((2.6, 0, 13.2), (3.9, -.4, 11.2), (3.4, -2.3, 12.4))]
    return [figure(M, lambda F, h=h, c=c: (man(F, 'black', True, h, a, cloak=c, legs='brown'), spear(F, (3.3, -2.5, .2), (3.1, -2.2, 25)))) for h, c in (('kettle', 'brown'), ('nasal', 'rust'), ('hood', 'black'))]
def column(P, C_, f, r, rows, files=4, gap=11., w=8., s=1.):
    """Files of men along a road, seen going away."""
    P = np.array(P, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    for i in range(rows):
        q = i * gap; x, y = np.interp(q, d, P[:, 0]), np.interp(q, d, P[:, 1]); x1, y1 = np.interp(q + 2, d, P[:, 0]), np.interp(q + 2, d, P[:, 1]); a = math.atan2(y1 - y, x1 - x)
        for j in range(files): o = (j - (files - 1) / 2) * w; X, Y = x - math.sin(a) * o + r.normal() * .9, y + math.cos(a) * o + r.normal() * .9; put(C_[r.integers(len(C_))], X, Y, float(f(X, Y)) - .2, s * r.uniform(.94, 1.06), a + math.pi / 2 + r.normal() * .08)
@sight('host')
def _(k, M, r):
    f0 = wavy(5, 9, 190); f = lambda X, Y: f0(X, Y) * st(10, 90, np.abs(X - np.interp(Y, (0, 90, 240, 420, 700), (2, 10, -34, 40, 10)))) + 16 * st(300, 800, Y); ground(f, -800, 800, -20, 1500, soil('g', (.16, .15, .07), (.23, .2, .1), (.17, .13, .08)))
    P = [(4, 30), (10, 90), (-6, 160), (-34, 240), (-10, 330), (40, 420), (30, 560), (10, 720)]; column(P, soldiers(M), f, r, 60)
    ban = kit(M, lambda q: (q.beam('timber', (0, 0, 0), (0, 0, 40), .6), q.push((0, 0, 0)), cloth(q, 'red', .4, 11, 39, 20, 0, 3, fold=.5), q.pop())); [put(ban, x, y, float(f(x, y)), 1.05, -.2) for x, y in ((-3, 62), (12, 120), (-22, 205), (-26, 290), (28, 392), (34, 500))]
    H = [figure(M, lambda F: (horse(F, 'bay'), man((G := Fig(M, F.R, (0, 0, 2.9))), 'black', True, 'nasal', None, riding=True, cloak='red'), spear(G, (3.4, -1.5, 5), (3.6, -1.2, 27), 'red'))) for _ in (0,)]; [put(H[0], x, y, float(f(x, y)), 1.05, math.pi + .1) for x, y in ((-24, 58), (31, 100), (-50, 190))]
    wood(trees(M, ('oak', 27), ('elm', 25), ('pine', 34)), f, 170, (-520, 520, 190, 900), r, keep=lambda x, y: abs(x - np.interp(y, (0, 90, 240, 420, 700), (2, 10, -34, 40, 10))) > 46 + .05 * y); range_(M, soil('m', (.15, .15, .14), (.2, .2, .19), (.17, .16, .14)), 1700, (-1500, 1500), 330, r, 8)
    light('SUN', (.7, .5, .5), (0, 0, 0), 2.2, .12, (1., .82, .6)); world((.5, .56, .66), .75); camera((-13, -8, 27), (2, 300, 20), 40)
    return dict(hy=.42, sky=dict(stops=[(0, bgr((.86, .74, .56))), (.35, bgr((.58, .58, .58))), (1, bgr((.3, .36, .44)))], seed=9, cl=(bgr((.3, .32, .38)), bgr((.78, .74, .68))), cover=(.42, .66), k=.9, sun=(.78, .34, .0, bgr((1., .86, .6)), .24, .5)), fog=(620, bgr((.66, .62, .56)), .8), after=lambda im, pt, sm: birds(im, flock(.35, .16, .1, .04, 12, .009, 4)), grade=dict(g=.82, sat=1.1, con=.3))

@sight('field')
def _(k, M, r):
    f = wavy(7, 6, 130); ground(f, -500, 500, -20, 1000, soil('g', (.15, .12, .065), (.2, .16, .09), (.16, .09, .06)))
    sp = [kit(M, lambda q, a=a: (q.beam('timber', (0, 0, -1), (math.sin(a) * 15, 3 * a, 15 + 3 * math.cos(a * 3)), .42), q.beam('iron', (math.sin(a) * 15, 3 * a, 15 + 3 * math.cos(a * 3)), (math.sin(a) * 17, 3.4 * a, 17.6 + 3 * math.cos(a * 3)), .6)), 3) for a in (-.7, -.25, .1, .5, .9)]; arrow = [kit(M, lambda q, a=a: (q.beam('timber', (0, 0, -1), (a * 5, 1, 6), .16), q.box('white', (a * 5, 1, 5.4), (.5, .5, 1.1))), 4) for a in (-.4, .1, .5)]
    for _ in range(120): y = 24 + 330 * r.random() ** 1.6; x = r.normal() * (22 + y * .5); put((sp if r.random() < .55 else arrow)[r.integers(3)], x, y, float(f(x, y)), r.uniform(.8, 1.15), r.random() * 6.3)
    sh = [figure(M, lambda F, m=m: heater(Fig(M, Rx(-78), (0, 0, .9)), (0, 0, 0), 5.2, 7., m)) for m in ('red', 'blue', 'black')]
    for _ in range(34): y = 26 + 200 * r.random() ** 1.4; x = r.normal() * (18 + y * .5); put(sh[r.integers(3)], x, y, float(f(x, y)), 1.1, r.random() * 6.3)
    k.push((-15, 58, float(f(-15, 58)))); k.beam('timber', (0, 0, -1), (5, 2, 34), .6); cloth(k, 'red', 5, 17, 33, 14, 2, 4, fold=.8); k.pop(); k.push((34, 130, float(f(34, 130)))); k.beam('timber', (0, 0, -1), (-4, 1, 36), .6); cloth(k, 'blue', -15, -4, 35, 16, 1, 7, fold=.8); k.pop()
    F = figure(M, lambda F: man(F, 'black', True, 'hair', [((-2.6, 0, 13.2), (-3.4, -.4, 10.6), (-2.2, -1.6, 8.6)), ((2.6, 0, 13.2), (3.4, -.2, 10.6), (2.4, -1.6, 8.6))], cloak='brown')); put(F, 9, 92, float(f(9, 92)), 1.1, math.pi); wood(trees(M, ('dead', 26)), f, 14, (-240, 240, 180, 420), r)
    light('SUN', (.25, .9, .16), (0, 0, 0), 3.4, .05, (1., .52, .26)); world((.42, .4, .52), .5); camera((0, -14, 11), (0, 120, 13), 36)
    return dict(hy=.52, sky=dict(stops=[(0, bgr((1., .56, .24))), (.2, bgr((.78, .4, .28))), (.55, bgr((.36, .28, .36))), (1, bgr((.16, .17, .27)))], seed=12, cl=(bgr((.2, .15, .2)), bgr((.85, .42, .26))), cover=(.45, .68), k=.85, sun=(.56, .49, .035, bgr((1., .78, .45)), .22, .8)), fog=(330, bgr((.72, .4, .26)), .75), after=lambda im, pt, sm: birds(im, flock(.36, .22, .16, .1, 26, .013, 5)), grade=dict(g=.8, sat=1.15, con=.3))

@sight('siege')
def _(k, M, r):
    f0 = wavy(11, 5, 150); f = lambda X, Y: f0(X, Y) * .7 + 26 * np.exp(-(((X - 10) / 210) ** 2 + ((Y - 360) / 150) ** 2)); ground(f, -700, 700, -30, 1300, soil('g', (.1, .095, .055), (.15, .13, .075), (.14, .105, .065))); townhill(k, M, f, 10, 360, 104, r, 70, 19, 10, flags=True)
    for x, y, w, rot, b in ((-52, 60, 19, 14, 1), (-30, 96, 17, 6, 0), (-84, 104, 18, 20, 0), (44, 66, 18, -16, 1), (70, 108, 17, -10, 0), (-62, 150, 15, 10, 0), (96, 150, 16, -8, 0), (24, 116, 15, 0, 0), (-108, 164, 15, 12, 0), (58, 160, 14, -6, 0)): z = float(f(x, y)); k.push((0, 0, z)); tent(k, x, y, w, w * 1.25, w * .86, 'canvas', rot, band='red' if b else None); k.pop()
    for x, y in ((-14, 74), (18, 62), (-70, 130), (74, 134), (4, 140)): z = float(f(x, y)); fire(k, (x, y, z), 1.8, 8, 5.5, int(x)); glow((x, y, z + 6), 9000)
    def treb(q): [q.beam('timber', (x, y, 0), (x, 0, 22), 1.2) for x in (-5, 5) for y in (-10, 10)]; q.beam('timber', (-6, 0, 22), (6, 0, 22), 1.3); q.beam('timber', (0, -10, 34), (0, 24, 6), 1.3); q.box('iron', (0, -11, 25), (6, 6, 7)); [q.beam('timber', (x, -12, .8), (x, 14, .8), 1.4) for x in (-5, 5)]
    T = kit(M, treb); [put(T, x, y, float(f(x, y)), 1.1, a) for x, y, a in ((-46, 190, .2), (66, 196, -.2), (10, 182, 0))]; m = soldiers(M); [put(m[r.integers(3)], x, y, float(f(x, y)), 1., r.random() * 6.3) for x, y in ((-20, 66), (-9, 70), (10, 58), (25, 60), (-34, 74), (36, 92), (-4, 96), (52, 90), (-60, 88), (2, 78))]
    light('SUN', (-.9, .35, .3), (0, 0, 0), 2., .05, (1., .55, .3)); world((.3, .36, .55), .45); camera((-6, -22, 20), (8, 300, 34), 38)
    return dict(hy=.48, sky=dict(stops=[(0, bgr((.86, .5, .3))), (.25, bgr((.52, .38, .4))), (.7, bgr((.2, .22, .34))), (1, bgr((.1, .12, .22)))], seed=15, cl=(bgr((.16, .15, .22)), bgr((.7, .4, .32))), sun=(.05, .42, 0, bgr((1., .6, .3)), .3, .6)), fog=(560, bgr((.46, .34, .36)), .7), after=lambda im, pt, sm: [im := plume(im, *pt((x, y, 30)), .3, .018, bgr((.26, .22, .25)), i, .4, .5) for i, (x, y) in enumerate(((-14, 74), (18, 62), (74, 134)))][-1], grade=dict(g=.76, sat=1.15, con=.3))

@sight('drake')
def _(k, M, r):
    mm = soil('m', (.09, .085, .09), (.13, .12, .12), (.1, .085, .08), snow=170.); [range_(M, mm, y, (-x, x), h, r, s) for y, x, h, s in ((760, 1000, 330, 5), (1500, 1700, 620, 9))]; f = wavy(3, 10, 200); ground(lambda X, Y: f(X, Y) - 8, -900, 900, -20, 1500, soil('g', (.05, .055, .04), (.08, .075, .05), (.07, .055, .045))); wood(trees(M, ('pine', 40), ('pine', 32)), lambda x, y: f(x, y) - 8, 260, (-460, 460, 90, 620), r, keep=lambda x, y: abs(x) > 14)
    H = houses(M); [put(H[i % 5], x, y, float(f(x, y)) - 8, 1., a) for i, (x, y, a) in enumerate(((-16, 210, .2), (6, 226, -.3), (26, 214, 1.3), (-34, 232, .8), (44, 236, .1)))]; glow((4, 206, 4), 26000, r=2)
    # the drake, seen against the light: a long body, a tail, and wings like torn sails
    B = np.array([(-118, 0, 6), (-96, 0, 0), (-70, 0, -2), (-40, 0, 4), (-10, 0, 10), (16, 0, 12), (38, 0, 18), (56, 0, 30), (66, 0, 44), (78, 0, 52), (94, 0, 50)], float); F = Fig(M, np.eye(3), (78, 640, 236), .92); more(M); F.tube(B, [.8, 1.8, 3.2, 5.5, 9, 9.5, 7.5, 5, 4, 5, 1.6], 'black', 14); F.tube([(80, 0, 55), (72, 0, 66)], [1.4, .2], 'black', 8); F.tube([(76, 0, 55), (66, 0, 63)], [1.4, .2], 'black', 8)
    for s, y in ((1, -8), (-1, 8)):
        q = [(18, y, 16), (-6, y - s * 30, 92), (-34, y - s * 60, 128), (-60, y - s * 66, 78), (-72, y - s * 56, 28), (-52, y - s * 36, 22), (-48, y - s * 26, 6), (-26, y - s * 14, 12), (-14, y, 8)] if s > 0 else [(22, y, 16), (46, y + 30, 82), (92, y + 60, 122), (74, y + 60, 72), (70, y + 50, 34), (46, y + 34, 38), (36, y + 24, 18), (14, y + 12, 18)]
        F.slab(q, .8, 'black'); F.tube([q[0], q[1], q[2]], [2.6, 2., .5], 'black', 8); [F.tube([q[1], q[j]], [1.3, .3], 'black', 6) for j in (3, 4, 6 if s > 0 else 5)]
    light('SUN', (.1, 1., .2), (0, 0, 0), 3., .04, (1., .4, .22)); world((.4, .26, .3), .45); camera((-6, -16, 26), (10, 600, 175), 42)
    return dict(hy=.72, sky=dict(stops=[(0, bgr((1., .52, .2))), (.22, bgr((.85, .32, .17))), (.5, bgr((.5, .17, .17))), (1, bgr((.14, .08, .14)))], seed=21, cl=(bgr((.2, .08, .1)), bgr((.95, .4, .2))), cover=(.46, .68), k=.85, sun=(.5, .56, .05, bgr((1., .8, .5)), .3, .7)), fog=(1050, bgr((.72, .28, .18)), .82), after=lambda im, pt, sm: birds(im, flock(.24, .5, .08, .05, 14, .006, 3)), grade=dict(g=.8, sat=1.12, con=.32))

@sight('city')
def _(k, M, r):
    f0 = wavy(13, 6, 170); f = lambda X, Y: f0(X, Y) * .4 * st(320, 420, Y) + 95 * np.exp(-(((X - 20) / 190) ** 2 + ((Y - 600) / 170) ** 2)) * st(330, 420, Y + 14 * np.sin(X * .021)) - 14 + 13 * st(326, 372, Y + 14 * np.sin(X * .021)) + 30 * st(700, 1300, Y); ground(f, -900, 900, 200, 1600, soil('g', (.17, .19, .075), (.24, .23, .1), (.2, .16, .09))); water(-4.5, -900, 900, -60, 420, (.04, .075, .085), .1, .35); H = houses(M)
    townhill(k, M, f, 20, 600, 150, r, 190, 18, 14, flags=True)
    for x, y, w, h in ((-60, 540, 9, 72), (-30, 600, 8, 98), (70, 560, 9, 84), (96, 620, 8, 68), (30, 560, 7, 64), (-86, 610, 8, 60), (20, 665, 11, 120), (54, 650, 7, 102)): z = float(f(x, y)); k.tower((x, y, z - 4), w, h, 'slate' if w != 9 else 'copper', w * 3.4, mat='ashlar', n=24, slits=False); k.flag((x, y, z + h + w * 3.4), 12, 'gold', 14, 7)
    [put(H[r.integers(5)], x, y, float(f(x, y)) - .3, 1.1, r.random() * 6.3) for x, y in [(r.uniform(-330, 360), r.uniform(378, 452)) for _ in range(90)] if abs(x - 12) > 16]
    for i in range(11): x = 12; y = 40 + i * 29.; k.box('ashlar', (x, y + 14.5, -8), (15, 7, 14)); k.box('ashlar', (x, y, 6), (13, 29.4, 3.4)); [k.box('ashlar', (x + s * 6, y, 9.4), (1., 29.4, 2.4)) for s in (-1, 1)]
    wood(trees(M, ('oak', 27), ('elm', 26)), f, 150, (-640, 660, 384, 900), r, keep=lambda x, y: (x - 20) ** 2 + (y - 600) ** 2 > 172 ** 2 and abs(x - 12) > 20); range_(M, soil('m', (.17, .18, .19), (.22, .23, .24), (.2, .2, .2), snow=150.), 2100, (-1800, 1800), 420, r, 14)
    boat = kit(M, lambda q: (hull(q, 15, 5, 5, rise=4), q.beam('timber', (0, 0, -1), (0, 0, 30), .7), cloth(q, 'canvas', -9, 9, 28, 9, 0, 2, False, .9))); [put(boat, x, y, -4, s, a) for x, y, s, a in ((-66, 190, 1.1, .3), (84, 236, 1., -.4), (-140, 290, .95, .1), (170, 300, .9, 2.), (-30, 300, .9, .4))]
    light('SUN', (.95, -.2, .42), (0, 0, 0), 4.6, .03, (1., .8, .56)); world((.5, .6, .8), .7); camera((-64, -50, 40), (22, 560, 70), 40)
    return dict(hy=.6, sky=dict(stops=[(0, bgr((1., .87, .66))), (.3, bgr((.78, .8, .8))), (1, bgr((.38, .56, .76)))], seed=23, cl=(bgr((.66, .68, .74)), bgr((1., .95, .86))), cover=(.5, .7), k=.9, sun=(.92, .4, 0, bgr((1., .88, .62)), .34, .55)), fog=(900, bgr((.9, .82, .7)), .8), after=lambda im, pt, sm: birds(rays(im, .95, .1, 100, 175, bgr((1., .85, .6)), .3), flock(.3, .3, .1, .05, 10, .008, 3), bgr((.3, .3, .34))), grade=dict(g=.8, sat=1.15, con=.25))

@sight('ruin')
def _(k, M, r):
    f0 = wavy(17, 9, 120); f = lambda X, Y: f0(X, Y) + 22 * np.exp(-(((X - 4) / 90) ** 2 + ((Y - 190) / 60) ** 2)); ground(f, -500, 500, -20, 900, soil('g', (.12, .13, .06), (.17, .16, .085), (.2, .13, .13)))
    z = float(f(4, 190)) - 3; k.push((4, 190, z))
    def wallx(x0, x1, y, h, gap):
        n = int((x1 - x0) / 5)
        for i in range(n): x = x0 + 5 * (i + .5); hh = h * (.45 + .6 * abs(math.sin(i * 1.7 + y))) * (.6 + .5 * r.random()); k.box('ashlar', (x, y, 0), (5.05, 4, 13)) if gap(x) else k.box('ashlar', (x, y, 0), (5.05, 4, max(5, hh)))
    k.push((0, 0, 0), Rz(90)); [arch(k, 'ashlar', 0, y0, y1, 26, 0, 4.4, None, t) for y0, y1, t in ((-44, -24, 44), (-20, 0, 52), (4, 24, 47))]; [k.box('ashlar', (0, y, 0), (5, 4.4, h)) for y, h in ((-46, 40), (-22, 52), (2, 54), (26, 30), (38, 12))]; k.pop()
    k.tower((58, 14, 0), 13, 74, None, n=26); [k.box('soot', (58 + math.cos(a) * 13, 14 + math.sin(a) * 13, 40), (3, 3, 12), Rz(math.degrees(a))) for a in (-2.2, -1.3)]; k.pop()
    for _ in range(90): a, u = r.random() * 6.3, r.random() ** .6; x, y = 10 + math.cos(a) * 88 * u, 176 + math.sin(a) * 46 * u; k.box('ashlar', (x, y, float(f(x, y)) - 1), (2 + 4 * r.random(), 2 + 3 * r.random(), 1.5 + 3 * r.random()), Rz(r.random() * 180) @ Rx(r.normal() * 16))
    wood(trees(M, ('dead', 30), ('dead', 25), ('bush', 8), ('heath', 6)), f, 130, (-190, 200, 40, 330), r, keep=lambda x, y: abs(x + 6) > 9 and not (-46 < x < 74 and 170 < y < 214)); F = figure(M, lambda F: (man(F, 'moss', False, 'hood', cloak='brown'), F.rod((3.4, -2, 0), (3.4, -2, 19), .3, 'wood'))); put(F, -9, 78, float(f(-9, 78)), 1.05, math.pi)
    light('SUN', (.6, .7, .62), (0, 0, 0), 3., .06, (1., .9, .7)); world((.55, .62, .7), .7); camera((-22, -16, 14), (6, 190, 36), 38)
    return dict(hy=.6, sky=dict(stops=[(0, bgr((.86, .84, .76))), (.4, bgr((.6, .65, .68))), (1, bgr((.32, .39, .46)))], seed=31, cl=(bgr((.36, .4, .46)), bgr((.88, .87, .82))), cover=(.4, .64), k=.95), fog=(300, bgr((.7, .72, .7)), .85), after=lambda im, pt, sm: birds(rays(im, .8, -.1, 80, 170, bgr((1., .94, .78)), .5), flock(.62, .18, .06, .05, 13, .009, 8)), grade=dict(g=.82, sat=1.05, con=.28))

@sight('barrow')
def _(k, M, r):
    f0 = wavy(19, 4, 110); f = lambda X, Y: f0(X, Y) + 25 * np.exp(-(((X) / 52) ** 2 + ((Y - 200) / 40) ** 2)); ground(f, -500, 500, -20, 900, soil('g', (.045, .06, .04), (.07, .08, .05), (.08, .07, .06)))
    for i in range(13): a = i / 13 * 6.283 + .2; x, y = math.cos(a) * 66, 178 + math.sin(a) * 58; h = 17 + 12 * r.random(); k.box('stone', (x, y, float(f(x, y)) - 2), (5 + 3 * r.random(), 3.4, h), Rz(math.degrees(a) + 90) @ Rx(r.normal() * 5), taper=.22)
    z = float(f(0, 160)); [k.box('stone', (x, 158, z - 3), (4.4, 5, 15)) for x in (-7, 7)]; k.box('stone', (0, 158, z + 12), (22, 6, 4)); k.box('soot', (0, 160, z - 3), (10, 4, 15)); fire(k, (0, 164, z), .1, 1, .1); light('AREA', (0, 157, z + 5), (0, 100, 2), 26000, 9, (.35, 1., .62)); glow((0, 148, z + 7), 5200, (.35, 1., .62), 2)
    W_ = figure(M, lambda F: (F.lathe([(0, 2.6, 2, 0, 0, 1), (6, 2.3, 1.7, 0, 0, .8), (12.4, 2.5, 1.6), (14.4, 1.2, 1.)], 'pale', .16), F.ball((0, 0, 16), (1.2, 1.2, 1.5), 'pale'), F.rod((3, -1.5, 0), (3, -1.5, 13), .2, 'steel'))); [put(W_, x, y, float(f(x, y)), 1.25, a) for x, y, a in ((-24, 142, .3), (19, 136, -.2), (38, 160, -.5))]; wood(trees(M, ('dead', 30), ('heath', 6)), f, 60, (-200, 200, 40, 340), r, keep=lambda x, y: math.hypot(x, y - 178) > 78 and abs(x) > 12)
    light('SUN', (-.35, .85, .55), (0, 0, 0), 1.3, .02, (.6, .75, 1.)); world((.16, .24, .4), .4); camera((9, -18, 12), (0, 170, 28), 36)
    return dict(hy=.62, sky=dict(stops=[(0, bgr((.26, .36, .44))), (.3, bgr((.13, .2, .32))), (1, bgr((.03, .05, .12)))], seed=33, cl=(bgr((.05, .08, .15)), bgr((.4, .5, .62))), cover=(.48, .7), k=.8, sun=(.3, .2, .045, bgr((.93, .95, .9)), .16, .6), stars=240), fog=(210, bgr((.2, .32, .34)), .85, 1.), after=None, grade=dict(g=.72, sat=1.1, con=.25))

@sight('wolves')
def _(k, M, r):
    f = wavy(23, 4, 70); ground(f, -260, 260, -20, 560, soil('g', (.05, .055, .035), (.09, .08, .045), (.11, .075, .045)), 200)
    for i in range(150):
        y = 24 + 330 * r.random(); x = r.uniform(-.8, .8) * (60 + y)
        if abs(x - 5 * math.sin(y * .03)) < 9 + y * .05: continue
        w = r.uniform(1.6, 3.6); z = float(f(x, y)); k.cyl('timber', (x, y, z - 1), w * 1.25, 5, w, 12, cap=False); k.cyl('timber', (x, y, z + 4), w, 120, w * .7, 12, cap=False); [k.beam('timber', (x, y, z + h), (x + r.normal() * 14, y + r.normal() * 10, z + h + 5), .5) for h in r.uniform(16, 80, 4)]
    [plant(t, x, y, float(f(x, y)) - .5, s, x) for t in trees(M, ('bush', 7), ('heath', 5)) for x, y, s in [(r.uniform(-90, 90), r.uniform(26, 200), r.uniform(.6, 1.2)) for _ in range(40)] if abs(x) > 11]
    more(M); W_ = figure(M, lambda F: quad(Fig(M, F.R, k=1.15), 'wolf', 9., 6.2, .9, .95, 1.25, 3.6, .3, True, 'ember')); [put(W_, x, y, float(f(x, y)) - .2, s, a) for x, y, s, a in ((-3, 66, 1.35, .2), (15, 88, 1.25, -.5), (-19, 92, 1.2, .7), (4, 124, 1.2, 0), (30, 120, 1.1, -.8), (-34, 128, 1.1, .8))]
    light('AREA', (10, 260, 90), (0, 40, 0), 420000, 60, (.62, .78, 1.)); world((.2, .3, .42), .3); camera((2, -12, 9), (0, 110, 13), 34)
    return dict(hy=.6, sky=dict(stops=[(0, bgr((.6, .7, .74))), (.5, bgr((.42, .54, .6))), (1, bgr((.18, .27, .33)))], seed=35), fog=(150, bgr((.47, .58, .62)), .92), after=lambda im, pt, sm: rays(im, .55, -.2, 60, 120, bgr((.7, .85, .95)), .35), grade=dict(g=.8, sat=1.05, con=.35, vig=.55))

@sight('ships')
def _(k, M, r):
    water(0, -2600, 2600, -60, 6000, (.03, .06, .07), .16, .8)
    def cog(q, sail='canvas'):
        hull(q, 38, 7.6, 15, rise=11)
        for s, h in ((-1, 9), (1, 7)): q.box('plank', (s * 28, 0, 9), (13, 9, h)); [q.box('plank', (s * 28 + x, y, 9 + h), (2, 1, 2)) for x in (-5.5, -1.8, 1.8, 5.5) for y in (-4.2, 4.2)]
        q.beam('timber', (0, 0, 0), (0, 0, 76), 1.7); q.beam('timber', (-24, -1.2, 66), (24, -1.2, 66), 1.); n = 14; Q = lambda u, v: (-23 + 46 * u, -1.6 - 9 * math.sin(math.pi * u) ** .7 * math.sin(math.pi * v * .9) , 65 - 44 * v)
        for i in range(n):
            for j in range(9): a, b, c, d = i / n, (i + 1) / n, j / 9, (j + 1) / 9; q.face(sail if (i // 2) % 2 else 'canvas', [Q(a, d), Q(b, d), Q(b, c), Q(a, c)])
        [q.beam('iron', (x, 0, 9), (0, 0, 74), .22) for x in (-34, 34, -20, 20)]; q.flag((0, 0, 76), 9, 'red', 13, 4); q.cyl('plank', (0, 0, 66), 3.4, 5, 4., 14)
    A_, B_ = kit(M, lambda q: cog(q, 'red'), 2), kit(M, lambda q: cog(q, 'blue'), 3); [put(c, x, y, z, s, a) for c, x, y, z, s, a in ((A_, -34, 170, -1, 1., .32), (B_, 96, 330, -1, 1., .22), (A_, -170, 470, -1, 1., .4), (B_, 210, 720, -1, 1., .3), (A_, -60, 900, -1, 1., .3), (B_, -420, 1100, -1, 1., .3))]
    range_(M, soil('m', (.1, .11, .1), (.15, .15, .13), (.14, .13, .12)), 3300, (400, 3200), 420, r, 6); light('SUN', (-.5, .85, .26), (0, 0, 0), 3.6, .03, (1., .76, .5)); world((.5, .58, .7), .75); camera((0, -20, 15), (0, 300, 34), 36)
    return dict(hy=.6, sky=dict(stops=[(0, bgr((1., .82, .58))), (.3, bgr((.76, .74, .7))), (1, bgr((.33, .47, .6)))], seed=41, cl=(bgr((.5, .5, .55)), bgr((1., .88, .72))), cover=(.44, .68), k=.92, sun=(.3, .5, .028, bgr((1., .92, .72)), .26, .6)), fog=(1700, bgr((.88, .78, .64)), .8), after=lambda im, pt, sm: birds(im, flock(.66, .22, .1, .06, 11, .015, 9), bgr((.85, .84, .8))), grade=dict(g=.82, sat=1.12, con=.25))

@sight('fair')
def _(k, M, r):
    f0 = wavy(29, 5, 160); f = lambda X, Y: f0(X, Y) * st(90, 260, Y); ground(f, -600, 600, -20, 1200, soil('g', (.18, .2, .07), (.25, .24, .1), (.24, .18, .1)))
    def pav(q, a, b, w=15, h=24):
        n = 14; t = np.linspace(0, 6.2832, n + 1)
        for i in range(n): p, s = t[i], t[i + 1]; m = a if i % 2 else b; c = lambda v, R, z: (math.cos(v) * R, math.sin(v) * R, z); q.face(m, [c(p, w * .92, 0), c(s, w * .92, 0), c(s, w * .9, h * .5), c(p, w * .9, h * .5)]); q.face(m, [c(p, w, h * .47), c(s, w, h * .47), c(s, w * .4, h * .78), c(p, w * .4, h * .78)]); q.face(m, [c(p, w * .4, h * .78), c(s, w * .4, h * .78), c(0, .1, h * 1.2)]); q.face(b, [c(p, w * 1.01, h * .47), c(s, w * 1.01, h * .47), c((p + s) / 2, w * 1.01, h * .39)])
        q.cyl('gold', (0, 0, h * 1.18), .6, 2.4, .1, 8); q.flag((0, 0, h * 1.2), 11, a, 11, 4.4)
    P = [kit(M, lambda q, a=a: pav(q, *a), i) for i, a in enumerate((('red', 'white'), ('blue', 'gold'), ('green', 'white'), ('gold', 'red')))]; [put(P[i % 4], x, y, float(f(x, y)), s, .2 * i) for i, (x, y, s) in enumerate(((-58, 128, 1.25), (-96, 170, 1.2), (62, 134, 1.3), (104, 176, 1.2), (-26, 206, 1.2), (24, 214, 1.15), (-142, 226, 1.2), (150, 232, 1.2), (70, 260, 1.1), (-74, 268, 1.1), (0, 300, 1.1), (-200, 300, 1.2), (204, 310, 1.2)))]
    [k.box('red' if i % 2 else 'white', (-66 + i * 9.4, 82, 0), (9.4, 1.2, 9)) for i in range(15)]; [k.beam('timber', (-70 + i * 28, 40, 0), (-70 + i * 28, 40, 9), 1.) for i in range(6)]; k.beam('timber', (-72, 40, 8), (72, 40, 8), 1.)
    more(M); K_ = [figure(M, lambda F, c=c: (horse(F, 'grey' if c == 'blue' else 'bay', c), man((G := Fig(M, F.R, (0, 0, 2.9))), c, True, 'great', [((-2.6, 0, 13.2), (-3.7, -.6, 11.4), (-2.7, -3., 11)), ((2.6, 0, 13.2), (3.9, .2, 11.6), (3.4, -2., 11.4))], riding=True), G.rod((3.4, 5, 11), (1.6, -21, 13.6), .4, 'white'))) for c in ('red', 'blue')]; put(K_[0], -25, 66, 0, 1.25, math.pi / 2 + .05); put(K_[1], 27, 58, 0, 1.25, -math.pi / 2 + .05)
    folk = [figure(M, lambda F, c=c, h=h: man(F, c, False, h, coat=c)) for c, h in (('brown', 'cap'), ('wool', 'hood'), ('blue', 'cap'), ('red', 'hair'), ('moss', 'hood'))]; [put(folk[r.integers(5)], x, y, float(f(x, y)), .98, math.pi * (0 if y > 80 else 1) + r.normal() * .5) for x, y in [(r.uniform(-84, 84), r.uniform(90, 112)) for _ in range(46)] + [(-20, 24), (-11, 27), (30, 25), (39, 22), (-46, 26)]]
    wood(trees(M, ('oak', 28), ('elm', 26)), f, 90, (-500, 500, 340, 800), r); light('SUN', (-.8, -.35, .8), (0, 0, 0), 5., .02, (1., .9, .72)); world((.5, .62, .85), .8); camera((4, -34, 19), (0, 130, 22), 36)
    return dict(hy=.5, sky=dict(stops=[(0, bgr((.93, .9, .8))), (.35, bgr((.66, .78, .86))), (1, bgr((.3, .52, .76)))], seed=43, cl=(bgr((.76, .78, .84)), bgr((1., .98, .94))), cover=(.52, .7), k=.95), fog=(800, bgr((.86, .86, .8)), .7), after=lambda im, pt, sm: birds(im, flock(.7, .18, .08, .05, 7, .008, 2), bgr((.3, .32, .36))), grade=dict(g=.82, sat=1.2, con=.22))

@sight('rider')
def _(k, M, r):
    f0 = wavy(37, 8, 150); road = lambda y: 6 + 14 * math.sin(y * .012); f = lambda X, Y: f0(X, Y) * st(8, 60, np.abs(X - (6 + 14 * np.sin(Y * .012)))) - 2; ground(f, -600, 600, -20, 1300, soil('g', (.09, .1, .05), (.13, .13, .065), (.14, .105, .065)))
    track(road, f, -18, 470, 11, soil('t', (.17, .125, .08), (.22, .165, .105), (.13, .095, .06), sc=.16))
    more(M); H_ = figure(M, lambda F: (horse(F, 'bay'), man((G := Fig(M, F.R, (0, 0, 2.9))), 'brown', False, 'hood', [((-2.6, 0, 13.2), (-3.7, -.6, 11.4), (-2.7, -3., 11)), ((2.6, 0, 13.2), (4.4, -.8, 12.6), (5.6, -2.8, 14.6))], coat='black', riding=True, cloak='black'), G.rod((5.6, -2.8, 14.6), (5.6, -3.2, 12.6), .08, 'steel'), G.ball((5.6, -3.2, 11.8), (.6, .6, .9), 'ember'))); x, y = road(74) - 1, 74; put(H_, x, y, float(f(x, y)) + .5, 1.3, .35); glow((x + 5, y - 7, 21), 5200, (1., .6, .25), .5)
    H = houses(M); [put(H[i % 5], a, b, float(f(a, b)) - .4, 1.05, c) for i, (a, b, c) in enumerate(((-64, 330, .3), (-40, 352, -.4), (-86, 360, 1.2), (-52, 384, .1), (-104, 332, .6)))]; glow((-60, 320, 14), 30000, (1., .6, .25), 2); k.push((26, 62, float(f(26, 62)))); k.box('stone', (0, 0, -1), (4.4, 2.6, 11), taper=.16); k.pop()
    wood(trees(M, ('dead', 32), ('oak', 28), ('bush', 7)), f, 80, (-320, 320, 50, 620), r, keep=lambda x, y: abs(x - road(y)) > 17 and math.hypot(x + 66, y - 350) > 60); light('SUN', (.8, .7, .2), (0, 0, 0), 1.9, .04, (1., .5, .3)); world((.28, .33, .52), .5); camera((-10, -20, 13), (6, 130, 24), 38)
    return dict(hy=.6, sky=dict(stops=[(0, bgr((.86, .54, .36))), (.16, bgr((.56, .4, .42))), (.5, bgr((.22, .25, .4))), (1, bgr((.07, .1, .21)))], seed=47, cl=(bgr((.13, .14, .24)), bgr((.62, .42, .42))), cover=(.45, .68), k=.85, sun=(.82, .55, 0, bgr((1., .62, .34)), .2, .5), stars=120), fog=(420, bgr((.52, .36, .36)), .72), after=lambda im, pt, sm: birds(im, flock(.3, .24, .08, .05, 9, .01, 6)), grade=dict(g=.78, sat=1.12, con=.28))

@sight('ash')
def _(k, M, r):
    f0 = wavy(41, 12, 130); f = lambda X, Y: f0(X, Y) + 40 * np.exp(-(((X - 30) / 120) ** 2 + ((Y - 520) / 90) ** 2)); ground(f, -700, 700, -20, 1400, soil('g', (.085, .07, .065), (.14, .11, .095), (.2, .09, .05)))
    R_ = crags(M, 4)
    for i in range(64):
        y = 46 + 480 * r.random() ** 1.3; x = r.uniform(-1, 1) * (60 + y * .8); h = r.uniform(6, 19)
        if -64 < x < 16 + y * .05 or (abs(x - 30) < 90 and y > 400): continue
        put(R_[i % 4], x, y, float(f(x, y)) + h * .3, h, r.random() * 6.3)
    z = float(f(30, 520)); [k.cyl('soot', (30 + x, 520 + y, z - 8), w, h, w * .35, 10) for x, y, w, h in ((0, 0, 20, 128), (-32, 6, 13, 90), (30, -4, 14, 104), (-58, 14, 11, 62), (58, 10, 11, 70))]; [k.cyl('soot', (30 + x, 520 + y, z - 8 + h), w * .36, 16, .1, 8) for x, y, w, h in ((0, 0, 20, 128), (-32, 6, 13, 90), (30, -4, 14, 104))]; [k.box('fire', (30 + x, 499 + y, z + zz), (2.6, 1, 6)) for x, y, zz in ((0, 0, 50), (-5, 0, 74), (4, 0, 30), (-32, 14, 40), (30, 8, 52), (32, 8, 30))]; glow((30, 470, z + 30), 420000, (1., .32, .08), 12)
    m = soldiers(M); column([(-46, 60), (-26, 130), (-30, 220), (0, 320), (24, 440)], m, f, r, 30, 4, 12); [(fire(k, (x, y, float(f(x, y)) + 19), .7, 5, 4, i), glow((x, y, float(f(x, y)) + 21), 3600)) for i, (x, y) in enumerate(((-40, 74), (-50, 88), (-22, 124), (-34, 140), (-22, 190), (-34, 232), (-8, 290)))]
    for x, y in ((40, 120), (-90, 260), (120, 300)): glow((x, y, float(f(x, y)) + 3), 26000, (1., .3, .06), 4); fire(k, (x, y, float(f(x, y)) - 1), 5, 9, 6, x)
    light('SUN', (-.3, .8, .4), (0, 0, 0), 1.6, .06, (1., .45, .3)); world((.32, .2, .2), .5); camera((-8, -20, 19), (12, 420, 62), 44)
    return dict(hy=.6, sky=dict(stops=[(0, bgr((.86, .32, .13))), (.25, bgr((.5, .18, .13))), (.6, bgr((.21, .11, .13))), (1, bgr((.08, .06, .09)))], seed=51, cl=(bgr((.1, .06, .07)), bgr((.62, .22, .13))), cover=(.38, .62), k=.92), fog=(560, bgr((.46, .19, .13)), .82), after=lambda im, pt, sm: [im := plume(im, *pt((x, y, zz)), .7, w, bgr((.08, .055, .06)), i, .3, .85, bgr((.8, .2, .04))) for i, (x, y, zz, w) in enumerate(((30, 520, 170, .05), (-90, 260, 8, .03), (120, 300, 8, .03)))][-1], grade=dict(g=.76, sat=1.15, con=.32))

@sight('hunger')
def _(k, M, r):
    f = wavy(43, 4, 160); ground(f, -500, 500, -20, 1100, soil('g', (.2, .17, .11), (.27, .23, .15), (.16, .125, .085)))
    [k.box('soil', (0, y, float(f(0, y)) - .55 + .1 * math.sin(y)), (420, 2.2, 1.)) for y in np.arange(16, 190, 5.2)]
    T = trees(M, ('dead', 46), ('dead', 28)); plant(T[0], 28, 78, float(f(28, 78)) - 1, 1.25, 1.); wood(T[1:], f, 12, (-260, 260, 170, 480), r); H = houses(M); put(H[3], -44, 160, float(f(-44, 160)), 1.2, .3); put(H[0], -82, 190, float(f(-82, 190)), 1.1, 1.1)
    k.push((-12, 46, float(f(-12, 46))), Rz(18)); k.box('plank', (0, 0, 3.4), (16, 8, .8)); [k.box('plank', (0, s * 4, 4), (16, .5, 3.4)) for s in (-1, 1)]; [[k.beam('timber', (x + math.cos(a) * 3.4, s * 5, 3.4 + math.sin(a) * 3.4), (x + math.cos(a + .52) * 3.4, s * 5, 3.4 + math.sin(a + .52) * 3.4), .7) for a in np.arange(12) * .5236] for x, s in ((0, 1),)]; k.beam('timber', (-8, 3, 3.4), (-22, 3, .6), .7); k.beam('timber', (-8, -3, 3.4), (-22, -3, .6), .7); k.pop()
    F = figure(M, lambda F: man(F, 'wool', False, 'hood', coat='brown', cloak='brown')); put(F, 6, 70, float(f(6, 70)), 1., 2.6); put(F, 13, 74, float(f(13, 74)), .62, 2.9); light('SUN', (.4, .6, .8), (0, 0, 0), 1.4, .3, (1., .93, .8)); world((.62, .66, .7), 1.); camera((-6, -20, 11), (4, 110, 20), 36)
    return dict(hy=.6, sky=dict(stops=[(0, bgr((.83, .79, .69))), (.4, bgr((.64, .64, .61))), (1, bgr((.42, .45, .48)))], seed=57, cl=(bgr((.46, .47, .49)), bgr((.8, .78, .72))), cover=(.36, .62), k=.95), fog=(360, bgr((.74, .71, .63)), .8), after=lambda im, pt, sm: birds(im, flock(.64, .3, .08, .1, 17, .012, 11)), grade=dict(g=.85, sat=.9, con=.28))

@sight('range')
def _(k, M, r):
    mm = soil('m', (.17, .18, .2), (.24, .25, .27), (.2, .19, .18), snow=120., sc=.012); [range_(M, mm, y, (-x, x), h, r, s, .8, -76) for y, x, h, s in ((1100, 1300, 480, 12), (1700, 1900, 900, 17), (3000, 3200, 1560, 4))]
    f0 = wavy(47, 14, 200); f = lambda X, Y: f0(X, Y) - 60 * st(60, 240, Y) ; ground(f, -1100, 1100, 60, 1500, soil('g2', (.13, .16, .07), (.19, .2, .09), (.18, .15, .1))); g = lambda X, Y: 3 * np.sin(X * .05) - .008 * (X - 24) ** 2 - 1.4 * np.maximum(0, Y - 50) + 13; ground(g, -60, 110, -14, 70, soil('g3', (.16, .16, .08), (.22, .2, .11), (.24, .22, .19)), 120)
    water(-66, -500, 700, 240, 900, (.05, .09, .1), .08, .25); wood(trees(M, ('pine', 40), ('pine', 32)), f, 420, (-520, 560, 120, 900), r, keep=lambda x, y: float(f(x, y)) > -64)
    more(M); F = [figure(M, lambda F: (man(F, 'red', False, 'hood', cloak='red'), F.rod((3.4, -2, 0), (3.4, -2, 20), .3, 'wood'))), figure(M, lambda F: man(F, 'moss', False, 'hood', cloak='brown')), figure(M, lambda F: (horse(F, 'dun'), F.ball((-2.8, 1.5, 9.5), (1.6, 3, 2.4), 'brown'), F.ball((2.8, 1.5, 9.5), (1.6, 3, 2.4), 'brown')))]; [put(F[i], x, y, float(g(x, y)), 1.05, a) for i, x, y, a in ((0, -2, 40, math.pi - .3), (1, 8, 43, math.pi + .2), (2, 21, 41, math.pi - .1))]
    light('SUN', (.8, .1, .5), (0, 0, 0), 4.6, .02, (1., .86, .66)); world((.5, .62, .85), .75); camera((-12, -34, 33), (8, 700, 104), 34)
    return dict(hy=.72, sky=dict(stops=[(0, bgr((.96, .88, .74))), (.3, bgr((.74, .8, .84))), (1, bgr((.26, .45, .68)))], seed=61, cl=(bgr((.7, .73, .8)), bgr((1., .97, .92))), cover=(.5, .7), k=.95, sun=(.95, .3, 0, bgr((1., .9, .7)), .3, .45)), fog=(2100, bgr((.8, .82, .82)), .85), after=lambda im, pt, sm: birds(im, [(.36, .3, .016), (.4, .34, .012)], bgr((.12, .12, .14))), grade=dict(g=.8, sat=1.12, con=.28))

@sight('pyre')
def _(k, M, r):
    water(0, -900, 900, 34, 1400, (.015, .025, .04), .07, .35); f0 = wavy(53, 3, 60); ground(lambda X, Y: f0(X, Y) * .4 + 3.4 - 5.4 * st(18, 46, Y + 5 * np.sin(X * .05)), -260, 260, -20, 80, soil('g', (.06, .06, .05), (.1, .09, .07), (.09, .075, .06), wet=.3), 160)
    k.push((6, 170, 0), Rz(8));
    hull(k, 40, 9, 13, rise=13)
    k.beam('plank', (39, 0, 18), (45, 0, 32), 1.6); k.beam('plank', (-39, 0, 18), (-45, 0, 30), 1.6); [k.beam('timber', (-14 + j * 7, -4, 4 + i * 1.6), (-14 + j * 7, 4, 4 + i * 1.6), 1.5) for i in range(3) for j in range(5)]; k.pop(); [fire(k, (6 + x, 170, 8), 7, 16, h, i) for i, (x, h) in enumerate(((-15, 20), (-7, 34), (1, 48), (9, 36), (16, 22)))]; glow((6, 160, 30), 420000, r=8)
    more(M); m = [figure(M, lambda F, c=c, h=h: man(F, 'black', c == 'red', h, [((-2.6, 0, 13.2), (-3.4, -.4, 10.6), (-2.2, -1.6, 8.6)), ((2.6, 0, 13.2), (3.4, -.2, 10.6), (2.4, -1.6, 8.6))], cloak=c)) for c, h in (('red', 'hair'), ('black', 'hood'), ('brown', 'nasal'))]; [put(m[i % 3], x, y, 2.6, 1.05, math.pi + a) for i, (x, y, a) in enumerate(((-21, 27, -.3), (-15, 30, -.2), (-26, 32, -.3), (17, 28, .2), (22.5, 31, .25), (28, 27, .3), (-32, 26, -.4)))]
    for x in (-9, 11.5): k.beam('timber', (x, 31, 0), (x, 31, 17), .7); fire(k, (x, 31, 17), 1.1, 7, 4, x); glow((x, 29, 21), 7000)
    range_(M, soil('m', (.06, .065, .08), (.09, .095, .11), (.08, .08, .08)), 1300, (-1300, 1300), 240, r, 31); light('SUN', (-.4, .8, .5), (0, 0, 0), .5, .04, (.55, .68, 1.)); world((.13, .18, .32), .4); camera((-2, -26, 17), (2, 170, 22), 36)
    return dict(hy=.5, sky=dict(stops=[(0, bgr((.36, .3, .36))), (.3, bgr((.15, .17, .28))), (1, bgr((.03, .045, .11)))], seed=63, cl=(bgr((.05, .06, .12)), bgr((.32, .28, .34))), cover=(.5, .72), k=.7, stars=420), fog=(900, bgr((.18, .18, .26)), .7), after=lambda im, pt, sm: plume(im, *pt((6, 170, 40)), .5, .035, bgr((.13, .11, .14)), 3, .3, .8, bgr((1., .4, .1))), grade=dict(g=.74, sat=1.15, con=.28))

@sight('relic')
def _(k, M, r):
    s = 5.4
    for i in range(16):
        for j in range(26): k.box('flag', (-43 + s * (i + .5), -20 + s * (j + .5), -.4 + .3 * r.random()), (s * .97, s * .97, .4), Rz(r.normal() * 1.2))
    for sx in (-1, 1):
        for y in (4, 34, 64, 94): k.box('stone', (sx * 22, y, 0), (7, 7, 2.4)); k.cyl('ashlar', (sx * 22, y, 2.4), 2.5, 21 if y != 34 or sx > 0 else 9, 2.3, 20); (y != 34 or sx > 0) and k.cyl('stone', (sx * 22, y, 23.4), 2.5, 2.4, 4.4, 20)
        [arch(k, 'ashlar', sx * 22, y + 2.4, y + 27.6, 26, 0, 4.4, None, 52) for y in (4, 34, 64)]; k.box('ashlar', (sx * 40, 45, 0), (3, 150, 60))
    for x0, x1, z0, z1 in ((-42, -5, 0, 62), (5, 42, 0, 62), (-5, 5, 0, 37), (-5, 5, 56, 62)): k.box('ashlar', ((x0 + x1) / 2, 118, z0), (x1 - x0, 4, z1 - z0))
    [k.box('stone', (0, 92 - i * 2, i * 2), (26 - i * 5, 20 - i * 4, 2)) for i in range(3)]; k.box('ashlar', (0, 88, 6), (13, 7, 6)); k.box('stone', (0, 88, 12), (15, 8.6, 1.4)); more(M); F = Fig(M, np.eye(3), (0, 86, 22), 1.35); sword(F, (0, 0, 2), (0, 0, -1), 9.4); glow((0, 80, 24), 1500, (1., .8, .4), .6)
    for _ in range(70): a, u = r.random() * 6.3, r.random() ** .5; x, y = -20 + math.cos(a) * 20 * u, 36 + math.sin(a) * 16 * u; k.box('ashlar', (x, y, -.4), (1.5 + 3 * r.random(), 1.5 + 2.4 * r.random(), 1 + 2.4 * r.random()), Rz(r.random() * 180) @ Rx(r.normal() * 20))
    [(k.cyl('white', (x, y, z), .6, 3 + 2 * r.random(), .55, 10), k.cyl('fire', (x, y, z + 5), .3, 1.6, .03, 8)) for x, y, z in ((-10, 80, 4), (-12, 83, 4), (10, 80, 4), (12.5, 84, 4))]; [glow((x, 78, 12), 900, (1., .6, .25)) for x in (-11, 11)]
    k.box('soot', (0, 50, 62), (90, 170, 1)); light('AREA', (0, 150, 84), (0, 84, 10), 520000, 9, (.75, .88, 1.)); light('AREA', (0, -30, 26), (0, 60, 8), 5200, 20, (.5, .6, .9)); world((.1, .14, .24), .25); camera((-7, -18, 11), (0, 84, 19), 34)
    return dict(hy=.4, sky=dict(stops=[(0, bgr((.75, .86, .95))), (1, bgr((.6, .75, .9)))], seed=65), fog=(330, bgr((.2, .27, .36)), .5), after=lambda im, pt, sm: rays(im, *pt((0, 116, 48)), 60, 120, bgr((.75, .88, 1.)), .5, 5, 13), grade=dict(g=.7, sat=1.05, con=.3, vig=.5))

@sight('inn')
def _(k, M, r):
    f = lambda X, Y: 0 * X; ground(f, -200, 200, -30, 500, soil('g', (.09, .075, .055), (.13, .105, .075), (.07, .06, .05), wet=.7, sc=.12), 60); k.push((-10, 66, 0), Rz(-14)); k.house(44, 22, 17, 15, 'thatch', win=5, jetty=2.2, chimney=2, door=.38); k.push((-9.5, -13.8, 0)); k.beam('timber', (0, 0, 14.5), (0, -8, 14.5), .6); k.box('plank', (0, -6.4, 9.6), (.5, 5, 4)); k.box('gold', (-.3, -6.4, 10.6), (.4, 2.4, 2)); k.pop(); k.pop()
    pm = M['pane']; nt = pm.node_tree; [nt.nodes.remove(n) for n in list(nt.nodes)]; o = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (1., .55, .2, 1); e.inputs[1].default_value = 5.; nt.links.new(e.outputs[0], o.inputs[0])
    [glow((x, y, 9), 5200, (1., .58, .25), 1.5) for x, y in ((-24, 46), (4, 40))]; H = houses(M); put(H[1], 48, 104, 0, 1.2, -.5); put(H[3], 76, 78, 0, 1.2, .7); put(H[2], -74, 112, 0, 1.2, .3); more(M); F = figure(M, lambda F: (man(F, 'black', False, 'hood', [((-2.6, 0, 13.2), (-3.4, -.4, 10.6), (-2.2, -1.6, 8.6)), ((2.6, 0, 13.2), (4., -.8, 11.6), (4.6, -2.6, 9.6))], coat='black', cloak='black'), F.rod((4.6, -2.6, 9.6), (4.6, -2.8, 8.4), .08, 'steel'), F.ball((4.6, -2.8, 7.4), (.7, .7, 1.), 'ember'))); put(F, 15, 24, 0, 1.0, math.pi - .5); glow((19, 27, 8), 1800, (1., .55, .2), .4)
    put(figure(M, lambda F: horse(F, 'bay')), -29, 45, 0, 1.15, 1.2); [k.cyl('plank', (x, y, 0), 1.9, 4.6, 1.7, 16) for x, y in ((25, 46), (29.4, 47), (27, 42.6))]; wood(trees(M, ('dead', 34), ('oak', 32)), f, 26, (-170, 170, 120, 330), r); light('SUN', (-.4, .7, .6), (0, 0, 0), .35, .1, (.55, .68, 1.)); world((.14, .19, .32), .42); camera((8, -26, 11), (-4, 70, 15), 36)
    return dict(hy=.55, sky=dict(stops=[(0, bgr((.2, .24, .34))), (.5, bgr((.1, .13, .21))), (1, bgr((.04, .055, .11)))], seed=67, cl=(bgr((.05, .06, .1)), bgr((.22, .25, .33))), cover=(.35, .6), k=.9), fog=(230, bgr((.13, .16, .24)), .75), after=lambda im, pt, sm: rain(rain(im, 900, 1, .22, .05), 300, 2, .3, .09), grade=dict(g=.74, sat=1.15, con=.25))

@sight('road')
def _(k, M, r):
    f0 = wavy(59, 12, 170); w = lambda Y: 4 + 26 * np.sin(Y * .009); f = lambda X, Y: f0(X, Y) * st(10, 80, np.abs(X - w(Y))) + 20 * st(200, 700, Y); ground(f, -700, 700, -20, 1400, soil('g', (.17, .17, .075), (.24, .22, .1), (.22, .17, .1)))
    track(w, f, -20, 560, 15, soil('t', (.27, .2, .125), (.34, .26, .165), (.21, .15, .09), sc=.16))
    def wagon(q):
        q.box('plank', (0, 0, 4.4), (9, 19, 1)); [q.box('plank', (s * 4.6, 0, 5), (.6, 19, 3.6)) for s in (-1, 1)]
        for y in (-6.4, 6.4):
            for s in (-1, 1): [q.beam('timber', (s * 5.6, y + math.cos(a) * 3.8, 3.8 + math.sin(a) * 3.8), (s * 5.6, y + math.cos(a + .52) * 3.8, 3.8 + math.sin(a + .52) * 3.8), .8) for a in np.arange(12) * .5236]; [q.beam('timber', (s * 5.6, y, 3.8), (s * 5.6, y + math.cos(a) * 3.7, 3.8 + math.sin(a) * 3.7), .4) for a in np.arange(8) * .785]
        n = 9; t = np.linspace(0, math.pi, n + 1)
        for a, b in zip(t[:-1], t[1:]): q.face('canvas', [(math.cos(a) * 5.2, -9.6, 8.6 + math.sin(a) * 7.4), (math.cos(b) * 5.2, -9.6, 8.6 + math.sin(b) * 7.4), (math.cos(b) * 5.2, 9.6, 8.6 + math.sin(b) * 7.4), (math.cos(a) * 5.2, 9.6, 8.6 + math.sin(a) * 7.4)][::-1])
    W_ = kit(M, wagon); more(M); H_ = figure(M, lambda F: horse(F, 'dun')); D = figure(M, lambda F: (man(F, 'wool', False, 'cap', coat='brown'), F.rod((3.3, -2.4, 2), (3.3, -2.4, 19), .2, 'wood')))
    for y in (58, 112, 170, 236): x = float(w(y)); a = -.234 * math.cos(y * .009); z = float(f(x, y)); put(W_, x, y, z, 1.1, a); [put(H_, x + s * 2.7 - math.sin(a) * 20, y + math.cos(a) * 20, z, .98, math.pi + a) for s in (-1, 1)]; put(D, x - 9, y + 4, z, 1.02, math.pi + a)
    T = trees(M, ('oak', 29), ('elm', 27), ('bush', 7)); wood(T, f, 170, (-480, 480, 50, 900), r, keep=lambda x, y: abs(x - w(y)) > 22); range_(M, soil('m', (.17, .18, .18), (.23, .24, .23), (.2, .2, .19), snow=170.), 1900, (-1700, 1700), 400, r, 19); light('SUN', (-.8, -.1, .55), (0, 0, 0), 4.6, .02, (1., .84, .6)); world((.5, .6, .8), .72); camera((-16, -26, 18), (8, 160, 22), 38)
    return dict(hy=.48, sky=dict(stops=[(0, bgr((.98, .88, .7))), (.35, bgr((.72, .78, .8))), (1, bgr((.32, .5, .7)))], seed=71, cl=(bgr((.72, .72, .78)), bgr((1., .96, .88))), cover=(.5, .7), k=.92, sun=(.08, .34, 0, bgr((1., .9, .7)), .3, .4)), fog=(850, bgr((.86, .82, .72)), .78), after=lambda im, pt, sm: birds(im, flock(.7, .2, .1, .05, 9, .009, 12), bgr((.25, .25, .28))), grade=dict(g=.82, sat=1.15, con=.25))

# ---------------------------------------------------------------- rooms for the roles, dyed in the house's colour
@sight('tent', 1800, 1200, mask=True)
def _(k, M, r):
    W, D, E, H_ = 42, 60, 17, 37
    for sx in (-1, 1):
        for j in range(16):
            for i in range(8):
                y0, y1 = -30 + (D + 40) * j / 16, -30 + (D + 40) * (j + 1) / 16; t0, t1 = i / 8, (i + 1) / 8; P = lambda t, y: (sx * W * (1 - t), y, E + (H_ - E) * t - 1.8 * math.sin(t * math.pi) * (1 + .5 * math.sin(y * .35)) + .3 * math.sin(y * 1.4 + t * 5)); k.face('canvas' if (j // 2) % 2 else 'cloth2', [P(t0, y0), P(t1, y0), P(t1, y1), P(t0, y1)][::sx])
            for i in range(4): z0, z1 = E * i / 4, E * (i + 1) / 4; Q = lambda z, y: (sx * (W + 1.2 * math.sin(y * .9)), y, z); k.face('canvas' if (j // 2) % 2 else 'cloth2', [Q(z0, y0), Q(z1, y0), Q(z1, y1), Q(z0, y1)][::sx])
    # the far end, with the flap thrown open on the camp
    e = 68
    for x0, x1 in ((-42, -9.5), (9.5, 42)): n = 14; [k.face('canvas', [(a, e + .9 * math.sin(a * .9), 0), (b, e + .9 * math.sin(b * .9), 0), (b, e, E + (H_ - E) * (1 - abs(b) / W)), (a, e, E + (H_ - E) * (1 - abs(a) / W))]) for a, b in zip(np.linspace(x0, x1, n + 1)[:-1], np.linspace(x0, x1, n + 1)[1:])]
    k.face('canvas', [(-9.5, e, 25), (9.5, e, 25), (0, e, H_ + 1)]); k.face('canvas', [(-9.5, e, 25), (0, e, H_ + 1), (-9.5, e, H_ - 4)]); k.face('canvas', [(9.5, e, 25), (9.5, e, H_ - 4), (0, e, H_ + 1)])
    for s in (-1, 1): [k.face('canvas', [(s * (9.5 - 1.2 * i), e - .6 - .5 * (i % 2), 0), (s * (9.5 - 1.2 * (i + 1)), e - .6 - .5 * ((i + 1) % 2), 3), (s * (9.5 - .5 * (i + 1)), e - .4, 12), (s * (9.5 - .5 * i), e - .4, 12)]) for i in range(4)]
    [k.beam('timber', (s * 24, y, 0), (s * 24, y, E + (H_ - E) * (1 - 24 / W)), 1.1) for s in (-1, 1) for y in (8, 46)]; k.beam('timber', (0, -30, H_ - .6), (0, e, H_ - .6), 1.2)
    # rushes and rugs, the map table, arms on their stands
    k.box('soil', (0, 20, -.6), (90, 130, .6)); k.box('banner', (0, 26, .05), (30, 60, .2)); [k.box('gold', (s * 13.4, 26, .2), (.7, 58, .12)) for s in (-1, 1)]
    k.box('plank', (0, 33, 8.6), (27, 14, 1.1)); [k.box('timber', (x, y, 0), (1.5, 1.5, 8.6)) for x in (-12, 12) for y in (28, 38)]; k.box('white', (-1, 33, 9.75), (20, 10.5, .15), Rz(3)); more(M); [k.cyl(m, (x, 33 + y, 9.9), .55, 1.9, .2, 10) for x, y, m in ((-5, 1, 'red'), (-3.2, 2, 'red'), (-4, -1.4, 'red'), (3, 1.6, 'iron'), (4.8, .4, 'iron'), (2.2, -1.8, 'iron'))]; k.cyl('gold', (10.6, 31, 9.7), .9, 3.4, .5, 12); k.cyl('white', (10.6, 31, 13.1), .55, 2.6, .5, 10); k.cyl('fire', (10.6, 31, 15.9), .3, 1.6, .03, 8); k.cyl('white', (-11, 36, 9.7), .55, 2., .5, 10); k.cyl('fire', (-11, 36, 11.9), .3, 1.5, .03, 8)
    A_ = Fig(M, Rz(24), (-24, 34, 2)); man(A_, 'banner', True, 'plate', [((-2.6, 0, 13.2), (-3.4, 0, 10.6), (-3.4, -.6, 8.4)), ((2.6, 0, 13.2), (3.4, 0, 10.6), (3.4, -.6, 8.4))], legs='brown'); k.box('timber', (-24, 34, 0), (7, 7, 2)); k.push((25, 40, 0), Rz(-26)); [k.beam('timber', (x, 0, 0), (x, 0, 11), .8) for x in (-6, 6)]; k.beam('timber', (-7, 0, 10), (7, 0, 10), .7); [k.beam('plank', (-4.8 + i * 1.6, -2, 0), (-4.8 + i * 1.6, 1, 22), .4) for i in range(7)]; [k.beam('iron', (-4.8 + i * 1.6, 1, 22), (-4.8 + i * 1.6, 1.3, 25), .7) for i in range(7)]; k.pop(); heater(Fig(M, Rz(-24), (21, 28, 5.4)), (0, 0, 0), 6.4, 8.8)
    k.box('timber', (-30, 14, 0), (13, 8, 6.4), Rz(12)); k.box('iron', (-30, 14, 5.2), (13.4, 8.4, .8), Rz(12)); k.box('timber', (31, 12, 0), (12, 26, 5)); k.box('wool', (31, 12, 5), (11.6, 25, 1.8)); k.box('red', (31, 8, 6.8), (12, 16, .6)); k.push((0, 60, 0)); cloth(k, 'banner', -22, -12.4, 27, 6, 6, 4, fold=.5); cloth(k, 'banner', 12.4, 22, 27, 6, 6, 9, fold=.5); k.pop()
    # lamps, and the camp outside
    [(k.beam('iron', (x, y, z + 3), (x, y, z + 8), .12), k.cyl('iron', (x, y, z), 1.2, .4, 1.2, 12), k.cyl('fire', (x, y, z + .5), .6, 1.9, .1, 10), k.cyl('iron', (x, y, z + 2.8), 1.2, .9, .2, 12)) for x, y, z in ((-9, 24, 23), (9, 44, 24))]; glow((-9, 24, 23), 5600, (1., .6, .27), 1.4); glow((9, 44, 24), 4600, (1., .6, .27), 1.4); glow((10.6, 30, 17), 900, (1., .6, .27), .5)
    [tent(k, x, y, 16, 20, 15, 'canvas', a) for x, y, a in ((-20, 120, 10), (22, 134, -10), (0, 170, 0))]; fire(k, (3, 98, 0), 2.4, 10, 7, 3); glow((3, 96, 7), 16000); k.box('soil', (0, 170, -.7), (300, 210, .6)); light('AREA', (0, 110, 60), (0, 50, 0), 60000, 40, (.6, .72, 1.)); world((.3, .36, .55), .35); camera((0, -28, 18), (0, 40, 13.5), 27)
    return dict(hy=.5, sky=dict(stops=[(0, bgr((.72, .46, .36))), (.5, bgr((.3, .3, .44))), (1, bgr((.14, .17, .3)))], seed=73), fog=(420, bgr((.5, .36, .33)), .55), after=None, grade=dict(g=.74, sat=1.12, con=.25, vig=.4), loose=True)

@sight('fire', 1800, 1200, mask=True)
def _(k, M, r):
    f0 = wavy(67, 2.4, 60); f = lambda X, Y: f0(X, Y) * st(18, 60, np.hypot(X, Y - 34)); ground(f, -320, 320, -30, 640, soil('g', (.06, .06, .035), (.1, .09, .05), (.13, .095, .06)), 220); c = np.array([0, 40, 0.])
    [k.box('stone', c + [math.cos(a) * 6, math.sin(a) * 6, -.3], (2.6, 2.1, 2.1), Rz(math.degrees(a) + r.normal() * 14)) for a in np.arange(12) * 2 * math.pi / 12]; [k.beam('timber', c + [math.cos(a) * 5, math.sin(a) * 5, .6], c + [0, 0, 5.4], 1.2) for a in np.arange(7) * .9]; fire(k, c + [0, 0, 1], 3.6, 22, 13, 4); [k.beam('timber', c + [x, 0, 0], c + [x * .9, 0, 17], .6) for x in (-9, 9)]; k.beam('timber', c + [-9.4, 0, 16], c + [9.4, 0, 16], .6); k.beam('iron', c + [0, 0, 16], c + [0, 0, 11], .16); k.cyl('iron', c + [0, 0, 7.4], 2.8, 3.8, 3.3, 20)
    for x, y, a, L in ((-20, 34, 68, 24), (20, 36, -66, 24), (0, 62, 2, 26)): more(M); Fig(M, Rz(a), (x, y, 0)).tube([(-L / 2, 0, 2.1), (0, .4, 2.3), (L / 2, 0, 2.)], [2.3, 2.5, 2.2], 'wood', 14)
    for x, y, a, m in ((-33, 52, 30, 'banner'), (32, 56, -34, 'wool'), (-46, 38, 70, 'moss')): G = Fig(M, Rz(a), (x, y, 0)); G.tube([(-9, 0, 1.4), (-4, 0, 1.7), (4, 0, 1.6), (9, 0, 1.2)], [2.4, 3, 2.8, 1.6], m, 14, .55); G.ball((-10.6, 0, 1.6), (2.4, 2.6, 1.4), 'wool')
    heater(Fig(M, Rz(-30) @ Rx(-12), (15.5, 27, 4.6)), (0, 0, 0), 6., 8.2); G = Fig(M, Rz(20), (-13, 24, 0)); G.ball((0, 0, 2.4), (3.2, 2.4, 2.6), 'leather'); G.tube([(-2.6, 0, 5), (0, 0, 6.2), (2.6, 0, 5)], [.4, .4, .4], 'leather', 8); k.beam('timber', (24, 30, 2), (15, 31.5, 18), .5)
    k.beam('timber', (-60, 84, 0), (-60, 84, 40), 1.); k.beam('timber', (-60, 84, 38), (-46, 84, 38), .7); k.push((-53, 83.6, 0)); cloth(k, 'banner', -5.6, 5.6, 37.6, 14, 0, 3, fold=.5); k.pop(); tent(k, 52, 96, 28, 32, 24, 'canvas', -24, band='banner'); H_ = figure(M, lambda F: horse(F, 'bay')); put(H_, -84, 104, 0, 1.6, 1.9); put(H_, -100, 116, 0, 1.5, 1.5)
    T = trees(M, ('oak', 60), ('pine', 78), ('elm', 58), ('bush', 9)); wood(T, f, 90, (-260, 260, 118, 330), r, (.85, 1.4)); [plant(T[i % 2], x, y, 0, s, x) for i, (x, y, s) in enumerate(((-104, 60, 1.25), (112, 66, 1.2), (-128, 100, 1.3), (134, 110, 1.3), (92, 112, 1.1)))]
    glow(c + [0, -3, 14], 52000, (1., .5, .18), 2.4); light('SUN', (-.35, .75, .7), (0, 0, 0), .7, .02, (.55, .7, 1.)); world((.12, .17, .32), .42); camera((0, -34, 14), (0, 60, 22), 28)
    return dict(hy=.62, sky=dict(stops=[(0, bgr((.2, .27, .4))), (.4, bgr((.09, .13, .25))), (1, bgr((.03, .045, .11)))], seed=77, cl=(bgr((.05, .07, .14)), bgr((.24, .3, .42))), cover=(.52, .74), k=.6, sun=(.7, .14, .03, bgr((.95, .95, .9)), .14, .5), stars=700), fog=(420, bgr((.1, .15, .26)), .7), after=lambda im, pt, sm: plume(im, *pt((0, 40, 16)), .55, .016, bgr((.2, .17, .2)), 6, .12, .5, bgr((1., .45, .12))), grade=dict(g=.72, sat=1.12, con=.25, vig=.45), loose=True)

@sight('way', 1800, 1200, mask=True)
def _(k, M, r):
    f0 = wavy(71, 13, 190); w = lambda Y: -4 + 30 * np.sin(Y * .0085 + .3); f = lambda X, Y: f0(X, Y) * st(14, 90, np.abs(X - w(Y))) + 34 * st(180, 700, Y); ground(f, -900, 900, -30, 1600, soil('g', (.15, .155, .07), (.22, .205, .095), (.21, .13, .13)))
    track(w, f, -34, 640, 17, soil('t', (.27, .2, .125), (.34, .26, .165), (.21, .15, .09), sc=.16))
    # a wayside shrine, a milestone, and a band's banner stuck in the verge
    k.push((38, 44, float(f(38, 44)) - 1), Rz(-16)); [k.box('stone', (0, 0, i * 1.4), (13 - i * 2.6, 11 - i * 2.4, 1.4)) for i in range(3)]; [k.box('ashlar', (x, 1.5, 4), (1.6, 5, 15)) for x in (-3.8, 3.8)]; k.box('ashlar', (0, 3.6, 4), (8, 1.4, 15)); k.roofslope('slate', (-6.4, -3, 18), (6.4, -3, 18), (6.4, 2, 24), (-6.4, 2, 24), 6); k.roofslope('slate', (6.4, 7, 18), (-6.4, 7, 18), (-6.4, 2, 24), (6.4, 2, 24), 6); k.box('stone', (0, 1.6, 4), (4.6, 2.4, 5)); k.cyl('white', (-1.2, .6, 9), .4, 1.4, .4, 8); k.cyl('fire', (-1.2, .6, 10.5), .25, 1.1, .02, 8); k.cyl('white', (1., .8, 9), .4, 2., .4, 8); k.cyl('fire', (1., .8, 11.1), .25, 1.1, .02, 8); k.pop(); glow((37, 40, 14), 1400, (1., .6, .28), .6)
    k.push((-34, 34, float(f(-34, 34)) - 1), Rz(8)); k.beam('timber', (0, 0, 0), (0, 0, 40), .9); k.beam('timber', (-.4, 0, 38), (12, 0, 38), .6); k.push((6.4, -.2, 0)); cloth(k, 'banner', -5.4, 5.4, 37.6, 13, 0, 4, fold=.6); k.pop(); k.cyl('gold', (0, 0, 40), .8, 2.4, .05, 10); k.pop(); k.push((-18, 20, float(f(-18, 20)) - 1), Rz(20)); k.box('stone', (0, 0, 0), (5, 3, 9), taper=.14); k.pop()
    T = trees(M, ('oak', 34), ('elm', 31), ('bush', 8), ('heath', 6)); wood(T, f, 260, (-560, 560, 70, 1000), r, keep=lambda x, y: abs(x - w(y)) > 26 + y * .03); plant(T[0], 78, 62, float(f(78, 62)), 1.7, 1.); plant(T[1], -86, 80, float(f(-86, 80)), 1.6, 2.)
    H = houses(M); [put(H[i % 5], x, y, float(f(x, y)) - .5, 1., a) for i, (x, y, a) in enumerate(((70, 520, .3), (96, 536, -.4), (52, 548, 1.2), (118, 520, .1)))]; g = lambda X, Y: f(X, Y); townhill(k, M, g, 210, 760, 62, r, 34, 16, 8, flags=False)
    range_(M, soil('m', (.17, .175, .19), (.23, .235, .25), (.2, .2, .2), snow=230.), 2200, (-2100, 2100), 560, r, 23); light('SUN', (.9, .3, .3), (0, 0, 0), 4., .02, (1., .7, .42)); world((.46, .52, .74), .62); camera((0, -34, 15), (2, 170, 30), 29)
    return dict(hy=.56, sky=dict(stops=[(0, bgr((1., .74, .46))), (.25, bgr((.86, .64, .52))), (.6, bgr((.5, .52, .64))), (1, bgr((.22, .32, .5)))], seed=81, cl=(bgr((.46, .4, .5)), bgr((1., .76, .56))), cover=(.46, .69), k=.88, sun=(.88, .47, .0, bgr((1., .82, .5)), .26, .7)), fog=(1050, bgr((.86, .65, .5)), .78), after=lambda im, pt, sm: birds(im, flock(.3, .22, .09, .05, 11, .007, 5), bgr((.18, .16, .2))), grade=dict(g=.8, sat=1.12, con=.24), loose=True)

# ---------------------------------------------------------------- the first page
def band(M, spots, night):
    """Five who set out together, at rest and seen from behind. They are cast like the miniatures of minis.py, each in a colour of their own."""
    import minis as q; q.mats_(M); m = N('ochre'); m.bsdf(Base_Color=(.42, .22, .045), Roughness=.9); M['ochre'] = m.m; un = q.un; down = [(-.42, .04, -1), (-.14, -.3, -1), (-.1, -.3, -1)]
    def sleeves(F, mat, w=1.2): [F.tube([x, (x + y) / 2, y], [.75, .95, w], mat, 18, 1., False) for x, y in ((F.p(f'lowerarm01.{e}'), F.p(f'wrist.{e}')) for e in 'LR')]
    def durn(F):
        F.body(1, .45, .9, .95, limbs=q.limbs([(.7, .05, -.8), (-.2, -.7, -.6), (-.5, -.5, -.2)], [(-.62, -.45, -.6), (-.05, -.55, .85), (0, -.1, 1)])); q.dressed(F, 'banner', 'hide', 'hide', 'banner', 'flesh', 'hide', loose=2); F.robe('banner', 10.8, 5.2, (2.1, 1.75), (3., 2.6), 7, .09, 10); q.belt(F, r=(2.2, 1.86)); F.cloak('fur', 5.4, 226, 3.9, 3.2, 7, .1, (.5, .4), 6, sh=(3.1, 1.8)); q.hairdo(F, True); q.helm(F, None)
        g = F.grip['R']; d = un([-.42, .72, .62]); F.tube([g - d * 2.6, g, g + d * 6.2], [.24] * 3, 'wood', 10); c = g + d * 6.4; u = un(np.cross(d, [1., 0, .2])); v = np.cross(d, u); V = np.array([c + u * x * 2.2 + v * y * 1.1 + d * z * 1.15 for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]); o = F.put(V, [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]], 'steel', False); e = o.modifiers.new('b', 'BEVEL'); e.width = .22; e.segments = 2
    def captain(F):
        F.body(1, .3, .8, .55, limbs=q.limbs([(.55, .1, -1), (.3, -.6, -.6), (.1, -.7, -.6)], [(-.6, -.35, -.75), (-.3, -.75, .6), (-.1, -.5, .8)])); q.dressed(F, 'plate', 'steel', 'plate', 'mail', 'plate', 'plate', off=.18, loose=2); F.robe('banner', 11., 5.6, (1.85, 1.5), (2.7, 2.3), 8, .1, 1); q.belt(F, r=(1.95, 1.6)); q.shoulderplates(F); q.helm(F); F.cloak('banner', 1.2, 222, 4., 3.5, 8, .13, (1., .5), 1)
        h = F.p('upperleg01.L') + [1.5, -.9, 1.4]; q.blade(F, h, (.34, .62, -1.), 10.); g = F.grip['R']; F.rod((g[0], g[1], -.3), (g[0], g[1], 30.4), .2, 'wood'); F.ball((g[0], g[1], 30.8), .5, 'gold'); u = np.linspace(0, 1, 34); v = np.linspace(0, 1, 12)[:, None]
        wind = lambda u, v, o=0.: np.stack([g[0] + .15 + 10.6 * u + 0 * v, g[1] + o + (1.1 * u + .2) * np.sin(u * 7.5 + v * 1.1), 29.6 - v * (7.6 - 1.2 * u) - 1.5 * u ** 1.5 + .35 * np.sin(u * 6 + 1)], -1); F.sheet(wind(u, v), 'banner', .1)
        a = np.linspace(0, 2 * np.pi, 49); w = np.linspace(.02, 1, 5)[:, None]; ray = .62 + .38 * (np.cos(a * 8) > 0)
        for o in (-.16, .16): [F.sheet(wind(u, e + .07 * v, o), 'ochre', .03) for e in (0, .93)]; F.sheet(wind(.45 + .17 * np.cos(a) * w * ray, .5 + .25 * np.sin(a) * w * ray, o), 'ochre', .03)
    def mage(F):
        F.body(1, .5, .35, .45, limbs=q.limbs([(.45, -.1, -1), (.1, -.5, -.9), (.05, -.5, -.9)], [(-.6, -.35, -.5), (-.35, -.6, .65), (-.2, -.5, .9)])); q.dressed(F, 'dusk', 'dusk', 'hide', 'banner', 'banner', 'flesh'); F.robe('dusk', 11., .4, (1.8, 1.5), (3.1, 2.8), 11, .1, 4); F.cloak('banner', .5, 268, 4.3, 3.9, 11, .13, (.8, .4), 5); F.hood('banner', 1.2, .9); sleeves(F, 'banner')
        g = F.grip['R']; top = np.array([g[0] - .1, g[1] - .25, 23.4]); F.tube([[g[0] + .1, g[1] + .25, -.2], g, top], [.2, .2, .24], 'wood', 10); [F.tube([top, top + [math.cos(a) * .9, math.sin(a) * .9, .7], top + [math.cos(a) * .75, math.sin(a) * .75, 1.9], top + [math.cos(a) * .15, math.sin(a) * .15, 2.7]], [.2, .15, .11, .04], 'wood', 8) for a in np.arange(4) * 1.571 + .5]; F.ball(top + [0, 0, 1.15], .78, 'spell'); light('POINT', tuple(F.P(top + [0, .2, 1.2])), (0, 0, 0), 9000. if night else 1500., .6, (.42, .74, 1.))
    def bard(F):
        F.body(0, .2, .45, .4, limbs=q.limbs([(.8, .12, -.75), (-.4, -.55, -.6), (-.7, -.4, -.1)], down)); q.dressed(F, 'dusk', 'hide', 'hide', 'cream', 'cream', 'hide'); F.robe('dusk', 10.9, 6.4, (1.7, 1.45), (2.7, 2.3), 8, .1, 18, 30); q.belt(F); F.cloak('banner', 3.8, 176, 3.4, 3.1, 7, .13, (1.2, .5), 19); q.hairdo(F, True); q.cap(F); q.lute(F); h = F.p('upperleg01.L') + [1.2, -.7, 1.2]; q.blade(F, h, (.4, .7, -1.), 9., .22)
    def ranger(F):
        F.body(1, .2, .6, .45, limbs=q.limbs([(.7, -.2, -.72), (.3, -.75, -.2), (.2, -.9, -.1)], down)); q.dressed(F, 'hide', 'moss', 'hide', 'moss', 'hide'); F.robe('hide', 10.8, 6.2, (1.8, 1.45), (2.6, 2.2), 8, .1, 2, 40); q.belt(F); F.cloak('banner', 3.2, 214, 3.4, 2.8, 8, .13, (.9, .4), 3); F.hood('banner'); o = F.p('spine01') + [-.6, 2., 0]; ax = un([-.42, .12, 1.]); F.tube([o - ax * 3.2, o + ax * 2.], [.72, .84], 'hide', 16); F.tube([o + ax * 1.8, o + ax * 2.1], [.92, .92], 'gold', 16); q.arrows(F, o + ax * 1.8, ax, 8); q.longbow(F, F.grip['L'], (-1., .3, 0), None, 15.)
    for fn, col, x, y, z, s, turn in zip((durn, captain, mage, bard, ranger), ('brown', 'red', 'blue', 'ochre', 'moss'), *zip(*spots)): fn(q.Mini({**M, 'banner': M[col]}, Rz(180 + turn), (x, y, z), s))
def first(k, M, r, night=False):
    CX = 160; mm = soil('m', (.13, .13, .15), (.19, .19, .21), (.17, .16, .16), snow=230., sc=.012); [range_(M, mm, y, x, h, r, s, .9, -112) for y, x, h, s in ((2500, (-2500, 2700), 860, 12), (4200, (-4200, 4400), 1800, 17))]
    riv = lambda Y: 60 + 130 * np.sin(Y * .0052 + .4) + 60 * np.sin(Y * .0021); f0 = wavy(83, 26, 260, 5); f = lambda X, Y: (f0(X, Y) - 10) * st(20, 170, np.abs(X - riv(Y))) - 96 + 60 * st(1200, 2200, Y) + 120 * np.exp(-(((X - CX) / 120) ** 2 + ((Y - 980) / 110) ** 2)); ground(f, -2300, 2400, 90, 2600, soil('g2', (.12, .15, .06), (.19, .2, .085), (.2, .165, .09)), 330); water(-104, -1700, 1900, 60, 2500, (.06, .1, .13), .1, .3)
    townhill(k, M, f, CX, 980, 82, r, 60, 20, 10, flags=True); [k.tower((CX + x, 980 + y, float(f(CX + x, 980 + y)) - 6), w, h, 'slate', w * 3.2, n=22, slits=False) for x, y, w, h in ((-30, -20, 8, 88), (24, 18, 9, 120), (44, -26, 7, 74))]; H = houses(M); more(M)
    lamp = lambda x, y, z, s: k.box('ember', (x, y, z), (s, s * .5, s * 1.3))
    for x, y, n in ((-190, 640, 16), (560, 1300, 14), (-420, 1250, 16), (120, 1700, 14)):
        for _ in range(n):
            a, b = x + r.normal() * 44, y + r.normal() * 34; put(H[r.integers(5)], a, b, float(f(a, b)) - .5, 1.15, r.random() * 6.3); night and lamp(a, b - 15, float(f(a, b)) + 4 + 4 * r.random(), 1.6 + y / 900)
        glow((x, y - 30, float(f(x, y)) + 34), 110000 if night else 36000, (1., .6, .3), 8)
    if night:
        for _ in range(110): a, d = r.uniform(math.pi, 2 * math.pi), 84 * r.random() ** .5; x, y = CX + math.cos(a) * d, 980 + math.sin(a) * d * .9; lamp(x, y - 9, float(f(x, y)) + r.uniform(5, 15), 2.6)
        [lamp(CX + x + w * r.uniform(-.5, .5), 980 + y - w - 1, float(f(CX + x, 980 + y)) + h * z, 2.4) for x, y, w, h in ((-30, -20, 8, 88), (24, 18, 9, 120), (44, -26, 7, 74)) for z in (.45, .62, .76)]; glow((CX, 840, 110), 900000, (1., .6, .3), 20)
    T = trees(M, ('oak', 30), ('pine', 40), ('elm', 28), ('pine', 34)); wood(T, f, 1500, (-1150, 1250, 230, 2000), r, (.9, 1.5), keep=lambda x, y: abs(x - riv(y)) > 44 and math.hypot(x - CX, y - 980) > 100 and math.sin(x * .011 + 2) + math.cos(y * .009) > -.3)
    # the crag in front, and the company on it
    g = lambda X, Y: 2.5 * np.sin(X * .07 + 1) + 1.6 * np.sin(Y * .13 + X * .05) - .0052 * np.maximum(0, X + 38) ** 2 - .9 * np.maximum(0, Y - 52) + 3; ground(g, -190, 110, -36, 96, soil('g3', (.1, .105, .055), (.15, .14, .075), (.17, .155, .135)), 200); [k.box('rock', (x, y, float(g(x, y)) - 3), (w, w * .8, h), Rz(a) @ Rx(6), taper=.35) for x, y, w, h, a in ((-96, 34, 15, 13, 20), (-118, 24, 20, 20, 50), (6, 44, 9, 7, 10), (14, 36, 7, 5, 70), (-84, 48, 8, 6, 30))]
    band(M, [(x, y, float(g(x, y)) - .1, s, a) for x, y, s, a in ((-62.5, 43, 1.08, -12), (-51.5, 47, 1.28, -6), (-39.5, 49, 1.24, 4), (-28.5, 50, 1.18, 14), (-17, 48, 1.25, 8))], night); wood(trees(M, ('heath', 5), ('bush', 6)), g, 34, (-150, -8, 4, 44), r, (.5, .9), keep=lambda x, y: y < 36)
    camera((-26, -48, 34), (40, 900, 28), 31); light('SUN', (.5, .66, .5) if night else (.62, .62, .34), (0, 0, 0), .85 if night else 5.2, .02, (.55, .7, 1.) if night else (1., .74, .46)); world((.12, .18, .38) if night else (.5, .58, .8), .55 if night else .66); air = lambda im, *a: birds(rays(im, .665, .31, 10, 170, bgr((1., .78, .46)), .2, 7, 17), flock(.3, .24, .07, .04, 13, .006, 8) + [(.44, .17, .012)], bgr((.2, .17, .2)))
    if night: return dict(hy=.43, sky=dict(stops=[(0, bgr((.3, .4, .56))), (.25, bgr((.16, .24, .44))), (.6, bgr((.07, .11, .26))), (1, bgr((.03, .045, .13)))], seed=91, cl=(bgr((.07, .1, .2)), bgr((.3, .38, .52))), cover=(.5, .74), k=.7, sun=(.665, .2, .032, bgr((.95, .96, .92)), .17, .5), stars=800, sc=.8), fog=(2500, bgr((.15, .22, .38)), .78), after=None, grade=dict(g=.72, sat=1.15, con=.24, vig=.34), loose=True)
    return dict(hy=.43, sky=dict(stops=[(0, bgr((1., .82, .55))), (.2, bgr((.95, .72, .54))), (.5, bgr((.6, .62, .7))), (1, bgr((.2, .32, .52)))], seed=91, cl=(bgr((.52, .47, .56)), bgr((1., .82, .62))), cover=(.47, .7), k=.9, sun=(.665, .31, .021, bgr((1., .9, .66)), .17, .36), sc=.8), fog=(2500, bgr((.9, .72, .56)), .8), after=air, grade=dict(g=.8, sat=1.12, con=.24, vig=.3), loose=True)
sight('title', 2400, 1500)(first); sight('title-night', 2400, 1500)(lambda k, M, r: first(k, M, r, True))

# ---------------------------------------------------------------- the ground a battle is fought on, seen from the rise behind one's own lines
def turf(name, a, b, c, d, snow=0.):
    """Open ground seen from a rise: broad patches, smaller ones in them, and worn places."""
    m = N(name); p = m.n('NewGeometry').outputs['Position']; g = m.n('SeparateXYZ'); m.set(g, 'Vector', m.n('NewGeometry').outputs['Normal']); hard = lambda v, lo, hi: m.ramp(v, [(lo, (0, 0, 0)), (hi, (1, 1, 1))])
    q = m.mix(hard(m.noise(.0042, 5, .62, p), .42, .6), a, b); q = m.mix(m.math('MULTIPLY', hard(m.noise(.017, 5, .66, p), .5, .64), .75), q, c); q = m.mix(m.math('MULTIPLY', hard(m.noise(.05, 5, .7, p), .56, .7), .8), q, d); q = m.mix(m.math('MULTIPLY', m.noise(.21, 4, .7, p), .55), q, tuple(v * .5 for v in a))
    steep = m.ramp(m.math('ADD', g.outputs[2], m.math('MULTIPLY', m.math('SUBTRACT', m.noise(.03, 5, .7, p), .5), .3)), [(.66, (1, 1, 1)), (.86, (0, 0, 0))]); q = m.mix(steep, q, (.2, .185, .165))
    if snow: f = m.math('MULTIPLY', hard(m.math('ADD', m.noise(.012, 6, .68, p), m.math('MULTIPLY', m.math('SUBTRACT', m.noise(.07, 5, .7, p), .5), .5)), .37, .47), m.ramp(g.outputs[2], [(.7, (0, 0, 0)), (.9, (1, 1, 1))])); q = m.mix(m.math('MULTIPLY', f, snow), q, m.mix(m.noise(.02, 4, .6, p), (.66, .72, .82), (.84, .86, .88)))
    m.bsdf(Base_Color=q, Roughness=.97, Specular_IOR_Level=.1, Normal=m.bump(m.noise(.5, 6, .75, p), .8, 2.2)); return m.m
def passing(im, hy, seed, k, sc=1.):
    """The shadows of clouds, lying on the ground and growing smaller towards the horizon."""
    H, W = im.shape[:2]; n = fbm(1024, 9, seed, 4); y, x = np.mgrid[:H, :W].astype(np.float32); e = (y / H - hy); d = 1 / np.maximum(e + .05, .02); q = cv2.remap(n, np.mod((x / W - .5) * d * 74 * sc + 400, 1023).astype(np.float32), np.mod(d * 60 * sc + 90, 1023).astype(np.float32), cv2.INTER_LINEAR); a = st(.46, .62, q) * st(.0, .05, e) * k; return im * (1 - a[..., None] * C(.62, .8, 1.))
def war(land, sea, k, M, r):
    """An open field between two hosts, with nobody on it yet: the land beside it, and the sky above."""
    snow = sea == 'winter'; dry = land == 'waste'; n = len(land)
    col = dict(plains=((.1, .125, .045), (.2, .2, .075), (.27, .235, .1), (.17, .125, .075)), forest=((.07, .1, .04), (.125, .15, .06), (.18, .16, .075), (.13, .095, .055)), moor=((.1, .105, .05), (.18, .135, .075), (.22, .12, .14), (.12, .09, .07)), mountain=((.1, .115, .065), (.18, .185, .11), (.26, .245, .2), (.2, .18, .15)), swamp=((.055, .075, .035), (.1, .115, .05), (.15, .14, .07), (.08, .065, .04)), waste=((.2, .115, .065), (.32, .195, .105), (.38, .27, .16), (.16, .085, .055)))[land]
    f0, f2, f1 = wavy(n * 7 + 3, 16, 210), wavy(n * 3 + 5, 5, 60), wavy(n * 5 + 1, 110, 1500); amp = dict(mountain=1.6, swamp=.5, moor=1.5).get(land, 1.); f = lambda X, Y: (f0(X, Y) + f2(X, Y) * .5) * amp * (.55 + .45 * st(150, 700, np.abs(X))) + f1(X, Y) * amp * st(1500, 3600, Y) + dict(mountain=300, moor=170, swamp=0).get(land, 100) * st(1900, 6000, Y) * (.55 + .45 * np.sin(X * .0011 + n))
    g = turf('g', *col, snow=.96 if snow else 0.); ground(f, -1500, 1500, 90, 1750, g, 340); ground(lambda X, Y: f(X, Y) - 1.5, -9000, 9000, 1700, 12000, g, 280)
    if land == 'swamp': water(-3.6, -5200, 5200, 90, 7000, (.035, .045, .04) if not snow else (.2, .25, .3), .07, .2)
    if land in ('plains', 'waste', 'forest', 'moor'): w = lambda Y: 40 + 150 * np.sin(Y * .0021 + .9) * st(150, 1000, Y); track(w, f, 95, 3600, 30, turf('t', *(((.2, .155, .1), (.25, .195, .125), (.29, .235, .155), (.15, .11, .07)) if not dry else ((.33, .21, .125), (.42, .29, .18), (.48, .35, .22), (.26, .155, .095))), snow=.55 if snow else 0.), 460)
    else: w = lambda Y: 0 * Y
    # what grows and what lies about: nothing tall where the hosts will stand, but woods beyond them
    side = lambda x, y: abs(x) > 300 + .3 * y and y > 420; far = lambda x, y: y > 1750 and abs(x - w(y)) > 70 and math.sin(x * .0031 + n) + math.sin(y * .0027 + x * .0011) > dict(forest=-.6, plains=.45, moor=1.1, mountain=.5, swamp=.7, waste=1.3)[land]
    big = dict(plains=(('oak', 100), ('elm', 92), ('oak', 84)), forest=(('oak', 128), ('pine', 180), ('elm', 118), ('pine', 150)), moor=(('dead', 80), ('pine', 92)), mountain=(('pine', 140), ('pine', 104)), swamp=(('dead', 112), ('dead', 86)), waste=(('dead', 78),))[land]; T = trees(M, *big)
    wood(T, f, dict(forest=300, plains=60, mountain=90, swamp=60).get(land, 26), (-2100, 2100, 420, 2000), r, (.75, 1.35), side); wood(T, f, dict(forest=900, plains=420, mountain=420, swamp=160, moor=60, waste=30)[land], (-4200, 4200, 1750, 5600), r, (.9, 1.6), far)
    wood(trees(M, *dict(moor=(('heath', 13), ('heath', 18), ('bush', 14)), waste=(('dead', 14),)).get(land, (('bush', 22), ('bush', 15), ('heath', 11)))), f, dict(moor=700, waste=60, swamp=320).get(land, 170), (-1500, 1500, 150, 2300), r, (.5, 1.4), lambda x, y: abs(x) > 150 + .24 * y)
    if land in ('mountain', 'waste', 'moor'):
        P = crags(M, 4)
        for c in range({'mountain': 110, 'waste': 70}.get(land, 30)): y = r.uniform(200, 3000); x = r.choice([-1, 1]) * r.uniform(250 + .3 * y, 600 + 1. * y); q = r.uniform(12, 46) * (1 + y / 1500); put(P[c % 4], x, y, float(f(x, y)) + q * .2, (q * r.uniform(.8, 1.4), q * r.uniform(.8, 1.3), q * r.uniform(.6, 1.7) * (1.7 if dry else 1.)), r.random() * 6.3)
    wood(trees(M, ('bush', 5), ('heath', 4), ('bush', 3)) if not dry else trees(M, ('dead', 8)), f, 420 if not dry else 80, (-560, 560, 130, 1500), r, (.5, 1.3))
    if land in ('plains', 'moor'): H = houses(M); [put(H[i % 5], x, y, float(f(x, y)) - .5, 1.7, a) for i, (x, y, a) in enumerate(((-820, 2300, .3), (-760, 2350, -.4), (-880, 2380, 1.2), (-700, 2290, .1), (-800, 2440, 2.), (930, 3100, .4), (1010, 3140, 1.4), (860, 3180, -.3)))]
    m = soil('m', (.17, .18, .18), (.23, .24, .22), (.2, .2, .19), snow=1100. if snow else 2100. if land == 'mountain' else 0., sc=.004) if not dry else soil('m', (.24, .15, .1), (.32, .2, .13), (.19, .12, .09), snow=1400. if snow else 0., sc=.004)
    if land == 'mountain': range_(M, m, 8200, (-8400, 8600), 2100, r, 5, .8, -60); range_(M, m, 12500, (-12500, 12500), 3700, r, 14, .8, -100)
    elif land != 'swamp': range_(M, m, 9800, (-10500, 10500), dict(plains=1050, forest=1200, moor=900, waste=1600)[land], r, dict(plains=8, forest=13, moor=21, waste=34)[land], .9, -60)
    light('SUN', (-.9, .3, .4), (0, 0, 0), (4.9 if not dry else 5.2) if not snow else 3.1, .02, (1., .84, .6) if not snow else (1., .88, .72)); world((.46, .58, .82), .6 if not snow else .72); camera((0, -40, 205), (0, 1000, -48), 24)
    sk = dict(waste=((.96, .74, .5), (.82, .58, .42), (.46, .4, .42)), swamp=((.86, .84, .68), (.66, .7, .62), (.36, .44, .44)), moor=((.95, .84, .7), (.68, .7, .76), (.32, .4, .55))).get(land, ((.97, .88, .7), (.7, .77, .8), (.29, .46, .67))) if not snow else ((.93, .88, .82), (.76, .79, .84), (.5, .58, .69)); cl = ((.6, .5, .48), (.98, .8, .62)) if dry and not snow else ((.52, .56, .54), (.9, .88, .78)) if land == 'swamp' and not snow else ((.62, .65, .72), (1., .96, .88)) if not snow else ((.66, .69, .75), (.98, .96, .94))
    air = dict(waste=(.86, .66, .5), swamp=(.72, .74, .64)).get(land, (.8, .82, .78)) if not snow else (.82, .85, .89)
    return dict(hy=.24, sky=dict(stops=[(0, bgr(sk[0])), (.4, bgr(sk[1])), (1, bgr(sk[2]))], seed=n * 13 + snow, cl=(bgr(cl[0]), bgr(cl[1])), cover=(.42, .66), k=.9, sun=(.12, .1, 0, bgr((1., .9, .7)), .3, .34), sc=.7), fog=(dict(swamp=2600, forest=5600).get(land, 7600), bgr(air), .8, .16), after=lambda im, pt, sm: birds(passing(im, .24, n * 3 + snow, .42 if not snow else .3), flock(.72, .12, .1, .04, 12, .006, n), bgr((.2, .2, .22))), grade=dict(g=.8 if not snow else .86, sat=1.18, con=.3, vig=.22), loose=True)
LANDS = ('plains', 'forest', 'moor', 'mountain', 'swamp', 'waste')
for land in LANDS:
    for sea in ('summer', 'winter'): sight(f'war-{land}-{sea}', 2000, 1250, snow=float(sea == 'winter'))(lambda k, M, r, a=land, b=sea: war(a, b, k, M, r))

def go(out, names):
    os.makedirs(out, exist_ok=True); Q = float(os.environ.get('SIZE', 1))
    for nm in names:
        if os.path.exists(f'{out}/{nm}.png') and not os.environ.get('AGAIN'): continue
        t0 = time.time(); f, W, H, o = S[nm]; W, H = int(W * Q), int(H * Q); s = reset(W, H, int(os.environ.get('SPP', 20)), transparent=True); s.cycles.adaptive_threshold = .06; s.cycles.max_bounces = 4; s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('THREADS', 3)); M = mats(o.get('snow', 0.)); m = N('cloth2'); m.bsdf(Base_Color=(.5, .43, .33), Roughness=.9); M['cloth2'] = m.m; more(M); flames(M)
        k = Kit(sum(map(ord, nm))); r = np.random.default_rng(sum(map(ord, nm))); D = f(k, M, r); k.finish(M); bpy.context.view_layer.update(); cam = s.camera; cam.data.clip_end = 20000
        def pt(p): v = world_to_camera_view(s, cam, Vector(p)); return v.x, 1 - v.y
        pts = pt; tmp = f'{out}/{nm}-raw.png'; render(tmp); t1 = time.time()
        # how far away everything is, and where the house's colour hangs
        FD = D['fog'][0]
        for x in bpy.data.materials:
            nt = x.node_tree; [nt.nodes.remove(n) for n in list(nt.nodes)]; ou = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission'); cd = nt.nodes.new('ShaderNodeCameraData'); a = nt.nodes.new('ShaderNodeMath'); a.operation = 'DIVIDE'; a.inputs[1].default_value = -FD; nt.links.new(cd.outputs['View Distance'], a.inputs[0]); b = nt.nodes.new('ShaderNodeMath'); b.operation = 'EXPONENT'; nt.links.new(a.outputs[0], b.inputs[0]); c = nt.nodes.new('ShaderNodeCombineColor'); nt.links.new(b.outputs[0], c.inputs[0]); z = nt.nodes.new('ShaderNodeNewGeometry'); y = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(z.outputs['Position'], y.inputs[0]); q = nt.nodes.new('ShaderNodeMath'); q.operation = 'MULTIPLY_ADD'; q.inputs[1].default_value = .004; q.inputs[2].default_value = .5; nt.links.new(y.outputs[2], q.inputs[0]); nt.links.new(q.outputs[0], c.inputs[1]); c.inputs[2].default_value = 1. if x.name.startswith('banner') else .45 if x.name.startswith('fire') else 0.; nt.links.new(c.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], ou.inputs[0])
        [bpy.data.objects.remove(x) for x in list(bpy.data.objects) if x.type == 'LIGHT']; world((0, 0, 0), 0); s.view_settings.view_transform = 'Raw'; s.view_settings.look = 'None'; s.cycles.samples = 6; s.cycles.use_denoising = False; s.cycles.max_bounces = 0; s.render.image_settings.color_depth = '16'; render(f'{out}/{nm}-d.png')
        im = cv2.imread(tmp, -1).astype(np.float32) / 255; d = cv2.imread(f'{out}/{nm}-d.png', -1).astype(np.float32) / 65535; a = im[..., 3:]; im = im[..., :3] / np.maximum(a, 1e-3); clear_, zz, ban = d[..., 2:3], d[..., 1:2], d[..., 0]; hot = cv2.morphologyEx(np.clip(1 - np.abs(ban - .45) / .3, 0, 1) * a[..., 0], cv2.MORPH_OPEN, np.ones((3, 3) if Q < .7 else (5, 5))); ban = np.clip((ban - .6) / .4, 0, 1)
        fog = (1 - clear_) ** 1.15 * D['fog'][2]; low = np.clip(1.25 - (zz - .5) * (D['fog'][3] if len(D['fog']) > 3 else .8) * 1.6, .35, 1.3); fog = np.clip(fog * low, 0, 1); im = mx(im, C(*D['fog'][1]), fog); sk = sky(W, H, D['hy'], **D['sky']); im = mx(sk, im, a); im = burn(im, hot, H / 800); im = bloom(im, .86, .32)
        if D.get('after'): im = D['after'](im, pts, brush.sm)
        im = grade(im, **D['grade']); im = im.astype(np.float32); K = H / 800; P = brush.paint(im, tuple((L * K, w * K, a_, b_) for L, w, a_, b_ in (((12, 4.4, .7, 0), (7, 2.5, .64, .02), (3.8, 1.4, .6, .032)) if D.get('loose') else ((10, 3.6, .7, 0), (5.6, 2.1, .64, .02), (3., 1.15, .6, .03)))), None, 7, relief=.05, base=brush.sm(im, 2.5 * K)); im = np.clip(P * .74 + im * .26, 0, 1)
        cv2.imwrite(f'{out}/{nm}.png', (im * 255).astype(np.uint8)); o.get('mask') and cv2.imwrite(f'{out}/{nm}-m.png', (np.clip(ban * a[..., 0], 0, 1) * 255).astype(np.uint8)); os.remove(f'{out}/{nm}-d.png'); print('OK', nm, 'render', round(t1 - t0), 'all', round(time.time() - t0), flush=True)
if __name__ == '__main__': go(sys.argv[1], sys.argv[2:] if sys.argv[2] != 'all' else list(S))
