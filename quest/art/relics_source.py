"""Model the dungeon armory, treasure chest and pixel sprites in Blender.

Run: blender --background --factory-startup --python relics_source.py
Add "-- --doll-relics" to export only the Mirage Labyrinth display and its two items.
The walking rig and camera proportions come from actors.blend. The output
layers use the same 36×40 poses as the original travelers.
"""
import math
from pathlib import Path
import struct
import sys
import tempfile
import zlib

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "assets" / "gear"
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
colors = {}
doll_only = "--doll-relics" in sys.argv


def material(hexcolor):
    if hexcolor not in colors:
        mat = bpy.data.materials.new(hexcolor)
        rgb = [int(hexcolor[i:i+2], 16)/255 for i in (0, 2, 4)]
        mat.diffuse_color = tuple(c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4 for c in rgb) + (1,)
        colors[hexcolor] = mat
    return colors[hexcolor]


def mesh(root, name, vertices, faces, color):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    root.users_collection[0].objects.link(obj)
    obj.parent = root
    obj.data.materials.append(material(color))
    return obj


def plate(root, name, points, color, y=0, depth=.035):
    """Raised metalwork in the X/Z plane, with the face toward -Y."""
    points = list(points)
    if sum(x*points[(i+1) % len(points)][1] - z*points[(i+1) % len(points)][0]
           for i, (x, z) in enumerate(points)) < 0:
        points.reverse()
    n = len(points)
    verts = [(x, face, z) for face in (y, y+depth) for x, z in points]
    faces = [tuple(range(n)), tuple(reversed(range(n, n*2)))]
    faces.extend((i, i+n, (i+1) % n+n, (i+1) % n) for i in range(n))
    return mesh(root, name, verts, faces, color)


def oval(x, z, rx, rz, sides=12, angle=0):
    return [(x+rx*math.cos(angle+i*math.tau/sides), z+rz*math.sin(angle+i*math.tau/sides)) for i in range(sides)]


def ring(root, name, x, z, rx, rz, band, color, y, sides=16):
    outer, inner = oval(x,z,rx,rz,sides), oval(x,z,rx-band,rz-band,sides)
    verts = [(a,b,c) for b in (y,y+.027) for curve in (outer,inner) for a,c in curve]
    faces = []
    for i in range(sides):
        j=(i+1)%sides
        faces.extend([(i,j,sides+j,sides+i), (i,2*sides+i,2*sides+j,j),
                      (sides+i,sides+j,3*sides+j,3*sides+i),
                      (2*sides+j,2*sides+i,3*sides+i,3*sides+j)])
    return mesh(root,name,verts,faces,color)


def gem(root,name,x,z,w,h,body,light,y):
    pts=[(x,z+h),(x+w,z),(x,z-h),(x-w,z)]
    obj=mesh(root,name,[(u,y+.02,v) for u,v in pts]+[(x-w*.13,y-.06,z+h*.13)],
             [(0,1,4),(1,2,4),(2,3,4),(3,0,4),(3,2,1,0)],body)
    obj.data.materials.append(material(light))
    obj.data.polygons[3].material_index=1
    return obj


def item(slug,name):
    collection=bpy.data.collections.new(name)
    scene.collection.children.link(collection)
    root=bpy.data.objects.new(slug,None)
    collection.objects.link(root)
    root.empty_display_size=.075
    root["gear_id"]=slug
    return root


GILT="eec477"
SILVER="dbe9e3"
LEATHER="603b36"
COLD="457084"


def sword(slug, title, stations, facets, grip, guard, jewel):
    root=item(slug,title)
    # The handle origin goes inside the traveler's left palm.
    plate(root,"Leather grip",[(-.041,-.15),(.041,-.15),(.05,.15),(-.05,.15)],grip,-.042,.084)
    for z in (-.11,-.048,.014,.076):
        plate(root,"Braided grip collar",[(-.046,z-.014),(.046,z+.004),(.046,z+.022),(-.046,z+.004)],
              jewel,-.047,.093)
    gem(root,"Pommel",0,-.162,.063,.063,jewel,guard,-.025)
    count=len(stations)
    vertices=[]
    for z,left,ridge,right in stations:
        vertices.extend([(left,0,z),(ridge,-.04,z),(right,0,z),(ridge,.039,z)])
    faces=[tuple(reversed(range(4))),tuple(range(4*count-4,4*count))]
    for i in range(count-1):
        for j in range(4):
            a=i*4+j;b=i*4+(j+1)%4
            faces.append((a,b,b+4,a+4))
    obj=mesh(root,"Forged blade",vertices,faces,facets[0])
    obj.data.materials.append(material(facets[1]))
    for p in list(obj.data.polygons)[2:]:
        p.material_index=(p.index-2)%2
    plate(root,"Quillons",[(-.19,.108),(-.195,.17),(-.143,.183),(-.064,.156),
                           (0,.20),(.061,.156),(.154,.178),(.194,.16),(.181,.111),(.079,.126),
                           (.039,.102),(-.04,.102),(-.079,.126)],guard,-.059,.118)
    gem(root,"Guard stone",0,.15,.052,.058,jewel,facets[1],-.064)
    return root


