"""Bake the nameless goddess's forest shrine. No external artwork required.
blender -b --factory-startup --python-exit-code 1 -P quest/art/sanctuary.py
Coordinates are logical pixels relative to (656,90), increasing upwards.
"""

from math import sin, cos, tau, sqrt, pi
from pathlib import Path

import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 48
scene.cycles.max_bounces = 3
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_x, scene.render.resolution_y = 60 * 3, 80 * 3
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.quality = 97
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
out = Path(__file__).resolve().parents[1] / 'assets' / 'komorebi'
out.mkdir(parents=True, exist_ok=True)
scene.render.filepath = str(out / 'sanctuary.webp')


def attach(name, data):
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    return obj


# Match the town's camera, projecting curves and sculpted relief from
# (horizontal, height, distance towards camera) into the tilted scene.
slope = .565
up = Vector((0, slope, sqrt(1 - slope*slope)))
view = Vector((0, -up.z, slope))
right = Vector((1, 0, 0))


def project(p):
    x, h, d = p
    return right*x + up*h + view*d


camera = scene.camera = attach('Sanctuary', bpy.data.cameras.new('Sanctuary'))
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 80
camera.location = up*36 + view*125
camera.rotation_euler = (-view).to_track_quat('-Z', 'Y').to_euler()
scene.world = bpy.data.worlds.new('Summer sky')
scene.world.color = (.42, .57, .71)
sun = attach('Sun', bpy.data.lights.new('Sun', 'SUN'))
sun.rotation_euler = Vector((.66, -.84, -1.1)).to_track_quat('-Z', 'Y').to_euler()
sun.data.angle = .13
sun.data.energy = 6.15
sun.data.color = (1, .926, .72)


def material(name, hexcode, glow=0, metal=0):
    m = bpy.data.materials.new(name)
    p = m.node_tree.nodes['Principled BSDF'].inputs
    color = tuple((int(hexcode[i:i+2], 16)/255)**2.2 for i in (0, 2, 4))+(1,)
    p['Base Color'].default_value = color
    p['Roughness'].default_value = .38
    p['Metallic'].default_value = metal
    p['Emission Color'].default_value = color
    p['Emission Strength'].default_value = glow
    return m


gold = material('Gilt bronze', 'ffaf37', .32, .67)
light = material('Gold inlay', 'ffcc5a', 1.8, .22)
stone = material('Grey basalt', '695783', .23)
shadow = material('Polished obsidian', '362143', .17, .55)
amethyst = material('Amethyst', '9730ff', 1.4)
flare = material('Incandescence', 'f696ff', 5.4)
dress = material('Silk', '57278e', .36)
skin = material('Ivory', 'ffc296', .64)
veil = material('Stole', 'fff0c7', .34)
hair = material('Hair', '251135', .18)
iris = material('Eyes', '150d22')
rouge = material('Mouth', '9b3241', .16)


def cord(points, radius, mat, closed=False):
    data = bpy.data.curves.new('Cord', 'CURVE')
    data.dimensions = '3D'
    data.bevel_depth = radius
    data.bevel_resolution = 2
    spline = data.splines.new('POLY')
    spline.points.add(len(points)-1)
    for p, xyz in zip(spline.points, points):
        p.co = (*project(xyz), 1)
    spline.use_cyclic_u = closed
    data.materials.append(mat)
    return attach(mat.name, data)


def arc(x, h, d, w, r, mat, size, start=0, end=tau):
    a = [start+(end-start)*i/64 for i in range(65)]
    cord([(x+w*cos(t),h+r*sin(t),d) for t in a], size, mat)


angles = [tau*j/48 for j in range(48)]


def loft(mat, rings, smooth=True):
    verts, faces = [], []
    n = len(rings[0])
    for ring in rings:
        j = len(verts)
        verts.extend(project(v) for v in ring)
        if j:
            for i in range(n):
                a, b = j+i, j+(i+1)%n
                faces.append((a-n,b-n,b,a))
    faces += [tuple(reversed(range(n))), tuple(range(j,j+n))]
    data = bpy.data.meshes.new(mat.name)
    data.from_pydata(verts, [], faces)
    if smooth:
        for p in data.polygons:
            p.use_smooth = True
    data.materials.append(mat)
    attach(mat.name,data)


def gem(x,h,d,w,r,mat,cut=False):
    angles = [tau*i/8 for i in range(8)] if cut else [tau*i/16 for i in range(16)]
    meridian = [(-1,.01),(0,1),(1,.01)] if cut else [
        (sin(a),cos(a)) for a in (pi*(j/12-.5) for j in range(13))]
    loft(mat,[[(x+w*s*cos(a),h+r*z,d-w*s*sin(a)) for a in angles] for z,s in meridian],not cut)


def drum(x,h,d,w,r,b,mat):
    # A horizontal cap seen in the same orthographic projection as the plaza.
    loft(mat,[[(x+w*k*cos(a),h+z+slope*r*k*sin(a),d+z*.68-up.z*r*k*sin(a)) for a in angles]
              for z,k in [(0,.92),(.15*b,1),(.85*b,1),(b,.92)]],False)


