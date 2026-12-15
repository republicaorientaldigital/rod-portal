# =====================================================================
# R.O.D. · Generador del avatar 3D (Blender 4.x, sin interfaz)
#
#   blender -b -P avatar/build/build_avatar.py -- avatar/rod-avatar.glb
#
# Crea desde cero (sin recursos de terceros) un humanoide estilizado con:
#   - esqueleto (rig) de 21 huesos,
#   - cuerpo con pesos de piel suaves (skinning),
#   - ropa que comparte el mismo esqueleto (se genera desde el cuerpo,
#     desplazada sobre la piel, así acompaña cada movimiento sin atravesarlo),
#   - pelo, caras, sombreros y accesorios atados a huesos,
#   - animaciones originales: idle, caminar, saludar, bailar, saltar y poses.
# Los colores se aplican en la web según el rol del material
# (skin, hair, primary, secondary, metal, glow, ...).
# Licencia: diseño propio de ROD.
# =====================================================================
import bpy, bmesh, math, sys
from mathutils import Vector, Quaternion, Matrix

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'rod-avatar.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
COL = scene.collection

# ---------------------------------------------------------------- materiales
def material(name, rgb, rough=0.7, metal=0.0, emit=None, alpha=1.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = 1.0
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        m.blend_method = 'BLEND' if hasattr(m, 'blend_method') else None
    return m

M = {
    'skin': material('skin', (0.85, 0.62, 0.48), 0.55),
    'hair': material('hair', (0.12, 0.07, 0.04), 0.6),
    'primary': material('primary', (0.18, 0.36, 0.62), 0.8),
    'secondary': material('secondary', (0.9, 0.9, 0.9), 0.75),
    'white': material('white', (0.95, 0.95, 0.95), 0.7),
    'dark': material('dark', (0.12, 0.1, 0.07), 0.7),
    'metal': material('metal', (0.83, 0.68, 0.22), 0.28, 1.0),
    'glow': material('glow', (0.0, 0.9, 1.0), 0.4, 0.0, (0.0, 0.9, 1.0)),
    'glass': material('glass', (0.6, 0.85, 1.0), 0.05, 0.0, None, 0.25),
    'eye_white': material('eye_white', (0.97, 0.97, 0.97), 0.3),
    'eye_dark': material('eye_dark', (0.06, 0.05, 0.08), 0.2),
    'mouth': material('mouth', (0.45, 0.16, 0.16), 0.5),
    'tongue': material('tongue', (0.9, 0.45, 0.45), 0.5),
    'sole': material('sole', (0.92, 0.92, 0.92), 0.8),
    'flag': material('flag', (0.06, 0.14, 0.26), 0.8),
    'ball': material('ball', (0.95, 0.95, 0.95), 0.5),
}

def link(obj):
    COL.objects.link(obj)
    return obj

def new_obj(name, me):
    return link(bpy.data.objects.new(name, me))

def set_mat(obj, role):
    obj.data.materials.clear()
    obj.data.materials.append(M[role])

def apply_mods(obj):
    with bpy.context.temp_override(object=obj, active_object=obj, selected_objects=[obj]):
        for mod in list(obj.modifiers):
            if mod.type != 'ARMATURE':
                bpy.ops.object.modifier_apply(modifier=mod.name)

def smooth(obj):
    for p in obj.data.polygons:
        p.use_smooth = True

def join(objs, name):
    objs = [o for o in objs if o]
    base = objs[0]
    with bpy.context.temp_override(active_object=base, selected_editable_objects=objs, selected_objects=objs):
        bpy.ops.object.join()
    base.name = name
    base.data.name = name
    return base

# ---------------------------------------------------------------- primitivas
def prim(kind, name, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), role='primary', **kw):
    bm = bmesh.new()
    if kind == 'sphere':
        bmesh.ops.create_uvsphere(bm, u_segments=kw.get('u', 18), v_segments=kw.get('v', 12), radius=kw.get('r', 1))
    elif kind == 'cyl':
        bmesh.ops.create_cone(bm, cap_ends=kw.get('caps', True), segments=kw.get('seg', 20),
                              radius1=kw.get('r1', 1), radius2=kw.get('r2', 1), depth=kw.get('d', 1))
    elif kind == 'cube':
        bmesh.ops.create_cube(bm, size=1)
    elif kind == 'torus':
        R, r, seg, mseg, arc = kw.get('R', 1), kw.get('rr', 0.1), kw.get('seg', 28), kw.get('mseg', 8), kw.get('arc', 2 * math.pi)
        verts = []
        closed = arc >= 2 * math.pi - 1e-4
        n = seg if closed else seg + 1
        for i in range(n):
            a = arc * i / seg
            ring = []
            for j in range(mseg):
                b = 2 * math.pi * j / mseg
                ring.append(bm.verts.new(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b))))
            verts.append(ring)
        for i in range(n if closed else n - 1):
            r1, r2 = verts[i], verts[(i + 1) % n]
            for j in range(mseg):
                bm.faces.new((r1[j], r1[(j + 1) % mseg], r2[(j + 1) % mseg], r2[j]))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = new_obj(name, me)
    o.location, o.scale, o.rotation_euler = loc, scale, rot
    set_mat(o, role)
    smooth(o)
    return o

def bake(o):
    """Aplica transformación para que la malla quede en coordenadas reales."""
    M = Matrix.LocRotScale(Vector(o.location), o.rotation_euler.to_quaternion(), Vector(o.scale))
    o.data.transform(M)
    o.location, o.rotation_euler, o.scale = (0, 0, 0), (0, 0, 0), (1, 1, 1)
    return o

def keep_verts(o, fn):
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not fn(o.matrix_world @ v.co)], context='VERTS')
    bm.to_mesh(o.data); bm.free()
    return o

def solidify(o, t=0.008, off=1):
    m = o.modifiers.new('sol', 'SOLIDIFY'); m.thickness = t; m.offset = off
    apply_mods(o)
    return o

# ---------------------------------------------------------------- esqueleto
arm_data = bpy.data.armatures.new('ROD_Rig')
RIG = new_obj('ROD_Rig', arm_data)
bpy.context.view_layer.objects.active = RIG
bpy.ops.object.mode_set(mode='EDIT')
BONES = {}
def bone(name, h, t, parent=None, connect=False):
    b = arm_data.edit_bones.new(name)
    b.head, b.tail = Vector(h), Vector(t)
    if parent:
        b.parent = arm_data.edit_bones[parent]
        b.use_connect = connect
    BONES[name] = (Vector(h), Vector(t))
bone('hips', (0, 0, 0.95), (0, 0, 1.08))
bone('spine', (0, 0, 1.08), (0, 0, 1.22), 'hips', True)
bone('chest', (0, 0, 1.22), (0, 0, 1.40), 'spine', True)
bone('neck', (0, 0, 1.40), (0, 0, 1.50), 'chest', True)
bone('head', (0, 0, 1.50), (0, 0, 1.80), 'neck', True)
for s, n in ((1, 'L'), (-1, 'R')):
    bone(f'shoulder.{n}', (0.03 * s, 0, 1.37), (0.17 * s, 0, 1.38), 'chest')
    bone(f'upper_arm.{n}', (0.17 * s, 0, 1.38), (0.35 * s, 0, 1.165), f'shoulder.{n}', True)
    bone(f'forearm.{n}', (0.35 * s, 0, 1.165), (0.51 * s, 0, 0.975), f'upper_arm.{n}', True)
    bone(f'hand.{n}', (0.51 * s, 0, 0.975), (0.6 * s, 0, 0.87), f'forearm.{n}', True)
    bone(f'thigh.{n}', (0.1 * s, 0, 0.95), (0.11 * s, 0, 0.53), 'hips')
    bone(f'shin.{n}', (0.11 * s, 0, 0.53), (0.11 * s, 0, 0.10), f'thigh.{n}', True)
    bone(f'foot.{n}', (0.11 * s, 0, 0.10), (0.11 * s, -0.14, 0.03), f'shin.{n}', True)
