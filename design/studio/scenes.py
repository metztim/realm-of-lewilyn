"""The rooms behind the people: a hall, a camp, a cell. scenes.py OUTDIR NAME WIDTH HEIGHT SAMPLES. Three steps are one metre."""
import sys, os, time; sys.path.insert(0, '/home/user/studio')
from build import *; import cv2, brush
def cloth(k, mat, x0, x1, z1, z0, y, seed=0, tail=True, fold=.22, n=26):
    """A hanging cloth, with folds, cut to a swallow's tail."""
    r = np.random.default_rng(int(abs(seed) * 10)); a = r.random() * 6; w = x1 - x0
    P = lambda u, v: np.array([x0 + w * u, y + fold * math.sin(u * 15 + a) * (.35 + v) + .1 * math.sin(v * 5 + u * 3), z1 + ((z0 - (w * .32 * abs(u - .5) * 2 if tail else 0)) - z1) * v - .12 * math.sin(u * math.pi) * (1 - v)])
    for i in range(n):
        for j in range(14): u0, u1, v0, v1 = i / n, (i + 1) / n, j / 14, (j + 1) / 14; k.face(mat, [P(u0, v1), P(u1, v1), P(u1, v0), P(u0, v0)])
def arch(k, mat, x, y0, y1, zs, r, t, wall, top, n=14):
    """A round arch in a wall along y at x, from pier to pier, with the wall above it."""
    ym = (y0 + y1) / 2; R = (y1 - y0) / 2; a = np.linspace(math.pi, 0, n + 1); pt = [(ym + math.cos(q) * R, zs + math.sin(q) * R * 1.15) for q in a]
    for (ya, za), (yb, zb) in zip(pt[:-1], pt[1:]):
        for sx in (-t / 2, t / 2): q = [(x + sx, ya, za), (x + sx, yb, zb), (x + sx, yb, top), (x + sx, ya, top)]; k.face(mat, q if sx > 0 else q[::-1], [[ya, za], [yb, zb], [yb, top], [ya, top]] if sx > 0 else [[ya, top], [yb, top], [yb, zb], [ya, za]])
        k.face('stone', [(x - t / 2, ya, za), (x - t / 2, yb, zb), (x + t / 2, yb, zb), (x + t / 2, ya, za)][::-1])
