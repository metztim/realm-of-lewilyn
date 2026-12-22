"""Soldiers, beasts and a camp's gear, each rendered from behind (b) and from in front (f). troop.py OUTDIR name... | all"""
import sys; sys.path.insert(0, '/home/user/studio')
from build import *; import town
A = {}; town.A = A; town.PPU = 4.5; FINE = town.FINE = ((3.4, 1.3, .6, .0), (2., .75, .6, .02))
mn = np.array
def frame(d): d = d / np.linalg.norm(d); a = np.cross(d, [0, 0, 1.] if abs(d[2]) < .9 else [1., 0, 0]); a /= np.linalg.norm(a); return a, np.cross(d, a)
class Fig:
    """A figure facing -y, about 18 units tall, built of soft limbs, turned as a whole."""
    def __init__(s, M, R, at=(0, 0, 0), k=1.): s.M, s.R, s.at, s.k = M, R, mn(at, float), k
    def P(s, v): return (np.asarray(v, float) * s.k) @ s.R.T + s.at
    def put(s, v, f, mat, smooth=True, **q): return mesh('p', s.P(v), f, s.M[mat], smooth, **q)
    def tube(s, pts, r, mat, n=12, flat=1., caps=True):
        p = mn(pts, float); r = np.broadcast_to(mn(r, float), (len(p),)); V = []; c = np.arange(n) * 2 * np.pi / n; a = None
        if caps: d0, d1 = p[0] - p[1], p[-1] - p[-2]; d0 /= np.linalg.norm(d0); d1 /= np.linalg.norm(d1); p = np.r_[[p[0] + d0 * r[0] * .95, p[0] + d0 * r[0] * .6], p, [p[-1] + d1 * r[-1] * .6, p[-1] + d1 * r[-1] * .95]]; r = np.r_[r[0] * .15, r[0] * .78, r, r[-1] * .78, r[-1] * .15]
        for i in range(len(p)):
            d = p[min(i + 1, len(p) - 1)] - p[max(i - 1, 0)]; d /= np.linalg.norm(d)
            a = frame(d)[0] if a is None else a - d * (a @ d); a /= np.linalg.norm(a); b = np.cross(d, a); V.append(p[i] + (np.cos(c)[:, None] * a * flat + np.sin(c)[:, None] * b) * r[i])
        V = np.concatenate(V); m = len(p); return s.put(V, [[i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j] for i in range(m - 1) for j in range(n)] + [list(range(n))[::-1], [(m - 1) * n + j for j in range(n)]], mat)
    def lathe(s, prof, mat, rip=0., nr=9, n=40, seed=0, sub=1):
        c = np.arange(n) * 2 * np.pi / n; V = []; z0 = prof[0][0]
        for z, rx, ry, *o in prof: cx, cy, w = (list(o) + [0, 0, 0])[:3]; q = 1 + rip * w * np.sin(c * nr + seed + .6 * np.sin(c * 2)); V.append(np.stack([cx + np.cos(c) * rx * q, cy + np.sin(c) * ry * q, 0 * c + z], 1))
        m = len(V); return s.put(np.concatenate(V), [[i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j] for i in range(m - 1) for j in range(n)] + [[(m - 1) * n + j for j in range(n)]], mat, sub=sub)
    def ball(s, c, r, mat, amp=0., seed=0, sub=3): v, f = blob(1., sub, amp, 1.4, seed); return s.put(v * mn(r, float) + mn(c, float), f, mat)
    def slab(s, pts, th, mat): p = mn(pts, float); n = np.cross(p[1] - p[0], p[2] - p[0]); n = n / np.linalg.norm(n) * th / 2; m = len(p); return s.put(np.r_[p + n, p - n], [list(range(m)), [m + i for i in range(m)][::-1]] + [[i, m + i, m + (i + 1) % m, (i + 1) % m] for i in range(m)], mat, False)
    def rod(s, a, b, r, mat, r1=None): return s.tube([a, b], [r, r if r1 is None else r1], mat, 8)
    def fuse(s, parts, mat, vox=.28, disp=0.):
        """Limbs melted into one hide."""
        V, F, n = [], [], 0
        for o in parts: m = o.data; v = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', v); V.append(v.reshape(-1, 3)); F += [[i + n for i in p.vertices] for p in m.polygons]; n += len(m.vertices); bpy.data.objects.remove(o)
        o = mesh('hide', np.concatenate(V), F, s.M[mat]); r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = vox * s.k; r.use_smooth_shade = True; q = o.modifiers.new('s', 'SMOOTH'); q.iterations = 5; q.factor = .5; return o
def more(M):
    def plain(name, c, var=.3, sc=.8, rough=.85, bump=.2, metal=0., spec=.3):
        if name in M: return
        m = N(name); p = m.n('NewGeometry').outputs['Position']; f = m.ramp(m.noise(sc, 5, .65, p), [(.3, (0, 0, 0)), (.7, (1, 1, 1))]); m.bsdf(Base_Color=m.mix(f, tuple(x * (1 - var) for x in c), tuple(min(1, x * (1 + var)) for x in c)), Roughness=rough, Metallic=metal, Specular_IOR_Level=spec, Normal=m.bump(m.noise(3.5, 4, .7, p), bump, .25)); M[name] = m.m
    plain('skin', (.62, .37, .25), .08); plain('steel', (.5, .51, .54), .2, .6, .34, .05, .75); plain('mail', (.2, .205, .22), .45, 6., .5, .7, .5); plain('leather', (.2, .105, .05), .35); plain('wool', (.5, .43, .32), .2); plain('wood', (.3, .185, .09), .3); plain('brown', (.24, .15, .08), .3); plain('moss', (.09, .13, .05), .35); plain('gold', (.75, .47, .13), .15, 1., .35, .1, .8)
    plain('bay', (.21, .095, .045), .35, .5, .55, .1); plain('grey', (.36, .34, .32), .35, .4, .6, .1); plain('dun', (.36, .24, .13), .3, .5, .6, .1); plain('mane', (.03, .022, .018), .3); plain('bear', (.1, .06, .035), .4, 1.6, .95, .9); plain('wolf', (.17, .165, .17), .55, 1.2, .95, .9); plain('scale', (.12, .2, .07), .5, 1.4, .4, .5); plain('belly', (.45, .4, .2), .2); plain('troll', (.2, .25, .16), .35, .5, .8, .6); plain('ogre', (.42, .27, .18), .3, .5, .75, .4); plain('ash', (.32, .3, .33), .3); plain('black', (.02, .02, .024), .4, 1., .7); plain('rust', (.25, .12, .06), .5, 1.2, .6, .4, .4); plain('bone', (.6, .54, .42), .2); plain('feather', (.3, .2, .13), .5, 1.6, .9, .6); plain('straw', (.62, .46, .2), .25)
    for n_, c, e in (('glow', (.45, .85, 1.), 5.), ('ember', (1., .3, .04), 1.7), ('ghost', (.35, .6, .75), .55)):
        if n_ not in M: m = N(n_); x = m.n('Emission', Color=c, Strength=e); m.t.links.new(x.outputs[0], m.out.inputs[0]); M[n_] = m.m
    if 'pale' not in M: m = N('pale'); m.bsdf(Base_Color=(.35, .45, .5), Roughness=.6, Emission_Color=(.3, .6, .75), Emission_Strength=.25); M['pale'] = m.m