bpy.ops.object.mode_set(mode='OBJECT')
BONE_NAMES = list(BONES.keys())

def seg_info(p):
    """Hueso más cercano, distancia y posición (0..1) a lo largo del hueso."""
    best = []
    for n, (h, t) in BONES.items():
        d = t - h
        s = max(0.0, min(1.0, (p - h).dot(d) / d.length_squared))
        best.append(((p - (h + d * s)).length, n, s))
    best.sort()
    return best

def skin_weights(o, allowed=None, force=None, power=5):
    """Pesos suaves: inverso de la distancia a los 2 huesos más cercanos."""
    for n in BONE_NAMES:
        if n not in o.vertex_groups:
            o.vertex_groups.new(name=n)
    for v in o.data.vertices:
        p = o.matrix_world @ v.co
        if force:
            f = force(p)
            if f:
                o.vertex_groups[f].add([v.index], 1.0, 'REPLACE'); continue
        info = [b for b in seg_info(p) if not allowed or b[1] in allowed][:2]
        ws = [1.0 / (max(d, 0.004) ** power) for d, _, _ in info]
        tot = sum(ws)
        for (d, n, s), w in zip(info, ws):
            o.vertex_groups[n].add([v.index], w / tot, 'REPLACE')

def rig(o):
    o.parent = RIG
    m = o.modifiers.new('Armature', 'ARMATURE'); m.object = RIG
    return o

def to_bone(o, bname):
    """Pieza rígida atada a un hueso (sombreros, pelo, zapatos, accesorios)."""
    o.vertex_groups.clear()
    for n in BONE_NAMES:
        o.vertex_groups.new(name=n)
    o.vertex_groups[bname].add([v.index for v in o.data.vertices], 1.0, 'REPLACE')
    return rig(o)

# ---------------------------------------------------------------- cuerpo
def build_body():
    pts, edges, radii = [], [], []
    def P(co, r, root=False):
        pts.append(co); radii.append((r, r) if isinstance(r, (int, float)) else r)
        if root: P.root = len(pts) - 1
        return len(pts) - 1
    def E(a, b): edges.append((a, b))
    pel = P((0, 0, 0.93), (0.15, 0.11), True)
    wai = P((0, 0, 1.05), (0.125, 0.095)); E(pel, wai)
    bel = P((0, 0, 1.18), (0.15, 0.105)); E(wai, bel)
    che = P((0, 0, 1.30), (0.17, 0.115)); E(bel, che)
    upc = P((0, 0, 1.38), (0.12, 0.095)); E(che, upc)
    nek = P((0, 0, 1.46), 0.052); E(upc, nek)
    nkt = P((0, 0, 1.53), 0.05); E(nek, nkt)
    for s in (1, -1):
        s0 = P((0.11 * s, 0, 1.375), 0.075); E(upc, s0)
        s1 = P((0.18 * s, 0, 1.372), 0.066); E(s0, s1)
        mid = P((0.265 * s, 0, 1.27), 0.052); E(s1, mid)
        el = P((0.35 * s, 0, 1.165), 0.044); E(mid, el)
        fm = P((0.43 * s, 0, 1.07), 0.041); E(el, fm)
        wr = P((0.51 * s, 0, 0.975), 0.033); E(fm, wr)
        pa = P((0.552 * s, -0.004, 0.925), (0.038, 0.024)); E(wr, pa)
        for k, yy in enumerate((-0.022, -0.007, 0.008, 0.022)):
            fb = P((0.578 * s, yy, 0.893), 0.0125); E(pa, fb)
            ft = P(((0.612 - abs(yy) * 0.6) * s, yy * 1.1, 0.85 + abs(yy) * 0.5), 0.0105); E(fb, ft)
        t1 = P((0.54 * s, -0.03, 0.935), 0.013); E(pa, t1)
        t2 = P((0.56 * s, -0.048, 0.905), 0.011); E(t1, t2)
        hip = P((0.095 * s, 0, 0.90), 0.1); E(pel, hip)
        th = P((0.105 * s, 0, 0.72), 0.083); E(hip, th)
        kn = P((0.11 * s, 0, 0.53), 0.058); E(th, kn)
        ca = P((0.11 * s, 0.01, 0.34), 0.056); E(kn, ca)
        an = P((0.11 * s, 0, 0.12), 0.04); E(ca, an)
        toe = P((0.11 * s, -0.12, 0.045), (0.043, 0.03)); E(an, toe)
    me = bpy.data.meshes.new('body')
    me.from_pydata(pts, edges, [])
    o = new_obj('body', me)
    mod = o.modifiers.new('Skin', 'SKIN')
    mod.use_smooth_shade = True
    mod.branch_smoothing = 0.6
    for i, r in enumerate(radii):
        sv = me.skin_vertices[0].data[i]
        sv.radius = r
        sv.use_root = (i == P.root)
    sub = o.modifiers.new('Sub', 'SUBSURF'); sub.levels = 1; sub.render_levels = 1
    apply_mods(o)
    smooth(o)
    set_mat(o, 'skin')
    return o

BODY = build_body()
skin_weights(BODY)

HEAD_C = Vector((0, 0, 1.635))
def build_head():
    h = prim('sphere', 'head', (0, 0, 1.635), (0.132, 0.138, 0.152), role='skin', u=28, v=18)
    bake(h)
    for v in h.data.vertices:   # mandíbula un poco más angosta
        if v.co.z < 1.62:
            k = 1 - (1.62 - v.co.z) * 1.6
            v.co.x *= k; v.co.y = v.co.y * (0.85 + 0.15 * k)
    ears = [bake(prim('sphere', f'ear{s}', (0.13 * s, 0.005, 1.63), (0.018, 0.03, 0.04), role='skin', u=10, v=8)) for s in (1, -1)]
    nose = bake(prim('sphere', 'nose', (0, -0.134, 1.612), (0.014, 0.016, 0.02), role='skin', u=10, v=8))
    h = join([h, nose] + ears, 'head')
    return h

HEAD = build_head()
BODY = join([BODY, HEAD], 'body')
skin_weights(BODY, force=lambda p: 'head' if p.z > 1.515 else None)
rig(BODY)

# ---------------------------------------------------------------- ropa (desde el cuerpo)
def region(p, rule):
    d, b, s = seg_info(p)[0]
    return rule(p, b, s)

def shell(name, rule, offset=0.012, role='primary', thick=0.007):
    o = BODY.copy(); o.data = BODY.data.copy(); o.name = name; o.data.name = name
    link(o)
    o.modifiers.clear()
    keep_verts(o, lambda p: region(p, rule))
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update()
    for v in bm.verts: v.co += v.normal * offset
    bm.to_mesh(o.data); bm.free()
    if thick: solidify(o, thick, 1)
    set_mat(o, role)
    smooth(o)
    return rig(o)

TORSO = ('hips', 'spine', 'chest', 'shoulder.L', 'shoulder.R')
ARMB = ('upper_arm', 'forearm', 'hand')
def is_arm(b): return b.startswith(ARMB)
def R_shirt_short(p, b, s):
    if b.startswith('upper_arm'): return s < 0.5
    if is_arm(b) or b in ('head', 'neck'): return False
    return 0.86 < p.z and not (p.z > 1.425 and abs(p.x) < 0.105) and p.z < 1.47
def R_shirt_long(p, b, s):
    if b.startswith('upper_arm'): return True
    if b.startswith('forearm'): return s < 0.86
    if is_arm(b) or b in ('head', 'neck'): return False
    return 0.86 < p.z and not (p.z > 1.425 and abs(p.x) < 0.105) and p.z < 1.47
