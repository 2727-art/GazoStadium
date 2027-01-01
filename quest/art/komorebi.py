"""Blender 5.2 • rebuild the layered town in quest/assets/komorebi.

blender -b --factory-startup --python-exit-code 1 -P quest/art/komorebi.py
Pass -- --preview for a draft render in tmp/diorama. Requires Node for the map.
Add --season spring, --season autumn or --season winter after the -- separator
to bake the variants. The summer build owns the shared depth pass and .blend.
--new-year renders an independent winter preview with its own depth map.
"""
import json
import argparse
import math
import random
import struct
import subprocess
import sys
import zlib
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode=True
sys.path.insert(0, str(HERE))
from grove import build_grove

args=argparse.ArgumentParser()
args.add_argument('--season',choices=('spring','summer','autumn','winter'),default='summer')
SEASON=args.parse_known_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])[0].season
NEW_YEAR='--new-year' in sys.argv
if NEW_YEAR:
    SEASON='winter'
PREFIX='' if SEASON=='summer' else SEASON+'-'
TEMP = HERE.parents[1] / "tmp" / "diorama" / ('new-year' if NEW_YEAR else SEASON)
PREVIEW = "--preview" in sys.argv
OUT = TEMP if PREVIEW else HERE.parent / "assets" / "komorebi"
if NEW_YEAR and not PREVIEW:
    OUT=OUT/'new-year'
for directory in (TEMP, OUT):
    directory.mkdir(exist_ok=True, parents=True)
rng = random.Random(120914)
rand = rng.uniform
gen = np.random.default_rng(1412)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = "Komorebi | The village on the brook"
scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons['cycles'].preferences
if any(d.type == 'OPTIX' for d in prefs.get_devices_for_type('OPTIX')):
    prefs.compute_device_type = 'OPTIX'
    for d in prefs.devices:
        d.use = d.type == 'OPTIX'
    scene.cycles.device = 'GPU'
scene.cycles.samples = 4 if PREVIEW else 24
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 3
scene.cycles.diffuse_bounces = 2
scene.cycles.sample_clamp_indirect = 4
scale = 1 if PREVIEW else 3
scene.render.resolution_x, scene.render.resolution_y = 768*scale, 512*scale
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.image_settings.color_depth = '8'
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'

# Use the actual client map. Inverse orthographic projection lets game logic
# keep its 32 px cells while the scenery has depth and real cast shadows.
layout = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', """
import {TOWN_OBJECTS,createGame,tileAt,COLS,ROWS} from './game-core.mjs';
const g=createGame();
console.log(JSON.stringify({objects:TOWN_OBJECTS,grid:Array.from({length:ROWS},
  (_,y)=>Array.from({length:COLS},(_,x)=>tileAt(g,x,y)))}));