def heater(F, c, w, h, mat='banner', rim='steel', yaw=0., tilt=0.):
    u = [(-.5, .5), (0, .54), (.5, .5), (.5, .05), (.36, -.25), (0, -.55), (-.36, -.25), (-.5, .05)]; R = Rz(yaw) @ Rx(tilt); c = mn(c, float); P = lambda k, y: [c + R @ mn([a * w * k, y - .22 * w * (1 - (2 * a) ** 2) * k, b * h * k]) for a, b in u]
    F.slab(P(1., 0), .3, rim); F.slab(P(.88, -.16), .28, mat); F.slab([c + R @ mn([a * w * .8, -.22 * w - .34, b * h * .8]) for a, b in ((-.07, .5), (.07, .5), (.07, -.55), (-.07, -.55))], .1, 'white')
def roundel(F, c, r, mat='banner', yaw=0.): t = np.arange(20) * 2 * np.pi / 20; c = mn(c, float); R = Rz(yaw); q = lambda k, y: [c + R @ mn([math.cos(a) * r * k, y, math.sin(a) * r * k]) for a in t]; F.slab(q(1, 0), .4, 'wood'); F.slab(q(.86, -.2), .3, mat); F.ball(c + R @ mn([0, -.5, 0]), (r * .24, .5, r * .24), 'steel')
def sword(F, h, d, L=7.4): h, d = mn(h, float), mn(d, float); d /= np.linalg.norm(d); a = frame(d)[0]; F.rod(h - d * 1.1, h + d * .5, .22, 'leather'); F.rod(h + d * .55 - a * 1.1, h + d * .55 + a * 1.1, .2, 'gold'); F.slab([h + d * .6 - a * .36, h + d * .6 + a * .36, h + d * L * .9 + a * .26, h + d * L, h + d * L * .9 - a * .26], .16, 'steel')
def spear(F, a, b, pen=None):
    a, b = mn(a, float), mn(b, float); d = (b - a) / np.linalg.norm(b - a); F.rod(a, b, .2, 'wood'); F.tube([b, b + d * .9, b + d * 2.2], [.14, .42, .04], 'steel', 8, .5, False)
    if pen: F.slab([b - d * .4, b - d * 2.9, b - d * 1.8 + [3.9, .5, 0]], .12, pen)
def man(F, body='banner', mailed=True, helm='kettle', arms=None, coat=None, legs='brown', hem=5.2, cloak=None, big=1., riding=False, belt='leather', sleeve=None, bare=False):
    """legs and boots, a surcoat with folds, sleeves, a head and what covers it"""
    sl = sleeve or ('mail' if mailed else body)
    if not riding:
        for s, y in ((-1, -.9), (1, .8)): F.tube([(s * 1.25, 0, 8.4), (s * 1.6, y - .5, 4.6), (s * 1.75, y + .2, 1.3)], [1.15, .92, .66], legs if not mailed else 'mail'); F.tube([(s * 1.75, y + .2, 3.4), (s * 1.75, y + .25, 1.), (s * 1.85, y - .6, .55), (s * 1.9, y - 1.5, .42)], [.86, .78, .62, .4], 'leather')
        F.lathe([(hem, 2.75, 2.2, 0, 0, 1), (hem + 1.6, 2.45, 1.95, 0, 0, .7), (8.9, 1.95, 1.5, 0, 0, .1), (9.4, 1.95, 1.5), (11.6, 2.4 * big, 1.65 * big), (13.3, 2.5 * big, 1.5 * big), (14.3, 1.7, 1.1), (14.8, .8, .8)], body, .13)
        if mailed: F.lathe([(hem - 1.3, 2.35, 1.9, 0, 0, .5), (hem + .4, 2.3, 1.9), (hem + 2, 2., 1.7)], 'mail', .05)
    else:
        for s in (-1, 1): F.tube([(s * 1., .2, 8.7), (s * 2.7, -1.9, 7.2), (s * 3., -1.2, 3.8)], [1.15, .95, .65], legs if not mailed else 'mail'); F.tube([(s * 3., -1.2, 5.), (s * 3., -1.2, 3.4), (s * 3.05, -2.4, 2.7)], [.85, .75, .42], 'leather')
        F.lathe([(7.6, 2.7, 2.3, 0, .3, 1), (8.9, 1.95, 1.6), (9.4, 1.95, 1.5), (11.6, 2.4, 1.65), (13.3, 2.5, 1.5), (14.3, 1.7, 1.1), (14.8, .8, .8)], body, .1)
    F.lathe([(8.8, 2.05, 1.6), (9.5, 2.05, 1.6)], belt)
    for (sh, el, ha) in (arms or [((-2.6, 0, 13.2), (-3.6, -.4, 10.6), (-3.1, -2.4, 9.4)), ((2.6, 0, 13.2), (3.6, -.2, 10.6), (3.2, -2.4, 9.6))]): F.tube([sh, (mn(sh) + el) / 2, el, ha], [.98, .82, .72, .55], sl); F.ball(ha, .55, 'leather' if mailed else 'skin')
    F.tube([(0, 0, 14.2), (0, -.05, 15.2)], [.75, .68], 'mail' if mailed else 'skin'); F.ball((0, -.1, 16.45), (1.02, 1.14, 1.3), 'skin')
    if helm in ('kettle', 'nasal', 'great', 'plate'): F.ball((0, .12, 16.2), (1.2, 1.22, 1.35), 'mail') if helm != 'plate' else 0
    if helm == 'kettle': F.lathe([(16.8, 2.05, 2.1), (17.05, 1.95, 2.0), (17.15, 1.28, 1.35), (17.9, 1.15, 1.2), (18.5, .55, .6), (18.65, .1, .1)], 'steel')
    if helm == 'nasal': F.lathe([(16.5, 1.3, 1.38), (17.2, 1.28, 1.36), (18.1, .95, 1.0), (18.9, .25, .25), (19.1, .05, .05)], 'steel'); F.rod((0, -1.42, 17.), (0, -1.5, 15.8), .16, 'steel')
    if helm == 'great': F.lathe([(14.7, 1.15, 1.3), (15.2, 1.4, 1.55), (17.4, 1.4, 1.5), (18., 1.2, 1.25), (18.1, .2, .2)], 'steel'); F.slab([(-1.3, -1.45, 16.9), (1.3, -1.45, 16.9), (1.3, -1.45, 16.65), (-1.3, -1.45, 16.65)], .3, 'black'); F.tube([(0, .1, 18.1), (0, .6, 19.4), (0, 1.9, 19.7), (0, 3., 18.5)], [.2, .55, .5, .1], 'banner', 8)
    if helm == 'plate': F.lathe([(14.6, 1.25, 1.3), (15.3, 1.3, 1.45), (16.8, 1.35, 1.5), (18.1, .95, 1.0), (18.7, .2, .2)], 'steel'); F.slab([(-1.1, -1.42, 16.7), (1.1, -1.42, 16.7), (1.1, -1.42, 16.5), (-1.1, -1.42, 16.5)], .25, 'black')
    if helm in ('hood', 'mosshood'): m = coat or ('moss' if helm == 'mosshood' else body); F.lathe([(13.2, 2.75, 1.95, 0, 0, .6), (14.4, 1.75, 1.45, 0, .1, .2), (15.2, 1.25, 1.35, 0, .25), (16.4, 1.35, 1.35, 0, .45), (17.5, 1.05, 1.15, 0, .5), (18.2, .35, .5, 0, 1.)], m, .08)
    if helm == 'cap': F.lathe([(16.9, 1.2, 1.3), (17.4, 1.22, 1.3), (18., .8, .9), (18.2, .1, .1)], coat or 'leather'); F.ball((0, .45, 16.5), (1.1, 1., 1.15), 'brown')
    if helm == 'hair': F.ball((0, .4, 16.8), (1.2, 1.15, 1.25), 'brown', .15)
    if cloak: F.lathe([(3.2, 3.3, 1.5, 0, 1.5, 1), (7, 2.9, 1.3, 0, 1.3, .8), (11, 2.7, 1.1, 0, .9, .3), (13.6, 2.3, 1.1, 0, .5), (14.4, 1.2, .9, 0, .3)], cloak, .12, 7, seed=2)