bronze=sword("bronze-edge","R · Bronze leaf dirk",
    [(.15,-.051,0,.051),(.28,-.122,-.027,.113),(.51,-.126,-.024,.118),(.66,-.077,-.015,.07),(.77,-.005,0,.005)],
    ("a66843","f6c17b"),LEATHER,"aa7545","f0cb85")
hunter=sword("hunting-saber","R · Notch-back hunting sabre",
    [(.15,-.048,0,.045),(.31,-.058,.012,.067),(.62,-.034,.037,.138),(.77,-.014,.064,.194),
     (.79,.044,.085,.19),(.88,.153,.175,.193)],("728672","d1dfab"),"514331","795b35","d5a668")
plate(hunter,"Horn knuckle bow",[(.134,.148),(.194,.113),(.14,-.087),(.064,-.139),(.036,-.139),
    (.099,-.079),(.148,.084),(.117,.115)],"ab8755",-.031,.063)
crystal=sword("crystal-rapier","SR · Quartz thorn rapier",
    [(.14,-.038,0,.038),(.29,-.054,0,.054),(.68,-.034,0,.034),(.97,-.006,0,.006)],
    ("48b4c1","c5fff6"),"285272","5f81b4","bcd9ef")
for side in (-1,1):
    gem(crystal,"Growing guard crystal",side*.105,.212,.055,.117,"75c1df","edffff",-.048)
crescent=sword("crescent-saber","SR · Moonhook sabre",
    [(.14,-.041,0,.05),(.30,-.062,.01,.067),(.50,-.069,.025,.101),(.65,-.039,.083,.173),
     (.77,.035,.15,.227),(.84,.153,.207,.257),(.87,.253,.261,.273)],
    ("586eaa","dae6ff"),"514266","dbb877","8575b0")
ring(crescent,"Lunar knuckle loop",.082,.024,.105,.132,.027,"d6b46e",-.025)
ember=sword("ember-brand","SSR · Cinder flamberge",
    [(.14,-.076,0,.063),(.245,-.147,-.018,.081),(.34,-.082,.007,.145),(.43,-.146,-.014,.065),
     (.53,-.075,.02,.13),(.63,-.11,-.02,.056),(.76,-.052,.01,.081),(.90,-.017,-.012,-.007)],
    ("c24f3c","ffba62"),"652930","79434b","ecc55d")
plate(ember,"Glowing coal seam",[(-.035,.23),(.028,.32),(-.027,.40),(.021,.49),(-.024,.59),
    (.010,.69),(-.003,.52),(.047,.49),(.003,.40),(.058,.32)],"ffdb66",-.048,.017)
frost=sword("frost-fang","SSR · Rime twin fang",
    [(.145,-.074,0,.054),(.30,-.122,-.052,.026),(.47,-.145,-.089,-.035),
     (.64,-.134,-.101,-.062),(.84,-.095,-.093,-.085)],
    ("52b8df","d2fbff"),"344b75","a6e0ef","86b8e6")
plate(frost,"Second ice prong",[(.003,.208),(.096,.232),(.143,.37),(.142,.65),(.113,.89),
    (.084,.64),(.064,.43),(-.015,.305)],"85d4f1",-.008,.043)
plate(frost,"Glacier facet",[(.084,.365),(.112,.341),(.132,.59),(.114,.826)],"e2ffff",-.014,.01)
star=sword("star-ring","LR · Astral orrery",
    [(.145,-.042,0,.042),(.32,-.057,0,.057),(.49,-.026,0,.025),(.73,-.019,0,.019),(.97,-.004,0,.004)],
    ("947bd0","f7ceff"),"473957","ddae69","c5a8f2")
ring(star,"Royal astrolabe",0,.58,.162,.206,.037,"dfb975",-.045)
gem(star,"Levitating star",0,.59,.077,.132,"b193e3","ffe5f3",-.052)
for x in (-.159,.159):
    gem(star,"Orbit point",x,.57,.037,.052,"cd95f4","fff1c6",-.05)
dawn=sword("dawn-brand","LR · Dawn standard",
    [(.143,-.054,0,.054),(.263,-.095,0,.095),(.343,-.067,0,.067),(.69,-.073,0,.073),
     (.83,-.050,0,.05),(.96,-.003,0,.003)],("f8ac56","fff0a9"),"8a4132","eb9b4d","ffdc70")
