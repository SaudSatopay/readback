"""Readback's crime scene. One set of real-scale objects (1 unit = 10 cm), many camera shots.

    blender --background --python scene.py -- <shot> <output> <work folder> [samples=64 scale=100 frame=1 from=1 to=192 ...]
"""
import json
import math
import os
import sys

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
SHOT, OUT, WORK = args[:3]
OPT = dict(a.split("=", 1) for a in args[3:])
num = lambda k, d: float(OPT.get(k, d))
TEX = WORK + "/tex/"
R, TAU, FPS, LOOP = math.radians, math.tau, 24, 144

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "OPTIX"
prefs.get_devices()
for dev in prefs.devices:
    dev.use = dev.type == "OPTIX"
C = S.cycles
C.device, C.samples, C.use_denoising, C.denoiser = "GPU", int(num("samples", 64)), True, "OPENIMAGEDENOISE"
C.adaptive_threshold, C.sample_clamp_indirect, C.volume_bounces, C.max_bounces = 0.02, 3, 0, 8
S.render.use_persistent_data = True
S.view_settings.view_transform, S.view_settings.look = "AgX", "AgX - High Contrast"
S.view_settings.exposure = num("exposure", 0.1)
S.render.fps = FPS


# ---------------------------------------------------------------- materials
def lin(c):
    return tuple((v / 255 / 12.92 if v / 255 <= 0.04045 else ((v / 255 + 0.055) / 1.055) ** 2.4) for v in c) + (1,)