# Concentric dark stone courses leave three sockets for the live seal lights.
drum(0,7,0,24,16,2.6,stone)
drum(0,9.5,1.7,23.8,15.7,.85,gold)
drum(0,10.3,2.3,23.3,15,1.2,shadow)
drum(0,11.45,3.1,20,9.5,1.1,gold)
drum(0,12.5,3.85,18.8,9,.55,stone)
for x,h in [(-13,7),(0,4),(13,7)]:
    drum(x,h-.8,15,4.75,4,.8,gold)
    drum(x,h,15.6,4,3.35,.28,shadow)

# Violet rift, with luminous margins and a double gilt arch.
gem(0,38,-18,19,25,shadow)
for w,r,mat,size in [(18,24,amethyst,2.1),(19,25,flare,.56),(20.25,26.4,gold,.77),
                     (22.5,28.8,gold,.43)]:
    arc(0,38,-9,w,r,mat,size)
for t in angles[::4]:
    gem(22.5*cos(t),38+28.8*sin(t),-8,1.45,1.7,light,True)
for x in [-20,20]:
    for h,r,b,mat in [(10,5,2,stone),(12,4.7,1,gold),(13,4.3,2,stone),
                      (15,3.5,9,stone),(24,4,1.2,gold),(25,4.6,2.1,stone),(27,4,1,gold)]:
        drum(x,h,4+(h-10)*.68,r,r,b,mat)
    gem(x,31,17,2.5,4,amethyst,True)
    gem(x,31,19,1,2.9,flare,True)
for h,w,r,mat in [(66,4.3,6.8,gold),(66,2.5,4.7,amethyst),(66,1,2.9,flare)]:
    gem(0,h,-3,w,r,mat,True)

# A many-armed votive figure, prayer hands, solar crown and radiating hair.
arc(0,49,0,10.5,10.5,light,.56)
arc(0,49,0,9.1,9.1,gold,.9)
for x in [-1,1]:
    for h in [38,44,50]:
        cord([(4*x,41,2),(10*x,h-2,2),(15.1*x,h+1,2)],1,skin)
        gem(15.2*x,h+1,2,1.3,1.1,gold)
        gem(15.2*x,h+3,2,.9,1.7,skin)
    for j in range(3):
        cord([((4.5+j)*x,49,3),((5.2+j)*x,42,3),((6+j*1.3)*x,34,3),
              ((7+j*2)*x,30-j,3),((6+j*3)*x,26,3)],1.55,hair)
    cord([(4*x,48,4),(8*x,51,4),(11*x,56,4),(12*x,59,4)],.68,gold)
    gem(9*x,53,4,1.1,1.6,amethyst,True)
    gem(15.2*x,55.6,3,1.55,2.1,light,True)
    gem(15.2*x,55.8,4,1,1.45,amethyst,True)
    gem(15.2*x,49.1,3,1.4,1.4,flare)
    cord([(15.2*x,39,3),(15.2*x,35.5,3)],.4,light)
    gem(15.2*x,35,3,1.5,1.6,light,True)

# Fluted gown with embroideries and a curling ivory stole on either side.
for h,w in [(16,13),(31,5.5),(38,5.8)]:
    ring = [(w*cos(t),h+sin(t)*1.1,6-w*.47*sin(t)) for t in angles]
    cord(ring,.66,light,True)
loft(dress,[[(w*cos(t)*(1+.09*cos(10*t)),h+sin(t),6-w*.47*sin(t)) for t in angles]
            for h,w in [(16,13),(25,7.6),(33,4.1),(40,6),(43,4.3)]])
for side in [-1,1]:
    cord([(side*3,32,9),(side*6,30,10),(side*8,26,10),
          (side*13,23,8),(side*14,20,7)],1.45,veil)
    cord([(side*2.1,32,9),(side*3,27,11),(side*5,19,12)],.57,gold)
    cord([(side*4,41,10),(side*5,37,11),(side*1.1,38,12),(side*.72,41.8,12)],1.11,skin)
    gem(side*4,37,12,1,1.3,gold)
    arc(side*7,27,9,3,4.1,light,.39,pi,2*pi)
    cord([(side*3,34,10),(side*5,33,10),(side*3,32,10.3),
          (side*.6,31,10.5)],.73,veil)
for h,w in [(29,1.1),(26.7,.8),(23,1.25)]:
    gem(0,h,11.5,w,1.5,light,True)

gem(0,49,5,7.2,7.6,hair)
gem(0,48,8.1,5.15,5.35,skin)
for side in [-1,1]:
    gem(side*1.98,47.8,13.02,.61,1.21,iris)
    gem(side*5.65,46,11,.72,1.28,light,True)
    cord([(0,53.5,12),(side*2.8,51.75,12),(side*5,50,11),(side*5,47,10)],1.12,hair)
    cord([(side*5,52,12),(side*6,55,10),(side*3,54.6,11),(0,56,12)],.8,gold)
gem(0,55.4,12,2.25,4.4,light,True)
gem(0,55,13.3,1,2.1,amethyst,True)
gem(0,33,10,1.65,2.4,light,True)
gem(0,48.8,13.32,.36,.61,gold,True)
arc(0,46.1,13.2,.94,.48,rouge,.20,pi,2*pi)

for x in [-12,12]:
    lamp = attach('Violet lantern',bpy.data.lights.new('Amethyst', 'POINT'))
    lamp.location = project((x,35,9))
    lamp.data.color = (.57,.08,1)
    lamp.data.energy = 450
    lamp.data.shadow_soft_size = 4

bpy.ops.render.render(write_still=True)
