"""Builds, lights, renders and paints people. folk.py OUTDIR HEIGHT SAMPLES name... (race-kind-m0)"""
import sys, os, time
from outfit import *; import cast, brush, cv2
def elf(h, k):
    for q, sg in (('l', 1), ('r', -1)):  # the upper ear is drawn together towards a point above, outside and behind it
        w = moved(f'ears/{q}-ear-shape-pointed'); tip = h.V[w > .75].mean(0) + np.array([sg * (.34 + .17 * (k > .5)), .56, -.22]) * k; h.V += (tip - h.V) * (w * .88)[:, None]
def tusks(h, O):
    m = N('ivory'); m.bsdf(Base_Color=(.6, .5, .33), Roughness=.35, Subsurface_Weight=.1); C = base()[0]
    for s in (1, -1): i = np.argmin(np.linalg.norm(C - [s * .17, 6.6, 1.52], axis=1)); p = h.V[i]; R = h.M['head'][:3, :3]; t = np.linspace(0, 1, 10)[:, None]; P = p + (np.array([s * .05, 0, .0]) * t + np.array([0, -.08, -.02]) * (1 - t) + np.array([0, .24, 0]) * t + np.array([0, 0, .07]) * np.sin(t * 2.6)) @ R.T; tube(B((P - O) * .1), np.linspace(.0062, .0012, 10), m.m, 10)
def build(S):
    k, v = S['kind'], S['var']
    S['hooded'] = k == 'staff' and v % 4 != 3 or (k == 'dagger' and v % 2 == 0) or (k == 'bow' and v % 4 in (1, 2)); S['capped'] = k == 'coin' and v % 4 != 3 or (k == 'hammer' and v % 2 == 0) or (k == 'quill' and v % 4 in (0, 1))
    import person as P0
    old = P0.Human.pose
    def pose(h, R):
        if S.get('elf') and not S['hooded']: elf(h, S['elf'])
        return old(h, R)
    h0 = make(S) if S.get('elf') else None  # hair lies on the head as it was before its ears were drawn out to a point
    P0.Human.pose = pose; h = make(S); P0.Human.pose = old; O = h.joint('head____head'); rng = np.random.default_rng(S['seed'] + 1)
    body(h, S, O); ex = dress(h, S, O, rng); sk = Skin(h0 or h, (np.concatenate([e[0] for e in ex]), np.concatenate([e[1] for e in ex]))); brows(h, S, O, rng, sk)
    if not S['hooded']: head_hair(h, S, O, rng, sk)
    face_hair(h, S, O, rng, sk)
    if S.get('tusk'): tusks(h, O)
    return h, O
def shoot(S, H, spp, tmp):
    s = reset(H * 4 // 5, H, spp); s.cycles.adaptive_threshold = .05; s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('THREADS', 2)); h, O = build(S)
    light('AREA', (-.95, -1.15, .8), (0, 0, 0), 34, .5, (1, .87, .7)); light('AREA', (1.3, -1.3, .0), (0, 0, -.1), 5, 1.4, (.62, .76, 1)); light('AREA', (.85, 1.0, .55), (0, 0, .0), 13, .5, (.9, .92, 1)); light('AREA', (-1.0, .8, .3), (0, 0, -.1), 6, .6, (1, .8, .6)); world((.34, .36, .42), .2)
    camera((0, -2.7, .02), (0, 0, -.075), 122); render(tmp + '.png')
    for m in bpy.data.materials: k = m.get('tint', 0); nt = m.node_tree; [nt.nodes.remove(n) for n in list(nt.nodes)]; o = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (k, k, k, 1); nt.links.new(e.outputs[0], o.inputs[0])
    s.view_settings.view_transform = 'Raw'; s.view_settings.look = 'None'; s.cycles.samples = 8; s.cycles.use_denoising = False; s.cycles.max_bounces = 0; render(tmp + '-m.png')
    from bpy_extras.object_utils import world_to_camera_view as wv; eye = (h.joint('eye.L____head') + h.joint('eye.R____head')) / 2; p = wv(s, s.camera, Vector(B((eye - O) * .1))); return p.x, 1 - p.y
def finish(tmp, face, seed):
    im = cv2.imread(tmp + '.png', -1).astype(np.float32) / 255; m = cv2.imread(tmp + '-m.png', -1).astype(np.float32) / 255; a = im[..., 3:]; m = np.clip(m[..., :1] * m[..., 3:], 0, 1); H, W = a.shape[:2]; sm = brush.sm
    rgb = im[..., :3]; L = rgb.mean(2, keepdims=True); cl = np.clip((L / .84) ** 1.2, 0, 1) ** .96; rgb = rgb * (1 - m) + cl * np.array([.96, .985, 1.]) * m   # the house's cloth, ready to be dyed
    f = rgb * a; out = np.zeros_like(f); w = np.zeros_like(a)
    for s in (1.5, 4, 10, 30): b, c = sm(f, s), sm(a[..., 0], s)[..., None]; g = (w < .5) & (c > .02); out = np.where(g, b / np.maximum(c, 1e-4), out); w = np.where(g, 1, w)
    f = np.where(a > .98, rgb, f + out * (1 - a)); y, x = np.mgrid[0:H, 0:W].astype(np.float32); fine = np.exp(-(((x - W * face[0]) / (W * .115)) ** 2 + ((y - H * (face[1] + .035)) / (H * .125)) ** 2) ** 1.5); s = W / 640
    P = brush.paint(np.dstack([f, m, a]).astype(np.float32), tuple((L * s, w * s, d, t) for L, w, d, t in ((14, 5.6, .75, 0), (8, 3.1, .7, .018), (4.4, 1.6, .62, .02), (2.7, 1., .55, .022))), fine, seed); al = np.clip((P[..., 4:5] - .08) / .8, 0, 1); return P[..., :3], P[..., 3:4], al
if __name__ == '__main__':
    out, H, spp = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
    for name in sys.argv[4:]:
        if os.path.exists(f'{out}/{name}.png') and not os.environ.get('AGAIN'): continue
        t = time.time(); race, kind, gv = name.split('-'); S = cast.own(name) if name in cast.OWN else cast.person(race, kind, gv[0] == 'm', int(gv[1])); tmp = f'/tmp/folk-{name}'
        try:
            face = shoot(S, H, spp, tmp); rgb, m, a = finish(tmp, face, S['seed']); cv2.imwrite(f'{out}/{name}.png', (np.dstack([rgb, a]) * 255).astype(np.uint8)); cv2.imwrite(f'{out}/{name}-m.png', (m * a * 255).astype(np.uint8)[..., 0]); open(f'{out}/{name}.txt', 'w').write(f'{face[0]:.4f} {face[1]:.4f}'); print('OK', name, round(time.time() - t), flush=True)
        except Exception as e: import traceback; print('FAIL', name, e, flush=True); traceback.print_exc()
