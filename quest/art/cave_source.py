"""Bake the cave's stonework and mineral atlas with Blender in background mode.

Run blender -b --factory-startup -P quest/art/cave_source.py
The upper 768x512 is the floor. Below a 16px gutter, 32 cells are 96x96 with
their local origin at (48,64). The browser places them on the actual maze.
"""
import math
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector

out = Path(__file__).resolve().parents[1] / "assets" / "cave"
out.mkdir(parents=True, exist_ok=True)
rng = Random(10487)
rand = rng.uniform

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 24
scene.cycles.max_bounces = 2
scene.cycles.use_denoising = False
scene.render.threads_mode = "FIXED"
scene.render.threads = 6
scene.render.film_transparent = True
scene.render.resolution_percentage = 100
scene.render.resolution_x, scene.render.resolution_y = 768, 912
scene.render.image_settings.color_mode = "RGBA"
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.quality = 90
scene.render.filepath = str(out / "limestone.webp")
scene.view_settings.view_transform = "Standard"
scene.world = bpy.data.worlds.new("Cavern")
scene.world.color = (.32, .46, .68)

bpy.ops.object.camera_add()
cam = scene.camera = bpy.context.object
cam.location = Vector((384, -456/.6, 0)) + Vector((0, -800, 600))
cam.rotation_euler = Vector((0, .8, -.6)).to_track_quat("-Z", "Y").to_euler()
cam.data.type = "ORTHO"
cam.data.ortho_scale = 912
cam.data.clip_end = 2000
bpy.ops.object.light_add(type="SUN")
sun = bpy.context.object
sun.rotation_euler = Vector((.69, -.16, -1)).to_track_quat("-Z", "Y").to_euler()
sun.data.energy = 3.4
sun.data.angle = .19


def material(name, color, emission=0):
    mat = bpy.data.materials.new(name)
    if mat.node_tree is None:
        mat.use_nodes = True
    tree = mat.node_tree
    inputs = tree.nodes.get("Principled BSDF").inputs
    inputs["Base Color"].default_value = (*color, 1)
    if emission:
        inputs["Emission Color"].default_value = (*color, 1)
        inputs["Emission Strength"].default_value = emission
        inputs["Roughness"].default_value = .16
    else:
        noise = tree.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = .17
        noise.inputs["Detail"].default_value = 4
        noise.inputs["Roughness"].default_value = .72
        xyz = tree.nodes.new("ShaderNodeTexCoord")
        tree.links.new(xyz.outputs["Object"], noise.inputs["Vector"])
        tint = tree.nodes.new("ShaderNodeValToRGB")
        for stop, shade, gain in zip(tint.color_ramp.elements, [.26, .77], [.35, 1.58]):
            stop.position = shade
            stop.color = tuple(c * gain for c in color) + (1,)
        tree.links.new(noise.outputs["Fac"], tint.inputs["Fac"])
        tree.links.new(tint.outputs["Color"], inputs["Base Color"])
        bump = tree.nodes.new("ShaderNodeBump")
        bump.inputs["Distance"].default_value = 3
        bump.inputs["Strength"].default_value = .86
        tree.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        tree.links.new(bump.outputs["Normal"], inputs["Normal"])
    return mat


slate = [material("Obsidian", c) for c in [
    (.026,.044,.071), (.048,.068,.084), (.04,.048,.074), (.056,.065,.093), (.032,.055,.062)]]
paving = [material("Slate", (v, v*1.14, v*1.16)) for v in (.145,.16,.176,.18,.197)]
brass = material("Brass", (.32,.148,.035))
void = material("Crevice", (.015,.022,.027))
moss = material("Lichen", (.075,.18,.068))

# Assemble a single mesh for the entire atlas, including the small chips.
verts, faces, surfaces = [], [], []
origin = (0, 0)


def loft(contour, rings, mat):
    """Connect horizontal polygon rings (x offset, y offset, height, scale)."""
    n, j = len(contour), len(verts)
    for ox, oy, h, scale in rings:
        verts.extend((origin[0]+ox+x*scale, origin[1]+oy+y*scale, h) for x, y in contour)
    faces.append(tuple(reversed(range(j, j+n))))
    for _ in rings[1:]:
        for i in range(n):
            a, b = j+i, j+(i+1)%n
            faces.append((a,b,b+n,a+n))
        j += n
    faces.append(tuple(range(j, j+n)))
    surfaces.extend([mat] * (2 + (len(rings)-1)*n))


def slab(x, y, z, width, depth, height, mat, weather=.14):
    w, d = width*.5, depth*.5
    profile = []
    for a,b in [(1,1), (-1,1), (-1,-1), (1,-1)]:
        inset = rand(.025,weather)
        profile.extend([(w*a, d*b*(1-inset)), (w*a*(1-inset), d*b)] if a*b > 0 else
                       [(w*a*(1-inset), d*b), (w*a, d*b*(1-inset))])
    loft(profile, [(x,y,z,1),(x,y,z+height*.75,1),(x,y,z+height,.945)], mat)


def spire(x, y, radius, height, stone=None):
    sides = rng.randrange(5,9)
    phase = rand(0,math.pi)
    points = []
    for i in range(sides):
        angle = phase + math.tau*i/sides
        r = radius*rand(.81,1.15)
        points.append((r*math.cos(angle), r*math.sin(angle)*.87))
    a, b = rand(-.28,.28)*radius, rand(-.28,.28)*radius
    loft(points, [(x,y,0,.94), (x,y,height*rand(.24,.54),1),
                  (x+a,y+b,height*rand(.7,.93),rand(.52,.86)),
                  (x+a*1.42,y+b*1.42,height,rand(.2,.58))], stone or rng.choice(slate))


