from person import *; from wear import *
NEUTRAL = (.42, .42, .42)   # cloth that takes the house's colour
LINEN = (.62, .55, .43); DARK = (.035, .032, .034); CREAM = (.68, .61, .48)

def outside(o, V, F, O, gap):
    """Moves a worn piece out until it lies over the garment under it."""
    from mathutils.bvhtree import BVHTree; t = BVHTree.FromPolygons([tuple(v) for v in V], F); n0 = vnorm(V, F); s0 = np.sign((n0 * (V - V.mean(0))).sum(1).mean()); me = o.data
    for it in range(3):
        for v in me.vertices:
            p = np.array([v.co.x, v.co.z, -v.co.y]) * 10 + O; q, n, i, d = t.find_nearest(tuple(p)); n = np.array(n) * s0; sd = (p - np.array(q)) @ n
            if sd < gap and d < 1.2: w = B((p + n * (gap - sd) - O) * .1); v.co = tuple(w)
    me.update()
TUNIC = [None]
def tunic(h, O, mat, off=.16, top=5.5, smooth=70):
    V, F, C, b = shell(h, torso(top), off, smooth); M = h.M['spine01'][:3, :3]; c = h.joint('neck01____head'); L = (V - c) @ M  # cloth spans the chest instead of clinging to it
    k = (C[:, 2] > .25) & (np.abs(C[:, 0]) < 1.45) & (C[:, 1] < 5.35) & (C[:, 1] > 1.2); X = lambda q: np.stack([q[:, 0] ** i * q[:, 1] ** j for i in range(0, 5, 2) for j in range(4)] + [q[:, 0] * q[:, 1] ** j for j in range(2)], 1); co = np.linalg.lstsq(X(L[k]), L[k, 2], rcond=None)[0]
    w = ss(.25, .6, C[:, 2]) * ss(1.45, 1.15, np.abs(C[:, 0])) * ss(5.35, 5.0, C[:, 1]) * k; L[:, 2] = L[:, 2] * (1 - w) + (X(L) @ co + .1) * w; V = L @ M.T + c; o = mesh('tunic', B((V - O) * .1), F, mat, sub=1, attrs=dict(q=C)); so = o.modifiers.new('t', 'SOLIDIFY'); so.thickness = .008; so.offset = 0; TUNIC[0] = C; return V, F
def swordhilt(h, O, side=-1, gold=False):
    M = h.M['spine01'][:3, :3]; a = h.joint('upperarm01.L____head' if side > 0 else 'upperarm01.R____head') + M @ np.array([-side * .35, .55, -.95]); up = M @ nrm(np.array([side * .42, 1, -.05])); sd = M @ nrm(np.array([1, -side * .42, 0])); f = lambda *p: B((np.array(p) - O) * .1); st = metal(GOLD if gold else (.5, .5, .52), .3)
    tube(f(a, a + up * .5, a + up * 1.05), .009, leather((.06, .03, .02))); tube(f(a - sd * .75 + up * .0, a - sd * .4, a, a + sd * .4, a + sd * .75), [.007, .009, .011, .009, .007], st); q = a + up * 1.18; bpy.ops.mesh.primitive_uv_sphere_add(radius=.02, location=f(q)[0]); bpy.context.object.data.materials.append(st); tube(f(a - up * 2.5, a), .017, leather((.05, .025, .015)), flat=1.6)
def pauldron(h, O, side, mat, n=4, s=1.):
    j = h.joint('upperarm01.L____head' if side > 0 else 'upperarm01.R____head'); M = h.M['clavicle.L' if side > 0 else 'clavicle.R'][:3, :3]; ax = M @ nrm(np.array([side * .9, .55, .05])); fw = M @ np.array([0, 0, 1.]); sd = nrm(np.cross(ax, fw)); fw = nrm(np.cross(sd, ax))
    for k in range(n):
        th0, th1 = (.0, 1.05) if k == 0 else (.72 + k * .2, 1.12 + k * .24); u = np.linspace(0, 2 * np.pi, 40, endpoint=False); w = np.linspace(th0 + 1e-3, th1, 9); U, Wd = np.meshgrid(u, w); R = (1.02 + .035 * k) * s; c = j + ax * (-.28 - k * .07) - np.array([0, k * .1, 0])
        P = c + (ax * np.cos(Wd)[..., None] + (fw * np.cos(U)[..., None] * 1.05 + sd * np.sin(U)[..., None]) * np.sin(Wd)[..., None]) * R; P = P.reshape(-1, 3); F = [[a * 40 + i, a * 40 + (i + 1) % 40, (a + 1) * 40 + (i + 1) % 40, (a + 1) * 40 + i] for a in range(8) for i in range(40)]
        o = mesh('pl', B((P - O) * .1), F, mat); so = o.modifiers.new('t', 'SOLIDIFY'); so.thickness = .006; bv = o.modifiers.new('b', 'BEVEL'); bv.width = .0016; bv.segments = 2; bv.limit_method = 'ANGLE'; o.modifiers.new('s', 'SUBSURF').render_levels = 1