for side in (-1,1):
    plate(dawn,"Sunwing guard",[(side*x,z) for x,z in [(0,.13),(.066,.202),(.226,.302),(.201,.211),
          (.249,.223),(.181,.155),(.207,.153),(.123,.109),(.061,.107)]],"ffcf79",-.068,.047)
gem(dawn,"Dawn ruby",0,.213,.059,.09,"f27c43","ffe483",-.073)


def shield(slug,title,outline,edge,face,shadow):
    root=item(slug,title)
    plate(root,"Enclosed rim",outline,edge,-.016,.095)
    plate(root,"Edge inset",[(x*.91,z*.91) for x,z in outline],shadow,-.034,.023)
    plate(root,"Enamel face",[(x*.83,z*.83) for x,z in outline],face,-.054,.03)
    return root


oak=shield("oak-round","R · Bound oak roundel",oval(0,0,.248,.271,14),"976344","bc8654","d7ac72")
for x in (-.115,-.023,.073):
    plate(oak,"Oak plank join",[(x,-.175),(x+.008,-.185),(x+.013,.181),(x,.171)],"865739",-.062,.008)
for z in (-.122,.116):
    plate(oak,"Chestnut strap",[(-.171,z-.018),(.171,z-.018),(.171,z+.016),(-.171,z+.016)],"86553c",-.072,.016)
gem(oak,"Bronze boss",0,.008,.073,.073,"aa793f","e1bd6a",-.085)
rim=shield("rim-buckler","R · Iron-rimmed octagonal buckler",oval(0,0,.224,.224,8,math.pi/8),"cdd9d6","536b64","475b69")
ring(rim,"Raised iron band",0,0,.173,.175,.023,"9aafa2",-.066,8)
gem(rim,"Hammered boss",0,0,.091,.108,"77899a","e2debe",-.079)
for ang in (45,135,225,315):
    x,z=.147*math.cos(math.radians(ang)),.147*math.sin(math.radians(ang))
    plate(rim,"Iron rivet",oval(x,z,.016,.016,6),"e3cf91",-.078)
wingpts=[(-.195,.168),(-.07,.242),(.045,.207),(.244,.347),(.215,.21),(.268,.242),(.218,.111),
         (.258,.131),(.192,.005),(.218,.012),(.101,-.162),(-.067,-.297),(-.171,-.151),(-.215,.006)]
wing=shield("silver-wing","SR · Peregrine wing",wingpts,"cce6eb","81a5b7","5b879a")
for x,z,h in [(-.072,-.064,.125),(.005,-.015,.172),(.081,.076,.135)]:
    plate(wing,"Chased flight feather",[(x-.059,z-h),(x-.039,z+.023),(x+.086,z+h),
          (x+.038,z),(x-.009,z-.068)],"e1f4e3",-.07,.024)
orepts=[(-.248,.144),(-.096,.199),(-.044,.292),(.057,.242),(.156,.262),(.234,.16),(.195,-.084),
        (.071,-.213),(0,-.328),(-.125,-.197),(-.212,-.071)]
ore=shield("ore-kite","SR · Amethyst geode kite",orepts,"617086","8497a8","b5bfca")
gem(ore,"Main crystal",-.017,.008,.099,.198,"9469bb","e4bcf0",-.079)
gem(ore,"Satellite crystal",.097,.015,.051,.094,"6e5ea5","b3a3ec",-.071)
gem(ore,"Satellite shard",-.105,-.048,.041,.07,"7e6fbe","cdbaf3",-.074)
drakepts=[(-.253,.262),(-.143,.194),(-.092,.265),(0,.206),(.136,.265),(.148,.198),(.257,.263),
          (.237,.003),(.176,.036),(.159,-.109),(.098,-.097),(0,-.312),(-.108,-.158),
          (-.141,-.173),(-.184,-.036),(-.214,-.075)]
drake=shield("drake-scale","SSR · Drake mantle",drakepts,"aa7954","407d70","65494a")
for x,z,w in [(-.088,.133,.068),(.081,.137,.071),(0,.061,.089),(-.086,-.052,.055),(.073,-.048,.058),(0,-.123,.068)]:
    gem(drake,"Overlapping scale",x,z,w,w*1.45,"3f8b80","9ad9ab",-.069)
icepts=[(0,.342),(.111,.197),(.176,.207),(.25,.063),(.17,-.016),(.179,-.074),(0,-.332),
        (-.177,-.074),(-.169,-.014),(-.247,.063),(-.169,.212),(-.105,.192)]
