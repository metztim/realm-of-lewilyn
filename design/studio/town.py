"""The town's buildings, each rendered alone with its shadow, then painted. town.py OUTDIR SEASON name..."""
import sys, os, time; sys.path.insert(0, '/home/user/studio')
from build import *; import brush, cv2
A = {}
def asset(name, w=150, up=110, dn=70): return lambda f: A.__setitem__(name, (f, w, up, dn)) or f
ROT = [6, -14, 96, 78]
DES = [dict(w=18, d=12, h=9, rh=8.5, roof='tile'), dict(w=16, d=12, h=14.5, rh=8.5, roof='slate', jetty=1.2), dict(w=15, d=11, h=6.5, rh=9, roof='thatch', wall='ochre', win=2), dict(w=20, d=12, h=8, rh=8.5, roof='shingle', chimney=2), dict(w=14, d=12, h=16, rh=9, roof='tile', jetty=1.4, wall='rose', win=2), dict(w=21, d=12, h=6.5, rh=9.5, roof='thatch', win=3), dict(w=16, d=12.5, h=9.5, rh=9, roof='tile', wall='ochre'), dict(w=17, d=12, h=13, rh=8, roof='shingle', jetty=1., wall='plaster')]
for i in range(len(DES)):
    for r in range(4):
        def f(k, M, i=i, r=r):
            k.push((0, 0, 0), Rz(ROT[r])); k.house(**DES[i])
            if i in (3, 6): k.push((-3, 8.5, 0), Rz(90)); k.house(11, 9, DES[i]['h'] * .85, 6.5, DES[i]['roof'], DES[i].get('wall', 'plaster'), chimney=0, door=None, win=1); k.pop()
            if i in (2, 5): k.box('plank', (9 if i == 5 else 6.5, -9, 0), (3, 2, 1.8)); k.cyl('plank', (-8, -8, 0), 1.1, 2.4, 1.0, 14); k.cyl('plank', (-5.4, -8.8, 0), 1.0, 2.2, .9, 14)
            if i in (0, 7): [k.box('hay' if i == 0 else 'plank', (6 + 1.6 * q, -8.4, 1.3 * (q == 1.5)), (1.5, 1.5, 1.3)) for q in (0, 1, 1.5)]
            k.pop()
        A[f'h{i}{r}'] = (f, 90, 62, 36)
@asset('keep', 210, 190, 90)
def _(k, M):
    k.box('stone', (0, 0, 0), (44, 44, 3)); k.box('flag', (0, 0, 3), (42, 42, .3))
    k.box('ashlar', (0, 3, 3), (24, 22, 40)); k.box('stone', (0, 3, 42), (26, 24, 1.5)); k.box('flag', (0, 3, 43.5), (25, 23, .2)); [k.merlons('ashlar', a, b) for a, b in (((-13, -8.6, 43.5), (13, -8.6, 43.5)), ((12.6, -9, 43.5), (12.6, 15, 43.5)), ((-13, 14.6, 43.5), (13, 14.6, 43.5)), ((-12.6, -9, 43.5), (-12.6, 15, 43.5)))]
    k.push((0, 4, 43)); k.house(17, 14, 6, 9, 'slate', 'ashlar', frame=False, chimney=1, door=None, win=2); k.pop()
    for x, y, h, rf in ((-14, 15, 48, 'slate'), (14, 15, 40, 'slate'), (-14, -10, 40, 'slate'), (14, -10, 34, None)): k.tower((x, y, 0), 5.2, h, rf, 15)
    k.push((0, -8, 3)); k.doorway(0, 5, 8, stone=True); [k.window(x, z, 1.7, 3.8) for x, z in ((-5, 16), (5, 16), (0, 27), (-6, 30), (6, 30))]; k.pop(); k.push((12, 3, 3), Rz(90)); [k.window(x, z, 1.7, 3.6) for x, z in ((-4, 14), (5, 20), (0, 30))]; k.pop()
    [k.box('stone', (0, -10.5 - 2 * i, 0), (9 + i, 2.2, 3 - i * .9)) for i in range(3)]
    k.push((0, -17, 0)); k.box('ashlar', (-13, -3, 0), (18, 2.4, 9)); k.merlons('ashlar', (-22, -3.6, 9), (-4, -3.6, 9)); k.box('ashlar', (13, -3, 0), (18, 2.4, 9)); k.merlons('ashlar', (4, -3.6, 9), (22, -3.6, 9)); k.pop(); k.box('ashlar', (21, 1, 0), (2.4, 42, 9)); k.merlons('ashlar', (21.6, -20, 9), (21.6, 22, 9)); k.tower((22, -20, 0), 3.6, 14); k.tower((-22, -20, 0), 3.6, 14); k.tower((-4.5, -20.4, 0), 2.6, 12, 'slate', 6); k.tower((4.5, -20.4, 0), 2.6, 12, 'slate', 6)
    k.flag((14, -10, 36), 11); [k.face('banner', [(x - 1.7, -8.3, 24), (x + 1.7, -8.3, 24), (x + 1.7, -8.3, 13.5), (x, -8.3, 11.6), (x - 1.7, -8.3, 13.5)][::-1]) for x in (-9.2, 9.2)]