def crown(h, O, kind='points', mat=None, gems=(.35, .01, .02)):
    """A circlet or a crown resting on the hair."""
    mat = mat or metal(GOLD, .24, .1); M = h.M['head']; f = lambda P: B(((np.c_[P, np.ones(len(P))] @ M.T)[:, :3] - O) * .1); nv = h.neutral; C = base()[0]; k = (np.abs(C[:, 1] - 7.93) < .16) & (np.arange(len(C)) < 13380); P = nv[k]; c = (P.min(0) + P.max(0)) / 2; rx, rz = (P[:, 0].max() - P[:, 0].min()) / 2 + .13, (P[:, 2].max() - P[:, 2].min()) / 2 + .13
    n = 160; t = np.linspace(0, 2 * np.pi, n, endpoint=False); tilt = -.16; x, z = np.sin(t) * rx, np.cos(t) * rz; y0 = c[1] + tilt * -np.cos(t) * .6 * 1.0; lo = np.stack([c[0] + x, y0 - .1, c[2] + z], -1)
    if kind == 'points': hgt = .16 + .4 * np.abs(np.cos(t * 4)) ** 5 + .1 * np.abs(np.sin(t * 4)) ** 8
    elif kind == 'circlet': hgt = .13 + .22 * np.exp(-(np.angle(np.exp(1j * t)) / .16) ** 2)
    else: hgt = .2 + .22 * (np.abs(np.cos(t * 5)) ** 8)
    hi = lo + np.stack([np.sin(t) * .05 * hgt * 2, hgt, np.cos(t) * .05 * hgt * 2], -1); mid = (lo * .5 + hi * .5); V = np.r_[lo, mid, hi]; F = [[a * n + i, a * n + (i + 1) % n, (a + 1) * n + (i + 1) % n, (a + 1) * n + i] for a in range(2) for i in range(n)]
    o = mesh('crown', f(V), F, mat); so = o.modifiers.new('t', 'SOLIDIFY'); so.thickness = .0045; so.offset = 1; b = o.modifiers.new('b', 'BEVEL'); b.width = .0012; b.segments = 2; b.limit_method = 'ANGLE'; b.angle_limit = .7
    for dy, r in ((.0, .0032), (.13, .0026)): tube(f(lo + np.array([0, dy, 0]) + np.stack([np.sin(t), 0 * t, np.cos(t)], -1) * .03), r, mat, 8, True)
    g = gem(gems)
    for i in range(8):
        a = i * np.pi / 4; j = int(round(a / (2 * np.pi) * n)) % n; p = (lo[j] + np.array([0, .065 if kind != 'circlet' or i else .2, 0]) + np.array([np.sin(a), 0, np.cos(a)]) * .05)[None]
        if kind == 'circlet' and i not in (0,): continue
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.0085 if i % 2 == 0 else .006, location=f(p)[0]); bpy.context.object.data.materials.append(g); bpy.ops.object.shade_smooth()
def chain(h, O, mat, drop=2.2, r=.0075, pend=True, y=5.55, wide=1.25):
    M = h.M['spine01'][:3, :3]; c = h.joint('neck01____head'); t = np.linspace(-1, 1, 46); P = np.stack([t * wide, .02 - drop * (1 - np.abs(t) ** 1.7), .4 + .75 * (1 - np.abs(t) ** 2.2)], -1) @ M.T + c; return P
HUMAN = [None]
def on_surface(P, V, F, off):
    """Lays points onto a garment, seen from the front of the body."""
    from mathutils.bvhtree import BVHTree; t = BVHTree.FromPolygons([tuple(v) for v in V], F); out = []; fw = HUMAN[0].M['spine01'][:3, :3] @ np.array([0, 0, 1.])
    for p in P:
        q, n, i, d = t.ray_cast(tuple(p + fw * 6), tuple(-fw))
        if q is None: q, n, i, d = t.find_nearest(tuple(p))
        n = np.array(n); n = n if n @ fw > 0 else -n; out.append(np.array(q) + n * off)
    return np.array(out)

