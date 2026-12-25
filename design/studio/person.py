from scipy.spatial import cKDTree
import sys
from human import *; from bl import *; from hair import *
HAIR = {'black': (.022, .017, .014), 'brown': (.075, .038, .02), 'chestnut': (.15, .058, .024), 'red': (.32, .1, .03), 'fair': (.42, .27, .12), 'ash': (.2, .15, .1), 'grey': (.34, .32, .3), 'white': (.62, .6, .56)}
EYES = {'brown': (.09, .035, .012), 'hazel': (.17, .1, .03), 'blue': (.1, .2, .32), 'grey': (.2, .24, .26), 'green': (.1, .19, .09), 'amber': (.4, .2, .03)}

def skin_mat(tone, S):
    m = N('skin'); red, lips, dark, beard_, fr = (m.attr(k) for k in ('red', 'lips', 'dark', 'stub', 'nose')); t = np.array(tone); tc = m.n('TexCoord').outputs['Object']
    blotch = m.noise(38, 5, .6, tc); c = m.mix(m.ramp(blotch, [(.3, (0, 0, 0)), (.7, (1, 1, 1))]), tuple(t * np.array([.86, .8, .78])), tuple(np.minimum(1, t * 1.1)))
    c = m.mix(m.math('MULTIPLY', red, S.get('ruddy', .55)), c, tuple(t * np.array([1.0, .52, .46]))); c = m.mix(m.math('MULTIPLY', dark, .55), c, tuple(t * np.array([.5, .38, .38])))
    c = m.mix(m.math('MULTIPLY', beard_, S.get('stubble', 0) * .6), c, tuple(t * np.array([.34, .36, .42]))); c = m.mix(m.math('MULTIPLY', lips, .8), c, tuple(t * np.array(S.get('lipcol', (.72, .36, .34)))))
    if S.get('freckles'): c = m.mix(m.math('MULTIPLY', m.ramp(m.noise(260, 2, .5, tc), [(.6, (0, 0, 0)), (.68, (1, 1, 1))]), m.math('MULTIPLY', red, S['freckles'])), c, tuple(t * np.array([.55, .33, .25])))
    h = m.math('ADD', m.noise(420, 3, .6, tc), m.math('MULTIPLY', m.noise(120, 4, .6, tc), 1.2)); rough = m.math('SUBTRACT', .52, m.math('ADD', m.math('MULTIPLY', lips, .14), m.math('MULTIPLY', fr, .1)))
    m.bsdf(Base_Color=c, Roughness=rough, Subsurface_Weight=.22, Subsurface_Radius=(1, .36, .2), Subsurface_Scale=.006, Normal=m.bump(h, .22, .0012), Specular_IOR_Level=.42); return m.m

def eye_mat(col, gaze, c, r, S={}):
    m = N('eye'); P = m.n('NewGeometry').outputs['Position']; v = m.n('VectorMath', {'operation': 'SUBTRACT'}); m.set(v, '#0', P); v.inputs[1].default_value = c; nv = m.n('VectorMath', {'operation': 'NORMALIZE'}); m.set(nv, '#0', v)
    d = m.n('VectorMath', {'operation': 'DOT_PRODUCT'}); m.set(d, '#0', nv); d.inputs[1].default_value = gaze; a = m.math('ARCCOSINE', d.outputs['Value']); k = np.array(col)
    fib = m.noise(900, 3, .7, v.outputs[0]); iris = m.mix(fib, tuple(k * .22), tuple(np.minimum(1, k * .95))); scl = m.mix(m.noise(500, 4, .6, v.outputs[0]), S.get('sclera', (.46, .4, .355)), tuple(np.array(S.get('sclera', (.46, .4, .355))) * .85))
    c1 = m.mix(m.ramp(a, [(.16, (0, 0, 0)), (.19, (1, 1, 1))]), (.003, .003, .003), iris); c1 = m.mix(m.ramp(a, [(.36, (0, 0, 0)), (.44, (1, 1, 1))]), c1, tuple(k * .12)); c1 = m.mix(m.ramp(a, [(.44, (0, 0, 0)), (.5, (1, 1, 1))]), c1, scl)
    m.bsdf(Base_Color=c1, Roughness=.32, Coat_Weight=1., Coat_Roughness=.03, Specular_IOR_Level=.3); return m.m

