"""Rebuild the viper, fairy and apothecary items with Blender 5.2.

blender -b --factory-startup --python-exit-code 1 -P quest/art/grove_companions.py
blender -b --factory-startup --python-exit-code 1 -P quest/art/companions_source.py -- --grove
"""
from math import cos, sin, pi, tau
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parent / 'assets'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'BLENDER_WORKBENCH'
scene.render.film_transparent = True
scene.render.image_settings.color_mode = 'RGBA'
scene.render.resolution_percentage = 100
scene.display.shading.light = 'STUDIO'
scene.display.shading.color_type = 'MATERIAL'
scene.display.shading.show_cavity = True
scene.display.shading.cavity_type = 'WORLD'
scene.display.render_aa = 'OFF'
scene.view_settings.view_transform = 'Standard'
palette = {}


def material(color):
    if color not in palette:
        mat = bpy.data.materials.new(color)
        mat.diffuse_color = tuple((c/255)**1.62 for c in bytes.fromhex(color)) + (1,)
        palette[color] = mat
    return palette[color]


def group(name, x):
    bpy.ops.object.empty_add(type='PLAIN_AXES', location=(x, 0, 0))
    obj = bpy.context.object
    obj.name = name
    return obj


def finish(obj, name, color):
    obj.name = name
    obj.parent = root
    obj.data.materials.append(material(color))
    return obj


def oval(name, loc, size, color, tilt=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=8, location=loc)
    obj = finish(bpy.context.object, name, color)
    obj.scale = size
    obj.rotation_euler.y = tilt
    return obj


def taper(name, a, b, r, tip, color):
    a, b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cone_add(vertices=9, radius1=r, radius2=tip, depth=(b-a).length, location=(a+b)/2)
    obj = finish(bpy.context.object, name, color)
    obj.rotation_euler = (b-a).to_track_quat('Z','Y').to_euler()


