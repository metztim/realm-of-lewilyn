"""The open land round a holding, with its fields, mine, woods, quarry and pasture. land.py OUT.png TERRAIN SEASON [river] [WxH scale]"""
import sys, os, time; sys.path.insert(0, '/home/user/studio')
from build import *; import cv2, brush
from town import fence
T00 = time.time(); OUT, TER, SEA = sys.argv[1:4]; FIELD = bool(os.environ.get('FIELD')); SC = float(os.environ.get('SCALE', 1)); snow = 1. if SEA == 'winter' else 0.; rng = np.random.default_rng(11)
W, H, CX, CY, K = int(2400 * SC), int(1500 * SC), 1200 * SC, 700 * SC, 3 * SC; EXT = 540.; N_ = 2700
if FIELD: W, H, CX, CY, N_ = int(1900 * SC), int(1120 * SC), 950 * SC, 560 * SC, 1500   # an empty field for a host to stand on, seen from the same height
wp = lambda sx, sy: np.array([(sx / 3 + sy / 1.5) / 2, (sx / 3 - sy / 1.5) / 2])   # picture steps from the middle -> ground (x east, y north)
AT = dict(mine=wp(-400, -400), wood=wp(-60, -490), quarry=wp(450, -455), farm=wp(-235, 555), herd=wp(430, 425))
if FIELD: AT = {n_: np.array([4000. + 400 * i, 4000.]) for i, n_ in enumerate(AT)}
ax = (np.arange(N_) + .5) / N_ * 2 * EXT - EXT; GX, GY = np.meshgrid(ax, -ax); GX, GY = GX.astype(np.float32), GY.astype(np.float32)   # row 0 is the far north
def fbm(cells, seed, oct=5, n=N_):
    r = np.random.default_rng(seed); o = np.zeros((n, n), np.float32); a = 1.; t = 0
    for i in range(oct): c = int(cells * 2 ** i) + 3; 
    for i in range(oct): c = min(n, int(cells * 2 ** i) + 3); o += a * cv2.resize(r.random((c, c)).astype(np.float32), (n, n), interpolation=cv2.INTER_CUBIC); t += a; a *= .55
    return o / t
st = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
def seg(pts, X=None, Y=None):
    if X is None: q = seg(pts, cv2.resize(GX, None, fx=.2, fy=.2, interpolation=cv2.INTER_AREA), cv2.resize(GY, None, fx=.2, fy=.2, interpolation=cv2.INTER_AREA)); return cv2.resize(q.astype(np.float32), (N_, N_), interpolation=cv2.INTER_LINEAR)
    X = GX if X is None else X; Y = GY if Y is None else Y; d = np.full(X.shape, 1e9, np.float32)
    for (x0, y0), (x1, y1) in zip(pts[:-1], pts[1:]): dx, dy = x1 - x0, y1 - y0; t = np.clip(((X - x0) * dx + (Y - y0) * dy) / (dx * dx + dy * dy), 0, 1); d = np.minimum(d, np.hypot(X - x0 - t * dx, Y - y0 - t * dy))
    return d
def curve(P, n=14):
    P = np.array(P, float); P = np.r_[[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]]; o = []
    for i in range(1, len(P) - 2): o += [.5 * ((2 * P[i]) + (-P[i-1] + P[i+1]) * t + (2 * P[i-1] - 5 * P[i] + 4 * P[i+1] - P[i+2]) * t * t + (-P[i-1] + 3 * P[i] - 3 * P[i+1] + P[i+2]) * t ** 3) for t in np.arange(n) / n]
    return np.array(o + [P[-2]])
