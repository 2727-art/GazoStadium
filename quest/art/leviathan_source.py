"""Build the river leviathan, its four map facings and its pearl in Blender."""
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
shade.cavity_ridge_factor = 1.25
scene.display.render_aa = 'OFF'
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.resolution_percentage = 100

def material(name, hex_value):
    mat = bpy.data.materials.new(name)
    # Blender expects linear RGB for display under the standard transform.
    rgb = [int(hex_value[i:i+2], 16)/255 for i in (0,2,4)]
    mat.diffuse_color = tuple(v/12.92 if v<.04045 else ((v+.055)/1.055)**2.4 for v in rgb)+(1,)
    return mat

ocean = material('Midnight scales','348598')
sides = material('Sea glass','4db8b1')
belly = material('Seafoam belly','b9e7bf')
dark = material('Deep creases','172b43')
fin = material('Cobalt membrane','337da2')
rim = material('Turquoise silhouette','69e7cf')
gold = material('Amber gaze','f6b75b')
ivory = material('Warm ivory','fff0c5')
nacre = material('Mother of pearl','a2d5e0')

def group(name):
    obj = bpy.data.objects.new(name,None)
    scene.collection.objects.link(obj)
    return obj

dragon = group('Leviathan | sovereign of the river')
treasure = group('Tide-calling pearl')
root = dragon

def color(obj,name,mat):
    obj.name = name
    obj.parent = root
    obj.data.materials.append(mat)
    return obj

def oval(name,point,scale,mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=8,location=point)
    obj = color(bpy.context.object,name,mat)
    obj.scale = scale
    return obj

def horn(name,a,b,r1,r2,mat):
    a,b = Vector(a),Vector(b)
    v = b-a
    bpy.ops.mesh.primitive_cone_add(vertices=7,radius1=r1,radius2=r2,depth=v.length,location=(a+b)/2)
    obj = color(bpy.context.object,name,mat)
    obj.rotation_euler = v.to_track_quat('Z','Y').to_euler()
    return obj

def mesh(name,verts,faces,mat):
    data=bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    data.update()
    obj=bpy.data.objects.new(name,data)
    scene.collection.objects.link(obj)
    return color(obj,name,mat)

# One continuous, tapering body. The head rises from the coils toward the viewer.
spine=[(-1.57,.12,.92,.035),(-1.54,.20,.69,.14),(-1.26,.33,.43,.22),
       (-.84,.45,.34,.27),(-.26,.54,.31,.33),(.44,.48,.35,.37),
       (1.04,.18,.43,.39),(1.28,-.24,.53,.40),(1.10,-.63,.59,.42),
       (.61,-.87,.60,.43),(.01,-.90,.62,.45),(-.55,-.70,.74,.47),
       (-.74,-.31,.98,.46),(-.71,-.10,1.36,.44),(-.51,-.11,1.72,.40),
       (-.18,-.18,1.94,.37),(.10,-.32,2.10,.33),(.24,-.44,2.25,.30)]