def hall(k, M):
    L, W2, HT = 78, 21, 34; N_ = 6; r = np.random.default_rng(2)
    s = 5.2
    for i in range(int(2 * W2 / s) + 1):
        for j in range(int((L + 24) / s)): k.box('flag', (-W2 + s * (i + .5), -22 + s * (j + .5), -.3 + .06 * r.random()), (s * .985, s * .985, .3))
    [k.box('banner', (0, -22 + i * 5 + 2.5, .02), (8.4, 5.02, .08)) for i in range(18)]; [k.box('gold', (x, 23, .04), (.35, 90, .09)) for x in (-3.7, 3.7)]
    ys = np.linspace(-14, L, N_ + 1)
    for sx in (-1, 1):
        x = sx * 13.5
        for i, y in enumerate(ys): k.box('stone', (x, y, 0), (5, 5, 1.6)); k.cyl('ashlar', (x, y, 1.6), 1.75, 13, 1.6, 26); k.cyl('stone', (x, y, 14.6), 1.7, 1.6, 2.7, 26); k.box('stone', (x, y, 16.2), (5.2, 5.2, 1))
        for y0, y1 in zip(ys[:-1], ys[1:]): arch(k, 'ashlar', x, y0 + 1.4, y1 - 1.4, 17.2, 0, 2.6, None, HT)
        # the aisle wall and its tall windows
        X = sx * (W2 + 1)
        for y0, y1 in zip(ys[:-1], ys[1:]):
            ym, w = (y0 + y1) / 2, 2.3
            for a0, a1, z0, z1 in ((y0, ym - w, 0, 24), (ym + w, y1, 0, 24), (ym - w, ym + w, 0, 6.5), (ym - w, ym + w, 18, 24)): k.box('ashlar', (X, (a0 + a1) / 2, z0), (2, a1 - a0, z1 - z0))
            k.beam('timber', (X, ym, 6.5), (X, ym, 18), .3); [k.beam('timber', (X, ym - w, z), (X, ym + w, z), .22) for z in (9.3, 12.2, 15.1)]
    k.box('ashlar', (0, L + 1, 0), (2 * W2 + 4, 2, HT + 14)); k.face('sky', [(-60, 40, 60), (60, 40, 60), (60, 41, 60)])
    # the roof timbers
    for y in ys:
        k.beam('timber', (-13.5, y, HT - 6), (13.5, y, HT - 6), 1.2); [k.beam('timber', (sx * 13.5, y, HT - 14), (sx * 5, y, HT - 6), 1.) for sx in (-1, 1)]; [k.beam('timber', (sx * 14, y, HT - 6), (0, y, HT + 6), 1.2) for sx in (-1, 1)]
    for sx in (-1, 1): k.face('plank', [(sx * 16, -24, HT - 7), (sx * 16, L, HT - 7), (0, L, HT + 7), (0, -24, HT + 7)]); [k.beam('timber', (sx * 14 * (1 - t), -24, HT - 5.4 + 12.4 * t), (sx * 14 * (1 - t), L, HT - 5.4 + 12.4 * t), .7) for t in (.2, .5, .8)]
    # dais, seat, and the great banner behind
    [k.box('stone', (0, L - 9 + i * 2, i * .9), (22 - i * 2, 16 - i * 3, .9)) for i in range(3)]; k.box('timber', (0, L - 4.5, 2.7), (5.4, 1, 13)); [k.box('timber', (x, L - 6.4, 2.7), (.9, 4.6, 5.2)) for x in (-2.4, 2.4)]; k.box('timber', (0, L - 6.2, 2.7), (5, 4.4, 2.8)); k.box('banner', (0, L - 5.2, 5.5), (3.8, .5, 7.6)); [k.cyl('gold', (x, L - 4.5, 15.7), .7, 1.6, .05, 12) for x in (-2.4, 2.4)]
    cloth(k, 'banner', -6, 6, 32, 12.5, L - 1.2, 5); cloth(k, 'gold', -6.5, 6.5, 32.4, 31.3, L - 1.5, 5, tail=False); [cloth(k, 'banner', x - 2.4, x + 2.4, 28, 13, L - .8, 6 + x) for x in (-10.4, 10.4)]
    for i, y in enumerate(ys[1:-1]): [cloth(k, 'banner', sx * 13.5 - 2, sx * 13.5 + 2, 15.4, 5.5, y - 2.2, i * 3 + sx) for sx in (-1, 1)] if i % 2 == 0 else None
    # candle wheels, and iron braziers by the dais
    for y in (18, 48): 
        t = np.linspace(0, 2 * math.pi, 25); z = 19.; [k.beam('iron', (math.cos(a) * 4.6, y + math.sin(a) * 4.6, z), (math.cos(b) * 4.6, y + math.sin(b) * 4.6, z), .4) for a, b in zip(t[:-1], t[1:])]; [k.beam('iron', (math.cos(a) * 4.6, y + math.sin(a) * 4.6, z), (0, y, z + 6), .16) for a in t[::6]]; k.beam('iron', (0, y, z + 6), (0, y, HT + 4), .2)
        for a in t[:-1:2]: c = (math.cos(a) * 4.6, y + math.sin(a) * 4.6, z + .2); k.cyl('white', c, .22, 1.1, .2, 8); k.cyl('fire', (c[0], c[1], z + 1.35), .17, .8, .02, 8)
    for x in (-8, 8): k.cyl('iron', (x, L - 14, 0), .4, 5, .3, 10); k.cyl('iron', (x, L - 14, 5), .8, 1.2, 1.9, 16); [k.cyl('fire', (x + r.normal() * .5, L - 14 + r.normal() * .5, 6), .6, 1.4 + r.random() * 1.6, .03, 8) for _ in range(6)]
    world((.5, .6, .8), .3); light('SUN', (1.0, .28, .78), (0, 0, 0), 7.5, math.radians(1.2), (1., .82, .56)); 
    for x in (-8, 8): light('POINT', (x, L - 15, 9), (0, 0, 0), 2600, 1.2, (1., .5, .18))
    for y in (18, 48): light('POINT', (0, y, 18.4), (0, 0, 0), 1500, 1.6, (1., .62, .28))
    light('AREA', (0, -30, 24), (0, 20, 4), 1500, 26, (1., .84, .66)); camera((0, -34, 7.4), (0, 40, 10.2), 30)
