"""Build the cave bestiary and its battle backdrop in Blender background mode."""
import math
import random
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "assets" / "bestiary"
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(HERE / "monsters.blend"))
scene = bpy.context.scene
camera = scene.camera


def material(name, hex_color):
    mat = bpy.data.materials.new(name)
    rgb = bytes.fromhex(hex_color)
    mat.diffuse_color = tuple(((c / 255 + .055) / 1.055) ** 2.4 for c in rgb) + (1,)
    return mat


ink = material("Obsidian", "242839")
cream = material("Warm ivory", "ffe5b6")
gold = material("Honey gold", "f8b957")
rose = material("Ear and nose", "df8896")
silver = material("Moon steel", "9bbbc7")
red = material("Bell cap", "dd544b")
russet = material("Russet", "a65e48")
violet = material("Silk", "755599")
blue = material("Midnight cloak", "415187")
teal = material("Carapace", "2c9991")
green = material("Emerald facets", "70be91")
wood = material("Oak", "926343")
stone = material("Mossy granite", "768c76")
ice = material("Luminous crystal", "83ede2")
slate = material("Shadow fur", "616879")
bone = material("Old bone", "deceb1")
scales = material("Ember scales", "ae6351")


def place(obj, name, xyz, mat):
    obj.name = name
    obj.location = xyz
    obj.parent = root
    obj.data.materials.append(mat)
    return obj


def oval(name, xyz, size, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=7)
    obj = place(bpy.context.object, name, xyz, mat)
    obj.scale = size
    return obj


def taper(name, a, b, base, tip, mat, sides=7):
    a, b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cone_add(vertices=sides, radius1=base, radius2=tip,
                                    depth=(b-a).length)
    obj = place(bpy.context.object, name, (a+b)/2, mat)
    obj.rotation_euler = (b-a).to_track_quat('Z', 'Y').to_euler()
    return obj


def plate(name, verts, faces, mat):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    return place(obj, name, (0, 0, 0), mat)


def eyes(width, y, z, radius, mat=ink):
    for s in (-1, 1):
        oval("Eye", (s*width, y, z), (radius, radius*.6, radius*1.2), mat)
        if radius >= .065:
            oval("Catchlight", (s*width-.016, y-radius*.55, z+.025), (.023, .014, .028), cream)


def rat():
    oval("Haunch", (0,.18,.65), (.62,.74,.53), russet)
    oval("Head", (0,-.39,.84), (.46,.42,.40), russet)
    oval("Muzzle", (0,-.74,.74), (.30,.28,.23), cream)
    oval("Snout", (0,-.97,.79), (.11,.065,.08), rose)
    eyes(.24,-.72,.96,.075)
    for s in (-1,1):
        oval("Shell ear", (s*.37,-.38,1.16), (.23,.11,.25), russet)
        oval("Ear lining", (s*.38,-.46,1.18), (.16,.06,.16), rose)
        oval("Paw", (s*.34,-.37,.28), (.19,.28,.12), rose)
        taper("Whisker",(s*.20,-.88,.74),(s*.70,-.94,.83),.019,0,cream)
    taper("Curl",(.24,.58,.56),(.95,.71,.53),.13,.08,rose)
    taper("Curl tip",(.95,.71,.53),(1.12,.63,1.12),.08,.025,rose)


def mushroom():
    taper("Stipe",(0,0,.20),(0,0,1.14),.43,.30,cream,11)
    taper("Gills",(0,0,.94),(0,0,1.11),.57,.99,bone,15)
    taper("Scarlet cap",(0,0,1.10),(-.13,.02,1.84),1.02,.15,red,14)
    for x,y,z,r in [(-.51,-.38,1.40,.18),(.46,-.48,1.35,.19),(-.12,-.43,1.60,.14),(.24,.17,1.62,.13),(-.75,-.05,1.24,.12)]:
        oval("Spore patch",(x,y,z),(r,r,r*.65),cream)
    eyes(.15,-.35,.65,.075)
    for s in (-1,1):
        oval("Root foot",(s*.30,-.12,.17),(.25,.26,.13),wood)