ice=shield("mirror-ice","SSR · Frost mirror",icepts,"b6e7f4","8ebbd7","4e78a3")
gem(ice,"Mirror bevel",0,.006,.14,.223,"93c7df","edffff",-.066)
plate(ice,"Mirror glint",[(-.079,-.054),(-.103,-.013),(.055,.102),(.089,.052)],"e1f6f5",-.128,.01)
crownpts=[(-.251,.232),(-.098,.137),(0,.327),(.103,.137),(.259,.253),(.205,-.043),
          (.255,-.019),(.168,-.139),(.089,-.172),(0,-.297),(-.128,-.168),(-.208,-.104),(-.184,-.053)]
crown=shield("astral-crown","LR · Astral coronet",crownpts,"e8bd72","756098","9979b0")
gem(crown,"Nightglass",0,-.02,.093,.155,"9476c2","ffc8fc",-.073)
for x,z in [(-.134,.036),(.143,.068),(-.069,-.112),(.106,-.089)]:
    gem(crown,"Gilded star",x,z,.021,.028,"f2ce80","fff4b6",-.076)
sunpts=[(math.sin(i*math.pi/12)*(.292 if i%2==0 else .221),math.cos(i*math.pi/12)*(.292 if i%2==0 else .221)) for i in range(24)]
sun=shield("sun-disc","LR · Solar aureole",sunpts,"f0b15b","c9754b","f8d787")
ring(sun,"Sun halo",0,0,.166,.166,.025,"ffe6a2",-.065)
plate(sun,"Solar enamel",oval(0,0,.132,.132,14),"cd684a",-.076)
gem(sun,"Heart of daylight",0,.003,.088,.105,"ffba64","fff3b0",-.082)

marlin=sword("marlin-sword","Fishing · Marlin bill",
    [(.14,-.045,0,.052),(.24,-.114,0,.093),(.43,-.076,-.006,.056),
     (.59,-.042,0,.027),(1.02,-.013,-.010,-.008)],
    ("286594","cee9ec"),"304c60","33a9ba","f8be6a")
plate(marlin,"Pelagic sail",[(.028,.212),(.227,.31),(.161,.338),(.176,.425),
      (.109,.401),(.096,.502),(.034,.462)],"368baa",-.037,.035)
gem(marlin,"Gold marlin eye",0,.239,.041,.047,"e6ae55","fff8c8",-.07)
pearl=shield("pearl-shield","Fishing · Mother of pearl",
    [(-.082,-.254),(-.224,-.046),(-.257,.124),(-.228,.181),(-.188,.178),
     (-.157,.241),(-.103,.218),(-.068,.267),(0,.245),(.060,.273),(.105,.228),
     (.165,.244),(.193,.186),(.237,.184),(.262,.122),(.224,-.048),(.076,-.254)],
    "f3ded0","e1afb4","a68aa8")
for i, x in enumerate([-.186,-.122,-.056,.025,.102,.173]):
    plate(pearl,"Radiating nacre rib",[(x*.15,-.134),(x-.017,.128+(.032 if i in (2,3) else 0)),
          (x+.014,.156+( .037 if i in (2,3) else 0))],"fbe3c9",-.065,.01)
plate(pearl,"Pearl setting",oval(0,-.085,.108,.106),"ac91af",-.081,.025)
gem(pearl,"Saltwater pearl",0,-.089,.083,.087,"c3dfd9","ffffe6",-.098)
swords=[bronze,hunter,crystal,crescent,ember,frost,star,dawn,marlin]
shields=[oak,rim,wing,ore,drake,ice,crown,sun,pearl]
gear=swords+shields


def box(root,name,x,y,z,w,d,h,color):
    return plate(root,name,[(x-w/2,z-h/2),(x+w/2,z-h/2),(x+w/2,z+h/2),(x-w/2,z+h/2)],color,y-d/2,d)


chest=item("chest","Dungeon strongbox")
box(chest,"Dark oak case",0,0,.19,.80,.48,.35,"875637")
box(chest,"Golden lower rim",0,0,.055,.82,.50,.062,"cd9b55")
box(chest,"Deep velvet lining",0,0,.375,.73,.44,.025,"3f3445")
for x in (-.258,.258):
    box(chest,"Body binding",x,0,.219,.069,.504,.314,"4f7276")
    for z in (.116,.306):
        plate(chest,"Brass tack",oval(x,z,.015,.015,6),"f0c679",-.258)
hinge=bpy.data.objects.new("Hinged coffer lid",None)
chest.users_collection[0].objects.link(hinge)
hinge.parent=chest
hinge.location=(0,.244,.372)