def cell(k, M):
    r = np.random.default_rng(3); s = 3.4
    for i in range(14):
        for j in range(12): k.box('stone', (-23.8 + s * (i + .5), -16 + s * (j + .5), -.3 + .14 * r.random()), (s * .97, s * .97, .3), Rz(r.normal() * 1.4))
    def rough(x0, x1, z0, z1, f):
        z = z0
        while z < z1:
            h = 1.5 + .5 * r.random(); x = x0 - r.random() * 2
            while x < x1: w = 2.2 + 2.2 * r.random(); f(max(x, x0), min(x + w, x1), z, min(h, z1 - z)); x += w
            z += h
    hole = lambda a, b, z, h: a < 3.6 and b > -3.6 and z + h > 14 and z < 20.4
    def back(a, b, z, h):
        if not hole(a, b, z, h): k.box('ashlar', ((a + b) / 2, 17.5 - .3 * r.random(), z), (b - a - .1, 2.6, h - .1))
        else:
            if a < -3.6: k.box('ashlar', ((a - 3.6) / 2, 17.5, z), (-3.6 - a, 2.6, h - .1))
            if b > 3.6: k.box('ashlar', ((b + 3.6) / 2, 17.5, z), (b - 3.6, 2.6, h - .1))
    k.push((7, 0, 0)); rough(-32, 18, 0, 30, back); [k.cyl('iron', (x, 17.2, 13), .26, 8.4, .26, 10) for x in (-2.4, -.8, .8, 2.4)]; k.beam('iron', (-3.6, 17.2, 17.4), (3.6, 17.2, 17.4), .4); k.pop()
    rough(-16, 17, 0, 30, lambda a, b, z, h: k.box('ashlar', (-20.4 + .3 * r.random(), (a + b) / 2, z), (2.6, b - a - .1, h - .1))); rough(-16, 17, 0, 30, lambda a, b, z, h: k.box('ashlar', (22.4 - .3 * r.random(), (a + b) / 2, z), (2.6, b - a - .1, h - .1))); k.box('timber', (0, 0, 30), (60, 60, 1))
    for x, y in ((-12, 16.), (-7.5, 16.)):
        k.cyl('iron', (x, y, 12), .7, .35, .7, 14)
        for i in range(17): a = i / 16; k.beam('iron', (x + .16 * (i % 2), y - .3 - .5 * math.sin(a * 3), 12 - i * .52), (x + .16 * ((i + 1) % 2), y - .3 - .5 * math.sin(a * 3), 12 - i * .52 - .62), .3)
    for i in range(1500): a, q = r.random() * 6.3, r.random() ** .6; p = np.array([-13 + math.cos(a) * q * 7, 11 + math.sin(a) * q * 4.5, .1 + .7 * r.random() * (1 - q)]); d = r.normal(size=3) * [1, 1, .16]; d /= np.linalg.norm(d); k.beam('hay', p, p + d * 1.6, .07)
    k.cyl('plank', (15, 13, 0), 1.5, 3, 1.8, 18, top='soot'); k.box('timber', (-12.5, 15, 2.6), (12, 3.6, .6)); [k.box('timber', (x, 15, 0), (.6, 3, 2.6)) for x in (-17.6, -7.4)]
    k.box('soot', (-20, 20, 0), (46, .4, 40)); k.box('soot', (30, 20, 0), (38, .4, 40)); k.box('soot', (7, 20, 0), (9, .4, 13)); k.box('soot', (7, 20, 21), (9, .4, 20)); [k.box('soot', (x, 0, 0), (.4, 44, 34)) for x in (-22.2, 24.2)]; world((.35, .45, .65), .22); light('AREA', (3.5, 34, 33), (-4, 4, 1), 95000, 3.4, (.78, .88, 1.)); light('AREA', (22, -22, 12), (0, 12, 7), 6500, 8, (1., .55, .26)); camera((0, -20, 6.4), (0, 16, 8.6), 32)
