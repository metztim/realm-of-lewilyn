"""Hair, beards, and brows: guide strands grown over the head, then thickened with children around each guide."""
import numpy as np, bpy
from scipy.spatial import cKDTree
from human import *
from bl import B, link, N

def nrm(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

class Skin:
    """The body's surface: points to root hair in, and something for strands to lie against."""
    def __init__(s, h, extra=None):
        V, C = h.V, base()[0]; F = [f for f in h.faces('body')]
        T = np.array([t for f in F for t in ((f[0], f[1], f[2]), (f[0], f[2], f[3]))]); s.T, s.V, s.C = T, V, C
        fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); s.area = np.linalg.norm(fn, axis=1) / 2
        vn = np.zeros_like(V); [np.add.at(vn, T[:, k], fn) for k in range(3)]; s.N = nrm(vn); s.ear = np.maximum(moved('ears/l-ear-scale-incr'), moved('ears/r-ear-scale-incr'))
        rng = np.random.default_rng(1); keep = C[T[:, 0], 1] > 4.6; P, Q = [], []
        inner = np.zeros(len(T), bool)  # the mouth's inside and eye sockets are not a surface to lie on
        c = C[T].mean(1); inner |= (np.abs(c[:, 0]) < .45) & (c[:, 1] > 6.2) & (c[:, 1] < 7.0) & (c[:, 2] < 1.15) & (c[:, 2] > .55); inner &= (np.abs(c[:, 0]) < .3) | (c[:, 2] > .9)
        idx = np.where(keep & ~inner)[0]; p = s.area[idx] / s.area[idx].sum(); i = rng.choice(idx, 60000, p=p); b = rng.dirichlet((1, 1, 1), len(i))
        s.P = (V[T[i]] * b[..., None]).sum(1); s.Q = nrm((s.N[T[i]] * b[..., None]).sum(1))
        if extra is not None: s.P = np.r_[s.P, extra[0]]; s.Q = np.r_[s.Q, extra[1]]
        s.tree = cKDTree(s.P)
    def sample(s, n, mask, rng):
        """n roots, denser where mask(canonical points) is high."""
        c = s.C[s.T].mean(1); e = s.ear[s.T].max(1); m = mask(c[:, 0], c[:, 1], c[:, 2]) * (e < .05) * (c[:, 1] > 5.9)
        w = s.area * m; i = rng.choice(len(w), n, p=w / w.sum()); b = rng.dirichlet((1, 1, 1), n); f = lambda A: (A[s.T[i]] * b[..., None]).sum(1)
        P, Q, C = f(s.V), nrm(f(s.N)), f(s.C); k = mask(C[:, 0], C[:, 1], C[:, 2]) > rng.random(n) * .9; return P[k], Q[k], C[k]
    def push(s, p, gap, hug=0.):
        d, i = s.tree.query(p, k=4); w = 1 / (d + 1e-3); w /= w.sum(1, keepdims=True); q = (s.P[i] * w[..., None]).sum(1); n = nrm((s.Q[i] * w[..., None]).sum(1))
        sd = ((p - q) * n).sum(1); k = sd < gap; mv = np.where(k, gap - sd, np.where((sd < 1.2) & (d[:, 0] < 1.4), -hug * (sd - gap), 0)); return p + n * mv[:, None], n, sd < gap * 1.6 + .02

def scalp(style=0.0):
    """Where hair grows on the head. style > 0 draws the front back, as age does."""
    def m(x, y, z):
        ax = np.abs(x); front = 8.0 + .28 * style * (1 - ss(.0, .5, ax) * .2) - .42 * ss(.25, .72, ax) * (1 - .55 * style)
        side = 7.72 - .7 * ss(.98, .74, z); back = np.where(z > .33, 7.42, 6.75 - .35 * ss(.2, -.3, z)); line = np.where(z > .95, front, np.where(z > .7, np.minimum(front, side), back))
        a = ss(-.03, .07, y - line)
        if style > .55: a = a * np.maximum(ss(7.95, 7.7, y), ss(.2, -.45, z) * .9)
        return a
    return m