def lid_slice(start,end,color,lift=0):
    shell=[(-.497,-.012),(-.497,.038),(-.454,.126),(-.339,.182),
           (-.187,.182),(-.052,.139),(.004,.052),(.004,-.012)]
    verts=[(x,y,z+lift) for x in (start,end) for y,z in shell]
    faces=[tuple(range(8)),tuple(reversed(range(8,16)))]
    faces.extend((i,i+8,(i+1)%8+8,(i+1)%8) for i in range(8))
    mesh(hinge,"Hammered coffer lid",verts,faces,color)


lid_slice(-.407,.407,"975d3e")
for x in (-.256,.256):
    lid_slice(x-.039,x+.039,"6e9c93",.009)
box(hinge,"Gold mouth edge",0,-.497,.022,.819,.023,.052,"e0b274")
plate(hinge,"Engraved lock",[(-.079,.068),(.079,.068),(.074,-.069),(0,-.105),(-.074,-.067)],
      "e0ad5b",-.529,.037)
gem(hinge,"Locked gemstone",0,-.003,.031,.041,"4d8c93","c5e4b6",-.55)
box(chest,"Hinge bar",0,.241,.36,.66,.041,.06,"525a61")

bpy.ops.object.camera_add()
cam=bpy.context.object
cam.name="Expedition armory · orthographic pixel camera"
cam.data.type="ORTHO"
scene.camera=cam
scene.render.engine="BLENDER_WORKBENCH"
scene.display.shading.light="STUDIO"
scene.display.shading.studio_light="paint.sl"
scene.display.shading.color_type="MATERIAL"
scene.display.shading.show_shadows=False
scene.display.shading.show_cavity=False
scene.display.shading.show_specular_highlight=False
scene.display.render_aa="FXAA"
scene.render.film_transparent=True
scene.render.image_settings.file_format="PNG"
scene.render.image_settings.color_mode="RGBA"
scene.render.resolution_percentage=100
scene.view_settings.view_transform="Standard"


def aim(target, span, width, height, tilt, yaw=0):
    elevation,heading=math.radians(tilt),math.radians(yaw)
    direction=Vector((math.sin(heading)*math.cos(elevation),-math.cos(heading)*math.cos(elevation),math.sin(elevation)))
    cam.location=Vector(target)+direction*16
    cam.rotation_euler=(-direction).to_track_quat("-Z","Y").to_euler()
    cam.data.ortho_scale=span
    scene.render.resolution_x=width*3
    scene.render.resolution_y=height*3


def png(path,pixels):
    height,width,_=pixels.shape
    def chunk(tag,data):
        return struct.pack(">I",len(data))+tag+data+struct.pack(">I",zlib.crc32(tag+data)&0xffffffff)
    rows=b"".join(b"\0"+row.tobytes() for row in pixels)
    path.write_bytes(b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",width,height,8,6,0,0,0))
                     +chunk(b"IDAT",zlib.compress(rows,9))+chunk(b"IEND",b""))


def render(raw, matte=False):
    scene.render.filepath=str(raw)
    bpy.ops.render.render(write_still=True)
    image=bpy.data.images.load(str(raw),check_existing=False)
    image.colorspace_settings.name="Non-Color"
    w,h=image.size
    pixels=np.empty(w*h*4,dtype=np.float32)
    image.pixels.foreach_get(pixels)
    rgba=np.rint(pixels.reshape(h,w,4)[::-1]*255).clip(0,255).astype(np.uint8)
    bpy.data.images.remove(image)
    low=rgba[1::3,1::3].copy()
    covered=(rgba[:,:,3].reshape(h//3,3,w//3,3).mean(axis=(1,3))>97)&(low[:,:,3]>100)
    painted=covered
    if matte:
        green=(low[:,:,1]>low[:,:,0].astype(float)*1.8)&(low[:,:,1]>low[:,:,2].astype(float)*1.8)
        painted=covered&~green
    border=painted.copy()
    border[1:] |= painted[:-1]
    border[:-1] |= painted[1:]
    border[:,1:] |= painted[:,:-1]
    border[:,:-1] |= painted[:,1:]
    low[~painted]=0
    low[painted,3]=255
    low[border&~covered]=[49,43,48,255]
    return low


def visible(root,shown):
    for obj in root.children_recursive:
        if obj.type=="MESH":
            obj.hide_render=not shown


for i, group in enumerate(zip(swords[::2],swords[1::2],shields[::2],shields[1::2])):
    for j, obj in enumerate(group):
        obj.location=(j*1.17,0,(3-i)*1.25)
        obj.rotation_euler=Euler((0,math.radians(26 if j<2 else -5),0))
chest.location=(4.65,0,1.5)
marlin.location=(4.65,0,3.4)
pearl.location=(4.65,0,2.67)
aim((2.22,0,2.12),6.8,390,300,9)
scene["Contents"]="Dungeon ranks in four rows. Fishing awards are above the chest at right."
scene["Walking sprites"]="36x40, 3 strides by 4 directions. Upper half male, lower half female. Each item occupies 108px across."
scene.render.filepath="//../assets/gear/"
bpy.context.preferences.filepaths.save_version=0
bpy.context.preferences.filepaths.file_preview_type='NONE'
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=="VIEW_3D":
            area.spaces.active.region_3d.view_perspective="CAMERA"
            area.spaces.active.shading.color_type="MATERIAL"
if not doll_only:
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/"relics.blend"),compress=True)


