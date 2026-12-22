"""Paints a picture over with brush strokes, broad ones first and finer ones where the drawing needs them."""
import cv2, numpy as np
sm = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)
def dabs(L, W, k, rng):
    """A few bristle marks, long axis along x."""
    out = []
    for i in range(k):
        h, w = max(5, int(W * 2 + 3)), max(7, int(L * 2 + 3)); y, x = np.mgrid[-1:1:h * 1j, -1:1:w * 1j]; r = np.abs(x) ** 3.2 + np.abs(y) ** 2.6; a = np.clip((1 - r) * 3, 0, 1)
        n = rng.normal(size=(h, 1)) @ np.ones((1, w)) + .5 * cv2.GaussianBlur(rng.normal(size=(h, w)), (0, 0), 3, sigmaY=.4) * 3; n = cv2.GaussianBlur(n, (0, 0), .6); n = n / (n.std() + 1e-6); a = a * np.clip(.86 + .16 * n - .25 * np.clip(x - .3, 0, 1) * (n + 1), 0, 1); out.append((a.astype(np.float32), (n * np.exp(-r)).astype(np.float32)))
    return out
def flow(g, s):
    gx, gy = cv2.Sobel(sm(g, 1.), cv2.CV_32F, 1, 0), cv2.Sobel(sm(g, 1.), cv2.CV_32F, 0, 1); E, F, G = sm(gx*gx, s), sm(gx*gy, s), sm(gy*gy, s); return np.arctan2(2*F, E-G)/2 + np.pi/2, np.sqrt((E-G)**2+4*F*F)/(E+G+1e-5)
def paint(src, layers=((13, 5.2, .75, .0), (7.5, 2.8, .7, .018), (4.2, 1.5, .62, .02), (2.6, .95, .55, .022)), fine=None, seed=0, relief=.05, angle=None, base=None):
    """src: H,W,C float, first three channels the colours. fine: H,W 0..1, where the drawing must stay sharp."""
    rng = np.random.default_rng(seed); src = src.astype(np.float32); H, W, C = src.shape; cv = sm(src, 9) if base is None else base.copy(); imp = np.zeros((H, W), np.float32); g = cv2.cvtColor(src[..., :3], cv2.COLOR_BGR2GRAY)
    for li, (L, w, den, thr) in enumerate(layers):
        ref = np.dstack([sm(src[..., c], max(.5, w * .42)) for c in range(C)]); ph, co = flow(g, max(2., w * 1.6)); step = w * 2 * den; ys = np.arange(step / 2, H, step); xs = np.arange(step / 2, W, step * 1.25); P = np.stack(np.meshgrid(ys, xs, indexing='ij'), -1).reshape(-1, 2); P += rng.uniform(-.5, .5, P.shape) * step; rng.shuffle(P); D = dabs(L, w, 6, rng); err = sm(np.abs(cv - ref).max(2), w * .7); nz = sm(rng.normal(size=(H, W)).astype(np.float32), 26); nz /= nz.std()
        Y, X = np.clip(P[:, 0].astype(int), 0, H - 1), np.clip(P[:, 1].astype(int), 0, W - 1); ok = err[Y, X] > thr if li else np.ones(len(P), bool)
        if fine is not None and li < 2: ok &= ~((fine[Y, X] > .5) & (li < 1))
        for y, x in zip(Y[ok], X[ok]):
            a0 = ph[y, x]; q = co[y, x]; a = a0 + (1 - q) * nz[y, x] * .9 + rng.normal() * .12; A, B_ = D[rng.integers(6)]; h, ww = A.shape; R = cv2.getRotationMatrix2D((ww / 2, h / 2), -np.degrees(a), 1); S = int(np.hypot(h, ww)) + 1; R[:, 2] += S / 2 - np.array([ww / 2, h / 2]); s = cv2.warpAffine(A, R, (S, S)); b = cv2.warpAffine(B_, R, (S, S)); y0, x0 = y - S // 2, x - S // 2; ya, xa, yb, xb = max(0, y0), max(0, x0), min(H, y0 + S), min(W, x0 + S)
            if yb <= ya or xb <= xa: continue
            s = s[ya - y0:yb - y0, xa - x0:xb - x0, None] * .92; col = ref[y, x].copy(); col[:3] *= 1 + rng.normal() * (.045 if li < 2 else .02); cv[ya:yb, xa:xb] += (col - cv[ya:yb, xa:xb]) * s; t = b[ya - y0:yb - y0, xa - x0:xb - x0]; imp[ya:yb, xa:xb] = imp[ya:yb, xa:xb] * (1 - s[..., 0]) + t * s[..., 0] * min(1.6, w / 2.2)
    if fine is not None: f = fine[..., None]; cv = cv * (1 - f * .72) + src * f * .72; imp *= 1 - .65 * fine
    cv[..., :3] *= (1 + relief * np.clip(sm(imp, .5), -2, 2) * (.35 + .65 * np.clip(g * 1.8, 0, 1)))[..., None]; return np.clip(cv, 0, 1)