def spider():
    oval("Abdomen",(0,.37,.75),(.58,.64,.49),violet)
    oval("Cephalothorax",(0,-.25,.64),(.40,.41,.32),ink)
    for s in (-1,1):
        for i in range(4):
            y=-.47+i*.28
            k=(s*(.86+(.12 if i in (1,2) else 0)),y,.81+.12*(i%2))
            taper("Leg femur",(s*.24,y*.55,.61),k,.085,.061,violet)
            taper("Leg tarsus",k,(k[0]*1.32,y*1.48,.13),.073,.016,ink)
        taper("Fang",(s*.15,-.57,.53),(s*.18,-.66,.31),.08,0,cream)
    eyes(.14,-.61,.72,.079,gold)
    eyes(.29,-.53,.72,.052,red)
    oval("Dorsal spot",(0,.39,1.17),(.25,.28,.055),rose)


def beetle():
    oval("Breast",(0,0,.56),(.60,.74,.37),ink)
    for s in (-1,1):
        oval("Wing case",(s*.26,.19,.76),(.32,.68,.31),teal)
        for i in range(3):
            y=-.39+i*.38
            taper("Foot",(s*.40,y,.56),(s*.86,y-.12,.20),.085,.03,slate)
    oval("Head",(0,-.60,.64),(.43,.33,.33),green)
    eyes(.25,-.85,.71,.060)
    taper("Horn",(0,-.71,.73),(0,-.82,1.22),.13,.09,gold)
    for s in (-1,1):
        taper("Fork of horn",(0,-.82,1.20),(s*.24,-.83,1.48),.09,.014,gold)


def wolf():
    oval("Torso",(0,.17,.82),(.49,.72,.54),slate)
    oval("Ruff",(0,-.29,1.03),(.53,.39,.48),bone)
    oval("Head",(0,-.46,1.32),(.45,.43,.37),slate)
    oval("Snout",(0,-.80,1.19),(.29,.29,.18),bone)
    oval("Nose",(0,-1.03,1.27),(.13,.09,.09),ink)
    eyes(.23,-.76,1.41,.064,gold)
    for s in (-1,1):
        taper("Ear",(s*.28,-.37,1.49),(s*.39,-.31,1.95),.21,.012,slate,3)
        taper("Ear velvet",(s*.29,-.48,1.53),(s*.36,-.42,1.81),.105,.01,rose,3)
        for y in (-.30,.48):
            taper("Foreleg",(s*.32,y,.83),(s*.34,y-.05,.20),.15,.10,slate)
            oval("Paw",(s*.34,y-.13,.15),(.16,.20,.10),bone)
    taper("Brush",(.09,.58,.69),(.59,1.05,1.19),.12,.27,slate)
    taper("Brush tip",(.59,1.05,1.19),(.94,1.05,1.43),.27,.016,bone)


def skeleton():
    oval("Skull",(0,0,1.61),(.38,.32,.37),bone)
    oval("Jaw",(0,-.04,1.37),(.25,.22,.14),cream)
    eyes(.16,-.288,1.63,.104)
    taper("Spine",(0,0,.49),(0,0,1.32),.092,.082,bone)
    for i in range(3):
        oval("Ribs",(0,0,.91+i*.13),(.23+i*.035,.16,.065),bone)
    oval("Pelvis",(0,0,.63),(.24,.17,.12),bone)
    for s in (-1,1):
        taper("Tibia",(s*.18,0,.60),(s*.26,-.035,.13),.073,.057,cream)
        oval("Foot",(s*.25,-.10,.12),(.12,.20,.07),bone)
        taper("Arm",(s*.22,0,1.19),(s*.44,-.17,.83),.073,.055,bone)
    oval("Buckler",(.48,-.23,.87),(.28,.09,.33),wood)
    oval("Boss",(.48,-.31,.88),(.10,.045,.11),gold)
    taper("Blade",(-.47,-.21,.88),(-.77,-.28,1.73),.09,0,silver,4)
    taper("Hilt",(-.61,-.21,.92),(-.36,-.21,.99),.047,.047,gold)