def tent(k, x, y, w, d, h, mat, rot=0, open_=True, band=None):
    k.push((x, y, 0), Rz(rot)); e = h * .34
    for sx in (-1, 1):
        for j in range(8):
            y0, y1 = -d / 2 + d * j / 8, -d / 2 + d * (j + 1) / 8; sag = lambda q: .35 * math.sin((q + d / 2) / d * math.pi * 4) ** 2
            for i in range(6): t0, t1 = i / 6, (i + 1) / 6; f = lambda t, q: (sx * (w / 2 * (1 - t) + .0), q, e + (h - e) * t - sag(q) * math.sin(t * math.pi) * .9); P = [f(t0, y0), f(t0, y1), f(t1, y1), f(t1, y0)]; k.face(band if band and j in (0, 7) else mat, P if sx > 0 else P[::-1])
            P = [(sx * (w / 2 + .3), y0, 0), (sx * (w / 2 + .3), y1, 0), (sx * w / 2, y1, e), (sx * w / 2, y0, e)]; k.face(mat, P if sx > 0 else P[::-1])
    for sx in (-1, 1): k.face(mat, [(sx * w / 2, -d / 2, 0), (sx * w / 2, -d / 2, e), (0, -d / 2, h), (sx * w * .13, -d / 2 - .6, 0)][:: -1 if sx > 0 else 1])
    k.face('soot', [(-w * .3, -d / 2 + .5, 0), (w * .3, -d / 2 + .5, 0), (0, -d / 2 + .5, h * .9)]); k.beam('timber', (0, -d / 2 - .1, 0), (0, -d / 2 - .1, h + 1.4), .4); [k.beam('hay', (sx * w / 2, q, e), (sx * (w / 2 + 4), q, 0), .1) for sx in (-1, 1) for q in (-d / 2, 0, d / 2)]; k.pop()
