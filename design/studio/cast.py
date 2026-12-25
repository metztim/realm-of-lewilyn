"""Everyone who can be painted: races, callings, and what tells one from another."""
import numpy as np
KINDS = ['crown', 'sword', 'staff', 'sun', 'dagger', 'bow', 'coin', 'hammer', 'quill']
def pick(r, xs): return xs[r.integers(len(xs))]
SHAPES = ['nose/nose-hump-incr', 'nose/nose-hump-decr', 'nose/nose-scale-vert-incr', 'nose/nose-width1-incr', 'nose/nose-width3-incr', 'nose/nose-width3-decr', 'nose/nose-curve-concave', 'nose/nose-curve-convex', 'nose/nose-point-down', 'nose/nose-point-up', 'chin/chin-width-incr', 'chin/chin-width-decr', 'chin/chin-prominent-incr', 'chin/chin-height-incr', 'chin/chin-cleft-incr', 'cheek/~cheek-bones-incr', 'cheek/~cheek-volume-decr', 'cheek/~cheek-volume-incr', 'cheek/~cheek-inner-decr',
          'mouth/mouth-scale-horiz-incr', 'mouth/mouth-scale-horiz-decr', 'mouth/mouth-lowerlip-volume-incr', 'mouth/mouth-angles-up', 'mouth/mouth-angles-down', 'mouth/mouth-upperlip-volume-decr', 'eyebrows/eyebrows-angle-up', 'eyebrows/eyebrows-angle-down', 'eyebrows/eyebrows-trans-down', 'eyes/~eye-scale-decr', 'eyes/~eye-scale-incr', 'eyes/~eye-corner1-up', 'eyes/~eye-corner1-down', 'eyes/~eye-bag-incr', 'eyes/~eye-eyefold-down', 'forehead/forehead-scale-vert-incr', 'forehead/forehead-trans-backward']