def R_vest(p, b, s):
    return not is_arm(b) and b not in ('head', 'neck') and 0.88 < p.z < 1.42 and not (abs(p.x) > 0.16 and p.z > 1.33)
def R_pants(p, b, s):
    if is_arm(b) or b.startswith('foot'): return False
    if b.startswith('shin'): return s < 0.9
    return p.z < 1.0
def R_short(p, b, s):
    if is_arm(b) or b.startswith(('shin', 'foot')): return False
    if b.startswith('thigh'): return s < 0.55
    return p.z < 1.0
def R_socks(p, b, s):
    return b.startswith('shin') and 0.35 < s < 0.97
def R_shin(p, b, s):
    return b.startswith('shin') and s < 0.75
def R_suit(p, b, s):
    if b in ('head', 'neck') or b.startswith('hand') or b.startswith('foot'): return False
    if b.startswith('forearm'): return s < 0.88
    if b.startswith('shin'): return s < 0.9
    return not (p.z > 1.425 and abs(p.x) < 0.105) and p.z < 1.47

def ring_on(bname, s, R, rr=0.011, role='primary', name='hem', sx=1.0):
    """Aro perpendicular al hueso, en la posición s (0..1): dobladillos de mangas y botamangas."""
    h, t = BONES[bname]
    c = h + (t - h) * s
    o = prim('torus', name, (0, 0, 0), (1, 1, 1), role=role, R=R, rr=rr, seg=22, mseg=6)
    q = Vector((0, 0, 1)).rotation_difference((t - h).normalized())
    o.data.transform(Matrix.LocRotScale(c, q, Vector((sx, 1, 1))))
    return to_bone(o, bname)

def hems(kind, role='primary', off=0.0):
    out = []
    for n in ('L', 'R'):
        if kind in ('short', 'tee'): out.append(ring_on(f'upper_arm.{n}', 0.5, 0.058 + off, role=role, name=f'hem_m{n}'))
        if kind == 'long': out.append(ring_on(f'forearm.{n}', 0.86, 0.045 + off, role=role, name=f'hem_p{n}'))
        if kind == 'pants': out.append(ring_on(f'shin.{n}', 0.9, 0.054 + off, role=role, name=f'hem_b{n}'))
        if kind == 'shorts': out.append(ring_on(f'thigh.{n}', 0.55, 0.088 + off, role=role, name=f'hem_s{n}'))
    if kind in ('tee', 'long', 'short'):
        o = prim('torus', 'hem_cintura', (0, 0, 0.875), (1, 0.74, 1), role=role, R=0.158 + off, rr=0.011, seg=30, mseg=6)
        out.append(to_bone(bake(o), 'hips'))
    return out

ITEMS = []   # nombres de prendas (raíz de cada una)
def item(name, parts):
    parts = [p for p in parts if p]
    o = join(parts, name) if len(parts) > 1 else parts[0]
    o.name = name
    ITEMS.append(name)
    return o

def collar(z=1.43, r=0.082, role='secondary', name='collar'):
    o = prim('torus', name, (0, 0, z), (1, 0.82, 1), role=role, R=r, rr=0.014, seg=24, mseg=6)
    return to_bone(bake(o), 'chest')

# Torso
item('it_remera', [shell('remera', R_shirt_short, 0.016), collar()] + hems('tee'))
cam = shell('camiseta', R_shirt_short, 0.016)
v_neck = to_bone(bake(prim('cyl', 'vneck', (0, -0.1, 1.39), (0.06, 0.02, 0.05), (math.radians(90), 0, 0), role='secondary', r1=1, r2=0.2, d=1, seg=3)), 'chest')
badge = to_bone(bake(prim('sphere', 'escudo', (0.07, -0.128, 1.3), (0.022, 0.008, 0.026), role='secondary')), 'chest')
item('it_camiseta', [cam, collar(), v_neck, badge] + hems('tee', 'secondary'))
def hood(role='primary'):
    return to_bone(bake(prim('torus', 'hood', (0, 0.035, 1.43), (1, 1.15, 1.25), (math.radians(-25), 0, 0), role=role, R=0.085, rr=0.04, seg=24, mseg=8)), 'chest')
pocket = to_bone(bake(prim('cube', 'pocket', (0, -0.118, 1.0), (0.16, 0.02, 0.07), role='primary')), 'spine')
item('it_buzo', [shell('buzo', R_shirt_long, 0.02), hood(), pocket] + hems('long', off=0.004) + [ to_bone(bake(prim('cube', 'buzo_logo', (0, -0.128, 1.27), (0.08, 0.006, 0.03), role='secondary')), 'chest')])
bands = [to_bone(bake(prim('torus', f'band{i}', (0, 0, z), (1, 0.72, 1), role='glow', R=0.158 if z > 1.1 else 0.14, rr=0.005, seg=28, mseg=5)), 'chest' if z > 1.2 else 'spine') for i, z in enumerate((1.05, 1.18, 1.3))]
item('it_hoodie', [shell('hoodie', R_shirt_long, 0.02), hood()] + bands + hems('long', 'glow', 0.004))
item('it_fundador', [shell('fundador', R_shirt_short, 0.016), collar()] + hems('tee', 'secondary') + [ to_bone(bake(prim('cube', 'deco_fundador', (0, -0.13, 1.27), (0.11, 0.004, 0.06), role='secondary')), 'chest')])

# Abrigos
zip_ = lambda role='secondary', n='zip': to_bone(bake(prim('cube', n, (0, -0.135, 1.14), (0.006, 0.006, 0.26), role=role)), 'spine')
item('it_campera', [shell('campera', R_shirt_long, 0.032, thick=0.01), zip_('metal')] + hems('long', 'secondary', 0.016) + [ to_bone(bake(prim('cyl', 'cuello_campera', (0, 0.0, 1.43), (0.085, 0.07, 0.04), role='primary', r1=1, r2=0.9, d=1, caps=False)), 'chest')])
trims = [to_bone(bake(prim('torus', 'trim_waist', (0, 0, 0.9), (1, 0.75, 1), role='glow', R=0.16, rr=0.008, seg=28, mseg=5)), 'hips')]
item('it_bomber', [shell('bomber', R_shirt_long, 0.045, thick=0.012), zip_('glow', 'zip_bomber')] + trims + hems('long', 'glow', 0.028))
item('it_chaleco', [shell('chaleco', R_vest, 0.03, thick=0.01)] + [to_bone(bake(prim('sphere', f'boton{i}', (0.03, -0.142, z), (0.009, 0.006, 0.009), role='secondary')), 'spine') for i, z in enumerate((1.25, 1.15, 1.05))])
pouches = [to_bone(bake(prim('cube', f'pouch{i}', (x, -0.14, 1.04), (0.06, 0.035, 0.07), role='secondary')), 'spine') for i, x in enumerate((-0.07, 0, 0.07))]
straps = [to_bone(bake(prim('cube', f'strap{i}', (0.075 * s, -0.12, 1.27), (0.025, 0.012, 0.13), role='secondary')), 'chest') for i, s in enumerate((1, -1))]
item('it_tactico', [shell('tactico', R_vest, 0.038, thick=0.014)] + pouches + straps)
tails = to_bone(bake(prim('cube', 'faldon', (0, 0.1, 0.76), (0.15, 0.02, 0.17), (math.radians(8), 0, 0), role='primary')), 'hips')
item('it_levita', [shell('levita', R_shirt_long, 0.032, thick=0.01), tails] + hems('long', 'secondary', 0.016) + [to_bone(bake(prim('sphere', f'bl{i}', (0.045 * s, -0.142, z), (0.01, 0.006, 0.01), role='secondary')), 'spine') for i, (s, z) in enumerate(((1, 1.2), (-1, 1.2), (1, 1.08), (-1, 1.08)))])
def lathe(name, profile, seg=40, sy=1.0, role='primary'):
    bm = bmesh.new(); rings = []
    for r, z in profile:
        rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * sy * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = new_obj(name, me); set_mat(o, role); smooth(o)
    return o
