"""Cuts the painted pictures down to what the game ships: small WebP files. export.py LAB REPO"""
import sys, os, glob, json; from PIL import Image; import numpy as np, cv2
LAB, ART = sys.argv[1], sys.argv[2] + '/src/art'
only = sys.argv[3:] or ['people', 'town', 'land', 'rooms', 'field', 'mini', 'war', 'sights', 'stills']
for d in ('people', 'faces', 'town', 'land', 'rooms', 'host', 'war', 'sights', 'stills', 'stuff'): os.makedirs(f'{ART}/{d}', exist_ok=True)
fresh = lambda src, dst: not os.path.exists(dst) or os.path.getmtime(dst) < os.path.getmtime(src)
def mask(a, path, q=60): z = np.zeros((*a.shape, 4), np.uint8); z[..., 3] = a; Image.fromarray(z).save(path, 'WEBP', quality=1, alpha_quality=q, method=6)
def rd(p): im = cv2.imread(p, -1); return cv2.cvtColor(im, cv2.COLOR_BGRA2RGBA if im.ndim == 3 and im.shape[2] == 4 else cv2.COLOR_BGR2RGB) if im.ndim == 3 else im
def grade(im, sea):
    # the renders come out dim, as film does; this opens them up to the brightness of a clear afternoon
    g, sat, con = (.7, 1.25, .35) if sea == 'summer' else (.8, 1.15, .25); x = (im[..., :3].astype(np.float32) / 255) ** g; l = (x @ np.array([.3, .59, .11], np.float32))[..., None]; x = np.clip(l + (x - l) * sat, 0, 1); x += (x * x * (3 - 2 * x) - x) * con
    o = im.copy(); o[..., :3] = (np.clip(x, 0, 1) * 255 + .5).astype(np.uint8); return o