def bow(F, h, L=11.): h = mn(h, float); t = np.linspace(-1, 1, 11); F.tube([h + [0, .9 * (x * x) * 1.6 - .3 * (abs(x) > .9), x * L / 2] for x in t], .12 + .16 * (1 - np.abs(t)), 'wood', 8); F.rod(h + [0, 1.45, -L / 2 + .3], h + [0, 1.45, L / 2 - .3], .045, 'bone')
def quiver(F, mat='leather'): F.tube([(1.5, 1.9, 9.4), (-.9, 2.1, 14.2)], [.72, .8], mat, 10); [F.rod((-1 + dx, 2.1 + dy, 14.4), (-1.6 + dx, 2.2 + dy, 16.2), .16, 'white') for dx, dy in ((-.35, 0), (.3, .2), (0, -.3), (.1, .35))]
def horse(F, coat='bay', cape=None):
    a = [F.tube([(0, 6.4, 8.3), (0, 3.6, 8.5), (0, 0, 8.), (0, -3.2, 8.4), (0, -5., 9.2)], [1.9, 2.25, 2.15, 2.2, 1.7], coat, 16), F.tube([(0, -4.4, 9.4), (0, -6.4, 12.2), (0, -7.4, 14.2)], [1.75, 1.25, .95], coat, 14, .8), F.tube([(0, -7.1, 14.5), (0, -8.7, 13.6), (0, -10.3, 12.2)], [1.05, .85, .62], coat, 12, .8)]
    for x, y, l in ((-1.15, -4.1, 1), (1.15, -3.8, -1), (-1.2, 5.6, -1), (1.2, 6., 1)): b = y > 0; a.append(F.tube([(x, y, 7.6), (x * 1.08, y + (.7 if b else -.2) - .3 * l, 4.4), (x * 1.08, y + (.2 if b else 0) + .2 * l, 1.2), (x * 1.08, y - .4 + .2 * l, .4)], [1.35 if b else 1.05, .62, .42, .58], coat, 10))
    F.fuse(a, coat); [F.tube([(x, -7.1, 15.2), (x * 1.3, -7., 16.3)], [.32, .06], coat, 8) for x in (-.5, .5)]; [F.tube([(x * 1.08, y, 1.), (x * 1.08, y, .1)], [.5, .62], 'black', 8, 1, False) for x, y in ((-1.15, -4.3), (1.15, -4.), (-1.2, 5.6), (1.2, 6.))]
    F.tube([(0, -3.6, 11.8), (0, -5.2, 13.4), (0, -6.3, 15.), (0, -7.4, 15.6)], [.35, .62, .6, .3], 'mane', 8, .5); F.tube([(0, 7.9, 9.4), (0, 9.4, 8.4), (0, 9.7, 5.), (0, 9.4, 3.)], [.4, .8, .75, .15], 'mane', 10); F.tube([(-.92, -8.2, 14.2), (0, -8.7, 14.75), (.92, -8.2, 14.2)], .13, 'leather', 6); F.lathe([(9.6, 2.2, 2.7, 0, .2), (10.5, 1.7, 2.3, 0, .2), (10.8, 1., 1.6, 0, .2)], 'leather' if not cape else cape)
    if cape: F.lathe([(3.4, 3., 7.8, 0, .9, 1), (6., 2.9, 7.5, 0, .9, .8), (8.8, 2.65, 7.2, 0, .9, .3), (10.2, 1.9, 6.4, 0, .9), (10.7, .7, 4.8, 0, .9)], cape, .07, 15, 64); F.tube([(0, -4.6, 9.6), (0, -6.5, 12.3), (0, -7.4, 14.4)], [2., 1.5, 1.15], cape, 14, .85); F.tube([(0, -7.2, 14.6), (0, -8.8, 13.7)], [1.18, .95], cape, 12, .85)