road = curve([(0, -118), (0, -180), (4, -250), (-6, -330), (3, -430), (0, -560)]); fa, he = AT['farm'], AT['herd']
lane = curve([(2, -168), (30, -172), (fa[0] - 34, fa[1] + 34)]); lane2 = curve([(2, -172), (60, -140), (120, -110), (he[0] - 52, he[1] - 10)])
river = curve([wp(*p) for p in ((150, -900), (205, -640), (225, -480), (300, -330), (500, -225), (760, -140), (1000, -90), (1500, 60))])
clear = lambda X, Y: (((np.abs(X + Y) * 3 / 520) ** 4 + (np.abs(X - Y) * 1.5 / 470) ** 4) ** .25 - 1) * 150   # steps, about, beyond the part of the picture where the host stands
if FIELD: road, lane, lane2, river = (q + 9000. for q in (road, lane, lane2, river))
PAL = dict(plains=((.15, .19, .055), (.24, .24, .085), (.1, .14, .045)), forest=((.1, .135, .045), (.16, .17, .06), (.075, .095, .035)), deep=((.07, .1, .04), (.11, .125, .05), (.05, .065, .03)), hills=((.17, .19, .075), (.25, .23, .1), (.115, .13, .055)), mountain=((.17, .175, .1), (.24, .22, .15), (.12, .125, .08)), moor=((.17, .145, .08), (.24, .15, .15), (.1, .1, .055)), swamp=((.1, .125, .055), (.15, .15, .065), (.06, .08, .04)), waste=((.31, .235, .14), (.4, .31, .19), (.22, .16, .095)))[TER]
C = lambda c: np.array(c, np.float32)
n1, n2, n3 = fbm(9, 1), fbm(40, 2, 5), fbm(300, 3, 3); mx = lambda a, b, t: a * (1 - t[..., None]) + b * t[..., None]
T = mx(mx(C(PAL[0]) * np.ones((N_, N_, 3), np.float32), C(PAL[1]), st(.47, .62, n1)), C(PAL[2]), st(.5, .68, n2) * .75); T *= (.72 + .56 * n3)[..., None]
if TER in ('plains', 'hills'): h = st(.0, .5, np.abs(np.sin((GX * .8 + GY * .6) * .55 + 6 * n1))); T *= (.93 + .07 * h)[..., None]
R = np.hypot(GX, GY) if not FIELD else np.full_like(GX, 1e4); water = np.zeros((N_, N_), np.float32)
if snow: sw = np.clip(.93 - .75 * st(.52, .74, n2) * (.5 + n3), 0, 1); T = mx(T * .8, C((.76, .79, .85)) * np.ones_like(T), sw)
# the land's own patterns
print("base", round(time.time() - T00, 1), flush=True); rows = lambda x, y, ang, w: .5 + .5 * np.sin((x * math.cos(ang) + y * math.sin(ang)) * 2 * math.pi / w)
fields = []
def field(cx, cy, w, d, ang, kind, tilt=0):
    global T
    a = math.radians(ang); u = (GX - cx) * math.cos(a) + (GY - cy) * math.sin(a); v = -(GX - cx) * math.sin(a) + (GY - cy) * math.cos(a); e = np.maximum(np.abs(u) / (w / 2), np.abs(v) / (d / 2)); m = st(1.0, .985, e + .012 * (n2 - .5)); c = dict(wheat=(.52, .36, .1), rye=(.4, .31, .12), green=(.17, .23, .06), plough=(.2, .13, .075), stubble=(.44, .35, .18))[kind]
    q = rows(0, v, math.pi / 2, 1.9 if kind != 'plough' else 2.4); c = C(c) * (.72 + .5 * q * (.6 + .8 * n3) + .5 * (n2 - .5))[..., None]
    if snow: c = mx(c * .7, C((.76, .79, .85)) * np.ones_like(T), np.clip(.35 + .6 * q + .7 * (n2 - .5), 0, .96) if kind != 'wheat' else np.clip(.55 + .5 * q, 0, .96))
    T = mx(T, c, m); return m
ph = lambda pts, w, soft=1.5, wob=3.: st(w + soft, w - soft * .2, seg(pts) + (n2 - .5) * wob)
F = AT['farm']; kinds = ['wheat', 'plough', 'wheat', 'green', 'wheat', 'rye', 'wheat', 'stubble']; FW, FD = 118, 11.6
for i, k in enumerate(kinds): fields.append((k, field(F[0] + 8, F[1] + 40 - i * FD, FW, FD - 1.1, 0, k)))
if TER == 'plains':
    for cx, cy, w, d, a, k in ((-300, -95, 90, 60, 12, 'wheat'), (-205, -110, 60, 70, 8, 'green'), (-300, -190, 100, 80, -4, 'plough'), (-170, -230, 80, 90, 5, 'rye'), (150, 300, 90, 70, 10, 'wheat'), (250, 260, 70, 80, 14, 'green'), (330, 40, 80, 90, 4, 'rye'), (300, -260, 120, 90, -8, 'wheat'), (180, -330, 110, 70, -3, 'green'), (-110, -330, 90, 70, 3, 'wheat'), (30, 340, 80, 90, 8, 'plough'), (400, 150, 90, 80, 10, 'wheat')): field(cx, cy, w, d, a, k)