def beard(kind):
    def m(x, y, z):
        ax = np.abs(x); jaw = ss(6.66, 6.56, y - .62 * ss(.42, .68, ax)) * ss(.42, .6, z) * ss(6.02, 6.12, y); lip = (np.hypot(ax / .31, (y - 6.6) / .095) < 1); tache = ss(6.7, 6.72, y) * ss(6.84, 6.8, y + .16 * ax) * ss(.36, .28, ax) * (z > 1.1)
        chin = ss(.36, .22, ax) * ss(6.52, 6.46, y) * ss(6.02, 6.12, y) * (z > .7); soul = (ax < .07) & (y < 6.53) & (y > 6.4)
        r = {'full': np.maximum(jaw * (~lip), tache), 'goatee': np.maximum(np.maximum(chin, soul), tache), 'tache': tache, 'jaw': jaw * (~lip) * (y < 6.55)}[kind]; return np.clip(r, 0, 1)
    return m

def grow(sk, P, Q, comb, L, rng, steps=16, stiff=.35, grav=.5, gap=(.03, .12), curl=0., lift=.35, wave=0., hug=.25):
    """comb(p, t) gives the way the strand is combed at a point; gravity takes over along its length."""
    n = len(P); L = np.broadcast_to(L, (n,)); ds = L / (steps - 1); pos = P.copy(); d = nrm(Q * lift + comb(P, 0) * .8); out = [P.copy()]
    ph = rng.random((n, 3)) * 6.28; g = gap[0] + (gap[1] - gap[0]) * rng.random(n)
    for k in range(1, steps):
        t = k / (steps - 1); tgt = comb(pos, t) * (1 - grav * t) + np.array([0, -1, 0]) * grav * (t ** .7) * 1.6
        d = nrm(d * (1 - stiff) + nrm(tgt) * stiff + curl * np.sin(ph + k * 1.7) * .5); pos = pos + d * ds[:, None]
        if wave: pos = pos + wave * ds[:, None] * np.sin(ph[:, :1] + k * 1.15) * nrm(np.cross(d, [0, 1, 0]) + 1e-6)
        pos, nn, hit = sk.push(pos, g * min(1, k / 3), hug); v = (d * nn).sum(1); d = np.where((hit & (v < 0))[:, None], nrm(d - nn * v[:, None]), d); out.append(pos.copy())
    return np.stack(out, 1)

def children(G, n, spread, rng, clump=.75, frizz=.012, cut=.25):
    g, s, _ = G.shape; t = np.linspace(0, 1, s)[None, None, :, None]; off = rng.normal(size=(g, n, 1, 3)) * spread
    path = G[:, None] + off * (1 - clump * t ** .8) + np.cumsum(rng.normal(size=(g, n, s, 3)), 2) * frizz * t ** .5
    ln = 1 - cut * rng.random((g, n, 1, 1)) ** 2; q = t * ln * (s - 1); i = np.clip(np.floor(q).astype(int), 0, s - 2); f = q - i
    i = np.broadcast_to(i, (g, n, s, 1)); a = np.take_along_axis(path, np.broadcast_to(i, path.shape), 2); b = np.take_along_axis(path, np.broadcast_to(i + 1, path.shape), 2)
    return (a * (1 - f) + b * f).reshape(-1, s, 3)

def strands(name, S, mat, r0=.0035, r1=.001, tint=None):
    n, k, _ = S.shape; c = bpy.data.hair_curves.new(name); c.add_curves([k] * n); c.attributes['position'].data.foreach_set('vector', B(S).astype(np.float32).ravel() * 0.1)
    r = np.tile(np.linspace(r0, r1, k), n).astype(np.float32) * .1; at = c.attributes.get('radius') or c.attributes.new('radius', 'FLOAT', 'POINT'); at.data.foreach_set('value', r); c.materials.append(mat); return link(bpy.data.objects.new(name, c))

def hair_mat(col, grey=0., rough=.32):
    m = N('hair'); i = m.n('HairInfo'); rnd = i.outputs['Random']; c = np.array(col)
    a = m.mix(rnd, tuple(c * .55), tuple(np.minimum(1, c * 1.5)))
    if grey: a = m.mix(m.math('LESS_THAN', m.math('FRACT', m.math('MULTIPLY', rnd, 7.13)), grey), a, (.42, .40, .38))
    b = m.n('BsdfHairPrincipled', {'model': 'CHIANG', 'parametrization': 'COLOR'}, Color=a, Roughness=rough, Radial_Roughness=.45, Coat=.05); m.t.links.new(b.outputs[0], m.out.inputs[0]); return m.m