def quad(F, mat, L=9., H=6.5, bulk=1., head=1., snout=1., tail=2., hump=0., ears=True, eye=None):
    b = bulk; a = [F.tube([(0, L * .5, H), (0, L * .2, H + .1), (0, -L * .15, H + .2 + hump * .6), (0, -L * .42, H + .3 + hump)], [1.7 * b, 1.85 * b, 1.95 * b, 1.75 * b], mat, 16), F.tube([(0, -L * .45, H + .5 + hump), (0, -L * .72, H + 1.3 + hump * .7)], [1.5 * b, 1.15 * b * head], mat, 12), F.ball((0, -L * .82, H + 1.5 + hump * .6), (1.25 * head * b, 1.4 * head * b, 1.15 * head * b), mat), F.tube([(0, -L * .9, H + 1.2 + hump * .6), (0, -L * .9 - 2.1 * snout, H + .6 + hump * .6)], [.8 * head * b, .45 * head * b], mat, 10)]
    for x, y, l in ((-1, -L * .34, 1), (1, -L * .3, -1), (-1, L * .42, -1), (1, L * .47, 1)): x *= b * 1.05; bk = y > 0; a.append(F.tube([(x, y, H - .2), (x * 1.1, y + (.7 if bk else -.3) - .5 * l, H * .5), (x * 1.1, y + .5 * l, .9), (x * 1.1, y - .9 + .5 * l, .4)], [1.15 * b, .72 * b, .5 * b, .5 * b], mat, 10))
    if tail: a.append(F.tube([(0, L * .55, H + .4), (0, L * .55 + tail * .7, H - .4), (0, L * .55 + tail, H - 2.2)], [.5, .75, .15], mat, 10))
    if ears: [a.append(F.tube([(x * head * b, -L * .76, H + 2.2 + hump * .6), (x * 1.25 * head * b, -L * .74, H + 3.3 + hump * .6)], [.45 * head * b, .12], mat, 8)) for x in (-.7, .7)]
    F.fuse(a, mat, .24); F.ball((0, -L * .9 - 2.2 * snout, H + .75 + hump * .6), .3 * head * b, 'black')
    if eye: [F.ball((x * head * b, -L * .92, H + 1.9 + hump * .6), .2, eye) for x in (-.55, .55)]
def brute(F, mat, k=1., club=True, eye='ember'):
    a = [F.lathe([(6., 2.4, 2.1), (8., 3.2, 2.7, 0, -.2), (11, 3.6, 2.8, 0, -.3), (13.6, 3.7, 2.4, 0, .1), (15.4, 2.2, 1.7, 0, -.4), (16., .8, .8, 0, -.7)], mat, 0, sub=0), F.ball((0, -1.7, 15.9), (1.5, 1.6, 1.5), mat), F.tube([(0, -2.4, 15.4), (0, -3.2, 15.)], [1., .75], mat)]
    for s in (-1, 1): a += [F.tube([(s * 1.7, 0, 7), (s * 2.1, -.7, 3.8), (s * 2.2, .2, .9), (s * 2.3, -1.3, .5)], [1.7, 1.25, .95, .7], mat), F.tube([(s * 3.2, 0, 13.6), (s * 4.9, -.4, 9.8), (s * 4.6, -2.6, 6.4)], [1.55, 1.15, 1.], mat), F.ball((s * 4.6, -2.8, 5.9), 1.15, mat)]
    F.fuse(a, mat, .3); F.lathe([(4.2, 2.9, 2.6, 0, 0, 1), (6.4, 2.8, 2.5, 0, 0, .4), (7.4, 2.9, 2.6)], 'leather', .16); [F.ball((x, -2.85, 16.3), .22, eye) for x in (-.55, .55)]; [F.tube([(x, -3.2, 14.9), (x * 1.2, -3.6, 15.9)], [.2, .04], 'bone', 6) for x in (-.5, .5)]
    if club: F.tube([(4.6, -2.8, 4.4), (4.9, -3.4, 8.6), (5.3, -4.2, 13.4)], [.45, .7, 1.3], 'wood')
def two(name, w=34, up=30, dn=16):
    """registers a figure from behind and from in front"""
    def deco(fn):
        for side, a in (('b', 225 + 24), ('f', 45 - 22)): A[f'{name}-{side}'] = (lambda k, M, a=a, fn=fn: (more(M), fn(lambda at=(0, 0, 0), turn=0., s=1.: Fig(M, Rz(a + turn), at, s))), w, int(up * 1.55), dn)
        return fn
    return deco