earth = C((.27, .195, .115)) * (.7 + .6 * n2 + .3 * (n3 - .5))[..., None]; 
if snow: earth = mx(earth * .75, C((.7, .72, .77)) * np.ones_like(T), np.clip(.55 * st(.4, .66, n2) + .3 * n3, 0, 1))
inn = st(127, 121, R + (n2 - .5) * 9); yard = st(.44, .66, fbm(16, 8)); T = mx(T, mx(earth, T * .9, yard * st(60, 112, R) * .75), inn)
out_ = st(172, 128, R + (n2 - .5) * 40) * (1 - inn); T = mx(T, earth, out_ * .55)
for p, w in ((road, 6.2), (lane, 3.2), (lane2, 3.2)): d = seg(p); T = mx(T, earth * 1.12, ph(p, w)); T *= (1 - .3 * np.exp(-((d - w * .42) / .55) ** 2) * (d < w))[..., None]
if FIELD: T = mx(T, earth, st(.42, .66, fbm(16, 8)) * st(20, -60, clear(GX, GY)) * .6)
def patch(c, r, k=1., col=None): global T; d = np.hypot(GX - c[0], GY - c[1]); m = st(r, r * .72, d + (n2 - .5) * r * .5) * k; T = mx(T, earth if col is None else C(col) * (.7 + .6 * n2)[..., None], m)
patch(AT['mine'] + [16, -44], 36, .9, (.17, .14, .11) if not snow else (.35, .34, .34)); patch(AT['quarry'] + [14, -40], 40, .9, (.42, .38, .31) if not snow else (.6, .6, .62)); patch(AT['wood'] + [18, -34], 24, .8); patch(AT['herd'], 34, .35)
if TER == 'swamp':
    keepoff = clear(GX, GY) - 14 + (n1 - .5) * 130 if FIELD else np.minimum.reduce([R - 150] + [np.hypot(GX - q[0], GY - q[1]) - 74 for q in AT.values()] + [seg(road) - 16, seg(lane2) - 10]); pool = st(.53, .56, fbm(13, 21, 4)) * st(0, 14, keepoff); T = mx(T, T * .5, st(.5, .55, fbm(13, 21, 4)) * st(-4, 10, keepoff)); water = np.maximum(water, pool)
def ice(T, water): return mx(T, C((.5, .6, .68)) * np.ones_like(T), water * .5) if snow and water.max() > 0 else T
_d = seg(river) + (n2 - .5) * 5; T2 = mx(T, earth * .7, st(14.5, 9.5, _d)); water2 = np.maximum(water, st(9.1, 8.2, _d)); T, T2 = ice(T, water), ice(T2, water2)
print("tex", round(time.time() - T00, 1), flush=True)
def zone_free(X, Y):
    if FIELD: return clear(X, Y)
    o = np.hypot(X, Y) - 158
    for k, q in AT.items(): o = np.minimum(o, np.hypot(X - q[0], Y - q[1]) - (72 if k == 'farm' else 56))
    return np.minimum(o, np.minimum(seg(road, X, Y) - 14, seg(lane2, X, Y) - 10) if 1 else o)
g = 361; gx = np.linspace(-EXT, EXT, g); HX, HY = np.meshgrid(gx, gx, indexing='ij'); fz = zone_free(HX, HY); hn = cv2.resize(fbm(7, 31, 4), (g, g)).T[:, ::-1]; amp = dict(plains=9, forest=12, deep=14, hills=62, mountain=46, moor=26, swamp=3, waste=20)[TER]
Z = amp * np.clip((hn - .38) * 2.2, 0, 1.4) * st(0, 95, fz)
Z *= st(8, 46, seg(river, HX, HY))

def grid(A):
    A = A.tolist(); st_ = 2 * EXT / (g - 1)
    def f(p): u, v = (p[0] + EXT) / st_, (p[1] + EXT) / st_; i, j = min(g - 2, max(0, int(u))), min(g - 2, max(0, int(v))); a, b = min(1, max(0, u - i)), min(1, max(0, v - j)); return (A[i][j] * (1 - b) + A[i][j + 1] * b) * (1 - a) + (A[i + 1][j] * (1 - b) + A[i + 1][j + 1] * b) * a
    return f
