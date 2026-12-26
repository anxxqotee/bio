"""3D-сцена магнітофона (Blender/Cycles). Запуск: pip install bpy && python render.py m|d [out] [scale%] [samples]
m — телефон, d — комп'ютер. Дає базовий кадр, спрайти рухомих частин і layout-<m|d>.json з координатами у % для верстки.
TX — тека з текстурами CC0: ambientCG (Metal009, Fingerprints002, SurfaceImperfections003), Poly Haven (black_walnut_veneer_01, hdr)."""
import bpy, sys, json, math, os
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view as proj
L = sys.argv[1]; OUT = sys.argv[2]; SCALE = int(sys.argv[3]); SPP = int(sys.argv[4]); ONLY = sys.argv[5] if len(sys.argv) > 5 else ''
TX = os.environ.get('TX', 'tx') + '/'; FT = os.environ.get('FT', '.') + '/'
M = L == 'm'
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene; C = S.collection

# ---------- матеріали ----------
def mat(name, col, rough=.4, metal=0, coat=0, bump=0, bscale=40, imp=None, impk=.25, sss=0, tint=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; k = m.node_tree.links; p = n['Principled BSDF']
    p.inputs['Base Color'].default_value = (*col, 1); p.inputs['Metallic'].default_value = metal; p.inputs['Roughness'].default_value = rough
    p.inputs['Coat Weight'].default_value = coat; p.inputs['Coat Roughness'].default_value = .08
    if sss: p.inputs['Subsurface Weight'].default_value = sss; p.inputs['Subsurface Radius'].default_value = (.12, .09, .06); p.inputs['Subsurface Scale'].default_value = .5
    tc = n.new('ShaderNodeTexCoord')
    if imp:
        i = n.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(TX + imp, check_existing=True); i.image.colorspace_settings.name = 'Non-Color'
        mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (.09, .09, .09); k.new(geo(n), mp.inputs[0]); k.new(mp.outputs[0], i.inputs[0])
        a = n.new('ShaderNodeMath'); a.operation = 'MULTIPLY_ADD'; k.new(i.outputs[0], a.inputs[0]); a.inputs[1].default_value = impk; a.inputs[2].default_value = rough; k.new(a.outputs[0], p.inputs['Roughness'])
    if tint:      # ледь помітні плями віку
        t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = .5; t.inputs['Detail'].default_value = 5; k.new(geo(n), t.inputs[0])
        mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; k.new(t.outputs[0], mx.inputs[0]); mx.inputs[6].default_value = (*[c * (1 - tint) for c in col], 1); mx.inputs[7].default_value = (*[min(1, c * (1 + tint * .6)) for c in col], 1); k.new(mx.outputs[2], p.inputs['Base Color'])
    if bump:
        t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = bscale; t.inputs['Detail'].default_value = 3; k.new(geo(n), t.inputs[0])
        b = n.new('ShaderNodeBump'); b.inputs['Strength'].default_value = bump; b.inputs['Distance'].default_value = .02; k.new(t.outputs[0], b.inputs['Height']); k.new(b.outputs[0], p.inputs['Normal'])
    return m
def geo(n):
    g = n.new('ShaderNodeNewGeometry'); return g.outputs['Position']
IMP = 'SurfaceImperfections003/SurfaceImperfections003_2K-JPG_Color.jpg'; FP = 'Fingerprints002/Fingerprints002_2K-JPG_Color.jpg'
SHELL = mat('shell', (.71, .67, .58), .4, bump=.22, bscale=26, imp=IMP, impk=.35, sss=.08, tint=.09)
KEY = mat('key', (.80, .77, .69), .27, bump=.05, bscale=20, imp=FP, impk=.35, sss=.12, tint=.05)
RED = mat('red', (.62, .035, .012), .25, bump=.05, bscale=20, imp=FP, impk=.35, sss=.1)
COAL = mat('coal', (.022, .021, .023), .42, bump=.35, bscale=24, imp=IMP, impk=.5)
DARK = mat('dark', (.006, .006, .007), .6)
GLOSS = mat('gloss', (.008, .008, .009), .16, imp=FP, impk=.3)
LEDM = mat('led', (.006, .0035, .0035), .07, imp=FP, impk=.22)
INK = mat('ink', (.03, .028, .032), .5)
WHITE = mat('white', (.72, .71, .68), .4)
CASS = mat('cass', (.035, .032, .036), .24, imp=FP, impk=.4)
PAPER = mat('paper', (.80, .74, .60), .75, bump=.3, bscale=30, tint=.12)
STRIPE = mat('stripe', (.52, .055, .02), .6)
CHROME = mat('chrome', (.72, .71, .7), .2, metal=1, imp=IMP, impk=.4)
LAMP = mat('lamp', (.22, .008, .004), .08, coat=1)
TAPEM = mat('tapem', (.045, .022, .013), .3)
def rings(m):
    n = m.node_tree.nodes; k = m.node_tree.links
    w = n.new('ShaderNodeTexWave'); w.wave_type = 'RINGS'; w.rings_direction = 'Z'; w.inputs['Scale'].default_value = 11; tc = n.new('ShaderNodeTexCoord'); k.new(tc.outputs['Object'], w.inputs[0])
    b = n.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .25; b.inputs['Distance'].default_value = .01; k.new(w.outputs[1], b.inputs['Height']); k.new(b.outputs[0], n['Principled BSDF'].inputs['Normal'])
rings(TAPEM)
def tex(m, slot, f, sc, rot=0, nc=True, loc=(0, 0, 0)):
    n = m.node_tree.nodes; k = m.node_tree.links; i = n.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(TX + f, check_existing=True)
    if nc: i.image.colorspace_settings.name = 'Non-Color'
    mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (sc, sc, sc); mp.inputs['Rotation'].default_value = (0, 0, rot); mp.inputs['Location'].default_value = loc; k.new(geo(n), mp.inputs[0]); k.new(mp.outputs[0], i.inputs[0])
    if slot == 'Normal': nm = n.new('ShaderNodeNormalMap'); nm.inputs[0].default_value = .8; k.new(i.outputs[0], nm.inputs[1]); k.new(nm.outputs[0], n['Principled BSDF'].inputs['Normal'])
    else: k.new(i.outputs[0], n['Principled BSDF'].inputs[slot])
METAL = mat('metal', (.30, .295, .31), .3, metal=1)
tex(METAL, 'Roughness', 'Metal009/Metal009_2K-JPG_Roughness.jpg', .11); tex(METAL, 'Normal', 'Metal009/Metal009_2K-JPG_NormalGL.jpg', .11)
METAL.node_tree.nodes['Principled BSDF'].inputs['Anisotropic'].default_value = .6
WOOD = mat('wood', (.2, .1, .05), .4)
W0 = 'black_walnut_veneer_01_'
tex(WOOD, 'Base Color', W0 + 'diff.jpg', .034, 0, False, (.31, .2, 0))
_n = WOOD.node_tree.nodes; _k = WOOD.node_tree.links; _p = _n['Principled BSDF']; _s = _p.inputs['Base Color'].links[0].from_socket; _h = _n.new('ShaderNodeGamma'); _h.inputs[1].default_value = 1.75; _k.new(_s, _h.inputs[0])
_v = _n.new('ShaderNodeHueSaturation'); _v.inputs['Saturation'].default_value = .85; _v.inputs['Value'].default_value = .9; _k.new(_h.outputs[0], _v.inputs['Color']); _k.new(_v.outputs[0], _p.inputs['Base Color'])
tex(WOOD, 'Roughness', W0 + 'rough.jpg', .034, 0, True, (.31, .2, 0)); tex(WOOD, 'Normal', W0 + 'nor_gl.jpg', .034, 0, True, (.31, .2, 0))
GLASS = bpy.data.materials.new('glass'); GLASS.use_nodes = True
n = GLASS.node_tree.nodes; k = GLASS.node_tree.links; n.clear()
o_ = n.new('ShaderNodeOutputMaterial'); mx = n.new('ShaderNodeMixShader'); tr = n.new('ShaderNodeBsdfTransparent'); gl = n.new('ShaderNodeBsdfGlossy'); fr = n.new('ShaderNodeFresnel')
gl.inputs['Roughness'].default_value = .04; fr.inputs[0].default_value = 1.45; tr.inputs[0].default_value = (1, 1, 1, 1)
gb = n.new('ShaderNodeNewGeometry'); ml = n.new('ShaderNodeMath'); ml.operation = 'MULTIPLY_ADD'; ml.inputs[1].default_value = -1; ml.inputs[2].default_value = 1; k.new(gb.outputs['Backfacing'], ml.inputs[0])
m2 = n.new('ShaderNodeMath'); m2.operation = 'MULTIPLY'; k.new(fr.outputs[0], m2.inputs[0]); k.new(ml.outputs[0], m2.inputs[1]); k.new(m2.outputs[0], mx.inputs[0])      # зсередини скло не дзеркалить
k.new(tr.outputs[0], mx.inputs[1]); k.new(gl.outputs[0], mx.inputs[2]); k.new(mx.outputs[0], o_.inputs[0])

# ---------- геометрія: пластини з отворами й фасками (v — від верхнього краю корпуса вниз) ----------
W, H = (10., 21.3) if M else (24., 13.4)
T = 3.
def pts(r, rad, seg=10):
    x0, v0, x1, v1 = r; o = []; rr = [min(q, (x1 - x0) / 2 - 1e-4, (v1 - v0) / 2 - 1e-4) for q in (rad if isinstance(rad, tuple) else (rad,) * 4)]     # кути: пв, лв, лн, пн
    for (sx, sy, a), rad in zip(((1, 0, 0), (0, 0, 90), (0, 1, 180), (1, 1, 270)), rr):
        cx = x1 - rad if sx else x0 + rad; cy = -v1 + rad if sy else -v0 - rad
        for i in range(seg + 1): t = math.radians(a + 90 * i / seg); o.append((cx + rad * math.cos(t), cy + rad * math.sin(t)))
    return o
def spline(cu, p):
    s = cu.splines.new('POLY'); s.points.add(len(p) - 1); s.use_cyclic_u = True
    for q, (x, y) in zip(s.points, p): q.co = (x, y, 0, 1)
def slab(r, z0, z1, m, rad=.1, bev=.03, holes=(), poly=None, name='slab'):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = (z1 - z0) / 2 - bev; cu.bevel_depth = bev; cu.bevel_resolution = 4; cu.offset = -bev
    spline(cu, poly or pts(r, rad))
    for h in holes: spline(cu, pts(h[:4], h[4] if len(h) > 4 else .1))
    o = bpy.data.objects.new(name, cu); o.location.z = (z0 + z1) / 2; cu.materials.append(m); C.objects.link(o); return o
def disc(x, v, r, z0, z1, m, bev=.02, holes=(), seg=64):
    p = [(x + r * math.cos(2 * math.pi * i / seg), -v + r * math.sin(2 * math.pi * i / seg)) for i in range(seg)]
    return slab(None, z0, z1, m, bev=bev, poly=p, holes=holes)
def text(s, x, v, size, m, font='sn700.ttf', align='LEFT', z=T, d=.004):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.size = size; cu.font = bpy.data.fonts.load(FT + font, check_existing=True); cu.align_x = align; cu.extrude = d
    o = bpy.data.objects.new('t', cu); o.location = (x, -v, z); cu.materials.append(m); C.objects.link(o); return o
def grow(r, g): return (r[0] - g, r[1] - g, r[2] + g, r[3] + g)
rects = {}                                             # ім'я -> (rect, z) для верстки

if M:
    led = (.45, 1.0, 9.55, 2.95); ribs = (.0, .8, 10, 4.35); spk = (.5, 3.2, 4.0, 4.15)
    band = (0, 4.6, 10, 8.2); win = (3.05, 4.9, 9.55, 7.9); cnt = (.55, 5.55, 2.45, 6.35); lamp = (1.5, 7.15)
    sw = (6.0, 8.95, 7.75, 9.65); swl = (5.75, 9.45); swr = (8.0, 9.45); brand = (.55, 9.25, .62); sub = (.57, 9.72, .33)
    seek = (2.55, 10.7, 9.3); seekt = (.57, 10.83); vol = None
    bw, bh, bx, bv, px, pv, nc = 4.35, 1.42, .45, 11.85, 4.75, 1.72, 2
    kx = [.55 + i * 1.82 for i in range(5)]; kw = 1.62; kl = .62; stage = (-.85, -2.3, 11.05, 23.6); cam = (5, -6, 44)
else:
    led = (6.3, 1.1, 23.35, 3.6); ribs = (0, .85, 24, 3.85); spk = (.7, 1.1, 5.6, 3.6)
    band = (0, 4.15, 24, 8.85); win = (14.0, 4.55, 23.3, 8.45); cnt = (11.2, 5.7, 13.2, 6.55); lamp = (12.2, 7.4)
    sw = (2.2, 11.5, 3.95, 12.2); swl = (1.98, 12.0); swr = (4.17, 12.0); brand = (.7, 10.0, .78); sub = (.72, 10.5, .33)
    seek = (5.6, 5.85, 10.4); seekt = (4.0, 5.98); vol = (5.6, 7.35, 10.4); volt = (4.0, 7.48)
    bw, bh, bx, bv, px, pv, nc = 3.04, 1.48, 6.7, 9.42, 3.4, 1.84, 5
    kx = [13.2 + i * 2.08 for i in range(5)]; kw = 1.86; kl = .68; stage = (-4.6, -3.0, 28.6, 17.6); cam = (12, -4, 42)
NB = 10
btn = [(bx + (i % nc) * px, bv + (i // nc) * pv, bx + (i % nc) * px + bw, bv + (i // nc) * pv + bh) for i in range(NB)]

cw = (win[2] - win[0]) * .955; cx0 = (win[0] + win[2] - cw) / 2; cv0 = win[1] + .16; ch = cw * .64      # касета у віконці
hub = [(cx0 + cw * .29, cv0 + ch * .47), (cx0 + cw * .71, cv0 + ch * .47)]; hr = cw * .055
bay = (*win, .22)
deep = [bay]
g = .045
slots = [(seek[0], seek[1] - .1, seek[2], seek[1] + .1, .1)] + ([(vol[0], vol[1] - .1, vol[2], vol[1] + .1, .1)] if vol else [])
front = [(*led, .18), (*grow(sw, .05), .16)] + [(*grow(b, g), .24) for b in btn] + ([grow(slots[0][:4], .1) + (.18,)] if M else [])
# корпус: темна основа + світла передня панель зі щілиною між ними
slab((.04, .04, W - .04, H - .04), 0, 2.42, COAL, .28, .06, deep)
slab((.1, .1, W - .1, H - .1), 2.3, 2.52, DARK, .28, .01, deep)
ribhole = (ribs[0] + .3, ribs[1], ribs[2] - .3, ribs[3], .06)
slab((0, 0, W, band[1]), 2.5, T, SHELL, (.3, .3, .03, .03), .06, [ribhole])
slab((0, band[3], W, H), 2.5, T, SHELL, (.03, .03, .3, .3), .06, [h for h in front if h[1] > band[3]])
slab((.015, band[1] + .015, W - .015, band[3] - .015), 2.5, T - .035, METAL, .03, .025, [bay, (*cnt, .1), (lamp[0] - .17, lamp[1] - .17, lamp[0] + .17, lamp[1] + .17, .17)] + (slots if not M else []))
for x in (.42, W - .42) if not M else ():
    for v in (band[1] + .32, band[3] - .32): disc(x, v, .13, T - .04, T + .03, CHROME, .03); slab((x - .1, v - .018, x + .1, v + .018), T + .02, T + .034, DARK, .001, .001)
# ребра
slab((ribhole[0] - .1, ribs[1] - .1, ribhole[2] + .1, ribs[3] + .1), 2.45, 2.62, SHELL, .05, .01, [(*spk, .02)])
slab(grow(spk, .2), 2.2, 2.44, DARK, .05, .01)
pitch = .19; v = ribs[1] + pitch * .6
while v < ribs[3] - pitch * .3:
    for a, b in ([(ribhole[0], ribhole[2])]):
        if led[1] - .1 < v < led[3] + .1:
            seg = [(a, led[0] - .16), (led[2] + .16, b)]
        else: seg = [(a, b)]
        if spk[1] - .02 < v < spk[3] + .02:
            seg = [(a, spk[0] - .03)] + [(max(p, spk[2] + .03), q) for p, q in ([(spk[2], q) for p, q in seg[:1]] + seg[1:])]
            slab((spk[0] - .05, v - .03, spk[2] + .05, v + .03), 2.7, 2.93, SHELL, .004, .025)
        for p, q in seg:
            if q - p > .02: slab((p - .02, v - .056, q + .02, v + .056), 2.62, 2.95, SHELL, .004, .05)
    v += pitch
nd = 4 if M else 5
for i in range(1, nd): x = spk[0] + (spk[2] - spk[0]) * i / nd; slab((x - .07, spk[1] - .06, x + .07, spk[3] + .06), 2.6, 2.95, SHELL, .01, .03)
# LED
slab(grow(led, .13), 2.4, T + .1, GLOSS, .28, .07, [(*grow(led, -.06), .14)])
slab(led, 2.4, T - .02, LEDM, .14, .005)
rects['led'] = (grow(led, -.2), T)
# лічильник і лампа
slab(grow(cnt, .07), 2.6, T + .035, GLOSS, .14, .04, [(*grow(cnt, -.02), .08)])
dw = (cnt[2] - cnt[0]) / 3
for i in range(3):
    bpy.ops.mesh.primitive_cylinder_add(radius=.62, depth=dw - .05, vertices=96, location=(cnt[0] + dw * (i + .5), -(cnt[1] + cnt[3]) / 2, T - .12 - .6), rotation=(0, math.pi / 2, 0)); bpy.context.object.data.materials.append(DARK); bpy.ops.object.shade_smooth_by_angle(angle=.6)
    rects['d%d' % i] = ((cnt[0] + dw * i, cnt[1], cnt[0] + dw * (i + 1), cnt[3]), T)
disc(*lamp, .2, 2.6, T + .03, CHROME, .03, [(lamp[0] - .13, lamp[1] - .13, lamp[0] + .13, lamp[1] + .13, .13)])
bpy.ops.mesh.primitive_uv_sphere_add(radius=.135, segments=48, ring_count=24, location=(lamp[0], -lamp[1], T - .02)); bpy.context.object.data.materials.append(LAMP); bpy.ops.object.shade_smooth()
rects['lamp'] = ((lamp[0] - .2, lamp[1] - .2, lamp[0] + .2, lamp[1] + .2), T)
# віконце: рамка, дно, скло
slab(grow(win, .13), 2.6, T + .09, GLOSS, .32, .07, [(*grow(win, -.03), .2)])
slab(win, 1.2, 1.4, DARK, .1, .01)
glass = slab(grow(win, -.02), T - .1, T - .07, GLASS, .18, .004); glass.visible_shadow = glass.visible_diffuse = False
rects['win'] = (win, T)
# касета
cass = []
def c(o): cass.append(o); return o
cwn = (cx0 + cw * .20, cv0 + ch * .355, cx0 + cw * .80, cv0 + ch * .585, .3)
tw = (cx0 + cw * .39, cv0 + ch * .39, cx0 + cw * .61, cv0 + ch * .55, .06)
hh = [(x - hr, v - hr, x + hr, v + hr, hr) for x, v in hub]
c(slab((cx0, cv0, cx0 + cw, cv0 + ch), 1.45, 2.3, CASS, .16, .045, hh + [tw]))
c(slab((cx0 + cw * .045, cv0 + ch * .07, cx0 + cw * .955, cv0 + ch * .76), 2.29, 2.312, PAPER, .1, .004, [cwn]))
c(slab((cx0 + cw * .045, cv0 + ch * .655, cx0 + cw * .955, cv0 + ch * .70), 2.3, 2.314, STRIPE, .001, .001))
c(slab((cx0 + cw * .08, cv0 + ch * .268, cx0 + cw * .92, cv0 + ch * .272), 2.3, 2.3135, INK, .001, .0005))
for x, v in ((.025, .04), (.975, .04)): x = cx0 + cw * x; v = cv0 + ch * v; c(disc(x, v, cw * .012, 2.28, 2.315, CHROME, .008)); 
rects['ctext'] = ((cx0 + cw * .08, cv0 + ch * .08, cx0 + cw * .92, cv0 + ch * .268), 2.31)
rects['cass'] = ((cx0 - .02, cv0 - .02, cx0 + cw + .02, win[3]), 2.3)
c(slab(grow(cwn[:4], .1), 1.46, 1.5, DARK, .1, .005))
spools = []; hubs = []
for x, v in hub:
    bpy.ops.mesh.primitive_cylinder_add(radius=1, depth=.42, vertices=128, location=(x, -v, 1.86)); q = bpy.context.object; q.data.materials.append(TAPEM); bpy.ops.object.shade_smooth_by_angle(angle=.6); spools.append(q); c(q)
    e = bpy.data.objects.new('hub', None); e.location = (x, -v, 0); C.objects.link(e); hubs.append(e)
    ring = disc(0, 0, hr * .93, 1.6, 2.24, WHITE, .025, [(-hr * .62, -hr * .62, hr * .62, hr * .62, hr * .62)]); ring.parent = e; c(ring)
    for i in range(6):
        t = slab((hr * .36, -hr * .085, hr * .7, hr * .085), 1.6, 2.2, WHITE, .01, .015); t.rotation_euler.z = i * math.pi / 3; t.parent = e; c(t)
    sp = disc(0, 0, hr * .22, 1.4, 1.75, CHROME, .03); sp.parent = e
    pr = disc(x, v, hr * .7, 1.38, 1.5, DARK, .01)
def spool(p):
    R0, R1 = cw * .085, cw * .185
    for o, f in zip(spools, (1 - p, p)): r = math.sqrt(R0 ** 2 + (R1 ** 2 - R0 ** 2) * f); o.scale = (r, r, 1)
rects['hubL'] = (grow((hub[0][0],) * 0 + (hub[0][0], hub[0][1], hub[0][0], hub[0][1]), hr * .98), 2.24); rects['hubR'] = (grow((hub[1][0], hub[1][1], hub[1][0], hub[1][1]), hr * .98), 2.24)
rects['tw'] = (tw[:4], 2.3)
# клавіші
def icon(kind, x, v, z, m):
    P = {'stop': [[(-.2, -.2), (.2, -.2), (.2, .2), (-.2, .2)]], 'play': [[(-.17, -.23), (.24, 0), (-.17, .23)]], 'next': [[(-.3, -.2), (0, 0), (-.3, .2)], [(0, -.2), (.3, 0), (0, .2)]], 'prev': [[(.3, .2), (0, 0), (.3, -.2)], [(0, .2), (-.3, 0), (0, -.2)]]}
    if kind == 'rec': return [disc(x, v, .2, z - .01, z + .008, m, .003)]
    return [slab(None, z - .01, z + .008, m, bev=.003, poly=[(x + a, -v + b) for a, b in p]) for p in P[kind]]
keys = []; KZ = 2.36
for i, (x, kd, nm) in enumerate(zip(kx, ('stop', 'prev', 'play', 'next', 'rec'), ('Стоп', 'Назад', 'Грати', 'Далі', 'Донат'))):
    p = [slab((x, -1.32, x + kw, .6), .75, KZ, RED if kd == 'rec' else KEY, .07, .06)] + icon(kd, x + kw / 2, -.68, KZ, WHITE if kd == 'rec' else INK)
    e = bpy.data.objects.new('key', None); C.objects.link(e)
    for o in p: o.parent = e
    keys.append(e); rects['k%d' % i] = ((x, -1.42, x + kw, .0), KZ); text(nm, x + kw / 2, kl, .36, INK, align='CENTER')
slab((kx[0] - .14, -.02, kx[-1] + kw + .14, .3), .62, 2.38, DARK, .02, .01)
# кнопки
buttons = []
for i, b in enumerate(btn):
    buttons.append(slab(b, 2.5, 3.27, KEY, .2, .075)); rects['b%d' % i] = (b, 3.27)
slab((bx - .1, bv - .1, bx + (nc - 1) * px + bw + .1, bv + (NB // nc - 1) * pv + bh + .1), 2.4, 2.56, DARK, .05, .01)
# перемикач
slab(grow(sw, .1), 2.35, 2.6, DARK, .1, .01)
slab(grow(sw, .14), 2.8, T + .045, GLOSS, .2, .035, [(*grow(sw, .02), .13)])
sm = (sw[0] + sw[2]) / 2; swk = bpy.data.objects.new('sw', None); C.objects.link(swk)
for o in [slab((sw[0] + .03, sw[1] + .03, sm + .02, sw[3] - .03), 2.6, 3.2, KEY, .1, .05)] + [slab((sw[0] + .2 + j * .1, sw[1] + .12, sw[0] + .24 + j * .1, sw[3] - .12), 3.19, 3.225, INK, .015, .012) for j in range(5)]: o.parent = swk
SWD = sw[2] - sm - .05
text('Сайт', *swl, .4, INK, align='RIGHT'); text('Плеєр', *swr, .4, INK)
rects['sw'] = (sw, 3.2); rects['sA'] = ((swl[0] - 1.15, sw[1] - .3, sm, sw[3] + .3), T); rects['sB'] = ((sm, sw[1] - .3, swr[0] + 1.45, sw[3] + .3), T)
text('Артем Гай', *brand, INK, 'sn850.ttf'); text('Касетний програвач', *sub, INK)
# повзунки
lt = INK
fad = []
if M: slab(grow(slots[0][:4], .14), 2.6, T + .03, GLOSS, .22, .03, slots)
def fader(s, nm, lab, pos):
    slab((s[0] - .1, s[1] - .15, s[2] + .1, s[1] + .15), 2.35, 2.56, DARK, .02, .01)
    for j in range(11): x = s[0] + .33 + (s[2] - s[0] - .66) * j / 10; slab(None, T - .036 if M else T - .06, T + .008 if M else T - .024, lt, bev=.001, poly=[(x - .017, -s[1] + .24), (x + .017, -s[1] + .24), (x + .017, -s[1] + .4), (x - .017, -s[1] + .4)])
    e = bpy.data.objects.new(nm, None); C.objects.link(e); x = s[0] + .33; q = T - (0 if M else .035)
    for o in (slab((x - .3, s[1] - .4, x + .3, s[1] + .4), q + .06, q + .4, KEY, .07, .06), slab((x - .028, s[1] - .385, x + .028, s[1] + .385), q + .39, q + .412, RED, .005, .008), slab((x - .1, s[1] - .05, x + .1, s[1] + .05), 2.6, q + .1, DARK, .02, .01)): o.parent = e
    text(lab[2], lab[0], lab[1], .4, lt, z=T if M else T - .033); fad.append((e, s, nm)); e.location.x = pos * (s[2] - s[0] - .66)
    rects[nm] = ((s[0] + .33, s[1] - .4, s[2] - .33, s[1] + .4), T + .35); rects[nm + 'T'] = ((x - .42, s[1] - .5, x + .5, s[1] + .56), T + .35)
fader(seek, 'seek', (*seekt, 'Плівка'), 0)
if vol: fader(vol, 'vol', (*volt, 'Гучність'), 0)
# витиснений знак на металі (той самий контур, що в інтро)
if not M:
    cu = bpy.data.curves.new('logo', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .178 * 1.15; cu.bevel_resolution = 8; cu.use_fill_caps = True
    for P in ([(405.8, 325.6), (481, 215), (535, 215)], [(481, 215), (481, 325)]):
        s = cu.splines.new('POLY'); s.points.add(len(P) - 1)
        for q, (x, y) in zip(s.points, P): q.co = (.95 + (x - 388) * .0131, -(5.35 + (y - 197) * .0131), 0, 1)
    o = bpy.data.objects.new('logo', cu); cu.materials.append(CHROME); o.scale.z = .35; o.location.z = T - .03; C.objects.link(o)
    for x, v in ((405.8, 325.6), (481, 325), (535, 215), (481, 215)):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.2047, segments=48, ring_count=24, location=(.95 + (x - 388) * .0131, -(5.35 + (v - 197) * .0131), T - .03), scale=(1, 1, .35)); bpy.context.object.data.materials.append(CHROME); bpy.ops.object.shade_smooth()
# гвинти
for x, v, a in ((.38, H - .38, .6), (W - .38, H - .38, 2.1)):
    disc(x, v, .16, T - .06, T + .025, CHROME, .03)
    for r in (0, math.pi / 2): o = slab((-.11, -.02, .11, .02), T + .015, T + .029, DARK, .002, .002); o.location.x = x; o.location.y = -v; o.rotation_euler.z = a + r
# бік: коліщатко, гніздо
bpy.ops.mesh.primitive_cylinder_add(radius=.7, depth=.5, vertices=60, location=(W - .5, -5.5, 1.5)); bpy.context.object.data.materials.append(GLOSS)
bpy.ops.mesh.primitive_torus_add(major_radius=.24, minor_radius=.07, location=(W, -7.6, 1.5), rotation=(0, math.pi / 2, 0)); bpy.context.object.data.materials.append(CHROME)
# стіл
bpy.ops.mesh.primitive_plane_add(size=120, location=(W / 2, -H / 2, 0)); bpy.context.object.data.materials.append(WOOD)
rects['deck'] = ((0, 0, W, H), T); rects['panel'] = ((bx - .2, bv - .25, bx + (nc - 1) * px + bw + .2, H - .1), T)

# ---------- світло ----------
def area(loc, tgt, sx, sy, pw, col, spread=math.pi):
    d = bpy.data.lights.new('a', 'AREA'); d.shape = 'RECTANGLE'; d.size = sx; d.size_y = sy; d.energy = pw; d.color = col; d.spread = spread
    o = bpy.data.objects.new('a', d); o.location = loc; o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); C.objects.link(o); return o
mid = (W / 2, -H / 2, 1.5)
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; wn = w.node_tree.nodes; wk = w.node_tree.links
en = wn.new('ShaderNodeTexEnvironment'); en.image = bpy.data.images.load(TX + 'photo_studio_loft_hall.hdr'); mp = wn.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, 0, 2.4); tc = wn.new('ShaderNodeTexCoord')
wk.new(tc.outputs['Generated'], mp.inputs[0]); wk.new(mp.outputs[0], en.inputs[0]); wk.new(en.outputs[0], wn['Background'].inputs[0]); wn['Background'].inputs[1].default_value = .5
# вікно зліва зверху: сонце крізь раму
sd = bpy.data.lights.new('sun', 'SUN'); sd.energy = 5.2; sd.angle = math.radians(1.5); sd.color = (1, .86, .69); so = bpy.data.objects.new('sun', sd); C.objects.link(so)
dirv = Vector((.62, -.5, -.86)).normalized(); so.rotation_euler = dirv.to_track_quat('-Z', 'Y').to_euler()
fc = Vector(mid) - dirv * 34; q = dirv.to_track_quat('-Z', 'Y')
hw, hh_ = (9.5, 15.5) if M else (19, 11.5)
def bar(x, y, sx, sy):
    bpy.ops.mesh.primitive_plane_add(size=1, location=fc + q @ Vector((x, y, 0))); o = bpy.context.object; o.rotation_euler = q.to_euler(); o.scale = (sx, sy, 1); o.data.materials.append(DARK); o.visible_glossy = False; o.visible_camera = False
bar(-hw - 30, 0, 60, 140); bar(hw + 30, 0, 60, 140); bar(0, hh_ + 30, 140, 60); bar(0, -hh_ - 30, 140, 60)
if M: bar(5.6, 0, .55, 60); bar(0, -5.2, 60, .55)
else: bar(-8.6, 0, .7, 60); bar(10.5, 0, .7, 60); bar(0, -5.2, 60, .6)
area((mid[0] - 16, mid[1] + 14, 22), mid, 12, 12, 1500 if M else 2300, (.80, .89, 1))
r = area(((led[0] + led[2]) / 2, -(led[1] + led[3]) / 2, T + .75), ((led[0] + led[2]) / 2, -(led[1] + led[3]) / 2, 0), led[2] - led[0], led[3] - led[1], 9 if M else 24, (1, .05, .015)); r.visible_camera = False; r.visible_glossy = False

# ---------- камера: висить над магнітофоном і дивиться рівно вниз ----------
cd = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cd); C.objects.link(co); S.camera = co
if os.environ.get('CAM'): cam = eval(os.environ['CAM'])      # проба іншої точки зйомки
co.location = (cam[0], cam[1], cam[2]); sw_, sh_ = stage[2] - stage[0], stage[3] - stage[1]
d = cam[2] - T; cd.sensor_fit = 'HORIZONTAL'; cd.sensor_width = 36; cd.lens = 36 * d / sw_; big = sw_
cd.shift_x = ((stage[0] + stage[2]) / 2 - cam[0]) / big; cd.shift_y = (-(stage[1] + stage[3]) / 2 - cam[1]) / big
RW = 1200 if M else 2560; S.render.resolution_x = RW; S.render.resolution_y = round(RW * sh_ / sw_ / 2) * 2; S.render.resolution_percentage = SCALE
S.render.engine = 'CYCLES'; S.cycles.samples = SPP; S.cycles.use_denoising = True; S.cycles.denoiser = 'OPENIMAGEDENOISE'; S.cycles.use_adaptive_sampling = True; S.cycles.adaptive_threshold = .015
S.cycles.max_bounces = 8; S.cycles.seed = 3; S.view_settings.view_transform = 'AgX'
try: S.view_settings.look = 'AgX - Medium High Contrast'
except Exception as e: print(e)
S.view_settings.exposure = .05; S.render.use_persistent_data = True; S.render.image_settings.file_format = 'PNG'

bpy.context.view_layer.update()
def pct(r, z):
    a = proj(S, co, Vector((r[0], -r[1], z))); b = proj(S, co, Vector((r[2], -r[3], z)))
    return [round(a.x * 100, 3), round((1 - a.y) * 100, 3), round((b.x - a.x) * 100, 3), round((a.y - b.y) * 100, 3)]
lay = {k: pct(*v) for k, v in rects.items()}; lay['ratio'] = [S.render.resolution_x, S.render.resolution_y]
json.dump(lay, open(f'{OUT}/layout-{L}.json', 'w'), indent=0)

def shot(name, box=None):
    if ONLY and name not in ONLY.split(','): return
    S.render.use_border = S.render.use_crop_to_border = bool(box)
    if box: x, y, w_, h_ = box; S.render.border_min_x = max(0, x / 100); S.render.border_max_x = min(1, (x + w_) / 100); S.render.border_max_y = min(1, 1 - y / 100); S.render.border_min_y = max(0, 1 - (y + h_) / 100)
    S.render.filepath = f'{OUT}/{L}-{name}.png'; bpy.ops.render.render(write_still=True)
def pad(b, p, q=None): q = p if q is None else q; return [b[0] - p, b[1] - q, b[2] + 2 * p, b[3] + 2 * q]
def press_all(p):
    for e in keys: e.location.y = -.52 * p
    for o in buttons: o.location.z = (2.5 + 3.27) / 2 - .24 * p
spool(0); press_all(0)
show = lambda os, on: [setattr(o, 'hide_render', not on) for o in os]
fobs = [o for e, _, _ in fad for o in e.children]
def union(*n):
    b = [lay[k] for k in n]; x = min(q[0] for q in b); y = min(q[1] for q in b); return [x, y, max(q[0] + q[2] for q in b) - x, max(q[1] + q[3] for q in b) - y]
BX = {'keys': pad(union('k0', 'k4'), 1.2, .7), 'btn': pad(union('b0', 'b9'), .6, .3), 'sw': pad(lay['sw'], .3, .2), 'win': lay['win'], 'reel': pad(union('hubL', 'hubR'), .1), 'tw': lay['tw'], 'seekT': lay['seekT']}
if vol: BX['volT'] = lay['volT']
lay['box'] = BX; json.dump(lay, open(f'{OUT}/layout-{L}.json', 'w'), indent=0)
shot('test')
show(fobs, False); shot('base')
for i, p in enumerate((-.13, .35, .7, 1)): press_all(p); shot('keys%d' % i, BX['keys'])
for i, p in enumerate((.5, 1)): press_all(p); shot('btn%d' % i, BX['btn'])
press_all(0)
for i in range(1, 4): swk.location.x = SWD * i / 3; shot('sw%d' % i, BX['sw'])
swk.location.x = 0
for i in range(8):
    for h in hubs: h.rotation_euler.z = math.pi / 3 * i / 8
    shot('reel%d' % i, BX['reel'])
for h in hubs: h.rotation_euler.z = 0
for i in range(8): spool(i / 7); shot('tw%d' % i, BX['tw'])
spool(0); show(cass, False); shot('win', BX['win']); show(cass, True)
show(fobs, True); shot('seekT', BX['seekT'])
if vol: shot('volT', BX['volT'])

# продовження столу під магнітофоном (для довгого списку пісень): та сама камера, кадром нижче
S.render.use_border = S.render.use_crop_to_border = False; cd.shift_y -= sh_ / big; S.render.resolution_percentage = SCALE // 2; shot('ext')
# перевірка об'єму: звичайна камера збоку, без зсуву матриці
if 'persp' in ONLY:
    tg = Vector((W / 2, -H / 2 + (.4 if M else 0), 1)); cd.shift_x = cd.shift_y = 0; cd.lens = 50
    co.location = tg + (Vector((13, -30, 27)) if M else Vector((15, -29, 24))); co.rotation_euler = (tg - co.location).to_track_quat('-Z', 'Y').to_euler()
    S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = (900, 1000, 100) if M else (1280, 860, 100); shot('persp')

if ONLY == 'area':
    dg = bpy.context.evaluated_depsgraph_get()
    for o in C.objects:
        if o.type == 'CURVE' and o.data.materials[0] in (SHELL, METAL) and o.dimensions.x > 5 and o.dimensions.y > 1: me = o.evaluated_get(dg).to_mesh(); print('AREA', [round(x, 2) for x in o.dimensions], round(sum(f.area for f in me.polygons if f.normal.z > .99), 2))