def hood(h, O, mat, S, depth=.42, slack=.26, rng=None):
    """A hood drawn up over the head, its mouth framing the face. Its folds run back from the mouth and gather at the neck."""
    M = h.M['head']; Mn = h.M['neck01']; nv = h.neutral; C = base()[0]; k = (C[:, 1] > 6.1) & (np.arange(len(C)) < 13380); P = nv[k]; lo, hi = P.min(0), P.max(0); c = np.array([0, (6.95 - 8.49) + hi[1], (lo[2] + hi[2]) / 2 - .1]); rx, ry, rz = (hi[0] - lo[0]) / 2 + slack * .75, hi[1] - c[1] + slack, (hi[2] - lo[2]) / 2 + slack
    nu, nw = 150, 80; u = np.linspace(-2.75, 2.75, nu); w = np.linspace(0, 1, nw); U, Wd = np.meshgrid(u, w); th = .74 + (np.pi - .74) * Wd; d = np.stack([np.sin(U) * np.sin(th), np.cos(U) * np.sin(th), np.cos(th)], -1); low = np.clip(-d[..., 1], 0, 1)
    R = np.stack([rx * (1 + .22 * low), np.where(d[..., 1] > 0, ry, 1.42), rz + depth * (1 - Wd) ** 2 * np.clip(np.cos(U) * .55 + .6, 0, 1)], -1); V = c + d * R; V[..., 1] += .3 * np.exp(-((Wd - .5) / .22) ** 2) * np.clip(np.cos(U), 0, 1) ** 2; V[..., 2] -= .2 * low
    ph = S.get('seed', 1) * 1.7; fold = (np.sin(Wd * 17 + 2.2 * np.cos(U) + ph) * .5 + np.sin(U * 5 + Wd * 9 + ph) * .5) * (.018 + .05 * low) + .05 * np.sin(U * 9 + ph) * low * Wd; V = V + d * fold[..., None]
    dip = np.exp(-(U / .5) ** 2) * (1 - Wd) ** 3; V[..., 1] -= .1 * dip; V = V.reshape(-1, 3); v1 = np.c_[V, np.ones(len(V))]; t = ss(5.9, 6.7, V[:, 1] - (hi[1] - 8.49))[:, None]; V = (v1 @ M.T)[:, :3] * t + (v1 @ Mn.T)[:, :3] * (1 - t)
    F = [[j * nu + i, j * nu + i + 1, (j + 1) * nu + i + 1, (j + 1) * nu + i] for j in range(nw - 1) for i in range(nu - 1)]; o = mesh('hood', B((V - O) * .1), F, mat); so = o.modifiers.new('t', 'SOLIDIFY'); so.thickness = .007; so.offset = 0
    tube(B((V.reshape(nw, nu, 3)[0] - O) * .1), .0048, S.get('hem') or mat, 8, name='hem'); return V, F
def cowl(h, O, mat, lay, seed=0, full=1., drop=.0):
    """Cloth wound loosely about the neck: a few thick folds, each lying over the last."""
    n = 120; t = np.linspace(-np.pi, np.pi, n, endpoint=False); S_ = [(5.02 - drop, .42, .34), (5.36, .5, .36), (5.66, .46, .32), (5.9, .34, .24)]
    for k, (y, off, r) in enumerate(S_):
        ring = neckring(h, y, off * full * .8, n); ring[:, 1] += -.34 * np.clip(np.cos(t + .25 * np.sin(k * 2 + seed)), 0, 1) ** 1.5 * (1 - k * .17) + .07 * np.sin(t * 2 + k * 1.9 + seed); m = 22; a = np.linspace(0, 2 * np.pi, m, endpoint=False); c = ring.mean(0); d = nrm((ring - c) * [1, 0, 1])
        rr = r * full * (1 + .22 * np.sin(t * 3 + k * 2.2 + seed) + .1 * np.sin(t * 7 + k)); cr = 1 + .1 * np.sin(a * 3 + t[:, None] * 2 + seed) + .07 * np.sin(a * 5 - t[:, None] * 3 + k) + .035 * np.sin(a * 11 + t[:, None] * 5); V = ring[:, None] + d[:, None] * (np.cos(a)[None, :] * cr * rr[:, None] * .75)[..., None] + np.array([0, 1, 0]) * (np.sin(a)[None, :] * cr * rr[:, None])[..., None]; V = V.reshape(-1, 3)
        F = [[i * m + q, i * m + (q + 1) % m, ((i + 1) % n) * m + (q + 1) % m, ((i + 1) % n) * m + q] for i in range(n) for q in range(m)]; mesh('cowl', B((V - O) * .1), F, mat, sub=1); lay(V, F)
def back(h, side, x, y, z):
    """A point behind the shoulder, and the body's own directions there."""
    M = h.M['spine01'][:3, :3]; return h.joint('neck01____head') + M @ np.array([side * x, y, z]), M
def pole(h, O, side, mat, r=.016, lean=.1, x=1.45, z=-.7, up=4.2):
    p, M = back(h, side, x, -3, z); d = M @ nrm(np.array([side * lean, 1, -.03])); tube(B((np.array([p, p + d * (3 + up) * .5, p + d * (3 + up)]) - O) * .1), r, mat); return p + d * (3 + up), d, M
def ball(at, r, mat, O, sc=(1, 1, 1)): bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=B((np.asarray(at) - O) * .1), segments=40, ring_count=24); o = bpy.context.object; o.scale = sc; o.data.materials.append(mat); bpy.ops.object.shade_smooth(); return o
def glow_mat(col, k=8.): m = N('glow'); e = m.n('Emission', Color=col, Strength=k); m.t.links.new(e.outputs[0], m.out.inputs[0]); return m.m
def buttons(h, O, V, F, mat, n=6, x=0., top=-.55, gap=.42, r=.0085):
    M = h.M['spine01'][:3, :3]; c = h.joint('neck01____head'); P = np.array([[x, top - i * gap, 1.5] for i in range(n)]) @ M.T + c
    for p in on_surface(P, V, F, .06): ball(p, r, mat, O)
