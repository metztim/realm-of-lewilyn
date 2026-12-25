"""Miniatures for a fight at close quarters: one for every calling, and the creatures they go to meet, each from behind (b) or from in front (f).
They are cast from the same bodies as the portraits, and three times as fine as the soldiers in troop.py. minis.py OUTDIR name... | all"""
import sys, os; import town, troop; from troop import *; from human import Human, rig, rot, base; from wear import lap, compact, vnorm, border
SOLDIERS = set(A); S0 = 1.04                                                  # a body is seventeen decimetres and a half; a figure stands eighteen steps
un = lambda v: np.asarray(v, float) / np.linalg.norm(v); fig = lambda V: np.stack([V[..., 0], -V[..., 2], V[..., 1] + 8.18], -1) * S0; mh = lambda d: mn([d[0], d[2], -d[1]], float)
def turnto(a, b):
    a, b = un(a), un(b); v = np.cross(a, b); s = np.linalg.norm(v); return np.eye(3) if s < 1e-6 else rot(v / s, math.degrees(math.atan2(s, a @ b)))
PARTS = dict(head=('neck', 'head', 'jaw', 'eye', 'oris', 'special', 'levator', 'temporal', 'risor', 'orbic', 'ocul', 'tongue'), chest=('spine', 'clavicle', 'shoulder', 'root', 'breast'), arm=('upperarm',), fore=('lowerarm',), hand=('wrist', 'finger', 'metacarpal'), thigh=('upperleg', 'pelvis'), shin=('lowerleg',), foot=('foot', 'toe'))
def owners():
    """Which part of the body every point of the mesh belongs to: the bone that moves it most."""
    if not hasattr(owners, 'o'):
        W = rig()[1]; n = len(base()[0]); best, own = np.zeros(n), np.full(n, 'none', object)
        for b, (i, w) in W.items(): p = next((k for k, v in PARTS.items() if b.startswith(v)), 'head'); m = w > best[i]; own[i[m]] = p; best[i[m]] = w[m]
        owners.o = own
    return owners.o
class Mini(Fig):
    """A body in a stance, and what is put on it. Directions are the figure's own: x to its left hand, -y the way it looks, z up."""
    def body(s, male=1., old=.25, muscle=.65, weight=.5, shape=(), limbs=None, bend=(), grow_=None, curl=62, look=None):
        h = Human().macro(male, old, muscle, weight)
        for k, w in dict(shape).items(): (h.both if '/~' in k else h.add)(k.replace('/~', '/'), w)
        if grow_: grow_(h)
        B = rig()[0]['bones']; R = {b: r for b, r in dict(bend).items()}
        def above(b): P = np.eye(3); q = B[b]['parent']; c = []; [c.append(q) or (q := B[q]['parent']) for _ in range(40) if q]; [P := P @ R[x] for x in reversed(c) if x in R]; return P
        J = h.joint; at = lambda b: J(B[b]['head'])
        CH = {'arm': ('upperarm01', 'lowerarm01', 'wrist', 'finger3-1'), 'leg': ('upperleg01', 'lowerleg01', 'foot', None)}
        for (part, side), ds in (limbs or {}).items():
            c = CH[part]
            for i, d in enumerate(ds):
                if d is None: continue
                b = f'{c[i]}.{side}'; a0 = at(b); a1 = at(f'{c[i + 1]}.{side}') if c[i + 1] else J(B[b]['tail']); P = above(b); R[b] = P.T @ (turnto(a0 * 0 + (a1 - a0), mh(d))) if i == 0 else P.T @ turnto(P @ (a1 - a0), mh(d)) @ P
        if curl:
            for side, sg in (('L', 1), ('R', -1)):
                ax = un(at(f'finger2-1.{side}') - at(f'finger5-1.{side}')) * sg
                for f in range(2, 6): R[f'finger{f}-1.{side}'] = rot(ax, curl); R[f'finger{f}-2.{side}'] = rot(ax, curl * 1.2); R[f'finger{f}-3.{side}'] = rot(ax, curl * .7)
                R[f'finger1-2.{side}'] = rot(ax, curl * .5)
        s.at_ = {b: (at(b), J(B[b]['tail'])) for b in B}; h.pose(R); s.h = h; s.own = owners(); s.C = base()[0]; low = h.V[:13380, 1].min(); s.dz = (-8.18 - low) * S0
        p = lambda b, e=0: fig((h.M[b] @ np.r_[s.at_[b][e], 1.])[:3]) + [0, 0, s.dz]; s.p = p
        s.grip = {k: p(f'finger3-1.{k}') * .55 + p(f'finger3-2.{k}') * .25 + p(f'finger1-2.{k}') * .2 for k in 'LR'}; s.headat = p('head'); s.nk = p('neck01'); return s
    def wear(s, parts, mat, off=.0, smooth=0, keep=None, sub=1, thick=0., puff=0.):
        """Whatever covers these parts of the body, standing off from it by `off`."""
        own, C = s.own, s.C; F = [f for f in s.h.faces('body') if sum(own[i] in parts for i in f) * 2 > len(f) and (keep is None or keep(C[f].mean(0)))]
        V, F, u = compact(s.h.V, F); b = np.zeros(len(V), bool); b[list(border(F))] = True
        if smooth: V = lap(V, F, smooth, b)
        n = vnorm(V, F); V = V + n * off; o = s.put(fig(V) + [0, 0, s.dz], F, mat, True, sub=sub)
        if thick: m = o.modifiers.new('t', 'SOLIDIFY'); m.thickness = thick; m.offset = 1
        return o
    def sheet(s, P, mat, thick=.16, sub=1):
        """A grid of points as a piece of cloth."""
        P = np.asarray(P); m, n = P.shape[:2]; o = s.put(P.reshape(-1, 3), [[j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i] for j in range(m - 1) for i in range(n - 1)], mat); t = o.modifiers.new('t', 'SOLIDIFY'); t.thickness = thick * s.k; o.modifiers.new('s', 'SUBSURF').render_levels = sub; return o
    def cloak(s, mat, hem=1.2, span=250, wide=4.2, back=3.6, folds=9, amp=.12, wind=(0., 0.), seed=0, top=14.6, sh=(2.75, 1.5), tatter=0., nu=120, nv=44):
        """Hangs from the shoulders, open in front, its folds deepening toward the hem."""
        r = np.random.default_rng(seed); a = np.radians(90 + np.linspace(-span / 2, span / 2, nu)); t = np.linspace(0, 1, nv)[:, None]; hip = (s.p('upperleg01.L') + s.p('upperleg01.R')) / 2; c = s.nk * [1, 1, 0]; lean = (hip - s.nk) * [1, 1, 0]; z1 = s.p('shoulder01.L')[2] * .5 + s.p('shoulder01.R')[2] * .5 + .35
        rx = np.interp(t, [0, .1, .3, 1], [.95, sh[0], sh[0] * 1.06, wide]); ry = np.interp(t, [0, .1, .3, 1], [.95, sh[1], sh[1] * 1.15, back]); z = np.interp(t, [0, .1, 1], [top, z1, hem]) + 0 * a
        ph = r.random() * 6; w = np.clip(t * 1.5 - .12, 0, 1); f = np.sin(a * folds + ph + 1.1 * np.sin(a * 2 + ph)) + .4 * np.sin(a * folds * 2.3 + ph * 2 + t * 3); q = 1 + amp * w * f
        X = c[0] + lean[0] * np.minimum(1, t * 1.8) + np.cos(a) * rx * q + wind[0] * t ** 1.8; Y = c[1] + lean[1] * np.minimum(1, t * 1.8) + np.sin(a) * ry * q + (.25 + wind[1] * t ** 1.8); z = z + np.where(t > .5, (.35 * np.sin(a * folds + ph) + tatter * np.sin(a * 23 + ph) * np.sin(a * 7)) * (t - .5) * 2, 0); return s.sheet(np.stack([X, Y, z], -1), mat)
    def robe(s, mat, z0=10.6, hem=.7, r0=(1.75, 1.35), r1=(3.5, 3.1), folds=11, amp=.09, seed=0, split=0., cx=0., cy=0., lean=(0., 0.), ragged=0.):
        """A skirt to the ground, or a coat's tails: closed, or open in front by `split` degrees."""
        r = np.random.default_rng(seed); n = 128; a = np.radians(-90 + np.linspace(split / 2, 360 - split / 2, n)); t = np.linspace(0, 1, 30)[:, None]; c = (s.p('upperleg01.L') + s.p('upperleg01.R')) / 2; ph = r.random() * 6
        q = 1 + amp * np.clip(t * 1.3 - .05, 0, 1) * (np.sin(a * folds + ph + np.sin(a * 2)) + .35 * np.sin(a * folds * 2 + ph)); e = t ** .75; return s.sheet(np.stack([c[0] + cx + lean[0] * t + np.cos(a) * (r0[0] + (r1[0] - r0[0]) * e) * q, c[1] + cy + lean[1] * t + np.sin(a) * (r0[1] + (r1[1] - r0[1]) * e) * q, z0 + (hem - z0) * t + ragged * t ** 3 * (.7 * np.sin(a * 13 + ph) + .5 * np.sin(a * 29))], -1), mat)
    def hood(s, mat, deep=1., peak=.55, shade=True):
        """Drawn up over the head: closed behind, its mouth in shadow."""
        c = s.headat + [0, -.15, .95]; u = np.radians(np.linspace(-138, 138, 60)); w = np.linspace(0, 1, 28)[:, None]; th = np.radians(58 + 122 * w); d = np.stack([np.sin(u) * np.sin(th), -np.cos(th) * np.ones_like(u) * -1, np.cos(u) * np.sin(th)], -1); d[..., 1] = -np.cos(th)
        low = np.clip(-d[..., 2], 0, 1); V = c + d * mn([1.5, 1.72, 1.78]) * (1 + .3 * low[..., None]) + np.stack([0 * low, -deep * .5 * (1 - w) ** 2 * np.clip(np.cos(u), 0, 1), 0 * low], -1); V[..., 2] += peak * np.exp(-((w - .62) / .25) ** 2) * np.clip(np.cos(u), 0, 1) ** 2; V[..., 1] += peak * 1.1 * np.exp(-((w - .75) / .2) ** 2) * np.clip(np.cos(u), 0, 1); s.sheet(V, mat, .14)
        s.lathe([(s.nk[2] - .7, 2.5, 1.75, s.nk[0], s.nk[1] + .15, .7), (s.nk[2] + .15, 1.75, 1.5, s.nk[0], s.nk[1] + .1, .5), (s.nk[2] + .9, 1.25, 1.3, s.headat[0], s.headat[1] + .1, .1)], mat, .09, 7)
        if shade: s.ball(c + [0, -.35, -.1], (1.1, 1.02, 1.3), 'black')
    def stand(s, mat='banner', r=5.4):
        """The round foot of a miniature: turned wood, a brass rim, and a ring in the colours of its house."""
        n = 72
        for prof, m in (([(0, r + .5, r + .5), (.35, r + .55, r + .55), (.7, r + .3, r + .3)], 'wood'), ([(.7, r + .3, r + .3), (1.05, r + .22, r + .22)], 'gold'), ([(1.0, r + .05, r + .05), (1.2, r - .1, r - .1)], mat), ([(1.15, r - .9, r - .9), (1.32, r - 1.05, r - 1.05)], 'earth')): Fig.lathe(s, prof, m, n=n, sub=0)
