"""Build the riverside, town landmarks, bait tin and fish using Blender geometry.

Run blender --background --factory-startup --python fishing_source.py.
Append -- --river-light to render only the morning and night backdrops.
Append -- --accessories to export the seven fishing accessories and their Blender scene.
Each prop is editable as its own collection in fishing.blend.
"""
import math
from pathlib import Path
import random
import struct
import sys
import tempfile
import zlib

import bpy
import numpy as np
from mathutils import Vector


HERE = Path(__file__).resolve().parent
ASSETS = HERE.parent / "assets"
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
palette = {}
groups = []
river_light_only = "--" in sys.argv and "--river-light" in sys.argv[sys.argv.index("--")+1:]
accessories_only = "--accessories" in sys.argv


def material(hex_color):
    if hex_color not in palette:
        mat = bpy.data.materials.new(hex_color)
        srgb = [int(hex_color[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        mat.diffuse_color = tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in srgb) + (1,)
        palette[hex_color] = mat
    return palette[hex_color]


def group(title):
    coll = bpy.data.collections.new(title)
    scene.collection.children.link(coll)
    groups.append(coll)
    return coll


def mesh(name, verts, faces, color):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    active.objects.link(obj)
    obj.data.materials.append(material(color))
    return obj


def block(name, xyz, dims, color):
    x, y, z = xyz
    w, d, h = [n / 2 for n in dims]
    verts = [(x + a*w, y + b*d, z + c*h) for c in (-1, 1) for a,b in ((-1,-1),(1,-1),(1,1),(-1,1))]
    return mesh(name, verts, [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)], color)


def post(name, start, end, r, tip, color, sides=7):
    a,b = Vector(start),Vector(end)
    axis = (b-a).normalized()
    u = axis.cross(Vector((0,0,1)) if abs(axis.z)<.9 else Vector((1,0,0))).normalized()
    v = axis.cross(u)
    verts = [center + radius*(u*math.cos(i*math.tau/sides) + v*math.sin(i*math.tau/sides))
             for center,radius in [(a,r),(b,tip)] for i in range(sides)]
    faces = [tuple(reversed(range(sides))),tuple(range(sides,2*sides))]
    faces += [(i,(i+1)%sides,(i+1)%sides+sides,i+sides) for i in range(sides)]
    return mesh(name, verts, faces, color)


def motif(name, shape, color, y, thick=.025):
    n=len(shape)
    verts=[(x,depth,z) for depth in (y,y+thick) for x,z in shape]
    faces=[tuple(range(n)),tuple(reversed(range(n,2*n)))]
    faces += [(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)]
    return mesh(name,verts,faces,color)


def disk(name,x,y,z,r,color):
    shape=[(x+r*math.cos(j*math.tau/12),z+r*math.sin(j*math.tau/12)) for j in range(12)]
    return motif(name,shape,color,y)


def bare_pier():
    for x in (-1.02,.98):
        block("oak bearer",(x,0,.25),(.18,1.60,.19),"77513d")
    for i in range(11):
        x=-1.26+i*.252
        block("worn oak slat",(x,.025*math.sin(i),.41),(.24,1.64,.14),["be9865","cbaa73","ab8155","b68a5c"][i%4])
        for y in (-.62,.62):
            post("clench nail",(x,y,.48),(x,y,.49),.024,.025,"665446",5)
    for x,y,h in [(-1.23,.73,.77),(1.23,.73,.91),(1.23,-.73,.75),(-1.23,-.73,.53)]:
        post("cut pile",(x,y,-.11),(x,y,h),.113,.107,"84613e")
        post("end grain",(x,y,h),(x,y,h+.022),.106,.092,"cfab73")
        post("rope band",(x,y,h-.14),(x,y,h-.075),.115,.115,"d5b788")
    for j in range(4):
        x1=1.23
        y1=-.70+j*.36
        def rope_z(y):
            return .56+.16*((y+.7)/1.4)+.15*(y/.7)**2
        post("hemp guard rope",(x1,y1,rope_z(y1)),(x1,y1+.36,rope_z(y1+.36)),.024,.024,"d7b67c")


def noticeboard():
    for x in (-.73,.73):
        block("oak upright",(x,0,.82),(.17,.20,1.65),"735744")
        block("stone foot",(x,0,.13),(.29,.32,.24),"78928a")
    block("cork board",(0,.01,1.19),(1.75,.14,.90),"987345")
    for z in (.75,1.64):
        block("frame",(0,-.076,z),(1.90,.17,.11),"795334")
    for x in (-.88,.88):
        block("frame",(x,-.076,1.19),(.105,.17,.96),"795334")
    block("eaves",(0,-.07,1.77),(2.04,.52,.14),"527c73")
    block("ridge cap",(0,.02,1.858),(2.0,.37,.07),"82a38b")
    motif("fishing notice",[(-.74,.91),(-.16,.895),(-.15,1.52),(-.69,1.48)],"f5deb0",-.102)
    motif("fish stamp",[(-.657,1.23),(-.56,1.32),(-.42,1.30),(-.34,1.35),(-.355,1.19),
                        (-.435,1.235),(-.55,1.19)],"478f8c",-.143)
    block("small ink mark",(-.47,-.14,1.037),(.28,.018,.032),"ac8769")
    motif("cave notice",[(.01,.88),(.665,.962),(.60,1.51),(.00,1.45)],"e3cfaa",-.112)
    motif("mountain stamp",[(.07,1.08),(.26,1.365),(.37,1.215),(.45,1.31),(.59,1.11)],"877b90",-.152)
    for x,z in [(-.45,1.457),(.29,1.443)]:
        disk("copper tack",x,-.17,z,.036,"b47748")


def tin():
    for a,b,r,t,color in [(0,.43,.51,.56,"657c7c"),(.08,.15,.52,.54,"90a798"),(.396,.46,.585,.585,"cad4b0"),
                           (.46,.473,.535,.525,"675344")]:
        post("enamel tin",(0,0,a),(0,0,b),r,t,color,12)
    for n,(y,color) in enumerate([(-.13,"f5b88f"),(.09,"d98275"),(.19,"e9a087")]):
        for j in range(9):
            def worm(k):
                return (-.41+.088*k+.027*n,y+.072*math.sin(k*.83+n),.5+.086*math.sin(k*1.04+.5*n)+.035*n)
            post("worm segments",worm(j),worm(j+1),.057,.051,color,7)
    disk("hook insignia",.01,-.529,.248,.081,"d4b862")


def fish(species,colors,depth,length,tail,spots):
    back,side,belly,fin,stripe=colors
    x_nose=-length
    sections=[(-1,.055,.02),(-.87,.59,.02),(-.62,.92,.03),(-.30,1,.015),(0,.92,0),
              (.32,.59,-.015),(.57,.25,-.018),(.73,.145,-.012)]
    if species=="goby":
        sections[1:4]=[(-.85,.95,-.015),(-.62,1.04,0),(-.29,.88,-.018)]
    around=10
    verts=[]
    for x,f,z in sections:
        for j in range(around):
            a=j*math.tau/around
            verts.append((x*length,math.cos(a)*depth*.64*f, z + math.sin(a)*depth*f))
    faces=[]
    for i in range(len(sections)-1):
        for j in range(around):
            faces.append((i*around+j,(i+1)*around+j,(i+1)*around+(j+1)%around,i*around+(j+1)%around))
    faces += [tuple(reversed(range(around))),tuple(range(len(verts)-around,len(verts)))]
    body=mesh("faceted body",verts,faces,side)
    body.data.materials.append(material(back))
    body.data.materials.append(material(belly))
    for p in body.data.polygons[:len(faces)-2]:
        s=math.sin(((p.index%around)+.5)*math.tau/around)
        p.material_index=1 if s>.57 else 2 if s<-.45 else 0
    fork=tail*.68 if species in ("amberjack","marlin") else tail*.25
    motif("caudal fin",[(.67*length,-.055),(.93*length,-tail*.78),(1.10*length,-tail),
          ((1.08-fork)*length,0),(1.07*length,tail),(.94*length,tail*.81),(.66*length,.055)],fin,0,.035)
    fins=[(-.45,.35,.3)] if species=="minnow" else [(-.53,-.02,.50),(.01,.44,.26)]
    for x,x2,h in fins:
        top=depth*.80
        height=h*depth*(2.05 if species=="marlin" else 1)
        motif("dorsal fin",[(x*length,top*.85),((x+.06)*length,top+height),
              ((x+.12)*length,top+height*.84),((x+.19)*length,top+height*.94),
              (x2*length,top*.83),(x2*length,top*.65)],fin,0)
    motif("pectoral fin",[(-.44*length,depth*.07),(-.23*length,depth*.045),(-.01*length,-depth*.55),
                          (-.21*length,-depth*.41)],fin,-depth*.55)
    motif("ventral fin",[(-.21*length,-depth*.72),(-.03*length,-depth*1.29),(.11*length,-depth*.65)],fin,0)
    if species=="marlin":
        motif("sword bill",[(x_nose+.085,0),(-1.63*length,.085),(x_nose+.13,.105)],back,-.01,.06)
    if species in ("minnow","amberjack"):
        motif("bright lateral line",[(-.54*length,depth*.115),(.62*length,.028),
              (.62*length,-.001),(-.55*length,depth*.015)],stripe,-depth*.595)
    for i in range(spots):
        x=(-.46+i*.17)*length
        if species=="perch":
            motif("perch bar",[(x,depth*.69),(x+.05,depth*.64),(x+.07,-depth*.194),(x+.020,0)],stripe,-depth*.50)
        else:
            disk("fleck",x,-depth*.55,depth*.18+.045*(i%2),depth*.065,stripe)
    eye_x=-.76*length
    disk("golden iris",eye_x,-depth*.53,depth*.23,depth*.195,"ffdb91")
    disk("eye",eye_x,-depth*.55,depth*.23,depth*.134,"283d47")
    disk("eye glint",eye_x-.018,-depth*.59,depth*.28,depth*.054,"fff2d4")


def body_sections(rows, back, side, belly):
    """Build colored cross-sections along a side profile: x, spine height, radius, half-width."""
    sides = 10
    verts = [(x, width*math.cos(i*math.tau/sides), z + radius*math.sin(i*math.tau/sides))
             for x,z,radius,width in rows for i in range(sides)]
    faces = [(j*sides+i, (j+1)*sides+i, (j+1)*sides+(i+1)%sides, j*sides+(i+1)%sides)
             for j in range(len(rows)-1) for i in range(sides)]
    caps = [tuple(reversed(range(sides))),tuple(range(len(verts)-sides,len(verts)))]
    body = mesh("Flank and spine",verts,faces+caps,side)
    body.data.materials.append(material(back))
    body.data.materials.append(material(belly))
    for face in body.data.polygons[:len(faces)]:
        height = math.sin((face.index%sides+.5)*math.tau/sides)
        face.material_index = 1 if height>.58 else 2 if height<-.36 else 0


def near_eye(x,y,z,r):
    disk("Iris",x,y,z,r,"f3d7a2")
    disk("Pupil",x,y-.016,z,r*.61,"26313b")


def salmonid(kind):
    # From slender river ayu to the hooked jaw and scarlet tail of the taimen.
    depth, back, side, belly, fins = {
        "ayu":(.24,"507365","9ca77b","e1d8a8","a5a170"),
        "char":(.30,"445c62","6a8276","d7c494","ad7152"),
        "cherry-salmon":(.36,"535775","ad7886","e5cebf","9a6672"),
        "taimen":(.37,"685c52","9e8b73","cfbfa0","b84e3e"),
    }[kind]
    nose=-1.07 if kind=="taimen" else -.98
    body_sections([(nose,.01,.05,.04),(-.82,.02,depth*.63,.14),(-.57,.025,depth*.94,.18),
                   (-.24,.02,depth,.20),(.18,.03,depth*.78,.16),(.50,.01,depth*.47,.10),
                   (.73,.03,.062,.052)],back,side,belly)
    motif("Tail fan",[(.67,.075),(.99,depth*1.15),(.98,depth*.50),(.89,.01),
                     (1.04,-depth*.81),(.96,-depth*.83),(.65,-.045)],fins,-.01)
    motif("Dorsal sail",[(-.30,depth*.83),(-.18,depth*1.58),(-.05,depth*1.47),
                          (.13,depth*.84)],back,-.01)
    motif("Adipose fin",[(.44,depth*.44),(.54,depth*.79),(.64,depth*.31)],fins,-.012)
    motif("Pectoral fin",[(-.58,.03),(-.42,-.009),(-.21,-depth*.95),(-.40,-depth*.70)],fins,-.181)
    motif("Anal fin",[(.28,-depth*.55),(.41,-depth*1.06),(.52,-depth*.35)],fins,-.012)
    if kind=="ayu":
        motif("Ayu's gold shoulder",[(-.70,.12),(-.47,.17),(-.50,-.02),(-.64,-.06)],"f6c64a",-.184)
        motif("Silver length stripe",[(-.42,.026),(.47,.058),(.49,.033),(-.41,-.014)],"e0e2b4",-.205)
    elif kind=="char":
        for x,z in [(-.56,.14),(-.31,.19),(-.08,.15),(.13,.18),(.35,.12),
                    (-.37,.024),(-.15,.045),(.075,.023)]:
            disk("Char spotting",x,-.202,z,.044,"eddb9d")
        motif("White fin edge",[(-.46,-.11),(-.22,-.29),(-.32,-.27)],"f3dfb9",-.205)
    elif kind=="cherry-salmon":
        motif("Rose spawning stripe",[(-.63,.08),(-.26,.10),(.38,.035),(.63,.014),
                                      (.26,-.04),(-.30,-.055),(-.62,-.027)],"dc8396",-.204)
        for i in range(5):
            disk("Spawning spots",-.5+.16*i,-.196,.19+.035*(i%2),.032,"453e55")
    else:
        motif("Hooked lower mandible",[(nose+.02,-.045),(-.87,-.081),(-.73,-.10),
                                       (-.88,-.16),(-1.04,-.095),(nose-.035,.022)],"d5ad82",-.08)
        for i in range(6):
            x=-.52+.168*i
            motif("Taimen flank fleck",[(x,.12),(x+.09,.18),(x+.075,.10),(x+.024,.067)],"60544a",-.184)
    near_eye(-.79,-.162,.083,.064)


def giant_eel():
    # This S-shaped body and its continuous dorsal seam are one long tapered mesh.
    body_sections([(-1.09,.12,.045,.052),(-.96,.135,.139,.15),(-.72,.145,.19,.19),
                   (-.46,.09,.174,.16),(-.23,-.046,.153,.14),(.04,-.246,.134,.13),
                   (.27,-.303,.115,.105),(.48,-.237,.096,.09),(.65,-.02,.079,.067),
                   (.80,.16,.058,.052),(.97,.23,.032,.027),(1.08,.206,.009,.008)],
                  "535b45","77734f","bda885")
    motif("Continuous dorsal seam",[(-.36,.22),(-.19,.13),(.02,-.074),(.27,-.144),
          (.45,-.094),(.62,.085),(.80,.24),(1.02,.255),(.86,.163),(.67,.001),
          (.50,-.164),(.29,-.200),(.04,-.113),(-.23,.092)],"9f955d",0)
    motif("Paddle fin",[(-.75,.10),(-.59,.075),(-.51,-.13),(-.65,-.076)],"c6ac72",-.16)
    for i in range(4):
        disk("Mottling",-.58+i*.105,-.164,.18-i*.050,.036,"ae9d63")
    near_eye(-.92,-.15,.187,.048)


def sturgeon():
    body_sections([(-1.14,.005,.016,.018),(-.93,.038,.088,.095),(-.71,.051,.19,.14),
                   (-.48,.06,.28,.19),(-.15,.04,.295,.22),(.21,.00,.226,.17),(.54,.00,.11,.084),
                   (.71,.05,.068,.055)],"50616b","778584","c2bc9c")
    motif("Long upper tail lobe",[(.63,.10),(1.04,.39),(1.11,.446),(1.03,.20),(.86,.02),
                                 (.99,-.16),(.93,-.204),(.65,-.03)],"667678",0)
    motif("Rear dorsal",[(.22,.18),(.39,.40),(.475,.34),(.53,.11)],"798986",0)
    motif("Spreading pectoral",[(-.54,-.04),(-.26,-.108),(-.05,-.32),(-.29,-.30)],"899b96",-.176)
    for i in range(7):
        x=-.64+i*.173
        ridge=.23 if i in (1,2,3) else .13
        motif("Bony scute",[(x,ridge),(x+.085,ridge+.09),(x+.161,ridge-.02),(x+.077,ridge-.043)],"c1be9d",-.146)
        motif("Lateral scute",[(x,.005),(x+.071,.072),(x+.135,.015),(x+.069,-.023)],"b1ada0",-.21)
    for x in [-.88,-.79]:
        post("Barbel",(x,-.04,-.035),(x-.035,-.05,-.17),.019,.009,"bba878")
    near_eye(-.75,-.145,.08,.053)


def whiskers(curves, color):
    for points in curves:
        for i,(a,b) in enumerate(zip(points,points[1:])):
            post("Sensory filament",(a[0],-.215,a[1]),(b[0],-.215,b[1]),
                 .035-i*.008,.027-i*.008,color,6)


def giant_catfish():
    body_sections([(-.96,-.02,.09,.12),(-.84,.00,.215,.27),(-.58,.01,.302,.35),
                   (-.24,-.034,.274,.25),(.10,-.070,.213,.18),(.42,-.014,.135,.095),
                   (.67,.083,.069,.06)],"52506b","797288","c8afa5")
    motif("Rounded caudal fin",[(.61,.128),(.93,.36),(1.04,.35),(1.10,.22),(1.04,.025),
                                (.98,-.097),(.83,-.095),(.617,.007)],"8b798e",0)
    motif("Soft dorsal ridge",[(.09,.110),(.27,.238),(.53,.165),(.68,.129),(.60,.070)],"8b8191",0)
    motif("Long anal fold",[(-.33,-.21),(.66,.05),(.48,-.195),(.14,-.292),(-.16,-.312)],"99838b",0)
    motif("Splayed pectoral",[(-.69,-.037),(-.45,-.04),(-.20,-.29),(-.49,-.23)],"9e8c9d",-.31)
    whiskers([[(-.89,-.024),(-1.10,.12),(-1.28,.16),(-1.34,.12)],
              [(-.92,-.051),(-1.14,-.14),(-1.30,-.16)],
              [(-.84,-.12),(-.87,-.30),(-1.02,-.395),(-1.12,-.40)]],"dbcaaf")
    near_eye(-.76,-.283,.117,.054)


def bluefin():
    body_sections([(-1.02,0,.035,.045),(-.77,.031,.234,.18),(-.42,.028,.392,.28),
                   (-.13,.015,.41,.31),(.18,-.010,.32,.245),(.45,-.005,.184,.135),
                   (.72,0,.062,.055)],"31516e","6186a0","d8d5c0")
    motif("Crescent caudal fin",[(.66,.040),(.99,.40),(1.09,.47),(1.02,.218),(.86,0),
                                 (1.10,-.48),(.99,-.39),(.66,-.038)],"4a657b",0)
    motif("Sickle dorsal",[(-.39,.32),(-.26,.585),(-.16,.46),(.025,.352)],"4c6076",0)
    motif("Second dorsal",[(.06,.29),(.245,.43),(.27,.20)],"d6ad62",-.015)
    motif("Long breast fin",[(-.58,.035),(-.29,.072),(.11,.004),(-.24,-.115)],"384f68",-.278)
    for i in range(3):
        x=.34+i*.115
        z=.22-i*.043
        for sign in [-1,1]:
            motif("Gold finlet",[(x,sign*z),(x+.083,sign*(z+.062)),(x+.1,sign*(z-.056))],"e7bd5d",0)
    near_eye(-.79,-.161,.064,.066)


def oarfish():
    rows=[(-1.00,.09,.11,.082),(-.83,.10,.168,.10),(-.53,.042,.147,.096),
          (-.24,-.095,.132,.078),(.07,-.16,.114,.072),(.37,-.092,.105,.062),
          (.62,.068,.083,.05),(.84,.173,.055,.035),(1.09,.29,.014,.015)]
    body_sections(rows,"b3adbd","d3d2d1","a5bbbe")
    crest=[(x,z+r*.91) for x,z,r,w in rows]
    motif("Vermilion dorsal ribbon",crest+[(x,z+.075) for x,z in reversed(crest)],"ce5e58",.014)
    for x,h in [(-.89,.60),(-.79,.51),(-.69,.43)]:
        motif("Coronet plume",[(x,.196),(x-.088,h-.096),(x-.071,h),(x-.024,h-.027),(x+.027,.223)],"df695e",-.035)
    for i in range(4):
        x,z,r,w=rows[i+1]
        motif("Sable bands",[(x-.01,z+r*.52),(x+.05,z+r*.52),(x+.096,z-r*.46),(x+.038,z-r*.30)],"778897",-.097)
    whiskers([[(-.77,-.025),(-.68,-.23),(-.52,-.32),(-.44,-.375)]],"d7675e")
    near_eye(-.885,-.1,.122,.056)


def star_sovereign():
    body_sections([(-.99,.00,.062,.076),(-.82,.021,.25,.18),(-.53,.04,.415,.25),
                   (-.19,.021,.442,.27),(.09,.001,.333,.21),(.39,.003,.175,.115),
                   (.59,.029,.091,.076)],"484368","77648a","c1a287")
    motif("Starburst tail",[(.52,.08),(.82,.27),(1.08,.48),(.99,.20),(.85,.056),(1.06,.019),
          (.85,-.054),(1.06,-.44),(.79,-.265),(.52,-.032)],"d6aa59",0)
    motif("Crown of the river",[(-.68,.30),(-.77,.56),(-.55,.46),(-.47,.72),
          (-.36,.50),(-.19,.69),(-.13,.46),(.019,.55),(-.045,.33)],"f4cc69",-.05)
    for x,z in [(-.47,.675),(-.19,.636)]:
        disk("Crown gem",x,-.066,z,.046,"f3e6a4")
    motif("Gold breast fan",[(-.66,-.035),(-.45,.015),(-.04,-.19),(-.14,-.19),
                             (.02,-.35),(-.19,-.28),(-.10,-.44),(-.43,-.257)],"d4ad67",-.246)
    motif("Long ventral pennant",[(-.48,-.25),(-.42,-.49),(-.07,-.53),(-.18,-.45),
                                  (.12,-.47),(-.18,-.30)],"ac8a92",0)
    for x,z,r in [(-.29,.11,.095),(.03,.03,.063),(.24,.07,.045)]:
        motif("Starlit scale",[(x-r,z),(x-.23*r,z+.20*r),(x,z+r),(x+.23*r,z+.20*r),
                               (x+r,z),(x+.25*r,z-.18*r),(x,z-r),(x-.20*r,z-.20*r)],"ffe3a0",-.275)
    near_eye(-.793,-.186,.095,.085)


def river():
    rng=random.Random(4517)
    block("horizon",(0,13,3.5),(32,.2,17),"d8e5cd")
    for y,z,c in [(10,1.0,"99b4a8"),(8.3,.67,"7f9f92")]:
        outline=[(-12,-1),(12,-1)]+[(i,z+.55*math.cos(.60*i+.23*y)+rng.uniform(-.14,.16)) for i in range(12,-13,-1)]
        motif("low wooded ridge",outline,c,y,.1)
    block("deep river",(0,-1,-.19),(34,24,.34),"599a9c")
    bank=[(-13,3.5),(-9,3.6),(-7,3),(-4,4.1),(-2,4.6),(1.1,5.0),(3.8,4.22),(6.5,3.22),(10,2.8),(13,3.2)]
    def shelf(name,edge,h,color):
        pts=[(x,y+edge,h+rng.uniform(-.02,.02)) for x,y in bank]
        return mesh(name,pts+[(13,13,h),(-13,13,h)],[tuple(range(len(pts)+2))],color)
    shelf("wet shoreline",-.28,.023,"91b19a")
    shelf("sandy bank",-.12,.036,"baaf83")
    shelf("mossed bank",.13,.064,"8fa56a")
    for i in range(30):
        x=-11+i*.79+rng.uniform(-.2,.14)
        y=5.3+rng.random()*1.78
        h=rng.uniform(.67,1.88)*(1.12 if abs(x)>4 else .84)
        post("distant cedar trunk",(x,y,.08),(x,y,h*.55),.10,.07,"725e4b",5)
        tint=rng.choice(["608373","779575","5c8270","739579"])
        if i%4==1 or i%7==0:
            for dx,dy,dz in [(-.27,0,-.15),(.27,.08,-.11),(0,.04,.11)]:
                r=h*.263
                post("alder crown",(x+dx,y+dy,h*.63+dz),(x+dx,y+dy,h*.88+dz),r*.68,r,tint,7)
                post("sunlit alder crown",(x+dx,y+dy,h*.88+dz),(x+dx-.03,y+dy,h*1.04+dz),r,r*.44,"90a47e",7)
        else:
            for k in range(2):
                post("cedar bough",(x,y,.15+k*h*.34),(x+.04,y,h*(.79+k*.23)),h*(.29-.08*k),.015,tint,6)
    for i in range(8):
        x=rng.choice([-1,1])*rng.uniform(3.2,8.7)
        y=rng.uniform(3.3,4.7)
        post("shore rock",(x,y,-.1),(x+.02,y,.15),.29,.14,"8d9d8a",6)
    for i in range(220):
        x=rng.uniform(-10,10)
        y=rng.uniform(-8,4.7)
        w=rng.uniform(.13,1.28)
        color=rng.choice(["59999a","529092","8ebbb0","a2c9b7","559493","498b8e"])
        mesh("ripple",[(x,y,.008),(x+w*.69,y-.028,.008),(x+w,y+.037,.008),(x+.12*w,y+.12,.008)],[(0,1,2,3)],color)
    for x,y,r in [(3.8,-2.7,.27),(4.2,-2.66,.30),(4.4,-3.0,.23),(4.75,-2.56,.21),(-3.45,-1.36,.23),(-3.09,-1.32,.17)]:
        pts=[(x+r*math.cos(i*.73),y+r*.89*math.sin(i*.73),.06) for i in range(9)]
        mesh("floating lily pad",[(x,y,.06)]+pts,[tuple(range(10))],"9eaf71")
    for x,y in [(4.2,-2.66),(-3.45,-1.36)]:
        for i in range(5):
            a=i*math.tau/5
            post("waterlily petal",(x,y,.075),(x+.088*math.cos(a),y+.088*math.sin(a),.16),.05,.055,"f2cdbe",5)
    # A close reed bed at the right leaves clear water for the angler's float.
    for i in range(24):
        x=rng.uniform(5.5,8.8)
        y=rng.uniform(-4.2,-1.7)
        h=rng.uniform(.35,1.2)
        tip=(x+rng.uniform(-.34,.28),y+rng.uniform(-.1,.12),h)
        post("reed blade",(x,y,0),tip,.042,.008,rng.choice(["718d50","91a367","4e765c"]),4)
        if i%4==0:
            post("bulrush flower",(tip[0],tip[1],h*.81),tip,.05,.04,"92734f",7)
    for j in range(6):
        block("near jetty slat",(-7+j*.42,-3.7,.15),(.40,3.0,.19),["aa805b","b68d62","c39d70"][j%3])
    for x in [-7.18,-4.79]:
        post("near pile",(x,-2.26,-.18),(x,-2.26,.58),.15,.13,"7e6049",7)
        post("hemp binding",(x,-2.26,.39),(x,-2.26,.49),.144,.14,"c1a57b",7)


# Match the materials of the daytime scene one by one so hills, water and foliage
# can take on different hues under the same morning or moon light.
#                         day       dawn      night
RIVER_PALETTES = [
    ("d8e5cd", "ffd4a4", "37446b"),  # sky
    ("99b4a8", "caa6a3", "576285"), ("7f9f92", "a59494", "485876"),
    ("599a9c", "82a7a9", "324e70"),  # open water
    ("91b19a", "b5b9a0", "546e7c"), ("baaf83", "d6af8b", "676a79"),
    ("8fa56a", "a7a77b", "4c626c"), ("725e4b", "876653", "414651"),
    ("608373", "778e7c", "354c5f"), ("779575", "94a080", "465d68"),
    ("5c8270", "6f857b", "344759"), ("739579", "8e9c86", "425c68"),
    ("90a47e", "c2b58c", "5a6f76"), ("8d9d8a", "b1a59a", "556779"),
    ("59999a", "8ba6a6", "3a5677"), ("529092", "779499", "2c4868"),
    ("8ebbb0", "cabfa3", "66849b"), ("a2c9b7", "e1caa5", "819cac"),
    ("559493", "809f9f", "385473"), ("498b8e", "6b8c93", "2a4363"),
    ("9eaf71", "b6b385", "5c7371"), ("f2cdbe", "ffe0ba", "aea7b6"),
    ("718d50", "92915f", "435768"), ("91a367", "b5a876", "60736a"),
    ("4e765c", "667c66", "354955"), ("92734f", "ad855a", "605764"),
    ("aa805b", "b88968", "61596a"), ("b68d62", "c79872", "726777"),
    ("c39d70", "d9ad80", "807483"), ("7e6049", "967058", "494953"),
    ("c1a57b", "dbb58b", "89848b"),
]


def river_light(night):
    river()
    materials = {palette[day]: material(moonlit if night else dawn)
                 for day, dawn, moonlit in RIVER_PALETTES}
    for obj in active.objects:
        obj.data.materials[0] = materials[obj.data.materials[0]]

    # The orb sits behind both ridgelines; the reflection lies on the water
    # surface, where the far bank, reeds and lilies can naturally occlude it.
    x, y, z = (1.94, 11.25, .61) if not night else (.67, 11.25, .63)
    if night:
        crescent = [(-.12,.27),(-.24,.19),(-.30,.05),(-.27,-.13),(-.16,-.25),
                    (.015,-.28),(.17,-.21),(.26,-.08),(.11,-.13),(-.02,-.11),
                    (-.13,-.02),(-.18,.10)]
        motif("waning moon", [(x+dx,z+dz) for dx,dz in crescent], "ffedc9", y)
        for sx, sz, r in [(-.69,.75,.047),(1.43,.77,.045),(2.36,.59,.04),(3,.82,.045)]:
            disk("evening star", sx, y, sz, r, "d9e7de")
    else:
        disk("sunrise rim", x, y, z, .39, "ffdfaa")
        disk("rising sun", x, y-.05, z, .295, "fff3cd")
        for cx,cy,half_width in [(-4.58,3.81,.79),(-.52,4.53,1.03),(2.47,4.03,.63)]:
            motif("low morning mist", [(cx-half_width,.10),(cx-.32*half_width,.13),
                  (cx,.16),(cx+.71*half_width,.15),(cx+half_width,.12),(cx+.29*half_width,.09)],
                  "ccc9b8", cy)

    rng = random.Random(8391)
    glints = ("7599ae","99b6bf","b6cbd0") if night else ("cfb198","e1bf96","f8d49e")
    for i in range(28):
        depth = i/27
        cy = 4.55 - 9.1*depth
        cx = x + rng.uniform(-1,1)*(.1+.58*depth)
        w = rng.uniform(.11,.31)+depth*rng.uniform(.15,.57)
        mesh("broken light on water", [(cx-w,cy,.014),(cx+w*.42,cy-.05,.014),
             (cx+w,cy+.023,.014),(cx-w*.45,cy+.093,.014)], [(0,1,2,3)], rng.choice(glints))


assets=[]
def add(name,builder,file,size,span,aim,tilt,yaw=0):
    global active
    if accessories_only and not file.startswith("accessories/"):
        return
    if river_light_only and file not in ("fishing/river-morning","fishing/river-night"):
        return
    active=group(name)
    builder()
    assets.append((active,file,size,span,aim,tilt,yaw))


add("01 · Creek pier",bare_pier,"town/pier",(62,39),3.05,(0,0,.28),43,4)
add("02 · Notice board",noticeboard,"town/noticeboard",(52,49),2.28,(0,0,.96),13,4)
add("03 · River bait",tin,"items/bait",(40,40),1.45,(0,0,.33),26,9)
species_data=[
    ("minnow",("788f81","b4bba2","e9d8ae","d5b57c","eedba1"),.275,.91,.21,0),
    ("goby",("888065","a39777","d3c397","917e61","645f50"),.335,.84,.24,6),
    ("perch",("557c7d","819d8e","c6cfb8","79988e","426c70"),.363,.94,.29,5),
    ("bream",("c46861","e0967d","f1c2a1","bd6b67","fbca8d"),.535,.91,.40,4),
    ("amberjack",("4c7b88","78999e","d8dbbe","c3a45b","f0c465"),.32,1.03,.39,0),
    ("marlin",("3c6381","55899e","c4d5cd","356d90","93bcca"),.26,.92,.44,4),
]
for name,colors,depth,length,tail,spots in species_data:
    add("Fish · "+name,lambda:fish(name,colors,depth,length,tail,spots),"fishing/"+name,
        (64,40),2.78 if name=="marlin" else 2.46,(-.22 if name=="marlin" else 0,0,.04),7,8)
for name in ["ayu","char","cherry-salmon","taimen"]:
    add("Fish · "+name,lambda:salmonid(name),"fishing/"+name,(64,40),2.35,(0,0,.06),7,6)
for name,builder,span,aim in [
    ("giant-eel",giant_eel,2.45,(0,0,-.018)), ("sturgeon",sturgeon,2.55,(0,0,.05)),
    ("giant-catfish",giant_catfish,2.70,(-.12,0,.005)), ("bluefin",bluefin,2.45,(.04,0,.05)),
    ("oarfish",oarfish,2.45,(.04,0,.12)), ("star-sovereign",star_sovereign,2.52,(.025,0,.09)),
]:
    add("Fish · "+name,builder,"fishing/"+name,(64,40),span,aim,7,6)
river_camera = ((320,104),14.8,(0,.15,1.23),14,0)
add("Willowbank · Sunrise",lambda:river_light(False),"fishing/river-morning",*river_camera)
add("Willowbank · Moonlight",lambda:river_light(True),"fishing/river-night",*river_camera)
add("10 · Willowbank water",river,"fishing/river",*river_camera)


def chain(name, points, color, radius=.045, y=0):
    for (x,z),(u,v) in zip(points,points[1:]):
        post(name,(x,y,z),(u,y,v),radius,radius,color)


def band(name,x,z,rx,rz,color,r=.065,y=0,start=0,end=math.tau):
    points=[(x+rx*math.cos(start+(end-start)*i/18),z+rz*math.sin(start+(end-start)*i/18)) for i in range(19)]
    chain(name,points,color,r,y)


def crystal(x,z,w,h,dark,light,y=-.24):
    motif("cut jewel",[(x,z+h),(x+w,z),(x,z-h),(x-w,z)],dark,y)
    motif("polished facet",[(x,z+h),(x+.15*w,z+.1*h),(x,z-.56*h),(x-w,z)],light,y-.03)


def track_shell():
    band("braided shell ring",0,.20,.48,.49,"b47d4e",.11)
    band("woven rim",0,.20,.48,.49,"f3cb8c",.055,-.10,1,3.65)
    motif("scalloped shell",[(-.39,-.15),(-.33,-.01),(-.19,.03),(-.06,.12),(.07,.06),
          (.21,.08),(.36,-.07),(.35,-.23),(.05,-.62),(-.10,-.61)],"efba9a",-.22)
    for x in (-.29,-.10,.10,.28):
        chain("shell ribs",[(x,-.1),(-.04,-.52)],"fff0cc",.03,-.27)


def trophy_pin():
    chain("pin stem",[(-.49,-.69),(.34,.57)],"e8bb74",.065)
    motif("engraved fish",[(-.56,.13),(-.36,.34),(-.02,.45),(.26,.37),(.41,.49),
          (.57,.56),(.50,.23),(.64,-.03),(.34,.10),(.18,.07),(-.10,-.06),(-.41,-.04)],"5eab9c",-.14)
    chain("silver lateral line",[(-.43,.13),(-.20,.16),(.12,.26),(.33,.24)],"eef1bf",.038,-.2)
    disk("eye",-.32,-.20,.25,.053,"334757")


def grill_charm():
    band("hanging eye",-.28,.48,.16,.17,"c6a06b",.055)
    for j in range(3):
        dx=j*.21
        chain("bamboo skewer",[(-.47+dx,.36),(-.01+dx,-.59)],"d4a36c",.044,.03)
    for j in range(2):
        z=.18-.30*j
        motif("roast enamel",[(-.43,z),(-.34,z+.13),(.04,z+.22),(.24,z+.12),
              (.26,z+.02),(-.08,z-.17),(-.31,z-.12)],"c96e40",-.10)
        chain("char mark",[(-.27,z+.05),(-.22,z-.08)],"663e38",.034,-.16)
        chain("glaze",[(0,z+.11),(.15,z+.09)],"ffcb75",.038,-.16)


def tide_earring():
    band("hook",0,.42,.28,.29,"f0c482",.068,0,-1.55,3.7)
    band("link",.01,.07,.09,.12,"d1a568",.046)
    motif("tide drop",[(0,.01),(.16,-.22),(.31,-.44),(.28,-.63),(.1,-.74),(-.11,-.71),
          (-.27,-.57),(-.26,-.41),(-.15,-.25)],"39a8ad",-.1)
    chain("whitecap",[(-.20,-.48),(-.10,-.40),(.02,-.43),(.1,-.49),(.22,-.45)],"b1f6db",.045,-.16)


def scale_monocle():
    disk("blue lens",-.13,0,.14,.43,"658ea9")
    band("silver frame",-.13,.14,.44,.44,"d5e3ce",.067,-.09)
    chain("glass glint",[(-.43,.15),(-.32,.33),(-.19,.41)],"e9f8f1",.045,-.17)
    chain("keeper chain",[(.31,.14),(.51,.10),(.53,-.10),(.40,-.20),(.34,-.42)],"b6c8b3",.04)
    motif("fish scale",[(.33,-.32),(.51,-.48),(.45,-.62),(.32,-.70),(.19,-.60),(.17,-.48)],"98cebb",-.10)


def skewer_brooch():
    chain("silver skewer",[(-.57,-.58),(.54,.49)],"e5e8d3",.06)
    band("silver finial",.49,.49,.13,.12,"d4dccc",.048)
    motif("fish brooch",[(-.54,.09),(-.35,.30),(-.04,.38),(.24,.30),(.42,.48),
          (.53,.45),(.48,.19),(.58,-.04),(.30,.04),(.18,.03),(-.06,-.17),(-.34,-.16)],"929bad",-.14)
    chain("silver chasing",[(-.41,.07),(-.24,.19),(-.06,.20),(.12,.17)],"fcf2d4",.045,-.22)
    disk("amethyst eye",-.29,-.23,.18,.062,"715385")
    crystal(.04,-.14,.16,.22,"945397","f3b8d3")


def ebb_bracelet():
    band("deep sea cuff",-.02,.0,.51,.54,"456f99",.12)
    band("gold inlay",-.02,.0,.52,.54,"e8c779",.047,-.13)
    for x,z in [(-.53,-.10),(-.42,-.33),(.48,-.18),(.32,-.39)]:
        disk("inlaid pearl",x,-.16,z,.064,"d5e8d7")
    motif("crescent clasp",[(-.26,-.38),(-.12,-.45),(.02,-.44),(.22,-.31),(.17,-.56),
          (.01,-.68),(-.16,-.63)],"f1c379",-.18)
    crystal(.03,-.42,.15,.18,"6879b8","b5ebf4")


if accessories_only:
    for slug,builder in [("track-shell",track_shell),("trophy-pin",trophy_pin),("grill-charm",grill_charm),
                         ("tide-earring",tide_earring),("scale-monocle",scale_monocle),
                         ("skewer-brooch",skewer_brooch),("ebb-bracelet",ebb_bracelet)]:
        add("Tackle · "+slug,builder,"accessories/"+slug,(40,40),1.64,(0,0,0),6,4)

bpy.ops.object.camera_add()
camera=bpy.context.object
camera.data.type="ORTHO"
scene.camera=camera
scene.render.engine="BLENDER_WORKBENCH"
scene.display.shading.light="STUDIO"
scene.display.shading.studio_light="paint.sl"
scene.display.shading.color_type="MATERIAL"
scene.display.shading.show_shadows=False
scene.display.shading.show_cavity=False
scene.display.shading.show_specular_highlight=False
scene.display.render_aa="OFF"
scene.view_settings.view_transform="Standard"
scene.render.film_transparent=True
scene.render.image_settings.color_mode="RGBA"
scene.render.resolution_percentage=100
scene.display.shading.background_type="WORLD"


def png(path,arr):
    h,w,_=arr.shape
    def chunk(t,data):
        return struct.pack(">I",len(data))+t+data+struct.pack(">I",zlib.crc32(t+data)&0xffffffff)
    raw=b"".join(b"\0"+a.tobytes() for a in arr)
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_bytes(b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",w,h,8,6,0,0,0))
                     +chunk(b"IDAT",zlib.compress(raw,9))+chunk(b"IEND",b""))


with tempfile.TemporaryDirectory(prefix="quest-river-") as scratch:
    for coll,file,(width,height),span,aim,tilt,yaw in assets:
        for other in groups:
            other.hide_render=other!=coll
            other.hide_viewport=other!=coll
        angle,heading=math.radians(tilt),math.radians(yaw)
        vec=Vector((math.cos(angle)*math.sin(heading),-math.cos(angle)*math.cos(heading),math.sin(angle)))
        camera.location=Vector(aim)+vec*28
        camera.rotation_euler=(-vec).to_track_quat("-Z","Y").to_euler()
        camera.data.ortho_scale=span
        scene.render.resolution_x=width*3
        scene.render.resolution_y=height*3
        scene.render.filepath=str(Path(scratch)/"render.png")
        bpy.ops.render.render(write_still=True)
        img=bpy.data.images.load(scene.render.filepath,check_existing=False)
        img.colorspace_settings.name="Non-Color"
        buf=np.empty(width*height*9*4,dtype=np.float32)
        img.pixels.foreach_get(buf)
        rgba=np.rint(buf.reshape(height*3,width*3,4)[::-1]*255).clip(0,255).astype(np.uint8)
        bpy.data.images.remove(img)
        low=rgba[1::3,1::3].copy()
        opaque=low[:,:,3]>160
        border=opaque.copy()
        border[1:] |= opaque[:-1]
        border[:-1] |= opaque[1:]
        border[:,1:] |= opaque[:,:-1]
        border[:,:-1] |= opaque[:,1:]
        low[~opaque]=0
        low[border & ~opaque]=[54,61,57,255]
        png(ASSETS/(file+".png"),low)

# Open the editable scene on the river; the isolated props sit in named collections.
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=="VIEW_3D":
            area.spaces.active.region_3d.view_perspective="CAMERA"
            area.spaces.active.shading.color_type="MATERIAL"
scene.render.filepath="//../assets/accessories/ebb-bracelet.png" if accessories_only else "//../assets/fishing/river.png"
bpy.context.preferences.filepaths.save_version=0
bpy.context.preferences.filepaths.file_preview_type="NONE"
if not river_light_only:
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/("accessories.blend" if accessories_only else "fishing.blend")),compress=True)