def make(S):
    """S: a description of a person. Returns the posed Human and its surface."""
    h = Human().macro(S.get('male', 1), S.get('old', .2), S.get('muscle', .55), S.get('weight', .5), S.get('eth'), S.get('kid', 0.))
    for k, w in S.get('shape', {}).items(): (h.both if '/~' in k else h.add)(k.replace('/~', '/'), w)
    X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1); yaw, hy, hp, hr = S.get('yaw', 20), S.get('hyaw', -16), S.get('hpitch', 2), S.get('hroll', 2)
    R = {'root': rot(Y, yaw), 'neck01': rot(Y, hy * .25), 'neck02': rot(Y, hy * .2), 'neck03': rot(Y, hy * .2) @ rot(X, hp * .4), 'head': rot(Y, hy * .35) @ rot(X, hp * .6) @ rot(Z, hr), 'jaw': rot(X, S.get('jaw', 0)),
         'upperarm01.L': rot(Z, -34) @ rot(Y, 0), 'upperarm01.R': rot(Z, 34), 'clavicle.L': rot(Z, S.get('shrug', -3)), 'clavicle.R': rot(Z, -S.get('shrug', -3))}
    h.neutral = h.V.copy(); h.pose(R); h.R = h.M['head'][:3, :3]; return h

def body(h, S, O):
    C = base()[0]; ax = np.abs(C[:, 0]); y, z = C[:, 1], C[:, 2]; m = lambda *n: np.clip(np.max([moved(x) for x in n], 0) * 1.6, 0, 1)
    lips = np.clip(np.maximum(moved('mouth/mouth-upperlip-volume-incr'), moved('mouth/mouth-lowerlip-volume-incr')) * 1.5, 0, 1) * (np.hypot(ax / .29, (y - 6.61) / .1) < 1.05)
    nose = ss(.2, .08, ax) * ss(7.05, 6.92, y) * ss(6.78, 6.85, y) * (z > 1.2); cheek = np.exp(-(((ax - .42) / .16) ** 2 + ((y - 6.93) / .13) ** 2)) * (z > .7); ears = moved('ears/l-ear-scale-incr') + moved('ears/r-ear-scale-incr')
    dark = np.exp(-(((ax - .31) / .17) ** 2 + ((y - 7.2) / .08) ** 2)) * .75 * (z > .9) + np.exp(-(((ax - .2) / .06) ** 2 + ((y - 7.3) / .08) ** 2)) * .4 * (z > .9)
    stub = beard('full')(C[:, 0], y, z) * (y > 6.05) + scalp(S.get('recede', 0))(C[:, 0], y, z) * (y > 6.4) * (S.get('scalpshade', 1))
    sk = skin_mat(S['skin'], S); o = mesh('body', B((h.V - O) * .1), [f for f in h.faces('body') if C[f].mean(0)[1] > S.get('neckline', 5.3) and abs(C[f].mean(0)[0]) < 1.2], sk, sub=2, attrs=dict(red=np.clip(cheek + nose * .9 + ears * .6, 0, 1), lips=lips, dark=np.clip(dark, 0, 1), stub=np.clip(stub, 0, 1), nose=nose))
    cam = np.array(S.get('look', (0, 7.4, 28.)))
    for sd in 'lr':
        i = np.unique(np.concatenate(h.faces(f'helper-{sd}-eye'))); p = h.V[i]; c = (p.min(0) + p.max(0)) / 2; r = np.median(np.linalg.norm(p - c, axis=1)); g = nrm(cam - c); cb = B((c - O) * .1); u, w = np.meshgrid(np.linspace(0, 2 * np.pi, 49), np.linspace(0, np.pi, 33))
        sp = np.stack([np.sin(w) * np.cos(u), np.sin(w) * np.sin(u), np.cos(w)], -1).reshape(-1, 3); a = np.arccos(np.clip(sp @ B(g), -1, 1)); rr = r * (1 + .045 * ss(.55, .2, a)); f = [[j * 49 + k, j * 49 + k + 1, (j + 1) * 49 + k + 1, (j + 1) * 49 + k] for j in range(32) for k in range(48)]
        mesh('eye', cb + sp * rr[:, None] * .1, f, eye_mat(EYES[S.get('eye', 'brown')], tuple(B(g)), tuple(cb), r * .1, S))
    lm = N('lash'); lm.bsdf(Base_Color=(.012, .008, .006), Roughness=.6, Alpha=.55); lf = [f for f, g in zip(h.F, h.G) if 'eyelashes' in g]; mesh('lash', B((h.V - O) * .1), lf, lm.m)
    return o