HEADS = ['head/head-oval', 'head/head-round', 'head/head-rectangular', 'head/head-square', 'head/head-diamond', 'head/head-triangular', 'head/head-invertedtriangular']
RACE = {
 'marchfolk': dict(skin=[(.6, .37, .27), (.56, .33, .225), (.5, .29, .19), (.62, .4, .3), (.44, .25, .16)], hair=['brown', 'chestnut', 'fair', 'black', 'red', 'ash'], eye=['blue', 'brown', 'hazel', 'grey', 'green'], eth=[dict(caucasian=1), dict(caucasian=.85, asian=.15), dict(caucasian=.8, african=.2)]),
 'durn': dict(skin=[(.58, .32, .22), (.52, .29, .2), (.6, .36, .26)], hair=['red', 'chestnut', 'brown', 'black', 'grey', 'fair'], eye=['grey', 'blue', 'brown'], eth=[dict(caucasian=1)], ruddy=.9, muscle=.8, weight=.72,
     shape={'head/head-scale-horiz-incr': .75, 'head/head-scale-vert-decr': .3, 'nose/nose-scale-horiz-incr': .8, 'nose/nose-volume-incr': .55, 'chin/chin-width-incr': .7, 'neck/neck-scale-horiz-incr': 1., 'neck/neck-scale-vert-decr': .9, 'torso/torso-scale-horiz-incr': .9, 'forehead/forehead-trans-forward': .5, 'eyebrows/eyebrows-trans-down': .5}),
 'sylren': dict(skin=[(.62, .43, .33), (.56, .4, .29), (.48, .32, .22)], hair=['ash', 'white', 'black', 'fair', 'chestnut'], eye=['amber', 'green', 'grey'], eth=[dict(caucasian=.6, asian=.4), dict(caucasian=.45, asian=.55)], muscle=.45, weight=.3, elf=1., ruddy=.25,
     shape={'head/head-scale-horiz-decr': .4, 'head/head-invertedtriangular': .5, 'cheek/~cheek-bones-incr': .9, 'cheek/~cheek-volume-decr': .5, 'eyes/~eye-scale-incr': .5, 'eyes/~eye-corner2-up': .8, 'chin/chin-width-decr': .4, 'nose/nose-scale-horiz-decr': .5, 'neck/neck-scale-vert-incr': .5}),
 'tidekin': dict(skin=[(.24, .125, .075), (.3, .16, .095), (.17, .085, .052), (.36, .2, .12)], hair=['black', 'black', 'brown', 'grey'], eye=['brown', 'hazel', 'amber'], eth=[dict(african=1), dict(african=.6, asian=.4), dict(asian=1), dict(african=.7, caucasian=.3)], ruddy=.3, lipcol=(.7, .5, .48), shape={}),
 'orrok': dict(skin=[(.2, .235, .135), (.23, .24, .17), (.17, .2, .14)], hair=['black'], eye=['amber'], eth=[dict(african=.6, caucasian=.4)], muscle=1., weight=.6, tusk=1., elf=.45, ruddy=.25, lipcol=(.6, .5, .5), sclera=(.55, .47, .28),
     shape={'forehead/forehead-nubian-incr': .8, 'forehead/forehead-trans-backward': .8, 'eyebrows/eyebrows-trans-forward': 1., 'eyebrows/eyebrows-trans-down': 1., 'eyebrows/eyebrows-angle-down': .7, 'nose/nose-scale-horiz-incr': 1., 'nose/nose-width3-incr': 1., 'nose/nose-base-up': .7, 'nose/nose-flaring-incr': .8, 'chin/chin-prognathism-incr': .9, 'chin/chin-width-incr': 1., 'chin/chin-bones-incr': .8, 'mouth/mouth-scale-horiz-incr': .9, 'neck/neck-scale-horiz-incr': 1., 'torso/torso-scale-horiz-incr': .8, 'eyes/~eye-scale-decr': .5, 'cheek/~cheek-bones-incr': .8}),
}
OLD = {'crown': (.22, .5), 'sword': (.12, .42), 'staff': (.35, .8), 'sun': (.25, .7), 'dagger': (.08, .3), 'bow': (.1, .38), 'coin': (.25, .55), 'hammer': (.25, .6), 'quill': (.3, .75)}
RESEED = {}   # a second try for a face that did not come out well
def person(race, kind, male, var):
    key = f'{race}-{kind}-{"mf"[not male]}{var}'; r = np.random.default_rng([sum(map(ord, key)) * 131 + ord(key[0]) * 7 + var * 977 + male * 31, RESEED.get(key, 0)]); R = RACE[race]; lo, hi = OLD[kind]; old = lo + (hi - lo) * r.random(); 
    if not male: old *= .62
    grey = 0. if old < .38 else min(.95, (old - .3) * 2.1) * r.random() ** .4; hair = pick(r, R['hair'])
    if old > .62: hair = pick(r, ['white', 'grey', hair])
    S = dict(kind=kind, var=var * 2 + (not male), seed=int(r.integers(99)), male=.98 if male else .04, old=old, muscle=R.get('muscle', .55) + .15 * r.random() - .1 * (not male), weight=R.get('weight', .48) + .25 * r.random() - .1, eth=pick(r, R['eth']), skin=pick(r, R['skin']), hair=hair, grey=grey, eye=pick(r, R['eye']), ruddy=R.get('ruddy', .5) * (.6 + .7 * r.random()), brow=(.7 + .7 * r.random()) * (1. if male else .62), side=1 if r.random() < .6 else -1,
             yaw=(16 + 12 * r.random()), hyaw=-(12 + 10 * r.random()), hpitch=float(r.uniform(-1, 5)), hroll=float(r.uniform(-4, 4)), part=float(r.uniform(-.3, .3)), wave=float(r.uniform(.05, .45)), curl=float(r.uniform(.02, .12)))
    for k in ('lipcol', 'sclera', 'elf', 'tusk'):
        if k in R: S[k] = R[k]
    sh = dict(R.get('shape', {})); 
    for k in r.choice(SHAPES, 7, replace=False): sh[k] = sh.get(k, 0) + float(r.uniform(.25, .85)) * (.75 if male else .5)
    hd = pick(r, HEADS); sh[hd] = sh.get(hd, 0) + float(r.uniform(.2, .6)); S['shape'] = sh
    if not male: S['breast'] = 1
    if r.random() < .25 and race in ('marchfolk', 'durn'): S['freckles'] = .8
    if male:
        S['style'] = pick(r, ['short', 'swept', 'long', 'crop', 'tied', 'short']); S['recede'] = max(0., (old - .4) * 1.4) * r.random(); S['stubble'] = .3 + .6 * r.random()
        b = r.random(); S['beard'] = None if b < .28 or race == 'sylren' else (pick(r, ['full', 'full', 'goatee', 'jaw']), float(r.uniform(.14, .42)) + (.5 if old > .55 else 0) * r.random())
        if race == 'durn': S['beard'] = ('full', float(r.uniform(.8, 1.7))); S['bcurl'] = .3
        if race == 'orrok': S['beard'] = None if r.random() < .6 else ('goatee', .5); S['style'] = pick(r, ['none', 'tied', 'crop'])
        if race == 'sylren': S['style'] = pick(r, ['long', 'long', 'tied', 'swept']); S['stubble'] = 0; S['recede'] = 0; S['old'] = old * .5
        if race == 'tidekin' and S['eth'].get('african', 0) > .5: S['style'] = pick(r, ['crop', 'none', 'crop'])
    else:
        S['style'] = pick(r, ['braid', 'long', 'bob', 'long', 'braid', 'tied']); S['stubble'] = 0; S['len'] = float(r.uniform(.8, 1.1)); S['lipcol'] = R.get('lipcol', (.8, .34, .32))
        if race == 'sylren': S['style'] = pick(r, ['long', 'long', 'braid']); S['old'] = old * .4
        if race == 'durn': S['style'] = pick(r, ['braid', 'braid', 'tied'])
        if race == 'orrok': S['style'] = pick(r, ['tied', 'crop'])
        if race == 'tidekin' and S['eth'].get('african', 0) > .5: S['style'] = pick(r, ['tied', 'crop'])
    if kind == 'crown' and S['style'] in ('none', 'crop') and race != 'orrok' and r.random() < .7: S['style'] = 'swept'
    S['name'] = key; return S