points=[Vector(p[:3]) for p in spine]
verts=[]; faces=[]; mats=[]
for i,center in enumerate(points):
    tangent=(points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized()
    across=tangent.cross(Vector((0,0,1))).normalized()
    upward=across.cross(tangent).normalized()
    radius=spine[i][3]
    for j in range(12):
        a=2*math.pi*j/12
        verts.append(center+radius*(across*math.cos(a)+upward*math.sin(a)))
    if i:
        for j in range(12):
            n=(j+1)%12
            faces.append(((i-1)*12+j,(i-1)*12+n,i*12+n,i*12+j))
            mats.append(2 if 7<=j<=10 else 1 if j in (0,5,6,11) else 0)
        if 2<i<len(points)-1 and i%2==0:
            base=center+upward*radius*.81
            horn('Crest spine',base,base+upward*radius*.92-tangent*.20,radius*.28,.015,rim)
body=mesh('Ribbon of plated scales',verts,faces,ocean)
body.data.materials.append(sides);body.data.materials.append(belly)
for poly,slot in zip(body.data.polygons,mats):poly.material_index=slot

# Crown and jaw, set at a three-quarter angle. Fins spread beyond the neck.
oval('Crowned head',(.27,-.54,2.31),(.47,.45,.36),ocean)
oval('Lower jaw',(.29,-.93,2.16),(.33,.36,.14),belly)
oval('Mouth',(.29,-.99,2.24),(.35,.34,.10),dark)
oval('Snout',(.29,-1.02,2.31),(.35,.38,.15),sides)
for sign in (-1,1):
    x=.27+sign*.34
    oval('Amber eye',(x,-.80,2.44),(.128,.095,.096),gold)
    oval('Slit pupil',(x,-.879,2.44),(.030,.027,.069),dark)
    oval('Reflected light',(x-.035,-.89,2.477),(.026,.018,.025),ivory)
    horn('Brow ridge',(.27+sign*.14,-.78,2.48),(.27+sign*.43,-.57,2.55),.085,.05,rim)
    horn('Ivory crown',(.27+sign*.25,-.41,2.50),(.27+sign*.46,-.17,2.83),.11,.055,ivory)
    horn('Crown tip',(.27+sign*.46,-.17,2.83),(.27+sign*.50,.08,3.03),.056,.002,gold)
    horn('Fang',(.27+sign*.25,-1.17,2.27),(.27+sign*.24,-1.20,2.105),.05,.004,ivory)
    anchor=Vector((.27+sign*.34,-.41,2.31))
    edge=[(.27+sign*.59,-.23,2.58),(.27+sign*1.01,-.05,2.72),
          (.27+sign*.80,-.05,2.43),(.27+sign*1.15,.02,2.39),
          (.27+sign*.85,-.08,2.22),(.27+sign*.96,-.03,2.10),
          (.27+sign*.54,-.20,2.10)]
    mesh('Fan fin',[anchor]+edge,[(0,k,k+1) for k in range(1,len(edge))],fin)
    for k in (1,3,5):horn('Crest fin ray',anchor,edge[k],.048,.012,rim)
    # Small pale markings follow the neck to break up its silhouette.
    for n in (12,14):
        c=points[n];oval('Neck scute',(c.x+sign*spine[n][3]*.68,c.y-.17,c.z),(.10,.11,.075),belly)
for tip in [(-1.94,.08,1.31),(-1.37,.31,1.47)]:
    mesh('Forked tail fin',[points[0],(-1.55,.24,.70),tip],[(0,1,2)],sides)
    horn('Tail fin ray',points[0],tip,.065,.008,rim)
oval('Brow pearl',(.27,-.79,2.59),(.115,.073,.102),nacre)

root=treasure
oval('Shell base',(0,.02,.36),(.89,.33,.39),sides)
for i in range(-3,4):
    a=i*.34
    horn('Fluted shell rib',(0,-.10,.14),(math.sin(a)*.85,-.05,.19+math.cos(a)*.57),.13,.09,rim)
oval('Dew pearl',(0,-.12,.74),(.41,.40,.42),nacre)
oval('Pearl lustre',(-.14,-.43,.90),(.13,.055,.095),ivory)
for s in (-1,1):horn('Gold setting',(s*.42,-.20,.25),(s*.59,-.15,.59),.095,.014,gold)
treasure.location.x=8

bpy.ops.object.camera_add()
camera=bpy.context.object
scene.camera=camera
camera.data.type='ORTHO'
def aim(center,offset,span,res):
    camera.location=Vector(center)+Vector(offset)
    camera.rotation_euler=(-Vector(offset)).to_track_quat('-Z','Y').to_euler()
    camera.data.ortho_scale=span
    scene.render.resolution_x,scene.render.resolution_y=res

def render(path):
    scene.render.filepath=str(path)
    bpy.ops.render.render(write_still=True)

aim((0,-.15,1.52),(2.1,-8,3.6),3.92,(80,80))
render(ASSETS/'bestiary'/'leviathan.png')
scene.render.filepath='//../assets/bestiary/leviathan.png'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'leviathan.blend'),compress=True)
aim((8,0,.68),(1,-8,2.4),2.05,(40,40))
render(ASSETS/'accessories'/'leviathan-pearl.png')
# Four map-facing sprites in one sheet; the river boss has one collected color.
with TemporaryDirectory() as temp:
    atlas=np.zeros((32,128,4),dtype=np.float32)
    for facing,angle in enumerate((-.17,-math.pi/2+.12,math.pi/2-.12,math.pi+.15)):
        dragon.rotation_euler.z=angle
        aim((0,0,1.48),(0,-9,3.8),3.90,(32,32))
        frame=Path(temp)/'facing.png'
        render(frame)
        img=bpy.data.images.load(str(frame),check_existing=False)
        img.colorspace_settings.name='Non-Color'
        raw=np.empty(32*32*4,dtype=np.float32)
        img.pixels.foreach_get(raw)
        cell=raw.reshape(32,32,4)
        rows=np.where(np.max(cell[:,:,3],axis=1)>.5)[0]
        sprite=np.zeros_like(cell)
        sprite[1:2+rows[-1]-rows[0]]=cell[rows[0]:rows[-1]+1]
        atlas[:,facing*32:facing*32+32]=sprite
        bpy.data.images.remove(img)
    sheet=bpy.data.images.new('River companion',width=128,height=32,alpha=True)
    sheet.colorspace_settings.name='Non-Color'
    sheet.pixels.foreach_set(atlas.ravel())
    sheet.filepath_raw=str(ASSETS/'actors'/'leviathan.png')
    sheet.file_format='PNG'
    sheet.save()
