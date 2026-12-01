"""Build the three cave rarities, 80px portraits and four-direction walking atlas.

Run blender -b -P rare_monsters_source.py. Each model faces the negative Y axis.
"""
import math
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
import numpy as np
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parent / 'assets'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'BLENDER_WORKBENCH'
shade = scene.display.shading
shade.light = 'STUDIO'
shade.color_type = 'MATERIAL'
shade.show_shadows = True
shade.show_cavity = True
shade.cavity_type = 'WORLD'
scene.display.render_aa = 'OFF'
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.resolution_percentage = 100


def material(name, rgb):
    mat = bpy.data.materials.new(name)
    srgb = [int(rgb[i:i+2], 16)/255 for i in (0, 2, 4)]
    # Lift the midtones for the torch-lit battle stage, while keeping dark keylines.
    mat.diffuse_color = tuple(v**1.62 for v in srgb) + (1,)
    return mat


ink = material('Deep aubergine', '35334d')
brass = material('Bell brass', 'efb855')
honey = material('Burnished band', 'a45e28')
glint = material('Warm silver-gold', 'ffe8a3')
coral = material('Coral carapace', 'dc6657')
plum = material('Plum joints', '794956')
cream = material('Soft ivory', 'fff0d6')
lapis = material('Mirror bevel', '474777')
teal = material('Silvered blue glass', '80dfdd')
blue = material('Steel blue', '6297cb')
lilac = material('Lilac glints', 'dfb2ed')
silver = material('Mirror reflection', 'dffdf4')
indigo = material('Starlit hide', '6765a1')
midnight = material('Blue mane', '41365f')
dew = material('Winter white', 'd3dfef')


def group(name, x):
    bpy.ops.object.empty_add(type='PLAIN_AXES', location=(x, 0, 0))
    obj = bpy.context.object
    obj.name = name
    return obj


def finish(obj, name, mat):
    obj.name = name
    obj.parent = root
    obj.data.materials.append(mat)
    return obj


def oval(name, loc, rad, mat, tilt=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=7, location=loc)
    obj = finish(bpy.context.object, name, mat)
    obj.scale = rad
    obj.rotation_euler.x = tilt
    return obj


def stem(name, a, b, r1, r2, mat):
    a, b = Vector(a), Vector(b)
    delta = b-a
    bpy.ops.mesh.primitive_cone_add(vertices=7, radius1=r1, radius2=r2, depth=delta.length, location=(a+b)/2)
    obj = finish(bpy.context.object, name, mat)
    obj.rotation_euler = delta.to_track_quat('Z','Y').to_euler()
    return obj