RIGHTUP = ((2.6, 0, 13.2), (3.7, -.6, 11.), (3.2, -2.3, 12.4)); LSH = ((-2.6, 0, 13.2), (-3.5, -.9, 10.8), (-2.2, -2.8, 10.6))
@two('militia')
def _(f): F = f(); man(F, 'wool', False, 'cap', [LSH, RIGHTUP], coat='banner', legs='brown', hem=6.); F.lathe([(12.6, 2.7, 1.9, 0, 0, .5), (14.2, 1.8, 1.4), (14.8, 1.1, 1.1)], 'banner', .08); spear(F, (3.3, -2.5, .2), (3., -2.2, 20.5))
@two('spearmen', up=34)
def _(f): F = f(); man(F, 'banner', True, 'kettle', [LSH, RIGHTUP]); spear(F, (3.3, -2.5, .2), (3., -2.2, 22.5)); heater(F, (-2.7, -3.3, 10.), 4.4, 6., yaw=-16)
@two('swordsmen')
def _(f): F = f(); man(F, 'banner', True, 'nasal', [LSH, ((2.6, 0, 13.2), (4.1, .1, 11.6), (3.9, -1.7, 13.6))]); sword(F, (3.9, -1.8, 13.7), (.25, -.15, 1.)); heater(F, (-2.7, -3.3, 9.8), 4.6, 6.6, yaw=-16)
@two('archers')
def _(f): F = f(); man(F, 'banner', False, 'hood', [((-2.6, 0, 13.2), (-3.9, -1., 12.), (-4.2, -3., 11.4)), ((2.6, 0, 13.2), (3.5, .3, 11.), (2.9, -1.8, 10.2))], coat='leather', sleeve='wool', hem=6.); bow(F, (-4.2, -3.2, 11.2), 12.5); quiver(F)
@two('wardens')
def _(f): F = f(); man(F, 'banner', False, 'mosshood', [((-2.6, 0, 13.2), (-3.9, -1., 12.), (-4.2, -3., 11.4)), ((2.6, 0, 13.2), (3.5, .3, 11.), (2.9, -1.8, 10.2))], cloak='moss', sleeve='brown'); bow(F, (-4.2, -3.2, 11.2), 12.5); quiver(F)
@two('riders', 52, 48, 26)
def _(f): F = f(); horse(F, 'bay'); R = f((0, 0, 0)); R.at = mn([0, 0, 2.7]); man(R, 'banner', True, 'nasal', [LSH, RIGHTUP], riding=True); spear(R, (3.4, -1.6, 3.5), (3.4, -3.6, 23.), 'banner'); roundel(R, (-3.1, -2.8, 10.4), 2.3, yaw=-40)
@two('knights', 52, 48, 26)
def _(f): F = f(); horse(F, 'grey', 'banner'); R = f(); R.at = mn([0, 0, 2.9]); man(R, 'banner', True, 'great', [LSH, RIGHTUP], riding=True); spear(R, (3.4, 1.2, 6.5), (3.4, -4.6, 25.), 'white'); heater(R, (-3.1, -2.6, 10.8), 4.2, 5.6, yaw=-40)
@two('guards', up=36)
def _(f):
    F = f(); man(F, 'banner', True, 'plate', [LSH, RIGHTUP], cloak='banner'); F.lathe([(9.6, 2.05, 1.62), (11.6, 2.55, 1.85), (13.2, 2.6, 1.7), (14.2, 1.7, 1.2)], 'steel'); [F.ball((x, 0, 13.5), (1.2, 1.2, .95), 'steel') for x in (-2.7, 2.7)]; F.rod((3.3, -2.5, .2), (3., -2.2, 21.), .22, 'wood'); F.slab([(3., -2.2, 19.6), (3., -4.6, 20.2), (3., -4.3, 16.6), (3., -2.2, 17.4)], .2, 'steel'); F.tube([(3., -2.2, 21), (3., -2.2, 23.6)], [.3, .04], 'steel', 8)
@two('raiders')
def _(f):
    F = f(); man(F, 'leather', False, 'hood', [LSH, ((2.6, 0, 13.2), (4.1, .1, 11.6), (3.9, -1.7, 13.6))], coat='bear', legs='black', sleeve='ash', hem=6.4); F.ball((0, .2, 13.9), (3., 2., 1.1), 'bear', .25, 3); F.lathe([(9.8, 2.1, 1.62), (10.6, 2.25, 1.68)], 'banner'); F.rod((3.7, -1.4, 9.6), (4.3, -2.2, 18.), .22, 'wood'); F.slab([(4.2, -2., 17.6), (4.2, -4.8, 18.6), (4.2, -4.6, 15.), (4.1, -2., 16.2)], .22, 'steel'); roundel(F, (-2.9, -3.2, 10.2), 2.5, 'rust', -16)
@two('bandit')
def _(f): F = f(); man(F, 'brown', False, 'hood', [LSH, ((2.6, 0, 13.2), (4.1, .1, 11.6), (3.9, -1.7, 13.6))], coat='moss', legs='brown', sleeve='wool', hem=6.); sword(F, (3.9, -1.8, 13.7), (.25, -.15, 1.), 5.6); quiver(F)
@two('bear', 46, 34, 24)
def _(f): quad(f(s=1.35), 'bear', 9.5, 6.2, 1.35, .95, .9, 0, .5)
@two('wolf', 42, 26, 22)
def _(f): quad(f(s=1.), 'wolf', 9., 6.2, .9, .95, 1.25, 3.6, .3, True, 'ember')
@two('troll', 48, 44, 22)
def _(f): brute(f(s=1.7), 'troll', club=False)
@two('ogre', 48, 44, 22)
def _(f): brute(f(s=1.6), 'ogre')
@two('spider', 48, 24, 26)
def _(f):
    F = f(s=1.15); F.fuse([F.ball((0, 4.4, 5.), (3.4, 4., 3.1), 'black'), F.ball((0, -.6, 4.4), (2., 2.2, 1.6), 'black')], 'black'); F.ball((0, 5.2, 7.2), (1.3, 2., 1.2), 'rust', .1); [F.ball((x, -2.6, 4.9 + z), .28, 'ember') for x, z in ((-.5, 0), (.5, 0), (-.9, .5), (.9, .5))]
    for s in (-1, 1): [F.tube([(s * 1.4, -1.4 + i * .8, 4.4), (s * (4.6 + .3 * (i % 2)), -4.6 + i * 2.6, 8.), (s * 7.6, -7. + i * 4.3, .3)], [.55, .42, .12], 'black', 8) for i in range(4)]
@two('serpent', 60, 44, 28)
def _(f):
    F = f(s=1.15); t = np.linspace(0, 1, 60); a = t * 2 * np.pi * 2.1; r = 8 - 3.6 * t; P = np.stack([np.cos(a) * r, np.sin(a) * r + 1, 1.7 + t * 6.5], 1); q = np.linspace(0, 1, 16)[1:]; e = P[-1]; up = np.stack([e[0] * (1 - q), e[1] * (1 - q) - 3.5 * q ** 2 + 2 * np.sin(q * 3.1), e[2] + 16 * q ** .8], 1); P = np.r_[P, up]; rad = np.r_[.3 + 1.75 * np.clip(t * 3, 0, 1), np.linspace(2., 1.35, 15)]
    F.tube(P, rad, 'scale', 14); h = P[-1]; F.ball(h + [0, -1.3, .3], (1.75, 2.7, 1.2), 'scale'); F.tube(up[2:] + [0, -.55, 0], np.linspace(1.55, 1., 13), 'belly', 12); [F.ball(h + [x, -2.6, 1.], .3, 'ember') for x in (-.9, .9)]; F.slab([h + [0, 0, 2.4], h + [0, 2.2, .8], h + [0, 3.4, -4]], .25, 'rust')