def brows(h, S, O, rng, sk):
    k = S.get('brow', 1.); col = np.array(HAIR[S.get('browcol', S.get('hair', 'brown'))]); G = []
    mask = lambda x, y, z: (np.abs(y - (7.485 + .055 * np.sin(np.clip((np.abs(x) - .1) / .48, 0, 1) * 2.6) - .05 * ss(.4, .6, np.abs(x)))) < (.021 * k * (1 - .6 * ss(.3, .6, np.abs(x))) + .004)) * ss(.09, .14, np.abs(x)) * ss(.6, .5, np.abs(x)) * (z > .8)
    P, Q, C = sk.sample(int(500 + 500 * k), mask, rng); sg = np.sign(C[:, :1]); t = ss(.12, .3, np.abs(C[:, 0]))[:, None]; d = (np.c_[sg * (.35 + t * .9), .8 - t * .95, np.zeros(len(C))]) @ h.R.T
    S1 = grow(sk, P, Q, lambda p, u: d, (.075 + .05 * rng.random(len(P))) * min(1.3, .6 + .4 * k), rng, 6, .5, 0, (.002, .012), lift=.12); strands('brow', children(S1, 2, .008, rng, .5, .003) - O, hair_mat(tuple(col * .9 + np.array(S['skin']) * .12), S.get('grey', 0)), .0021, .0006)