zi = grid(Z); zat = lambda x, y: float(zi((x, y)))
s = reset(W, H, int(os.environ.get('SPP', 14)), transparent=False); s.cycles.adaptive_threshold = .05; s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('THREADS', 2)); M = mats(snow)
im = bpy.data.images.new('ground', N_, N_, alpha=True, float_buffer=True); A = np.dstack([T, water]).astype(np.float32)[::-1]; A2 = np.dstack([T2, water2]).astype(np.float32)[::-1]; im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; im.pixels.foreach_set(A.ravel()); im.update()
m = N('ground'); ti = m.n('TexImage'); ti.image = im; ti.extension = 'EXTEND'; p = m.n('NewGeometry').outputs['Position']; mp = m.n('Mapping'); m.set(mp, 'Vector', p); mp.inputs['Scale'].default_value = (1 / (2 * EXT),) * 3; mp.inputs['Location'].default_value = (.5, .5, 0); m.set(ti, 'Vector', mp.outputs[0]); wat = ti.outputs['Alpha']; bmp = m.bump(m.noise(.9, 5, .7, p), .35, 1.2); wc = (.05, .085, .085) if not snow else (.33, .42, .5); m.bsdf(Base_Color=m.mix(wat, ti.outputs['Color'], wc), Roughness=m.math('SUBTRACT', .96, m.math('MULTIPLY', wat, .8)), Specular_IOR_Level=m.math('ADD', .15, m.math('MULTIPLY', wat, .5)), Normal=bmp)
gm = mesh('ground', np.stack([HX.ravel(), HY.ravel(), Z.ravel()], 1), [[i * g + j, (i + 1) * g + j, (i + 1) * g + j + 1, i * g + j + 1] for i in range(g - 1) for j in range(g - 1)], m.m)
# ---- rock
m = N('rock'); p = m.n('NewGeometry').outputs['Position']; rc = dict(waste=(.4, .27, .16), moor=(.25, .23, .2)).get(TER, (.31, .29, .265)); mz = m.n('Mapping'); m.set(mz, 'Vector', p); mz.inputs['Scale'].default_value = (.12, .12, .5); a = m.mix(m.noise(1., 6, .7, mz.outputs[0]), tuple(c * .42 for c in rc), tuple(min(1, c * 1.45) for c in rc)); nz = m.n('SeparateXYZ'); m.set(nz, 'Vector', m.n('NewGeometry').outputs['Normal']); top = m.ramp(m.math('ADD', nz.outputs[2], m.math('MULTIPLY', m.math('SUBTRACT', m.noise(.25, 4, .6, p), .5), .5)), [(.5 if snow or TER == 'mountain' else .72, (0, 0, 0)), (.68 if snow or TER == 'mountain' else .9, (1, 1, 1))]); hz = m.n('SeparateXYZ'); m.set(hz, 'Vector', p); f = m.math('MULTIPLY', top, 1. if snow else (m.ramp(m.math('MULTIPLY', hz.outputs[2], .01), [(.42, (0, 0, 0)), (.62, (1, 1, 1))]) if TER == 'mountain' else .7)); a = m.mix(f, a, (.8, .83, .88) if snow or TER == 'mountain' else tuple(c * 1.0 for c in PAL[0])); m.bsdf(Base_Color=a, Roughness=.95, Specular_IOR_Level=.15, Normal=m.bump(m.noise(.35, 6, .72, p), .8, 2.2)); M['rock'] = m.m
from mathutils import noise as mn
def crag(x, y, r, h, seed, z=None, squash=1., sub=5):
    v, f = blob(1., sub if r < 45 else 6, 0, 1, 0); o = np.array([seed * 7.7, seed * 3.3, 1.]); a = np.arctan2(v[:, 1], v[:, 0]); rr = np.hypot(v[:, 0], v[:, 1]); up = np.clip(v[:, 2], 0, 1)
    rid = np.array([mn.ridged_multi_fractal(Vector(q * 1.25 + o), .9, 2.1, 6, 1., 2.) for q in v]); rid = (rid - rid.mean()) / rid.std(); prof = 1 - np.clip(rr, 0, 1); prof = np.where(v[:, 2] > 0, up ** 1.25, v[:, 2] * .2); zz = prof * h * (1 + .17 * rid) ; b = 1 + .1 * rid; V = np.stack([x + v[:, 0] * r * b * (1.08 - .72 * np.clip(up, 0, 1) ** 1.1 * (up > .25) - .0), y + v[:, 1] * r * squash * b * (1.08 - .72 * up ** 1.1 * (up > .25)), (zat(x, y) if z is None else z) + zz], 1); return mesh('crag', V, f, M['rock'], smooth=r > 45)
