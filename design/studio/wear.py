"""What people wear: cloth that is dropped on the shoulders and settles, plate and mail shaped from the body, fur, crowns, caps, and gear."""
import bpy, numpy as np, math
from human import *; from bl import *; from hair import nrm, ss, strands, children, hair_mat

def lap(V, F, it, keep=None, k=.5):
    n = len(V); e = np.array([(q[i], q[(i + 1) % len(q)]) for q in F for i in range(len(q))]); e = np.r_[e, e[:, ::-1]]; deg = np.bincount(e[:, 0], minlength=n)[:, None]; V = V.copy()
    for _ in range(it):
        s = np.zeros_like(V); np.add.at(s, e[:, 0], V[e[:, 1]]); m = np.where(deg > 0, s / np.maximum(deg, 1), V); m = V + (m - V) * k; V = np.where(keep[:, None], V, m) if keep is not None else m
    return V
def compact(V, F):
    u = np.unique(np.concatenate(F)); r = -np.ones(len(V), int); r[u] = np.arange(len(u)); return V[u], [[r[i] for i in f] for f in F], u
def vnorm(V, F):
    n = np.zeros_like(V)
    for f in F: a = np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]]); n[f] += a
    return nrm(n)
def border(F):
    from collections import Counter
    c = Counter(tuple(sorted((q[i], q[(i + 1) % len(q)]))) for q in F for i in range(len(q))); return {i for e, k in c.items() if k == 1 for i in e}

def trim(V, F, it=12):
    """Evens the cut edge of a garment."""
    from collections import Counter
    c = Counter(tuple(sorted((q[i], q[(i + 1) % len(q)]))) for q in F for i in range(len(q))); E = np.array([e for e, k in c.items() if k == 1]); E = np.r_[E, E[:, ::-1]]; n = len(V); d = np.bincount(E[:, 0], minlength=n)[:, None]; V = V.copy()
    for _ in range(it): s = np.zeros_like(V); np.add.at(s, E[:, 0], V[E[:, 1]]); V = np.where(d > 0, V * .4 + .6 * s / np.maximum(d, 1), V)
    return V
def shell(h, sel, off, smooth=6, tidy=True):
    """A garment cut from the body: the faces `sel` picks (in the unposed body's coordinates), pushed out by `off` and smoothed."""
    C = base()[0]; F = [f for f in h.faces('body') if sel(C[f].mean(0))]; V, F, u = compact(h.V, F); b = np.zeros(len(V), bool); b[list(border(F))] = True
    W = lap(V, F, smooth, b); W = W + vnorm(W, F) * (off(C[u]) if callable(off) else off)[..., None] if callable(off) else W + vnorm(W, F) * off
    return W, F, C[u], b
torso = lambda top=5.42, low=1.2, arm=9.: (lambda c: low < c[1] < (top if abs(c[0]) < .8 else top + .6) and not (abs(c[0]) > arm))

def settle(V, F, col, frames=36, pin=None, mass=.35, bend=.6, thick=.006, shrink=0., quality=6):
    """Lets a sheet of cloth fall onto what is under it. V in Blender metres."""
    S = bpy.context.scene; o = mesh('cloth', V, F)
    if pin is not None: g = o.vertex_groups.new(name='pin'); [g.add([int(i)], float(w), 'REPLACE') for i, w in enumerate(pin) if w > 0]
    m = o.modifiers.new('c', 'CLOTH'); s = m.settings; s.quality = quality; s.mass = mass; s.tension_stiffness = s.compression_stiffness = 18; s.shear_stiffness = 8; s.bending_stiffness = bend; s.air_damping = 2.5; s.tension_damping = s.compression_damping = 12; s.shrink_min = shrink
    if pin is not None: s.vertex_group_mass = 'pin'
    m.collision_settings.distance_min = thick; m.collision_settings.use_self_collision = False; m.collision_settings.collision_quality = 3
    cs = []
    for cv, cf in col:
        c = mesh('col', cv, cf); x = c.modifiers.new('x', 'COLLISION'); c.collision.thickness_outer = thick; c.collision.thickness_inner = .03; c.collision.cloth_friction = 12; cs.append(c)
    S.frame_start = 1; S.frame_end = frames + 1; m.point_cache.frame_end = frames + 1
    for f in range(1, frames + 1): S.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg).to_mesh(); out = np.array([v.co[:] for v in e.vertices]); S.frame_set(1)
    for c in cs + [o]: bpy.data.objects.remove(c, do_unlink=True)
    return out