def seam(h, O, V, F, mat, x=0., top=-.3, bot=-3.4, r=.0035, x1=None):
    M = h.M['spine01'][:3, :3]; c = h.joint('neck01____head'); t = np.linspace(0, 1, 40); P = np.stack([x + ((x if x1 is None else x1) - x) * t, top + (bot - top) * t, 1.6 + 0 * t], -1) @ M.T + c; q = on_surface(P, V, F, .03); tube(B((q - O) * .1), r, mat); return q
def strap(h, O, V, F, mat, side=1, w=.5, off=.07):
    """A belt worn across the chest."""
    M = h.M['spine01'][:3, :3]; c = h.joint('neck01____head'); t = np.linspace(0, 1, 60); P = np.stack([side * (1.35 - 3.2 * t), -.1 - 3.1 * t, 1.3 * np.sin(np.pi * (.12 + .8 * t)) + .2], -1) @ M.T + c; dn = M @ nrm(np.array([side * .7, .72, 0])) * w / 2
    a, b = on_surface(P + dn, V, F, off), on_surface(P - dn, V, F, off); Vv = np.r_[a, b]; n = len(t); o = mesh('strap', B((Vv - O) * .1), [[i, i + 1, n + i + 1, n + i] for i in range(n - 1)], mat); so = o.modifiers.new('t', 'SOLIDIFY'); so.thickness = .006; so.offset = 0
def cap(h, O, mat, band=None, kind='flat', lift=.1):
    """A soft cap worn on the crown of the head."""
    M = h.M['head']; nv = h.neutral; C = base()[0]; k = (C[:, 1] > 7.9) & (np.arange(len(C)) < 13380); P = nv[k]; lo, hi = P.min(0), P.max(0); c = np.array([0, hi[1] - .56, (lo[2] + hi[2]) / 2 - .02]); rx, rz = (hi[0] - lo[0]) / 2 + .12, (hi[2] - lo[2]) / 2 + .12; nu, nw = 96, 26; u = np.linspace(0, 2 * np.pi, nu, endpoint=False); w = np.linspace(0, 1, nw); U, Wd = np.meshgrid(u, w)
    if kind == 'flat': pr = np.interp(Wd, [0, .12, .3, .55, .8, 1], [1, 1.06, 1.36, 1.42, .95, .01]); ht = np.interp(Wd, [0, .12, .3, .55, .8, 1], [0, .16, .3, .52, .66, .7]); sl = .24
    elif kind == 'coif': pr = np.interp(Wd, [0, .2, .45, .7, .9, 1], [1.03, 1.03, .96, .72, .4, .01]); ht = np.interp(Wd, [0, .2, .45, .7, .9, 1], [-.1, .16, .42, .63, .73, .75]); sl = .0
    else: pr = np.interp(Wd, [0, .2, .5, .8, 1], [1.05, 1.04, .98, .7, .01]); ht = np.interp(Wd, [0, .2, .5, .8, 1], [0, .3, .62, .86, .92]); sl = .06
    pr = pr * (1 + (.03 * np.sin(U * 7 + 3 * Wd) + .02 * np.sin(U * 12)) * np.sin(Wd * np.pi)); V = np.stack([c[0] + np.sin(U) * rx * pr + sl * Wd * 1.2, c[1] + ht + lift - .1 * -np.cos(U) * (1 - Wd) - sl * np.sin(U) * np.sin(Wd * np.pi) * .9, c[2] + np.cos(U) * rz * pr], -1).reshape(-1, 3); V = (np.c_[V, np.ones(len(V))] @ M.T)[:, :3]
    F = [[j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i] for j in range(nw - 1) for i in range(nu)]; o = mesh('cap', B((V - O) * .1), F, mat); so = o.modifiers.new('t', 'SOLIDIFY'); so.thickness = .007; o.modifiers.new('s', 'SUBSURF').render_levels = 1
    if band is not None: tube(B((V.reshape(nw, nu, 3)[0] - O) * .1), .011, band, 10, True, flat=.6)
    return V, F
def rope(P, r, mat, O, name='chain'):
    for i, p in enumerate(P): bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=r * .28, location=B((p - O) * .1), rotation=(math.pi / 2 * (i % 2), .6 * (i % 3), i * .7), major_segments=20, minor_segments=8); bpy.context.object.data.materials.append(mat); bpy.ops.object.shade_smooth()