def boulder(x, y, r, seed): v, f = blob(r, 2, .55, 1.3, seed, (1.15, .95, .7)); return mesh('b', v + [x, y, zat(x, y) + r * .2], f, M['rock'], smooth=False)
_crag = crag
if FIELD: crag = lambda *a, **q: None
k = Kit(5)
# ---- the mine
q = AT['mine']; MH = dict(mountain=1.5, hills=1.1).get(TER, .85); [crag(q[0] + dx, q[1] + dy, r, h * MH, sd) for dx, dy, r, h, sd in ((2, 16, 30, 44, 1), (-34, 20, 24, 27, 2), (30, 30, 24, 30, 3), (-10, 46, 28, 36, 4), (28, 4, 11, 9, 5), (-40, 0, 10, 8, 6))]
k.push((q[0] + 2, q[1] - 20, 0)); k.box('soot', (0, 6, 0), (9, 8, 10)); [k.beam('timber', (x, 1, 0), (x * .82, 1, 11), 1.5) for x in (-5.6, 5.6)]; k.beam('timber', (-6.6, .6, 11), (6.6, .6, 11), 1.7); k.box('plank', (0, 4, 11.4), (15, 11, .7)); [k.box('plank', (x, 6, 0), (1.6, 10, 11.4)) for x in (-6.4, 6.4)]; [k.beam('timber', (x, 1, 11), (x, 9, 13), 1.) for x in (-6, 0, 6)]
[k.beam('iron', (x, 2, .5), (x, -34, .5), .35) for x in (-1.7, 1.7)]; [k.beam('timber', (-2.8, y, .2), (2.8, y, .2), .6) for y in np.arange(-33, 2, 2.6)]; k.box('iron', (0, -17, 1), (4.2, 6, .6)); k.box('plank', (0, -17, 1.4), (4.6, 6.4, 3.2), taper=-.12); k.pop()
for i in range(70): a, u = rng.random() * 6.3, rng.random() ** .5; boulder(q[0] + 24 + math.cos(a) * 9 * u, q[1] - 48 + math.sin(a) * 7 * u, .8 + 1.4 * rng.random() + (1 - u) * 2.4, i)
k.push((q[0] - 30, q[1] - 34, 0), Rz(-6)); k.house(13, 9, 6, 6, 'shingle', 'plank', win=1, chimney=1); k.pop()
# ---- the quarry
q = AT['quarry']; [crag(q[0] + dx, q[1] + dy, r, h, sd) for dx, dy, r, h, sd in ((-6, 34, 42, 40, 11), (36, 26, 26, 32, 12), (-42, 22, 24, 28, 13))]
def cut(cx, cy, w, d, h, n):
    sx = w / n
    for i in range(n):
        for j in range(max(1, int(d / 7))): hh = h * (1 - .22 * rng.random() * (rng.random() < .35)); k.box('ashlar' if rng.random() < .8 else 'stone', (cx - w / 2 + sx * (i + .5), cy - d / 2 + 7 * (j + .5), 0), (sx * .985, 6.9, hh))