# Raised, irregular courses and the mortar between them.
slab(384,-415,-6,1100,900,6,void)
for row in range(35):
    x = rand(-32,-2)
    while x < 780:
        w = rand(16,41)
        slab(x+w/2,-25*row,0,w-.45,24.5,rand(1.8,3.5),rng.choice(paving),.45)
        x += w


def cell(i):
    global origin
    origin = (48 + i%8*96, -(528+64+i//8*96)/.6)


for i in range(16):
    cell(i)
    spire(0,0,29,rand(28,48) if i < 8 else 27)
    for _ in range(8):
        spire(rand(-25,25),rand(-23,16),rand(7,16),rand(12,29))
    if 8 <= i < 12:
        for x in [-15,11,0]:
            spire(x,0,rand(8,16),rand(44,65))
    if i >= 12:
        height = 46 + (i-12)*4
        ring = [(math.cos(a*math.tau/10),math.sin(a*math.tau/10)) for a in range(10)]
        for z in range(15,height,9):
            loft(ring, [(0,0,z,14),(0,0,z+8,14),(0,0,z+9,13)],rng.choice(slate))
        loft(ring, [(0,0,height-4,15),(0,0,height,18),(0,0,height+3,18)],brass)
        loft(ring, [(0,0,height+3,21),(0,0,height+8,21),(0,0,height+10,17)],slate[1])
        loft(ring, [(0,0,height+10,14),(0,0,height+11,14)],brass)
        loft(ring, [(0,0,height+11,11),(0,0,height+12,11)],void)
    for _ in range(27):
        spire(rand(-30,30),rand(-32,-18),rand(1,6),rand(1,9),moss if i%2 else None)


def gems(name, base):
    return [material(name, tuple(c*g for c in base), s)
            for g,s in [(.08,.1),(.39,.4),(.9,1.35)]]


aqua = gems("Azurite", (.024,.62,.97))
fire = gems("Amber", (.98,.21,.01))
amethyst = gems("Amethyst", (.54,.068,.95))


def crystal(x,y,r,h,lean,palette):
    p = [(math.cos(i*math.tau/6)*r, math.sin(i*math.tau/6)*r) for i in range(6)]
    loft(p, [(x,y,0,.85), (x+lean*.72,y,h*.73,1), (x+lean,y,h,.015)], palette[1])
    surfaces[-13:-1] = [palette[j] for j in [1,0,0,1,2,0,2,1,1,2,2,1]]


for i in range(16,23):
    cell(i)
    gem = aqua if i < 18 else fire if i in (18,19,22) else amethyst
    if i in (18,19):
        for h,w,mat in [(0,24,slate[0]),(8,22,paving[1]),(16,18,brass),(24,31,brass)]:
            slab(0,0,h,w,w,8,mat)
        for x in [-7,7,0]:
            crystal(x,0,6,rand(46,59),rand(-6,6),fire)
    else:
        for _ in range(25):
            spire(rand(-29,29),rand(-19,8),rand(3,9),rand(3,13))
        for x in [-20,18,-6,8,0]:
            h = 66 if not x else rand(28,54)
            if i == 22:
                h *= .57
            if i == 21 and abs(x) < 15:
                h *= .52
            crystal(x,0,rand(7,12),h,.5*x,gem)
        for _ in range(10):
            crystal(rand(-23,23),-15,rand(2,5),rand(6,18),rand(-9,9),gem)


for i in [23,24]:
    cell(i)
    up = i == 23
    slab(0,0,0,79,84,2,void)
    for x in [-33,33]:
        for y in [-32,-12,8,28]:
            slab(x,y,2,12,20,13,paving[2])
        slab(x,28,15,12,12,8,brass)
        slab(x,28,23,8,8,8,(aqua if up else fire)[2])
    for j in range(5):
        k = j if up else 4-j
        slab(0, j*15-31,2,52,15,3+j*5,paving[k] if up or k>2 else slate[k])


for i in range(25,32):
    cell(i)
    for _ in range(8):
        spire(rand(-24,24), rand(-21,21),rand(3,15),rand(5,21))

# Ferns and moss at the foot of damp walls.
for i in [25,26,29,31]:
    cell(i)
    for _ in range(35):
        x,y = rand(-27,27),rand(-25,8)
        spire(x,y,rand(3,8),rand(3,14),moss)
    for _ in range(3):
        x,y = rand(-14,14),rand(-20,-8)
        for blade in range(13):
            angle = math.tau * blade / 13
            dx,dy = 14*math.cos(angle),14*math.sin(angle)
            height = rand(9,24)
            leaf = [(-1,0),(0,-1),(1,0),(0,1)]
            loft(leaf, [(x,y,0,.1), (x+dx*.65,y+dy*.65,height,2.9),
                        (x+dx,y+dy,height*1.14,.1)], moss)

data = bpy.data.meshes.new("Limestone")
data.from_pydata(verts, [], faces)
slots = {mat: i for i,mat in enumerate(dict.fromkeys(surfaces))}
for mat in slots:
    data.materials.append(mat)
for face,mat in zip(data.polygons, surfaces):
    face.material_index = slots[mat]
scene.collection.objects.link(bpy.data.objects.new("Gallery",data))
bpy.ops.render.render(write_still=True)