UP = 1.25                                                  # how high the foot lifts whoever stands on it
def mini(name, stand=5.4, w=42, up=44, dn=16, view='bf', k=1., ring='banner'):
    def deco(fn):
        for side in view:
            a = {'b': 225 + 22, 'f': 45 - 20}[side]
            def make(kit, M, a=a, fn=fn):
                more(M); mats_(M); F = Mini(M, Rz(a), (0, 0, UP if stand else 0), k)
                if stand: Mini(M, Rz(a), (0, 0, 0), 1.).stand(ring, stand)
                fn(F)
            A[f'{name}-{side}'] = (make, w, int(up * 1.55), dn)
        return fn
    return deco
def mats_(M):
    def plain(name, c, var=.25, sc=.8, rough=.8, bump=.25, metal=0., spec=.3, bs=3.5):
        m = N(name); p = m.n('NewGeometry').outputs['Position']; f = m.ramp(m.noise(sc, 5, .65, p), [(.3, (0, 0, 0)), (.7, (1, 1, 1))]); m.bsdf(Base_Color=m.mix(f, tuple(x * (1 - var) for x in c), tuple(min(1, x * (1 + var)) for x in c)), Roughness=rough, Metallic=metal, Specular_IOR_Level=spec, Normal=m.bump(m.noise(bs, 4, .7, p), bump, .2)); M[name] = m.m
    plain('flesh', (.55, .33, .22), .12); plain('plate', (.56, .57, .6), .18, .6, .28, .06, .85, .5); plain('cream', (.72, .65, .5), .12); plain('dusk', (.07, .065, .085), .3); plain('hide', (.16, .085, .045), .3, .9, .6, .35); plain('dark', (.05, .045, .05), .3); plain('fur', (.23, .16, .1), .5, 2.4, .95, 1., bs=7.); plain('white fur', (.72, .68, .6), .2, 2.4, .95, .9, bs=7.); plain('hair', (.09, .05, .03), .4, 3., .6, .9, bs=6.); plain('page', (.75, .68, .52), .08); plain('crag', (.23, .215, .19), .35, .22, .95, .9, bs=1.2); plain('ashlar_', (.42, .37, .29), .25, .4, .95, .6); plain('silk', (.8, .8, .82), .06, bump=.05); plain('mere', (.018, .028, .024), .3, .2, .12, .12, spec=.7, bs=.8); plain('earth', (.2, .17, .12), .35, .5, .95, 1., bs=1.6)
    plain('ogreskin', (.47, .3, .2), .22, .5, .62, .5, spec=.45, bs=2.); plain('trollskin', (.2, .27, .16), .4, .6, .7, 1., spec=.35, bs=1.8); plain('stoneskin', (.3, .3, .3), .4, .5, .9, 1., bs=1.5); plain('drakeskin', (.15, .035, .025), .45, .6, .45, .8, spec=.5, bs=1.6); plain('membrane', (.4, .1, .045), .35, .4, .6, .3); plain('wyvernskin', (.13, .16, .09), .45, .6, .5, .8, spec=.45, bs=1.6); plain('membrane2', (.34, .27, .13), .3, .4, .6, .3); plain('ivory', (.66, .58, .42), .2, 1., .5); plain('nail', (.12, .1, .08), .2); plain('scarf', (.4, .05, .03), .25); plain('dire', (.2, .172, .16), .5, 1.8, .9, .9, bs=6.)
    for n_, c, e in (('spell', (.35, .7, 1.), 9.), ('lamp', (1., .62, .2), 9.), ('ghosteye', (.35, 1., .6), 7.)): m = N(n_); x = m.n('Emission', Color=c, Strength=e); m.t.links.new(x.outputs[0], m.out.inputs[0]); M[n_] = m.m
STAND = {('leg', 'L'): [(.2, -.16, -1), (.16, .06, -1), None], ('leg', 'R'): [(-.24, .06, -1), (-.2, .2, -1), None]}
def limbs(L=None, R=None, legs=STAND): d = dict(legs); L and d.update({('arm', 'L'): L}); R and d.update({('arm', 'R'): R}); return d
def dressed(F, coat='banner', legs='hide', boots='hide', sleeves=None, fore=None, gloves='hide', skin='flesh', loose=3, off=.12):
    """The plain clothes under everything else."""
    F.wear(('chest', 'arm', 'fore'), sleeves or coat, .0); F.wear(('thigh', 'shin'), legs, .07, 1); F.wear(('foot', 'shin'), boots, .13, 0, lambda c: c[1] < -3.6); F.wear(('chest',), coat, off, loose); F.wear(('arm', 'chest'), sleeves or coat, off + .04, loose, lambda c: abs(c[0]) > 1.35 and c[1] > 1.5); F.wear(('fore',), fore or sleeves or coat, off, loose); F.wear(('hand',), gloves, .05); F.wear(('head',), skin, 0.)
def belt(F, mat='hide', z=None, r=(1.72, 1.35), buckle='gold'): c = (F.p('upperleg01.L') + F.p('upperleg01.R')) / 2; z = z or c[2] + 1.35; F.lathe([(z - .28, r[0], r[1], c[0], c[1]), (z + .28, r[0], r[1], c[0], c[1])], mat); buckle and F.ball((c[0], c[1] - r[1] - .03, z), (.34, .12, .3), buckle)
def shoulderplates(F, mat='plate', n=3, s=1.):
    for k, e in (('L', 1), ('R', -1)):
        c = F.p(f'upperarm01.{k}'); ax = un([e * .85, 0, .55])
        for i in range(n): th = np.linspace(.02, 1.25 + i * .16, 9)[:, None]; u = np.linspace(0, 2 * np.pi, 33); f, g = frame(ax); R = (1.28 + .05 * i) * s; F.sheet(c + ax * (-.12 - .14 * i) - mn([0, 0, .3 * i]) + (ax * np.cos(th)[..., None] + (f * np.cos(u)[:, None] + g * np.sin(u)[:, None]) * np.sin(th)[..., None]) * R, mat, .1)
def blade(F, h, d, L=8.5, w=.42, grip='hide', guard='gold'):
    h, d = mn(h, float), un(d); a = frame(d)[0]; F.rod(h - d * 1.2, h + d * .75, .2, grip); F.ball(h - d * 1.4, .34, guard); F.tube([h + d * .8 - a * 1.35 + d * .15, h + d * .8, h + d * .8 + a * 1.35 + d * .15], [.14, .2, .14], guard, 8); b = np.cross(d, a); e = [h + d * .9, h + d * (L * .92), h + d * L]
    V = np.concatenate([[p + a * w * q, p + b * .12 * q, p - a * w * q, p - b * .12 * q] for p, q in zip(e, (1., .8, .02))]); F.put(V, [[i * 4 + j, i * 4 + (j + 1) % 4, (i + 1) * 4 + (j + 1) % 4, (i + 1) * 4 + j] for i in range(2) for j in range(4)], 'plate', False)
def helm(F, plume='banner'):
    c = F.headat; F.lathe([(c[2] + .55, 1.28, 1.42, c[0], c[1] - .1), (c[2] + 1.2, 1.3, 1.46, c[0], c[1] - .1), (c[2] + 2.1, 1.12, 1.26, c[0], c[1] - .05), (c[2] + 2.7, .6, .75, c[0], c[1]), (c[2] + 2.95, .05, .05, c[0], c[1] + .05)], 'plate'); F.rod(c + [0, -1.52, 1.3], c + [0, -1.55, .1], .15, 'plate'); F.lathe([(c[2] + 1.05, 1.36, 1.52, c[0], c[1] - .1), (c[2] + 1.3, 1.36, 1.52, c[0], c[1] - .1)], 'gold')
    if plume: t = np.linspace(0, 1, 12); F.tube(np.stack([0 * t + c[0], c[1] - .2 + 3.4 * t, c[2] + 2.9 + 1.7 * np.sin(t * 2.6) - 1.3 * t ** 2], 1), .12 + .62 * np.sin(np.pi * np.clip(t * .92 + .06, 0, 1)) ** .7, plume, 10, .55)
def hairdo(F, long=False, mat='hair'):
    c = F.headat; F.ball(c + [0, .12, 1.25], (1.16, 1.3, 1.28), mat, .06, 2); long and F.tube([c + [0, .9, 1.2], c + [0, 1.35, 0], c + [0, 1.5, -1.6], c + [0, 1.4, -3.4]], [.9, .95, .7, .12], mat, 12, .8)
def longbow(F, h, d, draw=None, L=14.):
    """Held at `h`; `d` points from the hand to the one who draws it."""
    h, d = mn(h, float), un(d); t = np.linspace(-1, 1, 25); P = [h + mn([0, 0, 1.]) * x * L / 2 + d * (1.7 * x * x + (.9 * (abs(x) - .85) / .15 * -1 if abs(x) > .85 else 0)) for x in t]; F.tube(P, .13 + .17 * (1 - np.abs(t)), 'wood', 10); n = draw if draw is not None else h + d * 1.9; [F.rod(P[i], n, .05, 'ivory') for i in (0, -1)]
    if draw is not None: F.rod(draw, h - d * 2., .09, 'wood'); F.tube([h - d * 2., h - d * 2.9], [.22, .02], 'plate', 8, 1, False)
def arrows(F, at, d, n=6):
    r = np.random.default_rng(3); a, b = frame(un(d))
    for i in range(n):
        o = mn(at) + a * r.uniform(-.45, .45) + b * r.uniform(-.45, .45); e = o + un(mn(d, float) + a * r.normal() * .08) * r.uniform(1.8, 2.7); F.rod(o, e, .07, 'wood')
        for q in range(3): u = a * math.cos(q * 2.1 + i) + b * math.sin(q * 2.1 + i); F.slab([e, e - un(d) * 1.1, e - un(d) * .95 + u * .34, e - un(d) * .1 + u * .3], .05, 'cream' if i % 3 else 'banner')