@two('harpy', 56, 34, 18)
def _(f):
    F = f((0, 0, 4.)); F.fuse([F.lathe([(5., 1.4, 1.5), (8, 1.9, 1.6), (12, 2.1, 1.5), (14.3, 1.1, 1.)], 'feather', 0, sub=0), F.ball((0, -.2, 16.), (1.1, 1.2, 1.3), 'feather')], 'feather'); F.tube([(0, -1.2, 15.9), (0, -2.2, 15.5)], [.35, .08], 'bone', 8); F.ball((0, .7, 16.6), (1.3, 1.4, 1.5), 'mane', .3)
    for s in (-1, 1): F.tube([(s * .8, 0, 6), (s * 1., -.8, 3.), (s * 1., -.2, .4)], [.9, .4, .3], 'feather'); [F.slab([(s * 1.6, .4, 13.6), (s * (5 + i * 1.5), 1. + i * .2, 17.5 - i * 1.1), (s * (6.8 + i * .9), 1.4, 13.5 - i * 1.9), (s * 2.2, .8, 10.8 - i * .5)], .3, 'feather' if i % 2 else 'brown') for i in range(4)]
def shade(F, robe, face, weapon='sword', crown=False):
    F.lathe([(.3, 3.6, 3., 0, .4, 1), (4, 2.9, 2.4, 0, .3, .8), (9, 2.1, 1.7, 0, 0, .3), (12.8, 2.7, 1.7), (14.4, 1.7, 1.3), (15., .9, 1.)], robe, .16, 8); F.ball((0, -.1, 16.4), (1.05, 1.15, 1.3), face); F.lathe([(13.4, 2.8, 1.95, 0, 0, .5), (15., 1.5, 1.5, 0, .3), (16.6, 1.42, 1.4, 0, .5), (18., .8, 1., 0, .7), (18.6, .2, .3, 0, 1.2)], robe, .08); [F.ball((x, -1.15, 16.6), .2, 'glow') for x in (-.42, .42)]
    for s in (-1, 1): F.tube([(s * 2.4, 0, 13.2), (s * 3.9, -.7, 11.2), (s * 3.9, -2.8, 11.6)], [1., 1.1, .9], robe); F.ball((s * 3.9, -3.2, 11.6), .5, face)
    if weapon: sword(F, (3.9, -3.3, 11.7), (.15, -.35, 1.), 9.)
    if crown: F.lathe([(17.4, 1.45, 1.45, 0, .3), (18.3, 1.5, 1.5, 0, .3)], 'gold')
@two('wraith')
def _(f): shade(f(), 'ash', 'black', None)
@two('wight')
def _(f): shade(f(s=1.12), 'rust', 'bone', 'sword', True)
@two('revenant', 52, 48, 26)
def _(f): F = f(); horse(F, 'mane', 'black'); R = f(); R.at = mn([0, 0, 2.9]); man(R, 'black', True, 'great', [LSH, RIGHTUP], riding=True, cloak=None); spear(R, (3.4, 1.2, 6.5), (3.4, -4.6, 25.), 'rust'); heater(R, (-3.1, -2.6, 10.8), 4.2, 5.6, 'black', 'rust', yaw=-40)
@two('wisps')
def _(f): F = f(); F.lathe([(1.2, .3, .3), (4, 1.4, 1.2, .3, 0, 1), (8, 2., 1.7, -.2, 0, .8), (12.4, 2.2, 1.6, 0, 0, .3), (14.6, .9, .9)], 'pale', .2, 6); F.ball((0, 0, 16.2), (1.4, 1.4, 1.6), 'pale', .1); F.ball((0, -.2, 12.), .9, 'glow'); [F.tube([(s * 2.1, 0, 13), (s * 3.8, -1., 11), (s * 4.4, -2.6, 12.6)], [.8, .5, .15], 'pale') for s in (-1, 1)]; [F.ball((x, -1.25, 16.5), .22, 'glow') for x in (-.5, .5)]
# ---- the camp
def one(name, w, up, dn): return lambda fn: A.__setitem__(name, (lambda k, M: (more(M), fn(k, Fig(M, np.eye(3)))), w, up, dn)) or fn
def cone(F, n, prof, cols, sag=.5, a0=0.):
    """a pitched roof or wall of cloth, in gores"""
    for i in range(n):
        a = [a0 + 2 * math.pi * (i + q) / n for q in (0, .5, 1)]; V = []
        for z, r in prof: V += [(math.cos(a[0]) * r, math.sin(a[0]) * r, z), (math.cos(a[1]) * r * .955, math.sin(a[1]) * r * .955, z - sag * (r / prof[0][1]) * .6), (math.cos(a[2]) * r, math.sin(a[2]) * r, z)]
        F.put(V, [[3 * j, 3 * j + 1, 3 * j + 4, 3 * j + 3] for j in range(len(prof) - 1)] + [[3 * j + 1, 3 * j + 2, 3 * j + 5, 3 * j + 4] for j in range(len(prof) - 1)], cols[i % len(cols)], False)
def drape(F, a, b, h, mat, n=9): a, b = mn(a, float), mn(b, float); d = np.linspace(0, 1, n); o = np.cross((b - a) / np.linalg.norm(b - a), [0, 0, 1]); V = [a + (b - a) * t + o * .5 * math.sin(i * 2.1) * z + [0, 0, h * (1 - z)] for z in (0, 1) for i, t in enumerate(d)]; F.put(V, [[i, i + 1, n + i + 1, n + i] for i in range(n - 1)], mat, False)
@one('pavilion', 130, 104, 56)
def _(k, F):
    n = 16; R = 24; cone(F, n, [(0, R), (17, R * .96)], ['banner', 'canvas'], .2); cone(F, n, [(16.6, R * 1.07), (19.5, R * .8), (27, R * .42), (40, 1.2)], ['banner', 'canvas'], 1.2); cone(F, n, [(13.8, R * 1.075), (17, R * 1.07)], ['canvas', 'banner'], 2.2)
    F.rod((0, 0, 38), (0, 0, 52), .5, 'wood'); F.ball((0, 0, 52.4), 1.1, 'gold'); F.slab([(0, 0, 51), (0, 0, 43), (13, -4, 45.6), (9, -2.8, 47.4), (14, -4.2, 49.4)], .2, 'banner')
    q = mn([math.cos(-math.pi / 4 - .15), math.sin(-math.pi / 4 - .15), 0]); s = mn([-q[1], q[0], 0]); F.slab([q * (R + .1) - s * 4.6, q * (R + .1) + s * 4.6, q * (R * .99) + s * 2.4 + [0, 0, 14.5], q * (R * .99) - s * 2.4 + [0, 0, 14.5]], .3, 'black'); [F.slab([q * (R + .5) + s * e * 2., q * (R + 2.6) + s * e * 7.6, q * (R + .6) + s * e * 6 + [0, 0, 9], q * R + s * e * 1.4 + [0, 0, 15.5]], .3, 'canvas') for e in (-1, 1)]
    for i in range(n): a = 2 * math.pi * i / n; c = mn([math.cos(a), math.sin(a), 0]); F.rod(c * R * 1.06 + [0, 0, 16.6], c * R * 1.5, .13, 'bone'); F.rod(c * R * 1.5 + [0, 0, 1.4], c * R * 1.5, .3, 'wood')