def field_rigs():
    # Link only the two unarmed characters; their original shield assemblies
    # are omitted. Quest/field can now draw genuinely empty weapon/armor slots.
    with bpy.data.libraries.load(str(HERE/"actors.blend")) as (source,out):
        out.objects=list(source.objects)
    rigs=[]
    for name in ("01 Chamomile traveler","04 Rosehip traveler"):
        rig=bpy.data.objects[name]
        group=bpy.data.collections.new(name+" · equipment mask")
        skip=set()
        for obj in rig.children_recursive:
            if obj.type=="EMPTY" and " shield" in obj.name:
                skip.update([obj,*obj.children_recursive])
        meshes=[]
        for obj in [rig,*rig.children_recursive]:
            if obj in skip:
                continue
            group.objects.link(obj)
            if obj.type=="MESH":
                obj.hide_render=False
                meshes.append(obj)
        rig.location=(0,0,0)
        torso=next(obj for obj in rig.children if "torso" in obj.name)
        arms=sorted([obj for obj in torso.children if "sleeve pivot" in obj.name],key=lambda obj:obj.location.x)
        legs=[obj for obj in rig.children if "boot pivot" in obj.name]
        rigs.append((rig,torso,arms,legs,group,meshes))
    return rigs


def pose(parts,direction,stride):
    rig,torso,arms,legs,group,meshes=parts
    rig.rotation_euler[2]=math.radians(direction)
    torso.location.z=.025 if stride else 0
    for arm in arms:
        arm.rotation_euler[0]=stride*(1 if arm.location.x>0 else -1)*.24
    for leg in legs:
        step=stride*(1 if leg.location.x>0 else -1)
        leg.location.y=step*.111
        leg.location.z=.042 if step<0 else 0
    for obj in torso.children_recursive:
        if obj.get("braid_swing"):
            obj.rotation_euler[0]=stride*.14
        if obj.get("profile_detail"):
            obj.hide_render=abs(direction)!=90


def instance(group,x):
    copy=bpy.data.objects.new("Traveler depth mask",None)
    scene.collection.objects.link(copy)
    copy.instance_type="COLLECTION"
    copy.instance_collection=group
    copy.location.x=x
    return copy


def print_travelers(raw, hand_blades, hand_shields, traveler=True):
    rigs=field_rigs()
    gear=hand_blades+hand_shields
    body=np.zeros((320,108,4),dtype=np.uint8)
    overlays=np.zeros((320,len(gear)*108,4),dtype=np.uint8)
    # Keep long crossguards and points in one layer even when a stride would
    # project a pixel past the 36px cell into the adjacent equipment render.
    cell_pitch=36 if traveler else 52
    pitch=cell_pitch*1.65/40
    for who,parts in enumerate(rigs):
        rig,torso,arms,legs,group,meshes=parts
        if traveler:
            solo=instance(group,0)
            aim((0,0,.7),1.65,36,40,16)
            for row,direction in enumerate((0,-90,90,180),who*4):
                for col,stride in enumerate((0,-1,1)):
                    pose(parts,direction,stride)
                    body[row*40:(row+1)*40,col*36:(col+1)*36]=render(raw)
            bpy.data.objects.remove(solo,do_unlink=True)
        for obj in meshes:
            for slot in obj.material_slots:
                slot.link="OBJECT"
                slot.material=material("00ff00")
        masks=[instance(group,i*pitch) for i in range(len(gear))]
        aim(((len(gear)-1)*pitch/2,0,.7),len(gear)*pitch,len(gear)*cell_pitch,40,16)
        for obj in gear:
            visible(obj,True)
        for row,direction in enumerate((0,-90,90,180),who*4):
            for col,stride in enumerate((0,-1,1)):
                pose(parts,direction,stride)
                for i,obj in enumerate(gear):
                    blade=i<len(hand_blades)
                    arm=arms[0] if blade else arms[1]
                    grip=Matrix.Translation((-.015,-.117,-.230) if blade else (.046,-.158,-.146))
                    angle=Euler(tuple(math.radians(a) for a in (30,-22,4))) if blade else Euler((0,-.10,.28))
                    obj.matrix_world=(Matrix.Translation((i*pitch,0,0)) @ rig.matrix_basis @ torso.matrix_basis @
                                      arm.matrix_basis @ grip @ angle.to_matrix().to_4x4())
                strip=render(raw,True)
                for i in range(len(gear)):
                    left=i*108+col*36
                    start=i*cell_pitch+(cell_pitch-36)//2
                    overlays[row*40:(row+1)*40,left:left+36]=strip[:,start:start+36]
        for copy in masks:
            bpy.data.objects.remove(copy,do_unlink=True)
        for obj in gear:
            visible(obj,False)
    return body,overlays