def cap(F):
    """A soft hat with a feather in it."""
    c = F.headat; F.lathe([(c[2] + 1.7, 2.5, 2.7, c[0], c[1] + .1, 1), (c[2] + 1.88, 2.4, 2.6, c[0], c[1] + .1, 1), (c[2] + 1.95, 1.3, 1.42, c[0], c[1] + .1)], 'dusk', .08, 2); F.lathe([(c[2] + 1.9, 1.3, 1.4, c[0], c[1] + .1), (c[2] + 2.8, 1.05, 1.15, c[0], c[1] + .2), (c[2] + 3.1, .4, .5, c[0], c[1] + .3)], 'dusk'); t = np.linspace(0, 1, 14); F.tube(np.stack([c[0] - 1.2 - .5 * t, c[1] + .1 + 3.6 * t, c[2] + 2.3 + 2. * np.sin(t * 2.4)], 1), .08 + .5 * np.sin(np.pi * np.clip(t * .95 + .03, 0, 1)) ** .8, 'cream', 8, .3)
def lute(F):
    """Slung across the back."""
    q = F.p('spine02') + [.2, 2.6, -.6]; ax = un([.55, .1, 1.]); ou = un([.05, 1., -.05]); sd = np.cross(ax, ou); t = np.linspace(0, 1, 20)[:, None]; u = np.linspace(-1.571, 1.571, 24); w = np.sin(np.pi * np.clip(t * .93 + .04, 0, 1)) ** .6 * (1 - .35 * t) * 2.1; F.sheet(q + ax * ((t - .42) * 5.4)[..., None] + (sd * np.sin(u)[:, None] * w[..., None] + ou * np.cos(u)[:, None] * w[..., None] * .75), 'wood', .1); F.slab([q + ax * (x - .42) * 5.4 + sd * s_ * float(np.sin(np.pi * np.clip(x * .93 + .04, 0, 1)) ** .6 * (1 - .35 * x) * 2.1) for s_, X in ((1, np.linspace(0, 1, 12)), (-1, np.linspace(1, 0, 12))) for x in X], .1, 'straw'); n = q + ax * 3.; F.tube([n, n + ax * 4.4], [.36, .28], 'hide', 10, .6); F.tube([n + ax * 4.3, n + ax * 5.2 + ou * 1.1], [.34, .22], 'wood', 10, .6)

@mini('sword')
def _(F):
    F.body(1, .25, .8, .55, limbs=limbs([(.55, -.35, -1), (.35, -1, .02), (.2, -1, .1)], [(-.75, .15, -.35), (-.35, -.35, 1), (-.1, -.3, 1)])); dressed(F, 'plate', 'steel', 'plate', 'mail', 'plate', 'plate', off=.18, loose=2); F.robe('banner', 11., 5.6, (1.85, 1.5), (2.7, 2.3), 8, .1, 1); belt(F, r=(1.95, 1.6)); shoulderplates(F); helm(F); F.cloak('banner', 3., 200, 3.7, 3.3, 7, .13, (.7, .6), 1); blade(F, F.grip['R'], (-.12, -.25, 1.)); heater(F, F.grip['L'] + [.2, -.9, -.2], 4.8, 6.6, 'banner', 'gold', 10)
@mini('bow')
def _(F):
    F.body(1, .2, .6, .45, limbs=limbs([(.55, -.75, .1), (.35, -1, .12), (.3, -1, .1)], [(-1, .1, .05), (.55, -.9, .12), (.6, -.8, 0)]), bend={'spine02': rot((0, 1, 0), 14)}); dressed(F, 'hide', 'moss', 'hide', 'moss', 'hide'); F.robe('hide', 10.8, 6.2, (1.8, 1.45), (2.6, 2.2), 8, .1, 2, 40); belt(F); F.cloak('banner', 5.4, 210, 3.3, 2.6, 8, .13, (.5, .4), 3); F.hood('banner'); q = F.p('spine01') + [-.6, 1.75, 0]; ax = un([-.42, .12, 1.]); F.tube([q - ax * 3.2, q + ax * 2.], [.72, .84], 'hide', 16); F.tube([q + ax * 1.8, q + ax * 2.1], [.92, .92], 'gold', 16); arrows(F, q + ax * 1.8, ax, 8); d = un(F.grip['R'] - F.grip['L']); longbow(F, F.grip['L'], d, F.grip['R'])
@mini('staff', up=46)
def _(F):
    F.body(1, .5, .35, .45, limbs=limbs([(.7, -.6, -.35), (.4, -1, .45), (.3, -.8, .7)], [(-.6, -.35, -.5), (-.35, -.6, .65), (-.2, -.5, .9)])); dressed(F, 'dusk', 'dusk', 'hide', 'banner', 'banner', 'flesh'); F.robe('dusk', 11., .4, (1.8, 1.5), (3.1, 2.8), 11, .1, 4); belt(F, 'gold', buckle=None); F.cloak('banner', .7, 262, 4.3, 3.9, 11, .13, (.4, .3), 5); F.hood('banner', 1.2, .9)
    for k, e in (('L', 1), ('R', -1)): a, b = F.p(f'lowerarm01.{k}'), F.p(f'wrist.{k}'); F.tube([a, (a + b) / 2, b], [.75, .95, 1.2], 'banner', 18, 1., False)
    g = F.grip['R']; top = mn([g[0] - .1, g[1] - .25, 23.4]); F.tube([[g[0] + .1, g[1] + .25, -.2], g, top], [.2, .2, .24], 'wood', 10); [F.tube([top, top + [math.cos(a) * .9, math.sin(a) * .9, .7], top + [math.cos(a) * .75, math.sin(a) * .75, 1.9], top + [math.cos(a) * .15, math.sin(a) * .15, 2.7]], [.2, .15, .11, .04], 'wood', 8) for a in np.arange(4) * 1.571 + .5]; F.ball(top + [0, 0, 1.15], .72, 'spell'); light('POINT', tuple(F.P(top + [0, -.6, 1.2])), (0, 0, 0), 900., .5, (.35, .7, 1.)); F.ball(F.grip['L'] + [0, -.5, 1.1], .42, 'spell'); light('POINT', tuple(F.P(F.grip['L'] + [0, -.7, 1.4])), (0, 0, 0), 260., .3, (.35, .7, 1.))
@mini('sun', up=46)
def _(F):
    F.body(1, .4, .5, .55, limbs=limbs([(.6, -.45, -.8), (.25, -1, .1), (.1, -1, .3)], [(-.75, -.1, .05), (-.25, -.35, 1), (-.1, -.3, 1)])); dressed(F, 'cream', 'cream', 'hide', 'cream', 'cream', 'flesh'); F.robe('cream', 11., .5, (1.85, 1.55), (3.1, 2.8), 10, .09, 6); belt(F, 'gold', buckle=None); F.cloak('banner', 1.6, 236, 3.9, 3.4, 8, .11, (.3, .3), 7); hairdo(F); c = F.headat; F.lathe([(c[2] + 1.25, 1.3, 1.44, c[0], c[1]), (c[2] + 1.5, 1.32, 1.46, c[0], c[1])], 'gold')
    for k in 'LR': a, b = F.p(f'lowerarm01.{k}'), F.p(f'wrist.{k}'); F.tube([a, (a + b) / 2, b], [.75, .9, 1.1], 'cream', 18, 1., False)
    g = F.grip['R']; d = un([-.05, -.15, 1.]); F.tube([g - d * 5., g + d * 5.4], [.2, .2], 'wood', 10); c = g + d * 6.6; f, u = mn([1., 0, 0]), mn([0, .15, 1.]); F.ball(c, (1.0, .42, 1.0), 'gold'); [F.slab([c + (f * math.cos(a) + u * math.sin(a)) * .8 + (-f * math.sin(a) + u * math.cos(a)) * .3, c + (f * math.cos(a) + u * math.sin(a)) * (2. if i % 2 else 1.55), c + (f * math.cos(a) + u * math.sin(a)) * .8 - (-f * math.sin(a) + u * math.cos(a)) * .3], .22, 'gold') for i, a in enumerate(np.arange(12) * math.pi / 6)]; light('POINT', tuple(F.P(c + [0, -1.4, 0])), (0, 0, 0), 420., .5, (1., .75, .35)); roundel(F, F.grip['L'] + [0, -.7, 0], 1.7, 'gold', 8)
@mini('dagger', up=36)
def _(F):
    F.body(1, .2, .55, .4, limbs=limbs([(.8, -.5, -.5), (.1, -1, .25), (0, -1, .1)], [(-.85, .1, -.35), (-.5, -.8, .55), (-.3, -1, .3)], {('leg', 'L'): [(.42, -.62, -1), (.2, .42, -1), (0, -1, -.3)], ('leg', 'R'): [(-.5, .1, -1), (-.28, .75, -1), (0, -1, -.45)]}), bend={'spine03': rot((1, 0, 0), 14), 'spine02': rot((1, 0, 0), 8), 'head': rot((1, 0, 0), -14)}); dressed(F, 'dark', 'dark', 'hide', 'dark', 'hide', 'dark'); F.robe('dark', F.p('upperleg01.L')[2] + 1.6, 4.6, (1.75, 1.4), (2.7, 2.4), 8, .12, 8, 50); belt(F); F.cloak('banner', 2.6, 214, 4.1, 4.9, 9, .13, (1.1, .9), 9, top=F.nk[2] + .5, sh=(2.75, 1.9), tatter=.3); F.hood('banner', 1.2, .7); blade(F, F.grip['R'], (-.25, -.9, .45), 5., .32); blade(F, F.grip['L'], (.55, -.7, .35), 4.6, .3)
@mini('hammer')
def _(F):
    F.body(1, .35, .95, .75, limbs=limbs([(.65, -.5, -.45), (-.45, -.75, .35), (-.4, -.6, .5)], [(-.8, -.1, -.35), (.2, -.55, .8), (.2, -.3, 1)])); dressed(F, 'banner', 'hide', 'hide', 'banner', 'flesh', 'hide', loose=2); F.robe('banner', 10.8, 6., (2.0, 1.65), (2.9, 2.5), 7, .09, 10); F.robe('hide', 11.2, 4.4, (2.08, 1.74), (2.95, 2.6), 4, .03, 11, 170); belt(F, r=(2.12, 1.78)); hairdo(F, True); c = F.headat; F.lathe([(c[2] + 1.2, 1.3, 1.44, c[0], c[1]), (c[2] + 2.3, 1.12, 1.24, c[0], c[1] + .05), (c[2] + 2.75, .4, .5, c[0], c[1] + .1)], 'hide'); q = F.p('spine01'); [F.tube([q + [e * 1.5, -1.2, 1.6], q + [e * 1.35, .3, 2.4], q + [-e * .3, 1.45, .2], q + [-e * 1.6, 1.2, -3.2]], [.24, .24, .24, .24], 'hide', 8, .5) for e in (-1, 1)]
    a, b = F.grip['R'], F.grip['L']; d = un(a - b); d = un(d * [1, 1, .4] + [0, .1, .6]); F.tube([b - d * 1.2, b, a, a + d * 5.6], [.24] * 4, 'wood', 10); c = a + d * 5.8; u = un(np.cross(d, [0, 1., .2])); v = np.cross(d, u); V = mn([c + u * x * 2.1 + v * y * 1.05 + d * z * 1.1 for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]); o = F.put(V, [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]], 'steel', False); m = o.modifiers.new('b', 'BEVEL'); m.width = .22; m.segments = 2