if 'people' in only:
    for p in sorted(glob.glob(f'{LAB}/full/*.txt')):
        n = os.path.basename(p)[:-4]; src = f'{LAB}/full/{n}.png'
        if not fresh(src, f'{ART}/faces/{n}-m.webp'): continue
        im, m = rd(src), rd(f'{LAB}/full/{n}-m.png'); m = m if m.ndim == 2 else m[..., 0]; m = (m.astype(np.float32) * (im[..., 3] / 255.)).astype(np.uint8); H, W = im.shape[:2]; h = 940; w = round(W * h / H)
        Image.fromarray(cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA)).save(f'{ART}/people/{n}.webp', 'WEBP', quality=80, alpha_quality=70, method=6); mask(cv2.resize(m, (w // 2, h // 2), interpolation=cv2.INTER_AREA), f'{ART}/people/{n}-m.webp')
        x, y = (float(q) for q in open(p).read().split()[:2]); r = int(H * .155); cx, cy = int(x * W), int(y * H + r * .12); pad = lambda a: cv2.copyMakeBorder(a, r, r, r, r, cv2.BORDER_CONSTANT, value=(0, 0, 0, 0)); c = pad(im)[cy:cy + 2 * r, cx:cx + 2 * r]; cm = pad(m)[cy:cy + 2 * r, cx:cx + 2 * r]; S = 150
        Image.fromarray(cv2.resize(c, (S, S), interpolation=cv2.INTER_AREA)).save(f'{ART}/faces/{n}.webp', 'WEBP', quality=82, alpha_quality=70, method=6); mask(cv2.resize(cm, (S // 2, S // 2), interpolation=cv2.INTER_AREA), f'{ART}/faces/{n}-m.webp')
if 'town' in only:
    # every building of a season on one sheet, with the banners' cloth and the lit windows on two more
    for sea in ('summer', 'winter'):
        N = sorted(os.path.basename(p)[:-4] for p in glob.glob(f'{LAB}/town-{sea}/*.txt')); N = [n for n in N if not n.startswith('ring')]; ims = {n: rd(f'{LAB}/town-{sea}/{n}.png') for n in N}; order = sorted(N, key=lambda n: -ims[n].shape[0]); X = Y = row = 0; WW = 2048; pos = {}
        for n in order:
            h, w = ims[n].shape[:2]
            if X + w + 2 > WW: X, Y, row = 0, Y + row + 2, 0
            pos[n] = (X, Y, w, h); X += w + 2; row = max(row, h)
        HH = Y + row; sheet, ban, lit = np.zeros((HH, WW, 4), np.uint8), np.zeros((HH, WW), np.uint8), np.zeros((HH, WW), np.uint8); at = {}
        for n in N: x, y, w, h = pos[n]; m = cv2.imread(f'{LAB}/town-{sea}/{n}-m.png'); sheet[y:y + h, x:x + w] = ims[n]; ban[y:y + h, x:x + w] = m[..., 0]; lit[y:y + h, x:x + w] = m[..., 1]; ax, ay = (float(q) for q in open(f'{LAB}/town-{sea}/{n}.txt').read().split()); at[n] = [x, y, w, h, round(ax), round(ay)]
        Image.fromarray(grade(sheet, sea)).save(f'{ART}/town/{sea}.webp', 'WEBP', quality=82, alpha_quality=75, method=6); mask(ban, f'{ART}/town/{sea}-banner.webp', 60); mask(lit, f'{ART}/town/{sea}-lit.webp', 50); json.dump(at, open(f'{ART}/town/{sea}.json', 'w'), separators=(',', ':'))
        for p in sorted(glob.glob(f'{LAB}/town-{sea}/ring*.txt')):
            n = os.path.basename(p)[:-4]; Image.fromarray(grade(rd(p[:-4] + '.png'), sea)).save(f'{ART}/town/{sea}-{n}.webp', 'WEBP', quality=80, alpha_quality=70, method=6); m = cv2.imread(p[:-4] + '-m.png'); mask(m[..., 0], f'{ART}/town/{sea}-{n}-banner.webp', 40)
        J = {os.path.basename(p)[:-4]: [round(float(q)) for q in open(p).read().split()] for p in glob.glob(f'{LAB}/town-{sea}/ring*.txt')}; json.dump(J, open(f'{ART}/town/{sea}-rings.json', 'w'), separators=(',', ':'))
if 'land' in only:
    for p in sorted(glob.glob(f'{LAB}/land/*.png')):
        n = os.path.basename(p)[:-4]
        if n.endswith('-raw') or not fresh(p, f'{ART}/land/{n}.webp'): continue
        im = grade(rd(p), 'winter' if 'winter' in n else 'summer'); Image.fromarray(im).save(f'{ART}/land/{n}.webp', 'WEBP', quality=74, alpha_quality=60, method=6)
small = lambda a, k: cv2.resize(a, None, fx=k, fy=k, interpolation=cv2.INTER_AREA) if k < 1 else a
def pack(name, ims, ms, at, WW=2048):
    """Lays the pieces out on one sheet, tallest first, with their dyed cloth on a second one and their places in a list."""
    pos, X, Y, row = {}, 0, 0, 0
    for n in sorted(ims, key=lambda n: -ims[n].shape[0]):
        h, w = ims[n].shape[:2]
        if X + w + 2 > WW: X, Y, row = 0, Y + row + 2, 0
        pos[n] = (X, Y, w, h); X += w + 2; row = max(row, h)
    HH = Y + row; sheet, ban = np.zeros((HH, WW, 4), np.uint8), np.zeros((HH, WW), np.uint8)
    for n in ims: x, y, w, h = pos[n]; sheet[y:y + h, x:x + w] = ims[n]; ban[y:y + h, x:x + w] = ms[n]
    if ims: Image.fromarray(grade(sheet, 'summer')).save(f'{ART}/host/{name}.webp', 'WEBP', quality=82, alpha_quality=75, method=6); mask(ban, f'{ART}/host/{name}-banner.webp', 60); json.dump({n: [*pos[n], *at[n]] for n in sorted(ims)}, open(f'{ART}/host/{name}.json', 'w'), separators=(',', ':'))
FINER = dict(giant=6.5, drake=6., wyvern=7.)                                # as in minis.py: how many dots went to a step
def figurine(p, k):
    """A miniature from minis.py, cut to what is painted, `k` times its size: the picture, its cloth, where its foot is, and how much finer it is than the soldiers' sheet."""
    im, m = rd(p + '.png'), cv2.imread(p + '-m.png')[..., 0]; ax, ay = (float(v) for v in open(p + '.txt').read().split()[:2]); n = os.path.basename(p); ppu = 4.5 if n.startswith('den-') else FINER.get(n[:-2], 8.); ys, xs = np.nonzero(im[..., 3] > 6); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    return small(im[y0:y1, x0:x1], k), small(m[y0:y1, x0:x1], k), [round((ax - x0) * k), round((ay - y0) * k), round(ppu / 4.5 * k, 3)]
MINIS = sorted(os.path.basename(p)[:-4] for p in glob.glob(f'{LAB}/minis/*.txt'))
if 'field' in only:
    # soldiers and a camp's gear on one sheet
    N = sorted(os.path.basename(p)[:-4] for p in glob.glob(f'{LAB}/troop/*.txt')); ims, ms, at = {}, {}, {}
    for n in N:
        k = .8 if '-' in n or n == 'fallen' else 1.; ims[n], ms[n] = small(rd(f'{LAB}/troop/{n}.png'), k), small(cv2.imread(f'{LAB}/troop/{n}-m.png')[..., 0], k)
        if n.startswith('wall'):  # its shadow dies out before the picture ends
            im = ims[n]; w = im.shape[1]; f = np.clip((w - 1 - np.arange(w)) / (w * .09), 0, 1); im[..., 3] = (im[..., 3] * (f * f * (3 - 2 * f))[None]).astype(im.dtype)
        at[n] = [round(float(v) * k) for v in open(f'{LAB}/troop/{n}.txt').read().split()] + [k * (2 / 3 if n.startswith('wall') else 1)]
    pack('host', ims, ms, at)
if 'mini' in only:
    # the miniatures of a fight at close quarters on one sheet, those the chart needs on another, much smaller, and each den in a picture of its own
    ims, ms, at, dens = {}, {}, {}, {}
    for n in MINIS:
        if n.endswith('-f'): ims[f'mini-{n}'], ms[f'mini-{n}'], at[f'mini-{n}'] = figurine(f'{LAB}/minis/{n}', .3 if n[:-2] in ('drake', 'wyvern', 'giant') else .46)
    pack('token', ims, ms, at, 1024); ims, ms, at = {}, {}, {}
    for n in MINIS:
        im, m, a = figurine(f'{LAB}/minis/{n}', 1.)
        if not n.startswith('den-'): ims[f'mini-{n}'], ms[f'mini-{n}'], at[f'mini-{n}'] = im, m, a; continue
        Image.fromarray(grade(im, 'summer')).save(f'{ART}/host/{n}.webp', 'WEBP', quality=80, alpha_quality=75, method=6); dens[n] = [0, 0, im.shape[1], im.shape[0], *a]
    pack('mini', ims, ms, at); json.dump(dens, open(f'{ART}/host/den.json', 'w'), separators=(',', ':'))
if 'war' in only:
    # the open land a host stands on, and where battles are fought
    for p in sorted(glob.glob(f'{LAB}/wars/*.png')):
        n = os.path.basename(p)[:-4]
        if n.endswith(('-raw', '-d')) or not fresh(p, f'{ART}/war/{n}.webp'): continue
        im = rd(p)[..., :3]; Image.fromarray(cv2.resize(im, (2000, 1250), interpolation=cv2.INTER_AREA)).save(f'{ART}/war/{n}.webp', 'WEBP', quality=68, method=6)
if 'rooms' in only:
    import brush
    for n in ('hall', 'camp', 'cell'):
        src = f'{LAB}/scenes-full/{n}.png'
        if not os.path.exists(src): src = f'{LAB}/scenes/{n}.png'
        if not os.path.exists(src): continue
        im = rd(src)[..., :3]; m = rd(src[:-4] + '-m.png'); m = m if m.ndim == 2 else m[..., 0]; s = 1800 / im.shape[1]; im = cv2.resize(im, None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC if s > 1 else cv2.INTER_AREA).astype(np.float32) / 255; m = cv2.resize(m, (im.shape[1], im.shape[0]))
        # loosely painted, so that whoever stands in front is what the eye goes to
        P = brush.paint(im, ((22, 8, .7, 0), (13, 4.6, .66, .016), (7, 2.6, .62, .03)), None, 9, relief=.07, base=brush.sm(im, 5)); P = P * .8 + im * .2
        Image.fromarray((np.clip(P, 0, 1) * 255).astype(np.uint8)).save(f'{ART}/rooms/{n}.webp', 'WEBP', quality=78, method=6); mask(cv2.resize(cv2.GaussianBlur(m, (0, 0), 1.6), (900, m.shape[0] * 900 // m.shape[1])), f'{ART}/rooms/{n}-m.webp', 50)
if 'sights' in only:
    # far places as travellers tell of them, the three rooms of a house without a hall, the first page, and the table's own stuffs
    for p in sorted(glob.glob(f'{LAB}/sights/*.png')):
        n = os.path.basename(p)[:-4]
        if n.endswith(('-raw', '-m', '-d')): continue
        im = rd(p)[..., :3]; room = n in ('tent', 'fire', 'way'); w = 1800 if room else 2000 if n.startswith('title') else 960; h = im.shape[0] * w // im.shape[1]; im = cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA) if w < im.shape[1] else im
        to = f'{ART}/rooms/{n}.webp' if room else f'{ART}/sights/{n}.webp'
        if fresh(p, to): Image.fromarray(im).save(to, 'WEBP', quality=76 if room or n.startswith('title') else 72, method=6)
        if room: m = rd(p[:-4] + '-m.png'); m = m if m.ndim == 2 else m[..., 0]; mask(cv2.resize(cv2.GaussianBlur(m, (0, 0), 1.2), (900, 900 * h // w), interpolation=cv2.INTER_AREA), f'{ART}/rooms/{n}-m.webp', 50)
if 'stills' in only:
    # the pictures on the cards of the hand
    for p in sorted(glob.glob(f'{LAB}/stills/*.png')):
        n = os.path.basename(p)[:-4]
        if n.endswith('-raw') or not fresh(p, f'{ART}/stills/{n}.webp'): continue
        Image.fromarray(cv2.resize(rd(p)[..., :3], (560, 373), interpolation=cv2.INTER_AREA)).save(f'{ART}/stills/{n}.webp', 'WEBP', quality=74, method=6)
for d in ('people', 'faces', 'town', 'land', 'rooms', 'host', 'war', 'sights', 'stills', 'stuff'): fs = glob.glob(f'{ART}/{d}/*'); print(d, len(fs), sum(os.path.getsize(f) for f in fs) // 1024, 'KB')