def plate(name, points, faces, mat):
    data = bpy.data.meshes.new(name)
    data.from_pydata(points, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    return finish(obj, name, mat)


def arc(name, points, r, mat):
    data = bpy.data.curves.new(name, 'CURVE')
    data.dimensions = '3D'
    data.resolution_u = 1
    data.bevel_depth = r
    data.bevel_resolution = 1
    line = data.splines.new('POLY')
    line.points.add(len(points)-1)
    for pt, xyz in zip(line.points, points):
        pt.co = (*xyz, 1)
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    return finish(obj, name, mat)


def star(name, x, y, z, size, mat):
    rim = [(x + size*(1 if i%2==0 else .32)*math.sin(i*math.pi/4),
            y, z + size*(1.2 if i%2==0 else .38)*math.cos(i*math.pi/4)) for i in range(8)]
    return plate(name, rim+[(x,y-.045,z)], [(8,i,(i+1)%8) for i in range(8)], mat)


# The crab's home is a real cast bell. The flared lip, crown and loop all read at 32px.
root = crab = group('01 / Bell crab', 0)
levels = [(1.04,.81), (1.09,.98), (1.19,.98), (1.29,.84), (1.57,.70),
          (1.87,.64), (2.05,.49), (2.11,.32)]
segments = 16
verts = [(r*math.cos(i*math.tau/segments), .27+r*.91*math.sin(i*math.tau/segments), z)
         for z,r in levels for i in range(segments)]
faces = [(j*segments+i,j*segments+(i+1)%segments,(j+1)*segments+(i+1)%segments,(j+1)*segments+i)
         for j in range(len(levels)-1) for i in range(segments)]
bell = plate('Upturned brass handbell', verts, faces+[tuple(range(segments-1,-1,-1)),tuple(range(len(verts)-segments,len(verts)))], brass)
bell.data.materials.append(honey)
bell.data.materials.append(glint)
for i,poly in enumerate(bell.data.polygons):
    ring = i//segments
    if ring in (0,5): poly.material_index = 1
    if ring == 1: poly.material_index = 2
arc('Bell crown loop',[(.22*math.cos(t),.27,2.22+.23*math.sin(t)) for t in np.linspace(0, math.tau, 17)],.082,honey)
star('Cast bell mark', .04,-.416,1.63,.17,glint)
oval('Body', (0,-.35,.60), (.63,.70,.38), plum)
oval('Brow shell', (0,-.74,.77), (.60,.40,.36), coral)
for s in (-1,1):
    for dy in (0,.48,.90):
        hip = (s*.48,-.49+dy,.64)
        knee = (s*(.95+.13*dy),-.63+dy,.62)
        foot = (s*(1.13+.09*dy),-.79+dy,.10)
        stem('Walking leg', hip,knee,.13,.10,coral)
        stem('Tapered foot', knee,foot,.115,.028,plum)
    stem('Eye stalk',(s*.29,-.89,.91),(s*.36,-1.02,1.23),.075,.085,coral)
    oval('Pearl eye',(s*.36,-1.04,1.25),(.115,.11,.14),cream)
    oval('Eye',(s*.36,-1.125,1.26),(.060,.065,.09),ink)
    stem('Claw arm',(s*.54,-.66,.61),(s*.83,-.98,.59),.13,.115,plum)
    size = 1.18 if s==1 else .85
    oval('Palm',(s*.94,-1.03,.67),(.28*size,.25*size,.25*size),coral)
    stem('Outer pincer',(s*1.02,-1.08,.73),(s*1.19,-1.13,.82+.27*size),.145*size,.019,coral)
    stem('Inner pincer',(s*.89,-1.10,.76),(s*.91,-1.19,.92+.08*size),.10*size,.016,glint)


# Four folded wings: framed, faceted mirror tiles with a pale diagonal glint.
root = moth = group('02 / Mirror moth', 6)
for s in (-1,1):
    def wing(name, outline, facets):
        points=[(s*x,y+.25*x,z) for x,y,z in outline]
        center=sum((Vector(v) for v in points),Vector())/len(points)
        plate(name+' frame',points,[tuple(range(len(points)))],lapis)
        inner=[center+(Vector(v)-center)*.84+Vector((0,-.035,0)) for v in points]
        ridge=center+Vector((0,-.16,0))
        for side,tip,edge in [('obverse',ridge,inner),
                              ('reverse',center+Vector((0,.16,0)),[p+Vector((0,.075,0)) for p in inner])]:
            face=plate(name+' '+side,edge+[tip],[(i,(i+1)%len(edge),len(edge)) for i in range(len(edge))],facets[0])
            for mat in facets[1:]: face.data.materials.append(mat)
            for i,p in enumerate(face.data.polygons): p.material_index=i%len(facets)
    wing('Hindwing',[(.15,-.05,1.26),(.90,.08,1.26),(1.27,.38,.75),(.80,.36,.60),(.63,.47,.27),(.39,.23,.69)],
         [blue,teal,lapis,lilac])
    wing('Forewing',[(.12,-.13,1.25),(.49,-.18,1.87),(1.02,.00,2.18),(1.63,.28,2.33),(1.54,.29,1.72),(1.19,.24,1.32),(.65,.06,1.06)],
         [teal,silver,blue,teal,lilac,blue])
    arc('Sunline',[(s*.76,-.12,1.66),(s*1.0,-.054,1.78),(s*1.32,.07,2.05)],.03,silver)
    arc('Feathery antenna',[(s*.08,-.33,1.67),(s*.18,-.37,1.92),(s*.38,-.26,2.13)],.045,lapis)
    for i in range(3):
        stem('Antenna barb',(s*(.19+.05*i),-.34,1.94+.052*i),(s*(.21+.07*i),-.36,2.05+.053*i),.033,.01,glint)
    for i in range(2):
        arc('Foot',[(s*.10,-.07,1.20-i*.13),(s*.26,-.20,1.08-i*.15),(s*.32,-.26,1.15-i*.15)],.035,ink)
oval('Abdomen',(0,.09,1.00),(.14,.23,.44),lapis,-.42)
oval('Velvet thorax',(0,-.09,1.34),(.21,.23,.26),cream)
oval('Face',(0,-.25,1.57),(.19,.19,.19),ink)
for s in (-1,1): oval('Opal eye',(s*.125,-.383,1.60),(.069,.06,.093),lilac)


root = stag = group('03 / Star-ring stag', 12)
oval('Deep blue torso',(0,.08,1.25),(.42,.80,.49),indigo)
oval('Raised chest',(0,-.40,1.42),(.36,.43,.49),midnight)
stem('Neck',(0,-.37,1.42),(0,-.71,2.12),.31,.22,midnight)
oval('White throat',(0,-.65,1.78),(.23,.20,.43),dew,-.34)
oval('Head',(0,-.71,2.20),(.28,.37,.32),indigo)
oval('Muzzle',(0,-1.00,2.14),(.18,.23,.15),dew)
oval('Nose',(0,-1.165,2.16),(.137,.085,.095),ink)
oval('Brush tail',(0,.88,1.55),(.14,.29,.18),dew,.52)
for s in (-1,1):
    oval('Eye',(s*.225,-.912,2.27),(.09,.075,.074),glint)
    oval('Pupil',(s*.247,-.956,2.28),(.042,.036,.056),ink)
    ear=oval('Long ear',(s*.30,-.62,2.43),(.105,.14,.26),midnight)
    ear.rotation_euler.y=s*.91
    stem('Ear jewel',(s*.24,-.70,2.38),(s*.44,-.70,2.54),.052,.027,lilac)
    for front in (True,False):
        y = -.44 if front else .54
        x = s*(.24 if front else .27)
        knee = (x+s*.04, y+(.13 if front else .16), .65)
        foot = (x+s*.05, y+(-.15 if s==1 else .09), .16)
        stem('Upper leg',(x,y,1.24),knee,.14,.089,indigo)
        stem('Stocking',knee,foot,.085,.052,dew)
        oval('Hoof',(foot[0],foot[1]-.036,.115),(.073,.10,.08),honey)
    cx, cz = .55, 2.82
    halo=[(s*(cx+.34*math.cos(t)), -.67+.10*math.cos(t), cz+.40*math.sin(t)) for t in np.linspace(0,math.tau,19)]
    stem('Antler base',(s*.15,-.55,2.40),(s*.33,-.67,2.52),.087,.073,honey)
    arc('Orbital antler',halo,.054,brass)
    stem('Outer tine',(s*.85,-.60,2.92),(s*.99,-.49,3.10),.052,.01,brass)
    star('Floating star',s*cx,-.69,cz,.146,glint)
    for i in range(3):
        oval('Starlit flank',(s*(.36+.034*(i%2)),.07+.19*i,1.42+.06*(i%2)),(.043,.061,.044),glint)


bpy.ops.object.camera_add()
camera = bpy.context.object
camera.data.type = 'ORTHO'
scene.camera = camera
models = [
    (crab,'bell-crab',1.21,3.13,(3,-9,3.6)),
    (moth,'mirror-moth',1.37,3.86,(1.5,-9,2.3)),
    (stag,'star-stag',1.68,3.88,(5,-7.4,2.8)),
]


def frame(root, center_z, span, pitch, size):
    center=Vector((root.location.x,0,center_z))
    camera.location=center+Vector(pitch)
    camera.rotation_euler=(-Vector(pitch)).to_track_quat('-Z','Y').to_euler()
    camera.data.ortho_scale=span
    scene.render.resolution_x = scene.render.resolution_y = size


def render(path):
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


for model, kind, z, span, pitch in models:
    frame(model,z,span,pitch,80)
    render(ASSETS/'bestiary'/f'{kind}.png')

# The immutable row order is read by companion-trail.mjs; frames are down, left, right, up.
atlas = np.zeros((96,128,4), dtype=np.float32)
with TemporaryDirectory() as tmp:
    path = Path(tmp)/'facing.png'
    for row,(model,kind,z,span,pitch) in enumerate(models):
        frame(model,z,span,(0,-9,3.8),32)
        for col,angle in enumerate((-.17,-math.pi/2+.12,math.pi/2-.12,math.pi+.15)):
            model.rotation_euler.z=angle
            render(path)
            img=bpy.data.images.load(str(path),check_existing=False)
            img.colorspace_settings.name='Non-Color'
            px=np.empty(32*32*4,dtype=np.float32)
            img.pixels.foreach_get(px)
            bpy.data.images.remove(img)
            cell=px.reshape(32,32,4)
            yy,xx=np.nonzero(cell[:,:,3]>.5)
            cell=cell[yy.min():yy.max()+1,xx.min():xx.max()+1]
            height,width=cell.shape[:2]
            left=(32-width)//2+col*32
            base=(2-row)*32+1
            atlas[base:base+height,left:left+width]=cell
        model.rotation_euler.z=0
sheet=bpy.data.images.new('Rare cave companions',width=128,height=96,alpha=True)
sheet.colorspace_settings.name='Non-Color'
sheet.pixels.foreach_set(atlas.ravel())
sheet.filepath_raw=str(ASSETS/'actors'/'rare-companions.png')
sheet.file_format='PNG'
sheet.save()
bpy.data.images.remove(sheet)

frame(moth,1.45,17.8,(0,-12,3.2),80)
scene.render.resolution_x, scene.render.resolution_y = 640, 160
scene.render.filepath='//../assets/bestiary/'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'rare-monsters.blend'),compress=True)