@mini('coin', up=42)
def _(F):
    F.body(1, .45, .4, .75, limbs=limbs([(.45, -.3, -1), (.1, -1, -.15), (0, -1, 0)], [(-.6, -.2, -.75), (-.3, -1, .05), (-.2, -1, .1)])); dressed(F, 'dusk', 'dark', 'hide', 'banner', 'banner', 'hide'); F.robe('banner', 11.2, 2.2, (2.05, 1.75), (3.1, 2.8), 8, .08, 12, 46); F.cloak('banner', 5., 220, 3.2, 2.6, 6, .08, (.2, .2), 13); belt(F, r=(2.1, 1.8)); n = F.nk; t = np.linspace(-2.6, 2.6, 26); F.tube([n + [2.1 * math.sin(a), 1.35 * math.cos(a) + .1, -.35 - .7 * (1 - math.cos(a)) * .5] for a in t], .62, 'fur', 14); hairdo(F, True); c = F.headat
    F.lathe([(c[2] + 1.75, 2.9, 2.9, c[0], c[1] + .1, 1), (c[2] + 1.9, 2.85, 2.85, c[0], c[1] + .1, 1), (c[2] + 1.98, 1.35, 1.45, c[0], c[1] + .1)], 'dark', .05, 3); F.lathe([(c[2] + 1.9, 1.32, 1.42, c[0], c[1] + .1), (c[2] + 3., 1.2, 1.3, c[0], c[1] + .15), (c[2] + 3.4, .7, .8, c[0], c[1] + .2)], 'dark'); F.lathe([(c[2] + 1.98, 1.4, 1.5, c[0], c[1] + .1), (c[2] + 2.3, 1.38, 1.48, c[0], c[1] + .1)], 'gold')
    g = F.grip['R']; d = un([-.1, -1, .12]); F.tube([g + d * -2., g + d * 3.4], [.34, .3], 'wood', 10); u = np.linspace(-1, 1, 13); F.tube([g + d * (3.1 - 1.1 * x * x) + mn([1., 0, .1]) * x * 2.4 for x in u], .1 + .12 * (1 - np.abs(u)), 'steel', 8); F.rod(g + d * 1. - [.1, 0, -.3], g + d * 4.4 + [0, 0, .3], .08, 'cream'); F.ball(F.p('upperleg01.L') + [1.3, .2, .4], (.85, .7, 1.), 'hide', .1)
@mini('quill', up=42)
def _(F):
    F.body(0, .35, .4, .45, limbs=limbs([(.45, -.45, -.9), (-.3, -1, .1), (-.3, -1, .1)], [(-.7, -.45, -.2), (-.2, -.5, 1), (0, -.3, 1)])); dressed(F, 'dark', 'dark', 'hide', 'dark', 'dark', 'flesh'); F.robe('dark', 11., .5, (1.7, 1.45), (3., 2.7), 10, .09, 14); belt(F, 'gold', buckle=None); F.cloak('banner', 2.2, 210, 3.5, 3.1, 8, .1, (.2, .3), 15); hairdo(F, True); c = F.headat; F.lathe([(c[2] + 1.75, 1.35, 1.45, c[0], c[1] + .15), (c[2] + 2.1, 1.95, 1.95, c[0], c[1] + .2, 1), (c[2] + 2.5, 1.8, 1.8, c[0], c[1] + .25, 1), (c[2] + 2.7, .2, .2, c[0], c[1] + .3)], 'dusk', .04, 5)
    g = F.grip['L']; q = lambda x, y, z: g + mn([x, y, z]) + [.2, -.6, .4]; [F.slab([q(0, 0, 0), q(e * 1.7, -.2, .5), q(e * 1.7, 1.5, 1.2), q(0, 1.7, .7)], .3, 'page') for e in (-1, 1)]; [F.slab([q(0, -.05, -.2), q(e * 1.85, -.3, .3), q(e * 1.85, 1.6, 1.), q(0, 1.8, .5)], .12, 'hide') for e in (-1, 1)]
    g = F.grip['R']; F.rod(g + [0, -.1, .1], g + [0, -.1, -1.], .06, 'gold'); F.lathe([(g[2] - 3.1, .7, .7, g[0], g[1] - .1), (g[2] - 2.9, .7, .7, g[0], g[1] - .1)], 'gold'); F.ball(g + [0, -.1, -2.1], (.52, .52, .72), 'lamp'); [F.rod(g + [math.cos(a) * .62, math.sin(a) * .62 - .1, -2.9], g + [math.cos(a) * .5, math.sin(a) * .5 - .1, -1.3], .06, 'gold') for a in np.arange(4) * 1.57 + .8]; F.lathe([(g[2] - 1.4, .72, .72, g[0], g[1] - .1), (g[2] - .9, .1, .1, g[0], g[1] - .1)], 'gold'); light('POINT', tuple(F.P(g + [0, -.4, -2.])), (0, 0, 0), 520., .4, (1., .62, .2))
@mini('crown', up=42)
def _(F):
    F.body(1, .35, .75, .55, limbs=limbs([(.75, .05, -.8), (.05, -.6, -.75), (-.5, -.6, -.4)], [(-.75, -.55, .1), (-.35, -1, .45), (-.25, -1, .6)])); dressed(F, 'plate', 'steel', 'plate', 'mail', 'plate', 'plate', off=.17, loose=2); F.robe('banner', 11., 5.2, (1.88, 1.52), (2.8, 2.4), 8, .1, 16); belt(F, 'gold', r=(1.98, 1.62)); shoulderplates(F, 'plate', 2); F.cloak('banner', .8, 236, 4.6, 4.6, 9, .11, (.5, .9), 17); hairdo(F, True); n = F.nk; F.tube([n + [2.35 * math.sin(a), 1.45 * math.cos(a) + .15, -.35 - .5 * (1 - math.cos(a)) * .5] for a in np.linspace(-2.5, 2.5, 28)], .78, 'white fur', 16)
    c = F.headat + [0, 0, 1.55]; m = 40; a = np.arange(m + 1) * 2 * np.pi / m; hi = .95 + .75 * np.abs(np.cos(a * 4)) ** 4; F.sheet(np.stack([np.stack([c[0] + np.cos(a) * (1.24 + .1 * q), c[1] + np.sin(a) * (1.38 + .1 * q), c[2] + hi * q], -1) for q in (0, .5, 1.)]), 'gold', .12, 0); [F.ball(c + [math.cos(b) * 1.4, math.sin(b) * 1.54, .42], .17, 'ember') for b in np.arange(8) * math.pi / 4]; blade(F, F.grip['R'], (-.2, -.75, .8), 8.6)
@mini('bard', up=42)
def _(F):
    F.body(1, .25, .5, .45, limbs=limbs([(.8, -.1, -.55), (.35, -.7, -.45), (.2, -.9, 0)], [(-.7, -.5, -.1), (-.25, -1, .3), (-.2, -1, .3)])); dressed(F, 'dusk', 'hide', 'hide', 'cream', 'cream', 'hide'); F.robe('dusk', 10.9, 6.4, (1.78, 1.45), (2.7, 2.3), 8, .1, 18, 30); belt(F); F.cloak('banner', 4.4, 176, 3.5, 3.1, 7, .13, (1.1, .6), 19); hairdo(F, True); cap(F)
    lute(F); blade(F, F.grip['R'], (-.2, -.95, .35), 8.8, .22)
# ---- and whom they go to meet: one of each, looking at whoever comes
def foe(name, r=5.4, w=46, up=44, dn=18, k=1.): return mini(name, r, w, up, dn, 'f', k, 'black')
def swell(arm=1.15, head=.82, wide=1.1, hand=1., belly=0.):
    """Makes another creature of a man: longer in the arm, smaller in the head, broader in the shoulder."""
    st = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
    def f(h):
        V = h.V; x, y = V[:, 0].copy(), V[:, 1].copy(); q = st(1.7, 2.7, np.abs(x)) * (y > 1.2); c = np.stack([np.sign(x) * 1.86, 0 * x + 5.77, 0 * x + .19], 1); V += (V - c) * ((arm - 1) * q)[:, None]
        hq = st(3.9, 4.6, np.abs(x)) * (y > .4); w = np.stack([np.sign(x) * 4.82, 0 * x + 2.67, 0 * x + 2.02], 1); w = c + (w - c) * arm; V += (V - w) * ((hand - 1) * hq)[:, None]
        n = mn([0, 6.9, .2]); V += (V - n) * ((head - 1) * st(6.6, 7.3, y) * (np.abs(x) < 1.6))[:, None]; V[:, 0] *= 1 + (wide - 1) * st(2.4, 4.6, y); V[:, 2] += belly * np.exp(-((y - 2.6) / 1.3) ** 2) * np.exp(-(x / 1.3) ** 2) * (V[:, 2] > 0)
    return f
def warts(o, amp, f=.9, seed=0):
    """Roughens a hide."""
    from mathutils import noise
    for v in o.data.vertices: n = v.normal; v.co += n * (amp * noise.fractal(Vector(v.co) * f + Vector((seed * 3.7, 0, 0)), 1., 2., 4))
def eyes(F, mat='ember', w=.46, up=.62, out=1.22, r=.17): c = F.headat; [F.ball(c + [e * w, -out, up], r, mat) for e in (-1, 1)]
def loin(F, mat='fur', z1=5., seed=3, r=(1.6, 1.35)): c = (F.p('upperleg01.L') + F.p('upperleg01.R')) / 2; F.robe(mat, c[2] + 1.5, z1, r, (r[0] + .95, r[1] + .9), 9, .17, seed, ragged=1.)
@foe('ogre', 7.4, 60, 66, 22, 1.42)
def _(F):
    F.body(1, .45, 1., .95, grow_=swell(1.2, .86, 1.2, 1.25, .5), curl=66, limbs=limbs([(.75, -.35, -.75), (.3, -1, -.35), (.1, -1, -.2)], [(-.95, .05, .25), (-.35, -.1, 1), (.1, -.2, 1)], {('leg', 'L'): [(.34, -.3, -1), (.1, .2, -1), None], ('leg', 'R'): [(-.4, .1, -1), (-.2, .25, -1), None]}), bend={'spine02': rot((1, 0, 0), 10), 'head': rot((1, 0, 0), -6)}); warts(F.wear(tuple(PARTS), 'ogreskin', 0.), .05); loin(F, r=(1.98, 1.8)); belt(F, 'hide', r=(2.06, 1.95), buckle='ivory'); c = F.headat
    [F.tube([c + [e * .42, -1.3, -.35], c + [e * .56, -1.62, .05], c + [e * .6, -1.58, .55]], [.2, .15, .02], 'ivory', 8) for e in (-1, 1)]; eyes(F, 'ember', .36, .72, 1.12, .12); F.ball(c + [0, .25, 2.0], (.55, .6, .5), 'hair'); F.tube([c + [0, .3, 2.2], c + [0, .9, 3.0], c + [0, 1.9, 2.4]], [.3, .42, .05], 'hair', 8); q = F.p('upperarm01.L'); F.ball(q + [.2, 0, .5], (1.7, 1.6, 1.2), 'fur', .2, 3); F.tube([q + [-.6, -1.4, .4], F.p('spine02') + [0, -2.4, 0], F.p('upperleg01.R') + [-.6, -1.7, 1.4]], [.26, .26, .26], 'hide', 8, .5)
    g = F.grip['R']; d = un([.25, .15, 1.]); F.tube([g - d * 2., g, g + d * 4., g + d * 8., g + d * 9.], [.34, .36, .62, 1.12, .8], 'wood', 14); [F.tube([g + d * h + (frame(d)[0] * math.cos(a) + frame(d)[1] * math.sin(a)) * .8, g + d * (h + .15) + (frame(d)[0] * math.cos(a) + frame(d)[1] * math.sin(a)) * 1.9], [.26, .02], 'plate', 8) for i, a in enumerate(np.arange(9) * 2.4) for h in (5.4 + .35 * i,)]