def mesh(name, points, faces, color):
    data = bpy.data.meshes.new(name)
    data.from_pydata(points, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    return finish(obj, name, color)


def leaf(name, a, b, width, colors):
    a, b = Vector(a), Vector(b)
    d = b-a
    n = Vector((-d.z,0,d.x)).normalized() * width
    outline = [a, a+d*.32+n*.9, a+d*.64+n, b, a+d*.60-n*.77, a+d*.23-n*.67]
    ridge = a+d*.46+Vector((0,-width*.6,0))
    obj = mesh(name, outline+[ridge], [(i,(i+1)%6,6) for i in range(6)], colors[0])
    obj.data.materials.append(material(colors[1]))
    for face in obj.data.polygons:
        face.material_index = int(face.index >= 3)
    return ridge


def flower(x, y, z, radius, petals, pollen):
    for i in range(5):
        t = tau*i/5
        oval('Petal', (x+.54*radius*sin(t),y,z+.54*radius*cos(t)),
             (.35*radius,.26*radius,.5*radius), petals, t)
    oval('Pollen', (x,y-.24*radius,z), (.39*radius,.26*radius,.39*radius), pollen)


ink, ivory, honey = '29183d', 'fff8dc', 'ffb325'
violet, plum, orchid, lilac = 'ab57c8', '5d277d', 'ff57af', 'ecc5e5'
mint, pine, lime = '97df84', '37836d', 'adcf43'
peach, coral = 'ffca96', 'ff8b85'
root = viper = group('viper', 0)

# Cross-sections turn with the neck so the lighter belly stays on the inside of the S.
coil = [(.78*cos(t), .60*sin(t), .29, .24+.072*i/26)
        for i in range(27) for t in [pi*.16-i*pi*1.19/26]]
spine = [(1.03,.18,1.42,.008),(1.19,.19,1.20,.08),(1.11,.20,1.03,.14),
         (.93,.25,.89,.16),(.73,.33,.68,.18),(.65,.37,.47,.21)] + coil + [
            (-.72,.29,.36,.32),(-.57,.47,.44,.32),(-.39,.45,.55,.32),
            (-.28,.20,.68,.315),(-.16,-.14,.82,.31),(.06,-.20,1.04,.30),(.30,-.09,1.21,.29),
            (.39,.06,1.41,.30),(.39,.13,1.61,.31),(.28,.09,1.80,.32),(.09,-.13,1.89,.35)]
points = []
axis = Vector((0,1,0))
for i, (x,y,z,r) in enumerate(spine):
    prev = Vector(spine[max(i-1,0)][:3])
    next_point = Vector(spine[min(i+1,len(spine)-1)][:3])
    tangent = (next_point-prev).normalized()
    axis = (axis-tangent*axis.dot(tangent)).normalized()
    cross = tangent.cross(axis)
    for j in range(12):
        t = tau*j/12
        points.append(Vector((x,y,z))+r*(axis*cos(t)+cross*sin(t)))
faces = [(i*12+j,i*12+(j+1)%12,(i+1)*12+(j+1)%12,(i+1)*12+j)
         for i in range(len(spine)-1) for j in range(12)]
body = mesh('Faceted amethyst scales', points, faces, violet)
body.data.materials.append(material(lilac))
for face in body.data.polygons:
    # Pale ventral plates on the raised neck and lower half of the coil.
    if ((face.index//12 >= len(coil)+6 and face.normal.y < -.65) or
        (face.index//12 < len(coil)+6 and face.normal.z < -.56)):
        face.material_index = 1


def diamond(x,y,z,r):
    for size, offset, color in [(r,0,plum),(.52*r,-.018,orchid)]:
        mesh('Diamond scale',[(x,y+offset,z+size),(x-size*.82,y+offset,z),
             (x,y+offset,z-size),(x+size*.82,y+offset,z)],[(0,1,2,3)],color)


diamond(.32,-.86,.35,.152)
diamond(.77,-.60,.38,.14)
diamond(-.24,-.91,.36,.15)
diamond(.53,-.211,1.48,.14)
oval('Wedge head', (0,-.31,1.92), (.67,.52,.33), violet)
oval('Snout', (0,-.72,1.88), (.41,.24,.15), violet)
diamond(0,-.79,2.14,.144)
oval('Lower jaw', (0,-.60,1.64), (.41,.30,.20), lilac)
oval('Open mouth', (0,-.77,1.67), (.40,.18,.20), '722348')
oval('Tongue', (0,-.96,1.61), (.092,.064,.11), orchid)
for s in (-1,1):
    oval('Amber eye',(s*.315,-.748,1.995),(.154,.080,.143),honey)
    oval('Pupil',(s*.303,-.826,1.995),(.039,.021,.109),ink)
    oval('Glint',(s*.279,-.848,2.044),(.027,.015,.026),ivory)
    oval('Brow',(s*.35,-.747,2.124),(.264,.12,.080),violet,-s*.49)
    oval('Nostril',(s*.105,-.946,1.91),(.024,.015,.032),ink)
    taper('Fang',(s*.225,-.909,1.825),(s*.203,-1.02,1.538),.081,.009,ivory)
    oval('Venom',(s*.203,-1.02,1.52),(.034,.027,.05),'ceff32')
    taper('Forked tip',(0,-.984,1.61),(s*.09,-1.12,1.423),.039,0,orchid)

root = fairy = group('fairy', 5)
for s in (-1,1):
    base = (s*.12,.13,1.08)
    for tip,width in [((1.41*s,.51,1.94),.357),((1.08*s,.46,.47),.25)]:
        ridge = leaf('Veined wing',base,tip,width,('b8ffdf','81d8af'))
        taper('Golden vein',base,ridge,.016,.018,honey)
        taper('Golden vein',ridge,tip,.018,.005,honey)
    taper('Leg',(s*.112,.03,.86),(s*.16,-.01,.35+s*.10),.091,.059,peach)
    oval('Leaf slipper',(s*.16,-.083,.32+s*.10),(.087,.155,.105),lime)
    leaf('Slipper tip',(s*.16,-.12,.28+s*.10),(s*.15,-.24,.46+s*.10),.061,(pine,mint))
    taper('Arm',(s*.166,-.05,1.28),(s*.115,-.49,1.12),.082,.052,peach)
    oval('Hand',(s*.101,-.51,1.115),(.095,.091,.084),peach)
oval('Leaf dress',(0,0,1.05),(.25,.239,.34),pine)
for i in range(9):
    t = tau*i/9
    oval('Bellflower skirt',(.25*sin(t),-.25*cos(t),.876),(.136,.14,.264),
         ivory if i%2 else mint, -.75*sin(t)).rotation_euler.x=-.75*cos(t)
oval('Bob',(0,0,1.74),(.58,.48,.513),mint)
oval('Peach face',(0,-.22,1.665),(.432,.349,.352),peach)
for s in (-1,1):
    taper('Ear',(s*.32,-.25,1.675),(s*.727,-.24,1.832),.135,.008,peach)
    oval('Eye',(s*.156,-.541,1.675),(.059,.027,.092),ink,-s*.1)
    oval('Glint',(s*.157-.015,-.566,1.715),(.019,.013,.026),ivory)
    oval('Blush',(s*.234,-.51,1.573),(.058,.022,.035),coral)
    oval('Bangs',(s*.185,-.443,1.956),(.247,.132,.205),mint,-s*.39)
    oval('Curl',(s*.412,-.293,1.771),(.129,.177,.282),mint,-s*.19)
    leaf('Flyaway',(0,-.09,2.15),(s*.50,.04,2.318),.104,(lime,pine))
oval('Smile',(0,-.559,1.555),(.053,.022,.047),'a74255')
flower(.255,-.437,2.148,.192,ivory,honey)
flower(0,-.595,1.213,.203,'ffc128',ivory)

# Two contrasting bundles at the same scale as the shop's basic herb.
for idx, key in enumerate(['highHerb','antidote']):
    root = group(key, 10+5*idx)
    colors = ('367751','8cce52') if idx==0 else ('16668c','52d7c4')
    accent = 'dc4944' if idx==0 else '7054be'
    base = (-.074,0,.35)
    for i,(x,z) in enumerate([(-.53,1.04),(-.176,1.24),(.25,1.33),(.565,.955),(.618,.563),(-.468,.676)]):
        tip = (x,.109-.042*i,z)
        ridge = leaf('Medicinal leaf',base,tip,.136,colors)
        taper('Midrib',base,ridge,.019,.009,colors[1])
    taper('Bundle',(-.25,0,.059),(.047,0,.56),.068,.091,colors[0])
    taper('Ribbon',(-.175,0,.172),(-.076,0,.343),.097,.107,accent)
    leaf('Ribbon end',(-.12,-.14,.287),(.194,-.127,.134),.068,(accent,accent))
    leaf('Ribbon end',(-.12,-.14,.287),(.257,-.127,.324),.068,(accent,accent))
    oval('Gold pin',(-.12,-.148,.287),(.061,.047,.068),honey)
    if idx==0:
        flower(.166,-.148,.853,.254,'ffe15a','ca5f1d')
    else:
        for x,z in [(-.10,.857),(.171,.865),(.027,.637)]:
            oval('Berry',(x,-.189,z),(.142,.12,.143),accent)
            oval('Bloom',(x-.03,-.293,z+.042),(.041,.023,.035),'e0c5ff')

bpy.ops.object.camera_add()
camera = scene.camera = bpy.context.object
camera.data.type = 'ORTHO'
for obj, folder, center, span, angle in [
    (viper,'bestiary',1.11,2.89,(1.7,-10,2.72)),
    (fairy,'bestiary',1.27,3.16,(2.83,-10,1.79)),
    (scene.objects['highHerb'],'items',.69,1.46,(0,-10,1.33)),
    (scene.objects['antidote'],'items',.69,1.46,(0,-10,1.33))]:
    camera.location = obj.location+Vector((0,0,center))+Vector(angle)
    camera.rotation_euler = (-Vector(angle)).to_track_quat('-Z','Y').to_euler()
    camera.data.ortho_scale = span
    scene.render.resolution_x = scene.render.resolution_y = 80 if folder=='bestiary' else 40
    scene.render.filepath = str(ASSETS/folder/(obj.name+'.png'))
    bpy.ops.render.render(write_still=True)

camera.location = (7.5,-15,4.5)
camera.rotation_euler = Vector((0,15,-3.5)).to_track_quat('-Z','Y').to_euler()
camera.data.ortho_scale = 18
scene.render.resolution_x, scene.render.resolution_y = 1080, 200
scene.render.filepath = '//../assets/bestiary/'
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'grove-companions.blend'), compress=True)
