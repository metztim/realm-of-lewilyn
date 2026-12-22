"""Small helpers over Blender's Python module."""
import bpy, numpy as np, math
from mathutils import Vector
def B(v): v = np.asarray(v, float); return np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1)  # MakeHuman axes to Blender axes
def reset(w=512, h=640, spp=48, transparent=True, look='AgX - Medium High Contrast'):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles
    c.samples = spp; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.03
    c.max_bounces = 6; c.diffuse_bounces = 3; c.glossy_bounces = 3; c.transparent_max_bounces = 16; c.caustics_reflective = c.caustics_refractive = False
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100; s.render.film_transparent = transparent
    s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.image_settings.color_depth = '8'; s.render.threads_mode = 'AUTO'
    s.view_settings.view_transform = 'AgX'
    try: s.view_settings.look = look
    except Exception: pass
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; return s
def world(col, k):
    n = bpy.context.scene.world.node_tree.nodes; b = n.get('Background') or n.new('ShaderNodeBackground'); b.inputs[0].default_value = (*col, 1); b.inputs[1].default_value = k
def link(o): bpy.context.scene.collection.objects.link(o); return o
def mesh(name, v, f, mat=None, smooth=True, sub=0, attrs=None):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(x) for x in np.asarray(v, float)], [], [list(map(int, q)) for q in f]); m.update()
    for k, a in (attrs or {}).items():
        a = np.asarray(a, np.float32)
        if a.ndim == 1: at = m.attributes.new(k, 'FLOAT', 'POINT'); at.data.foreach_set('value', a)
        else: at = m.attributes.new(k, 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', a.ravel())
    o = link(bpy.data.objects.new(name, m))
    if mat: m.materials.append(mat)
    if smooth: m.polygons.foreach_set('use_smooth', [True] * len(m.polygons))
    if sub: x = o.modifiers.new('s', 'SUBSURF'); x.levels = x.render_levels = sub
    return o
def light(kind, at, to, power, size=1.0, col=(1, 1, 1), **k):
    l = bpy.data.lights.new('l', kind); l.energy = power; l.color = col
    if kind == 'AREA': l.size = size; l.shape = k.get('shape', 'DISK'); 
    if kind == 'AREA' and 'size_y' in k: l.shape = 'RECTANGLE'; l.size_y = k['size_y']
    if kind == 'SUN': l.angle = size
    if kind in ('POINT', 'SPOT'): l.shadow_soft_size = size
    o = link(bpy.data.objects.new('l', l)); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); return o
def camera(at, to, lens=85, ortho=None):
    c = bpy.data.cameras.new('c'); o = link(bpy.data.objects.new('c', c)); c.lens = lens
    if ortho: c.type = 'ORTHO'; c.ortho_scale = ortho
    o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.camera = o; return o
def render(path): bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True)
class N:
    """Shorthand for building a material's nodes."""
    def __init__(s, name): s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.t.nodes.clear(); s.out = s.t.nodes.new('ShaderNodeOutputMaterial')
    def n(s, kind, props=None, **inp):
        x = s.t.nodes.new('ShaderNode' + kind)
        for k, v in (props or {}).items(): setattr(x, k, v)
        for k, v in inp.items(): s.set(x, k.replace('_', ' '), v)
        return x
    def set(s, x, k, v):
        i = x.inputs[int(k[1:])] if k[0] == '#' else x.inputs[k]
        if hasattr(v, 'links') or isinstance(v, bpy.types.NodeSocket): s.t.links.new(v, i)
        elif isinstance(v, bpy.types.Node): s.t.links.new(v.outputs[0], i)
        elif isinstance(v, (tuple, list)) and len(v) == 3 and i.type == 'RGBA': i.default_value = (*v, 1)
        else: i.default_value = v
    def attr(s, k, vec=False): return s.n('Attribute', {'attribute_name': k}).outputs['Vector' if vec else 'Fac']
    def math(s, op, a, b=0.0, clamp=False): x = s.n('Math', {'operation': op, 'use_clamp': clamp}); s.set(x, '#0', a); s.set(x, '#1', b); return x.outputs[0]
    def mix(s, f, a, b, mode='MIX'):
        x = s.n('Mix', {'data_type': 'RGBA', 'blend_type': mode}); s.set(x, '#0', f); s.set(x, '#6', a); s.set(x, '#7', b); return x.outputs[2]
    def noise(s, scale, detail=4, rough=0.55, vec=None, dist=0.0):
        x = s.n('TexNoise', Scale=scale, Detail=detail, Roughness=rough, Distortion=dist)
        if vec is not None: s.set(x, 'Vector', vec)
        return x.outputs[0]
    def ramp(s, f, stops):
        x = s.n('ValToRGB'); e = x.color_ramp.elements
        while len(e) > 1: e.remove(e[-1])
        e[0].position = stops[0][0]; e[0].color = (*stops[0][1], 1) if len(stops[0][1]) == 3 else stops[0][1]
        for p, c in stops[1:]: q = e.new(p); q.color = (*c, 1) if len(c) == 3 else c
        s.set(x, 'Fac', f); return x.outputs[0]
    def bump(s, h, k=0.3, dist=0.01, normal=None):
        x = s.n('Bump', Height=h, Strength=k, Distance=dist)
        if normal is not None: s.set(x, 'Normal', normal)
        return x.outputs[0]
    def bsdf(s, **k):
        x = s.n('BsdfPrincipled'); 
        for a, v in k.items(): s.set(x, a.replace('_', ' '), v)
        s.t.links.new(x.outputs[0], s.out.inputs[0]); return x
def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]; return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)