@asset('hall', 180, 120, 80)
def _(k, M):
    k.box('stone', (0, 0, 0), (46, 26, 2)); k.push((0, 3, 2)); k.house(36, 17, 11, 13, 'shingle', win=5, chimney=2, over=2); k.pop(); k.push((-2, -8, 2), Rz(90)); k.house(12, 11, 10, 8.5, 'shingle', chimney=0, win=1, door=None, over=1.4); k.pop(); k.push((-2, -14.1, 2)); k.doorway(0, 4, 6.5); k.pop(); k.tower((18, -7, 0), 5, 27, 'slate', 13, windows=((-70, .75), (-20, .6))); k.flag((18, -7, 42), 9)
    [k.face('banner', [(x - 1.3, -5.95, 11), (x + 1.3, -5.95, 11), (x + 1.3, -5.95, 5), (x, -5.95, 3.6), (x - 1.3, -5.95, 5)][::-1]) for x in (-13, 9)]
def fence(k, a, b, h=3.2): 
    a, b = np.array(a, float), np.array(b, float); L = np.linalg.norm(b - a); n = max(1, int(L / 3.4)); [k.box('timber', a + (b - a) * i / n, (.5, .5, h)) for i in range(n + 1)]; [k.beam('timber', a + [0, 0, z], b + [0, 0, z], .32) for z in (h * .45, h * .85)]
@asset('smith', 110, 74, 50)
def _(k, M):
    k.push((0, 4, 0), Rz(4)); c = k.house(19, 12, 8.5, 8, 'slate', 'rubble', frame=False, win=2, chimney=1); k.pop(); k.push((6, -6.5, 0)); [k.box('timber', (x, y, 0), (.8, .8, 6)) for x in (-6, 6) for y in (-4, 3)]; k.roofslope('slate', (-7, -5.4, 5.6), (7, -5.4, 5.6), (7, 4, 8.8), (-7, 4, 8.8), 5); k.box('stone', (3, .6, 0), (4.4, 3.6, 3)); k.box('fire', (3, .3, 3), (2.6, 1.8, .5)); k.box('timber', (-2, -1.4, 0), (1.6, 1.6, 1.8)); k.box('iron', (-2, -1.4, 1.8), (3, 1.1, 1.1)); k.pop(); k.cyl('plank', (-6, -7, 0), 1.3, 2.4, 1.1, 14); k.box('iron', (-9, -6, 0), (2.5, 2, 1.4))
@asset('armour', 110, 74, 50)
def _(k, M):
    k.push((0, 4, 0), Rz(-4)); k.house(20, 12, 9, 8, 'slate', 'stone', frame=False, win=3); k.pop(); k.beam('timber', (-8, -6.5, 3.6), (8, -6.5, 3.6), .4); [k.beam('timber', (x, -6.5, 0), (x, -6.5, 3.8), .5) for x in (-8, 0, 8)]
    for i, x in enumerate((-6, -3, 3, 6)): t = np.radians(np.arange(0, 360, 30)); c = np.array([x, -7.1, 2.6]); k.face(['banner', 'white', 'banner', 'blue'][i], np.stack([c[0] + np.cos(t) * 1.35, 0 * t + c[1] - .2, c[2] + np.sin(t) * 1.35], 1)); k.box('iron', (x, -7.4, 2.3), (.6, .3, .6))
    k.box('plank', (8, -10, 0), (5, 2.4, 2.4)); [k.beam('iron', (6 + i * .9, -9.6, 0), (6.3 + i * .9, -8, 6.5), .22) for i in range(4)]
@asset('craft', 120, 80, 54)
def _(k, M):
    k.push((0, 4, 0), Rz(3)); k.house(24, 13, 8.5, 8.5, 'tile', 'plaster', win=4, chimney=1); k.pop(); k.push((-4, -5.4, 0)); [k.box('timber', (x, -3, 0), (.6, .6, 5.4)) for x in (-6, 6)]; k.roofslope('red', (-7, -4, 5), (7, -4, 5), (7, 2, 7.4), (-7, 2, 7.4), 2, jit=0); k.box('plank', (0, -2, 0), (10, 2, 2.4)); [k.box(m, (x, -2, 2.4), (1.6, 1.3, .8)) for m, x in (('blue', -3.6), ('gold', -1), ('red', 1.6), ('green', 4))]; k.pop(); [k.box('plank', (8 + dx, -7 + dy, z), (2.6, 2.6, 2.4)) for dx, dy, z in ((0, 0, 0), (3, .4, 0), (1.4, .2, 2.4))]; [k.cyl('plank', (12, -4 + i * 2.4, 0), 1.1, 2.5, 1, 14) for i in range(2)]
