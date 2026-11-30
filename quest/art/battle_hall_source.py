"""Rebuild the battle scene and its pixel-art background with Blender 5.

blender -b --factory-startup --python quest/art/battle_hall_source.py
"""

import math
from pathlib import Path
import random
import struct
import zlib

import bpy
import numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector


HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "assets" / "bestiary" / "ruined-hall.png"
W, H = 384, 160
rng = random.Random(82743)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def srgb(value):
    return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4


def material(name, color, *, roughness=0.89, emission=0):
    rgb = [srgb(v / 255) for v in bytes.fromhex(color)]
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, 1)
    m.use_nodes = True
    shader = m.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*rgb, 1)
    shader.inputs["Roughness"].default_value = roughness
    if emission:
        shader.inputs["Emission Color"].default_value = (*rgb, 1)
        shader.inputs["Emission Strength"].default_value = emission
    return m


def palette(name, values):
    return [material(f"{name} {i + 1}", c) for i, c in enumerate(values.split())]


flag = palette("Worn floor flags", "53616b 59666b 58666c 646e6b 53616a 626764 5a6567")
basalt = palette("Fractured basalt", "333c49 313b47 3a434f 3b4551 44505a 38424e 414955")
ashlar = palette("Mortared stone", "515961 4e595f 586068 606866 4f5960 5e6868 48515a")
sand = palette("Arch mouldings", "797c76 78796d 6d7777 6b706d 77776d 606b6e")
greens = palette("Ivy leaves", "233e39 385648 45614c 62754c 526c51 68875f")
moss = palette("Recess moss", "33443d 495442 4d5e4d")
stem = material("Ivy stems", "665942")
mortar = material("Joints in shadow", "273037")
bronze = palette("Blackened bronze", "534c42 786744 8b784c 414242")
damp = material("Rainwater", "3b4c52", roughness=0.28)
fire_outer = material("Ember envelope", "ef6f24", emission=2)
fire_center = material("Golden flame", "ffb339", emission=3)
fire_hot = material("White coal", "ffdf81", emission=4)
rift = material("Faint distant opening", "476475", emission=0.11)


def weather(materials, scale):
    # World-space patterns run continuously over a course of individually cut stones.
    for mat in materials:
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        shader = nodes.get("Principled BSDF")
        color = np.array(mat.diffuse_color[:3])
        coords = nodes.new("ShaderNodeNewGeometry")
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = scale
        noise.inputs["Detail"].default_value = 3.0
        noise.inputs["Roughness"].default_value = 0.67
        links.new(coords.outputs["Position"], noise.inputs["Vector"])
        variation = nodes.new("ShaderNodeValToRGB")
        low, high = variation.color_ramp.elements
        low.position = 0.28
        low.color = (*list(color * np.array([0.56, 0.63, 0.66])), 1)
        high.position = 0.72
        high.color = (*list(color * np.array([1.25, 1.22, 1.13])), 1)
        links.new(noise.outputs["Fac"], variation.inputs["Fac"])
        links.new(variation.outputs["Color"], shader.inputs["Base Color"])
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.24
        bump.inputs["Distance"].default_value = 0.10
        links.new(noise.outputs["Fac"], bump.inputs["Height"])
        links.new(bump.outputs["Normal"], shader.inputs["Normal"])


weather(flag, 2.2)
weather(ashlar, 3.7)
weather(sand, 3.1)
weather(basalt, 1.7)


class Geometry:
    """Store editable meshes by architectural feature, with shared materials."""

    def __init__(self, name):
        self.name, self.verts, self.faces, self.slots, self.indices = name, [], [], [], []

    def add(self, verts, faces, mat):
        if mat not in self.slots:
            self.slots.append(mat)
        offset = len(self.verts)
        self.verts.extend(verts)
        for face in faces:
            self.faces.append(tuple(offset + i for i in face))
            self.indices.append(self.slots.index(mat))

    def finish(self):
        data = bpy.data.meshes.new(self.name)
        data.from_pydata(self.verts, [], self.faces)
        data.materials.clear()
        for mat in self.slots:
            data.materials.append(mat)
        data.polygons.foreach_set("material_index", self.indices)
        data.update()
        obj = bpy.data.objects.new(self.name, data)
        scene.collection.objects.link(obj)