def camp(k, M):
    r = np.random.default_rng(5); g = 200; X, Y = np.meshgrid(np.linspace(-420, 420, g), np.linspace(-60, 700, g), indexing='ij'); nz = brush.sm(r.normal(size=(g, g)).astype(np.float32), 9); nz /= nz.std(); far = np.clip((Y - 120) / 400, 0, 1); Z = nz * .5 + far ** 1.3 * (46 + 26 * nz)
    m = N('field'); p = m.n('NewGeometry').outputs['Position']; a = m.mix(m.noise(.05, 6, .7, p), (.13, .145, .05), (.27, .24, .1)); a = m.mix(m.ramp(m.noise(.11, 5, .7, p), [(.5, (0, 0, 0)), (.66, (1, 1, 1))]), a, (.25, .18, .1)); m.bsdf(Base_Color=a, Roughness=.97, Specular_IOR_Level=.1, Normal=m.bump(m.noise(1.8, 5, .75, p), .6, .8)); mesh('field', np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1), [[i * g + j, (i + 1) * g + j, (i + 1) * g + j + 1, i * g + j + 1] for i in range(g - 1) for j in range(g - 1)], m.m)
    for x, y, w, d, h, rot, b in ((-27, 34, 17, 22, 15, 24, 1), (27, 46, 16, 20, 14, -20, 1), (-9, 74, 14, 18, 12.5, 6, 0), (-50, 70, 15, 20, 13, 18, 0), (54, 84, 15, 20, 13, -14, 0), (14, 96, 13, 17, 12, -8, 0), (-30, 112, 13, 17, 12, 10, 0), (38, 126, 13, 17, 12, -6, 0), (-70, 126, 14, 17, 12, 10, 0), (-4, 142, 12, 16, 11, 0, 0)): tent(k, x, y, w, d, h, 'canvas', rot, band='banner' if b else None)
    for x, y, h, s in ((-13.5, 22, 25, 1), (15, 27, 23, -1), (-38, 88, 24, 1), (30, 104, 24, 1)): k.beam('timber', (x, y, 0), (x, y, h), .42); k.beam('timber', (x - .4, y, h - 1), (x + s * 6.4, y, h - 1), .3); k.push((x + s * 3.4, y - .1, 0)); cloth(k, 'banner', -2.8, 2.8, h - 1.2, h - 14, 0, int(x) % 7, fold=.3); k.pop(); k.cyl('gold', (x, y, h), .4, 1.3, .03, 10)
    c = np.array([9.5, 14, 0]); [k.box('stone', c + [math.cos(a) * 2.4, math.sin(a) * 2.4, -.2], (1.1, .9, .9), Rz(math.degrees(a))) for a in np.arange(11) * 2 * math.pi / 11]; [k.beam('timber', c + [math.cos(a) * 2, math.sin(a) * 2, .3], c + [0, 0, 2.2], .5) for a in np.arange(6)]; [k.cyl('fire', c + [r.normal() * .5, r.normal() * .5, .6], .7, 1.6 + 2.2 * r.random(), .03, 8) for _ in range(9)]; [k.beam('timber', c + [x, 0, 0], c + [x * .7, 0, 6], .28) for x in (-3, 3)]; k.beam('timber', c + [-2.6, 0, 5.8], c + [2.6, 0, 5.8], .28); k.cyl('iron', c + [0, 0, 3], 1.1, 1.5, 1.3, 16)
    k.push((-16, 15, 0), Rz(20)); [k.beam('timber', (x, 0, 0), (x, 0, 5), .4) for x in (-4, 4)]; k.beam('timber', (-4.4, 0, 4.6), (4.4, 0, 4.6), .35); [k.beam('plank', (-3.4 + i * .95, -.9, 0), (-3.4 + i * .95, .5, 10.5), .22) for i in range(8)]; [k.beam('iron', (-3.4 + i * .95, .5, 10.5), (-3.4 + i * .95, .66, 11.9), .34) for i in range(8)]; k.pop(); k.box('plank', (20, 18, 0), (4, 2.6, 2.4), Rz(12)); k.box('plank', (24, 19.6, 0), (3, 2.6, 2.2), Rz(-8)); k.cyl('plank', (-24, 14, 0), 1.4, 3.4, 1.2, 18)
    T_ = [tree_mesh('oak', 3, M, 30), tree_mesh('elm', 5, M, 27), tree_mesh('pine', 6, M, 40)]
    for i in range(420):
        x, y = r.uniform(-300, 300), r.uniform(150, 420)
        if abs(x) < 30 + (y - 150) * .1 and y < 210: continue
        fi = np.clip((x + 420) / 840 * (g - 1), 0, g - 1); fj = np.clip((y + 60) / 760 * (g - 1), 0, g - 1); plant(T_[r.integers(3)], x, y, float(Z[int(fi), int(fj)]) - .6, .8 + .5 * r.random(), r.random() * 6)
    for x, y, s_ in ((-74, 58, 1.1), (78, 66, 1.15), (-92, 90, 1.2), (96, 100, 1.1)): plant(T_[0], x, y, 0, s_, x)
    sky = N('skyc'); p = sky.n('SeparateXYZ'); sky.set(p, 'Vector', sky.n('NewGeometry').outputs['Position']); e = sky.n('Emission', Strength=1.); cl = sky.n('Mapping'); sky.set(cl, 'Vector', sky.n('NewGeometry').outputs['Position']); cl.inputs['Scale'].default_value = (.004, .004, .016); g_ = sky.ramp(sky.math('MULTIPLY', p.outputs[2], .0022), [(.03, (1.0, .62, .3)), (.2, (.86, .62, .47)), (.45, (.42, .5, .6)), (.9, (.16, .25, .4))]); c_ = sky.ramp(sky.noise(1., 6, .62, cl.outputs[0]), [(.5, (0, 0, 0)), (.7, (1, 1, 1))]); sky.t.links.new(sky.mix(sky.math('MULTIPLY', c_, .7), g_, (1.05, .74, .52)), e.inputs[0]); sky.t.links.new(e.outputs[0], sky.out.inputs[0]); mesh('sky', [[-1400, 900, -50], [1400, 900, -50], [1400, 900, 900], [-1400, 900, 900]], [[0, 1, 2, 3]], sky.m)
    world((.45, .52, .7), .5); light('SUN', (-1., .1, .42), (0, 0, 0), 6.4, math.radians(2), (1., .64, .34)); light('POINT', tuple(c + [0, 0, 3]), (0, 0, 0), 2200, 1., (1., .5, .18)); camera((0, -26, 6.6), (0, 40, 10.6), 34)
if __name__ == '__main__':
    out, nm, W, H, sp = sys.argv[1], sys.argv[2], *map(int, sys.argv[3:6]); os.makedirs(out, exist_ok=True); s = reset(W, H, sp, transparent=False); s.cycles.adaptive_threshold = .06; s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('THREADS', 2)); M = mats(0.); k = Kit(3); globals()[nm](k, M); k.g.pop('sky', None); k.finish(M); t0 = time.time(); render(f'{out}/{nm}.png'); print('OK', nm, round(time.time() - t0, 1), flush=True)
    # where the house's colour hangs
    for x in bpy.data.materials: nt = x.node_tree; [nt.nodes.remove(n) for n in list(nt.nodes)]; o = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (1, 1, 1, 1) if x.name.startswith('banner') else (0, 0, 0, 1); nt.links.new(e.outputs[0], o.inputs[0])
    [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.type == 'LIGHT']; world((0, 0, 0), 0); s.view_settings.view_transform = 'Raw'; s.view_settings.look = 'None'; s.cycles.samples = 8; s.cycles.use_denoising = False; s.cycles.max_bounces = 0; render(f'{out}/{nm}-m.png')