@foe('troll', 8.6, 62, 54, 24, 1.62)
def _(F):
    F.body(1, .7, .85, .25, grow_=swell(1.42, .95, 1.22, 1.5), curl=34, limbs=limbs([(.8, -.55, -.45), (.25, -1, -.5), (.1, -1, -.7)], [(-.75, -.2, -.75), (-.35, -.75, -.8), (-.1, -.6, -1)], {('leg', 'L'): [(.45, -.75, -1), (.2, .75, -1), None], ('leg', 'R'): [(-.5, -.35, -1), (-.2, .8, -1), None]}), bend={'spine03': rot((1, 0, 0), 20), 'spine02': rot((1, 0, 0), 18), 'spine01': rot((1, 0, 0), 12), 'neck01': rot((1, 0, 0), -14), 'head': rot((1, 0, 0), -22)}); warts(F.wear(tuple(PARTS), 'trollskin', 0.), .16, 1.1, 2); loin(F, 'hide', 6., 5, (1.5, 1.25)); c = F.headat; eyes(F, 'lamp', .4, .62, 1.3, .13); F.tube([c + [0, -1.25, .5], c + [.05, -2.1, .15], c + [.05, -2.3, -.5]], [.3, .36, .2], 'trollskin', 10); [F.tube([c + [e * 1.1, .1, .7], c + [e * 2., .5, 1.1], c + [e * 2.7, .9, 1.]], [.3, .3, .03], 'trollskin', 8, .5) for e in (-1, 1)]; [F.tube([c + [e * .35, -1.4, -.6], c + [e * .42, -1.6, .1]], [.13, .02], 'ivory', 6) for e in (-1, 1)]
    r = np.random.default_rng(4); a, b, d = F.p('neck01') + [0, .8, .4], F.p('spine02') + [0, 1.9, .3], F.p('spine03') + [0, 1.9, 0]
    for i in range(46): t = r.random(); p = (a * (1 - t) + b * t) if t < .6 else b * (1 - t) + d * t; p = p + [r.normal() * 1.1, 0, r.normal() * .3]; F.tube([p, p + [r.normal() * .4, 1.1, .5], p + [r.normal() * .7, 1.7, -1.2]], [.34, .3, .03], 'moss', 6)
@foe('giant', 9.6, 96, 96, 34, 2.1)
def _(F):
    F.body(1, .6, 1., .6, grow_=swell(1.12, .8, 1.16, 1.2), curl=30, limbs=limbs([(.5, .05, .9), (-.22, -.2, 1), (-.7, -.1, .6)], [(-.5, .05, .9), (.22, -.2, 1), (.7, -.1, .6)], {('leg', 'L'): [(.3, -.35, -1), (.12, .25, -1), None], ('leg', 'R'): [(-.32, .1, -1), (-.16, .2, -1), None]})); warts(F.wear(tuple(PARTS), 'stoneskin', 0.), .09, 1., 4); loin(F, 'fur', 5.4, 7, (1.72, 1.45)); belt(F, 'hide', r=(1.8, 1.56), buckle='plate'); c = F.headat; eyes(F, 'spell', .36, .72, 1.14, .1); r = np.random.default_rng(6)
    for i in range(60): a = r.uniform(-1.15, 1.15); p = c + [math.sin(a) * .85, -1.02 * math.cos(a), -.1 - .3 * r.random()]; F.tube([p, p + [math.sin(a) * .3, -.45, -.9], p + [math.sin(a) * .1 + r.normal() * .2, -.6 - .2 * r.random(), -2.2 - 1.1 * r.random()]], [.22, .22, .03], 'cream' if i % 4 else 'stoneskin', 6)
    m = (F.grip['L'] + F.grip['R']) / 2 + [0, -.1, 1.7]; v, f = blob(1., 3, .34, 1.5, 5, (1.25, 1., .85)); F.put(v * 3. + m + [0, 0, .5], f, 'stone', False)
@foe('bandit', up=40)
def _(F):
    F.body(1, .35, .75, .55, limbs=limbs([(.6, -.6, -.55), (.05, -1, .2), (0, -1, .25)], [(-.95, .1, .1), (-.3, -.2, 1), (-.05, -.35, 1)], {('leg', 'L'): [(.4, -.5, -1), (.16, .4, -1), None], ('leg', 'R'): [(-.44, .12, -1), (-.24, .55, -1), None]}), bend={'spine02': rot((1, 0, 0), 9), 'head': rot((1, 0, 0), -7)}); dressed(F, 'hide', 'dusk', 'hide', 'rust', 'hide'); F.robe('hide', 10.8, 6., (1.85, 1.5), (2.7, 2.4), 7, .14, 31, 30, ragged=.5); belt(F, buckle='plate'); F.cloak('moss', 5.2, 196, 3.3, 2.7, 8, .15, (.6, .5), 32, tatter=.9); F.hood('moss', .8, .4); eyes(F, 'ivory', .38, .72, 1.12, .12); c = F.headat
    F.lathe([(c[2] - .75, 1.0, 1.1, c[0], c[1] - .25), (c[2] - .1, 1.16, 1.32, c[0], c[1] - .2), (c[2] + .42, 1.12, 1.3, c[0], c[1] - .15)], 'scarf', .06, 6); q = F.p('upperarm01.R'); F.ball(q + [0, 0, .5], (1.55, 1.5, 1.05), 'fur', .22, 3); F.tube([q + [.7, -1.35, .3], F.p('spine02') + [.1, -1.75, 0], F.p('upperleg01.L') + [.7, -1.35, 1.5]], [.22, .22, .22], 'rust', 8, .5); roundel(F, F.grip['L'] + [0, -.75, 0], 2.5, 'wood', 8)
    g = F.grip['R']; d = un([-.12, -.3, 1.]); F.tube([g - d * 2.3, g + d * 5.2], [.2, .22], 'wood', 10); t = g + d * 4.5; w = un(np.cross(d, [0, 1., 0])); w = -w if w[0] > 0 else w; F.slab([t + d * .55, t + w * .9 + d * .62, t + w * 2.05 + d * 1.5, t + w * 2.45 + d * .1, t + w * 2.05 - d * 1.35, t + w * .9 - d * .5, t - d * .5], .26, 'plate'); F.tube([t - d * .6, t + d * .75], [.36, .36], 'steel', 10)
@foe('wight', up=40, k=1.12)
def _(F):
    F.body(1, 1., .1, .0, limbs=limbs([(.6, -.5, -.6), (.1, -1, .25), (0, -1, .5)], [(-.75, -.2, -.65), (-.3, -1, .1), (-.2, -1, 0)])); dressed(F, 'rust', 'dark', 'rust', 'dark', 'bone', 'bone', 'bone', off=.1); F.robe('dusk', 11., .9, (1.75, 1.45), (3., 2.7), 12, .15, 21); F.cloak('dark', 1., 240, 4.2, 3.9, 12, .17, (-.6, .8), 22, tatter=.9); shoulderplates(F, 'rust', 2); belt(F, 'rust', buckle='bone'); eyes(F, 'ghosteye', .4, .7, 1.05, .2); c = F.headat + [0, 0, 1.5]; m = 40; a = np.arange(m + 1) * 2 * np.pi / m; hi = .7 + 1.2 * np.abs(np.cos(a * 3)) ** 6; F.sheet(np.stack([np.stack([c[0] + np.cos(a) * (1.18 + .12 * q), c[1] + np.sin(a) * (1.32 + .12 * q), c[2] + hi * q], -1) for q in (0, .5, 1.)]), 'rust', .12, 0); blade(F, F.grip['R'], (-.15, -.75, .85), 10., .5, 'dark', 'rust'); r = np.random.default_rng(2); [F.tube([F.headat + [math.sin(q) * 1.05, .6 * math.cos(q) + .3, 1.], F.headat + [math.sin(q) * 1.5, .9 * math.cos(q) + .5, -1.], F.headat + [math.sin(q) * 1.6 + r.normal() * .2, 1.1 * math.cos(q) + .4, -2.8 - r.random()]], [.26, .2, .02], 'cream', 6) for q in np.linspace(-1.9, 1.9, 22)]; light('POINT', tuple(F.P(F.grip['L'] + [0, -1., 1.])), (0, 0, 0), 420., .4, (.35, 1., .62)); F.ball(F.grip['L'] + [0, -.6, .9], .5, 'ghosteye')
@foe('wraith', up=42, k=1.1)
def _(F):
    F.body(1, .9, .1, .1, limbs=limbs([(.85, -.6, .2), (.35, -1, .25), (.2, -1, -.2)], [(-.85, -.6, .3), (-.35, -1, .35), (-.2, -1, -.2)]), curl=18); F.at = F.at + mn([0, 0, 1.6]); F.wear(('hand',), 'dark', 0.); r = np.random.default_rng(9); F.robe('ash', 12.4, 1., (2., 1.6), (2.9, 2.6), 13, .2, 23, lean=(0, 1.2)); F.cloak('ash', .6, 300, 4., 3.8, 13, .2, (.6, 1.6), 24, tatter=2.4); F.hood('ash', 1.6, 1.); c = F.headat; [F.ball(c + [e * .4, -1.35, .9], .2, 'ember') for e in (-1, 1)]; F.wear(('chest', 'arm'), 'ash', .25, 2)
    for k_ in 'LR': a, b = F.p(f'upperarm01.{k_}'), F.p(f'wrist.{k_}'); m = F.p(f'lowerarm01.{k_}'); F.tube([a, m, b], [1.1, 1.15, 1.5], 'ash', 18, 1., False); [F.tube([b + [x, 0, -.4], b + [x * 1.2, .5, -2.4 - r.random()], b + [x, .9, -4 - 1.6 * r.random()]], [.5, .34, .02], 'ash', 6, .4) for x in (-.8, 0, .8)]
    [F.ball(c + [r.normal() * 3.6, r.normal() * 2.5, r.uniform(-14, 3)], r.uniform(.07, .16), 'ember') for _ in range(26)]; light('POINT', tuple(F.P(c + [0, -2., .4])), (0, 0, 0), 240., .4, (1., .35, .06))