def doll_models():
    # The Depth 10 raid's throne has golden spires, an amethyst crown, ivory masks,
    # pink enamel hearts and pale ribbons. Build their silhouettes in real relief.
    blade=sword("doll-liberator-sword","DOLL LIBERATION · Crown spire",
        [(.14,-.055,0,.055),(.28,-.075,-.025,.075),(.37,-.118,-.025,.118),
         (.48,-.078,-.025,.078),(.72,-.074,-.021,.074),(.94,-.003,0,.003)],
        ("e5b869","fff4e7"),"542d59","e6a94d","c35fd7")
    plate(blade,"Violet cathedral fuller",[(-.046,.32),(-.032,.51),(-.014,.77),(0,.865),
          (.021,.56),(.073,.373),(.034,.29)],"542957",-.054,.018)
    for side in (-1,1):
        plate(blade,"Gilded throne prong",[(side*x,z) for x,z in [
            (.024,.131),(.125,.13),(.203,.181),(.238,.296),(.206,.28),
            (.195,.23),(.134,.20),(.105,.24),(.091,.178)]],"f0bd67",-.073,.07)
    gem(blade,"Crown amethyst",0,.203,.075,.118,"9a36ae","fbb3ff",-.092)
    plate(blade,"Blush silk streamer",[(.11,.15),(.18,.13),(.214,.013),(.279,-.11),
          (.216,-.081),(.209,-.132),(.16,-.035)],"f9c1d8",-.026,.019)

    outline=[(-.14,-.225),(-.235,-.156),(-.221,.047),(-.253,.147),(-.235,.269),
             (-.168,.218),(-.086,.268),(0,.345),(.086,.268),(.168,.218),(.235,.269),
             (.253,.147),(.221,.047),(.235,-.156),(.14,-.225),(0,-.326)]
    guard=shield("doll-liberator-shield","DOLL LIBERATION · Porcelain throne",outline,
                 "eac075","462c56","80557c")
    ring(guard,"The throne's aureole",0,.055,.169,.195,.020,"d3a264",-.075)
    for side in (-1,1):
        plate(guard,"Swept temple hair",[(side*x,z) for x,z in [
            (.055,.125),(.12,.156),(.161,.097),(.165,-.047),(.203,-.122),
            (.143,-.127),(.103,-.066)]],"eab9d7",-.091,.02)
    mask=[(-.119,.086),(-.083,.136),(.035,.153),(.118,.11),(.122,.019),
          (.088,-.055),(.024,-.101),(0,-.116),(-.070,-.074),(-.114,-.001)]
    plate(guard,"Ivory doll mask",mask,"fff1df",-.115,.039)
    for side in (-1,1):
        plate(guard,"Painted eyelid",[(side*x,z) for x,z in [
            (.012,.042),(.051,.025),(.103,.060),(.077,.014),(.047,.003),(.018,.015)]],
            "54344c",-.122,.012)
    plate(guard,"Puppet lips",[(-.027,-.048),(0,-.047),(.026,-.045),(0,-.065)],
          "bb7590",-.123,.01)
    heart=[(-.09,.03),(-.067,.076),(-.032,.083),(0,.056),(.032,.083),(.067,.076),
           (.09,.03),(.079,-.005),(0,-.09),(-.079,-.005)]
    for scale,y,color in ((1,-.086,"eec276"),(.75,-.101,"d73886")):
        plate(guard,"Enamel heart",[(x*scale,z*scale-.175) for x,z in heart],color,y,.019)
    gem(guard,"Crown amethyst",0,.226,.051,.076,"903396","f1a6ff",-.095)
    return blade,guard


