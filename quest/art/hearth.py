"""Blender 5.2. Bake transparent field props at 3x, using the original meshes.

blender -b --factory-startup -P quest/art/hearth.py
Use -- --source PATH to read the two .blend libraries from another art folder.
"""

import argparse
import math
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector


ART = Path(__file__).resolve().parent
OUT = ART.parent / 'assets' / 'komorebi'
OUT.mkdir(parents=True, exist_ok=True)
args = argparse.ArgumentParser()
args.add_argument('--source', type=Path, default=ART)
source = args.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []).source

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 48
scene.cycles.max_bounces = 3
scene.cycles.sample_clamp_indirect = 4
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.quality = 98
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'


def attach(name, data):
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    return obj


# Use the same elevation, key and sky as the village. A large bounce card
# keeps the relief of the tiny metal faces readable against dark foliage.
scene.world = bpy.data.worlds.new("Daylight")
sky = scene.world.node_tree.nodes.get("Background")
sky.inputs[0].default_value = (.59, .8, 1, 1)
sky.inputs[1].default_value = .71
sun = attach('Sun', bpy.data.lights.new('Sun', 'SUN'))
sun.rotation_euler = Vector((.66, -.84, -1.1)).to_track_quat('-Z','Y').to_euler()
sun.data.energy = 6.15
sun.data.angle = .13
sun.data.color = (1, .926, .72)
bounce = attach('Warm reflection', bpy.data.lights.new('Bounce', 'AREA'))
bounce.location = (-2, -4, 3.15)
bounce.rotation_euler = Vector((2, 4, -1.2)).to_track_quat('-Z', 'Y').to_euler()
bounce.data.size = 3.65
bounce.data.energy = 140
bounce.data.color = (1, .83, .51)
camera = scene.camera = attach('Field', bpy.data.cameras.new('Field'))
camera.data.type = 'ORTHO'
eye = Vector((0, -math.sqrt(1-.565**2), .565))
up = Vector((0, .565, -eye.y))
camera.rotation_euler = (-eye).to_track_quat('-Z', 'Y').to_euler()


def render(name, w, h, pixel_scale, bottom, center=0):
    scene.render.resolution_x, scene.render.resolution_y = w*3, h*3
    camera.data.ortho_scale = max(w, h) / pixel_scale
    camera.location = Vector((center, 0, 0)) + eye*18 + up*(bottom+(h/2-3)/pixel_scale)
    scene.render.filepath = str(OUT / (name + '.webp'))
    bpy.ops.render.render(write_still=True)


def rgb(code):
    return tuple((int(code[i:i+2], 16)/255.)**2.2 for i in (0,2,4)) + (1.,)


def pigment(name, color, metal=0, rough=.69, grain=0, hot=0):
    mat = bpy.data.materials.new(name)
    nodes, link = mat.node_tree.nodes, mat.node_tree.links.new
    shader = nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = rgb(color)
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = rough
    if grain:
        noise = nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = grain
        noise.inputs['Detail'].default_value = 4
        link(nodes.new('ShaderNodeNewGeometry').outputs['Position'], noise.inputs['Vector'])
        ramp = nodes.new('ShaderNodeValToRGB')
        for n, factor in enumerate([.42, 1.47]):
            entry = ramp.color_ramp.elements[n]
            entry.position = .30+.40*n
            entry.color = tuple(min(1, c*factor) for c in rgb(color)[:3])+(1.,)
        link(noise.outputs[0], ramp.inputs[0])
        link(ramp.outputs[0], shader.inputs['Base Color'])
        relief = nodes.new('ShaderNodeBump')
        relief.inputs['Strength'].default_value = .30
        relief.inputs['Distance'].default_value = .013 if metal else .045
        link(noise.outputs[0], relief.inputs['Height'])
        link(relief.outputs[0], shader.inputs['Normal'])
    if hot:
        shader.inputs['Emission Color'].default_value = rgb(color)
        shader.inputs['Emission Strength'].default_value = hot
    return mat