class Nodes:
    """Small helper so node trees read like formulas."""

    def __init__(self, name):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.t = self.mat.node_tree
        self.b = self.t.nodes["Principled BSDF"]
        self.out = self.t.nodes["Material Output"]

    def set(self, socket, v):
        if hasattr(v, "links"):
            self.t.links.new(v, socket)
        elif v is not None:
            socket.default_value = v

    def bsdf(self, **k):
        for name, v in k.items():
            self.set(self.b.inputs[name.replace("_", " ")], v)

    def math(self, op, a, b=None, c=None, clamp=False):
        n = self.t.nodes.new("ShaderNodeMath")
        n.operation, n.use_clamp = op, clamp
        for i, v in enumerate((a, b, c)):
            self.set(n.inputs[i], v)
        return n.outputs[0]

    def ramp(self, v, a, b, c=0.0, d=1.0):
        n = self.t.nodes.new("ShaderNodeMapRange")
        n.interpolation_type = "SMOOTHSTEP"
        for i, x in enumerate((v, a, b, c, d)):
            self.set(n.inputs[i], x)
        return n.outputs[0]

    def mix(self, f, a, b, colour=True):
        n = self.t.nodes.new("ShaderNodeMix")
        n.data_type = "RGBA" if colour else "FLOAT"
        i = (6, 7, 2) if colour else (2, 3, 0)
        self.set(n.inputs[0], f); self.set(n.inputs[i[0]], a); self.set(n.inputs[i[1]], b)
        return n.outputs[i[2]]

    def image(self, file, vec=None, colour=False, clip=False):
        n = self.t.nodes.new("ShaderNodeTexImage")
        n.image = bpy.data.images.load(TEX + file, check_existing=True)
        if not colour:
            n.image.colorspace_settings.name = "Non-Color"
        n.extension = "CLIP" if clip else "REPEAT"
        if vec:
            self.t.links.new(vec, n.inputs[0])
        return n.outputs[0]

    def noise(self, vec, scale, detail=3, rough=0.5):
        n = self.t.nodes.new("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value, n.inputs["Detail"].default_value, n.inputs["Roughness"].default_value = scale, detail, rough
        self.t.links.new(vec, n.inputs["Vector"])
        return n.outputs[0]

    def place(self, vec, scale=1.0, turn=0.0, move=(0, 0, 0)):
        n = self.t.nodes.new("ShaderNodeMapping")
        n.inputs["Scale"].default_value = (scale,) * 3 if isinstance(scale, (int, float)) else scale
        n.inputs["Rotation"].default_value = (0, 0, turn)
        n.inputs["Location"].default_value = move
        self.t.links.new(vec, n.inputs[0])
        return n.outputs[0]

    def coord(self, kind="UV"):
        return self.t.nodes.new("ShaderNodeTexCoord").outputs[kind]

    def position(self):
        return self.t.nodes.new("ShaderNodeNewGeometry").outputs["Position"]

    def bump(self, height, strength, distance, normal=None):
        n = self.t.nodes.new("ShaderNodeBump")
        self.set(n.inputs["Strength"], strength); self.set(n.inputs["Distance"], distance); self.set(n.inputs["Height"], height)
        if normal:
            self.t.links.new(normal, n.inputs["Normal"])
        return n.outputs[0]


def road_material(near, wet=0.5, marks=True):
    m = Nodes("road")
    p = m.position()
    uv = m.place(p, 1 / 15, 0.35, (0.13, 0.31, 0))
    height = m.image("asphalt_02/disp.png", uv)
    grit = m.noise(p, 13, 4, 0.62)
    height = m.math("ADD", m.math("MULTIPLY", height, 0.8), m.math("MULTIPLY", grit, 0.2))
    pool = m.math("ADD", m.noise(m.place(p, 1, 0, (3.1, num("pool", 7.7), 0)), 0.20, 2, 0.45), m.math("MULTIPLY", height, -0.13))
    pool = m.ramp(pool, 0.53 - 0.14 * wet, 0.56 - 0.12 * wet)
    diff = m.image("asphalt_02/diff.jpg", uv, True)
    dry = m.mix(0.62, diff, (0, 0, 0, 1))
    colour = m.mix(pool, dry, (0.006, 0.007, 0.009, 1))
    rough = m.mix(pool, m.math("MULTIPLY_ADD", m.image("asphalt_02/rough.jpg", uv), 0.55, 0.05), 0.03, False)
    if marks:
        flat = m.coord()
        top = m.ramp(height, 0.30, 0.50)                 # chalk and paint catch on the tops of the stones
        paint = m.math("MULTIPLY", m.image("paint.png", flat, clip=True), m.math("MULTIPLY_ADD", top, 0.75, 0.25))
        chalk = m.math("MULTIPLY", m.image("chalk.png", flat, clip=True), m.math("MULTIPLY_ADD", top, 0.85, 0.15))
        chalk = m.math("MULTIPLY", chalk, m.math("SUBTRACT", 1, m.math("MULTIPLY", pool, 0.55)))
        colour = m.mix(paint, colour, lin((226, 150, 10)))
        colour = m.mix(chalk, colour, (0.88, 0.87, 0.84, 1))
        dull = m.math("MAXIMUM", paint, chalk)
        rough = m.mix(m.math("MULTIPLY", dull, 0.8), rough, 0.9, False)
    level = m.mix(pool, height, 0.42, False)
    nrm = m.t.nodes.new("ShaderNodeNormalMap")
    m.set(nrm.inputs["Color"], m.image("asphalt_02/nor.jpg", uv))
    m.set(nrm.inputs["Strength"], m.math("MULTIPLY", m.math("SUBTRACT", 1, pool), 0.7))
    m.bsdf(Base_Color=colour, Roughness=rough, Normal=m.bump(level, 0.55, 0.05, nrm.outputs[0]), IOR=1.4)
    if near:
        dsp = m.t.nodes.new("ShaderNodeDisplacement")
        m.set(dsp.inputs["Height"], level); dsp.inputs["Midlevel"].default_value = 0.42; dsp.inputs["Scale"].default_value = 0.16
        m.t.links.new(dsp.outputs[0], m.out.inputs["Displacement"])
        m.mat.displacement_method = "BOTH"
    return m.mat


def plain(name, colour, rough=0.5, **k):
    m = Nodes(name)
    m.bsdf(Base_Color=lin(colour), Roughness=rough, **k)
    return m.mat


# ---------------------------------------------------------------- objects
def add(mesh, mats, smooth=False):
    o = bpy.data.objects.new(mesh.name, mesh)
    for x in mats:
        mesh.materials.append(x)
    if smooth:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    S.collection.objects.link(o)
    return o


def grid(name, xs, ys, z=lambda x, y: 0.0, at=None):
    v = [at(x, y) if at else (x, y, z(x, y)) for y in ys for x in xs]
    w = len(xs)
    f = [(j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i) for j in range(len(ys) - 1) for i in range(w - 1)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(v, [], f)
    uv = me.uv_layers.new()
    a, b, c, d = xs[0], xs[-1], ys[0], ys[-1]
    flat = [((xs[i % w] - a) / (b - a), (ys[i // w] - c) / (d - c)) for i in range(len(v))]
    co = [0.0] * (len(me.loops) * 2)
    for l in me.loops:
        co[l.index * 2], co[l.index * 2 + 1] = flat[l.vertex_index]
    uv.data.foreach_set("uv", co)
    return me


def road(wet=0.5, marks=True, focus=-3.0, step=0.018):
    """Ground with real relief, densest where the camera looks."""
    if "near" in bpy.data.objects:
        return
    step *= num("step", 1)
    ys, y = [], -8.0
    while y < 16:
        ys.append(y)
        y += step * (1 + 0.16 * max(0, abs(y - focus) - 2.5))
    ys.append(16.0)
    n = int(num("width", 1000))
    xs = [-12 + 24 * i / n for i in range(n + 1)]
    add(grid("near", xs, ys), [road_material(True, wet, marks)], True)
    far = add(grid("far", [-160, 160], [-60, 260]), [road_material(False, wet * num("far_wet", 1), False)])
    far.location.z = -0.035


def rounded(w, h, r, n=10):
    pts = []
    for cx, cy, a in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        pts += [(cx + r * math.cos(R(a + 90 * i / n)), cy + r * math.sin(R(a + 90 * i / n))) for i in range(n + 1)]
    return pts


def slab(name, pts, z0, z1, mat, bevel=0.0, uv=False):
    n = len(pts)
    me = bpy.data.meshes.new(name)
    me.from_pydata([(x, y, z0) for x, y in pts] + [(x, y, z1) for x, y in pts], [],
                   [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)])
    if uv:
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        lay = me.uv_layers.new()
        for l in me.loops:
            x, y, _ = me.vertices[l.vertex_index].co
            lay.data[l.index].uv = ((x - min(xs)) / (max(xs) - min(xs)), (y - min(ys)) / (max(ys) - min(ys)))
    o = add(me, [mat], True)
    if bevel:
        b = o.modifiers.new("b", "BEVEL"); b.width, b.segments, b.limit_method = bevel, 4, "ANGLE"
    return o


def group(name, parts, loc, rot):
    e = bpy.data.objects.new(name, None)
    S.collection.objects.link(e)
    for p in parts:
        p.parent = e
    e.location, e.rotation_euler = loc, rot
    return e


SCREENS = []                                             # every live screen in the shot, and what it shows


def phone(loc, turn, tilt=(0.02, -0.025), glow=1.0, screen="screen.png"):
    k = 1.25
    w, h = 0.76 * k, 1.60 * k
    metal = Nodes("metal"); p = metal.coord("Object")
    metal.bsdf(Base_Color=lin((150, 152, 158)), Metallic=1.0, Roughness=metal.math("MULTIPLY_ADD", metal.noise(metal.place(p, (3, 60, 60)), 2, 2), 0.25, 0.16))
    glass = Nodes("glass"); uv = glass.coord()
    pic = glass.image(screen, uv, True)
    smear = glass.image("smudge.png", glass.place(uv, (0.5, 1, 1)))
    line = glass.image("scratch.png", glass.place(uv, (0.6, 1.2, 1), 0.4))
    glass.bsdf(Base_Color=(0.004, 0.004, 0.005, 1), Roughness=glass.math("ADD", glass.math("MULTIPLY", smear, 0.55), 0.035), Emission_Color=pic, Emission_Strength=1.25 * glow,
               Normal=glass.bump(line, 0.05, 0.01), IOR=1.5)
    parts = [slab("body", rounded(w, h, 0.13 * k), 0, 0.085 * k, metal.mat, 0.022 * k),
             slab("rim", rounded(w - 0.02, h - 0.02, 0.12 * k), 0.08 * k, 0.0885 * k, plain("rim", (6, 6, 7), 0.25), 0.004),
             slab("screen", rounded(w - 0.075, h - 0.075, 0.10 * k), 0.088 * k, 0.0893 * k, glass.mat, 0, True)]
    for y, l in ((0.42, 0.2), (0.12, 0.13), (-0.03, 0.13)):
        b = slab("key", rounded(0.02, l, 0.008, 3), 0.03 * k, 0.06 * k, metal.mat); b.location = (w / 2 + 0.004, y * k, 0); parts.append(b)
    SCREENS.append((parts[2], screen))
    return group("phone", parts, loc, (tilt[0], tilt[1], R(turn)))


FACES = {}


def face_material(file):
    if file in FACES:
        return FACES[file]
    m = Nodes(file); uv = m.coord(); p = m.coord("Object")
    col = m.image(file + ".jpg", uv, True)
    scr = m.image("scratch.png", m.place(uv, 1.1, 0.7))
    sm = m.image("smudge.png", m.place(uv, 0.8, 0.2, (0.3, 0.1, 0)))
    ro = m.math("ADD", m.math("MULTIPLY_ADD", m.noise(p, 9, 4), 0.22, 0.22), m.math("MULTIPLY", sm, 0.4))
    m.bsdf(Base_Color=col, Roughness=ro, Subsurface_Weight=0.12, Subsurface_Radius=(0.5, 0.28, 0.05), Subsurface_Scale=0.08,
           Normal=m.bump(m.math("ADD", m.math("MULTIPLY", scr, 0.4), m.math("MULTIPLY", m.noise(p, 90, 2), 0.35)), 0.10, 0.012), Coat_Weight=0.15, Coat_Roughness=0.2)
    FACES[file] = m.mat
    return m.mat


def marker(number, loc, turn, striped=False, k=1.0, rot=None):
    """A folded plastic evidence marker with rounded corners, printed on both sides."""
    W, H, r, apex, lean = 1.12 * k, 1.36 * k, 0.07 * k, 0.05 * k, R(20)
    nx, half = 22, 46

    def at(u, v):                                       # u across, v along the unfolded sheet: -1 front foot, 0 fold, 1 back foot
        d = (1 - abs(v)) * H
        hw = W / 2 if d >= r else W / 2 - r + math.sqrt(max(0, r * r - (r - d) ** 2))
        s = math.copysign(math.sqrt((abs(v) * H) ** 2 + apex ** 2) - apex, v)     # soft fold
        bow = 0.012 * k * math.sin(math.pi * abs(v)) * (1 - (2 * u) ** 2)
        y = s * math.sin(lean) + math.copysign(bow, v or 1)
        return (u * 2 * hw * 1.0, y, H * math.cos(lean) - abs(s) * math.cos(lean))
    us = [-0.5 + i / nx for i in range(nx + 1)]
    vs = sorted({round(math.copysign(abs(t) ** 1.25, t), 6) for t in [-1 + i / half for i in range(2 * half + 1)]})
    me = grid(f"marker{number}", us, vs, at=at)
    lay = me.uv_layers[0]
    for l in me.loops:
        u, v = us[l.vertex_index % (nx + 1)], vs[l.vertex_index // (nx + 1)]
        lay.data[l.index].uv = (0.5 + u * (1 if v <= 0 else -1), 1 - abs(v))
    o = add(me, [face_material(("stripe_" if striped else "face_") + str(number))], True)
    s = o.modifiers.new("s", "SOLIDIFY"); s.thickness, s.offset = 0.032 * k, 0
    b = o.modifiers.new("b", "BEVEL"); b.width, b.segments, b.limit_method, b.angle_limit = 0.007 * k, 2, "ANGLE", R(50)
    o.location, o.rotation_euler = loc, rot or (0, 0, R(turn))
    return o


def tape(p0, p1, w=1.0, sag=0.3, phase=0.0, shift=0.02, name="tape", fallen=False):
    m = Nodes(name)
    uv = m.coord()
    col = m.image("tape.png", uv, True)
    m.bsdf(Base_Color=col, Roughness=m.math("MULTIPLY_ADD", m.noise(m.place(uv, (60, 4, 1)), 3, 3), 0.2, 0.22), Subsurface_Weight=0.2, Subsurface_Radius=(0.4, 0.3, 0.05),
           Subsurface_Scale=0.1, Normal=m.bump(m.noise(m.place(uv, (90, 3, 1)), 2.2, 3), 0.35, 0.03))
    n, rows = 240, 6
    a, b = Vector(p0), Vector(p1)
    along = (b - a); L = along.length; side = Vector((-along.y, along.x, 0)).normalized()

    def at(t, q):
        if fallen:                                      # lying on the road in loose folds
            c = a + along * t + side * (0.7 * math.sin(t * 6.5) + 0.12 * math.sin(t * 23))
            return tuple(c + side * (q * w) + Vector((0, 0, 0.05 + 0.13 * abs(math.sin(t * 15 + q)) ** 3)))
        c = a + along * t + Vector((0, 0, -sag * 4 * t * (1 - t)))
        flap = 0.16 * math.sin(t * 16 - phase) * math.sin(math.pi * t) + 0.07 * math.sin(t * 37 - 2 * phase)
        roll = 0.22 * math.sin(t * 7 + 0.6 - phase)
        c = c + side * flap + Vector((0, 0, 0.05 * math.sin(t * 21 - phase)))
        curl = 0.05 * math.sin(q * math.pi)
        return tuple(c + Vector((0, 0, math.cos(roll))) * (q * w) + side * (math.sin(roll) * q * w + curl))
    me = grid(name, [i / n for i in range(n + 1)], [-0.5 + i / rows for i in range(rows + 1)], at=at)
    o = add(me, [m.mat], True)
    for l in me.uv_layers[0].data:
        l.uv = (shift + l.uv[0] * L / (14 * w), l.uv[1])
    return o


# ---------------------------------------------------------------- light, haze, camera
def light(kind, loc, to, power, colour=(1, 1, 1), size=1.0, cone=60, blend=0.8, soft=0.25):
    l = bpy.data.lights.new(kind, kind)
    l.energy, l.color = power, colour
    if kind == "AREA":
        l.size = size
    if kind == "SPOT":
        l.spot_size, l.spot_blend, l.shadow_soft_size = R(cone), blend, soft
    o = bpy.data.objects.new("light", l)
    o.location = loc
    o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    S.collection.objects.link(o)
    return o


def bulb(loc, colour, strength, r=0.3):
    m = Nodes("bulb")
    m.bsdf(Base_Color=(0, 0, 0, 1), Emission_Color=colour + (1,), Emission_Strength=strength)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=20, ring_count=12)
    o = bpy.context.object
    o.data.materials.append(m.mat)
    return o


def haze(density, drift=0.0, size=(60, 90, 22), at=(0, 30, 10.5)):
    if not density:
        return
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    o = bpy.context.object
    o.scale = size
    m = Nodes("haze")
    m.t.nodes.remove(m.b)
    v = m.t.nodes.new("ShaderNodeVolumePrincipled")
    p = m.place(m.position(), (0.09, 0.05, 0.16), 0, (0.5 * math.cos(drift), 0.5 * math.sin(drift), 0.35 * math.sin(drift)))
    m.set(v.inputs["Density"], m.math("MULTIPLY", m.ramp(m.noise(p, 1.6, 3), 0.32, 0.72, 0.35, 1.5), density))
    v.inputs["Color"].default_value = (0.85, 0.9, 1, 1)
    v.inputs["Anisotropy"].default_value = 0.45
    m.t.links.new(v.outputs[0], m.out.inputs["Volume"])
    o.data.materials.append(m.mat)
    C.volume_step_rate = 4
    C.volume_max_steps = 128


def world(colour, strength):
    w = bpy.data.worlds.new("w"); S.world = w; w.use_nodes = True
    b = w.node_tree.nodes["Background"]; b.inputs[0].default_value, b.inputs[1].default_value = colour + (1,), strength


def sky(path, turn, strength):
    w = bpy.data.worlds.new("sky"); S.world = w; w.use_nodes = True
    t = w.node_tree; b = t.nodes["Background"]; b.inputs[1].default_value = strength
    e = t.nodes.new("ShaderNodeTexEnvironment"); e.image = bpy.data.images.load(path)
    m = t.nodes.new("ShaderNodeMapping"); m.inputs["Rotation"].default_value = (0, 0, R(turn))
    t.links.new(t.nodes.new("ShaderNodeTexCoord").outputs["Generated"], m.inputs[0]); t.links.new(m.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], b.inputs[0])


def camera(loc, to, lens, focus, stop, res, roll=0.0):
    c = bpy.data.cameras.new("cam")
    o = bpy.data.objects.new("cam", c)
    o.location = loc
    q = (Vector(to) - Vector(loc)).to_track_quat("-Z", "Y")
    o.rotation_euler = q.to_euler()
    o.rotation_euler.rotate_axis("Z", R(roll))
    c.lens, c.dof.use_dof = lens, stop > 0
    c.dof.focus_distance = (Vector(focus) - Vector(loc)).length
    c.dof.aperture_fstop, c.dof.aperture_blades, c.dof.aperture_ratio = stop, 0, 1.25
    c.clip_end = 600
    S.collection.objects.link(o)
    S.camera = o
    S.render.resolution_x, S.render.resolution_y = res
    S.render.resolution_percentage = int(num("scale", 100))
    return o


def night(red=1.0, blue=1.0, beam=1.0, fill=1.0):
    """Police red and blue from the sides, headlights from behind, a cool sky."""
    world((0.05, 0.09, 0.22), 0.10)
    light("AREA", (-15, 9, 3.4), (1, 0, 0.4), 7600 * blue, (0.03, 0.14, 1.0), 3.0)
    light("AREA", (15, 8, 3.4), (1, 0, 0.4), 4000 * red, (1.0, 0.02, 0.012), 3.0)
    light("SPOT", (7.5, 34, 5.2), (1.5, -2, 0), 9000 * beam, (1.0, 0.86, 0.66), cone=40, soft=0.4)
    light("SPOT", (11.0, 34, 5.2), (3.5, -2, 0), 7000 * beam, (1.0, 0.86, 0.66), cone=40, soft=0.4)
    light("SPOT", (6.5, -9, 6.5), (3.0, -1.2, 0.3), 1700 * fill, (1.0, 0.92, 0.82), cone=38, soft=0.7)


def street(red=1.0, blue=1.0):
    """Everything far away, seen only as soft discs of light."""
    for x in (7.5, 11.0):
        bulb((x, 36, 5.2), (1.0, 0.88, 0.7), 60, 0.42)
    bulb((7.6, 37, 9.2), (0.03, 0.13, 1.0), 26 * blue, 0.95); bulb((11.4, 37, 9.2), (1.0, 0.03, 0.015), 26 * red, 0.95)
    for i in range(7):
        bulb((-15 - 1.5 * i, 60 + 24 * i, 31), (1.0, 0.5, 0.16), 26, 0.8); bulb((23 + 2.5 * i, 66 + 24 * i, 31), (1.0, 0.55, 0.2), 24, 0.8)
    for x, y, z, c in ((-26, 130, 16, (1, .7, .4)), (-20, 134, 9, (1, .8, .5)), (-9, 150, 13, (.5, .75, 1)), (3, 160, 9, (1, .7, .4)), (17, 150, 17, (1, .75, .45)), (30, 140, 11, (.4, 1, .6))):
        bulb((x, y, z), c, 12, 0.9)


# ---------------------------------------------------------------- shots
def hero(f):
    """f counts frames. 1 to 48: the markers drop. 49 to 192: a loop."""
    t = TAU * (f - 49) / LOOP
    beat = lambda p: 0.30 + 1.25 * max(0.0, math.cos(2 * t + p)) ** 2.2           # two sweeps in each loop
    red, blue = beat(0), beat(math.pi / 2)
    night(red, blue); street(0.4 + red, 0.4 + blue)
    haze(num("haze", 0.006), t)
    road(0.55, True, -2.6)
    phone((1.72, -3.05, 0.10), 9, (0.13, -0.035), 1.0)
    drops = [(1, (3.75, -0.75), -15, False), (2, (1.15, 2.1), 8, False), (3, (3.35, 5.4), -12, False), (4, (1.75, 9.0), 6, False), (5, (6.9, 9.8), -12, False)]
    for i, (n, (x, y), turn, st) in enumerate(drops):
        s = (f - 1) / FPS - 0.10 - 0.17 * i                                       # seconds since this one was let go
        fall, z, wob = 0.42, 0.0, 0.0
        if s < fall:
            z = 9.0 * (1 - max(0, s) / fall) * (1 + max(0, s) / fall)
            wob = 0.16 * (1 - max(0, s) / fall)
        elif s < fall + 0.26:
            q = (s - fall) / 0.26; z = 0.36 * 4 * q * (1 - q); wob = -0.05 * (1 - q)
        elif s < fall + 0.40:
            q = (s - fall - 0.26) / 0.14; z = 0.06 * 4 * q * (1 - q)
        marker(n, (x, y, 0.03 + z), turn, st, 1.0, (wob, wob * 0.6, R(turn) + wob))
    tape((-13, 14.2, 3.3), (15, 12.2, 2.9), 1.05, 0.7, t)
    push = 0.35 * (1 - min(1, (f - 1) / 48)) ** 3
    loc = (0.92 + 0.035 * math.sin(t), -8.15 - push + 0.02 * math.cos(t), 2.30 + 0.022 * math.sin(2 * t))
    camera(loc, (0.86 + 0.02 * math.cos(t), 0.0, 0.40), 31, (1.8, -2.8, 0.2), num("stop", 0.34), (1920, 1080), 0.10 * math.sin(t))


def torches(k):
    """Five markers in the dark, seen from the road. The first k are lit by a torch from above."""
    world((0.05, 0.09, 0.22), 0.05)
    light("AREA", (-15, 9, 3.4), (1, 0, 0.4), 900, (0.03, 0.14, 1.0), 3.0)
    light("AREA", (15, 8, 3.4), (1, 0, 0.4), 620, (1.0, 0.02, 0.012), 3.0)
    light("SPOT", (0, 26, 5), (0, 0, 0), 1500, (0.55, 0.7, 1.0), cone=50, soft=0.5)
    street(0.35, 0.35)
    haze(0.016, 0.8)
    road(0.62, False, -1.5)
    spots = [(-4.5, 0.9, 13), (-2.3, 0.1, 7), (0.0, -0.25, 0), (2.3, 0.1, -7), (4.5, 0.9, -13)]
    for i, (x, y, turn) in enumerate(spots):
        marker(i + 1, (x, y, 0.03), turn)
        if i < k:
            light("SPOT", (x * 1.12 + 0.6, y - 2.6, 9.5), (x, y - 0.05, 0.55), 3400, (1.0, 0.93, 0.80), cone=23, blend=0.45, soft=0.05)
    camera((0, -9.6, 1.05), (0, 0, 2.05), 34, (0, -0.4, 0.7), 0.55, (1920, 1080))


ANGLES = [                                              # camera, lens, marker turn: a different angle each time
    ((-2.5, -4.3, 0.62), 40, -26), ((2.6, -4.4, 1.45), 42, 24), ((-0.8, -5.0, 0.40), 38, -6), ((1.9, -3.7, 2.7), 38, 22), ((-3.3, -3.6, 1.9), 42, -34), ((0.9, -4.7, 0.75), 44, 12),
]


def closeup(n):
    """One marker, near enough to read its measuring scale."""
    striped = OPT.get("striped") == "1"
    loc, lens, turn = ANGLES[(n - 1) % len(ANGLES)]
    side = -1 if loc[0] < 0 else 1
    heart = Vector((0, 0, 0.70 if loc[2] < 2 else 0.52))
    ahead = heart - Vector(loc)
    right = ahead.cross(Vector((0, 0, 1))).normalized()
    # Aim left of the marker, so it stands on the right third and the words get the dark side.
    to = heart - right * ahead.length * 36 / lens * 0.20
    world((0.05, 0.09, 0.22), 0.08)
    light("AREA", (-9, 5, 2.6), (0, 0, 0.5), 2300, (0.03, 0.14, 1.0), 2.0)
    light("AREA", (9, 4, 2.6), (0, 0, 0.5), 1500, (1.0, 0.02, 0.012), 2.0)
    light("SPOT", (3.5 * side, 14, 3.6), (0, 0, 0.4), 3000, (1.0, 0.86, 0.66), cone=40, soft=0.3)
    light("SPOT", (loc[0] + 1.2 * side, loc[1] - 1.5, 4.8), (0, 0, 0.55), 620, (1.0, 0.93, 0.82), cone=34, soft=0.35)
    street(1.0, 1.0)
    haze(0.008, n)
    road(0.5, False, -0.8)
    marker(n, (0, 0, 0.03), turn, striped)
    for j, (x, y) in enumerate(((-3.6, 6.5), (3.9, 7.8), (0.8, 11.5))):
        marker((n + j) % 12 + 1, (x, y, 0.03), 12 - 11 * j)
    tape((-13, 15, 3.4), (15, 13, 3.0), 1.05, 0.7, n)
    camera(loc, to, lens, (0, -0.2, 0.6), 0.18, (1920, 1080), 1.6 * side)


def ruler(_):
    """Macro of the measuring scale on a marker's foot."""
    world((0.05, 0.09, 0.22), 0.08)
    light("AREA", (-7, 4, 2.4), (0, 0, 0.3), 1700, (0.03, 0.14, 1.0), 1.5)
    light("AREA", (7, 3, 2.4), (0, 0, 0.3), 900, (1.0, 0.02, 0.012), 1.5)
    light("SPOT", (-1.8, -4.2, 3.4), (0.1, 0, 0.2), 420, (1.0, 0.92, 0.8), cone=22, soft=0.15)
    street(); haze(0.006, 2)
    road(0.5, False, -0.6)
    marker(5, (0, 0, 0.03), -16)
    camera((-0.75, -1.95, 0.40), (0.30, -0.1, 0.27), 50, (0.0, -0.50, 0.12), 0.10, (1920, 1080), -3)


def dawn(_):
    """Everything is settled: first light, markers knocked flat, tape on the ground."""
    sky(OPT["sky"], num("turn", 200), num("sky_power", 0.55))
    light("SUN", (0, 0, 10), (-3.2, -9.5, 0), 2.2, (1.0, 0.72, 0.45))
    bpy.data.lights[-1].angle = R(1.2)
    haze(0.0075, 1.0)
    road(0.36, True, -2.6)
    phone((1.72, -3.05, 0.10), 9, (0.13, -0.035), 1.0, "screen_done.png")
    flat = [(1, (3.9, -0.6, 0.12), (R(-86), 0.06, R(-28))), (2, (0.9, 2.4, 0.12), (R(-87), 0.04, R(22))), (3, (3.6, 5.6, 0.12), (R(-88), 0, R(-50))), (4, (1.6, 9.0, 0.12), (R(-88), 0, R(10)))]
    for n, loc, rot in flat:
        marker(n, loc, 0, rot=rot)
    tape((-7.5, 5.2, 0), (9.5, 2.2, 0), 0.95, fallen=True)
    camera((0.92, -8.15, 2.30), (0.86, 0.0, 0.40), 31, (1.8, -2.8, 0.2), 0.5, (1920, 1080))


# ---- things that lie on the brief screen, photographed from straight above on nothing ----
def overhead(w, h, px, z=20):
    c = bpy.data.cameras.new("top"); o = bpy.data.objects.new("top", c)
    o.location = (0, 0, z); c.type = "ORTHO"; c.ortho_scale = max(w, h)
    S.collection.objects.link(o); S.camera = o
    S.render.resolution_x, S.render.resolution_y = int(w * px), int(h * px)
    S.render.resolution_percentage = int(num("scale", 100))


def desk(_):
    """The road from straight above, with pools of light. The brief screen lies on this."""
    world((0.05, 0.09, 0.22), 0.10)
    light("AREA", (-13, 3, 4), (-2, 0, 0), 2600, (0.03, 0.14, 1.0), 3); light("AREA", (13, 3, 4), (3, 0, 0), 1700, (1.0, 0.02, 0.012), 3)
    light("SPOT", (0.5, -5, 13), (0.3, 0, 0), 2300, (1.0, 0.92, 0.8), cone=62, soft=0.6)
    road(0.16, False, 0, 0.02)
    overhead(16, 10, 150)


def lamp(power=1.0):
    world((0.9, 0.93, 1.0), 0.42 * power)
    light("AREA", (-7, 6, 5.5), (0, 0, 0), 620 * power, (1.0, 0.96, 0.9), 1.6)


def sheet_of(kind):
    """Paper with a real curl, soft folds and visible fibre."""
    yellow = kind == "pad"
    W, H = 4.0, 9.0
    m = Nodes(kind)
    p = m.position()
    fibre = m.math("ADD", m.math("MULTIPLY", m.noise(m.place(p, (1, 1, 1)), 55, 5, 0.7), 0.6), m.math("MULTIPLY", m.noise(m.place(p, (6, 1, 1), 0.5), 26, 3), 0.4))
    fold = m.noise(p, 0.55, 2, 0.4)
    base = lin((250, 190, 8)) if yellow else lin((240, 236, 226))
    dark = lin((226, 160, 0)) if yellow else lin((214, 207, 192))
    spot = m.ramp(m.noise(m.place(p, 1, 0, (4, 2, 0)), 0.8, 5, 0.6), 0.52, 0.8)
    m.bsdf(Base_Color=m.mix(m.math("ADD", m.math("MULTIPLY", spot, 0.5), m.math("MULTIPLY", m.ramp(fibre, 0.35, 0.7), 0.22)), base, dark), Roughness=0.86,
           Normal=m.bump(m.math("ADD", m.math("MULTIPLY", fibre, 0.10), m.math("MULTIPLY", fold, 0.8)), 0.55, 0.35))
    nx, ny = 90, 720
    import random
    rnd = random.Random(4 if yellow else 9)
    jag = [rnd.uniform(-1, 1) for _ in range(nx + 1)]

    def at(u, v):
        x, y = (u - 0.5) * W, (v - 0.5) * H
        if yellow and v > 0.999:
            y += 0.035 * jag[int(round(u * nx))]                      # torn along the top
        edge = max(0, abs(u - 0.5) * 2 - 0.6) / 0.4
        third = (v * 3) % 1                                            # folded in three, as if carried in a pocket
        panel = 0.20 * math.sin(math.pi * third) ** 0.7
        crease = -0.045 * sum(math.exp(-(((v - c) * H) / 0.028) ** 2) for c in (1 / 3, 2 / 3))
        corner = 0.42 * max(0, (u - 0.80) / 0.20) ** 2 * max(0, (0.07 - v) / 0.07) ** 2
        ripple = 0.018 * math.sin(u * 9 + v * 31) * math.sin(v * 17 + 2 * u)
        return (x, y, 0.05 + (0 if yellow else panel + crease) + 0.07 * edge ** 3 + corner + ripple)
    o = add(grid(kind, [i / nx for i in range(nx + 1)], [i / ny for i in range(ny + 1)], at=at), [m.mat], True)
    lamp(1.75)
    S.render.film_transparent = True
    overhead(W + 0.16, H + 0.16, 250)


def tag(_):
    """A manila evidence tag, made of thick worn card, with two cut corners."""
    W, H, cut = 5.0, 5.4, 0.62
    m = Nodes("card")
    p = m.position()
    fibre = m.math("ADD", m.math("MULTIPLY", m.noise(p, 48, 5, 0.7), 0.6), m.math("MULTIPLY", m.noise(m.place(p, (1, 7, 1)), 14, 3), 0.4))
    stain = m.ramp(m.noise(m.place(p, 1, 0, (9, 4, 0)), 0.7, 5, 0.6), 0.50, 0.78)
    m.bsdf(Base_Color=m.mix(m.math("ADD", m.math("MULTIPLY", stain, 0.45), m.math("MULTIPLY", m.ramp(fibre, 0.35, 0.7), 0.25)), lin((232, 197, 140)), lin((203, 160, 98))), Roughness=0.82,
           Normal=m.bump(m.math("ADD", m.math("MULTIPLY", fibre, 0.12), m.math("MULTIPLY", m.noise(p, 0.5, 2), 0.7)), 0.5, 0.3))
    x, y = W / 2, H / 2
    slab("tag", [(-x, -y), (x, -y), (x, y - cut), (x - cut, y), (-x + cut, y), (-x, y - cut)], 0, 0.05, m.mat, 0.018)
    lamp(1.45)
    S.render.film_transparent = True
    overhead(W + 0.16, H + 0.16, 200)


def eyelet(_):
    """The metal ring in the tag, with twine running off the top."""
    card = plain("ring", (190, 118, 60), 0.75)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.30, minor_radius=0.075, major_segments=64, minor_segments=20, location=(0, 0, 0.05))
    ring = bpy.context.object; ring.scale.z = 0.55; bpy.ops.object.shade_smooth()
    ring.data.materials.append(plain("brass", (196, 160, 92), 0.28, Metallic=1.0))
    bpy.ops.mesh.primitive_cylinder_add(radius=0.25, depth=0.02, location=(0, 0, 0.012)); bpy.context.object.data.materials.append(plain("hole", (10, 10, 12), 0.9))
    bpy.ops.mesh.primitive_torus_add(major_radius=0.47, minor_radius=0.10, major_segments=64, location=(0, 0, 0.005)); w = bpy.context.object; w.scale.z = 0.12; w.data.materials.append(card)
    m = Nodes("twine"); q = m.position()
    m.bsdf(Base_Color=m.mix(m.noise(q, 30, 3), lin((226, 214, 188)), lin((168, 148, 112))), Roughness=0.95)
    for k in (0, 1):                                    # two strands, each of three twisted threads
        for j in range(3):
            c = bpy.data.curves.new("s", "CURVE"); c.dimensions = "3D"; c.bevel_depth = 0.036; c.bevel_resolution = 4
            pts = []
            for i in range(120):
                t = i / 119; a = t * 62 + j * TAU / 3
                x = (0.06 + 0.42 * t ** 1.3) * (1 if k else -1) + 0.10 * math.sin(t * 7 + k * 2) * t
                pts.append((x + 0.034 * math.cos(a), 0.10 + 2.3 * t, 0.16 + 0.05 * math.sin(t * 5) + 0.034 * math.sin(a)))
            sp = c.splines.new("POLY"); sp.points.add(len(pts) - 1)
            for pt, v in zip(sp.points, pts):
                pt.co = (*v, 1)
            o = bpy.data.objects.new("s", c); c.materials.append(m.mat); S.collection.objects.link(o)
    lamp(1.2)
    S.render.film_transparent = True
    overhead(1.9, 3.2, 150)
    S.camera.location.y = 0.95


def handset(_):
    """The client's phone, big enough to read a message on."""
    W, H, r = 4.0, 8.2, 0.62
    metal = Nodes("metal"); p = metal.coord("Object")
    metal.bsdf(Base_Color=lin((150, 152, 158)), Metallic=1.0, Roughness=metal.math("MULTIPLY_ADD", metal.noise(metal.place(p, (3, 40, 40)), 2, 2), 0.2, 0.2))
    glass = Nodes("glass"); uv = glass.coord()
    glass.bsdf(Base_Color=(0.004, 0.0045, 0.006, 1), Roughness=glass.math("MULTIPLY_ADD", glass.image("smudge.png", uv), 0.5, 0.06), Normal=glass.bump(glass.image("scratch.png", uv), 0.06, 0.01))
    slab("body", rounded(W, H, r), 0, 0.4, metal.mat, 0.10)
    slab("rim", rounded(W - 0.10, H - 0.10, r - 0.05), 0.38, 0.425, plain("rim", (7, 7, 8), 0.3), 0.02)
    top = slab("screen", rounded(W - 0.30, H - 0.30, r - 0.14), 0.42, 0.43, glass.mat, 0, True)
    top.data.polygons.foreach_set("use_smooth", [False] * len(top.data.polygons))
    lamp(0.75)
    light("AREA", (-9, 0, 2.2), (0, 0, 0.3), 260, (0.1, 0.25, 1.0), 4); light("AREA", (9, 1, 2.2), (0, 0, 0.3), 160, (1.0, 0.1, 0.06), 4)
    S.render.film_transparent = True
    overhead(W + 0.16, H + 0.16, 250)


def sprite(n):
    """One small marker with no background, for lists and buttons."""
    lamp(1.05)
    light("AREA", (0, -6, 3.5), (0, 0, 0.6), 260, (1.0, 0.95, 0.88), 2.0)
    marker(n, (0, 0, 0), -14, OPT.get("striped") == "1")
    S.render.film_transparent = True
    camera((0, -7.2, 2.6), (0, 0, 0.62), 118, (0, -0.3, 0.6), 0, (220, 220))


def laptop(loc, turn, screen, lean=74, glow=1.0):
    """An open laptop with a live screen. The keys are real, so the screen can light them."""
    w, d, h = 3.12, 2.14, 2.04
    shell = Nodes("shell"); p = shell.coord("Object")
    shell.bsdf(Base_Color=lin((74, 76, 82)), Metallic=1.0, Roughness=shell.math("MULTIPLY_ADD", shell.noise(p, 40, 4), 0.18, 0.26), Normal=shell.bump(shell.noise(p, 300, 2), 0.08, 0.004))
    keys, well = plain("keys", (13, 13, 15), 0.42), plain("well", (6, 6, 7), 0.7)
    base = [slab("base", rounded(w, d, 0.13), 0, 0.105, shell.mat, 0.02), slab("well", rounded(2.72, 1.02, 0.04), 0.104, 0.1065, well)]
    base[1].location.y = 0.34
    pad = slab("trackpad", rounded(1.12, 0.66, 0.05), 0.104, 0.1075, shell.mat, 0.002); pad.location.y = -0.62; base.append(pad)
    for r in range(6):
        n = 14 if r else 13
        for c in range(n):
            if r == 5 and 4 <= c <= 8:
                continue
            k = slab("key", rounded(2.66 / n - 0.026, 0.142, 0.018, 3), 0.106, 0.122, keys, 0.003)
            k.location = (-1.33 + 2.66 / n * (c + 0.5), 0.34 + 0.415 - 0.166 * r, 0); base.append(k)
    space = slab("space", rounded(0.92, 0.142, 0.018, 3), 0.106, 0.122, keys, 0.003); space.location = (0, 0.34 - 0.415, 0); base.append(space)
    glass = Nodes("display"); uv = glass.coord()
    glass.bsdf(Base_Color=(0.004, 0.004, 0.005, 1), Roughness=glass.math("ADD", glass.math("MULTIPLY", glass.image("smudge.png", glass.place(uv, 0.7)), 0.3), 0.09),
               Emission_Color=glass.image(screen, uv, True), Emission_Strength=glow, IOR=1.5)
    up = lambda pts: [(x, y + h / 2) for x, y in pts]
    lid = [slab("lid", up(rounded(w, h, 0.13)), -0.055, 0, shell.mat, 0.015), slab("bezel", up(rounded(w - 0.03, h - 0.03, 0.115)), 0, 0.004, plain("bezel", (4, 4, 5), 0.2)),
           slab("display", up(rounded(w - 0.13, (w - 0.13) / 1.6, 0.05)), 0.004, 0.006, glass.mat, 0, True)]
    SCREENS.append((lid[2], screen))
    hinge = group("hinge", lid, (0, d / 2 - 0.03, 0.10), (R(lean), 0, 0))
    return group("laptop", base + [hinge], loc, (0, 0, R(turn)))


def stand(x, y, turn, screen, lean=72, glow=1.0):
    """A phone standing on its lower edge, leaning back a little."""
    return phone((x, y, 1.0 * math.sin(R(lean)) + 0.045), turn, (R(lean), 0), glow, screen)


def stage(red=1.0, blue=1.0):
    """The night road, lit for something that has a screen of its own."""
    world((0.05, 0.09, 0.22), 0.07)
    light("AREA", (-13, 7, 3.0), (0, 0, 0.6), 4200 * blue, (0.03, 0.14, 1.0), 2.6)
    light("AREA", (13, 6, 3.0), (0, 0, 0.6), 2700 * red, (1.0, 0.02, 0.012), 2.6)
    light("SPOT", (6.5, 26, 5.0), (0.5, -2, 0), 6200, (1.0, 0.86, 0.66), cone=42, soft=0.4)
    light("SPOT", (2.5, -8, 7.5), (0.4, -0.4, 0.4), 620, (1.0, 0.93, 0.84), cone=40, soft=0.8).visible_glossy = False      # no lamp in the glass
    street(1.1, 1.0)
    haze(0.007, 0.6)
    road(0.6, False, -1.6)


def glare():
    """One street lamp behind the camera for each screen, placed so that a soft band of light crosses the glass."""
    bpy.context.view_layer.update()
    eye = S.camera.matrix_world.translation
    for o, _ in SCREENS:
        for p in o.data.polygons:
            p.use_smooth = False                        # real glass is flat, so it mirrors like a window
        vs = [v.co for v in o.data.vertices]
        w, top, low = max(v.x for v in vs), max(v.y for v in vs), min(v.y for v in vs)
        at = o.matrix_world @ Vector((w * 0.34, low + (top - low) * 0.60, max(v.z for v in vs)))
        n = (o.matrix_world.to_3x3() @ Vector((0, 0, 1))).normalized()
        d = (at - eye).normalized()
        away = d - 2 * d.dot(n) * n
        side = away.cross(Vector((0, 0, 1))).normalized()
        for shift, wide, power in ((0, 1.25, 150), (1.35, 0.32, 34)):
            spot = at + away * 18 - side * shift
            lamp_ = light("AREA", spot, at, power, (0.78, 0.88, 1.0))
            lamp_.data.shape, lamp_.data.size, lamp_.data.size_y = "RECTANGLE", wide, 15
            lamp_.rotation_euler.rotate_axis("Z", R(32))
            lamp_.visible_diffuse = False


def devices(n):
    """The product: a laptop and a phone on the road, showing real screenshots."""
    stage()
    glow = num("glow", 1)
    a, b = (("pc-walk1.png", "ph-walk5.png"), ("pc-brief.png", "ph-reply.png"))[n - 1]
    laptop((-0.35, 0.35, 0.035), 11, a, 75, glow)
    stand(2.25, -0.55, -15, b, glow=glow)
    marker(1, (3.75, 1.9, 0.03), -14); marker(2, (-3.7, 3.4, 0.03), 16); marker(3, (0.9, 5.6, 0.03), 5)
    tape((-13, 11, 3.6), (15, 10, 3.2), 1.0, 0.7, 1)
    camera((0.35, -7.3, 1.75), (0.42, 0, 1.02), 40, (-0.2, 0.7, 1.0), 0.75, (2560, 1440))
    glare()


def trio(_):
    """Three steps on three phones."""
    stage(0.8, 0.8)
    for x, y, turn, pic in ((-2.35, 0.15, 13, "ph-start.png"), (0, -0.25, 0, "ph-walk1.png"), (2.35, 0.15, -13, "ph-reply.png")):
        stand(x, y, turn, pic, 77, num("glow", 1))
    marker(4, (-4.6, 3.6, 0.03), 18); marker(5, (4.5, 3.9, 0.03), -14)
    tape((-13, 11, 3.6), (15, 10, 3.2), 1.0, 0.7, 2)
    camera((0, -7.6, 1.35), (0, 0, 1.02), 42, (0, -0.3, 1.0), 0.8, (2560, 1440))
    glare()


SHOTS = {"hero": hero, "torches": torches, "closeup": closeup, "ruler": ruler, "dawn": dawn, "desk": desk, "paper": lambda _: sheet_of("paper"), "pad": lambda _: sheet_of("pad"),
         "handset": handset, "sprite": sprite, "tag": tag, "eyelet": eyelet, "devices": devices, "trio": trio}


def render(path):
    S.render.image_settings.file_format = "PNG" if path.endswith(".png") else "JPEG"
    S.render.image_settings.color_mode = "RGBA" if S.render.film_transparent else "RGB"
    S.render.image_settings.quality = 96
    S.render.filepath = path
    bpy.ops.render.render(write_still=True)
    if SHOT == "batch" and SCREENS:                     # where each screen sits in the picture, for screens.py
        found = []
        for o, file in SCREENS:
            x, y, z = (max(v.co[i] for v in o.data.vertices) for i in range(3))
            low = min(v.co.y for v in o.data.vertices)
            spots = [world_to_camera_view(S, S.camera, o.matrix_world @ Vector(c)) for c in ((-x, y, z), (x, y, z), (x, low, z), (-x, low, z))]
            found.append({"file": file, "corners": [(p.x, 1 - p.y) for p in spots]})
        with open(path + ".json", "w") as out:
            json.dump(found, out)


def clear(keep=()):
    """Empties the scene. The road is slow to build, so a film keeps it between frames."""
    for o in list(S.collection.all_objects):
        if o.name not in keep:
            bpy.data.objects.remove(o, do_unlink=True)
    if keep:
        for d in (bpy.data.meshes, bpy.data.lights, bpy.data.cameras):
            for x in list(d):
                if not x.users:
                    d.remove(x)
        return
    for d in (bpy.data.meshes, bpy.data.lights, bpy.data.cameras, bpy.data.materials):
        for x in list(d):
            d.remove(x)
    FACES.clear()


if __name__ == "__main__":
    if SHOT == "batch":                                 # OUT is a folder. Jobs: shot:frame[:striped]:file
        for job in OPT["jobs"].split(","):
            shot, f, striped, name = job.split(":")
            if os.path.exists(f"{OUT}/{name}"):
                continue
            OPT["striped"] = striped
            clear(); SCREENS.clear(); S.render.film_transparent = False
            SHOTS[shot](int(f))
            render(f"{OUT}/{name}")
    elif "to" in OPT:                                   # a film: OUT is a folder, finished frames are skipped
        for f in range(int(num("from", 1)), int(num("to", 1)) + 1):
            path = f"{OUT}/{f:04d}.jpg"
            if os.path.exists(path):
                continue
            clear(("near", "far"))
            SHOTS[SHOT](f)
            render(path)
    else:
        SHOTS[SHOT](int(num("frame", 0)))
        render(OUT)
    print("SAVED", OUT)