def cloth_mat(col, tint=1., weave=900, rough=.85, trim=None, sheen=.35, fold=.5, col2=None, pattern=0., scale=1., quilt=0.):
    """`tint` marks the parts that take the house's colour later; they are painted here in a neutral of the same weight."""
    m = N('cloth'); tc = m.n('TexCoord').outputs['Object']; c = np.array(col); n1 = m.noise(9, 4, .6, tc); n2 = m.noise(60, 4, .65, tc)
    a = m.mix(n1, tuple(c * .72), tuple(np.minimum(1, c * 1.18))); a = m.mix(m.math('MULTIPLY', n2, .5), a, tuple(c * .8))
    if col2 is not None:
        w = m.n('TexVoronoi', {'feature': 'F1'}, Scale=26 * scale); m.set(w, 'Vector', tc); a = m.mix(m.math('MULTIPLY', m.math('LESS_THAN', w.outputs[0], .3), pattern), a, tuple(col2))
    wv = m.math('MULTIPLY', m.noise(weave, 2, .5, tc), .5); hh = m.math('ADD', wv, m.math('MULTIPLY', m.noise(26, 5, .6, tc), 2.2 * fold))
    nr = m.bump(hh, .35, .003)
    if quilt:  # padded cloth, stitched in channels
        q = m.attr('q', True); sx = m.n('SeparateXYZ'); m.set(sx, 'Vector', q); s1 = m.math('ABSOLUTE', m.math('SINE', m.math('MULTIPLY', sx.outputs[0], quilt))); s2 = m.math('ABSOLUTE', m.math('SINE', m.math('MULTIPLY', sx.outputs[1], quilt * .45))); g = m.math('MULTIPLY', m.math('POWER', s1, .45), m.math('ADD', .75, m.math('MULTIPLY', m.math('POWER', s2, .3), .25))); a = m.mix(m.math('POWER', g, .8), tuple(c * .38), a); nr = m.bump(g, .9, .012, nr)
    m.bsdf(Base_Color=a, Roughness=rough, Sheen_Weight=sheen, Sheen_Roughness=.4, Normal=nr, Specular_IOR_Level=.2); m.m['tint'] = tint; return m.m
def leather(col=(.12, .055, .026), rough=.5):
    m = N('leather'); tc = m.n('TexCoord').outputs['Object']; c = np.array(col); a = m.mix(m.noise(14, 5, .65, tc), tuple(c * .55), tuple(np.minimum(1, c * 1.7))); m.bsdf(Base_Color=a, Roughness=m.math('ADD', rough - .15, m.math('MULTIPLY', m.noise(30, 4, .6, tc), .3)), Normal=m.bump(m.math('ADD', m.noise(240, 4, .7, tc), m.noise(30, 4, .6, tc)), .3, .002)); m.m['tint'] = 0; return m.m
def metal(col=(.5, .51, .53), rough=.32, dent=.25, mail=False, wear=.5, scale=300):
    m = N('metal'); tc = m.n('TexCoord').outputs['Object']; c = np.array(col); g = m.noise(18, 6, .65, tc); a = m.mix(m.ramp(g, [(.35, (0, 0, 0)), (.65, (1, 1, 1))]), tuple(c * (1 - wear * .6)), tuple(c))
    if mail:
        v = m.n('TexVoronoi', {'feature': 'F1', 'distance': 'EUCLIDEAN'}, Scale=scale, Randomness=.25); m.set(v, 'Vector', tc); hgt = m.math('MULTIPLY', m.math('ABSOLUTE', m.math('SUBTRACT', v.outputs[0], .42)), -3); a = m.mix(m.ramp(v.outputs[0], [(.15, (1, 1, 1)), (.36, (0, 0, 0)), (.55, (0, 0, 0)), (.7, (1, 1, 1))]), a, tuple(c * .06)); nr = m.bump(hgt, 1., .003)
    else: nr = m.bump(m.math('ADD', m.noise(9, 3, .5, tc), m.math('MULTIPLY', m.noise(90, 5, .7, tc), .12)), dent, .006)
    m.bsdf(Base_Color=a, Metallic=1., Roughness=m.math('ADD', rough - .1, m.math('MULTIPLY', m.noise(40, 5, .7, tc), .28)), Normal=nr); m.m['tint'] = 0; return m.m
GOLD = (.83, .52, .16)
def gem(col): m = N('gem'); m.bsdf(Base_Color=col, Roughness=.08, Coat_Weight=1., Specular_IOR_Level=.8); return m.m