# People with a part of their own: whoever sits beside the player, and strangers too old or too young for a calling.
OWN = {
 'marchfolk-squire-f0': dict(kid=.5, old=0., hair='chestnut', eye='green', style='bob', freckles=1., skin=(.6, .37, .27), len=.7, wave=.5, hroll=5., hyaw=-15, brow=.9, shape={'nose/nose-point-up': .7, 'mouth/mouth-angles-up': .9, 'eyes/~eye-scale-incr': .4, 'cheek/~cheek-volume-incr': .4}),
 'marchfolk-squire-m0': dict(kid=.5, old=0., hair='fair', eye='blue', style='swept', freckles=.9, skin=(.62, .4, .3), wave=.55, hroll=-4., hyaw=-14, brow=1., shape={'nose/nose-hump-decr': .5, 'mouth/mouth-angles-up': .7, 'ears/~ear-wing-incr': .8, 'eyes/~eye-scale-incr': .35}),
 'marchfolk-bard-m0': dict(old=.36, hair='brown', grey=.25, eye='hazel', style='long', beard=('goatee', .42), stubble=.5, skin=(.56, .33, .225), wave=.5, hroll=5., hpitch=1., brow=1.3, shape={'mouth/mouth-angles-up': 1., 'nose/nose-hump-incr': .6, 'nose/nose-point-down': .4, 'cheek/~cheek-bones-incr': .6}),
 'marchfolk-bard-f0': dict(old=.24, hair='black', eye='brown', style='long', skin=(.44, .25, .16), wave=.6, len=1.1, hroll=-5., hpitch=1., brow=1., shape={'mouth/mouth-angles-up': 1., 'nose/nose-hump-incr': .4, 'cheek/~cheek-bones-incr': .7, 'eyes/~eye-corner2-up': .4}),
 'marchfolk-child-f0': dict(kid=1., old=0., hair='fair', eye='blue', style='braid', skin=(.62, .4, .3), freckles=.5, len=.7, wave=.3, hroll=4., brow=.7, shape={'cheek/~cheek-volume-incr': .5, 'eyes/~eye-scale-incr': .4}),
 'marchfolk-child-m0': dict(kid=1., old=0., hair='brown', eye='brown', style='short', skin=(.56, .33, .225), freckles=.9, wave=.4, hroll=-4., brow=.8, shape={'cheek/~cheek-volume-incr': .4, 'ears/~ear-wing-incr': .7, 'eyes/~eye-scale-incr': .35}),
 'marchfolk-elder-f0': dict(old=.97, hair='white', grey=.95, eye='blue', style='tied', skin=(.6, .37, .27), muscle=.3, weight=.42, wave=.3, hroll=3., hpitch=4., brow=.8, shape={'mouth/mouth-angles-up': .5, 'eyes/~eye-bag-incr': .6, 'nose/nose-point-down': .6}),
 'marchfolk-elder-m0': dict(old=.95, hair='white', grey=.95, eye='grey', style='short', recede=.75, beard=('full', 1.1), stubble=.8, skin=(.56, .33, .225), muscle=.3, weight=.4, wave=.35, hroll=-3., hpitch=4., brow=1.5, shape={'nose/nose-volume-incr': .5, 'eyes/~eye-bag-incr': .8, 'cheek/~cheek-volume-decr': .5}),
}
def own(key):
    race, kind, gv = key.split('-'); male = gv[0] == 'm'; q = OWN[key]; S = person(race, 'quill', male, int(gv[1])); lip = (.8, .34, .32) if not male else None
    for k in ('beard', 'freckles', 'recede', 'stubble', 'lipcol'): S.pop(k, None)
    S.update(dict(kind=kind, name=key, muscle=.5, weight=.48, eth=dict(caucasian=1), grey=0., ruddy=.7, beard=None, stubble=0, recede=0, breast=0 if q.get('kid') else 1 - male)); S.update(q)
    if lip and not q.get('kid') and q['old'] < .6: S['lipcol'] = lip
    return S
def everyone():
    out = []
    for race in ('marchfolk', 'durn', 'sylren', 'tidekin', 'orrok'):
        for var in range(2 if race == 'marchfolk' else 1):
            for k in KINDS:
                for male in (1, 0): out.append((race, k, male, var))
    return out