"""], cwd=HERE.parent))
landmarks = {o['kind']:o for o in layout['objects'] if o['kind']!='tree'}
trees = [o for o in layout['objects'] if o['kind']=='tree']
grid = np.array(layout['grid'])
slope = .565
def wy(y):
    return (8-y)/slope

def attach(name, data):
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    return obj

camera = attach('Field • orthographic', bpy.data.cameras.new('Town lens'))
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 24
towards = Vector((0,-math.sqrt(1-slope**2),slope))
camera.location = Vector((12,0,0))+towards*45
camera.rotation_euler = (-towards).to_track_quat('-Z','Y').to_euler()
scene.camera = camera

def rgb(code):
    return tuple((int(code[i:i+2],16)/255.)**2.2 for i in (0,2,4))

def pigment(mat, base, frequency=0, rough=.78, bump=.025, emission=0):
    mat.diffuse_color=(*base,1)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Specular IOR Level'].default_value = .27
    if emission:
        bsdf.inputs['Emission Color'].default_value = (*base,1)
        bsdf.inputs['Emission Strength'].default_value = emission
    bsdf.inputs['Base Color'].default_value=(*base,1)
    if frequency:
        noise=nodes.new('ShaderNodeTexNoise')
        noise.location=(-610,-180)
        noise.inputs['Scale'].default_value=frequency
        noise.inputs['Detail'].default_value=4
        noise.inputs['Roughness'].default_value=.68
        geom=nodes.new('ShaderNodeNewGeometry')
        geom.location=(-850,-180)
        links.new(geom.outputs['Position'],noise.inputs[0])
        ramp=nodes.new('ShaderNodeValToRGB')
        ramp.location=(-370,160)
        for n,fac in enumerate([.42,1.34]):
            ramp.color_ramp.elements[n].position=.26+.46*n
            ramp.color_ramp.elements[n].color=tuple(min(v*fac,1) for v in base)+(1.,)
        links.new(noise.outputs[0],ramp.inputs[0])
        links.new(ramp.outputs[0],bsdf.inputs['Base Color'])
        relief=nodes.new('ShaderNodeBump')
        relief.location=(-300,-205)
        relief.inputs['Strength'].default_value=.45
        relief.inputs['Distance'].default_value=bump
        links.new(noise.outputs[0],relief.inputs['Height'])
        links.new(relief.outputs[0],bsdf.inputs['Normal'])
    return mat

def material(name, code, *args, **kwargs):
    return pigment(bpy.data.materials.new(name),rgb(code),*args,**kwargs)

def mesh(name,vertices,faces,mat,indices=None):
    data=bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj=attach(name,data)
    if indices is None:
        data.materials.append(mat)
    else:
        for m in mat:
            data.materials.append(m)
        data.polygons.foreach_set('material_index',np.asarray(indices,dtype=np.int32))
    return obj

def bevel(obj,size):
    mod=obj.modifiers.new('Soft worn edges','BEVEL')
    mod.width=size
    mod.segments=2 if not PREVIEW else 1
    return obj

def box(name, x,y,z,w,d,h,mat, turn=0, edge=.014):
    verts=[(vx*w/2,vy*d/2,vz*h/2) for vz in (-1,1) for vx,vy in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    obj=mesh(name, verts, [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],mat)
    obj.location=x,y,z
    obj.rotation_euler.z=turn
    if edge:
        bevel(obj,edge)
    return obj

def beam(start,end,r,mat,name='Hewn timber',n=8):
    a,b=Vector(start),Vector(end)
    delta=b-a
    verts=[(math.cos(i*math.tau/n)*r,math.sin(i*math.tau/n)*r,z) for z in (0,delta.length) for i in range(n)]
    faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    obj=mesh(name,verts,faces,mat)
    obj.location=a
    obj.rotation_euler=delta.to_track_quat('Z','Y').to_euler()
    return obj

# Creek banks interpolate between the actual water cells. Keep their crowns
# close to the walkable surface. Pebbles and grass break up the silhouette.
water=np.isin(grid,['bridge','water'])
columns=np.where(np.any(water,axis=0))[0]
banks_x=np.r_[-1,columns+.5,12.5]
north=np.r_[8.05, np.argmax(water[:,columns],axis=0),17]
south=np.r_[10.4,16-np.argmax(water[::-1,columns],axis=0),18.7]
def creek(x,y):
    noise=.063*np.sin(x*8.3)+.035*np.sin(x*23.7)
    return np.maximum(np.interp(x,banks_x,north)+noise-y,y-np.interp(x,banks_x,south)+noise)
def rise(x,y):
    t=np.clip((creek(x,y)+.38)*2.1,0,1)
    return -.88*(1-t)**2+.023*np.sin(x*2.8+y*3)+.019*np.sin(y*3.6-x*1.3)

paths=np.pad(np.isin(grid,['path','bridge','plaza']).astype(float),1,mode='edge')
def road(x,y):
    u=np.clip(x+.5+.10*np.sin(y*3)+.07*np.sin(y*6.5+x*2),0,24.99)
    v=np.clip(y+.45+.09*np.sin(x*3.2)+.06*np.cos(x*6-y*2.7),0,16.99)
    i,j=u.astype(int),v.astype(int)
    a,b=u-i,v-j
    return (paths[j,i]*(1-a)+paths[j,i+1]*a)*(1-b)+(paths[j+1,i]*(1-a)+paths[j+1,i+1]*a)*b

def snow_cover(x,y):
    # Wind-scoured patches. Evaluate the same continuous field at ground
    # vertices and blade roots to avoid a seam between the two meshes.
    wind=(np.sin(3*x+np.sin(y*3.4))+.87*np.cos(4.3*y-1.4*x)
          +.42*np.sin(7*x-11*y)+.27*np.sin(22*x+16*y))
    return np.clip(.64+wind*.48,.08,1)

def snow_on_roofs():
    # A shared world-space noise field stretches over the seams in the tiles.
    # Copy the tile material once so painted timber stays dry below the eaves.
    caps={}
    for obj in scene.objects:
        if not obj.name.startswith(('Hand-laid clay tile','Ridge cap','Board | roof','Board | ridge',
                                    'Velvet moss','Chimney cornice','Chimney cap','Pointed fence cap')):
            continue
        original=obj.data.materials[0]
        ridge=obj.name.startswith(('Ridge cap','Board | ridge','Chimney','Pointed fence cap'))
        key=(original,ridge)
        if key not in caps:
            mat=original.copy()
            nodes,links=mat.node_tree.nodes,mat.node_tree.links
            base=nodes.get('Principled BSDF').inputs['Base Color']
            noise=nodes.new('ShaderNodeTexNoise')
            noise.inputs['Scale'].default_value=1.35
            noise.inputs['Detail'].default_value=5
            geom=nodes.new('ShaderNodeNewGeometry')
            links.new(geom.outputs['Position'],noise.inputs['Vector'])
            ramp=nodes.new('ShaderNodeValToRGB')
            ramp.color_ramp.elements[0].position=.26 if ridge else .435
            ramp.color_ramp.elements[1].position=.36 if ridge else .537
            links.new(noise.outputs['Fac'],ramp.inputs[0])
            mix=nodes.new('ShaderNodeMixRGB')
            links.new(ramp.outputs[0],mix.inputs[0])
            if base.is_linked:
                links.new(base.links[0].from_socket,mix.inputs[1])
            else:
                mix.inputs[1].default_value=base.default_value[:]
            mix.inputs[2].default_value=(*rgb('edf8ff'),1)
            links.new(mix.outputs[0],base)
            caps[key]=mat
        obj.data.materials[0]=caps[key]

def windfall():
    # Small banks of leaves and petals blown onto the verge and outer paving.
    spring=SEASON=='spring'
    colors=('ffc4d8','ffe1dd','ee8ca8') if spring else ('c44011','f3a321','a03318')
    mats=[material('Windfall',color,emission=.13) for color in colors]
    r=random.Random(922)
    vertices,faces,indices=[],[],[]
    for cx,cy in [(3.2,7.2),(4.2,8.8),(8.5,8.8),(8.7,5.8),(10.7,10.61),(13.3,10.1),
                  (15.2,9.86),(15.8,6.14),(18.48,9.1),(19.98,10.2),(16.34,11.9),(5.6,10.2)]:
        for _ in range(r.randint(15,36)):
            x,y=r.gauss(cx,.52),r.gauss(cy,.33)
            if creek(x,y)<.12:
                continue
            v=wy(y)
            plaza=math.hypot(x-11.5,(v-wy(8.12))/1.29)<3.22
            z=.062 if plaza else rise(x,y)+.016
            a=r.random()*math.tau
            size=r.uniform(.029,.058)*(1 if spring else 1.44)
            u=math.cos(a)*size
            w=math.sin(a)*size
            k=len(vertices)
            vertices.extend(((x-u,v-w,z),(x+w*.57,v-u*.57,z+.009),
                             (x+u,v+w,z+.005),(x-w*.57,v+u*.57,z+.012)))
            faces.append((k,k+1,k+2,k+3))
            indices.append(r.randrange(3))
    mesh('Along the verge',vertices,faces,mats,indices)

def ground():
    x,y=np.meshgrid(np.linspace(-1,25,341),np.linspace(17,-1.5,372))
    h=rise(x,y)
    factor=np.clip((road(x,y)-.19)*3,0,1)
    meadow=np.clip(.42+.17*np.sin(x*2+y*2.6)+.13*np.sin(x*1.7-y*2.4)+gen.random(x.shape)*.22,0,1)
    low,high={
        'spring':('629642','b0cd54'),'summer':('498333','9fc83f'),
        'autumn':('788039','c5b750'),'winter':('486853','889977'),
    }[SEASON]
    grass=np.array(rgb(low))+meadow[...,None]*(np.array(rgb(high))-rgb(low))
    if SEASON=='winter':
        # Let the first snow settle on the grass, leaving the paths clear.
        snow=snow_cover(x,y)[...,None]
        grass=grass*(1-snow)+np.array(rgb('dfedf5'))*snow
    sand=np.array(rgb('bb8c4e'))*(.86+.33*gen.random(x.shape))[...,None]
    col=grass+(sand-grass)*factor[...,None]
    pit=np.clip(1.6-((x-8.5)/.59)**2-((y-11.6)/.398)**2,0,1)[...,None]
    col+=pit*(np.array(rgb('78523e'))-col)
    col[creek(x,y)<.06]=rgb('8e8160')
    mat=material('Grass and sandy loam','ffffff',9,bump=.058)
    tree=mat.node_tree
    attr=tree.nodes.new('ShaderNodeVertexColor')
    attr.layer_name='Biomes'
    attr.location=(-405,450)
    mix=tree.nodes.new('ShaderNodeMixRGB')
    mix.location=(-90,310)
    mix.blend_type='MULTIPLY'
    mix.inputs[0].default_value=1
    tree.links.new(attr.outputs[0],mix.inputs[1])
    tree.links.new(tree.nodes.get('Color Ramp').outputs[0],mix.inputs[2])
    tree.links.new(mix.outputs[0],tree.nodes.get('Principled BSDF').inputs[0])
    data_grid('Rolling meadow',x,wy(y),h,mat,col)
    # Surface normals are rippled on two scales for the cold sky reflections.
    u,v=np.meshgrid(np.linspace(-1,13,285),np.linspace(-16,1,342))
    z=-.245+.008*np.sin(21*v+np.sin(6*u)*2)+gen.uniform(-.012,.012,u.shape)
    river=material('Bluegreen water','2abac6',4,.105,.019)
    river.node_tree.nodes.get('Principled BSDF').inputs['Specular IOR Level'].default_value=.38
    dist=np.clip(-creek(u,8-v*slope)*1.55,0,1)
    tint=rgb('5debc2')+(np.array(rgb('076d88'))-rgb('5debc2'))*dist[...,None]
    ripple=np.sin(19*v+1.5*np.sin(u*6+v*5)+np.sin(8*u-v*6))
    caustic=np.cos(17*v+1.3*np.cos(6*u-4*v)+np.sin(6*u+3*v))
    tint*=((.8+.24*ripple)+.46*np.maximum(caustic,0)**3)[...,None]
    attr=river.node_tree.nodes.new('ShaderNodeVertexColor')
    attr.layer_name='Biomes'
    attr.location=(-310,340)
    river.node_tree.links.new(attr.outputs[0],river.node_tree.nodes.get('Principled BSDF').inputs[0])
    data_grid('Clear brook',u,v,z,river,tint)

def data_grid(name,x,y,z,mat,col):
    nr,nc=x.shape
    idx=np.arange(x.size).reshape(nr,nc)[:-1,:-1].ravel()
    polys=np.column_stack((idx,idx+1,idx+nc+1,idx+nc))
    obj=mesh(name,np.column_stack((x.ravel(),y.ravel(),z.ravel())).tolist(),polys.tolist(),mat)
    data=obj.data
    colors=data.color_attributes.new(name='Biomes',type='FLOAT_COLOR',domain='POINT')
    colors.data.foreach_set('color',np.column_stack((col.reshape(-1,3),np.ones(x.size))).astype('f').ravel())
    data.polygons.foreach_set('use_smooth',np.ones(len(polys),dtype=bool))


# Irregular rings of hand-cut paving surround the fountain. The outer ring
# breaks into isolated stepping stones along each of the approach paths.
def paving():
    palette=[material("Limestone "+color,color,12,bump=.045) for color in
             ('c0aa85','d2bc92','c9b699','bba482','ad9a7a','cdaf83','a49374')]
    rim=material('Brass inlay','e7ae52',6,.37)
    granite=material('Slate border','6c827a',6)
    center=wy(8.12)
    for i in range(10):
        inner,outer=i*.322+.012,(i+1)*.322
        n=round(math.pi*(inner+outer)/.46)
        for j in range(n):
            a=(j+(i%2)*.52)*math.tau/n
            b=a+math.tau/n-.003
            h=rand(.031,.055)
            color=granite if i in (3,9) else rng.choice(palette)
            if i==4 and j%3==0:
                color=rim
            verts=[(11.5+r*math.cos(t),center+1.29*r*math.sin(t),z)
                   for z in (-.062,h) for t,r in [(a,inner),(a,outer),(b,outer),(b,inner)]]
            bevel(mesh('Plaza | setts',verts,[(0,3,2,1),(4,5,6,7),(0,1,5,4),
                   (1,2,6,5),(2,3,7,6),(3,0,4,7)],color),.017)
    for _ in range(250):
        x,y=rand(3,20.5),rand(3.9,12.3)
        if road(np.array([x]),np.array([y]))[0]<.64 or creek(x,y)<.26:
            continue
        if math.hypot(x-11.5,(wy(y)-center)/1.29)<3.4:
            continue
        w=rng.choice([.11,.18,.33,.48])
        box('Rutted flagstone',x,wy(y),rise(x,y)-.034,w,w*.7,.106,rng.choice(palette),rand(-.4,.4),.035)
    # Fractured banks with mossy cobbles and a few stones in the stream.
    colors=[material('Waterworn rock',v,10,bump=.09) for v in
            ('61584b','695a48','999a70','706850','918769','677e40','635f48')]
    verts,faces,hues=[],[],[]
    for i in range(630):
        x=rand(-.8,11)
        y=np.interp(x,banks_x,north if i%2 else south)+rand(-.19,.19)
        r=rand(.054,.30)
        z=-.18
        if i%13==0:
            y+=rand(-.51,.51)
            r*=1.38
            z=-.28
        idx=len(verts)
        n=7
        tint=rng.randrange(len(colors))
        for k,(radius,height) in enumerate(((.94,-.86),(1,.25),(.64,.86),(.28,1))):
            for j in range(n):
                t=math.tau*(j+k*.16)/n
                width=radius*rand(.77,1.25)
                verts.append((x+math.cos(t)*r*width,wy(y)+math.sin(t)*r*width,z+r*(height+rand(-.15,.17))))
                if k:
                    u=idx+(k-1)*n
                    faces.append((u+j,u+(j+1)%n,u+n+(j+1)%n,u+n+j))
                    hues.append(tint)
        faces.append(tuple(range(idx+n*3,idx+n*4)))
        hues.append(tint)
    mesh('Brook | exposed bedrock',verts,faces,colors,hues)

def wildflowers():
    # Leaf and petal triangles are batched to keep the scene editable.
    x,y=gen.uniform([-.2,0],[24.2,16.6],size=(65000,2)).T
    valid=(creek(x,y)>.095)&(road(x,y)<gen.uniform(.21,.53,len(x)))
    # A shallow sandy patch beneath the open fire.
    valid &= ((x-8.5)/.55)**2+((y-11.6)/.35)**2 > 1
    x,y=x[valid],y[valid]
    width=.11+.025*np.sin(x*4+y*5)+.025*np.sin(y*3-x*2)
    height=(width*gen.uniform(.46,1.54,len(x))).repeat(5)
    x=x.repeat(5)+gen.uniform(-.055,.055,len(height))
    y=y.repeat(5)+gen.uniform(-.035,.035,len(height))
    z=rise(x,y)-.012
    n=len(x)
    a=gen.uniform(0,math.tau,n)
    w=gen.uniform(.012,.031,n)
    base=np.column_stack((x,wy(y),z))
    side=np.column_stack((w*np.cos(a),w*np.sin(a),np.zeros(n)))
    lean=np.column_stack((.32+.5*np.sin(a),.52*np.cos(a),np.ones(n)))
    vertices=np.stack((base-side,base+side,base+lean*height[:,None]),axis=1).reshape(-1,3)
    grasses={
        'spring':'67aa37 549037 99d341 7dbc31 b8d468 60982d c0df4a',
        'summer':'5b9d27 477f23 98c530 65b520 afce43 508f21 b8dd36',
        'autumn':'9b9b2e 85853b c9b533 89a432 d9b05e 6a8131 e4bf51',
        'winter':'58725a 46604c a0a479 869666 b8b788 61785d b4ba9b',
    }
    palette=[material('Wild grass',code,emission=.105) for code in grasses[SEASON].split()]
    indices=gen.integers(len(palette),size=n)
    if SEASON=='winter':
        frost=snow_cover(x,y)
        # Deterministic material choices without changing any scenery anchors.
        white=np.random.default_rng(808).random(n)<frost
        indices[white]=len(palette)+indices[white]%3
        palette.extend(material('Rime',code) for code in ['c4dce5','e9f5ff','f5fbff'])
        vertices[2::3,2]-=height*frost*.56
    mesh('Meadow • blades',vertices.tolist(),np.arange(n*3).reshape(-1,3).tolist(),palette,indices)
    colors={
        'spring':'fff2ed ffadcb ffebbc ff7ea1 ee4a88 fff3ef d596f2',
        'summer':'fff2cd ffb51c ffcf30 ff6b80 f3374a fffcea ab91fc',
        'autumn':'f8d887 ef7f18 f4ad27 cc4720 a42b15 edbe62 cd724d',
        'winter':'f6fafe d3e7f8 cde9ef dce8ef fffcf9 e2eef9 dfe9ff',
    }[SEASON].split()+['72ad20','487b20']
    palette=[material('Bloom',c,emission=.38 if i<7 else .05) for i,c in enumerate(colors)]
    verts,polys,hues=[],[],[]
    for cx,cy in [(rand(0,24),rand(1.1,16)) for _ in range(95)]+[
            (9.4,11.4),(8.1,12.1),(15.1,4.6),(14.1,4),(12,12.5),(18.2,11.4),(2.8,6.8),
            (3.95,9.8),(6.4,10.65),(6.4,4.2),(20.85,10.4),(3.7,14.6),(7.7,10.3)]:
        tint=rng.choice([0,1,2,3,4,5,6,5,1])
        for _ in range(rng.randint(22,65)):
            x,y=rng.gauss(cx,.51),rng.gauss(cy,.32)
            if creek(x,y)<.12 or road(np.array([x]),np.array([y]))[0]>.36:
                continue
            z=rise(x,y)
            yy=wy(y)
            h=rand(.14,.31)
            s=rand(.019,.049)
            k=len(verts)
            verts.extend([(x-.017,yy,z),(x+.023,yy,z),(x,yy,z+h)])
            polys.append((k,k+1,k+2))
            hues.append(rng.choice((7,8)))
            tilt=rand(.1,1.1)
            for j in range(5):
                a=j*math.tau/5+tilt
                k=len(verts)
                verts.append((x,yy,z+h))
                for u in [a-.58,a+.58]:
                    verts.append((x+math.cos(u)*s,yy+math.sin(u)*s,z+h+s*(.41+tilt*math.sin(u))))
                polys.append((k,k+1,k+2))
                hues.append(tint if rng.random()<.88 else 0)
    if SEASON!='winter':
        mesh('Poppies, buttercups and daisies',verts,polys,palette,hues)

wood=[material('Larch planks',v,7,bump=.042) for v in ('855333','916342','af794c','774229','a06a43')]
brass=material('Old bronze','ecb950',4,.34)
rope=material('Jute','b59862',24)
def bridge():
    for i in range(22):
        y=10.76+(i+.5)*.165
        z=.07+.078*math.sin(math.pi*i/21)
        box('Bridge | plank',5.5,wy(y),z,rand(1.2,1.31),.275,.12,rng.choice(wood),rand(-.022,.022))
    for x in [4.92,6.08]:
        box('Stringer',x,wy(12.5),.016,.14,6.36,.24,wood[3])
        last=None
        for y in np.linspace(10.82,14.2,5):
            beam((x,wy(y),-.31),(x,wy(y),.67),.094,wood[0])
            for z in (.47,.52,.57):
                beam((x,wy(y),z),(x,wy(y),z+.04),.105,rope)
            beam((x,wy(y),.67),(x,wy(y),.71),.091,wood[2])
            if last:
                prev=last
                for j in range(1,8):
                    t=j/7
                    v=(x,last[1]*(1-t)+wy(y)*t,.55-.169*math.sin(t*math.pi))
                    beam(prev,v,.032,rope,'Bridge | hand rope',5)
                    prev=v
            last=(x,wy(y),.55)

def south_road():
    # A paired set of crimson tournament standards at the bridge landing.
    # The stone walk continues through the bottom edge at TOWN_TARGETS.stadium.
    stone=[material('Granite',v,9,bump=.03) for v in ('958270','b6a088','c3ab89','af9077','7b6c61')]
    ruby=material('Tournament velvet','a01830',16,bump=.01)
    damask=material('Tournament silk','e22d36',11,bump=.02)
    gold=material('Embroidered gold','ffd36b',5,.32,emission=.36)
    rng=random.Random(5812)
    for i in range(9):
        v=wy(14.47+i*.23)
        for j in range(-1,2):
            box('Stadium | paver',5.5+j*.4,v,.021,.391,.388,.111,rng.choice(stone[:4]),rng.uniform(-.021,.021),.025)
        for side in (-1,1):
            box('Stadium | edging',5.5+.661*side,v,.024,.103,.392,.127,stone[4],edge=.019)
    for s in (-1,1):
        x=5.5+s*.786
        y=wy(15.36)
        def post(o):
            return mark(o,15.33)
        for z,h,w,m in [(-.31,1,.39,stone[4]),(.24,.11,.432,stone[1]),(.39,.21,.318,stone[3]),(.53,.09,.355,stone[1])]:
            post(box('Stadium | gatepost',x,y,z,w,w,h,m,edge=.023))
        for a,b,r,mat in [(.57,2.39,.044,wood[3]),(.57,.68,.089,brass),(1.96,2.08,.064,brass),
                            (2.13,2.19,.101,brass),(2.19,2.42,.084,glass),(2.42,2.51,.113,brass),(2.51,2.61,.046,brass)]:
            post(beam((x,y,a),(x,y,b),r,mat,'Stadium | torch',10))
        post(beam((x-.12*s,y,2.04),(x+.81*s,y,2.04),.048,brass,'Stadium | crossbar'))
        # Folded swallowtail standards with a gold-trimmed diamond crest.
        def point(u,v,offset=0):
            return (x+s*(.089+.62*u+.12*v*v),y-.06-.080*math.sin(8*u+2*v)-offset,2.04-v*(1.14+.265*abs(2*u-1)))
        n=16
        vertices=[point(i/n,j/n) for j in range(n+1) for i in range(n+1)]
        faces=[];ids=[]
        for j in range(n):
            for i in range(n):
                k=j*(n+1)+i
                faces.append((k,k+1,k+n+2,k+n+1))
                ids.append(2 if i in (0,n-1) or j in (1,n-2) else (1 if 2<i<11 else 0))
        post(mesh('Stadium | draped pennant',vertices,faces,[ruby,damask,gold],ids))
        for rad,mat,offset in [(.342,gold,.061),(.197,ruby,.091),(.093,gold,.107)]:
            pts=[point(.5+rad*math.cos(t),.418+rad*.67*math.sin(t),offset) for t in (0,math.pi/2,math.pi,math.pi*1.5)]
            post(mesh('Stadium | lozenge',pts,[(0,1,2,3)],mat))
        light(x,y-.12,2.31,30)
        light(x,y-.1,.66,14,.52)

def woodland():
    rng.seed(956)
    anchors=[]
    for o in trees:
        x,y=o['x'],o['y']
        h=rand(2.30,3.75)
        if 13<x<20 and y>13:
            h=rand(1.68,2.58)
        anchors.append((x,wy(y),h,h*rand(.65,.95)))
    for i in range(18):
        anchors.append((i*1.48,wy(rand(-.54,.51)),rand(2.5,4.2),rand(2.4,3.7)))
    for x,y in [(-.24,8),(24.46,9.6),(20,17.54),(21.7,17.8),(18.1,18.35),
                (1.7,17.74),(.36,17.5),(13,18.26),(23.5,16.91)]:
        anchors.append((x,wy(y),rand(2.66,3.95),rand(2.5,4.1)))
    bushes=[]
    for cx,cy,n in [(3.1,5.2,5),(5.8,3.8,7),(7.1,3.35,3),(1,8,4),(21.3,7.6,4),
                    (19.3,5.98,6),(21,5.25,4),(15.9,3.5,4),(12.4,2.21,5),(23.3,9.6,3),
                    (20.9,12.1,5),(18.9,14,5),(13.6,15.6,5),(15.2,13.65,4),(2,14,4),
                    (18.2,12.88,2),(7.27,10.51,3),(1.3,3.59,3),(7.73,4.25,2),(3.3,15.88,2)]:
        for _ in range(n):
            x,y=rand(cx-1,cx+1),rand(cy-.44,cy+.44)
            h=rand(.4,.93)
            bushes.append((x,wy(y),h,h*1.55))
    build_grove(anchors,bushes,SEASON)


glass=material('Warm window glass','ffaf48',rough=.21,emission=.36)
flame=material('Firelight','ff912b',emission=6)
aqua=material('Fresh spring','57e0e7',rough=.2,emission=.43)
evening=[]
def light(x,y,z,power,radius=.32,color=(1,.45,.12)):
    obj=attach('Glow',bpy.data.lights.new('Lantern','POINT'))
    obj.location=x,y,z
    obj.data.shadow_soft_size=radius
    obj.data.energy=0
    obj.data.color=color
    evening.append((obj,power))
    return obj

# Object index stores the foot depth in two-pixel increments (including branches
# extending in front of the character). Zero means non-occluding terrain.
def mark(obj,y):
    obj.pass_index=min(255,round(16*y))
    return obj

def village():
    # Load meshes (not the original sprite cameras) into a single scene.
    # Local +Y is the back wall. Doorsteps land on the client target cells.
    models={'Smithy':(1.18,1.41,-.20),'Cottage':(1.08,1.09,.22),'Guild':(.99,1.06,-.06),
            'Item-Shop':(1.15,1.27,-.18),'Gate':(1.01,.51,.045),
            'Fountain':(1.16,.48,0),'Ranch-Gate':(1.04,.05,-.045),'Cart':(.75,.26,-.4)}
    with bpy.data.libraries.load(str(HERE/'town.blend')) as (available,destination):
        destination.collections=list(models)
    processed=set()
    for group in destination.collections:
        size,front,turn=models[group.name]
        anchor=landmarks.get(group.name.lower(),dict(x=7.68,y=6.8))
        x,y=anchor['x'],anchor['y']
        scene.collection.children.link(group)
        for o in list(group.objects):
            if o.type!='MESH':
                group.objects.unlink(o)
                continue
            o.location=x,wy(y)+front*size,.056 if group.name=='Fountain' else 0
            o.scale=(size,)*3
            o.rotation_euler.z=turn
            mark(o,y)
            if o.name.startswith(('Recessed glass','Cave lantern')):
                o.data.materials[0]=glass
            elif o.name.startswith('Glowing coals'):
                o.data.materials[0]=flame
            elif o.name.startswith(('Basin water','Top pool','Aqua spout','Falling water')):
                o.data.materials[0]=aqua
            elif o.name.startswith(('Deep cave recess','Passage into')):
                o.data.materials[0]=material('Dark passage','091320')
            else:
                for m in o.data.materials:
                    if m in processed:
                        continue
                    processed.add(m)
                    pigment(m,tuple(m.diffuse_color[:3]),9,bump=.031)
            if len(o.data.vertices)==8:
                bevel(o,.018)
    for x,y,z,power in [(5.55,6.99,1.05,46),(7.02,7.02,.52,44),(8.94,4.18,1,31),
                        (18,5.11,1.08,54),(16.57,5.16,1.09,35),(18.57,8.87,.93,38),
                        (20.43,8.83,.93,38),(16.48,13.11,1.64,40),(13.5,6.73,1,22)]:
        light(x,wy(y),z,power)
    light(13.65,wy(4.06),1.14,44)
    light(8.5,wy(11.52),.54,60,.47,(1,.26,.038))
    light(20.5,wy(2.6),.98,68,.64,(.61,.2,1))
    light(11.5,wy(7.95),1.31,64,.58,(.22,.84,1))
    # Roofed double-post noticeboard.
    def board(*args):
        mark(box('Board | '+args[0],*args[1:]),6.45)
    x,y=13.5,wy(6.45)
    paper=material('Notices','ffe5a1',7)
    for side in (-1,1):
        board('post',x+.49*side,y,.66,.114,.12,1.32,wood[0])
        board('collar',x+.49*side,y,.23,.14,.15,.09,brass)
        tile=mark(box('Board | roof',x,y+.18*side,1.39,1.47,.43,.088,wood[0]),6.45)
        tile.rotation_euler.x=-side*.44
    board('ridge',x,y,1.49,1.5,.12,.12,wood[3])
    board('plaque',x,y-.056,.92,1.1,.08,.68,wood[3])
    for dx,dz,w,d,ang in [(-.26,.91,.31,.4,-.08),(.09,.97,.23,.33,.15),(.28,.83,.18,.25,-.12)]:
        note=mark(box('Pinned paper',x+dx,y-.107,dz,w,.014,d,paper),6.45)
        note.rotation_euler.y=ang
        for j in range(3):
            board('line',x+dx,y-.125,dz+.06-j*.065,w*.59,.01,.018,wood[1])
    for x,y in [(9.23,6.92),(14.72,9.83),(3.17,6.94),(6.38,10.8),(14.29,13.1),(11.86,4.05)]:
        v=wy(y)
        mark(beam((x,v,0),(x,v,1.21),.052,wood[3]),y)
        for z,r,h,m in [(.12,.116,.22,wood[0]),(1,.135,.075,brass),(1.17,.109,.26,glass),
                        (1.35,.19,.119,wood[3]),(1.448,.094,.076,brass)]:
            mark(beam((x,v,z-h/2),(x,v,z+h/2),r,m,n=6),y)
        light(x,v-.05,1.12,49)

scene.world=world=bpy.data.worlds.new('Sky')
world.use_nodes=True
sky=world.node_tree.nodes.get('Background')
sun=attach('Key light',bpy.data.lights.new('Sun','SUN'))
def lighting(period):
    night=period=='night'
    dawn=period=='morning'
    direction=(1.42,-.52,-.75) if dawn else (.66,-.84,-1.1)
    sun.rotation_euler=Vector(direction).to_track_quat('-Z','Y').to_euler()
    sun.data.angle=.13 if not dawn else .105
    sun.data.energy=1.02 if night else (6.2 if dawn else 6.15)
    sun.data.color=(.24,.49,1) if night else ((1,.59,.27) if dawn else (1,.926,.72))
    sky.inputs[0].default_value=(.18,.36,.82,1) if night else (.59,.8,1,1)
    sky.inputs[1].default_value=.37 if night else (.54 if dawn else .71)
    for o,power in evening:
        o.data.energy=power*(1 if night else (.12 if dawn else 0))
    glass.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=5 if night else (.98 if dawn else .42)
    if NEW_YEAR:
        for name,day,lit in [('Vermilion paper',.56,3.2),('Mulberry paper',.47,3.6)]:
            paper=bpy.data.materials[name].node_tree.nodes['Principled BSDF']
            paper.inputs['Emission Strength'].default_value=lit if night else day*(1.27 if dawn else 1)
    scene.view_settings.exposure=.18 if night else 0

def index_output():
    scene.view_layers[0].use_pass_object_index=True
    c=scene.compositing_node_group=bpy.data.node_groups.new('Depth key','CompositorNodeTree')
    layer=c.nodes.new('CompositorNodeRLayers')
    layer.location=(-330,0)
    out=c.nodes.new('CompositorNodeOutputFile')
    out.location=(260,-220)
    out.directory=str(TEMP)
    out.file_name='komorebi'
    out.format.media_type='IMAGE'
    out.format.file_format='OPEN_EXR'
    out.format.color_mode='RGB'
    out.file_output_items.clear()
    out.file_output_items.new('FLOAT','Depth')
    c.links.new(layer.outputs['Object Index'],out.inputs[0])
    c.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
    c.links.new(layer.outputs['Image'],c.nodes.new('NodeGroupOutput').inputs[0])

def build():
    ground()
    paving()
    bridge()
    wildflowers()
    woodland()
    for o in bpy.data.collections['Woodland'].objects:
        if 0<o.pass_index<=len(trees):
            mark(o,8-o.location.y*slope)
        else:
            o.pass_index=0
    village()
    south_road()
    if SEASON=='summer':
        index_output()
    elif SEASON=='winter':
        snow_on_roofs()
        if NEW_YEAR:
            from types import SimpleNamespace
            from newyear import decorate
            decorate(SimpleNamespace(**globals()))
            index_output()
    else:
        windfall()
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                view=area.spaces.active
                view.region_3d.view_perspective='CAMERA'
                view.shading.color_type='MATERIAL'
                view.overlay.show_extras=False
                view.overlay.show_floor=False

if '--finish' not in sys.argv:
    build()
    lighting('day')
    if not PREVIEW and SEASON=='summer':
        bpy.context.preferences.filepaths.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'komorebi.blend'),compress=True)
    for period in (['day'] if PREVIEW else ['day','morning','night']):
        lighting(period)
        scene.render.filepath=str(TEMP/(period+'.png'))
        bpy.ops.render.render(write_still=True)

def read_pass(path):
    data=bpy.data.images.load(str(TEMP/path))
    pixels=np.empty(data.size[0]*data.size[1]*4,dtype='f')
    data.pixels.foreach_get(pixels)
    pixels=pixels.reshape(data.size[1],data.size[0],4)[::-1,:,:3].copy()
    bpy.data.images.remove(data)
    return pixels

def depth_map():
    # Use a centre sample for each logical pixel. An averaged object ID would
    # produce false depths around overlapping branches and roof edges.
    data=read_pass('komorebiDepth.exr')[scale//2::scale,scale//2::scale,0]
    assert data.shape==(512,768) and np.max(data)>200
    def chunk(name,payload):
        return struct.pack('>I',len(payload))+name+payload+struct.pack('>I',zlib.crc32(name+payload))
    raw=b''.join(b'\0'+row.tobytes() for row in data.astype('uint8'))
    (OUT/'depth.png').write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',768,512,8,0,0,0,0))
                                  +chunk(b'IDAT',zlib.compress(raw,9))+chunk(b'IEND',b''))

def blur(image,radius):
    # Three box passes approximate a Gaussian; work in linear light.
    a=image
    for _ in range(3):
        for axis in [0,1]:
            pad=[(0,0)]*3
            pad[axis]=(radius+1,radius)
            integral=np.cumsum(np.pad(a,pad,mode='edge'),axis=axis,dtype='f')
            w=2*radius+1
            a=((integral[w:]-integral[:-w]) if axis==0 else (integral[:,w:]-integral[:,:-w]))/w
    return a

def finish(period):
    # Byte images expose sRGB samples. Floating point render buffers are linear.
    a=read_pass(period+'.png')**2.14
    h,w=a.shape[:2]
    night=period=='night'
    dawn=period=='morning'
    y,x=np.ogrid[0:h,0:w]
    x=x.astype('f')/w
    y=y.astype('f')/h
    gray=a@np.float32([.24,.66,.1])
    a+=.055*(a-gray[...,None])
    a*=1.10 if not night else .91
    # Scattered light on the far canopy and little pools of light on the plaza.
    if not night:
        shaft=x-.52*y
        beams=.3+.17*np.cos(shaft*23)+.2*np.cos(shaft*42)+.15*np.sin(shaft*70)
        edge=1-np.minimum(y*1.65,1)
        a+=(beams*edge**2)[...,None]*(np.float32([.24,.13,.04]) if dawn else np.float32([.066,.09,.093]))
        a+=(.016 if dawn else .008)*edge[...,None]
    # Small bright halos around leaves, lanterns and the stream.
    bright=np.maximum(a-(.19 if night else .50),0)
    a+=blur(bright,4*scale)*(.61 if night else .36)
    a+=blur(bright,14*scale)*(.65 if night else .27)
    # Keep the field in focus from the shop fronts through the southern gate.
    focus=np.clip((np.abs(y-.51)-.275)/.21,0,1)[...,None]**1.62
    # Keep the standards, relics and the southern exit readable.
    focus=focus*(1-.82*(np.clip((y-.8)*7,0,1)*np.clip((.47-x)*10,0,1))[...,None])
    a+=(blur(a,scale*2)-a)*focus*.96
    a*=(1-.32*((x-.5)**2+(y-.52)**2)**1.4*3.12)[...,None]
    a+=np.float32([.002,.006,.011])*(.41 if night else .9)
    result=bpy.data.images.new('Town • '+period,width=w,height=h,alpha=False,float_buffer=True)
    rgba=np.ones((h,w,4),dtype='f')
    rgba[:,:,:3]=np.clip(a[::-1],0,1)
    result.pixels.foreach_set(rgba.ravel())
    if not PREVIEW:
        result.scale(1536,1024)
    scene.view_settings.view_transform='Standard'
    scene.view_settings.look='None'
    scene.view_settings.exposure=0
    settings=scene.render.image_settings
    settings.file_format='WEBP'
    settings.quality=91
    settings.color_mode='RGB'
    result.save_render(str(OUT/(PREFIX+period+'.webp')),scene=scene)
    result.scale(768,512)
    settings.file_format='PNG'
    result.save_render(str(TEMP/('finished-'+period+'.png')),scene=scene)
    bpy.data.images.remove(result)

if SEASON=='summer' or NEW_YEAR:
    depth_map()
for period in (['day'] if PREVIEW else ['day','night','morning']):
    finish(period)
