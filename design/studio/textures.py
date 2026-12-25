"""The stuffs the game's table is made of: an oak top, the beam along its edges, and the grain of vellum. Seamless, made from noise alone.

    python textures.py OUT_DIR        writes oak.webp, beam.webp and grain.webp
"""
import os, sys
import cv2
import numpy as np


def field(h, w, seed, beta=1.8, sx=1., sy=1.):
    """Smooth noise that repeats at its edges, from 0 to 1. sx and sy stretch it along an axis."""
    r = np.random.default_rng(seed); fy = np.fft.fftfreq(h)[:, None] * h * sy; fx = np.fft.fftfreq(w)[None] * w * sx
    k = np.hypot(fx, fy); k[0, 0] = 1; s = np.fft.fft2(r.normal(size=(h, w))) * k ** (-beta / 2 - .5); s[0, 0] = 0
    f = np.fft.ifft2(s).real; f = (f - f.mean()) / f.std(); return np.clip(f * .22 + .5, 0, 1).astype(np.float32)


def wrap(a, x, y):
    """Reads a repeating picture at any place."""
    h, w = a.shape[:2]; x, y = np.mod(x, w), np.mod(y, h); x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int); u, v = (x - x0), (y - y0); x1, y1 = (x0 + 1) % w, (y0 + 1) % h
    return (a[y0, x0] * (1 - u) + a[y0, x1] * u) * (1 - v) + (a[y1, x0] * (1 - u) + a[y1, x1] * u) * v


def oak(S=1024, planks=5, ends=True):
    """A table top: planks side by side, the grain running along them from left to right. Without its ends a plank runs on for ever."""
    yy, xx = np.mgrid[:S, :S].astype(np.float32); H = S / planks; n = np.floor(yy / H).astype(int); v = yy / H - n
    r = np.random.default_rng(4); shift = r.integers(0, S, planks)[n]; tone = r.normal(size=planks)[n] * .06
    # each plank is cut from another part of the tree, and its fibres bow round the knots
    slow = field(S, S, 1, 2.6, 2.2, .5); big = field(S, S, 5, 2.4, 3.2, .8); fib = field(S, S, 2, 1.0, 9., .55); fine = field(S, S, 3, .5, 16., .5)
    X, Y = xx + shift, yy + (wrap(slow, xx + shift, yy + shift) - .5) * 60; K = np.zeros((S, S), np.float32)
    for i in range(planks):
        for _ in range(1 if i % 2 else 2):
            kx, ky, R = r.integers(0, S), i * H + H * (.25 + .5 * r.random()), 5 + 6 * r.random(); dx = (xx - kx + S / 2) % S - S / 2; dy = yy - ky; d = np.sqrt((dx / 2.2) ** 2 + dy ** 2)
            Y += np.where(n == i, np.sign(dy + 1e-3) * R * 1.9 * np.exp(-(d / (R * 3.)) ** 2), 0); K = np.maximum(K, np.where(n == i, np.clip(1.25 - d / R, 0, 1) * (.75 + .25 * np.sin(d * 1.9)), 0))
    rings = .5 + .5 * np.sin((wrap(big, X, Y) * 7 + Y / H * 5.5) * 6.283); g = .42 * wrap(fib, X, Y) + .24 * wrap(fine, X, Y) + .34 * rings ** 1.6
    d = np.array([.05, .1, .19]); l = np.array([.19, .34, .53]); im = d + (l - d) * np.clip(g * 1.2 - .12 + tone, 0, 1)[..., None]
    im *= (1 - .62 * K)[..., None]; im *= (1 - .4 * np.clip((wrap(fine, X * 1., Y * 1.7) - .64) * 6, 0, 1))[..., None]
    # the joints: a dark gap, a worn edge that catches the light, and two pegs where a board ends
    edge = np.minimum(v, 1 - v) * H + (field(S, S, 9, 1.8, 3., 1.) - .5) * 4; gap = np.clip(1 - edge / 2.4, 0, 1); worn = np.exp(-((edge - 5.5) / 2.6) ** 2)
    im = im * (1 - .86 * gap)[..., None] + worn[..., None] * np.array([.03, .05, .07])
    for i in range(planks if ends else 0):
        x0 = int(r.integers(0, S)); dx = np.abs((xx - x0 + S / 2) % S - S / 2); m = (n == i); im = np.where((m & (dx < 1.6))[..., None], im * .3, im)
        for q in (-15, 15):
            e = np.hypot((xx - x0 - q + S / 2) % S - S / 2, yy - (i + .5) * H); im = np.where((e < 5)[..., None], im * .66, im); im = np.where(((e >= 5) & (e < 6.2))[..., None], im * .42, im)
    return np.clip(im * (.86 + .28 * field(S, S, 31, 2.8))[..., None], 0, 1)


def grain(S=512):
    """Grey with alpha, to lay over any colour: the fibres, pores and handling of a skin. Even all over, so that it does not show where it repeats."""
    def even(f): b = cv2.blur(np.tile(f, (3, 3)), (S // 4, S // 4))[S:2 * S, S:2 * S]; f = f - b; return f / f.std()
    v = even(field(S, S, 41, 1.7)) * .1 + even(field(S, S, 42, .9)) * .1 + even(field(S, S, 43, .2)) * .06 + even(field(S, S, 44, 1.1, 1., 5.)) * .05; r = np.random.default_rng(6); hair = np.zeros((S, S), np.float32)
    for _ in range(230):
        p = r.integers(0, S, 2); L = 6 + 20 * r.random(); t = r.random() * 6.3; e = p + (np.cos(t) * L, np.sin(t) * L); w = float(.3 + .7 * r.random()); q = np.zeros((S, S), np.float32)
        for ox in (-S, 0, S):
            for oy in (-S, 0, S): cv2.line(q, (int(p[0] + ox), int(p[1] + oy)), (int(e[0] + ox), int(e[1] + oy)), w, 1, cv2.LINE_AA)
        hair = np.maximum(hair, q)
    v -= hair * .13; al = np.clip(np.abs(v) - .02, 0, 1) * .62; g = (v > 0).astype(np.float32); return np.dstack([g * .85 + (1 - g) * .1, g * .95 + (1 - g) * .2, g + (1 - g) * .34, al])


if __name__ == '__main__':
    from PIL import Image
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    o = oak(); Image.fromarray((o[..., ::-1] * 255).astype(np.uint8)).save(f'{out}/oak.webp', quality=68, method=6)
    b = oak(1280, 6, ends=False)[232:408]; Image.fromarray((b[..., ::-1] * 255).astype(np.uint8)).save(f'{out}/beam.webp', quality=70, method=6)
    g = grain(); Image.fromarray((g[..., [2, 1, 0, 3]] * 255).astype(np.uint8), 'RGBA').save(f'{out}/grain.webp', quality=55, method=6, alpha_quality=70)
    print({f: os.path.getsize(f'{out}/{f}') // 1024 for f in ('oak.webp', 'beam.webp', 'grain.webp')}, 'KB')