# poncho: cuello, hombros caídos y vuelo hasta la cadera
pon = lathe('poncho', [(0.085, 1.45), (0.15, 1.435), (0.235, 1.395), (0.3, 1.31), (0.33, 1.2), (0.345, 1.08), (0.35, 0.99)], sy=0.74)
solidify(pon, 0.01)
pon_band = to_bone(bake(prim('torus', 'poncho_borde', (0, 0, 0.992), (1, 0.74, 1), role='secondary', R=0.352, rr=0.013, seg=40, mseg=5)), 'chest')
pon_stripe = to_bone(bake(prim('torus', 'poncho_franja', (0, 0, 1.1), (1, 0.74, 1), role='secondary', R=0.345, rr=0.011, seg=40, mseg=5)), 'chest')
item('it_poncho', [to_bone(pon, 'chest'), pon_band, pon_stripe, collar(1.4, 0.07, 'secondary', 'poncho_cuello')])

# Piernas
belt = lambda: to_bone(bake(prim('torus', 'cinto', (0, 0, 0.985), (1, 0.74, 1), role='secondary', R=0.148, rr=0.011, seg=28, mseg=6)), 'hips')
item('it_pantalon', [shell('pantalon', R_pants, 0.01), belt()] + hems('pants', off=0.002))
item('it_short', [shell('short', R_short, 0.012), belt()] + hems('shorts', off=0.002))
item('it_bombacha', [shell('bombacha', R_pants, 0.03, thick=0.009), belt()] + hems('pants', 'secondary', 0.02))
cargo_p = [to_bone(bake(prim('cube', f'bolsillo{i}', (0.17 * s, -0.01, 0.72), (0.02, 0.05, 0.06), role='secondary')), f'thigh.{n}') for i, (s, n) in enumerate(((1, 'L'), (-1, 'R')))]
item('it_cargo', [shell('cargo', R_pants, 0.014), belt()] + cargo_p + hems('pants', off=0.006))

# Calzado (rígido a cada pie)
def shoe(name, s, n, style):
    parts = []
    if style == 'botas':
        parts.append(to_bone(bake(prim('cyl', f'{name}_cana{n}', (0.11 * s, 0.005, 0.22), (1, 1, 1), role='primary', r1=0.058, r2=0.054, d=0.24, seg=18)), f'shin.{n}'))
    up = prim('sphere', f'{name}_cap{n}', (0.11 * s, -0.04, 0.045), (0.06, 0.13 if style != 'alpargatas' else 0.12, 0.07 if style != 'alpargatas' else 0.05), role='primary', u=20, v=12)
    bake(up); keep_verts(up, lambda p: p.z > 0.02)
    parts.append(to_bone(up, f'foot.{n}'))
    sole_role = 'glow' if style == 'neon' else ('secondary' if style in ('alpargatas', 'botas') else 'sole')
    so = prim('cube', f'{name}_suela{n}', (0.11 * s, -0.04, 0.016), (0.104, 0.24, 0.028), role=sole_role)
    parts.append(to_bone(bake(so), f'foot.{n}'))
    if style in ('championes', 'neon'):
        parts.append(to_bone(bake(prim('cube', f'{name}_raya{n}', (0.11 * s + 0.05 * s, -0.04, 0.07), (0.006, 0.1, 0.02), (math.radians(-20), 0, 0), role='glow' if style == 'neon' else 'secondary')), f'foot.{n}'))
    return parts
for st in ('zapatillas', 'championes', 'neon', 'alpargatas', 'botas'):
    item(f'it_{st}', shoe(st, 1, 'L', st) + shoe(st, -1, 'R', st))

# Conjuntos
item('it_futbolero', [shell('fut_cam', R_shirt_short, 0.02), collar(name='fut_cuello', role='white'), shell('fut_short', R_short, 0.012, 'secondary'), shell('fut_medias', R_socks, 0.01, 'white')] + hems('tee', 'white') + hems('shorts', 'secondary', 0.002))
skirt = prim('cyl', 'pollera', (0, 0, 0.74), (1, 0.85, 1), role='primary', r1=0.33, r2=0.15, d=0.42, seg=32, caps=False)
bake(skirt); solidify(skirt, 0.008)
skin_weights(skirt, allowed=('hips', 'thigh.L', 'thigh.R'), power=3)   # la pollera acompaña las piernas
rig(skirt)
hem = prim('torus', 'pollera_borde', (0, 0, 0.535), (1, 0.85, 1), role='secondary', R=0.33, rr=0.012, seg=32, mseg=5)
bake(hem); skin_weights(hem, allowed=('hips', 'thigh.L', 'thigh.R'), power=3); rig(hem)
item('it_vestido', [shell('vestido_top', R_shirt_short, 0.016), skirt, hem, collar(name='vest_cuello')] + hems('short', 'secondary'))
mask = prim('sphere', 'mascara', (0, 0, 1.635), (0.137, 0.143, 0.157), role='primary', u=28, v=18)
bake(mask); keep_verts(mask, lambda p: p.z < 1.625 and p.y < 0.03 and p.z > 1.5); solidify(mask, 0.006)
item('it_ninja', [shell('ninja', R_suit, 0.014)] + hems('long') + hems('pants') + [ to_bone(mask, 'head'),
                  to_bone(bake(prim('torus', 'vincha', (0, 0, 1.7), (1, 1.04, 1), (math.radians(-8), 0, 0), role='secondary', R=0.137, rr=0.012, seg=28, mseg=6)), 'head'),
                  to_bone(bake(prim('torus', 'faja', (0, 0, 0.98), (1, 0.75, 1), role='secondary', R=0.15, rr=0.02, seg=28, mseg=6)), 'hips')])
item('it_astronauta', [shell('astro', R_suit, 0.022)] + hems('long', 'secondary', 0.008) + hems('pants', 'secondary', 0.008) + [
                       to_bone(bake(prim('sphere', 'casco_vidrio', (0, -0.005, 1.65), (0.19, 0.19, 0.2), role='glass', u=24, v=14)), 'head'),
                       to_bone(bake(prim('torus', 'astro_cuello', (0, 0, 1.47), (1, 1, 1), role='secondary', R=0.12, rr=0.03, seg=24, mseg=8)), 'chest'),
                       to_bone(bake(prim('cube', 'astro_mochila', (0, 0.14, 1.2), (0.24, 0.1, 0.3), role='white')), 'chest')])
plate = shell('pechera', R_vest, 0.045, 'metal', 0.012)
paul = [to_bone(bake(keep_verts(bake(prim('sphere', f'hombrera{n}', (0.2 * s, 0, 1.38), (0.085, 0.085, 0.07), role='metal')), lambda p: p.z > 1.35)), f'shoulder.{n}') for s, n in ((1, 'L'), (-1, 'R'))]
item('it_armadura', [shell('arm_base', R_suit, 0.014, 'dark'), plate, shell('grebas', R_shin, 0.03, 'metal', 0.01),
                     to_bone(bake(prim('torus', 'arm_cinto', (0, 0, 0.97), (1, 0.75, 1), role='glow', R=0.17, rr=0.012, seg=28, mseg=6)), 'hips'),
                     to_bone(bake(prim('sphere', 'arm_sol', (0, -0.165, 1.27), (0.04, 0.01, 0.04), role='glow')), 'chest')] + paul)

# ---------------------------------------------------------------- cabeza: pelo, cara, sombreros
def head_cap(name, r=(0.146, 0.152, 0.165), center=(0, 0.008, 1.645), fn=None, role='hair', thick=0.012):
    o = prim('sphere', name, center, r, role=role, u=28, v=16)
    bake(o)
    if fn: keep_verts(o, fn)
    if thick: solidify(o, thick, -1)
    return to_bone(o, 'head')