def rings(group, loops, mat):
    n = len(loops[0])
    faces = [tuple(reversed(range(n)))]
    for row in range(len(loops) - 1):
        for i in range(n):
            j = (i + 1) % n
            faces.append((row * n + i, row * n + j, (row + 1) * n + j, (row + 1) * n + i))
    faces.append(tuple(range((len(loops) - 1) * n, len(loops) * n)))
    group.add([p for loop in loops for p in loop], faces, mat)


def block(group, x, y, z, w, d, h, mat, angle=0, wear=0.07):
    """Eight uneven corners and a bevel along the top catch grazing torchlight."""
    a, b = w * 0.5, d * 0.5
    cut = min(w, d) * wear
    c = [cut * rng.uniform(0.55, 1.6) for _ in range(8)]
    xy = [
        (-a + c[0], -b),
        (a - c[1], -b),
        (a, -b + c[2]),
        (a, b - c[3]),
        (a - c[4], b),
        (-a + c[5], b),
        (-a, b - c[6]),
        (-a, -b + c[7]),
    ]
    ca, sa = math.cos(angle), math.sin(angle)
    bevel = min(0.065, h * 0.21, d * 0.13, w * 0.11)
    loops = []
    for delta, scale in [(0, 0.97), (h - bevel, 1), (h, 0.95)]:
        loops.append(
            [(x + (u * ca - v * sa) * scale, y + (u * sa + v * ca) * scale, z + delta) for u, v in xy]
        )
    rings(group, loops, mat)


def splinter(group, x, y, z, w, d, h, mat):
    n = rng.choice([5, 6, 7])
    seed = rng.random() * math.tau
    shape = [
        (
            math.cos(seed + i * math.tau / n) * w * rng.uniform(0.82, 1.1),
            math.sin(seed + i * math.tau / n) * d * rng.uniform(0.82, 1.1),
        )
        for i in range(n)
    ]
    dx, dy = rng.uniform(-0.22, 0.22) * w, rng.uniform(-0.16, 0.16) * d
    low = [(x + u * 0.82, y + v * 0.82, z) for u, v in shape]
    sides = [(x + u, y + v, z + h * rng.uniform(0.32, 0.63)) for u, v in shape]
    cap = [(x + 0.48 * u + dx, y + 0.48 * v + dy, z + h * rng.uniform(0.82, 1)) for u, v in shape]
    rings(group, [low, sides, cap], mat)


def rod(group, a, b, r, tip, mat, sides=5):
    a, b = Vector(a), Vector(b)
    axis = (b - a).normalized()
    u = axis.cross(Vector((0, 0, 1)))
    if u.length < 0.01:
        u = axis.cross(Vector((0, 1, 0)))
    u.normalize()
    v = axis.cross(u).normalized()
    offsets = [
        u * math.cos(i * math.tau / sides) + v * math.sin(i * math.tau / sides) for i in range(sides)
    ]
    rings(group, [[tuple(a + r * n) for n in offsets], [tuple(b + tip * n) for n in offsets]], mat)


floor = Geometry("Weathered flagstone arena")
stones = Geometry("Rear gallery and ancient arches")
arches = Geometry("Arch rings and gateposts")
sides = Geometry("Grotto walls and buttresses")
rocks = Geometry("Collapsed courses and stone fragments")
vines = Geometry("Ivy stems and folded leaves")
torches = Geometry("Hammered bronze braziers")
water = Geometry("Wet seams")


# A quiet flat area for the creature. Irregular row ends follow the depth
# of the hall instead of repeating screen-space tiles.
block(floor, 0, 9, -0.56, 45, 54, 0.48, mortar)
y = -7
while y < 33:
    size = rng.uniform(0.85, 1.48)
    x = -17 + rng.uniform(-1, 1)
    while x < 17:
        w = rng.uniform(1.0, 2.75)
        block(
            floor,
            x + w / 2,
            y + size / 2,
            -0.16,
            w - 0.025,
            size - 0.023,
            rng.uniform(0.141, 0.17),
            rng.choice(flag),
            angle=rng.uniform(-0.012, 0.012),
            wear=rng.uniform(0.03, 0.17),
        )
        x += w
    y += size