def golem():
    def rock(name,xyz,size,mat):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1)
        obj=place(bpy.context.object,name,xyz,mat)
        obj.scale=size
    rock("Chest",(0,0,1.03),(.85,.51,.60),stone)
    rock("Crown",(0,0,1.65),(.46,.39,.38),stone)
    for s in (-1,1):
        rock("Shoulder",(s*.66,0,1.22),(.41,.41,.41),green)
        rock("Fist",(s*.87,-.14,.71),(.39,.36,.44),stone)
        rock("Foot",(s*.42,-.04,.29),(.37,.44,.30),stone)
        oval("Eye slit",(s*.15,-.32,1.66),(.106,.06,.048),ice)
    taper("Heart rune",(0,-.41,.81),(0,-.41,1.16),.015,.14,ice,4)


def mage():
    taper("Robe",(0,0,.17),(0,0,1.18),.63,.25,blue,10)
    taper("Cowl",(0,0,1.05),(.03,0,1.75),.43,.18,violet)
    oval("Hood shadow",(0,-.32,1.35),(.28,.11,.25),ink)
    eyes(.12,-.42,1.36,.055,gold)
    taper("Hat brim",(0,0,1.57),(0,0,1.66),.57,.54,blue,12)
    taper("Bent hat",(0,0,1.64),(.25,.03,2.22),.39,.12,violet)
    taper("Hat tip",(.25,.03,2.22),(.49,.04,2.17),.12,0,violet)
    taper("Wand",(-.60,-.17,.13),(-.53,-.10,1.60),.05,.055,wood)
    oval("Focus",(-.53,-.10,1.73),(.15,.15,.19),ice)
    for s in (-1,1):
        oval("Cuff",(s*.38,-.11,.91),(.22,.21,.19),blue)
        oval("Hand",(s*.46,-.19,.87),(.14,.13,.12),gold)


def dragon(elder):
    skin=scales if elder else teal
    membrane=russet if elder else green
    oval("Flank",(0,.12,.83),(.51,.67,.52),skin)
    taper("Throat",(0,-.18,.94),(-.05,-.39,1.51),.35,.24,skin)
    oval("Head",(-.05,-.43,1.55),(.33,.37,.29),skin)
    oval("Long muzzle",(-.05,-.72,1.47),(.28,.35,.16),skin)
    eyes(.18,-.69,1.64,.057,gold)
    for s in (-1,1):
        taper("Swept horn",(s*.20,-.33,1.70),(s*.36,-.08,2.01 if elder else 1.87),.09,0,cream)
        if elder:
            taper("Antler tine",(s*.30,-.17,1.87),(s*.43,-.22,1.99),.048,0,cream)
            taper("Cheek barb",(s*.23,-.63,1.45),(s*.36,-.67,1.19),.078,.008,bone)
        for y in ((-.30,.42) if elder else (.30,)):
            taper("Dragon leg",(s*.34,y,.77),(s*.45,y-.05,.20),.19,.095,skin)
            oval("Claw",(s*.45,y-.18,.15),(.16,.23,.09),cream)
        reach=1.53 if elder else 1.36
        points=[(s*.33,.05,1.01),(s*.65,.10,1.57),(s*reach,.30,1.93 if elder else 1.67),
                (s*(reach-.15),.37,1.30),(s*(reach-.01),.42,1.07),(s*.93,.38,1.16),(s*.84,.43,.86),(s*.59,.34,1.05),(s*.40,.29,.83)]
        plate("Folded wing",points,[(1,i,i+1) for i in range(2,8)]+[(0,1,8)],membrane)
        for end in (2,4,6):
            taper("Wing spar",points[1],points[end],.055,.015,skin)
        taper("Wing arm",points[0],points[1],.1,.05,skin)
    taper("Tail",(0,.55,.67),(.69,.95,.43),.24,.13,skin)
    taper("Tail tip",(.69,.95,.43),(1.11,.91,.73),.13,.014,skin)
    if elder:
        for y,z in [(0,1.44),(.20,1.35),(.43,1.24),(.65,1.06)]:
            taper("Spinal crest",(0,y,z),(0,y+.10,z+.24),.13,.01,gold,4)