def hair(name, parts):
    item(name, parts)

hair('hair_corto', [head_cap('corto', fn=lambda p: p.z > 1.665 or (p.y > 0.02 and p.z > 1.56) or (abs(p.x) > 0.11 and p.z > 1.6 and p.y > -0.06)),
                    to_bone(bake(prim('sphere', 'flequillo', (0.03, -0.11, 1.735), (0.075, 0.04, 0.03), (0, 0.3, -0.3), role='hair')), 'head')])
hair('hair_rapado', [head_cap('rapado', (0.138, 0.143, 0.157), fn=lambda p: p.z > 1.68 or (p.y > 0.03 and p.z > 1.58), thick=0.004)])
rulos = [to_bone(bake(prim('sphere', f'rulo{i}', (math.cos(a) * 0.125 * math.sin(t), math.sin(a) * 0.12 * math.sin(t) + 0.01, 1.66 + math.cos(t) * 0.14), (0.045, 0.045, 0.045), role='hair', u=10, v=8)), 'head')
         for i, (a, t) in enumerate([(a, t) for t in (0.35, 0.8, 1.15) for a in [k * 2 * math.pi / (6 + int(t * 6)) for k in range(6 + int(t * 6))]]) if not (t > 1 and -2.4 < a < -0.7)]
hair('hair_rulos', [head_cap('rulos_base', fn=lambda p: p.z > 1.67 or p.y > 0.02)] + rulos)
hair('hair_largo', [head_cap('largo', fn=lambda p: p.z > 1.665 or p.y > -0.03 or (abs(p.x) > 0.1 and p.z > 1.52)),
                    to_bone(bake(prim('sphere', 'melena', (0, 0.07, 1.5), (0.14, 0.07, 0.2), role='hair')), 'head'),
                    to_bone(bake(prim('sphere', 'flequillo_l', (0.03, -0.11, 1.735), (0.08, 0.04, 0.03), (0, 0.3, -0.3), role='hair')), 'head')])
hair('hair_colita', [head_cap('colita', fn=lambda p: p.z > 1.665 or (p.y > 0.02 and p.z > 1.56) or (abs(p.x) > 0.11 and p.z > 1.6 and p.y > -0.06)),
                     to_bone(bake(prim('sphere', 'mono', (0, 0.15, 1.71), (0.04, 0.04, 0.04), role='hair')), 'head'),
                     to_bone(bake(prim('sphere', 'cola', (0, 0.185, 1.6), (0.04, 0.045, 0.12), (math.radians(-15), 0, 0), role='hair')), 'head')])
hair('hair_mohicano', [head_cap('mohi_base', (0.138, 0.143, 0.157), fn=lambda p: p.z > 1.7, thick=0.004)] +
     [to_bone(bake(prim('cyl', f'pua{i}', (0, -0.09 + i * 0.045, 1.78 - abs(i - 2) * 0.012), (1, 1, 1), (math.radians(-20 + i * 12), 0, 0), role='hair', r1=0.028, r2=0.002, d=0.12, seg=10)), 'head') for i in range(5)])
hair('hair_afro', [to_bone(bake(prim('sphere', 'afro', (0, 0.02, 1.7), (0.21, 0.2, 0.19), role='hair', u=22, v=14)), 'head')])

EYE_Y, EYE_Z, EYE_X = -0.126, 1.648, 0.048
def eye(name, s, big=1.0, closed=False):
    x = EYE_X * s
    if closed:
        return [to_bone(bake(prim('torus', f'{name}', (x, EYE_Y - 0.008, EYE_Z - 0.006), (1, 1, 1), (math.radians(90), 0, 0), role='eye_dark', R=0.017, rr=0.004, seg=10, mseg=5, arc=math.pi)), 'head')]
    w = to_bone(bake(prim('sphere', f'{name}', (x, EYE_Y, EYE_Z), (0.024 * big, 0.012, 0.028 * big), role='eye_white', u=14, v=10)), 'head')
    i = to_bone(bake(prim('sphere', f'{name}_iris', (x, EYE_Y - 0.009, EYE_Z - 0.002), (0.015 * big, 0.006, 0.018 * big), role='eye_dark', u=12, v=8)), 'head')
    l = to_bone(bake(prim('sphere', f'{name}_brillo', (x + 0.006, EYE_Y - 0.0145, EYE_Z + 0.007), (0.005, 0.002, 0.005), role='eye_white', u=8, v=6)), 'head')
    return [w, i, l]
for st in ('normal', 'grandes', 'feliz', 'guino'):
    L = eye(f'eyeL_{st}', 1, 1.25 if st == 'grandes' else 1, st == 'feliz')
    Rr = eye(f'eyeR_{st}', -1, 1.25 if st == 'grandes' else 1, st in ('feliz', 'guino'))
    # cada ojo queda como objeto propio (para el parpadeo)
    item(f'eyes_{st}_L', L); item(f'eyes_{st}_R', Rr)
item('brows', [to_bone(bake(prim('cube', f'ceja{s}', (EYE_X * s, -0.134, 1.69), (0.034, 0.006, 0.008), (0, -0.15 * s, 0), role='hair')), 'head') for s in (1, -1)])
def arc(name, center, R, a0, a1, rr, role='mouth'):
    o = prim('torus', name, center, (1, 1, 1), (math.radians(90), 0, 0), role=role, R=R, rr=rr, seg=12, mseg=6, arc=a1 - a0)
    o.rotation_euler = (math.radians(90), 0, a0)
    return to_bone(bake(o), 'head')
MZ = 1.583
item('mouth_sonrisa', [arc('sonrisa', (0, -0.134, MZ + 0.02), 0.026, math.pi * 1.15, math.pi * 1.85, 0.0045)])
item('mouth_seria', [to_bone(bake(prim('cube', 'seria', (0, -0.133, MZ), (0.026, 0.005, 0.005), role='mouth')), 'head')])
op = prim('sphere', 'abierta', (0, -0.127, MZ), (0.022, 0.012, 0.016), role='mouth'); bake(op)
item('mouth_abierta', [to_bone(op, 'head'), to_bone(bake(prim('cube', 'dientes', (0, -0.132, MZ + 0.008), (0.016, 0.003, 0.004), role='eye_white')), 'head')])
item('mouth_lengua', [arc('lengua_arco', (0, -0.134, MZ + 0.02), 0.026, math.pi * 1.15, math.pi * 1.85, 0.0045),
                      to_bone(bake(prim('sphere', 'lengua', (0.008, -0.131, MZ - 0.012), (0.011, 0.005, 0.012), role='tongue')), 'head')])
barba = prim('sphere', 'barba', (0, 0.002, 1.632), (0.137, 0.143, 0.157), role='hair', u=28, v=18)
bake(barba); keep_verts(barba, lambda p: p.z < 1.62 and p.y < 0.035 and not (abs(p.x) < 0.035 and p.z > 1.57 and p.y < -0.1)); solidify(barba, 0.01, -1)
item('beard_barba', [to_bone(barba, 'head')])
item('beard_bigote', [to_bone(bake(prim('sphere', f'bigote{s}', (0.016 * s, -0.135, 1.605), (0.02, 0.008, 0.007), (0, 0.35 * s, 0), role='hair')), 'head') for s in (1, -1)])

# Sombreros
item('it_sombrero', [to_bone(bake(prim('cyl', 'ala', (0, 0, 1.765), (1, 1, 1), role='primary', r1=0.27, r2=0.27, d=0.012, seg=32)), 'head'),
                     to_bone(bake(prim('cyl', 'copa', (0, 0, 1.82), (1, 1, 1), role='primary', r1=0.12, r2=0.112, d=0.1, seg=28)), 'head'),
                     to_bone(bake(prim('cyl', 'cinta', (0, 0, 1.785), (1, 1, 1), role='secondary', r1=0.123, r2=0.121, d=0.025, seg=28)), 'head')])