def models(library, collections):
    with bpy.data.libraries.load(str(source / (library+'.blend'))) as (_, data):
        data.collections = collections
    return [group for group in data.collections]


def bevel(obj, size):
    mod = obj.modifiers.new('Rounded edges', 'BEVEL')
    mod.width = size
    mod.segments = 3
    mod.harden_normals = True
    obj.modifiers.new('Weighted normals', 'WEIGHTED_NORMAL')


def mesh(name, vertices, faces, mat):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.materials.append(mat)
    return attach(name, data)


def ornament(x, y, z, radius, points, mat):
    # An embossed star, with its centre raised to catch the light.
    vertices = [(x, y-.027, z)]
    for j in range(points*2):
        a = math.pi*j/points
        r = radius*(.56 if j % 2 else 1)
        vertices.append((x+math.sin(a)*r, y, z+math.cos(a)*r))
    faces = [(0, (i+1)%(2*points)+1, i+1) for i in range(2*points)]
    return mesh('Relief', vertices, faces, mat)


def statues():
    gold = pigment('Gilded trim', 'ffb63c', .76, .27, 13, .19)
    bronze = pigment('Cast bronze', 'd78b4e', .72, .34, 9)
    patina = pigment('Verdigris', '368a77', .55, .42, 10)
    dark = pigment('Blackened brass', '452814', .73, .38, 6)
    palette = {
        'ae7950': bronze, '79543c': pigment('Chestnut bronze', '834021', .69, .38, 9),
        '578475': patina, '647764': pigment('Oxidised folds', '366e60', .48, .41, 9),
        'dda95e': gold, '5b5242': dark,
        '61635b': pigment('Slate', '514d49', grain=11),
        'a3a394': pigment('Weathered stone', 'c1b9a9', grain=14),
        '7c8278': pigment('Granite', '827e74', grain=14),
        'a6a693': pigment('Pale stone', 'bdb5a5', grain=14),
    }
    names = ['Statue-Challenge', 'Statue-Harvest', 'Statue-Dual']
    for group in models('ranch-statues', names):
        objects = [o for o in group.objects if o.type == 'MESH']
        for obj in objects:
            scene.collection.objects.link(obj)
            code = obj.data.materials[0].name.split('#')[1][:6]
            obj.data.materials[0] = palette[code]
            if obj.name.startswith('Cast pennant'):
                for v in obj.data.vertices:
                    v.co.y += .058*math.sin(14*v.co.x)
            if obj.name.startswith(('Chiselled face','Parted hair','Swept forelock','Nose','Brows')):
                for v in obj.data.vertices:
                    v.co.x *= 1.15
                    v.co.y *= 1.09
            if obj.name.startswith(('Boot', 'Chiselled face','Parted hair','Coat')):
                bevel(obj, .037)
            elif obj.name.startswith(('Footing','Granite','Top course','Lower bevel')):
                bevel(obj, .024)
            else:
                bevel(obj, .012)
        for side in (-1, 1):
            objects.append(ornament(.19*side, -.431, .34, .042, 4, bronze))
        objects.append(ornament(0, -.438, .34, .092, 5, gold))
        objects.append(ornament(0, -.253, 1.407, .09, 4, gold))
        turn = .16 if group.name == 'Statue-Harvest' else -.14
        transform = Matrix.Rotation(turn, 4, 'Z') @ Matrix.Diagonal((.91, 1, 1.12, 1))
        for o in objects:
            o.matrix_world = transform
        verts = [transform @ v.co for obj in objects for v in obj.data.vertices]
        bottom = min(up.dot(v) for v in verts)
        scale = min(20/max(abs(v.x) for v in verts), 51/(max(up.dot(v) for v in verts)-bottom))
        render(group.name.lower(), 42, 56, scale, bottom)
        for o in objects:
            scene.collection.objects.unlink(o)