@asset('labour', 120, 84, 54)
def _(k, M):
    k.push((-4, 6, 0), Rz(5)); k.house(17, 11, 7, 7.5, 'shingle', 'plank', frame=True, win=2, chimney=0); k.pop()
    for j, n in enumerate((4, 3, 2)): [k.beam('timber', (-10 + i * 1.9 + j * .95, -12, 1 + j * 1.7), (-10 + i * 1.9 + j * .95, -1.5, 1 + j * 1.7), 1.7) for i in range(n)]
    [k.box('ashlar', (2 + (i % 3) * 3.4, -9 + (i // 3) * 2.8, 0), (3, 2.3, 2)) for i in range(5)]; k.box('ashlar', (3.6, -8, 2), (3, 2.3, 2)); p = np.array([10, 2, 0]); k.box('timber', p, (3, 3, 1)); k.beam('timber', p, p + [0, 0, 20], 1); k.beam('timber', p + [3, 3, 14], p + [-9, -7, 23], .8); k.beam('timber', p + [0, 0, 8], p + [-4, -3.2, 18], .6); k.beam('iron', p + [-9, -7, 23], p + [-9, -7, 9], .18); k.box('ashlar', p + [-9, -7, 6.8], (3, 2.4, 2.2)); k.beam('timber', (3, 1, 0), (6, -1, 7), .5)
@asset('barracks', 130, 84, 60)
def _(k, M):
    k.push((0, 5, 0)); k.house(32, 13, 9.5, 8.5, 'slate', 'stone', frame=False, win=5, chimney=2); k.pop(); k.tower((-15, -4, 0), 4, 17, None); k.flag((-15, -4, 18), 10); fence(k, (-11, -14, 0), (15, -14, 0)); fence(k, (15, -14, 0), (15, -2, 0))
    for x in (4, 10): k.beam('timber', (x, -9, 0), (x, -9, 6), .7); k.beam('timber', (x - 2, -9, 4.4), (x + 2, -9, 4.4), .6); k.box('hay', (x, -9, 2.4), (1.6, 1.3, 2.8)); k.box('hay', (x, -9, 5.4), (1.2, 1.2, 1.3))
    k.beam('timber', (-6, -3.6, 3.6), (2, -3.6, 3.6), .35); [k.beam('timber', (-5 + i * 1.1, -4, 0), (-5 + i * 1.1, -3.3, 8), .22) for i in range(7)]
def paving(k, r, n=9, mat='flag'):
    rg = np.random.default_rng(4); s = 2 * r / n
    for i in range(n):
        for j in range(n):
            x, y = -r + (i + .5) * s, -r + (j + .5) * s
            if x * x + y * y < r * r * 1.15 * (.9 + .2 * rg.random()): k.box(mat, (x + rg.normal() * .15, y + rg.normal() * .15, 0), (s * (.9 + .06 * rg.random()), s * (.9 + .06 * rg.random()), .28 + .14 * rg.random()), Rz(rg.normal() * 2))
def well(k, c): c = np.array(c, float); k.cyl('stone', c, 2.8, 2.6, 2.7, 24, top='soot'); [k.box('timber', c + [x, 0, 0], (.6, .6, 6.6)) for x in (-2.4, 2.4)]; k.roofslope('shingle', c + [-3.4, -2.6, 6.2], c + [3.4, -2.6, 6.2], c + [3.4, 0, 8.6], c + [-3.4, 0, 8.6], 3); k.roofslope('shingle', c + [3.4, 2.6, 6.2], c + [-3.4, 2.6, 6.2], c + [-3.4, 0, 8.6], c + [3.4, 0, 8.6], 3); k.beam('timber', c + [-2.4, 0, 4.8], c + [2.4, 0, 4.8], .5)
@asset('market', 170, 90, 90)
def _(k, M):
    paving(k, 27, 11); well(k, (0, 1, 0)); r = np.random.default_rng(3)
    for i, (x, y, a, m) in enumerate(((-15, 9, 6, 'red'), (3, 17, -8, 'gold'), (17, 3, 84, 'blue'), (-10, -14, -6, 'green'), (10, -13, 10, 'red'), (-21, -4, 80, 'white'))):
        k.push((x, y, 0), Rz(a)); [k.box('timber', (sx * 4.6, sy * 2.6, 0), (.5, .5, 6.4 if sy > 0 else 5.2)) for sx in (-1, 1) for sy in (-1, 1)]; n = 6
        for q in range(n): u0, u1 = -5.4 + 10.8 * q / n, -5.4 + 10.8 * (q + 1) / n; mm = m if q % 2 == 0 else 'canvas'; k.face(mm, [(u0, -3.8, 5), (u1, -3.8, 5), (u1, 3.2, 7.2), (u0, 3.2, 7.2)]); k.face(mm, [(u0, -3.8, 4.1), (u1, -3.8, 4.1), (u1, -3.8, 5), (u0, -3.8, 5)])
        k.box('plank', (0, -1.6, 0), (9, 2.4, 2.4)); [k.box(['hay', 'green', 'red', 'plank', 'gold', 'white'][r.integers(6)], (-3.6 + q * 1.8, -1.8, 2.4), (1.4, 1.5, .7 + .5 * r.random())) for q in range(5)]; k.pop()
    [k.cyl('plank', (x, y, .3), 1.1, 2.3, 1, 12) for x, y in ((-6, 6), (-4, 7.6), (12, 9.5))]; [k.box('plank', (x, y, .3), (2.4, 2.2, 2)) for x, y in ((20, -8), (18, -10.6), (-17, -14))]
@asset('square', 170, 90, 90)
def _(k, M): paving(k, 24, 9, 'soil'); well(k, (0, 1, 0)); plant(tree_mesh('elm', 5, M, 26), -13, 9); k.box('plank', (10, 9, 0), (6, 1.6, 1.6)); k.box('plank', (-6, -12, 0), (6, 1.6, 1.6))
@asset('guild-shrine', 120, 120, 54)
def _(k, M):
    k.box('flag', (0, 0, 0), (26, 24, 1)); k.push((0, 4, 1)); k.house(19, 11, 10, 9, 'tile', 'white', frame=False, win=3, chimney=0, door=None); k.pop(); k.cyl('white', (-3, -5, 1), 6.5, 13, 6.3, 40); k.cyl('stone', (-3, -5, 13), 7, 1.2, 7, 40)
    for i in range(9): a0, a1 = i / 9 * math.pi / 2, (i + 1) / 9 * math.pi / 2; k.cyl('gold', (-3, -5, 14.2 + 7.2 * math.sin(a0)), 6.6 * math.cos(a0), 7.2 * (math.sin(a1) - math.sin(a0)), max(.02, 6.6 * math.cos(a1)), 40, cap=False)
    k.cyl('gold', (-3, -5, 21), .5, 4, .3, 10); [k.beam('gold', (-3, -5, 26.6), (-3 + math.cos(a) * 2.6, -5 - math.cos(a) * 0 , 26.6 + math.sin(a) * 2.6), .42) for a in np.arange(8) * math.pi / 4]; k.push((-3, -11.4, 1)); k.doorway(0, 3.4, 6, stone=True); k.pop(); [(k.push(np.array([-3, -5, 1]) + Rz(a) @ np.array([6.5, 0, 0]), Rz(a + 90)), k.window(0, 5, 1.4, 4), k.pop()) for a in (-40, -140, 5)]
@asset('guild-lodge', 120, 150, 54)
def _(k, M):
    k.push((5, 5, 0), Rz(-6)); k.house(15, 11, 8.5, 8, 'violet', 'plaster', win=2, chimney=1); k.pop(); k.tower((-4, -3, 0), 5.6, 34, 'violet', 17, windows=((-60, .3), (-100, .55), (-30, .78), (-80, .8))); k.tower((3.4, -5.4, 0), 2.7, 21, 'violet', 9); k.cyl('gold', (-4, -3, 53.6), .2, 3, .1, 8); v, f = blob(1.5, 2, 0); [k.face('blue', v[q] + [-4, -3, 58]) for q in f]
@asset('guild-hall', 120, 100, 54)
def _(k, M):
    k.push((0, 4, 0)); k.house(24, 14, 12, 9, 'slate', 'stone', frame=False, win=3, chimney=1); k.pop(); [k.tower((x, -5, 0), 3.4, 19, None) for x in (-12, 12)]; [k.face('red', [(x - 1.5, -3.4, 11), (x + 1.5, -3.4, 11), (x + 1.5, -3.4, 4.4), (x, -3.4, 3), (x - 1.5, -3.4, 4.4)][::-1]) for x in (-5, 5)]; k.beam('timber', (-3, -11, 0), (-3, -11, 5.6), .6); k.box('hay', (-3, -11, 2), (1.6, 1.3, 3))
@asset('guild-rangers', 120, 100, 54)
def _(k, M):
    k.push((2, 4, 0), Rz(-5)); k.house(20, 12, 7.5, 10, 'thatch', 'plank', win=2, chimney=1, over=2.2); k.pop(); plant(tree_mesh('pine', 3, M, 34), -11, 6); plant(tree_mesh('oak', 4, M, 26), -10, -6); [(k.cyl('hay', (8, -9 - i * 0, 1 + i * 0), .1, .1)) for i in range(1)]; t = np.radians(np.arange(0, 360, 24)); [k.face(m, np.stack([5 + np.cos(t) * r, 0 * t - 9 - .1 * q, 3.4 + np.sin(t) * r], 1)) for q, (m, r) in enumerate((('hay', 2.2), ('red', 1.5), ('white', .8)))]; k.beam('timber', (3.6, -8.4, 0), (5, -8.7, 5.6), .4); k.beam('timber', (6.4, -8.4, 0), (5, -8.7, 5.6), .4)
@asset('guild-den', 110, 90, 50)
def _(k, M):
    k.push((0, 2, 0), Rz(-9) @ Ry(2.4)); k.house(13, 11, 15, 9, 'violet', 'plank', jetty=1.8, win=2, chimney=1); k.pop(); k.push((9, 4, 0), Rz(8)); k.house(10, 9, 7, 6.5, 'shingle', 'plank', win=1, chimney=0, door=None); k.pop(); k.cyl('plank', (-8, -7, 0), 1.2, 2.5, 1.1, 14); k.box('plank', (8, -7, 0), (3, 2, 2)); k.beam('timber', (-3.4, -5.4, 9.6), (-3.4, -9, 9.6), .4); k.box('red', (-3.4, -8.4, 6.8), (.3, 2.4, 2.4))
@asset('guild-counting', 110, 104, 50)
def _(k, M):
    k.push((0, 3, 0)); k.box('ashlar', (0, 0, 0), (19, 14, 9)); k.push((0, 0, 9)); k.house(18, 13, 9, 11, 'tile', 'ochre', win=4, door=None, chimney=2); k.pop(); k.push((0, -7, 0)); k.doorway(0, 3.4, 6, stone=True); [k.window(x, 3.2, 1.8, 3.4) for x in (-6, 6)]; k.pop(); k.pop(); [k.box('gold', (x, -4.4, 8.6), (.9, .9, 1.5)) for x in (-9, 9)]; k.beam('iron', (4.6, -4.2, 12), (4.6, -7.4, 12), .3); t = np.radians(np.arange(0, 360, 24)); k.face('gold', np.stack([0 * t + 4.6, -6.6 + np.cos(t) * 1.5, 10 + np.sin(t) * 1.5], 1))
@asset('guild-college', 130, 104, 56)
def _(k, M):
    k.push((-2, 7, 0)); k.house(26, 10, 9.5, 8, 'slate', 'ashlar', frame=False, win=5, door=None, chimney=1); k.pop(); k.push((11, -2, 0), Rz(90)); k.house(16, 9, 9.5, 7.5, 'slate', 'ashlar', frame=False, win=3, chimney=0, door=None); k.pop(); k.tower((10.5, 7, 0), 4.6, 23, None, windows=((-70, .7), (-20, .7)))
    for i in range(8): a0, a1 = i / 8 * math.pi / 2, (i + 1) / 8 * math.pi / 2; k.cyl('copper', (10.5, 7, 24 + 6.4 * math.sin(a0)), 5 * math.cos(a0), 6.4 * (math.sin(a1) - math.sin(a0)), max(.02, 5 * math.cos(a1)), 36, cap=False)
    [k.cyl('white', (-13 + i * 3.8, -3 + 3, 0), .5, 5, .45, 10) for i in range(6)]; k.roofslope('slate', (-15, -1.2, 5), (7, -1.2, 5), (7, 3, 7), (-15, 3, 7), 3); plant(tree_mesh('oak', 8, M, 15), -6, -8); k.box('stone', (-6, -8, 0), (5, 5, .8))
@asset('plot', 100, 40, 40)
def _(k, M): k.box('soil', (0, 0, 0), (20, 18, .3)); [k.box('timber', (x, y, 0), (.7, .7, 3.4)) for x in (-10, 10) for y in (-9, 9)]; [k.beam('canvas', a, b, .14) for a, b in (((-10, -9, 2.8), (10, -9, 2.8)), ((10, -9, 2.8), (10, 9, 2.8)), ((10, 9, 2.8), (-10, 9, 2.8)), ((-10, 9, 2.8), (-10, -9, 2.8)))]; [k.box('ashlar', (-3 + i * 3.4, 2, .3), (3, 2.2, 1.8)) for i in range(3)]
def scaff(k, w, d, h):
    xs = np.linspace(-w / 2, w / 2, 4); [k.beam('timber', (x, -d / 2, 0), (x, -d / 2, h), .5) for x in xs]; [k.beam('timber', (w / 2, y, 0), (w / 2, y, h), .5) for y in (0, d / 2)]
    for z in np.arange(5, h, 5.): k.beam('timber', (-w / 2 - 1, -d / 2, z), (w / 2 + 1, -d / 2, z), .42); k.beam('timber', (w / 2, -d / 2 - 1, z), (w / 2, d / 2, z), .42); k.box('plank', (0, -d / 2 + .9, z), (w, 1.8, .3))
    k.beam('timber', (-w / 2, -d / 2, 0), (w / 2, -d / 2, h * .8), .35)
@asset('site', 100, 70, 44)
def _(k, M): k.box('soil', (0, 0, 0), (21, 19, .3)); k.box('ashlar', (0, 1, 0), (15, 12, 7)); k.box('soot', (0, 1, 6.9), (12.6, 9.6, .3)); k.box('ashlar', (-5, 5, 7), (5, 3, 4)); scaff(k, 17, 15, 15); [k.box('ashlar', (-7 + i * 3.3, -11.4, 0), (3, 2.2, 1.8)) for i in range(3)]
@asset('scaffold', 100, 70, 44)
def _(k, M): scaff(k, 24, 4, 20); [k.box('ashlar', (-7 + i * 3.3, -7, 0), (3, 2.2, 1.8)) for i in range(3)]
@asset('rubble', 110, 60, 50)
def _(k, M):
    r = np.random.default_rng(6)
    for i in range(46): a, q = r.random() * 6.28, r.random() ** .7; z = 7 * (1 - q) ** 1.4 * r.random(); s = 1.2 + 2.4 * r.random(); k.box('ashlar' if r.random() < .8 else 'soot', (math.cos(a) * q * 15, math.sin(a) * q * 10, z), (s * 1.3, s, s * .8), Rz(r.random() * 90) @ Rx(r.normal() * 20) @ Ry(r.normal() * 20))
for nm, kd, h in (('oak', 'oak', 17), ('elm', 'elm', 15), ('pine', 'pine', 19), ('bush', 'bush', 6)): A['tree-' + nm] = (lambda k, M, kd=kd, h=h: plant(tree_mesh(kd, 9, M, h), 0, 0) and None, 50, 44, 20)
@asset('garden', 60, 24, 26)
def _(k, M):
    k.box('soil', (0, 0, 0), (13, 10, .25)); r = np.random.default_rng(2); fence(k, (-7, -5.6, 0), (7, -5.6, 0), 2.2); fence(k, (7, -5.6, 0), (7, 5.6, 0), 2.2)
    for j in range(4):
        for i in range(9): v, f = blob(.62 + .3 * r.random(), 1, .3, 2, i + j * 9); [k.face('leaf' if j % 2 else 'leaf2', v[q] + [-5.6 + i * 1.4, -3.6 + j * 2.4, .5]) for q in f]
@asset('stack', 60, 30, 26)
def _(k, M): k.cyl('hay', (0, 0, 0), 3.4, 3, 3.1, 18); k.cyl('hay', (0, 0, 3), 3.3, 3.6, .2, 18); k.box('plank', (7, -2, 0), (4, 2.4, 2)); k.cyl('plank', (8, 3, 0), 1.2, 2.4, 1.1, 12)
# ---- the wall
RING = 130
def ring(level, front):
    def f(k, M):
        r = np.random.default_rng(level); n = 12; V = [np.array([math.cos(a), math.sin(a), 0]) * RING for a in np.radians(-90 + 15 + 30 * np.arange(n))]; H = [3.4, 9, 11, 13.5, 16, 19][level]; deep = lambda p: p[0] - p[1] > 0
        for i in range(n):
            a, b = V[i - 1], V[i]; m = (a + b) / 2; gate = i == 0; ang = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])); L = np.linalg.norm(b - a); d = (b - a) / L
            if deep(m) != front: continue
            segs = [(a, b)] if not gate else [(a, m - d * 9), (m + d * 9, b)]
            for p, q in segs:
                c, l = (p + q) / 2, np.linalg.norm(q - p)
                if level == 0: fence(k, p, q, 4.4); continue
                if level == 1:
                    nn = int(l / 1.7)
                    for j in range(nn): x = p + d * (j + .5) * l / nn; hh = H * (.93 + .12 * r.random()); k.cyl('plank' if r.random() < .5 else 'timber', x, .95, hh, .9, 7, cap=False); k.cyl('hay', x + [0, 0, hh], .9, 1.6, .02, 7, cap=False)
                    k.beam('timber', p + [0, 0, H * .62], q + [0, 0, H * .62], .7); continue
                k.box('ashlar', c, (l + 1, 5.4, H), Rz(ang), taper=.04); nrm_ = np.array([d[1], -d[0], 0]); k.box('stone', c, (l + 1.2, 6.6, 1.8), Rz(ang)); k.box('flag', c + [0, 0, H], (l + .8, 4.6, .3), Rz(ang)); o = nrm_ * 2.3; k.box('stone', c + o * 1.05 + [0, 0, H - .6], (l + .8, .9, .8), Rz(ang)); k.merlons('ashlar', p + o + [0, 0, H], q + o + [0, 0, H], 2.6, 2.7, 1.2, 2.1)
                for u in np.linspace(.2, .8, 4): w = p + (q - p) * u + nrm_ * 2.7; k.box('soot', w + [0, 0, H * .5], (.5, .4, 2.4), Rz(ang))
            if gate:
                if level == 0: [k.box('timber', m + d * s * 9, (1.1, 1.1, 7)) for s in (-1, 1)]; k.beam('timber', m - d * 10 + [0, 0, 7], m + d * 10 + [0, 0, 7], 1.)
                elif level == 1: [k.box('plank', m + d * s * 7, (5, 6, H + 5)) for s in (-1, 1)]; k.box('timber', m + [0, 0, H], (11, 5.5, 1)); k.push(m + [0, 0, H + 4], None); k.house(20, 8, 2, 6, 'thatch', 'plank', door=None, win=0, chimney=0, base='timber', gablewin=False); k.pop(); k.box('soot', m + [0, 0, 0], (9.2, 2, H)); k.flag(m + [-9, 0, H + 6], 11); k.flag(m + [9, 0, H + 6], 11)
                else:
                    k.box('ashlar', m, (13, 9, H + 4)); k.box('stone', m + [0, 0, H + 3.4], (14, 10, 1)); k.merlons('ashlar', m + [-6.5, -4.4, H + 4.4], m + [6.5, -4.4, H + 4.4]); w, h = 7.6, min(H - 2, 11); P = [(-w/2, 0), (w/2, 0), (w/2, h - w/2)] + [(math.cos(t) * w/2, h - w/2 + math.sin(t) * w/2) for t in np.linspace(.2, math.pi - .2, 9)] + [(-w/2, h - w/2)]; k.face('soot', [m + [x, -4.62, z] for x, z in P]); [k.beam('timber', m + [x, -4.75, 0], m + [x, -4.75, h - 1.6], .5) for x in (-2.6, -1.3, 0, 1.3, 2.6)]; [k.beam('timber', m + [-3.6, -4.8, z], m + [3.6, -4.8, z], .4) for z in np.arange(1.6, h - 2, 2)]
                    [k.tower(m + [s * 9.6, -2, 0], 4.7, H + 9, 'slate' if level >= 4 else None, 10) for s in (-1, 1)]; [k.flag(m + [s * 9.6, -2, H + (22 if level >= 4 else 11)], 9) for s in (-1, 1)]; [k.face('banner', [m + [s * 9.6 - 1.5, -6.9, H + 5], m + [s * 9.6 - 1.5, -6.9, H - 3], m + [s * 9.6, -6.9, H - 4.6], m + [s * 9.6 + 1.5, -6.9, H - 3], m + [s * 9.6 + 1.5, -6.9, H + 5]]) for s in (-1, 1)]
        for i, v in enumerate(V):
            if deep(v) != front or level < 2 or i in (0, n - 1): continue
            big = i % 2 == 0
            if level == 2 and not big: continue
            k.tower(v, 6.4 if big else 5.2, H + (9 if big else 6), 'slate' if level == 5 and big else None, 13)
            if level >= 3 and big and level < 5: k.flag(v + [0, 0, H + 10], 8)
    return f
for lv in range(6): A[f'ring{lv}b'] = (ring(lv, False), 640, 330, 40, 0); A[f'ring{lv}f'] = (ring(lv, True), 640, 60, 290, 0)
# ---- folk, one step tall as the game draws them
def folk(k, tunic, spear=False, hat=None, tool=None):
    k.cyl('timber', (-.7, 0, 0), .5, 3.2, .5, 8); k.cyl('timber', (.7, 0, 0), .5, 3.2, .5, 8); k.cyl(tunic, (0, 0, 2.6), 1.75, 4., 1.25, 14); [k.beam(tunic, (s * 1.3, 0, 6.2), (s * 2.0, -.9, 3.6), .75) for s in (-1, 1)]; v, f = blob(1.12, 2, 0); [k.face('skin', v[q] + [0, 0, 7.9]) for q in f]; k.cyl(hat or 'timber', (0, .1, 8.2), 1.22, .9, .7, 12)
    if spear: k.beam('timber', (2.2, -1, 0), (2.2, -1, 12.5), .28); k.beam('iron', (2.2, -1, 12.5), (2.2, -1, 14.2), .5); t = np.radians(np.arange(0, 360, 40)); k.face('banner', np.stack([-1.9 + np.cos(t) * 1.4, 0 * t - 1.5, 4.8 + np.sin(t) * 1.6], 1)); k.cyl('iron', (0, 0, 8.3), 1.3, 1.1, .5, 12)
    if tool: k.beam('timber', (2, -1, 2), (2.6, -1.6, 8.6), .28); k.box('iron', (2.6, -1.6, 8.2), (1.9, .5, .6))
for i, (t, h, tl) in enumerate((('red', 'hay', 0), ('blue', None, 1), ('green', 'hay', 1), ('canvas', 'timber', 0), ('ochre', None, 1), ('white', 'red', 0))): A[f'folk{i}'] = (lambda k, M, t=t, h=h, tl=tl: folk(k, t, False, h, tl), 24, 22, 8)
A['guard'] = (lambda k, M: folk(k, 'banner', True), 24, 24, 8)
@asset('cow', 26, 18, 10)
def _(k, M): k.box('white', (0, 0, 2.4), (6, 2.6, 2.9)); k.box('timber', (.9, -.1, 2.6), (2.4, 2.7, 2.8)); [k.box('timber', (x, y, 0), (.6, .6, 2.6)) for x in (-2.4, 2.4) for y in (-.8, .8)]; k.box('timber', (3.8, 0, 3.8), (2, 1.5, 1.8)); k.beam('hay', (3.8, -1.2, 5.6), (3.8, 1.2, 5.6), .3)
@asset('horse', 26, 22, 10)
def _(k, M): k.box('plank', (0, 0, 3.6), (6, 2.2, 2.7)); [k.box('plank', (x, y, 0), (.6, .6, 3.8)) for x in (-2.5, 2.5) for y in (-.7, .7)]; k.beam('plank', (2.7, 0, 5.4), (4.4, 0, 8.8), 1.3); k.beam('plank', (4.2, 0, 8.8), (6, 0, 7.8), 1.); k.beam('timber', (2.2, 0, 6.6), (4.0, 0, 9.6), .5); k.beam('timber', (-3, 0, 6), (-3.9, 0, 2.6), .6)

PPU = 3.; FINE = None
def go(out, season, names):
    os.makedirs(out, exist_ok=True); snow = 1. if season == 'winter' else 0.
    for nm in names:
        if os.path.exists(f'{out}/{nm}.png') and not os.environ.get('AGAIN'): continue
        t0 = time.time(); q = A[nm]; f, w, up, dn = q[:4]; W, H = int((w * 1.9 + 20 if w < 600 else w * 1.12) * PPU / 1.5), int((up + dn) * PPU / 1.5); cx = int(w * PPU / 1.5 / 2 + 10); s = reset(W, H, int(os.environ.get('SPP', 24))); s.cycles.adaptive_threshold = .04; s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('THREADS', 2)); M = mats(snow); m = N('skin'); m.bsdf(Base_Color=(.6, .36, .25)); M['skin'] = m.m; k = Kit(abs(hash(nm)) % 999 if 0 else sum(map(ord, nm))); f(k, M); k.finish(M); catcher(); sun(snow); isocam(cx, up * PPU / 1.5, W, H, PPU); tmp = f'/tmp/town-{season}-{nm}'; render(tmp + '.png')
        # which parts carry the house's colour, and which shine at night
        for x in bpy.data.materials:
            col = {'banner': (0, 0, 1), 'pane': (0, 1, 0), 'fire': (0, 1, 0)}.get(x.name.split('.')[0], (0, 0, 0)); nt = x.node_tree; [nt.nodes.remove(n) for n in list(nt.nodes)]; o = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*col, 1); nt.links.new(e.outputs[0], o.inputs[0])
        bpy.data.objects.remove(bpy.data.objects['ground']); s.view_settings.view_transform = 'Raw'; s.view_settings.look = 'None'; s.cycles.samples = 8; s.cycles.use_denoising = False; s.cycles.max_bounces = 0; render(tmp + '-m.png')
        im = cv2.imread(tmp + '.png', -1).astype(np.float32) / 255; mk = cv2.imread(tmp + '-m.png', -1).astype(np.float32) / 255; mk = mk[..., :3] * mk[..., 3:]; solid = cv2.imread(tmp + '-m.png', -1)[..., 3].astype(np.float32) / 255
        # the shadow is a glaze of dusk over the ground, not a hole in it
        ob = solid[..., None]; a = np.maximum(ob, im[..., 3:] * .6); rgb = im[..., :3] * ob + np.array([.13, .07, .09], np.float32) * (1 - ob); sm = brush.sm; fl = rgb * ob; o_, w_ = np.zeros_like(rgb), np.zeros_like(a)
        for sg in (1., 3, 8): b, c = sm(fl, sg), sm(ob[..., 0], sg)[..., None]; g = (w_ < .5) & (c > .03); o_ = np.where(g, b / np.maximum(c, 1e-4), o_); w_ = np.where(g, 1, w_)
        g = rgb * ob + o_ * (1 - ob); g = np.clip(g + (g - sm(g, 6)) * .22 * ob, 0, 1); src = np.dstack([g, a, ob, mk]).astype(np.float32); P = brush.paint(src, FINE or ((6, 2.5, .7, 0), (3.6, 1.35, .62, .02), (2.2, .8, .55, .025))[:2 if w > 600 else 3], None, len(nm), relief=.045, base=src); keep = .45; al = np.clip((P[..., 3:4] * (1 - keep) + a * keep - .03) / .95, 0, 1); ob = np.clip(P[..., 4:5] * (1 - keep) + ob * keep, 0, 1); rgb = P[..., :3] * (1 - keep) + g * keep
        rgb = rgb * ob + np.array([.13, .07, .09], np.float32) * (1 - ob); ys, xs = np.where(al[..., 0] > .02); y0, y1, x0, x1 = max(0, ys.min() - 2), ys.max() + 3, max(0, xs.min() - 2), xs.max() + 3; cv2.imwrite(f'{out}/{nm}.png', (np.dstack([np.clip(rgb, 0, 1), al])[y0:y1, x0:x1] * 255).astype(np.uint8)); cv2.imwrite(f'{out}/{nm}-m.png', (np.clip(P[..., 5:8], 0, 1)[y0:y1, x0:x1] * 255).astype(np.uint8)); open(f'{out}/{nm}.txt', 'w').write(f'{cx - x0} {up * PPU / 1.5 - y0}'); print('OK', season, nm, round(time.time() - t0, 1), flush=True)
if __name__ == '__main__': go(sys.argv[1], sys.argv[2], sys.argv[3:] if sys.argv[3] != 'all' else list(A))