item('it_galera', [to_bone(bake(prim('cyl', 'galera_ala', (0, 0, 1.765), (1, 1, 1), role='primary', r1=0.19, r2=0.19, d=0.01, seg=32)), 'head'),
                   to_bone(bake(prim('cyl', 'galera_copa', (0, 0, 1.88), (1, 1, 1), role='primary', r1=0.115, r2=0.122, d=0.23, seg=28)), 'head'),
                   to_bone(bake(prim('cyl', 'galera_cinta', (0, 0, 1.795), (1, 1, 1), role='secondary', r1=0.12, r2=0.118, d=0.04, seg=28)), 'head')])
gc = prim('sphere', 'gorra', (0, 0.005, 1.665), (0.15, 0.155, 0.15), role='primary', u=24, v=14); bake(gc); keep_verts(gc, lambda p: p.z > 1.68); solidify(gc, 0.008, -1)
item('it_gorra', [to_bone(gc, 'head'), to_bone(bake(prim('cyl', 'visera', (0, -0.15, 1.69), (1, 1.2, 1), (math.radians(-8), 0, 0), role='secondary', r1=0.1, r2=0.1, d=0.01, seg=24)), 'head')])
item('it_boina', [to_bone(bake(prim('sphere', 'boina', (0.012, 0.005, 1.765), (0.165, 0.165, 0.055), (0, math.radians(-8), 0), role='primary')), 'head')])
item('it_laureles', [to_bone(bake(prim('sphere', f'hoja{i}', (math.cos(a) * 0.15, math.sin(a) * 0.155, 1.715 + 0.01 * math.sin(i)), (0.03, 0.012, 0.012), (0, 0, a + math.pi / 2), role='metal', u=8, v=6)), 'head')
                     for i, a in enumerate([math.radians(-60 + k * 20) for k in range(16)])])
ca = prim('sphere', 'casco', (0, 0.005, 1.66), (0.165, 0.17, 0.17), role='primary', u=24, v=14); bake(ca); keep_verts(ca, lambda p: p.z > 1.66); solidify(ca, 0.012, -1)
item('it_casco', [to_bone(ca, 'head'), to_bone(bake(prim('torus', 'casco_borde', (0, 0.005, 1.675), (1, 1.03, 1), role='secondary', R=0.165, rr=0.012, seg=28, mseg=6)), 'head'),
                  to_bone(bake(prim('cube', 'casco_luz', (0.07, -0.15, 1.77), (0.025, 0.02, 0.02), role='glow')), 'head')])
go = prim('sphere', 'gorro', (0, 0.005, 1.67), (0.152, 0.157, 0.175), role='primary', u=24, v=14); bake(go); keep_verts(go, lambda p: p.z > 1.69); solidify(go, 0.01, -1)
item('it_gorro', [to_bone(go, 'head'), to_bone(bake(prim('torus', 'gorro_doblez', (0, 0.005, 1.705), (1, 1.03, 1), role='secondary', R=0.15, rr=0.02, seg=28, mseg=6)), 'head'),
                  to_bone(bake(prim('sphere', 'pompon', (0, 0.005, 1.86), (0.045, 0.045, 0.045), role='secondary')), 'head')])
item('it_auriculares', [to_bone(bake(prim('torus', 'vincha_aur', (0, 0, 1.64), (1, 1, 1), (0, math.radians(90), 0), role='primary', R=0.158, rr=0.012, seg=20, mseg=6, arc=math.pi)), 'head')] +
     [to_bone(bake(prim('cyl', f'copa_aur{s}', (0.15 * s, 0, 1.635), (1, 1, 1), (0, math.radians(90), 0), role='primary', r1=0.045, r2=0.045, d=0.04, seg=18)), 'head') for s in (1, -1)] +
     [to_bone(bake(prim('torus', f'luz_aur{s}', (0.172 * s, 0, 1.635), (1, 1, 1), (0, math.radians(90), 0), role='glow', R=0.035, rr=0.006, seg=18, mseg=5)), 'head') for s in (1, -1)])
item('it_corona', [to_bone(bake(prim('cyl', 'corona', (0, 0, 1.79), (1, 1, 1), role='metal', r1=0.12, r2=0.125, d=0.05, seg=28, caps=False)), 'head')] +
     [to_bone(bake(prim('cyl', f'punta{i}', (math.cos(a) * 0.122, math.sin(a) * 0.122, 1.835), (1, 1, 1), role='metal', r1=0.018, r2=0.0, d=0.05, seg=8)), 'head') for i, a in enumerate([k * math.pi / 4 for k in range(8)])] +
     [to_bone(bake(prim('sphere', 'gema', (0, -0.125, 1.79), (0.016, 0.01, 0.016), role='glow')), 'head')])

# Ojos (lentes, visor, antifaz)
item('it_lentes', [to_bone(bake(prim('torus', f'aro{s}', (EYE_X * s, -0.14, EYE_Z), (1, 1, 1.1), (math.radians(90), 0, 0), role='primary', R=0.026, rr=0.0045, seg=20, mseg=5)), 'head') for s in (1, -1)] +
     [to_bone(bake(prim('cube', 'puente', (0, -0.142, EYE_Z + 0.006), (0.022, 0.004, 0.004), role='primary')), 'head')])
item('it_lentes_sol', [to_bone(bake(prim('cyl', f'cristal{s}', (EYE_X * s, -0.142, EYE_Z), (1, 1, 1.1), (math.radians(90), 0, 0), role='primary', r1=0.029, r2=0.029, d=0.006, seg=20)), 'head') for s in (1, -1)] +
     [to_bone(bake(prim('cube', 'puente_sol', (0, -0.143, EYE_Z + 0.008), (0.024, 0.004, 0.005), role='primary')), 'head')])
vi = prim('cyl', 'visor', (0, 0.0, EYE_Z + 0.002), (0.152, 0.158, 1), role='glow', r1=1, r2=1, d=0.045, seg=36, caps=False); bake(vi); keep_verts(vi, lambda p: p.y < -0.03); solidify(vi, 0.004)
item('it_visor', [to_bone(vi, 'head')])
item('it_antifaz', [to_bone(bake(prim('torus', f'antifaz{s}', (EYE_X * s, -0.137, EYE_Z), (1, 1, 1.15), (math.radians(90), 0, 0), role='primary', R=0.03, rr=0.01, seg=20, mseg=6)), 'head') for s in (1, -1)] +
     [to_bone(bake(prim('sphere', 'antifaz_brillo', (0, -0.15, EYE_Z + 0.03), (0.012, 0.005, 0.012), role='secondary')), 'head')])

# Cuello
item('it_panuelo', [to_bone(bake(prim('cyl', 'panuelo', (0, -0.075, 1.38), (1, 0.45, 1), (math.radians(180), 0, 0), role='primary', r1=0.075, r2=0.0, d=0.11, seg=3)), 'chest'),
                    to_bone(bake(prim('sphere', 'nudo', (0, -0.085, 1.425), (0.022, 0.018, 0.02), role='secondary')), 'chest')])
item('it_bufanda', [to_bone(bake(prim('torus', 'bufanda', (0, 0, 1.44), (1, 0.95, 1), role='primary', R=0.068, rr=0.027, seg=24, mseg=8)), 'chest'),
                    to_bone(bake(prim('cube', 'bufanda_cola', (0.035, -0.09, 1.33), (0.035, 0.012, 0.11), (0, 0.1, 0), role='primary')), 'chest'),
                    to_bone(bake(prim('cube', 'bufanda_raya', (0.035, -0.097, 1.29), (0.036, 0.008, 0.01), role='secondary')), 'chest')])