def dress(h, S, O, rng):
    """Clothes for a calling. Returns the surfaces the hair should lie on."""
    HUMAN[0] = h; k = S['kind']; T = cloth_mat(S.get('cloth', NEUTRAL)); ex = []; v = S.get('var', 0); bodys = S.get('capes', {})
    def lay(V, F): ex.append((V, vnorm(V, F)))
    def mantle(mat, **a):
        o, cv, cf, sh = cape(h, O, None, mat, **a); W = cv * 10; W = np.stack([W[:, 0], W[:, 2], -W[:, 1]], -1) + O; n = vnorm(W, cf); n *= np.sign((n * (W - W.mean(0))).sum(1).mean() + 1e-9); ex.append((W, n)); return W, n, cf, sh
    def furred(W, n, sh, rows, L, col, m=11000): nu = sh[0]; b, q = W.reshape(-1, nu, 3)[rows], n.reshape(-1, nu, 3)[rows]; b, q = b.reshape(-1, 3), q.reshape(-1, 3); fur(b, q, O, hair_mat(col, .1, .5), rng, L, m); ex.append((b + q * L * .55, q))
    gold, steel = metal(GOLD, .25, .1), metal((.46, .47, .49), .33, .5, wear=.65)
    if k == 'crown':
        und = [(.05, .035, .04), (.09, .02, .025), (.03, .045, .07), (.05, .06, .035)][v % 4]; V, F = tunic(h, O, cloth_mat(und, 0, sheen=.7, col2=(.34, .2, .07), pattern=.55, scale=3.2), .2); lay(V, F); collar(h, O, (5.45, 5.8, 6.05), (.16, .1, .12), cloth_mat(LINEN, 0)); seam(h, O, V, F, gold, 0); buttons(h, O, V, F, gold, 7)
        W, n, cf, sh = mantle(T, top=5.55, span=300, L=6.2, slope=.75, neck=1.2, folds=8, amp=.12, seed=v); furred(W, n, sh, slice(1, 13), .4, S.get('fur', [(.09, .055, .035), (.5, .46, .4), (.035, .028, .026), (.2, .13, .08)][v % 4]))
        rope(on_surface(chain(h, O, None, 1.9, wide=1.35), V, F, .1), .0115, gold, O); crown(h, O, S.get('crown', ['points', 'circlet', 'band', 'points'][v % 4]), gems=[(.35, .01, .02), (.02, .08, .4), (.01, .22, .1), (.2, .02, .3)][v % 4])
    elif k == 'sword':
        V, F = tunic(h, O, cloth_mat(NEUTRAL, 1, quilt=8.5), .24); lay(V, F); mail = metal((.36, .37, .39), .36, mail=True); o, W, f = collar(h, O, (4.45, 4.8, 5.15, 5.5, 5.8, 6.12), (.3, .3, .28, .22, .1, .1), mail); outside(o, V, F, O, .07); lay(W, f); strap(h, O, V, F, leather(), -S.get('side', 1))
        if v % 2 == 0: outside(collar(h, O, (4.75, 4.95, 5.2, 5.45, 5.72, 5.98), (.36, .36, .34, .28, .2, .22), steel, 2)[0], V, F, O, .16)
        [pauldron(h, O, s, steel, 4 if v % 3 else 3) for s in (1, -1)]; swordhilt(h, O, S.get('side', 1), v % 3 == 1)
    elif k == 'staff':
        V, F = tunic(h, O, cloth_mat((.05, .045, .055), 0, col2=(.2, .14, .06), pattern=.5, scale=4), .2); lay(V, F); W, n, cf, sh = mantle(T, top=5.7, span=322, L=6.0, slope=.72, neck=1.05, folds=11, amp=.16, seed=v); S['hem'] = cloth_mat((.5, .32, .1), 0, rough=.5); hood(h, O, T, S) if S['hooded'] else 0; cowl(h, O, T, lay, seed=v)
        sd = S.get('side', 1); wood = leather((.1, .06, .035), .6); top, d, M = pole(h, O, sd, wood, .013, .06, 1.75, .35, 3.0); col = [(.35, .75, 1.), (1., .62, .25), (.55, 1., .6), (.8, .5, 1.)][v % 4]; ball(top + d * .32, .026, glow_mat(col, 7), O); a = np.linspace(0, 1, 14)[:, None]
        for q in range(4): e = M @ np.array([math.cos(q * 1.57 + .5), 0, math.sin(q * 1.57 + .5)]); tube(B((top + d * (a * .72) + e * (np.sin(a * 2.7) * .38 + .02) - O) * .1), np.linspace(.007, .002, 14), wood)
        light('POINT', tuple(B((top + d * .32 + M @ np.array([0, 0, .5]) - O) * .1)), (0, 0, 0), 1.6, .03, col)
    elif k == 'sun':
        cr = cloth_mat(CREAM, 0); V, F = tunic(h, O, cr, .22); lay(V, F); W, n, cf, sh = mantle(T if v % 2 else cr, top=5.6, span=318, L=5.6, slope=.8, neck=1.1, folds=7, amp=.12, seed=v); cowl(h, O, cr if v % 2 else T, lay, seed=v, full=.85)
        P = on_surface(chain(h, O, None, 2.3, wide=1.1), V, F, .12); tube(B((P - O) * .1), .003, gold); q = P[len(P) // 2]; M = h.M['spine01'][:3, :3]; dsk = lambda c, r, s: sun(c, M, O, gold, r)
        sun(q + M @ np.array([0, -.12, .1]), M, O, gold, .03); top, d, M2 = pole(h, O, S.get('side', 1), leather((.13, .08, .045), .55), .012, .05, 1.8, .2, 3.1); sun(top + d * .4, M2, O, gold, .05, True)
        if v % 2 == 0: crown(h, O, 'circlet', gold, (.8, .5, .1))
    elif k == 'dagger':
        lt = leather((.05, .03, .022), .5); V, F = tunic(h, O, lt, .2); lay(V, F); strap(h, O, V, F, leather((.13, .06, .03)), 1); W, n, cf, sh = mantle(cloth_mat((.05, .052, .06), 0), top=5.7, span=300, L=5.6, slope=.8, neck=1.05, folds=10, amp=.15, seed=v); 
        if S['hooded']: hood(h, O, cloth_mat((.05, .052, .06), 0), S, depth=.5)
        cowl(h, O, T, lay, seed=v, full=1.1); swordhilt(h, O, S.get('side', 1), True)
    elif k == 'bow':
        V, F = tunic(h, O, leather((.13, .07, .035), .55), .2); lay(V, F); W, n, cf, sh = mantle(T, top=5.65, span=300, L=4.4, slope=.72, neck=1.05, folds=9, amp=.15, seed=v); 
        if S['hooded']: hood(h, O, T, S, depth=.3)
        cowl(h, O, T, lay, seed=v); strap(h, O, V, F, leather((.07, .035, .02)), -1); sd = S.get('side', 1); p, M = back(h, sd, 1.25, .1, -1.0); ax = M @ nrm(np.array([sd * .35, 1, -.1])); lt = leather((.09, .045, .025)); tube(B((np.array([p - ax * 2.5, p, p + ax * .55]) - O) * .1), [.042, .046, .05], lt, 24)
        for i in range(7): a = i * .9; e = p + ax * .4 + M @ np.array([math.cos(a) * .28, 0, math.sin(a) * .28]); tp = e + (ax + M @ np.array([math.cos(a) * .06, 0, 0])) * (1.25 + .25 * math.sin(i * 2.1)); tube(B((np.array([e, tp]) - O) * .1), .0045, leather((.35, .22, .1))); fletch(tp, ax, M, a, O, [(.55, .5, .42), (.3, .05, .03), (.5, .45, .36)][i % 3])
        q, M = back(h, -sd, 1.7, -2.6, -.95); a = np.linspace(-1, 1, 40)[:, None]; b0 = q + M @ np.array([0, 2.6, 0]) + M @ np.array([-sd * .12, 1, 0]) * a * 4.6 + M @ np.array([-sd * 1, 0, 0]) * (1 - a ** 2) * .95; tube(B((b0 - O) * .1), .006 + .012 * (1 - np.abs(a[:, 0]) ** 1.6), leather((.2, .1, .045), .4))
    elif k == 'coin':
        V, F = tunic(h, O, cloth_mat([(.06, .03, .035), (.03, .05, .045), (.05, .04, .07)][v % 3], 0, col2=(.3, .18, .07), pattern=.5, scale=3), .2); lay(V, F); buttons(h, O, V, F, gold, 8, gap=.36); seam(h, O, V, F, gold, 0, r=.002); collar(h, O, (5.5, 5.85, 6.02), (.14, .08, .11), cloth_mat(LINEN, 0)); W, n, cf, sh = mantle(T, top=5.55, span=285, L=6.0, slope=.8, neck=1.2, folds=6, amp=.08, seed=v); furred(W, n, sh, slice(0, 7), .26, [(.14, .08, .045), (.03, .025, .024), (.4, .36, .3)][v % 3], 7000)
        rope(on_surface(chain(h, O, None, 1.6, wide=1.5), V, F, .1), .0085, gold, O); lay(*cap(h, O, cloth_mat([(.06, .03, .035), (.03, .05, .045), (.05, .04, .07)][v % 3], 0), None, 'flat')) if S['capped'] else 0
    elif k == 'hammer':
        V, F = tunic(h, O, cloth_mat(NEUTRAL, 1, fold=1.), .24); lay(V, F); ap = leather((.16, .085, .045), .55); Cx = TUNIC[0]; Vb, Fb, u = compact(V + vnorm(V, F) * .07, [f for f in F if 1.2 < Cx[f].mean(0)[1] < 4.75 - .55 * max(0, abs(Cx[f].mean(0)[0]) - .55) and abs(Cx[f].mean(0)[0]) < 1.12 and Cx[f].mean(0)[2] > .2]); Vb = trim(Vb, Fb); lay(Vb, Fb); o = mesh('apron', B((Vb - O) * .1), Fb, ap, sub=1); outside(o, V, F, O, .1); so = o.modifiers.new('t', 'SOLIDIFY'); so.thickness = .01
        [seam(h, O, V, F, ap, s * .95, .0, -1.1, .011) for s in (1, -1)]; cowl(h, O, cloth_mat(LINEN, 0), lay, seed=v, full=.7); sd = S.get('side', 1); p, M = back(h, sd, 1.75, -1.6, .35); d = M @ nrm(np.array([sd * .1, 1, -.42])); wood = leather((.17, .1, .05), .5); tube(B((np.array([p, p + d * 3.3]) - O) * .1), .014, wood); c = p + d * 3.2; e = M @ nrm(np.array([1, 0, .2])); 
        bpy.ops.mesh.primitive_cube_add(size=1, location=B((c - O) * .1)); o = bpy.context.object; o.scale = (.13, .062, .066); o.rotation_euler = (.3, .1, .5); o.data.materials.append(metal((.3, .31, .33), .42, .8, wear=.8)); b = o.modifiers.new('b', 'BEVEL'); b.width = .009; b.segments = 3
        if S['capped']: lay(*cap(h, O, cloth_mat((.2, .15, .1), 0), None, 'coif'))
    elif k == 'squire':  # a quilted coat in the colours of the house, a size too large, and the captain's letters on the back
        V, F = tunic(h, O, cloth_mat(NEUTRAL, 1, quilt=7.), .27); lay(V, F); collar(h, O, (5.35, 5.65, 5.9), (.2, .13, .16), cloth_mat(NEUTRAL, 1)); cowl(h, O, cloth_mat(LINEN, 0), lay, seed=v, full=.62); strap(h, O, V, F, leather((.14, .07, .035)), 1, .34, .09); buttons(h, O, V, F, leather((.05, .03, .02)), 6, gap=.42, r=.0075)
        p, M = back(h, 1, 1.25, -.1, -.95); ax = M @ nrm(np.array([.38, 1, -.08])); lt = leather((.11, .055, .03)); tube(B((np.array([p - ax * 2.5, p, p + ax * .9]) - O) * .1), [.03, .032, .033], lt, 24); tube(B((np.array([p + ax * .86, p + ax * 1.2]) - O) * .1), [.036, .034], gold, 24)
        for i in range(3): e = p + ax * 1.1 + M @ np.array([(i - 1) * .13, 0, (i % 2) * .1]); tube(B((np.array([e, e + ax * (.62 + .2 * i) + M @ np.array([(i - 1) * .06, 0, 0])]) - O) * .1), .0105, cloth_mat((.78, .7, .52), 0), 16)
    elif k == 'bard':  # a cloak that has seen better houses, a hat with a feather, and a lute on the back
        V, F = tunic(h, O, cloth_mat([(.03, .075, .055), (.1, .025, .035)][v % 2], 0, col2=(.36, .22, .07), pattern=.5, scale=3.4), .2); lay(V, F); buttons(h, O, V, F, gold, 8, gap=.36); collar(h, O, (5.5, 5.8, 6.0), (.16, .1, .14), cloth_mat(LINEN, 0)); W, n, cf, sh = mantle(T, top=5.55, span=276, L=5.8, slope=.8, neck=1.25, folds=8, amp=.13, seed=v); strap(h, O, V, F, leather((.12, .06, .03)), -1, .26, .1)
        sd = 1; p, M = back(h, sd, 1.55, -.2, -.75); ax = M @ nrm(np.array([sd * .34, 1, -.06])); fw = M @ np.array([0, 0, 1.]); wd = leather((.2, .1, .045), .35); dk = leather((.035, .02, .015), .3); top = p + ax * 2.35; tube(B((np.array([p - ax * 2.2, p, top]) - O) * .1), [.026, .023, .019], wd, 20); tube(B((np.array([p - ax * 2.2, p, top]) + fw * .09 - O) * .1), [.021, .019, .016], dk, 16)
        bk = nrm(ax * .35 - fw * .5 + M @ np.array([sd * .8, 0, 0])); tube(B((np.array([top - ax * .05, top + bk * 1.35]) - O) * .1), [.02, .014], wd, 16); sdv = nrm(np.cross(bk, fw))
        for i in range(6): e = top + bk * (.2 + i * .19); tube(B((np.array([e - sdv * .26, e + sdv * .26]) - O) * .1), .0042, dk, 10); [ball(e + sdv * s * .29, .0078, dk, O, (1, .6, 1)) for s in (1, -1)]
        for i in range(5): o_ = np.cross(ax, fw) * (i - 2) * .055; tube(B((np.array([p - ax * 2.2 + fw * .3 + o_, top + fw * .27 + o_ * .8, top + bk * (.25 + i * .2) + fw * .12]) - O) * .1), .0011, metal((.8, .7, .5), .3), 6)
        [tube(B((np.array([p + ax * u - np.cross(ax, fw) * .2, p + ax * u + fw * .24, p + ax * u + np.cross(ax, fw) * .2]) - O) * .1), .0018, metal((.6, .5, .35), .4), 6) for u in (.3, .75, 1.15, 1.5, 1.8)]
        hat = cloth_mat([(.03, .06, .05), (.09, .025, .035)][v % 2], 0, sheen=.7); lay(*cap(h, O, hat, None, 'flat')); Mh = h.M['head']; q = (Mh @ np.array([-.82, 8.42, .42, 1]))[:3]; R = Mh[:3, :3]; t = np.linspace(0, 1, 60)[:, None]; P = q + R @ np.array([-.16, .5, -.2]) * t * 2.1 + R @ np.array([-.55, -.25, -.95]) * t ** 2 * 1.5; tube(B((P - O) * .1), np.linspace(.0042, .001, 60), cloth_mat((.8, .74, .6), 0))
        tn = np.gradient(P, axis=0); tn /= np.linalg.norm(tn, axis=1)[:, None]; e = np.cross(tn, R @ np.array([.75, .1, .6])); e /= np.linalg.norm(e, axis=1)[:, None]; wv = (np.sin(np.pi * np.clip(t * 1.02, 0, 1)) ** .55) * .3; Vv = np.r_[P + e * wv - tn * .16, P - e * wv - tn * .16, P]; m_ = len(P); mesh('vane', B((Vv - O) * .1), [[i, i + 1, 2 * m_ + i + 1, 2 * m_ + i] for i in range(m_ - 1)] + [[m_ + i, m_ + i + 1, 2 * m_ + i + 1, 2 * m_ + i] for i in range(m_ - 1)], cloth_mat((.72, .1, .06) if v % 2 == 0 else (.82, .72, .5), 0, rough=.8))
    elif k == 'child':
        V, F = tunic(h, O, cloth_mat((.3, .23, .15) if v % 2 else (.24, .27, .2), 0, fold=1.), .26); lay(V, F); cowl(h, O, cloth_mat((.42, .2, .13) if v % 2 == 0 else (.2, .26, .3), 0), lay, seed=v + 2, full=.9)
    elif k == 'elder':
        V, F = tunic(h, O, cloth_mat((.09, .07, .055), 0), .2); lay(V, F); W, n, cf, sh = mantle(cloth_mat((.2, .17, .14), 0), top=5.6, span=316, L=5.6, slope=.85, neck=1.1, folds=9, amp=.15, seed=v + 3); cowl(h, O, cloth_mat((.34, .27, .2) if v % 2 else (.3, .13, .1), 0), lay, seed=v, full=1.05)
        if v % 2: lay(*cap(h, O, cloth_mat((.5, .45, .36), 0), None, 'coif'))
    else:  # quill: a scholar or a steward
        gw = cloth_mat(DARK if v % 2 else (.055, .035, .03), 0, sheen=.6); V, F = tunic(h, O, T, .2); lay(V, F); buttons(h, O, V, F, gold, 9, gap=.33, r=.006); collar(h, O, (5.4, 5.7, 6.0, 6.15), (.2, .1, .09, .14), T); collar(h, O, (5.9, 6.12, 6.2), (.05, .1, .14), cloth_mat((.75, .72, .66), 0)); W, n, cf, sh = mantle(gw, top=5.5, span=292, L=6.0, slope=.8, neck=1.2, folds=9, amp=.1, seed=v)
        P = on_surface(chain(h, O, None, 2.4, wide=1.25), V, F, .1); tube(B((P - O) * .1), .0038, gold); q = P[len(P) // 2]; [key_(q + h.M['spine01'][:3, :3] @ np.array([(i - 1) * .16, -.1, .08]), h.M['spine01'][:3, :3], O, gold, (i - 1) * .25) for i in range(3)]
        if S['capped']: lay(*cap(h, O, gw, None, 'coif' if v % 2 else 'round'))
    return ex
def key_(c, M, O, mat, a): d = M @ np.array([math.sin(a), -math.cos(a), 0]); s = M @ np.array([math.cos(a), math.sin(a), 0]); t = np.linspace(0, 2 * np.pi, 20, endpoint=False)[:, None]; f = lambda P: B((P - O) * .1); tube(f(c + (d * np.cos(t) + s * np.sin(t)) * .1), .0035, mat, 8, True); tube(f(np.array([c + d * .1, c + d * .62])), .0035, mat, 8); [tube(f(np.array([c + d * u, c + d * u + s * .13])), .0035, mat, 6) for u in (.5, .6)]
def sun(c, M, O, mat, r, big=False):
    f = lambda P: B((np.asarray(P) - O) * .1); X, Y, Z = M @ np.array([1, 0, 0]), M @ np.array([0, 1, 0]), M @ np.array([0, 0, 1]); R = r * 10; n = 48; t = np.linspace(0, 2 * np.pi, n, endpoint=False)[:, None]; ring = c + (X * np.cos(t) + Y * np.sin(t)) * R * .62
    V = np.r_[ring + Z * R * .1, ring - Z * R * .1, [c + Z * R * .22, c - Z * R * .22]]; F = [[i, (i + 1) % n, 2 * n] for i in range(n)] + [[n + i, n + (i + 1) % n, 2 * n + 1] for i in range(n)] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]; mesh('disc', f(V), F, mat)
    for i in range(12): a = i * np.pi / 6; d = X * math.cos(a) + Y * math.sin(a); s = -X * math.sin(a) + Y * math.cos(a); L = R * (1.25 if i % 2 == 0 else .98); v = [c + d * R * .66 + s * R * .13, c + d * R * .66 - s * R * .13, c + d * L, c + d * R * .7 + Z * R * .09, c + d * R * .7 - Z * R * .09]; mesh('ray', f(v), [[0, 2, 3], [1, 3, 2], [0, 4, 2], [1, 2, 4], [0, 3, 1, 4]], mat, smooth=False)
def fletch(tp, ax, M, a, O, col):
    m = cloth_mat(col, 0, rough=.9)
    for q in range(3): e = M @ np.array([math.cos(a + q * 2.1), 0, math.sin(a + q * 2.1)]); mesh('f', B((np.array([tp - ax * .02, tp - ax * .5, tp - ax * .42 + e * .13, tp - ax * .06 + e * .1]) - O) * .1), [[0, 1, 2, 3]], m, smooth=False)