def flame_material(name, bottom, top):
    # Flame colour comes from the gas itself. A diffuse surface here would
    # reflect the sky and neighbouring tongues and wash out the amber tips.
    mat = bpy.data.materials.new(name)
    nodes, link = mat.node_tree.nodes, mat.node_tree.links.new
    nodes.clear()
    axes = nodes.new('ShaderNodeSeparateXYZ')
    link(nodes.new('ShaderNodeTexCoord').outputs['Generated'], axes.inputs[0])
    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = rgb(bottom)
    ramp.color_ramp.elements[1].color = rgb(top)
    link(axes.outputs['Z'], ramp.inputs[0])
    glow = nodes.new('ShaderNodeEmission')
    glow.inputs['Strength'].default_value = 1.4
    link(ramp.outputs[0], glow.inputs[0])
    link(glow.outputs[0], nodes.new('ShaderNodeOutputMaterial').inputs[0])
    return mat


def flame(center, phase, index, layer, mat):
    # Stagger the crests and let a wave travel up each column of hot air.
    x, y, r, height = [(-.32, -.06, .19, .78), (.045, .025, .265, 1.08),
                       (.35, -.15, .17, .68), (-.12, -.22, .15, .51)][index]
    phase += index*2.41
    height *= (1+.12*math.sin(phase*2)+.10*math.cos(phase)) * (1, .77, .48)[layer]
    y -= r*(0, .56, .86)[layer]
    r *= (1, .78, .46)[layer]
    verts, faces = [], []
    for j in range(12):
        t = j/11
        width = r*(1-t)**.86*(.68+.67*math.sin(2.05*t+.48))
        wave = math.sin(phase-6*t)+.46*math.sin(phase*2-7*t)
        axis = center+x+.106*t*wave+.048*t
        for k in range(9):
            a = k*math.tau/9
            verts.append((axis+max(width,.001)*math.cos(a), y+width*.58*math.sin(a), .38+t*height))
            if j:
                i = (j-1)*9
                faces.append((i+k,i+(k+1)%9,i+(k+1)%9+9,i+k+9))
    mesh('Flame', verts, faces, mat)


def hearth():
    group, = models('campfire', ['Campfire'])
    base = []
    materials = {}
    for obj in group.objects:
        if obj.type != 'MESH' or obj.name.startswith(('Amber flame', 'Hot yellow core')):
            continue
        code = obj.data.materials[0].name.split('#')[1][:6]
        if code not in materials:
            materials[code] = pigment('Hearth', code, grain=12, hot=1.4 if code=='f28443' else 0)
        obj.data.materials[0] = materials[code]
        bevel(obj, .027 if obj.name.startswith('River stone') else .012)
        base.append(obj)
    layers = [flame_material('Amber', 'ffab06', 'ff3c02'),
              flame_material('Honey', 'fff159', 'ff8e09'),
              flame_material('White heat', 'fffec1', 'ffdd44')]
    bounce.data.energy = 0
    turn = Matrix.Rotation(-.14, 4, 'Z') @ Matrix.Diagonal((1, 1, 1.23, 1))
    verts = [turn @ v.co for o in base for v in o.data.vertices]
    bottom = min(up.dot(v) for v in verts)
    scale = min(16/max(abs(v.x) for v in verts), 29/(max(up.dot(v) for v in verts)-bottom))
    frames = 12
    for frame in range(frames):
        x = frame*34/scale
        phase = math.tau*frame/frames
        for obj in base:
            o = obj.copy()
            scene.collection.objects.link(o)
            o.matrix_world = Matrix.Translation((x, 0, 0)) @ turn
        for i in range(4):
            for j, mat in enumerate(layers):
                flame(x, phase, i, j, mat)
        glow = attach('Firelight', bpy.data.lights.new('Firelight', 'POINT'))
        glow.data.color = (1, .215, .014)
        glow.data.energy = 15+5*math.sin(phase*3)
        glow.data.shadow_soft_size = .28
        glow.location = (x, -.12, .69)
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    scene.view_settings.exposure = -.38
    render('hearth', 34*frames, 34, scale, bottom, (frames-1)*17/scale)


statues()
hearth()