ba = prim('sphere', 'bandana', (0, 0, 1.632), (0.14, 0.146, 0.16), role='primary', u=28, v=18); bake(ba)
keep_verts(ba, lambda p: p.y < 0.0 and 1.53 < p.z < 1.625); solidify(ba, 0.006, -1)
item('it_bandana', [to_bone(ba, 'head'), to_bone(bake(prim('cyl', 'bandana_pico', (0, -0.08, 1.46), (1, 0.4, 1), (math.radians(180), 0, 0), role='primary', r1=0.08, r2=0.0, d=0.12, seg=3)), 'chest')])
item('it_cadena', [to_bone(bake(prim('torus', 'cadena', (0, -0.02, 1.4), (1, 1, 1), (math.radians(-30), 0, 0), role='metal', R=0.08, rr=0.005, seg=28, mseg=5)), 'chest'),
                   to_bone(bake(prim('cyl', 'dije', (0, -0.115, 1.33), (1, 1, 1), (math.radians(90), 0, 0), role='metal', r1=0.02, r2=0.02, d=0.006, seg=16)), 'chest')])

# Espalda
item('it_mochila', [to_bone(bake(prim('cube', 'mochila', (0, 0.15, 1.2), (0.24, 0.12, 0.3), role='primary')), 'chest'),
                    to_bone(bake(prim('cube', 'mochila_bolsillo', (0, 0.215, 1.13), (0.17, 0.04, 0.1), role='secondary')), 'chest')] +
     [to_bone(bake(prim('cube', f'tira{s}', (0.07 * s, -0.115, 1.27), (0.025, 0.01, 0.17), role='secondary')), 'chest') for s in (1, -1)])
cape = bpy.data.meshes.new('capa'); bm = bmesh.new()
rows, cols = 10, 7
grid = [[bm.verts.new((-0.2 + 0.4 * c / (cols - 1) * (1 + 0.6 * r / (rows - 1)), 0.13 + 0.05 * (1 - math.cos((c / (cols - 1) - 0.5) * math.pi)) * 0 + 0.012 * r, 1.4 - 0.85 * r / (rows - 1))) for c in range(cols)] for r in range(rows)]
for r in range(rows - 1):
    for c in range(cols - 1):
        bm.faces.new((grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c]))
for r in range(rows):
    for c in range(cols):
        v = grid[r][c]; v.co.x *= 1.0; v.co.y += 0.04 * math.cos((c / (cols - 1) - 0.5) * math.pi)
bm.to_mesh(cape); bm.free()
capa = new_obj('capa', cape); set_mat(capa, 'primary'); solidify(capa, 0.006); smooth(capa)
skin_weights(capa, allowed=('chest', 'spine', 'hips'), power=2)
item('it_capa', [rig(capa), to_bone(bake(prim('cyl', 'broche', (0, -0.02, 1.405), (1, 1, 1), (0, math.radians(90), 0), role='metal', r1=0.012, r2=0.012, d=0.24, seg=10)), 'chest')])
plumas = []
for s in (1, -1):
    for i in range(5):
        plumas.append(to_bone(bake(prim('sphere', f'pluma{s}{i}', ((0.16 + i * 0.06) * s, 0.2 + i * 0.03, 1.42 - i * 0.075), (0.2 - i * 0.02, 0.014, 0.05),
                                        (math.radians(-12), math.radians((-38 + i * 16) * s), math.radians(25 * s)), role='primary' if i % 2 else 'secondary', u=14, v=8)), 'chest'))
item('it_alas', plumas)
jet = []
for s in (1, -1):
    jet += [to_bone(bake(prim('cyl', f'tanque{s}', (0.065 * s, 0.17, 1.2), (1, 1, 1), role='primary', r1=0.048, r2=0.048, d=0.28, seg=18)), 'chest'),
            to_bone(bake(prim('cyl', f'punta_t{s}', (0.065 * s, 0.17, 1.37), (1, 1, 1), role='secondary', r1=0.048, r2=0.01, d=0.06, seg=18)), 'chest'),
            to_bone(bake(prim('cyl', f'flame{s}', (0.065 * s, 0.17, 0.99), (1, 1, 1), (math.radians(180), 0, 0), role='glow', r1=0.035, r2=0.0, d=0.14, seg=12)), 'chest')]
item('it_jetpack', jet + [to_bone(bake(prim('cube', 'jet_centro', (0, 0.145, 1.2), (0.06, 0.06, 0.22), role='secondary')), 'chest')])

# En la mano derecha (hand.R) o colgados
HR = Vector((-0.585, -0.02, 0.88))
item('it_mate', [to_bone(bake(prim('sphere', 'mate', HR + Vector((0, -0.05, 0.03)), (0.04, 0.04, 0.048), role='primary')), 'hand.R'),
                 to_bone(bake(prim('cyl', 'yerba', HR + Vector((0, -0.05, 0.072)), (1, 1, 1), role='dark', r1=0.028, r2=0.028, d=0.006, seg=14)), 'hand.R'),
                 to_bone(bake(prim('cyl', 'bombilla', HR + Vector((0.01, -0.05, 0.11)), (1, 1, 1), (0, math.radians(15), 0), role='metal', r1=0.004, r2=0.004, d=0.11, seg=8)), 'hand.R')])
item('it_bandera', [to_bone(bake(prim('cyl', 'mastil', HR + Vector((0, -0.03, 0.25)), (1, 1, 1), role='metal', r1=0.008, r2=0.008, d=0.75, seg=8)), 'hand.R'),
                    to_bone(bake(prim('cube', 'flag', HR + Vector((-0.11, -0.03, 0.52)), (0.2, 0.004, 0.13), role='flag')), 'hand.R')])
gt = [to_bone(bake(prim('cyl', 'guit_cuerpo', (-0.06, -0.15, 1.02), (1, 1, 1.25), (math.radians(90), 0, math.radians(-35)), role='primary', r1=0.1, r2=0.1, d=0.04, seg=22)), 'chest'),
      to_bone(bake(prim('cube', 'guit_mastil', (0.09, -0.155, 1.2), (0.03, 0.012, 0.3), (0, math.radians(-40), 0), role='secondary')), 'chest'),
      to_bone(bake(prim('cube', 'guit_correa', (0.0, -0.13, 1.2), (0.02, 0.006, 0.36), (0, math.radians(40), 0), role='dark')), 'chest')]
item('it_guitarra', gt)
tb = prim('cyl', 'tambor', (0.2, -0.04, 0.95), (1, 1, 1), (0, math.radians(-15), 0), role='primary', r1=0.07, r2=0.1, d=0.32, seg=20)
item('it_tambor', [to_bone(bake(tb), 'hips'), to_bone(bake(prim('torus', 'tambor_aro', (0.235, -0.04, 1.1), (1, 1, 1), (0, math.radians(-15), 0), role='secondary', R=0.1, rr=0.008, seg=20, mseg=5)), 'hips'),
                   to_bone(bake(prim('cube', 'tambor_correa', (0.05, -0.08, 1.2), (0.02, 0.006, 0.32), (0, math.radians(-35), 0), role='dark')), 'chest')])
item('it_pelota', [to_bone(bake(prim('sphere', 'pelota', HR + Vector((0, -0.06, -0.01)), (0.07, 0.07, 0.07), role='ball', u=20, v=12)), 'hand.R')])
item('it_trofeo', [to_bone(bake(prim('cyl', 'copa_t', HR + Vector((0, -0.05, 0.1)), (1, 1, 1), role='metal', r1=0.03, r2=0.055, d=0.09, seg=18)), 'hand.R'),
                   to_bone(bake(prim('cyl', 'pie_t', HR + Vector((0, -0.05, 0.035)), (1, 1, 1), role='secondary', r1=0.035, r2=0.03, d=0.03, seg=18)), 'hand.R')])

