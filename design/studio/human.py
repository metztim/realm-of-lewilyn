"""A person built from MakeHuman's CC0 base mesh: shape sliders, a skeleton to pose, and masks for painting the skin."""
import os, json, glob, functools
import numpy as np
from scipy.spatial import cKDTree
MH = os.environ.get('MH_DATA', 'makehuman/makehuman/data')

@functools.lru_cache(None)
def base():
    V, UV, F, FU, G = [], [], [], [], []; g = ''
    for ln in open(f'{MH}/3dobjs/base.obj'):
        t = ln.split()
        if not t: continue
        if t[0] == 'v': V.append([float(x) for x in t[1:4]])
        elif t[0] == 'vt': UV.append([float(x) for x in t[1:3]])
        elif t[0] == 'g': g = t[1]
        elif t[0] == 'f':
            F.append([int(x.split('/')[0]) - 1 for x in t[1:]]); FU.append([int(x.split('/')[1]) - 1 for x in t[1:]]); G.append(g)
    return np.array(V), np.array(UV), F, FU, np.array(G)

@functools.lru_cache(None)
def target(name):
    I, D = [], []
    for ln in open(f'{MH}/targets/{name}.target'):
        if ln[0] == '#': continue
        t = ln.split()
        if len(t) == 4: I.append(int(t[0])); D.append([float(x) for x in t[1:]])
    return np.array(I, int), np.array(D).reshape(-1, 3)

def moved(name):
    """How far a slider moves each vertex, 0..1: a ready-made mask for the part of the face it shapes."""
    i, d = target(name); m = np.zeros(len(base()[0])); m[i] = np.linalg.norm(d, axis=1); return m / m.max()

@functools.lru_cache(None)
def rig():
    d = json.load(open(f'{MH}/rigs/default.mhskel')); w = json.load(open(f'{MH}/rigs/default_weights.mhw'))['weights']
    W = {k: (np.array([x[0] for x in v], int), np.array([x[1] for x in v])) for k, v in w.items()}
    return d, W

def rot(axis, deg):
    a = np.radians(deg); x, y, z = np.array(axis, float) / np.linalg.norm(axis); c, s, C = np.cos(a), np.sin(a), 1 - np.cos(a)
    return np.array([[c + x*x*C, x*y*C - z*s, x*z*C + y*s], [y*x*C + z*s, c + y*y*C, y*z*C - x*s], [z*x*C - y*s, z*y*C + x*s, c + z*z*C]])

class Human:
    """V is in MakeHuman's own space: decimetres, y up, z toward the viewer, x to the person's left."""
    def __init__(s):
        v, uv, f, fu, g = base(); s.V = v.copy(); s.F, s.G, s.UV, s.FU = f, g, uv, fu
    def add(s, name, w=1.0):
        if abs(w) > 1e-4: i, d = target(name); s.V[i] += d * w
        return s
    def both(s, name, w):  # the same slider on the left and the right
        a, b = name.split('/'); s.add(f'{a}/l-{b}', w); s.add(f'{a}/r-{b}', w); return s
    def macro(s, male=1.0, old=0.2, muscle=0.5, weight=0.5, eth=None, kid=0.):
        eth = eth or {'caucasian': 1}
        def tri(x): return {'min': max(0, 1 - 2*x), 'average': 1 - abs(2*x - 1), 'max': max(0, 2*x - 1)}
        for sx, a in (('male', male), ('female', 1 - male)):
            for ag, b in (('child', kid), ('young', (1 - kid) * (1 - old)), ('old', (1 - kid) * old)):
                if b < 1e-3: continue
                for e, c in eth.items(): s.add(f'macrodetails/{e}-{sx}-{ag}', a*b*c)
                for m, d in tri(muscle).items():
                    for q, h in tri(weight).items(): s.add(f'macrodetails/universal-{sx}-{ag}-{m}muscle-{q}weight', a*b*d*h)
        return s
    def joint(s, name):
        i = rig()[0]['joints'][name]; return s.V[i].mean(0)
    def pose(s, rots):
        """rots: bone -> 3x3 (world axes, about the bone's head). Children follow."""
        d, W = rig(); B = d['bones']; M = {}
        def mat(b):
            if b in M: return M[b]
            par = B[b]['parent']; P = mat(par) if par else np.eye(4); L = np.eye(4)
            if b in rots: h = s.joint(B[b]['head']); L[:3, :3] = rots[b]; L[:3, 3] = h - rots[b] @ h
            M[b] = P @ L; return M[b]
        V1 = np.c_[s.V, np.ones(len(s.V))]; out = np.zeros_like(s.V); tot = np.zeros(len(s.V))
        for b in B:
            if b not in W or not len(W[b][0]): continue
            i, w = W[b]; out[i] += (V1[i] @ mat(b).T)[:, :3] * w[:, None]; tot[i] += w
        ok = tot > 1e-6; s.V[ok] = out[ok] / tot[ok, None]; s.M = {b: mat(b) for b in B}; return s
    def faces(s, *groups):
        return [f for f, g in zip(s.F, s.G) if g in groups]