def tent(F, L, W, H, mat, yaw):
    R = Rz(yaw); p = lambda x, y, z: R @ mn([x, y, z], float); n = 7
    for s in (-1, 1):
        V = [p(-L / 2 + L * i / (n - 1), s * W / 2 * t, H * (1 - t) - (1.1 * math.sin(math.pi * i / (n - 1)) * (1 - t) + .9 * math.sin(math.pi * t))) for t in (0, .5, 1) for i in range(n)]; F.put(V, [[j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i] for j in range(2) for i in range(n - 1)], mat, True)
    for e in (-1, 1): F.put([p(e * L * .495, -W / 2, 0), p(e * L * .495, -W * .1, 0), p(e * L * .495, 0, H - .4)], [[0, 1, 2]], mat, False); F.put([p(e * L * .495, W / 2, 0), p(e * L * .495, W * .1, 0), p(e * L * .495, 0, H - .4)], [[0, 1, 2]], mat, False); F.put([p(e * L * .46, -W * .3, 0), p(e * L * .46, W * .3, 0), p(e * L * .46, 0, H * .85)], [[0, 1, 2]], 'black', False); F.rod(p(e * L * .5, 0, 0), p(e * L * .5, 0, H + 2), .4, 'wood'); F.rod(p(e * L * .5, 0, H), p(e * L * .82, 0, 0), .13, 'bone')
    [F.rod(p(x, s * W * .5, .4), p(x, s * W * .62, 0), .3, 'wood') for s in (-1, 1) for x in np.linspace(-L / 2, L / 2, 5)]
@one('tent0', 80, 44, 34)
def _(k, F): tent(F, 27, 21, 17, 'canvas', 4)
@one('tent1', 80, 44, 34)
def _(k, F): tent(F, 25, 20, 16, 'banner', -84)
@one('tent2', 70, 40, 30)
def _(k, F): tent(F, 21, 18, 14, 'wool', -80)
@one('cart', 70, 36, 28)
def _(k, F):
    k.push((0, 0, 0), Rz(-28)); k.box('plank', (0, 0, 6), (20, 10, 1)); [k.box('plank', (0, y, 6.6), (20, .7, 4)) for y in (-4.8, 4.8)]; k.box('plank', (-9.8, 0, 6.6), (.7, 10, 4)); [k.beam('timber', (10, y, 6.4), (24, y * .8, 3.4), .9) for y in (-3, 3)]
    for x in (-6, 6):
        for y in (-6.1, 6.1): t = np.linspace(0, 2 * np.pi, 21); P = np.stack([x + 4.4 * np.cos(t), 0 * t + y, 4.5 + 4.4 * np.sin(t)], 1); [k.beam('timber', a, b, .9) for a, b in zip(P, P[1:])]; [k.beam('timber', (x, y, 4.5), (x + 4.4 * math.cos(q), y, 4.5 + 4.4 * math.sin(q)), .5) for q in np.arange(8) * math.pi / 4]
    k.pop(); G = Fig(F.M, Rz(-28)); [G.ball((x, y, z), (3., 2.6, 2.4), 'canvas', .1, i) for i, (x, y, z) in enumerate(((-6, -2, 9), (-1, 2, 9), (4, -2, 9), (-3, -1, 12), (6.5, 2.2, 8.6), (2, 1, 12)))]; G.tube([(-7, 3, 7.4), (-7, 3, 11.6)], [2., 2.], 'wood', 14)
@one('fire', 34, 26, 16)
def _(k, F):
    v = [F.ball((math.cos(a) * 5, math.sin(a) * 5, .5), (1.2, 1., .9), 'ash', .2, i, 2) for i, a in enumerate(np.arange(12) * math.pi / 6)]; [F.rod((math.cos(a) * 3.6, math.sin(a) * 3.6, .5), (0, 0, 4.6), .55, 'wood') for a in np.arange(6) * 1.05]; [F.tube([(x, y, 1), (x * .8 + .3, y * .8, h * .5), (x * .2, y * .3, h)], [1.1, .85, .06], 'ember', 8) for x, y, h in ((0, 0, 11), (1.2, .6, 8), (-1.1, .7, 7.4), (.2, -1.3, 7), (-.6, -.8, 9))]