def head_hair(h, S, O, rng, sk):
    st = S.get('style', 'short'); R = h.R.T; loc = lambda x, y, z: np.array([x, y, z], float); hd = h.joint('head____head')
    if st == 'none': return
    mask0 = scalp(S.get('recede', 0)); capped = S.get('capped'); mask = (lambda x, y, z: mask0(x, y, z) * ss(7.95, 7.8, y)) if capped else mask0; n = 2600; P, Q, C = sk.sample(n, mask, rng); x, y, z = C[:, :1], C[:, 1:2], C[:, 2:3]; sg = np.where(np.abs(x) < .001, 1, np.sign(x - S.get('part', 0)))
    len0 = {'crop': .28, 'short': .55, 'swept': 1.3, 'bob': 2.1, 'long': 4.4, 'tied': 1.7, 'braid': 1.9}[st] * S.get('len', 1)
    if st == 'crop': comb = np.c_[x * .3, -.4 + 0 * x, .5 - 0 * x]; a = dict(stiff=.3, grav=.3, gap=(.02, .09), lift=.7)
    elif st == 'short': comb = np.c_[sg * .55 + x * .8, -.25 - .6 * (8.4 - y), np.where(z > .7, .1, -.6)]; a = dict(stiff=.4, grav=.45, gap=(.02, .12), lift=.55)
    elif st == 'swept': comb = np.c_[x * .7, .15 - .5 * (8.3 - y), -1.1 + 0 * x]; a = dict(stiff=.42, grav=.6, gap=(.03, .15), lift=.55)
    elif st in ('tied', 'braid'): comb = np.c_[-x * .5, -.1 - .35 * (y - 7.4), -1.2 + 0 * x]; a = dict(stiff=.55, grav=.15, gap=(.02, .12), lift=.45)
    else: comb = np.c_[sg * 1. + x * .5, -.35 + 0 * x, np.where(z > .75, -.35, -.5)]; a = dict(stiff=.42, grav=1., gap=(.03, .15), lift=.25, wave=S.get('wave', .3), hug=.45)
    elf = S.get('elf', 0) > .5
    if elf and st == 'long': comb = np.c_[sg * np.where(z > .6, .75, .3) + x * .4, -.12 + 0 * x, np.where(z > .6, -1., -.8)]; a.update(stiff=.36, grav=.8)  # swept back, so that the ears are free
    comb = nrm(comb) @ R; L = len0 * (.8 + .4 * rng.random(len(P))); 
    if st in ('bob', 'long'): L *= (.72 + .28 * ss(7.2, 8.3, C[:, 1]))
    if capped: a.update(gap=(.02, .07), lift=.1); comb = nrm(np.c_[x * .3, -1 + 0 * x, -.25 + 0 * x]) @ R
    G = grow(sk, P, Q, lambda p, t: comb, L, rng, 26 if st == 'long' else 16, curl=S.get('curl', .06), **a); mat = hair_mat(HAIR[S.get('hair', 'brown')], S.get('grey', 0))
    if elf:  # no strand lies over an ear
        w = np.maximum(moved('ears/l-ear-shape-pointed'), moved('ears/r-ear-shape-pointed')) > .03; d, _ = cKDTree(h.V[w]).query(G.reshape(-1, 3)); G = G[d.reshape(G.shape[:2]).min(1) > .16]
    strands('hair', children(G, 16, .045 if st != 'crop' else .06, rng, .7 if st != 'crop' else .1, .006) - O, mat, .0042, .0014)
    if st == 'braid':  # three strands, brought forward over a shoulder
        sd = -S.get('side', 1); M = h.M['spine01'][:3, :3]; nk = h.joint('neck01____head'); ctl = nk + np.array([[sd * .1, 1.15, -.85], [sd * .62, .75, -.75], [sd * 1.0, .3, -.2], [sd * 1.02, -.15, .75], [sd * .92, -1.0, 1.42], [sd * .85, -2.1, 1.6], [sd * .82, -3.2, 1.62]]) @ M.T; from scipy.interpolate import CubicSpline
        n = 70; u = np.linspace(0, 1, n); path = CubicSpline(np.linspace(0, 1, len(ctl)), ctl)(u); d2, i2 = sk.tree.query(path); nn_ = sk.Q[i2]; sdist = ((path - sk.P[i2]) * nn_).sum(1); path = path + nn_ * np.maximum(0, .24 - sdist)[:, None]; tg = nrm(np.gradient(path, axis=0)); sx = nrm(np.cross(tg, nn_)); ny = nrm(np.cross(sx, tg)); K = []; wd = .2 * (1 - .45 * u)
        for q in range(3):
            ph = u * 2 * np.pi * 5.5 + q * 2 * np.pi / 3; c = path + sx * (np.sin(ph) * wd)[:, None] + ny * (np.sin(2 * ph) * wd * .5)[:, None]
            for i in range(90): e = rng.normal(size=2) * .055; K.append(c + sx * e[0] * (1 - .4 * u)[:, None] + ny * e[1] * (1 - .4 * u)[:, None])
        from wear import tube
        strands('braid', children(np.array(K), 8, .018, rng, .1, .003, cut=.06) - O, mat, .0042, .003); e = path[-9]; tube(B((path[-10:-7] - O) * .1), .017, hair_mat((.05, .025, .015)) if 0 else mat)
    if st == 'tied':  # a knot at the back
        c = np.array([0, 7.45, -.5]) - base()[0][0] * 0; b = (h.neutral[np.argmin(np.linalg.norm(base()[0] - [0, 7.5, -.4], axis=1))]); M = h.M['head']; b = (M @ np.r_[b, 1])[:3] + np.array([0, 0, -.12]) @ R; K = []
        for i in range(420):
            u = np.linspace(0, 1, 16)[:, None]; q = rng.random(3) * 6.28; r = .2 + .1 * rng.random(); w = np.c_[np.cos(q[0] + u * 5) * r, np.sin(q[1] + u * 5) * r * .9, np.sin(q[0] + u * 5) * r * .7]; K.append(b + w @ R)
        strands('knot', children(np.array(K), 14, .03, rng, .3, .004) - O, mat, .0042, .0014)

def face_hair(h, S, O, rng, sk):
    k = S.get('beard'); R = h.R.T
    if not k: return
    kind, L = k; P, Q, C = sk.sample(2400, beard(kind), rng); x, y, z = C[:, :1], C[:, 1:2], C[:, 2:3]; ta = (C[:, 1] > 6.68)
    comb = nrm(np.where(ta[:, None], np.c_[np.sign(x) * 1. , -.75 + 0 * x, .15 + 0 * x], np.c_[x * -.25, -1 + 0 * x, .35 + 0 * x])) @ R; ln = np.where(ta, np.minimum(L, .34), L * (.45 + .55 * ss(.6, .1, np.abs(C[:, 0])) * ss(6.75, 6.4, C[:, 1]) + .1)) * (.75 + .5 * rng.random(len(P)))
    G = grow(sk, P, Q, lambda p, t: comb, ln, rng, 14, .4, .75, (.02, .1), S.get('bcurl', .2), .45, hug=.1); strands('beard', children(G, 14, .04, rng, .55, .007) - O, hair_mat(HAIR[S.get('beardcol', S.get('hair', 'brown'))], S.get('grey', 0) * 1.3), .004, .0012)