# Broad architectural openings, fitted rather than backed by a solid wall.
def archway(x0, y, spring, radius, thickness, width, ceiling, detail=True):
    outer = radius + thickness
    z = 0
    while z < ceiling:
        height = rng.uniform(0.49, 0.73) if detail else 0.8
        mid = z + height * 0.5
        half = outer if mid <= spring else math.sqrt(max(0, outer**2 - (mid - spring) ** 2))
        for xa, xb in [(-width, x0 - half), (x0 + half, width)]:
            left = xa
            while left < xb - 0.02:
                w = min(xb - left, rng.uniform(1.0, 2.05))
                block(
                    stones,
                    left + w / 2,
                    y + 0.22 + rng.uniform(-0.065, 0.06),
                    z,
                    w - 0.017,
                    1.05,
                    height - 0.019,
                    rng.choice(ashlar),
                    wear=0.065,
                )
                left += w
        z += height
    for side in [-1, 1]:
        x = x0 + side * (radius + thickness * 0.5)
        courses = 4 if detail else 3
        for row in range(courses):
            h = spring / courses
            block(arches, x, y - 0.16, row * h, thickness + 0.07, 0.92, h - 0.012, rng.choice(sand))
        block(arches, x, y - 0.26, spring - 0.18, thickness + 0.19, 1.03, 0.18, rng.choice(sand))
        block(arches, x, y - 0.19, 0.02, thickness + 0.14, 1.03, 0.19, rng.choice(sand))
    count = 15 if detail else 11
    for i in range(count):
        a, b = i * math.pi / count + 0.005, (i + 1) * math.pi / count - 0.005
        outer_i = outer + (0.17 if i == count // 2 else rng.uniform(-0.025, 0.04))
        inner = radius - (0.06 if i == count // 2 else 0)
        outline = [
            (x0 + inner * math.cos(a), spring + inner * math.sin(a)),
            (x0 + outer_i * math.cos(a), spring + outer_i * math.sin(a)),
            (x0 + outer_i * math.cos(b), spring + outer_i * math.sin(b)),
            (x0 + inner * math.cos(b), spring + inner * math.sin(b)),
        ]
        mx = sum(p[0] for p in outline) / 4
        mz = sum(p[1] for p in outline) / 4
        front = y - 0.62 + rng.uniform(-0.05, 0.04)
        loops = [
            [(x, y + 0.35, z) for x, z in outline],
            [(x, front + 0.07, z) for x, z in outline],
            [(mx + (x - mx) * 0.90, front, mz + (z - mz) * 0.90) for x, z in outline],
        ]
        rings(arches, loops, rng.choice(sand))


archway(0.18, 6.6, 2.12, 1.95, 0.58, 10.8, 8.5)
archway(1.12, 13.4, 2.05, 1.92, 0.5, 10.6, 7)
archway(2.34, 21.2, 2.1, 1.74, 0.39, 10.6, 6, False)
block(stones, 1.1, 30, 0, 8, 0.42, 5, rift)
for k in range(6):
    block(stones, 1.35, 16.2 + k * 0.62, -0.10, 4.65, 0.65, 0.20 + 0.10 * k, rng.choice(ashlar))
# A narrow, jagged exit behind the third arch lets a sliver of blue light in.
for x, w, h in [(-2.1, 2.6, 5.2), (0.01, 1.32, 3.5), (3.63, 1.41, 4.3), (5.4, 2.14, 6.1)]:
    splinter(stones, x, 25, 0.1, w, 1.7, h, rng.choice(basalt))
for x in [-0.7, -0.09, 1.13, 2.8, 3.01]:
    rod(stones, (x, 24.8, 5.4), (x - 0.18, 24.8, rng.uniform(2.7, 4)), 0.4, 0.04, rng.choice(basalt))


# Massive close side buttresses, with a visibly failed right-hand capital.
def pier(group, x, y, height, w=1.34):
    block(group, x, y, 0.01, w * 1.42, 1.42, 0.24, rng.choice(sand))
    block(group, x, y, 0.25, w * 1.24, 1.27, 0.32, rng.choice(ashlar))
    z = 0.58
    while z < height - 0.1:
        h = min(rng.uniform(0.43, 0.62), height - z)
        block(group, x + rng.uniform(-0.02, 0.02), y, z, w, 1.06, h - 0.015, rng.choice(ashlar))
        z += h
    block(group, x, y, z, w * 1.19, 1.26, 0.19, rng.choice(sand))


for x in [-5.35, 5.5]:
    pier(sides, x, 2.85, 4.9 if x < 0 else 2.64)
    if x > 0:
        for o in [-0.28, 0.22, 0.45]:
            splinter(rocks, x + o, 2.87, 2.83, 0.42, 0.47, rng.uniform(0.12, 0.5), rng.choice(ashlar))
for side in [-1, 1]:
    for j in range(12):
        y = -2.8 + j * 1.5
        x = side * (7.2 + 0.55 * math.cos(j * 0.63))
        for k in range(3):
            splinter(
                sides,
                x + side * rng.uniform(-0.45, 0.35),
                y + rng.uniform(-0.4, 0.4),
                k * 1.52,
                rng.uniform(0.95, 1.68),
                rng.uniform(0.94, 1.47),
                rng.uniform(1.65, 2.43),
                rng.choice(basalt),
            )
    for y in [8.1, 14.8]:
        pier(sides, side * 4.0, y, 4.25, 1.05)


# Shallow ground puddles cross only side aisles and reflect the amber brackets.
def pool(x, y, rx, ry):
    contour = []
    for i in range(15):
        a = i * math.tau / 15
        r = rng.uniform(0.78, 1.15)
        contour.append((x + rx * r * math.cos(a), y + ry * r * math.sin(a), 0.022))
    water.add(contour, [tuple(range(15))], damp)


for x, y, rx, ry in [
    (-4.4, 1.3, 1.3, 0.24),
    (-4.7, 2.2, 0.62, 0.16),
    (4.3, 3.4, 1.0, 0.14),
    (4.7, -1.2, 1.23, 0.20),
]:
    pool(x, y, rx, ry)

# Collapse mounds and a few settled flakes frame the open centre.
for x, y, radius, count in [
    (-4.8, 4.0, 1.4, 35),
    (4.85, 3.4, 1.56, 51),
    (-4.4, -1.9, 1.22, 21),
    (5.2, -2.7, 1.46, 27),
    (-2.48, 7.4, 0.77, 14),
]:
    for i in range(count):
        a = rng.uniform(0, math.tau)
        dr = radius * math.sqrt(rng.random())
        size = rng.uniform(0.11, 0.43) * (1.4 - 0.48 * dr / radius)
        splinter(
            rocks,
            x + math.cos(a) * dr,
            y + math.sin(a) * dr * 0.72,
            0.01 + max(0, (1 - dr / radius) * 0.42 - 0.14),
            size,
            size * rng.uniform(0.6, 1.1),
            size * rng.uniform(0.5, 1.33),
            rng.choice(ashlar if i % 3 else basalt),
        )
for _ in range(65):
    x, y = rng.uniform(-6, 6), rng.uniform(-2, 6)
    if abs(x) < 2.4:
        continue
    size = rng.uniform(0.035, 0.095)
    splinter(rocks, x, y, 0.01, size, size * 0.67, size * 0.53, rng.choice(ashlar))

# Broken slates lean across each other beside the right pier. Their long
# chipped edges stand apart from the smaller scree and horizontal floor.
for x, y, w, d, h, angle in [
    (4.28, 2.7, 1.6, 0.55, 0.31, -0.57),
    (4.56, 2.82, 1.2, 0.51, 0.24, 0.57),
    (-5.0, 3.62, 1.03, 0.57, 0.42, -0.71),
    (3.84, 3.07, 0.83, 0.32, 0.25, 0.4),
]:
    block(rocks, x, y, 0.03, w, d, h, rng.choice(sand), angle=angle, wear=0.16)


def sprig(x, y, z, length, shade=1):
    drift = rng.uniform(-0.65, 0.65)
    phase = rng.random() * 5.8
    n = max(4, round(length * 4.5))
    thickness = rng.uniform(0.025, 0.042)
    prev = (x, y, z)
    for i in range(1, n + 1):
        t = i / n
        cur = (
            x + drift * t + 0.15 * math.sin(phase + 4 * t) - 0.15 * math.sin(phase),
            y - 0.17 * math.sin(math.pi * t),
            z - length * t,
        )
        rod(vines, prev, cur, thickness * (1 - 0.6 * t), thickness * (1 - 0.65 * t), stem, 4)
        side = (-1) ** i
        spread = rng.uniform(0.13, 0.28) * shade * (1 - 0.3 * t)
        tx, ty, tz = cur
        end = (tx + side * spread, ty - 0.05, tz - rng.uniform(0.10, 0.31))
        rod(vines, cur, end, 0.017, 0.009, stem, 4)
        ex, ey, ez = end
        leaf = rng.uniform(0.14, 0.235) * shade * (1 - 0.45 * t)
        # Two visible folded halves of a jagged, pointed ivy leaf.
        verts = [
            (ex, ey, ez),
            (ex - side * leaf * 0.34, ey - 0.03, ez - 0.09),
            (ex + side * leaf * 0.58, ey - 0.10, ez - leaf * 1.46),
            (ex + side * leaf, ey + 0.006, ez - 0.09),
            (ex + side * leaf * 0.32, ey - 0.075, ez - 0.065),
        ]
        c = rng.randint(0, len(greens) - 2)
        vines.add(verts, [(0, 1, 4), (1, 2, 4)], greens[c])
        vines.add(verts, [(0, 4, 3), (4, 2, 3)], greens[c + 1])
        prev = cur


# Strands follow old lintels; leave an opening around the central horizon.
for cx, y, z, r, n in [
    (-4.9, 2.09, 5.1, 1.12, 19),
    (-3.5, 5.92, 4.72, 1.63, 23),
    (3.62, 5.89, 4.57, 1.55, 21),
    (5.3, 2.29, 2.92, 0.68, 12),
    (-1.4, 12.84, 4.47, 1.5, 13),
]:
    for _ in range(n):
        x = cx + rng.uniform(-r, r)
        sprig(
            x,
            y + rng.uniform(-0.13, 0.14),
            z + rng.uniform(-0.1, 0.4),
            rng.uniform(0.39, 1.91) * (1.2 - 0.28 * abs(x - cx) / r),
        )
    for _ in range(max(6, n // 2)):
        x = cx + rng.uniform(-r, r)
        splinter(
            vines,
            x,
            y + 0.1,
            z + rng.uniform(-0.12, 0.10),
            rng.uniform(0.12, 0.28),
            0.22,
            rng.uniform(0.08, 0.17),
            rng.choice(moss),
        )

# Twisting roots at the near arch and one long strand hung from its lip.
for x, y, z, length in [
    (-5.27, 2.13, 4.99, 2.61),
    (-3.64, 5.84, 5.07, 2.29),
    (-2.87, 5.8, 5.27, 2.08),
    (3.66, 5.74, 5.03, 1.98),
    (4.77, 2.26, 2.95, 1.59),
    (-1.64, 5.79, 5.35, 1.12),
]:
    sprig(x, y, z, length, 1.48)
for pts in [
    [(-6.7, 5.8, 5.29), (-4.94, 5.8, 5.21), (-3.83, 5.8, 4.82), (-2.57, 5.82, 5.04), (-1.72, 5.8, 5.23)],
    [(5.22, 5.84, 5.12), (4.50, 5.85, 4.83), (3.81, 5.83, 4.71), (2.83, 5.80, 4.91)],
]:
    for k, (a, b) in enumerate(zip(pts, pts[1:])):
        rod(vines, a, b, 0.061 - k * 0.01, 0.052 - k * 0.008, stem)


def point(name, pos, color, energy, radius):
    data = bpy.data.lights.new(name, "POINT")
    data.color = color
    data.energy = energy
    data.shadow_soft_size = radius
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = pos
    return obj


def area(name, pos, target, color, energy, size):
    data = bpy.data.lights.new(name, "AREA")
    data.color = color
    data.energy = energy
    data.shape = "DISK"
    data.size = size
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = pos
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()
    return obj


flames = []


def brazier(x, y, z, scale):
    # Wall bracket and a cage of five dark, flared ribs.
    def pos(a, b, c):
        return (x + a * scale, y + b * scale, z + c * scale)

    rod(torches, pos(0, 0.71, -0.48), pos(0, 0, -0.28), 0.097 * scale, 0.091 * scale, bronze[0])
    rod(torches, pos(0, 0.65, -0.77), pos(0, 0.08, -0.27), 0.057 * scale, 0.067 * scale, bronze[1])
    rod(torches, pos(0, 0, -0.33), pos(0, 0, -0.18), 0.15 * scale, 0.25 * scale, bronze[1], 8)
    rod(torches, pos(0, 0, -0.18), pos(0, 0, 0), 0.19 * scale, 0.33 * scale, bronze[0], 8)
    rod(torches, pos(0, 0, -0.04), pos(0, 0, 0), 0.34 * scale, 0.35 * scale, bronze[2], 8)
    for i in range(4):
        a = i * math.tau / 4
        ox, oy = math.cos(a) * 0.11, math.sin(a) * 0.09
        rod(
            torches, pos(ox, oy, 0), pos(ox + 0.035, oy, 0.22), 0.11 * scale, 0.073 * scale, fire_outer, 5
        )
        rod(
            torches,
            pos(ox + 0.035, oy, 0.22),
            pos(ox + (0.09 if i % 2 else -0.11), oy, 0.33 + 0.28 * (i % 2)),
            0.066 * scale,
            0,
            fire_center,
            5,
        )
    for a in [-2.8, -2.0, -1.05, -0.24]:
        u, v = math.cos(a), math.sin(a)
        rod(
            torches,
            pos(0.25 * u, 0.25 * v, -0.19),
            pos(0.34 * u, 0.34 * v, 0.11),
            0.028 * scale,
            0.021 * scale,
            bronze[2],
        )
    rod(torches, pos(0.02, -0.13, 0), pos(0.035, -0.13, 0.28), 0.12 * scale, 0.035 * scale, fire_hot, 6)
    point(
        "Amber light on the adjacent stone",
        pos(0, -0.24, 0.32),
        (1, 0.33, 0.08),
        265 * scale**2,
        0.30 * scale,
    )
    flames.append(pos(0, -0.08, 0.21))


brazier(-5.35, 1.77, 2.1, 1.06)
brazier(3.14, 5.05, 1.83, 0.91)
area("Broken roof, cold rim", (-1, 1, 7), (0, 3, 0), (0.31, 0.49, 0.68), 63, 5.8)
area("Night beyond the second gate", (1, 17, 3.4), (0, 8, 1.0), (0.30, 0.53, 0.69), 47, 3.4)
area(
    "Reflected light on the second arch",
    (0.60, 10.4, 3.87),
    (1.1, 13.75, 2.1),
    (0.45, 0.63, 0.72),
    26,
    2.1,
)
area("Sky in the collapsed side aisle", (7, 5, 5), (2, 5, 1.3), (0.33, 0.48, 0.66), 18, 3.0)

for group in [floor, stones, arches, sides, rocks, vines, torches, water]:
    group.finish()

camera = bpy.data.objects.new("Battle view", bpy.data.cameras.new("Battle lens"))
scene.collection.objects.link(camera)
scene.camera = camera
camera.location = (0, -11, 3.06)
camera.rotation_euler = (Vector((0, 5, 2.06)) - camera.location).to_track_quat("-Z", "Y").to_euler()
camera.data.lens = 27
camera.data.clip_end = 80
scene.world = bpy.data.worlds.new("Unlit galleries")
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes.get("Background")
bg.inputs[0].default_value = (0.08, 0.11, 0.16, 1)
bg.inputs[1].default_value = 0.034
scene.render.engine = "CYCLES"
scene.cycles.samples = 28
scene.cycles.use_denoising = True
scene.cycles.seed = 183
scene.cycles.max_bounces = 4
scene.render.resolution_x = W
scene.render.resolution_y = H
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.render.image_settings.color_depth = "8"
scene.render.film_transparent = False
scene.render.filter_size = 0.85
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.view_settings.exposure = -0.45
for screen in bpy.data.screens:
    for a in screen.areas:
        if a.type == "VIEW_3D":
            a.spaces.active.region_3d.view_perspective = "CAMERA"
scene.render.filepath = "//../assets/bestiary/ruined-hall.png"
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(HERE / "battle_hall.blend"), compress=True, relative_remap=False)
bpy.ops.render.render(write_still=True)

# Bake the pixel palette in display space. The small local glow is centred
# on each modelled flame using the same perspective lens as the Cycles bake.
image = bpy.data.images.load(str(OUT), check_existing=False)
linear = np.empty(W * H * 4, dtype=np.float32)
image.pixels.foreach_get(linear)
linear = linear.reshape(H, W, 4)[::-1, :, :3]
color = 255 * np.where(linear <= 0.0031308, 12.92 * linear, 1.055 * np.power(linear, 1 / 2.4) - 0.055)
yy, xx = np.mgrid[:H, :W]
for flame in flames:
    p = world_to_camera_view(scene, camera, Vector(flame))
    radius = 8.8 if flame[0] < 0 else 7.0
    a = np.exp(-((xx - p.x * W) ** 2 + (yy - (1 - p.y) * H) ** 2) / (2 * radius**2))[:, :, None]
    color += np.array([17, 7, 1]) * a * (1 - color / 255)
color = np.clip(np.rint(color / 3) * 3, 0, 255).astype(np.uint8)


def chunk(tag, data):
    return (
        struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    )


rows = b"".join(b"\0" + row.tobytes() for row in color)
OUT.write_bytes(
    b"\x89PNG\r\n\x1a\n"
    + chunk(b"IHDR", struct.pack(">IIBBBBB", W, H, 8, 2, 0, 0, 0))
    + chunk(b"IDAT", zlib.compress(rows, 9))
    + chunk(b"IEND", b"")
)