@one('stakes', 60, 30, 20)
def _(k, F): u = mn([1, 1, 0]) / 2 ** .5; f_ = mn([-1, 1, 0]) / 2 ** .5; [F.tube([u * x - f_ * 1.5, u * x + f_ * 4.6 + [0, 0, 8.6 + d], u * x + f_ * 6. + [0, 0, 10.8 + d]], [.62, .6, .05], 'wood', 8) for x, d in ((-16, 0), (-10.4, .8), (-5.4, -.5), (.4, .5), (5.6, -.2), (11, .7), (16.2, 0))]; F.rod(u * -18 + f_ * 1.6 + [0, 0, 4.6], u * 18 + f_ * 1.6 + [0, 0, 4.9], .5, 'wood')
@one('standard', 50, 60, 14)
def _(k, F): F.rod((0, 0, 0), (0, 0, 44), .55, 'wood'); F.ball((0, 0, 44.6), 1.2, 'gold'); u = mn([1, 1, 0]) / 2 ** .5; F.rod(u * -6.4 + [0, 0, 41], u * 6.4 + [0, 0, 41], .4, 'wood'); n = 9; q = mn([1, -1, 0]) / 2 ** .5; V = [u * (-6 + 12 * i / (n - 1)) + q * (.7 + .8 * math.sin(i * 1.5 + z * .25)) + [0, 0, 40.6 - z - (3.2 * abs(i - 4) / 4 if z == 22 else 0)] for z in (0, 7, 14, 22) for i in range(n)]; F.put(V, [[j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i] for j in range(3) for i in range(n - 1)], 'banner'); F.slab([u * a + q * 2.2 + [0, 0, b] for a, b in ((-1, 36), (1, 36), (1, 32), (3.6, 32), (3.6, 30), (1, 30), (1, 23), (-1, 23), (-1, 30), (-3.6, 30), (-3.6, 32), (-1, 32))], .15, 'white')
@one('rack', 40, 26, 14)
def _(k, F): u = mn([1, 1, 0]) / 2 ** .5; q = mn([1, -1, 0]) / 2 ** .5; [F.rod(u * s * 7, u * s * 7 + [0, 0, 9], .5, 'wood') for s in (-1, 1)]; F.rod(u * -8 + [0, 0, 8.4], u * 8 + [0, 0, 8.4], .45, 'wood'); [spear(F, u * x + q * 3, u * x + [0, 0, 17]) for x in (-5, -2.6, 0)]; G = Fig(F.M, Rz(45), u * 3.6 + q * 2.4); heater(G, (0, 0, 3.4), 4.4, 6.)
@one('fallen', 40, 14, 14)
def _(k, F): G = Fig(F.M, Rz(30) @ Rx(-84), (0, 0, 1.1)); heater(G, (0, 0, 0), 4.8, 6.6); F.rod((-6, 5, .5), (3.4, 7.6, .4), .22, 'wood'); F.rod((4.2, 7., .4), (8., 4.6, .4), .22, 'wood'); F.lathe([(.3, 2., 2.1, 6, -3), (.55, 1.9, 2., 6, -3), (.65, 1.28, 1.35, 6, -3), (1.6, 1.1, 1.15, 6, -3), (2.1, .4, .5, 6, -3)], 'steel')
def wall(lv):
    """A length of town wall seen face on, with its gate in the middle: a palisade, then stone, then stone with roofed towers."""
    def f(k, F):
        H, L = (21, 30, 38)[lv], 168; r = np.random.default_rng(lv); k.push((0, 0, 0), Rz(45))
        if lv == 0:
            for j in range(int(2 * L / 3.2)): x = -L + (j + .5) * 3.2; hh = H * (.93 + .12 * r.random()); abs(x) < 15 or (k.cyl('plank' if r.random() < .5 else 'timber', (x, 0, 0), 1.75, hh, 1.7, 9, cap=False), k.cyl('hay', (x, 0, hh), 1.7, 3., .04, 9, cap=False))
            [k.beam('timber', (s * 15, -1.6, H * z), (s * L, -1.6, H * z), 1.2) for s in (-1, 1) for z in (.35, .72)]; [k.box('plank', (s * 15, 0, 0), (10, 11, H + 9)) for s in (-1, 1)]; k.box('timber', (0, 0, H), (22, 10, 2)); k.push((0, 0, H + 7)); k.house(42, 15, 4, 11, 'thatch', 'plank', door=None, win=0, chimney=0, base='timber', gablewin=False); k.pop(); k.box('soot', (0, 2, 0), (20, 3, H)); [k.box('plank', (s * 5, -2, 0), (9.4, 1, H - 3)) for s in (-1, 1)]
        else:
            for s in (-1, 1):
                k.box('ashlar', (s * (L + 12) / 2, 0, 0), (L - 12, 10, H), taper=.04); k.box('stone', (s * (L + 12) / 2, 0, 0), (L - 11, 12, 3.4)); k.box('stone', (s * (L + 12) / 2, -4.6, H - 1.2), (L - 12, 1.8, 1.6)); a, b = sorted((s * 14, s * L)); k.merlons('ashlar', (a, -4.4, H), (b, -4.4, H), 5, 5, 2.2, 4)
                [k.box('soot', (s * x, -5.2, H * .5), (.9, .6, 4.6)) for x in range(34, L, 22)]; [k.tower((s * x, -1, 0), 11, H + 14, 'slate' if lv == 2 else None, 24) for x in (74, L - 2)]; [k.face('banner', [(s * x - 3, -5.6, H - 5), (s * x + 3, -5.6, H - 5), (s * x + 3, -5.6, H - 21), (s * x, -5.6, H - 25), (s * x - 3, -5.6, H - 21)][::-1]) for x in (44, 118)]
            k.box('ashlar', (0, 0, 0), (26, 16, H + 8)); k.box('stone', (0, 0, H + 7), (28, 18, 2)); k.merlons('ashlar', (-13, -8, H + 9), (13, -8, H + 9), 5, 5, 2.2, 3.4); w, h = 15, min(H - 4, 24); k.face('soot', [(x, -8.3, z) for x, z in [(-w/2, 0), (w/2, 0), (w/2, h - w/2)] + [(math.cos(t) * w/2, h - w/2 + math.sin(t) * w/2) for t in np.linspace(.2, math.pi - .2, 9)] + [(-w/2, h - w/2)]]); [k.beam('timber', (x, -8.6, 0), (x, -8.6, h - 3), .9) for x in (-5.2, -2.6, 0, 2.6, 5.2)]; [k.beam('timber', (-7.2, -8.7, z), (7.2, -8.7, z), .8) for z in np.arange(3, h - 4, 4)]
            for s in (-1, 1): k.tower((s * 19, -3, 0), 8.5, H + 18, 'slate' if lv == 2 else None, 19); k.flag((s * 19, -3, H + (40 if lv == 2 else 22)), 16)
        k.pop()
    return f
for i in range(3): A[f'wall{i + 1}'] = (lambda k, M, i=i: (more(M), wall(i)(k, Fig(M, np.eye(3)))), 590, 330, 230, 3.)
if __name__ == '__main__': 
    n = sys.argv[2:]
    for q in list(A) if n == ['all'] else n: town.PPU = 3. if q.startswith('wall') else 4.5; town.FINE = None if q.startswith('wall') else FINE; town.go(sys.argv[1], 'summer', [q])