characters=[("rat",rat),("toadstool",mushroom),("spider",spider),("beetle",beetle),
            ("wolf",wolf),("skeleton",skeleton),("golem",golem),("mage",mage),
            ("wyvern",lambda:dragon(False)),("dragon",lambda:dragon(True))]
portraits=[("gel",-2,.89,2.45),("bat",2,1.02,3.40)]
for i,(name,build) in enumerate(characters):
    root=bpy.data.objects.new(name,None)
    scene.collection.objects.link(root)
    root.location.x=8+5*i
    root.rotation_euler.z=-.22
    build()
    portraits.append((name,root.location.x,1.0,3.42 if name in ("wyvern","dragon") else 2.75))


def aim(x,z,span,width,height,angle):
    target=Vector((x,0,z))
    camera.location=target+Vector((1.2,-10,angle))
    camera.rotation_euler=(target-camera.location).to_track_quat('-Z','Y').to_euler()
    camera.data.ortho_scale=span
    scene.render.resolution_x,scene.render.resolution_y=width,height


def render(name):
    scene.render.filepath=str(OUT/(name+".png"))
    bpy.ops.render.render(write_still=True)


scene.frame_set(1)
scene.display.render_aa="OFF"
scene.render.film_transparent=True
for name,x,z,span in portraits:
    aim(x,z,span,80,80,2.0)
    render(name)

# A wide grotto with a clear standing area at the centre of the battle scene.
root=bpy.data.objects.new("The crystal gallery",None)
scene.collection.objects.link(root)
root.location.x=75
cave_far=material("Distant blue basalt","304655")
cave_mid=material("Layered slate","435e67")
cave_near=material("Arch stone","273946")
floor_mat=material("Cave floor","566864")
glow=material("Glacial facets","65b9ba")
random.seed(41)
plate("Stone platform",[(-14,-12,0),(14,-12,0),(14,12,0),(-14,12,0)],[(0,1,2,3)],floor_mat)
for i in range(-9,10):
    h=random.uniform(4,6)
    taper("Rear pillar",(i*1.27,5,0),(i*1.27+.2,5,h),1.1,.52,cave_far,5)
for side in (-1,1):
    for n in range(6):
        x=side*(3.6+n*.71)
        y=.9+.45*(5-n)
        taper("Overhang",(x,y,2.1+random.random()),(x-.13,y,6.4),.16,1.5,cave_mid,5)
        taper("Foot of arch",(x,y,-.2),(x+.13,y,1+random.random()),1,.27,cave_near,6)
    for n in range(5):
        x=side*(3.2+random.random()*1.2)
        y=random.uniform(-.1,1.8)
        taper("Quartz",(x,y,.02),(x+side*.24,y,random.uniform(.4,1.24)),.17,0,glow,5)
for i in range(22):
    x,y=random.uniform(-7,7),random.uniform(-3,4)
    oval("Shale",(x,y,.028),(.09+random.random()*.27,.12,.035),cave_mid)
aim(75,1.04,11.0,360,128,2.3)
scene.render.film_transparent=False
scene.display.shading.background_type="WORLD"
if not scene.world:
    scene.world=bpy.data.worlds.new("Cavern dusk")
scene.world.color=(.032,.048,.067)
render("grotto")
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/"bestiary.blend"),compress=True)