def cape(h, O, col, mat, collide=None, top=5.62, span=300, L=5.4, slope=.62, neck=.95, folds=9, amp=.16, dense=(120, 38), frames=26, bend=.8, pinw=1., back=.12, thick=.011, seed=0):
    """A cloak or a short mantle: a cone about the neck, open at the front, let fall on the shoulders."""
    nb = h.joint('neck01____head'); nu, nv = dense; a0 = math.radians(360 - span) / 2; u = np.linspace(a0, 2 * np.pi - a0, nu); v = np.linspace(0, 1, nv); U, Vv = np.meshgrid(u, v); yaw = np.arctan2(*(h.M['spine01'][:3, 2])[[0, 2]])
    r = neck + Vv * L * math.cos(slope); y = nb[1] + (top - 5.89) - Vv * L * math.sin(slope) + .25; r = r * (1 + amp * Vv * np.sin(U * folds + seed)); X = np.sin(U + yaw) * r + nb[0]; Z = np.cos(U + yaw) * r * .86 + nb[2] - back; P = np.stack([X, y + 0 * X, Z], -1).reshape(-1, 3)
    F = [[j * nu + i, j * nu + i + 1, (j + 1) * nu + i + 1, (j + 1) * nu + i] for j in range(nv - 1) for i in range(nu - 1)]; pin = np.zeros(nu * nv); pin[:nu] = pinw
    col = [bodycol(h, O)] + (collide or []); out = settle(B((P - O) * .1), F, col, frames, pin, bend=bend, thick=thick); o = mesh('cape', out, F, mat); so = o.modifiers.new('t', 'SOLIDIFY'); so.thickness = .006; so.offset = 0; sb = o.modifiers.new('s', 'SUBSURF'); sb.levels = sb.render_levels = 1; return o, out, F, (nu, nv)

def tube(path, r, mat, seg=12, closed=False, name='tube', flat=1.):
    p = np.asarray(path, float); n = len(p); t = np.gradient(p, axis=0) if not closed else np.roll(p, -1, 0) - np.roll(p, 1, 0); t = nrm(t); up = np.array([0, 0, 1.]) if abs(t[:, 2]).mean() < .8 else np.array([1., 0, 0]); s = nrm(np.cross(t, up)); q = np.cross(s, t); r = np.broadcast_to(r, (n,))
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False); V = (p[:, None] + (s[:, None] * np.cos(a)[None, :, None] * flat + q[:, None] * np.sin(a)[None, :, None]) * r[:, None, None]).reshape(-1, 3); m = n if closed else n - 1
    F = [[i * seg + k, i * seg + (k + 1) % seg, ((i + 1) % n) * seg + (k + 1) % seg, ((i + 1) % n) * seg + k] for i in range(m) for k in range(seg)]
    if not closed: F += [list(range(seg))[::-1], [(n - 1) * seg + k for k in range(seg)]]
    return mesh(name, V, F, mat)

def neckring(h, y, off, n=72):
    """A loop round the neck or shoulders at canonical height y, in posed space."""
    C = base()[0]; bodyv = np.unique(np.concatenate(h.faces('body'))); c = C[bodyv]; k = (np.abs(c[:, 1] - y) < .12) & (np.abs(c[:, 0]) < 1.0); P = h.V[bodyv[k]]; m = P.mean(0); d = P - m; a = np.arctan2(d[:, 0], d[:, 2]); r = np.hypot(d[:, 0], d[:, 2]); t = np.linspace(-np.pi, np.pi, n, endpoint=False)
    R = np.array([np.average(r, weights=np.exp(-((np.angle(np.exp(1j * (a - x)))) / .25) ** 2)) for x in t]) + off; Y = np.array([np.average(P[:, 1], weights=np.exp(-((np.angle(np.exp(1j * (a - x)))) / .3) ** 2)) for x in t]); return np.stack([m[0] + np.sin(t) * R, Y, m[2] + np.cos(t) * R], -1)
def collar(h, O, ys, offs, mat, sub=1, open_=0, name='collar', thick=.005):
    """A band standing about the neck, through rings at several heights."""
    n = 72; R = np.stack([neckring(h, y, o, n) for y, o in zip(ys, offs)]); V = R.reshape(-1, 3); F = [[j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i] for j in range(len(ys) - 1) for i in range(n) if not (open_ and abs(((i / n) * 360 - 180)) < open_)]
    o = mesh(name, B((V - O) * .1), F, mat); so = o.modifiers.new('t', 'SOLIDIFY'); so.thickness = thick; so.offset = 0; x = o.modifiers.new('s', 'SUBSURF'); x.levels = x.render_levels = sub; return o, V, F

def fur(P, Q, O, mat, rng, L=.5, n=9000, spread=.05, down=.5, r0=.0045):
    i = rng.choice(len(P), n); p = P[i] + rng.normal(size=(n, 3)) * .03; q = Q[i]; g = nrm(q + np.array([0, -down, 0]) + rng.normal(size=(n, 3)) * .35); t = np.linspace(0, 1, 7)[None, :, None]; Lk = L * (.6 + .6 * rng.random((n, 1, 1)))
    G = p[:, None] + g[:, None] * t * Lk + np.array([0, -1, 0]) * t ** 2 * Lk * .45; strands('fur', children(G, 9, spread, rng, .55, .008) - O, mat, r0, .001)
def bodycol(h, O):
    V, F, C, b = shell(h, torso(5.95), .22, 10); return B((V - O) * .1), F