k.push((q[0], q[1], 0)); cut(0, 16, 58, 14, 30, 9); cut(-3, 2, 50, 14, 19, 8); cut(-6, -10, 38, 7, 9, 6)
for i in range(16): k.box('ashlar', (-24 + rng.random() * 50, -20 - rng.random() * 16, 0), (4.4, 3.2, 2.8), Rz(rng.normal() * 25))
[k.box('ashlar', (14 + i * 4.8, -36, 0), (4.4, 3.4, 3)) for i in range(3)]; k.box('ashlar', (16.4, -36, 3), (4.4, 3.4, 3)); c = np.array([27., -16, 0]); [k.beam('timber', c + [x, y, 0], c + [0, 0, 25], .9) for x, y in ((-6, -4), (6, -4), (0, 7))]; k.beam('timber', c + [2, 2, 20], c + [-15, -7, 30], 1.); k.beam('iron', c + [-15, -7, 30], c + [-15, -7, 13], .25); k.box('ashlar', c + [-15, -7, 9.6], (4.6, 3.6, 3.2)); k.pop()
# ---- the woods' edge
q = AT['wood']; k.push((q[0] + 14, q[1] - 40, 0)); [[k.beam('timber', (-10 + i * 2.3 + j * 1.15, -7, 1.2 + j * 2), (-10 + i * 2.3 + j * 1.15, 6, 1.2 + j * 2), 2.) for i in range(5 - j)] for j in range(3)]; [k.cyl('timber', (8 + rng.random() * 22, -10 + rng.random() * 22, 0), 1.2, 1.4, 1.1, 12, top='hay') for _ in range(9)]; k.pop(); k.push((q[0] - 24, q[1] - 40, 0), Rz(8)); k.house(12, 9, 6, 7, 'thatch', 'plank', win=1, chimney=1); k.pop()
# ---- the farm
k.push((F[0] - 40, F[1] + 60, 0), Rz(4)); k.house(20, 11, 7, 8.5, 'thatch', win=3); k.pop(); k.push((F[0] - 12, F[1] + 62, 0), Rz(-86)); k.house(18, 13, 9, 9.5, 'shingle', 'plank', win=0, chimney=0, frame=False); k.pop(); fence(k, (F[0] - 54, F[1] + 48), (F[0] - 24, F[1] + 48)) if 0 else None
mc = np.array([F[0] + 34, F[1] + 66, 0]); k.push(mc); k.cyl('stone', (0, 0, 0), 7, 3, 6.8, 30); k.cyl('white', (0, 0, 3), 6.4, 19, 4.6, 30); k.cyl('shingle', (0, 0, 21.6), 5.6, 8, .1, 30); k.box('timber', (0, -5, 19.5), (1.4, 4.5, 1.4)); k.push((0, -5.4, 0)); k.doorway(0, 2.6, 5); k.pop(); k.pop()
wheat = [i for i, (kk, _) in enumerate(fields) if kk in ('wheat', 'rye') and not FIELD]
if not snow:
    # standing corn, as a coat of stalks
    v, fcs = [], []; n = 0
    for i in wheat:
        cy = F[1] + 40 - i * FD; cut_ = {2: .55, 6: .35}.get(i, 1.)
        for _ in range(9000): x = F[0] + 8 - FW / 2 + 1 + rng.random() * (FW * cut_ - 2); y = cy + (rng.integers(6) - 2.5) * 1.62 + rng.normal() * .35; h = 2.1 + rng.random() * .9; a = rng.random() * 3.14; dx, dy = math.cos(a) * .34, math.sin(a) * .34; lx, ly = rng.normal() * .3 + .25, rng.normal() * .3; v += [[x - dx, y - dy, 0], [x + dx, y + dy, 0], [x + dx * 1.3 + lx, y + dy * 1.3 + ly, h], [x - dx * 1.3 + lx, y - dy * 1.3 + ly, h]]; fcs.append([n, n + 1, n + 2, n + 3]); n += 4
    m = N('corn'); pz = m.n('SeparateXYZ'); p = m.n('NewGeometry').outputs['Position']; m.set(pz, 'Vector', p); m.bsdf(Base_Color=m.mix(m.math('MULTIPLY', pz.outputs[2], .42), (.25, .17, .06), m.mix(m.noise(.5, 4, .7, p), (.5, .33, .09), (.72, .53, .2))), Roughness=.9, Specular_IOR_Level=.1); mesh('corn', v, fcs, m.m, smooth=False)
    for i, x0 in ((2, .2), (6, -.12)):
        for j in range(5 if i == 2 else 8): k.cyl('hay', (F[0] + 8 + FW * x0 + j * 8 , F[1] + 40 - i * FD + rng.normal() * 1.4, 0), 1.9, 4.6, .5, 11, cap=False)