def stone_socket():
    base=item("doll-relic-socket","Display · Split slate socket")
    outline=[(-.37,-.115),(-.22,-.23),(.062,-.238),(.30,-.15),(.377,.087),
             (.206,.178),(-.11,.203),(-.327,.126)]
    count=len(outline)
    verts=[(x*s,y*s,z) for s,z in ((.91,.006),(1,.061),(.86,.14)) for x,y in outline]
    faces=[tuple(range(2*count,3*count))]
    for ring_index in range(2):
        for i in range(count):
            a=ring_index*count+i
            b=ring_index*count+(i+1)%count
            faces.append((a,b,b+count,a+count))
    rock=mesh(base,"Beveled weathered slate",verts,faces,"9b9585")
    for color in ("79757b","b6ad95","898786"):
        rock.data.materials.append(material(color))
    for face in list(rock.data.polygons)[1:]:
        face.material_index=1+(face.index%3)
    for i, points in enumerate((
        [(0,-.01),(.045,-.083),(-.006,-.100),(.063,-.199),(.026,-.205),(-.047,-.101),(.001,-.078),(-.047,.00)],
        [(-.045,-.01),(-.112,.011),(-.149,.062),(-.277,.104),(-.162,.046),(-.124,-.013)],
        [(.029,-.027),(.104,.003),(.148,-.027),(.238,-.011),(.151,-.047),(.101,-.020)])):
        mesh(base,"Socket fissure "+str(i),[(x,y,.143) for x,y in points],[tuple(range(len(points)))],"4a4650")
    return base


def export_doll_relics(raw):
    blade,guard=doll_models()
    base=stone_socket()
    # Keep a small editable Blender scene containing just this exhibit.
    for original in [*gear,chest]:
        bpy.data.collections.remove(original.users_collection[0])
    scene.name="DOLL LIBERATION"
    blade.location=(-.48,0,.43)
    guard.location=(.49,0,.51)
    scene["source"]="Mirage Labyrinth · Depth 10 Final Raid / Ultimate Form"
    scene["Contents"]="The Crown spire sword, the Porcelain throne shield and the split stone that holds them."
    aim((0,0,.65),1.90,220,200,9)
    bpy.data.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/"doll-relics.blend"),compress=True)

    for obj in (blade,guard,base): visible(obj,False)
    for obj in (blade,guard):
        is_blade=obj==blade
        visible(obj,True)
        obj.location=(0,0,0)
        obj.rotation_euler=Euler(tuple(math.radians(a) for a in (1,30 if is_blade else -5,-8)))
        bpy.context.view_layer.update()
        aim(obj.matrix_world@Vector((0,0,.42 if is_blade else .010)),1.25 if is_blade else .77,40,40,9)
        png(OUT/(obj.name+".png"),render(raw))
        # Blade points downward, shield sinks slightly into the cleft.
        obj.rotation_euler=Euler(tuple(math.radians(a) for a in ((0,167,4) if is_blade else (-4,-8,-8))))
        obj.location=(-.19,0,.96) if is_blade else (0,0,.34)
        visible(base,True)
        aim((0,0,.57 if is_blade else .47),1.33 if is_blade else 1.11,40,48,18,6)
        png(OUT.parent/"town"/(obj.name+"-ground.png"),render(raw))
        visible(base,False)
        visible(obj,False)
    _,layers=print_travelers(raw,[blade],[guard],traveler=False)
    png(OUT/(blade.name+"-walk.png"),layers[:,:108])
    png(OUT/(guard.name+"-walk.png"),layers[:,108:])


with tempfile.TemporaryDirectory(prefix=".relic-render-",dir=HERE) as scratch:
    raw=Path(scratch)/"raw.png"
    for root in [*gear,chest]:
        visible(root,False)
    if doll_only:
        export_doll_relics(raw)
    else:
        for root in gear:
            visible(root,True)
            blade=root in swords
            root.location=(0,0,0)
            root.rotation_euler=Euler((math.radians(2),math.radians(31 if blade else -4),math.radians(-9)))
            bpy.context.view_layer.update()
            aim(root.matrix_world @ Vector((0,0,.38 if blade else .006)),1.18 if blade else .78,40,40,9)
            png(OUT/(root.name+".png"),render(raw))
            visible(root,False)
        visible(chest,True)
        chest.location=(0,0,0)
        aim((0,0,.31),1.10,40,40,24,22)
        png(OUT/"chest.png",render(raw))
        aim((0,0,.39),1.12,32,32,24,22)
        closed=render(raw)
        hinge.rotation_euler.x=math.radians(-83)
        opened=render(raw)
        png(OUT/"coffer.png",np.concatenate([closed,opened],axis=1))
        visible(chest,False)
        body,layers=print_travelers(raw,swords,shields)
        png(OUT/"traveler.png",body)
        png(OUT/"weapons.png",layers[:,:len(swords)*108])
        png(OUT/"shields.png",layers[:,len(swords)*108:])