@foe('harpy', w=62, up=46, k=1.)
def _(F):
    F.body(0, .3, .45, .2, limbs=limbs([(1, .25, .55), (1, .1, .75), None], [(-1, .25, .55), (-1, .1, .75), None], {('leg', 'L'): [(.3, -.7, -1), (.1, .8, -1), (0, -.8, -.9)], ('leg', 'R'): [(-.3, -.35, -1), (-.1, .9, -1), (0, -.7, -1)]}), curl=20, bend={'spine02': rot((1, 0, 0), 12), 'head': rot((1, 0, 0), -10)}); F.at = F.at + mn([0, 0, 1.3]); F.wear(('head', 'fore', 'arm', 'hand'), 'flesh', 0.); F.wear(('chest',), 'feather', .16, 1); F.wear(('thigh',), 'feather', .3, 1); F.wear(('shin', 'foot'), 'nail', .02); hairdo(F, True, 'mane'); eyes(F, 'ember', .4, .66, 1.12, .15); r = np.random.default_rng(3); F.robe('feather', 10.6, 7., (1.6, 1.3), (2.4, 2.1), 14, .16, 25)
    for k_, e in (('L', 1), ('R', -1)):
        P = [F.p(f'upperarm01.{k_}'), F.p(f'lowerarm01.{k_}'), F.p(f'wrist.{k_}'), F.p(f'wrist.{k_}') + [e * 2.2, .1, 1.6]]; L_ = np.cumsum([0] + [np.linalg.norm(P[i + 1] - P[i]) for i in range(3)]); at_ = lambda t: mn([np.interp(t * L_[-1], L_, [q[j] for q in P]) for j in range(3)])
        for row, (n, ln, wd, m) in enumerate(((22, 8.4, .62, 'mane'), (20, 5.6, .6, 'feather'), (18, 3.2, .55, 'brown'))):
            for i in range(n): t = i / (n - 1); o = at_(t) + [0, .5 + .22 * (2 - row), 0]; d = un([e * (-.1 + 1.25 * t ** 1.6), .28, -1 + .95 * t ** 2]); l_ = ln * (.62 + .5 * math.sin(t * 2.2 + .5)) * (.95 + .1 * r.random()); s_ = un(np.cross(d, [0, 1, 0])) * wd; F.slab([o - s_ * .5, o + s_ * .5, o + d * l_ * .8 + s_, o + d * l_, o + d * l_ * .8 - s_], .1, m)
    for k_ in 'LR': q = F.p(f'foot.{k_}', 1); [F.tube([q, q + [x, -.9, -.1], q + [x * 1.35, -1.5, -.75]], [.22, .2, .02], 'ivory', 6) for x in (-.6, 0, .6)]
def dragon(F, hide, belly, legs=4, size=1., eye='ember', breath=False):
    """A long body in coils of muscle, a neck that arches, wings with the light behind them."""
    B_ = mn([(0, 17.5, 1.2), (3.2, 15.5, .9), (4.6, 12, 1.5), (3.2, 8.6, 3.4), (.8, 5.4, 5.6), (0, 1.8, 7.4), (0, -2., 8.8), (0, -4.6, 11.4), (0, -5.2, 15.), (0, -5., 18.4), (0, -6.4, 21.), (0, -8.6, 21.6)]); from scipy.interpolate import CubicSpline
    t = np.linspace(0, 1, len(B_)); u = np.linspace(0, 1, 72); P = CubicSpline(t, B_)(u); R_ = np.interp(u, t, [.12, .4, .75, 1.3, 2.3, 3., 3.1, 2.5, 1.75, 1.35, 1.25, 1.1]); parts = [F.tube(P, R_, hide, 20), F.ball(B_[-1] + [0, -1.2, .1], (1.35, 2.1, 1.15), hide), F.tube([B_[-1] + [0, -2., .1], B_[-1] + [0, -4.9, -.5]], [1.05, .62], hide, 12, 1.2)]
    for e in (-1, 1):
        parts += [F.tube([(e * 1.7, 2.6, 7.2), (e * 3.9, .6, 5.2), (e * 3.7, 3.2, 2.6), (e * 3.9, 1.4, .5)], [2.1, 1.5, .8, .75], hide, 12)]
        if legs == 4: parts += [F.tube([(e * 1.8, -3.4, 9.), (e * 3.4, -2.8, 6.), (e * 3.3, -4.6, 3.), (e * 3.5, -5.4, .5)], [1.6, 1.1, .65, .7], hide, 12)]
    o = F.fuse(parts, hide, .3); warts(o, .05 * F.k, 1.2, 3); [F.tube([(e * (3.9 if y > 0 else 3.5), y, .5), (e * (3.9 if y > 0 else 3.5) + x, y - 1.6, .3), (e * (3.9 if y > 0 else 3.5) + x * 1.3, y - 2.4, .02)], [.42, .3, .03], 'ivory', 6) for e in (-1, 1) for y in ((1.2, -5.6) if legs == 4 else (1.2,)) for x in (-.7, 0, .7)]
    k = slice(30, 66); T_ = np.gradient(P, axis=0); T_ /= np.linalg.norm(T_, axis=1)[:, None]; dn_ = np.cross(np.cross(T_, [0, 0, 1.]) * 1. + [1e-6, 0, 0], T_); dn_ = np.where((P[:, 1:2] < -3.5), mn([0, -1., -.25]), mn([0, -.3, -1.])); dn_ = dn_ - T_ * (dn_ * T_).sum(1)[:, None]; dn_ /= np.linalg.norm(dn_, axis=1)[:, None]; F.tube((P + dn_ * R_[:, None] * .42)[k], R_[k] * .72, belly, 16); up_ = -dn_
    for i in range(6, 68, 3): h_ = .55 + .55 * R_[i] ** .6; F.slab([P[i] + up_[i] * R_[i] * .9 - T_[i] * .7, P[i] + up_[i] * R_[i] * .9 + T_[i] * .5, P[i] + up_[i] * (R_[i] + h_) - T_[i] * .9], .16, 'nail')
    H = B_[-1]; [F.tube([H + [e * .7, .1, .8], H + [e * 1.2, 1.7, 1.9], H + [e * 1.1, 3.6, 2.1]], [.42, .28, .03], 'ivory', 10) for e in (-1, 1)]; [F.tube([H + [e * 1., -.3, .1], H + [e * 1.8, .9, .2]], [.26, .03], 'ivory', 8) for e in (-1, 1)]; [F.ball(H + [e * .95, -1.75, .62], .24, eye) for e in (-1, 1)]; F.tube([H + [0, -1.3, -.85], H + [0, -3.4, -1.7], H + [0, -4.5, -1.75]], [.75, .55, .3], hide, 10, 1.3); [F.tube([H + [e * x, -y, z], H + [e * x, -y - .05, z - .55]], [.12, .02], 'ivory', 6) for e in (-1, 1) for x, y, z in ((.62, 4.6, -.75), (.72, 3.7, -.65), (.8, 2.9, -.55))]
    if breath: F.ball(H + [0, -3., -1.0], (.55, 1.1, .35), 'lamp'); light('POINT', tuple(F.P(H + [0, -5.2, -1.2])), (0, 0, 0), 2600. * F.k, 1., (1., .5, .15)); [F.ball(P[i] + dn_[i] * (R_[i] * 1.02), .3, 'ember') for i in range(46, 60, 2)]
    for e in (-1, 1):
        S_ = mn([e * 1.9, -1., 11.]); E = mn([e * 9., 2.6, 19.5]); W_ = mn([e * 14.5, .6, 27.]); tips = [mn([e * 24.5, 3.4, 24.]), mn([e * 23., 5.2, 15.]), mn([e * 17.5, 6.2, 9.]), mn([e * 10., 6., 6.5])]; F.tube([S_, (S_ + E) / 2 + [0, 0, .6], E, W_], [1.15, .85, .62, .4], hide, 12); F.tube([W_, W_ + [e * .3, -.9, 1.5]], [.3, .03], 'ivory', 8)
        ribs = []
        for tip in tips: c_ = (W_ + tip) / 2 + un(np.cross(tip - W_, [0, 1., 0])) * -e * 1.6; w = np.linspace(0, 1, 15)[:, None]; ribs.append(W_ * (1 - w) ** 2 + 2 * c_ * w * (1 - w) + tip * w ** 2); F.tube(ribs[-1], np.linspace(.32, .07, 15), hide, 8)
        w = np.linspace(0, 1, 15)[:, None]; ribs.append(S_ * (1 - w) + (mn([e * 1.8, 5., 7.6])) * w); root = np.concatenate([np.linspace(W_, E, 8), np.linspace(E, S_, 8)[1:]])
        for a_, b_, last in zip(ribs, ribs[1:], (0, 0, 0, 1)):
            v = np.linspace(0, 1, 11); G = []
            for j, vv in enumerate(v): hang = (4 * vv * (1 - vv)); line = a_ * (1 - vv) + b_ * vv; top_ = W_ * (1 - vv) + S_ * vv if last else W_; arch_ = (E - (W_ + S_) / 2) * hang * .9 if last else 0; full = line + (np.linspace(1, 0, 15)[:, None]) * arch_; pull = np.linspace(0, 1, 15)[:, None] ** 2 * hang; G.append(full + (top_ - full) * pull * .3 + mn([0, .9, 0]) * hang * np.linspace(0, 1, 15)[:, None])
            F.sheet(np.stack(G), belly if hide != 'drakeskin' else 'membrane', .08, 1)