# ---- the pasture
q = AT['herd']; PW, PD = 96, 74; cs = [(q[0] - PW/2, q[1] - PD/2), (q[0] + PW/2, q[1] - PD/2), (q[0] + PW/2, q[1] + PD/2), (q[0] - PW/2, q[1] + PD/2)]; [fence(k, (*a, 0), (*b, 0), 4.2) for a, b in zip(cs, cs[1:] + cs[:1])]; k.push((q[0] - 32, q[1] + 25, 0)); k.house(20, 11, 6.5, 6.5, 'shingle', 'plank', win=0, chimney=0, frame=False); k.pop(); k.box('plank', (q[0] + 4, q[1] + 24, 0), (12, 3, 2)); k.box('blue', (q[0] + 4, q[1] + 24, 1.4), (11, 2, .7)); k.cyl('hay', (q[0] + 34, q[1] + 24, 0), 5.5, 5, 4.6, 20); k.cyl('hay', (q[0] + 34, q[1] + 24, 5), 4.7, 5, .3, 20)
crag = _crag
if FIELD: k = Kit(5)
print("sites", round(time.time() - T00, 1), flush=True)
TR = {n_: [tree_mesh(kk, 3 + i * 7, M, h) for i in range(3)] for n_, kk, h in (('oak', 'oak', 27), ('elm', 'elm', 25), ('pine', 'pine', 33), ('bush', 'bush', 7), ('heath', 'heath', 5.5), ('dead', 'dead', 22))}
if snow: TR['oak'] = TR['oak'][:1] + TR['dead'][:2]; TR['elm'] = TR['dead']
put = lambda n_, x, y, sc=1.: plant(TR[n_][rng.integers(3)], x, y, zat(x, y) - .4, sc * (.78 + .44 * rng.random()), rng.random() * 6.28)
mixw = dict(plains=(('oak', .55), ('elm', .35), ('bush', .1)), forest=(('oak', .45), ('pine', .35), ('elm', .15), ('bush', .05)), deep=(('pine', .72), ('oak', .28)), hills=(('oak', .5), ('pine', .3), ('bush', .2)), mountain=(('pine', .9), ('bush', .1)), moor=(('heath', .84), ('dead', .06), ('pine', .1)), swamp=(('dead', .3), ('bush', .4), ('elm', .3)), waste=(('dead', .5), ('bush', .5)))[TER]
def kindof(): r = rng.random(); 
def pick():
    r = rng.random()
    for n_, w in mixw:
        if r < w: return n_
        r -= w
    return mixw[0][0]
q = AT['wood']; done = []
for _ in range(3000):
    a, u = rng.random() * 6.283, rng.random() ** .5; x, y = q[0] - 4 + math.cos(a) * u * 52, q[1] + 10 + math.sin(a) * u * 38
    if y < q[1] - 26 or any((x - c) ** 2 + (y - d) ** 2 < 74 for c, d in done): continue
    done.append((x, y)); put(('pine' if rng.random() < .6 else 'oak') if TER not in ('plains', 'hills') else ('oak' if rng.random() < .6 else 'pine'), x, y, .95)
    if len(done) > 46: break