# ---------------------------------------------------------------- animaciones
bpy.context.view_layer.objects.active = RIG
bpy.ops.object.mode_set(mode='POSE')
for pb in RIG.pose.bones:
    pb.rotation_mode = 'QUATERNION'
REST = {b.name: b.matrix_local.to_quaternion() for b in arm_data.bones}

def Q(axis, deg):
    return Quaternion({'X': (1, 0, 0), 'Y': (0, 1, 0), 'Z': (0, 0, 1)}[axis], math.radians(deg))

def setq(name, qw):
    R = REST[name]
    RIG.pose.bones[name].rotation_quaternion = R.inverted() @ qw @ R

ARMDOWN = 31   # brazos al costado (la ropa se modeló en pose A)
def arms_down(extra_L=None, extra_R=None, fL=None, fR=None):
    setq('upper_arm.L', (extra_L or Quaternion()) @ Q('Y', ARMDOWN))
    setq('upper_arm.R', (extra_R or Quaternion()) @ Q('Y', -ARMDOWN))
    setq('forearm.L', fL or Q('Y', 6)); setq('forearm.R', fR or Q('Y', -6))

def reset():
    for pb in RIG.pose.bones:
        pb.rotation_quaternion = Quaternion(); pb.location = (0, 0, 0)

def keyall(f):
    for pb in RIG.pose.bones:
        pb.keyframe_insert('rotation_quaternion', frame=f)
        pb.keyframe_insert('location', frame=f)

ACTIONS = []
def action(name, keys):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    RIG.animation_data_create()
    RIG.animation_data.action = act
    for f, fn in keys:
        reset(); fn(f); keyall(f)
    ACTIONS.append(act)

def idle(f):
    k = math.sin(f / 60 * 2 * math.pi)
    arms_down(Q('X', 2 * k), Q('X', -2 * k))
    setq('chest', Q('X', -1.5 * k))
    setq('head', Q('Z', 3 * k) @ Q('X', 1 * k))
    RIG.pose.bones['hips'].location = (0, 0.004 * k, 0)
action('idle', [(f, idle) for f in (0, 15, 30, 45, 60)])

def walk(f):
    ph = f / 24 * 2 * math.pi
    sL, sR = math.sin(ph), math.sin(ph + math.pi)
    setq('thigh.L', Q('X', -26 * sL)); setq('thigh.R', Q('X', -26 * sR))
    setq('shin.L', Q('X', 30 * max(0, -math.cos(ph)) + 4)); setq('shin.R', Q('X', 30 * max(0, math.cos(ph)) + 4))
    setq('foot.L', Q('X', 10 * sL)); setq('foot.R', Q('X', 10 * sR))
    arms_down(Q('X', 22 * sL), Q('X', 22 * sR), Q('Y', 6) @ Q('X', -12), Q('Y', -6) @ Q('X', -12))
    setq('spine', Q('Z', 5 * sL)); setq('chest', Q('Z', -4 * sL) @ Q('X', -3))
    RIG.pose.bones['hips'].location = (0, 0.02 * abs(math.cos(ph)) - 0.01, 0)
action('walk', [(f, walk) for f in range(0, 25, 3)])

def wave(f):
    up = min(1, f / 8) if f < 40 else max(0, (48 - f) / 8)
    w = math.sin((f - 8) / 8 * 2 * math.pi) if 8 <= f <= 40 else 0
    arms_down()
    setq('upper_arm.R', Q('Y', -ARMDOWN + (ARMDOWN + 95) * up) @ Q('X', -10 * up))
    setq('forearm.R', Q('Y', (40 + 28 * w) * up - 6 * (1 - up)))
    setq('head', Q('Z', -8 * up) @ Q('Y', 6 * up))
    setq('chest', Q('Y', 4 * up))
action('wave', [(f, wave) for f in range(0, 49, 2)])

def dance(f):
    ph = f / 48 * 2 * math.pi
    a, b = math.sin(ph), math.sin(ph * 2)
    upL, upR = max(0, a), max(0, -a)
    setq('upper_arm.L', Q('Y', ARMDOWN - (ARMDOWN + 120) * upL) @ Q('X', -15 * upL))
    setq('upper_arm.R', Q('Y', -ARMDOWN + (ARMDOWN + 120) * upR) @ Q('X', -15 * upR))
    setq('forearm.L', Q('Y', -30 * upL + 6)); setq('forearm.R', Q('Y', 30 * upR - 6))
    setq('hips', Q('Z', 10 * a)); setq('chest', Q('Z', -8 * a) @ Q('Y', 5 * b))
    setq('head', Q('Y', -6 * a))
    setq('thigh.L', Q('X', -18 * max(0, b))); setq('shin.L', Q('X', 25 * max(0, b)))
    setq('thigh.R', Q('X', -18 * max(0, -b))); setq('shin.R', Q('X', 25 * max(0, -b)))
    RIG.pose.bones['hips'].location = (0, -0.03 * abs(math.sin(ph * 2)), 0)
action('dance', [(f, dance) for f in range(0, 49, 3)])

def jump(f):
    t = f / 30
    crouch = math.sin(min(1, t * 4) * math.pi) * (1 if t < 0.25 else 0)
    air = math.sin(max(0, min(1, (t - 0.2) / 0.55)) * math.pi)
    arms_down(Q('X', -40 * air), Q('X', -40 * air))
    setq('upper_arm.L', Q('Y', ARMDOWN - 110 * air)); setq('upper_arm.R', Q('Y', -ARMDOWN + 110 * air))
    setq('thigh.L', Q('X', -35 * crouch - 15 * air)); setq('thigh.R', Q('X', -35 * crouch - 15 * air))
    setq('shin.L', Q('X', 60 * crouch + 30 * air)); setq('shin.R', Q('X', 60 * crouch + 30 * air))
    RIG.pose.bones['hips'].location = (0, -0.08 * crouch + 0.3 * air, 0)
action('jump', [(f, jump) for f in range(0, 31, 2)])

def pose_hips(f):
    k = math.sin(f / 60 * 2 * math.pi)
    setq('upper_arm.L', Q('Y', 8) @ Q('X', 12)); setq('upper_arm.R', Q('Y', -8) @ Q('X', 12))
    setq('forearm.L', Q('Y', 100)); setq('forearm.R', Q('Y', -100))
    setq('chest', Q('X', -1.5 * k)); setq('head', Q('Z', 3 * k))
action('pose_cintura', [(f, pose_hips) for f in (0, 30, 60)])

def pose_cheer(f):
    k = math.sin(f / 60 * 2 * math.pi)
    setq('upper_arm.L', Q('Y', ARMDOWN - 165 + 5 * k)); setq('upper_arm.R', Q('Y', -ARMDOWN + 165 - 5 * k))
    setq('forearm.L', Q('Y', -15)); setq('forearm.R', Q('Y', 15))
    setq('head', Q('X', -8))
    RIG.pose.bones['hips'].location = (0, 0.01 * k, 0)
action('pose_festejo', [(f, pose_cheer) for f in (0, 30, 60)])

RIG.animation_data.action = None
for act in ACTIONS:
    tr = RIG.animation_data.nla_tracks.new(); tr.name = act.name
    tr.strips.new(act.name, 0, act); tr.mute = True
reset()
bpy.ops.object.mode_set(mode='OBJECT')

# ---------------------------------------------------------------- exportar
for o in COL.objects:
    o.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=OUT, export_format='GLB', use_selection=False,
    export_apply=False, export_yup=True, export_skins=True, export_animations=True,
    export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=1,
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
    export_def_bones=False, export_morph=False, export_materials='EXPORT')
total = sum(len(o.data.vertices) for o in COL.objects if o.type == 'MESH')
print('ROD_AVATAR_OK', OUT, 'items', len(ITEMS), 'verts', total, 'actions', [a.name for a in ACTIONS])