@foe('wyvern', 8.4, 100, 66, 26, 1.25)
def _(F): dragon(F, 'wyvernskin', 'membrane2', 2, eye='lamp')
@foe('drake', 14.5, 170, 108, 60, 2.15)
def _(F): dragon(F, 'drakeskin', 'membrane', 4, breath=True)
@foe('wolf', 7., 54, 34, 26, 1.3)
def _(F):
    a = [F.tube([(0, 5., 6.4), (0, 3., 6.5), (0, .4, 6.3), (0, -2.2, 6.9), (0, -3.6, 7.6)], [1.35, 1.7, 1.55, 2.05, 1.75], 'dire', 16), F.tube([(0, -3., 7.4), (0, -4.8, 9.), (0, -6., 9.8)], [1.85, 1.55, 1.15], 'dire', 14), F.ball((0, -6.5, 10.), (1.15, 1.4, 1.1), 'dire'), F.tube([(0, -7.2, 9.9), (0, -9.5, 9.4)], [.72, .44], 'dire', 10), F.tube([(0, 5.6, 7.), (0, 7.6, 7.4), (0, 9.6, 6.4), (0, 10.8, 4.8)], [.5, .95, .85, .08], 'dire', 12)]
    for x, y, q in ((-1.15, -2.6, -1.1), (1.15, -2.9, .5)): a.append(F.tube([(x, y, 6.6), (x * 1.15, y - .2 + q * .4, 3.6), (x * 1.15, y + q, 1.), (x * 1.15, y + q - .7, .45)], [1.2, .7, .46, .5], 'dire', 10))
    for x, y, q in ((-1.1, 4.2, .9), (1.1, 4.6, -.4)): a.append(F.tube([(x, y, 6.4), (x * 1.2, y - .5 + q * .3, 4.4), (x * 1.2, y + 1.1 + q * .6, 2.6), (x * 1.2, y + .5 + q, .8), (x * 1.2, y - .3 + q, .4)], [1.45, .95, .55, .45, .5], 'dire', 10))
    [a.append(F.tube([(x, -6.1, 10.7), (x * 1.35, -5.9, 12.2)], [.5, .08], 'dire', 8, .6)) for x in (-.62, .62)]; warts(F.fuse(a, 'dire', .2), .1, 2.2, 5); r = np.random.default_rng(8)
    for i in range(70): t = r.random(); p = mn([r.normal() * .75, -5.4 + 8.4 * t, 10.1 - 1.9 * min(1, t * 2.4) - .3 * t]); F.tube([p, p + [r.normal() * .15, 1.3 + .4 * r.random(), .75 - .5 * t]], [.3, .02], 'dire' if i % 3 else 'fur', 5)
    F.ball((0, -9.75, 9.55), .26, 'black'); F.tube([(0, -7., 9.05), (0, -8.9, 8.15)], [.5, .28], 'dire', 8); F.tube([(0, -7.1, 9.35), (0, -8.8, 8.75)], [.36, .2], 'ember', 8); [F.tube([(e * x, -y, z), (e * x, -y - .06, z + h)], [.1, .01], 'ivory', 5) for e in (-1, 1) for x, y, z, h in ((.33, 9.2, 9.15, -.62), (.42, 8.6, 9.2, -.45), (.24, 8.7, 8.3, .5))]; [F.ball((x, -7.5, 10.45), .19, 'lamp') for x in (-.55, .55)]
@foe('bear', 7.8, 58, 52, 24, 1.38)
def _(F):
    a = [F.tube([(0, .9, 5.2), (0, .5, 8.4), (0, 0, 11.6), (0, -.2, 13.8)], [2.7, 3.25, 2.95, 2.1], 'bear', 18), F.ball((0, -.7, 16.2), (1.75, 1.8, 1.6), 'bear'), F.tube([(0, -1.9, 16.), (0, -3.7, 15.75)], [1., .66], 'bear', 12), F.ball((0, .9, 13.6), (2.3, 1.7, 1.5), 'bear')]
    for e, w in ((-1, .4), (1, 0)): a += [F.tube([(e * 2.1, .1, 13.), (e * 4.5, -1.2, 13.2 + w * 2), (e * 5., -3., 15.4 + w * 3)], [1.45, 1.2, .95], 'bear', 12), F.ball((e * 5.05, -3.3, 16. + w * 3), (1.05, .9, 1.05), 'bear'), F.tube([(e * 1.7, .8, 6.4), (e * 2.3, -.7, 3.6), (e * 2.4, .3, 1.)], [2.05, 1.5, 1.05], 'bear', 12), F.tube([(e * 2.4, .4, .7), (e * 2.6, -1.9, .6)], [.95, .85], 'bear', 10), F.ball((e * 1.25, -.4, 17.6), (.62, .4, .62), 'bear')]
    warts(F.fuse(a, 'bear', .26), .12, 1.8, 6); F.tube([(0, -2.8, 16.05), (0, -4., 15.85)], [.78, .6], 'brown', 12); F.ball((0, -4.45, 16.), (.42, .3, .3), 'black'); F.tube([(0, -2.2, 14.9), (0, -3.6, 14.35)], [.7, .45], 'brown', 10); F.tube([(0, -2.3, 15.3), (0, -3.6, 14.95)], [.5, .34], 'ember', 8); [F.tube([(e * .38, -y, z), (e * .4, -y - .05, z + h)], [.13, .01], 'ivory', 5) for e in (-1, 1) for y, z, h in ((3.95, 15.4, -.7), (3.4, 14.6, .6))]; [F.ball((x, -2.05, 16.85), .17, 'lamp') for x in (-.62, .62)]
    [F.tube([(e * 5.05 + x, -3.9, 16.5 + w * 3), (e * 5.05 + x * 1.3, -4.9, 16.9 + w * 3), (e * 5.05 + x * 1.35, -5.3, 16.1 + w * 3)], [.19, .16, .02], 'ivory', 6) for e, w in ((-1, .4), (1, 0)) for x in (-.7, -.23, .23, .7)]; [F.tube([(e * 2.6 + x, -2.5, .55), (e * 2.6 + x * 1.2, -3.3, .15)], [.16, .02], 'ivory', 5) for e in (-1, 1) for x in (-.55, 0, .55)]
# ---- where they live, seen from the front: each stands behind its owners while they fight
def den(name, w=130, up=62, dn=30):
    def deco(fn): A[f'den-{name}'] = (lambda kit, M: (more(M), mats_(M), fn(kit.push((0, 0, 0), Rz(45)), Fig(M, Rz(45)), M, np.random.default_rng(len(name) * 7)), kit.pop()), w, up, dn); return fn
    return deco
flat = lambda V: np.c_[V[:, :2], np.maximum(V[:, 2], 0.)]   # nothing reaches under the ground
def rocks(F, at, mat='crag', seed=0): [F.put(flat(v * r * mn([1., .9, q]) + mn([x, y, z])), f, mat, False) for i, (x, y, z, r, q) in enumerate(at) for v, f in [blob(1., 3, .34, 1.35, seed + i)]]
def bones(F, r, n, box):
    x0, x1, y0, y1 = box
    for i in range(n):
        p = mn([r.uniform(x0, x1), r.uniform(y0, y1), .35]); a = r.random() * 6.3; d = mn([math.cos(a), math.sin(a), 0]); L = r.uniform(1.6, 3.4)
        if i % 5 == 0: F.ball(p + [0, 0, .6], (.95, 1.15, 1.), 'ivory'); F.ball(p + [0, -1., .35], (.62, .6, .5), 'ivory'); [F.ball(p + [e * .36, -.98, .75], .24, 'black') for e in (-1, 1)]
        elif i % 5 == 1: [F.tube([p + d * j * .8, p + d * j * .8 + [d[1] * 1.3, -d[0] * 1.3, 1.6], p + d * j * .8 + [d[1] * .5, -d[0] * .5, 2.9]], [.2, .2, .06], 'ivory', 6) for j in range(4)]
        else: F.tube([p - d * L / 2, p + d * L / 2], [.24, .24], 'ivory', 6); [F.ball(p + d * L / 2 * e, .4, 'ivory') for e in (-1, 1)]
def shrubs(F, M, at): [plant(tree_mesh(k, i + 3, M, h), *F.P((x, y, 0))[:2], 0., 1., i * 1.7) for i, (k, h, x, y) in enumerate(at)]
MOUTH = [(-19, 1, 6, 12, .95), (19, 2, 6, 12.5, .9), (-11, 5, 17, 10, .8), (12, 6, 17, 10.5, .8), (0, 6, 22, 12, .62), (0, 20, 12, 19, .9), (-28, 7, 2, 8, .8), (29, 8, 2, 8, .7), (-24, -7, 1, 4.4, .8), (25, -7, 1, 4, .8), (-15, -8, .6, 2.4, .8), (17, -9, .5, 2.2, .8)]
def mouth(F, k=1.): F.ball((0, 3, 6), (11 * k, 6, 11.5 * k), 'soot')
@den('cave', 160, 84)
def _(k, F, M, r): rocks(F, MOUTH); mouth(F); bones(F, r, 20, (-15, 15, -17, -5)); shrubs(F, M, (('dead', 26, -33, 16), ('dead', 22, 36, 14), ('bush', 7, -30, -5), ('heath', 6, 33, -4)))
@den('web', 164, 88)
def _(k, F, M, r):
    rocks(F, MOUTH, seed=20); mouth(F); shrubs(F, M, (('dead', 34, -30, 8), ('dead', 30, 32, 10), ('dead', 24, -17, 20), ('heath', 6, 30, -6))); C = mn([0, -4.5, 11]); a = np.arange(13) * 2 * np.pi / 13 + .1; E = [C + mn([math.cos(q) * (17 + 3 * math.sin(i * 2)), -1.5 * abs(math.cos(q)), math.sin(q) * (12.5 + 2 * math.cos(i * 3))]) for i, q in enumerate(a)]; [F.rod(C, e, .11, 'silk') for e in E]
    for t in np.linspace(.14, .96, 9): [F.tube([C + (E[i] - C) * t, C + ((E[i] + E[(i + 1) % 13]) / 2 - C) * t * .93, C + (E[(i + 1) % 13] - C) * t], .085, 'silk', 5, 1, False) for i in range(13) if (i * 7 + int(t * 50)) % 11]
    for x, y, h in ((-17, -9, 5.2), (14, -10, 4.4), (21, -5, 5.6)): F.ball((x, y, h * .5), (1.7, 1.6, h * .56), 'silk', .12, 3); [F.tube([(x + 1.72 * math.cos(q), y + 1.62 * math.sin(q), h * .5 + z) for q in np.linspace(0, 6.28, 18)], .1, 'cream', 5) for z in (-1, -.2, .7)]
    bones(F, r, 12, (-13, 13, -17, -8))
@den('nest', 154, 92)
def _(k, F, M, r):
    rocks(F, [(0, 6, 6, 21, .75), (-17, 2, 2, 11, .8), (18, 3, 3, 12, .9), (-7, 10, 17, 13, .75), (9, 9, 19, 12, .8), (0, 9, 27, 11, .5), (-27, 0, 0, 5, .7), (28, -2, 0, 5.4, .7)], seed=40); c = mn([0, 7, 32.5])
    for i in range(210): a = r.random() * 6.283; q = 10.5 + r.normal() * 1.1; h = r.uniform(-1.6, 3.2); p = c + mn([math.cos(a) * q, math.sin(a) * q * .85, h]); d = un([-math.sin(a) + r.normal() * .35, math.cos(a) + r.normal() * .35, r.normal() * .25]); F.rod(p - d * r.uniform(2, 4.4), p + d * r.uniform(2, 4.4), r.uniform(.14, .34), 'wood' if i % 3 else 'straw')
    F.ball(c + [0, 0, -.6], (9.5, 8., 2.), 'straw', .1); [F.ball(c + mn([x, y, 2.4]), (2., 2., 2.8), 'cream', .02) for x, y in ((-2.8, -.4), (1.4, 1.4), (2.6, -2.2))]; bones(F, r, 18, (-16, 16, -22, -14)); shrubs(F, M, (('dead', 28, -27, 14), ('bush', 6, 29, 8)))