dens = dict(plains=150, forest=900, deep=1150, hills=300, mountain=420, moor=900, swamp=420, waste=150)[TER]; pc = cv2.resize(fbm(12, 77, 3), (g, g)).T; pi = grid(pc); rv = seg(river, HX, HY); ri = grid(rv); fi = grid(fz); wi = lambda x, y: water[int(np.clip((EXT - y) / (2 * EXT) * N_, 0, N_ - 1)), int(np.clip((x + EXT) / (2 * EXT) * N_, 0, N_ - 1))]; cnt = 0; cells = {}
for _ in range(dens * 40):
    if cnt >= dens: break
    sx, sy = rng.uniform(-1230, 1230), rng.uniform(-760, 900); x, y = wp(sx, sy)
    if max(abs(x), abs(y)) > EXT - 6: continue
    n_ = pick(); big = n_ in ('oak', 'elm', 'pine'); sp = dict(oak=14, elm=14, pine=11, bush=8, heath=5.5, dead=14)[n_] * (1.7 if TER == 'plains' and rng.random() < .3 else 1)
    if big and any(abs(sx - zx) < w and -h < sy - zy < h + 95 for zx, zy, w, h in ((-235, 555, 330, 170), (430, 425, 290, 150), (-400, -400, 190, 60), (450, -455, 190, 60))): continue
    if big and abs(sx) < 560 and 0 < sy < 400 * math.sqrt(1 - (sx / 560) ** 2): continue
    if fi((x, y)) < (9 if big else 3) or ri((x, y)) < (17 if big else 12) or wi(x, y) > .1: continue
    if TER in ('forest', 'deep') and pi((x, y)) < .44: continue
    if TER in ('plains', 'hills', 'waste', 'swamp', 'mountain') and pi((x, y)) < .53 and rng.random() < .9: continue
    if TER == 'plains' and any(T_.any() for T_ in ()): continue
    key = (int(x // 16), int(y // 16)); near = [c for i in (-1, 0, 1) for j in (-1, 0, 1) for c in cells.get((key[0] + i, key[1] + j), [])]
    if any((x - a) ** 2 + (y - b) ** 2 < sp * sp for a, b in near): continue
    cells.setdefault(key, []).append((x, y)); put(n_, x, y); cnt += 1
print('trees', cnt, round(time.time() - T00, 1), flush=True)
# a few by the houses, inside the wall's shade and along the road
for x, y in ((-14, -190), (14, -215), (-13, -262), (15, -292), (-14, -330), (F[0] - 62, F[1] + 52), (F[0] + 58, F[1] + 60)): put('oak' if TER not in ('waste', 'moor') else 'bush', x, y, .72)
if TER in ('hills', 'mountain', 'moor', 'waste'):
    for i in range(140): x, y = wp(rng.uniform(-1200, 1200), rng.uniform(-740, 850)); (fi((x, y)) > 4 and ri((x, y)) > 13) and boulder(x, y, 1.4 + 3.4 * rng.random() ** 2, 200 + i)
if TER == 'mountain': [crag(*wp(a, b), r, h, sd) for a, b, r, h, sd in ((-830, -560, 78, 130, 21), (-1010, -330, 70, 100, 22), (-640, -700, 66, 100, 23), (860, -560, 80, 135, 24), (1060, -300, 66, 96, 25), (690, -720, 66, 90, 26), (-1080, 120, 50, 60, 27), (1080, 160, 52, 70, 28), (0, -800, 70, 80, 29))]
if TER == 'waste': [crag(*wp(a, b), r, h, sd) for a, b, r, h, sd in ((-900, -480, 48, 48, 31), (900, -500, 52, 60, 32), (1000, 260, 34, 36, 33), (-980, 200, 36, 34, 34))]
k.finish(M); sun(snow); isocam(CX, CY, W, H, K)
print("built", round(time.time() - T00, 1), flush=True)
def painted(im):
    im = im[..., :3].astype(np.float32) / 255; g = np.clip(im + (im - brush.sm(im, 7)) * .25, 0, 1); P = brush.paint(g, ((7, 2.9, .72, 0), (4, 1.5, .66, .03)), None, 5, relief=.05, base=brush.sm(g, 1.2)); return (np.clip(P * .5 + g * .5, 0, 1) * 255).astype(np.uint8)
t0 = time.time(); base = os.path.splitext(OUT)[0]; render(base + '-raw.png'); cv2.imwrite(base + '.png', painted(cv2.imread(base + '-raw.png'))); print('OK', TER, SEA, round(time.time() - t0, 1), flush=True)
if FIELD: sys.exit()
# the same land again with its river, only where the river runs
t0 = time.time(); X0, X1, Y1 = int(1290 * SC), W, int(760 * SC); im.pixels.foreach_set(A2.ravel()); im.update(); r = s.render; r.use_border = True; r.use_crop_to_border = True; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = X0 / W, X1 / W, 1 - Y1 / H, 1.; render(base + '-river-raw.png'); q = painted(cv2.imread(base + '-river-raw.png')); yy, xx = np.mgrid[:q.shape[0], :q.shape[1]].astype(np.float32); sx, sy = (xx + X0 - CX) / SC, (yy - CY) / SC; al = st(25, 15, seg(river, (sx / 3 + sy / 1.5) / 2, (sx / 3 - sy / 1.5) / 2)); cv2.imwrite(base + '-river.png', np.dstack([q, (al * 255).astype(np.uint8)])); print('OK river', TER, SEA, round(time.time() - t0, 1), flush=True)