@den('pool', 180, 82, 34)
def _(k, F, M, r):
    n = 60; a = np.arange(n) * 2 * np.pi / n; R_ = 1 + .1 * np.sin(a * 3 + 1) + .07 * np.sin(a * 5); q = lambda s_, z: [(math.cos(t) * 33 * s_ * u, math.sin(t) * 19 * s_ * u + 2, z) for t, u in zip(a, R_)]; F.slab(q(1.07, .1), .3, 'earth'); F.slab(q(1., .35), .3, 'mere'); rocks(F, [(-34, 12, 1, 7, .7), (34, 14, 1, 8, .8), (-20, 22, 2, 9, .8), (12, 24, 3, 11, .8), (30, -10, 0, 3.4, .7), (-31, -8, 0, 3.8, .7), (2, 25, 1, 7, .9)], seed=60)
    for i in range(130): t = r.random() * 6.283; u = 1.02 + r.normal() * .06; x, y = math.cos(t) * 33 * u, math.sin(t) * 19 * u + 2; h = r.uniform(4, 11) * (1 if y > 0 else .55); b = r.normal() * 1.4; F.tube([(x, y, 0), (x + b * .4, y, h * .6), (x + b * 1.6, y, h)], [.2, .16, .03], 'moss' if i % 3 else 'straw', 5); i % 9 == 0 and F.tube([(x + b * .5, y, h * .7), (x + b * .8, y, h * .9)], [.42, .42], 'hide', 8)
    shrubs(F, M, (('dead', 38, -26, 18), ('dead', 32, 27, 20), ('dead', 26, 4, 27))); bones(F, r, 12, (-24, 24, -25, -19)); [F.ball((x, y, .6), (1.8, 1.3, .16), 'moss') for x, y in ((-12, -3), (-9, 1), (8, -6), (14, 3), (17, 0))]
@den('barrow', 190, 74, 32)
def _(k, F, M, r):
    v, f = blob(1., 4, .06, 1.2, 3); F.put(flat(v * mn([31, 22, 19]) + mn([0, 13, 0])), f, 'moss'); [k.box('ashlar', (x, -8, -1), (5, 6, 17)) for x in (-8.5, 8.5)]; k.box('ashlar', (0, -8, 15), (25, 7, 5)); k.box('soot', (0, -7, 0), (12, 4, 15.5)); light('AREA', tuple(F.P((0, -11, 7))), tuple(F.P((0, -40, 2))), 9000, 8, (.35, 1., .62)); [F.ball((r.uniform(-4, 4), -10 - r.random() * 3, r.uniform(1, 12)), r.uniform(.12, .3), 'ghosteye') for _ in range(16)]
    for i, x in enumerate((-31, -22, 21, 31)): k.box('ashlar', (x, -11 + abs(x) * .35, -1), (5, 3.2, 15 + 5 * math.sin(i * 2.3)), Ry(5 * math.sin(i * 3)) @ Rz(8 * math.cos(i)), taper=.24)
    k.box('ashlar', (13.5, -15, 0), (4.4, 1.6, 8), Rx(-8)); bones(F, r, 16, (-15, 11, -22, -13)); shrubs(F, M, (('dead', 32, -36, 16), ('heath', 7, 36, 4), ('heath', 6, -34, -2)))
@den('chapel', 196, 124, 32)
def _(k, F, M, r):
    def pillar(x, y, h): k.box('ashlar', (x, y, -1), (5.4, 5.4, h)); k.box('ashlar', (x, y, 0), (6.6, 6.6, 3))
    for x, h in ((-30, 26), (-13, 47), (13, 47), (30, 34)): pillar(x, 6, h)
    t = np.linspace(0, math.pi, 15); P = [(13 * math.cos(a), 46 + 16 * math.sin(a) ** .9) for a in t]; [k.beam('ashlar', (a[0], 6, a[1]), (b[0], 6, b[1]), 5) for a, b in zip(P, P[1:])]; k.box('ashlar', (-21.5, 8, -1), (13, 3.4, 20)); k.box('ashlar', (21.5, 8, -1), (13, 3.4, 27)); k.box('ashlar', (0, 1, 0), (15, 7, 6)); k.box('stone', (0, 1, 6), (17, 8.5, 1.4)); k.box('ashlar', (0, 9, 0), (30, 26, 1.1))
    [F.tube([(x, y, 7.3), (x * .9, y, 9 + h * .4), (x * .8, y, 9 + h)], [.9, .7, .05], 'ember', 8) for x, y, h in ((-4, 1, 3), (0, 0, 5), (4, 1, 3.4))]; light('POINT', tuple(F.P((0, -5, 14))), (0, 0, 0), 9000., 2., (1., .42, .1)); [F.ball((r.normal() * 9, r.normal() * 5, r.uniform(4, 34)), r.uniform(.12, .3), 'ember') for _ in range(40)]; rocks(F, [(r.uniform(-34, 34), r.uniform(-14, -5), .6, r.uniform(1.4, 3.4), .8) for _ in range(16)], 'ashlar_', 80); bones(F, r, 12, (-18, 18, -18, -9)); shrubs(F, M, (('dead', 30, -38, 14), ('dead', 24, 40, 12)))
@den('hold', 196, 82, 30)
def _(k, F, M, r):
    rocks(F, [(-15, 6, 8, 9, 1.5), (15, 6, 8, 9, 1.5), (0, 6, 24, 15, .36), (-1, 20, 8, 17, 1.), (-33, 8, 3, 8, 1.), (33, 9, 3, 8, 1.1)], seed=100); F.ball((0, 6, 7), (8.5, 6, 11), 'soot'); [F.tube([(x, -3 + abs(x) * .25, 0), (x * 1.02, -4 + abs(x) * .25, h), (x * 1.03, -4.4 + abs(x) * .25, h + 2.6)], [1., .85, .06], 'wood', 9) for x, h in ((-38, 11), (-34, 13), (-30, 12), (-26, 14), (26, 13), (30, 12), (34, 14), (38, 11))]
    for x in (-21, 21): F.rod((x, -8, 0), (x, -8, 14), .5, 'wood'); F.ball((x, -8.4, 15), (1.5, 1.7, 1.6), 'ivory'); F.ball((x, -9.9, 14.3), (.95, .8, .8), 'ivory'); [F.ball((x + e * .6, -9.8, 15.2), .4, 'black') for e in (-1, 1)]
    [F.rod((math.cos(a) * 4.4, math.sin(a) * 4.4 - 13, .5), (0, -13, 5), .6, 'wood') for a in np.arange(6) * 1.05]; [F.tube([(x, y - 13, 1), (x * .8, y * .8 - 13, h * .5), (x * .2, y * .3 - 13, h)], [1.4, 1.1, .06], 'ember', 8) for x, y, h in ((0, 0, 13), (1.6, .8, 9), (-1.5, .8, 8.4), (.3, -1.6, 8))]; light('POINT', tuple(F.P((0, -15, 9))), (0, 0, 0), 7000., 1.6, (1., .5, .15)); bones(F, r, 22, (-17, 17, -22, -9))
@den('hoard', 320, 168, 46)
def _(k, F, M, r):
    rocks(F, [(x * 1.75, y * 1.6, z * 1.75, q * 1.75, s_) for x, y, z, q, s_ in MOUTH] + [(-52, 22, 6, 20, 1.1), (54, 24, 8, 22, 1.2), (0, 40, 40, 30, .8)], 'crag', 120); F.ball((0, 6, 11), (20, 10, 21), 'soot'); light('POINT', tuple(F.P((0, -6, 14))), (0, 0, 0), 34000., 5., (1., .4, .1)); v, f = blob(1., 4, .16, 2.4, 9); F.put(flat(v * mn([25, 12, 9.5]) + mn([0, -9, 0])), f, 'gold', False)
    for i in range(420): a, q = r.random() * 6.283, r.random() ** .5; x, y = math.cos(a) * q * 31, -10 + math.sin(a) * q * 14; z = 9.8 * math.sqrt(max(0, 1 - (x / 25) ** 2 - ((y + 9) / 12) ** 2)); n = un([r.normal() * .6, r.normal() * .6 - .3, 1.]); e, g = frame(n); t = np.arange(9) * 2 * np.pi / 9; F.slab([mn([x, y, z + .3]) + (e * math.cos(b) + g * math.sin(b)) * .85 for b in t], .22, 'gold')
    for x, y, z, m in ((-9, -17, 3, 'ember'), (6, -18, 3.4, 'spell'), (14, -15, 3, 'ember'), (-2, -15, 7, 'ghosteye')): F.ball((x, y, z), 1.05, m)
    k.box('plank', (-20, -17, 0), (9, 6, 5)); k.box('iron', (-20, -17, 1), (9.3, 6.3, 1)); blade(F, (9, -12, 11), (.25, -.2, -1.), 11., .7); F.lathe([(5.8, 2.3, 2.3, 20, -15), (6.2, 2.4, 2.4, 20, -15), (8.4, 2.7, 2.7, 20, -15)], 'gold'); bones(F, r, 22, (-34, 34, -34, -24))
SOLDIERS -= {q for q in A if q.startswith('den-')}
def cast_(name, r, w, up, dn=18, k=1.):
    """The beasts of troop.py, cast again on a foot of their own."""
    fn = A[f'{name}-f'][0].__defaults__[-1]; A[f'{name}-f'] = (lambda kit, M, fn=fn: (more(M), mats_(M), Mini(M, np.eye(3)).stand('black', r), fn(lambda at=(0, 0, 0), turn=0., s=1.: Fig(M, Rz(45 - 22 + turn), mn(at, float) + [0, 0, UP], s * k))), w, int(up * 1.55), dn)
for q in (('spider', 8.4, 58, 28, 28), ('serpent', 9.6, 64, 46, 28), ('revenant', 8.6, 58, 52, 26)): cast_(*q)
SOLDIERS -= {'wolf-f', 'bear-f', 'spider-f', 'serpent-f', 'revenant-f', 'ogre-f', 'troll-f', 'harpy-f', 'wight-f', 'wraith-f'}
if __name__ == '__main__':
    n = sys.argv[2:]; FINER = dict(giant=6.5, drake=6., wyvern=7., den=4.5); town.FINE = ((7., 2.6, .62, .0), (3.6, 1.35, .6, .02), (2.2, .8, .55, .03)); os.environ.setdefault('SPP', '32'); NAMES = [k for k in A if k not in SOLDIERS]
    for q in NAMES if n == ['all'] else n: town.PPU = FINER.get('den' if q.startswith('den-') else q[:-2], 8.) * float(os.environ.get('ROUGH', 1.)); town.go(sys.argv[1], 'summer', [q])
