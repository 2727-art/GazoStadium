"""Build the town scenery and export unfiltered orthographic pixel sprites.

Run with Blender's --background --factory-startup --python option.
Add '-- --ranch-statues' to export the ranch statues and their separate scene.
Add '-- --campfire' to export the riverside hearth and its animation strip.
Meshes, named collections, materials and sprite cameras are retained in town.blend.
"""

from pathlib import Path
import math
import random
import struct
import sys
import zlib

import bpy
import numpy as np
from mathutils import Vector


ART = Path(__file__).resolve().parent
ASSETS = ART.parent / "assets" / "town"
ASSETS.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = "Hariai Quest | Town miniatures"
scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.color_type = "MATERIAL"
scene.display.shading.light = "STUDIO"
scene.display.shading.show_cavity = True
scene.render.film_transparent = True
scene.view_settings.view_transform = "Standard"

WARM_WOOD = "#94613e"
DEEP_WOOD = "#644332"
GOLD = "#e4ae55"
WALL = "#e6c68c"
ROOF = ["#bc5c42", "#c56947", "#ac5344", "#ce744c", "#ba5947", "#d47b51"]
ROOF_DARK = "#713e38"
STONE = ["#858c79", "#9c9e83", "#a5aa8f", "#797e70", "#a5a48d"]
ROOT = random.Random(84611)
geometry = {}
materials = {}
roofs = {}
collection = None
offset = 0


def rgb(color):
    return tuple(int(color[i:i + 2], 16) / 255.0 for i in (1, 3, 5))


def mat(color):
    if color not in materials:
        value = bpy.data.materials.new("Pigment " + color)
        linear = [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in rgb(color)]
        value.diffuse_color = (*linear, 1)
        materials[color] = value
    return materials[color]


def mesh(name, vertices, faces, colors):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    collection.objects.link(obj)
    obj.location.x = offset
    palette = [colors] if isinstance(colors, str) else list(dict.fromkeys(colors))
    for color in palette:
        data.materials.append(mat(color))
    if not isinstance(colors, str):
        for face, color in zip(data.polygons, colors):
            face.material_index = palette.index(color)
    geometry[collection.name].append((obj, palette))
    return obj


BOX_FACES = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4),
             (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]


def box(name, x, y, z, w, d, h, color, tilt=0, turn=0):
    ca, sa = math.cos(tilt), math.sin(tilt)
    cb, sb = math.cos(turn), math.sin(turn)
    corners = []
    for vz in (-h / 2, h / 2):
        for vx, vy in [(-w/2, -d/2), (w/2, -d/2), (w/2, d/2), (-w/2, d/2)]:
            ry = vy * ca - vz * sa
            corners.append((x + vx*cb - ry*sb, y + vx*sb + ry*cb, z + vy*sa + vz*ca))
    return mesh(name, corners, BOX_FACES, color)


def tiers(name, x, y, rings, color, sides=8, turn=0):
    # rings specify height, x radius, y radius, and optional centre offsets.
    vertices = []
    for level in rings:
        z, rx, ry = level[:3]
        dx, dy = level[3:] if len(level) > 3 else (0, 0)
        for j in range(sides):
            a = math.tau * j / sides + turn
            vertices.append((x + dx + rx*math.cos(a), y + dy + ry*math.sin(a), z))
    faces = [tuple(reversed(range(sides)))]
    for k in range(len(rings) - 1):
        for j in range(sides):
            j2 = (j+1) % sides
            faces.append((k*sides+j, k*sides+j2, (k+1)*sides+j2, (k+1)*sides+j))
    faces.append(tuple(range((len(rings)-1)*sides, len(rings)*sides)))
    return mesh(name, vertices, faces, color)


def cylinder(name, x, y, z, rx, ry, h, color, sides=8):
    return tiers(name, x, y, [(z-h/2, rx, ry), (z+h/2, rx, ry)], color, sides, math.pi/sides)


def plank_face(name, x, y, z, contour, depth, color):
    # Extrude a silhouette drawn left-to-right in the XZ plane.
    count = len(contour)
    verts = [(x+dx, y+dy, z+dz) for dy in (-depth/2, depth/2) for dx, dz in contour]
    faces = [tuple(range(count)), tuple(reversed(range(count, count*2)))]
    faces += [(i, i+count, (i+1) % count+count, (i+1) % count) for i in range(count)]
    return mesh(name, verts, faces, color)


def beam(name, start, end, radius, color, sides=6):
    a, b = Vector(start), Vector(end)
    direction = (b-a).normalized()
    u = direction.cross(Vector((0, 0, 1)))
    if u.length < .001:
        u = direction.cross(Vector((0, 1, 0)))
    u.normalize()
    v = direction.cross(u)
    verts = [p + radius*(math.cos(math.tau*i/sides)*u + math.sin(math.tau*i/sides)*v)
             for p in (a, b) for i in range(sides)]
    faces = [tuple(reversed(range(sides))), tuple(range(sides, sides*2))]
    faces += [(i, (i+1)%sides, sides+(i+1)%sides, sides+i) for i in range(sides)]
    return mesh(name, verts, faces, color)


def shingled_roof(x, y, eave, width, depth, rise, palette, rows=5, cols=9):
    roofs[collection.name] = (x, y, eave, width, depth, rise, cols)
    ridge = eave + rise
    for way in (-1, 1):
        angle = -way * math.atan2(rise, depth/2)
        length = math.hypot(rise, depth/2)
        box("Shadow under the roof", x, y+way*depth/4, (eave+ridge)/2, width+.05, length+.03, .12, ROOF_DARK, angle)
        for row in range(rows):
            # Staggered tile joints terminate cleanly at the bargeboard.
            start = -width/2
            joint = width/cols
            bounds = [start] + [start+(i + (.5 if row%2 else 1))*joint for i in range(cols)
                                if start+(i+(.5 if row%2 else 1))*joint < width/2-.001] + [width/2]
            p = (row+.50)/rows
            for i, (left, right) in enumerate(zip(bounds, bounds[1:])):
                cy = y+way*(1-p)*depth/2
                cz = eave+rise*p+.055
                box("Hand-laid clay tile", x+(left+right)/2, cy, cz,
                    right-left-.014, length/rows+.014, .073, ROOT.choice(palette), angle)
                if (i+2*row)%5 == 1:
                    box("Sunlit clay edge", x+(left+right)/2, cy+way*depth/rows*.15, cz+.043-rise/rows*.29,
                        (right-left)*.73, .033, .026, palette[-1], angle)
    for side in (-1, 1):
        for way in (-1, 1):
            beam("Carved roof verge", (x+side*width/2, y+way*depth/2, eave),
                 (x+side*width/2, y, ridge+.04), .068, GOLD if side<0 else WARM_WOOD)
    ridge_count = max(4, cols-2)
    for i in range(ridge_count):
        box("Ridge cap", x-width/2+(i+.5)*width/ridge_count, y, ridge+.073,
            width/ridge_count-.01, .18, .12, palette[(i+2)%len(palette)])


def door(x, y, h):
    box("Door casing", x, y, h/2, .63, .13, h, DEEP_WOOD)
    for i, c in enumerate(["#9d673b", "#b87d45", "#a16c40", "#a97345"]):
        box("Oak door plank", x+(i-1.5)*.12, y-.081, h*.49, .113, .05, h*.89, c)
    for z in (.18, h*.68):
        box("Forged strap", x, y-.128, z, .45, .047, .054, "#50564e")
    box("Brass door latch", x+.15, y-.153, h*.46, .065, .047, .075, GOLD)
    box("Threshold", x, y-.19, .075, .76, .33, .15, "#b6a78c")


def window(x, y, z, width=.61):
    box("Window frame", x, y, z, width, .12, .52, DEEP_WOOD)
    box("Recessed glass", x, y-.078, z+.013, width-.12, .045, .39, "#4b7778")
    box("Golden reflection", x-.10, y-.106, z+.11, .12, .025, .105, "#e2bc79")
    box("Mullion", x, y-.124, z, .051, .035, .44, "#bd9464")
    box("Crossbar", x, y-.127, z-.02, width-.07, .033, .04, "#cea878")
    box("Stone sill", x, y-.145, z-.273, width+.12, .24, .083, "#ddbb87")
    for side in (-1, 1):
        box("Painted shutter", x+side*(width/2+.085), y-.04, z, .135, .095, .43, "#537f77")


def barrel(x, y, size=1):
    ring = [(v*size, r*size, r*size) for v, r in [(0,.20),(.08,.22),(.25,.24),(.44,.21),(.47,.20)]]
    tiers("Oak barrel", x, y, ring, "#a57147")
    for z in (.10,.38):
        cylinder("Barrel band", x, y, z*size, .235*size, .235*size, .045*size, "#515d59")


def shop():
    box("Sandstone plinth", 0, -.03, .115, 3.48, 2.05, .23, "#a69c82")
    box("Half timber walls", 0, .04, .91, 3.37, 1.91, 1.59, WALL)
    for x in (-1.57,-.49,.43,1.57):
        box("Timber upright", x, -.951, .98, .13, .145, 1.6, WARM_WOOD)
    for z in (.24,1.45):
        box("Lintel beam", 0, -.96, z, 3.37, .14, .13, WARM_WOOD)
    for y in (-.85,.10,.90):
        box("Gable post", 1.69,y,.96,.10,.12,1.54, WARM_WOOD)
    box("Stepped doorstep", -.74, -1.17, .065, .98,.43,.13, "#b9a686")
    door(-.94,-1.00,1.10)
    window(.14,-1.01,.85,.63)
    shingled_roof(0,.04,1.70,3.80,2.42,.93,ROOF)
    # Side chimney, its dark flue visible from the elevated viewpoint.
    box("Chimney base", 1.04,.42,2.50,.54,.49,1.16,"#917e70")
    for j in range(5):
        amount = 2+(j%2)
        for i in range(amount):
            box("Coursed chimney brick", .77+(i+.5)*.55/amount,.155,2.13+.195*j,
                .55/amount-.017,.06,.169,["#b29a82","#aa8f79","#b79a80"][(i+j)%3])
    box("Chimney cornice",1.04,.42,3.10,.64,.59,.13,"#c3a78a")
    box("Flue opening",1.04,.42,3.172,.432,.395,.019,"#454848")
    # A separate working forge makes this building identifiable at map scale.
    furnace = [(0,.45,.37),(.17,.48,.4),(.57,.40,.34),(.78,.32,.29),(.81,.27,.26)]
    tiers("Masonry forge",1.31,-1.06,furnace,"#969489",8)
    plank_face("Forge mouth",1.31,-1.431,.15,[(-.25,0),(.25,0),(.24,.27),(.15,.43),(-.12,.43),(-.24,.28)],.024,"#4c4542")
    for dx, h in [(-.13,.23),(-.04,.34),(.06,.29),(.15,.19)]:
        plank_face("Glowing coals",1.31+dx,-1.452,.17,[(-.074,0),(.071,0),(.041,h*.62),(.012,h),(-.065,h*.38)],.015,
                   "#f7b952" if dx<0 else "#e98445")
    cylinder("Anvil block",-1.70,-1.17,.24,.27,.24,.48,"#95734a")
    plank_face("Blacksmith anvil",-1.72,-1.17,.47,[(-.32,0),(.22,0),(.16,.08),(.11,.20),
               (.36,.23),(.53,.36),(-.37,.36),(-.38,.24),(-.17,.18),(-.16,.07)],.26,"#646e72")
    box("Polished anvil face",-1.77,-1.17,.84,.55,.29,.048,"#a1acaa")
    barrel(1.83,-.45,.85)
    # Hanging shop sign with a heraldic shield.
    box("Sign bracket",-.98,-1.40,1.77, .12,.75,.10,DEEP_WOOD)
    for dx in (-.18,.18):
        box("Sign chain",-.98+dx,-1.70,1.59,.029,.037,.32,"#525650")
    plank_face("Shield sign",-.98,-1.73,1.18,[(-.28,.26),(-.24,-.09),(0,-.25),(.24,-.09),(.28,.26)],.099,DEEP_WOOD)
    plank_face("Sign painted shield",-.98,-1.793,1.18,[(-.218,.201),(-.187,-.055),(0,-.19),(.185,-.055),(.21,.201)],.028,GOLD)
    box("Shield emblem",-.98,-1.818,1.20,.065,.035,.27,"#ac623e")


def cottage():
    box("Cottage footing",0,.05,.135,2.67,1.77,.27,"#a49b7e")
    box("Ochre lime walls",0,.05,.82,2.58,1.67,1.25,"#f0d397")
    for x in (-1.17,-.29,1.17):
        box("Walnut wall beams",x,-.815,.82,.11,.13,1.28,"#987052")
    door(.41,-.83,1.05)
    window(-.75,-.86,.82,.49)
    roof = ["#3e706b","#55897c","#4a7c72","#608d7b","#68957e"]
    shingled_roof(0,.05,1.47,2.93,2.14,.96,roof,5,7)
    box("Stub chimney",.89,.27,2.05,.32,.31,.61,"#a7957a")
    box("Chimney cap",.89,.27,2.36,.41,.39,.08,"#ceb795")
    box("Chimney flue",.89,.27,2.405,.25,.23,.014,"#56594e")
    for x in (-.97,-.73,-.51):
        cylinder("Window box leaves",x,-1.02,.56,.14,.105,.12,"#547d52",6)
        for dx, c in [(-.045,"#e5ac5d"),(.071,"#f6cd7b")]:
            cylinder("Marigold",x+dx,-1.06,.65,.067,.055,.046,c,6)
    box("Window box",-.74,-1.0,.44,.83,.25,.21,"#a7774e")
    barrel(1.28,-.65,.8)


def guild_hall():
    # A teal guild pennant and a brass compass distinguish the hall from the inn.
    box("Stone foundation",0,.05,.15,3.19,2.05,.30,"#a39c85")
    box("Guildhall plaster",0,.06,.99,3.04,1.89,1.63,"#efce98")
    for x in (-1.43,-.48,.48,1.43):
        box("Oak frame",x,-.91,.98,.14,.16,1.62,DEEP_WOOD)
    for z in (.26,1.67):
        box("Facade rail",0,-.93,z,3.06,.17,.13,WARM_WOOD)
    for side in (-1,1):
        beam("Diagonal timber",(side*.54,-.965,.32),(side*1.38,-.965,1.52),.066,WARM_WOOD)
    door(0,-.98,1.26)
    window(-.98,-1.00,.94,.54)
    box("Banner staff",.94,-1.03,1.55,1.00,.12,.08,GOLD)
    pennant=[(-.35,0),(-.35,-.65),(0,-.90),(.35,-.65),(.35,0)]
    plank_face("Guild pennant",.94,-1.10,1.51,pennant,.06,"#255950")
    star=[(0,.25),(.065,.055),(.245,0),(.065,-.055),(0,-.25),(-.065,-.055),(-.245,0),(-.065,.055)]
    plank_face("Compass rose",.94,-1.16,1.14,star,.03,"#eec779")
    box("Entrance stair",0,-1.20,.065,1.07,.44,.13,"#c8b79b")
    roof=["#335951","#44756a","#538579","#41695e","#679081","#81a397"]
    shingled_roof(0,.07,1.82,3.58,2.38,1.04,roof,rows=5,cols=9)
    box("Gable mast",.95,.09,3.12,.080,.08,.86,DEEP_WOOD)
    plank_face("Swallowtail flag",.95,.09,3.50,
               [(0,0),(.81,-.045),(.53,-.22),(.76,-.38),(0,-.34)],.045,"#c4954d")


def item_shop():
    box("Mossy foundation",0,0,.12,3.05,1.85,.24,"#a6a18a")
    box("Cream plaster",0,.05,.88,2.95,1.72,1.38,"#efd8a5")
    for x in (-1.41,-.54,1.40):
        box("Oak upright",x,-.85,.87,.115,.12,1.39,DEEP_WOOD)
    for z in (.26,1.41):
        box("Shop timber",0,-.855,z,2.93,.12,.105,WARM_WOOD)
    door(-.94,-.86,1.18)
    window(.55,-.89,1.00,1.11)
    shingled_roof(0,.03,1.57,3.28,2.20,.89,
                  ["#645565","#746377","#806e80","#776372","#897688"],5,8)
    # A striped canvas canopy and hanging leaf mark the shop from across the plaza.
    for i in range(7):
        x=-.38+(i+.5)*.275
        colour="#daba76" if i%2==0 else "#537e70"
        box("Sloping linen stripe",x,-1.16,1.25,.277,.74,.047,colour,.28)
        plank_face("Scalloped valance",x,-1.515,1.16,
                   [(-.137,.016),(.137,.016),(.137,-.081),(.07,-.135),(-.065,-.135),(-.137,-.08)],.045,colour)
    for x in (-.40,1.58):
        beam("Awning support",(x,-1.46,.05),(x,-1.46,1.20),.043,WARM_WOOD)
    box("Merchant counter",.55,-1.19,.31,1.73,.52,.49,"#966a48")
    for x in (-.20,.18,.57,.96,1.28):
        box("Market stall slat",x,-1.46,.31,.044,.035,.49,"#b98554")
    box("Counter top",.55,-1.2,.59,1.85,.59,.083,"#c09560")
    for x, colour, scale in [(-.19,"#7cba93",1),(.08,"#dfb86b",.74),
                              (.73,"#ac848e",.85),(.99,"#85b8ac",1)]:
        tiers("Stock bottle",x,-1.26,[(.63,.075,.073),(.67,.105,.097),
              (.63+.15*scale,.097,.091),(.63+.19*scale,.049,.046),
              (.63+.25*scale,.046,.046)],colour,8)
        cylinder("Bottle cork",x,-1.26,.64+.25*scale,.047,.047,.04,WARM_WOOD,8)
    box("Hanging bracket",-1.29,-1.05,1.46,.08,.51,.08,DEEP_WOOD)
    plank_face("Herbalist sign",-1.28,-1.32,1.14,
               [(-.21,.23),(.21,.23),(.23,-.12),(0,-.25),(-.23,-.12)],.07,"#775739")
    plank_face("Painted mint leaf",-1.28,-1.375,1.15,
               [(-.13,-.12),(-.14,.02),(-.045,.09),(.14,.13),(.10,-.015),(.02,-.11)],.025,"#a9cf8c")


def herb_bundle():
    # Each asymmetric leaf is folded along a raised midrib.
    for x,y,z,dx,dz,width,colours in [
        (-.03,.08,.35,-.47,.67,.23,("#5e9c6e","#81bd75")),
        (.05,.12,.42,.22,.91,.22,("#79ae65","#b1cc79")),
        (-.08,-.02,.37,-.37,.25,.24,("#50825c","#80b66d")),
        (.01,-.06,.41,.54,.40,.23,("#659a66","#a7c76e")),
        (-.02,-.09,.45,.13,.69,.19,("#72b08a","#b8d993"))]:
        beam("Fresh stem",(x-.14,y,.06),(x+dx*.39,y,z+dz*.37),.031,"#739a5c")
        base=(x,y,z)
        vertices=[base,(x+dx*.43-width,y,z+dz*.47), (x+dx,y+.025,z+dz),
                  (x+dx*.53+width,y,z+dz*.55),(x+dx*.46,y-.115,z+dz*.52)]
        mesh("Folded healing leaf",vertices,[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],
             [colours[0],colours[0],colours[1],colours[1]])
    beam("Cut stems",(-.27,.01,-.03),(-.04,.01,.44),.075,"#8b9653")
    beam("Gold binding",(-.17,.01,.15),(-.11,.01,.26),.106,"#e6b95d")
    plank_face("Binding tails",-.13,-.10,.22,
               [(0,.07),(.23,.07),(.14,-.025),(.27,-.12),(.11,-.145),(-.055,-.025)],.035,"#d09a55")


def return_scroll():
    plank_face("Unrolled vellum",0,0,.65,
               [(-.49,.52),(.46,.52),(.45,.17),(.38,-.15),(.42,-.41),
                (-.45,-.41),(-.46,-.16),(-.50,.16)],.07,"#e7c98f")
    for z, radius in [(1.17,.145),(.22,.116)]:
        beam("Rolled parchment",(-.55,-.035,z),(.51,-.035,z+.045),radius,"#edcf98",12)
        beam("Edge of roll",(.50,-.035,z+.045),(.55,-.035,z+.047),radius*.90,"#ab794c",12)
        beam("Hollow core",(.547,-.035,z+.047),(.56,-.035,z+.047),radius*.44,"#6b5040",12)
    for x, z, width in [(-.21,.96,.32),(.09,.88,.40),(-.17,.81,.25)]:
        box("Ink strokes",x,-.043,z,width,.03,.030,"#aa8358")
    plank_face("Sealing ribbon",.12,-.08,.41,
               [(-.145,.15),(.102,.15),(.18,-.20),(.041,-.14),(-.075,-.26)],.032,"#9c4849")
    plank_face("Red wax seal",.045,-.118,.59,
               [(-.18,.04),(-.105,.16),(.08,.18),(.18,.06),(.156,-.1),(0,-.16),(-.14,-.095)],.048,"#b35b4a")
    plank_face("Home rune",.043,-.151,.60,
               [(-.10,0),(0,.10),(.10,0),(.067,-.025),(.032,.004),(.031,-.077),(-.025,-.077),(-.026,.009),(-.070,-.025)],.02,"#ffe1a1")


def boulder(name,x,y,z,rx,ry,rz,color,seed):
    r = random.Random(seed)
    rings = [(z,rx*.76,ry*.75),(z+rz*.28,rx,ry),(z+rz*.70,rx*.94,ry*.90),
             (z+rz,rx*.56,ry*.54)]
    verts = []
    n = 7
    for k,(h,w,d) in enumerate(rings):
        for j in range(n):
            a = math.tau*j/n + .09 + .042*k
            noise = r.uniform(.87,1.12)
            verts.append((x+w*math.cos(a)*noise, y+d*math.sin(a)*noise,
                          h+r.uniform(-.048,.048)*rz if k else h))
    faces=[tuple(reversed(range(n)))]
    for k in range(3):
        for j in range(n):
            nxt=(j+1)%n
            faces.extend([(k*n+j,k*n+nxt,(k+1)*n+nxt),(k*n+j,(k+1)*n+nxt,(k+1)*n+j)])
    faces.append(tuple(range(3*n,4*n)))
    return mesh(name,verts,faces,color)


def grotto():
    arch = [(-1.48,0),(1.50,0),(1.43,1.12),(.98,1.91),(.27,2.15),(-.52,2.02),(-1.26,1.42)]
    plank_face("Deep cave recess",0,.28,0,arch,.35,"#292e36")
    throat = [(-.91,0),(.91,0),(.83,.63),(.53,1.02),(.04,1.15),(-.55,1.01),(-.83,.60)]
    plank_face("Passage into the hillside",0,.082,0,throat,.09,"#202932")
    tones=["#6c807e","#85968b","#89958a","#75847f","#95a297","#637876"]
    moss=["#748d59","#829959","#69905c","#90a562"]
    # Stacked, irregular courses leave a clear open mouth at ground level.
    stones=[(-1.36,-.22,0,.55,.52,.69),(1.39,-.25,0,.56,.54,.67),
            (-1.21,-.16,.49,.54,.53,.71),(1.23,-.15,.48,.52,.49,.66),
            (-1.03,-.095,.96,.51,.49,.62),(1.01,-.09,.94,.54,.53,.64),
            (-.66,-.03,1.33,.54,.51,.62),(.62,-.01,1.32,.56,.53,.62),
            (-.01,-.065,1.49,.53,.54,.67),
            (-1.69,.31,0,.57,.65,.59),(1.71,.29,0,.57,.64,.68),
            (-1.42,.38,.49,.58,.72,.72),(1.40,.40,.54,.63,.62,.78),
            (-1.13,.48,1.04,.68,.71,.67),(1.0,.57,1.09,.75,.75,.69),
            (-.55,.55,1.49,.78,.71,.58),(.35,.55,1.55,.79,.74,.57),
            (-1.76,-.53,0,.27,.31,.28),(1.75,-.57,.01,.33,.29,.28)]
    for i,(x,y,z,w,d,h) in enumerate(stones):
        boulder("Fractured greenstone",x,y,z,w,d,h,tones[i%len(tones)],255+i)
        if i in (2,4,5,7,8,10,12,13,14,15,16):
            boulder("Velvet moss",x-.056,y+.015,z+h-.052,w*.62,d*.66,.115,moss[i%4],754+i)
    for side in (-1,1):
        x=side*.92
        y=-.54
        box("Wayfinder post",x,y,.38,.10,.105,.76,"#88694c")
        box("Lantern foot",x,y,.75,.22,.20,.075,"#705d45")
        box("Cave lantern",x,y,.88,.15,.15,.22,"#f3c16b")
        tiers("Lantern hood",x,y,[(.98,.15,.14),(1.08,.055,.05)],"#6e7667",4,math.pi/4)
    for i,(x,y) in enumerate([(-1.63,-.49),(1.47,-.55),(-1.37,-.52),(-.43,.60),(.79,.59)]):
        z=0 if i<3 else 1.99
        for j in range(3):
            beam("Tuft of grass",(x+.042*j,y,z),(x-.10+.115*j,y+.012,z+.17+.06*(j%2)),.034,moss[(i+j)%4],3)


def tree():
    tiers("Twisting trunk",0,0,[(0,.31,.25),(.13,.25,.21),(.29,.16,.14),(.85,.14,.12),(1.28,.11,.09,.05,0)],
          "#8c7154",7)
    for j in range(5):
        a=math.tau*j/5
        beam("Flared root",(math.cos(a)*.32,math.sin(a)*.26,.041),(0,0,.31),.064,"#806849",5)
    for s in (-1,1):
        beam("Bough",(0,0,.55),(s*.40,.013,.99),.075,"#8c7154",6)
    clusters=[(0,.08,.98,.82,.65,.91,"#45715d"),(-.45,-.04,1.07,.59,.52,.65,"#508463"),
              (.45,-.02,1.10,.59,.51,.63,"#477b61"),(-.49,.24,1.52,.51,.52,.58,"#619269"),
              (.41,.18,1.59,.54,.54,.53,"#5c9168"),(-.14,-.23,1.40,.68,.54,.70,"#5b9266"),
              (-.03,.06,1.85,.56,.45,.53,"#74a174")]
    for i,(x,y,z,w,d,h,c) in enumerate(clusters):
        boulder("Scalloped leaf canopy",x,y,z,w,d,h,c,6002+i)
    for i,(x,y,z) in enumerate([(-.48,-.42,1.65),(-.24,-.47,1.87),(.42,-.28,1.74),(-.2,-.22,2.24),(.11,-.36,2.07)]):
        for j in range(2):
            boulder("Leaf light",x+j*.10,y,z+j*.03,.069,.044,.044,"#8ab17a",200+i+j)


def fountain():
    cylinder("Flagstone octagon",0,0,.08,.92,.82,.16,"#999d8e")
    cylinder("Fountain footing",0,0,.18,.86,.77,.18,"#8c978c")
    cylinder("Basin water",0,0,.33,.72,.62,.08,"#64aca4",12)
    n=12
    for i in range(n):
        a=math.tau*i/n
        a2=math.tau*(i+1)/n
        x,y=.81*math.cos(a),.71*math.sin(a)
        xx,yy=.81*math.cos(a2),.71*math.sin(a2)
        box("Carved basin rim",(x+xx)/2,(y+yy)/2,.32, math.hypot(xx-x,yy-y)*1.04,.17,.17,
            ["#c6c6a9","#b1b79e","#bfc3aa"][i%3],turn=math.atan2(yy-y,xx-x))
    tiers("Fountain pedestal",0,0,[(.33,.22,.20),(.43,.255,.235),(.52,.16,.15),(.71,.14,.13),
          (.75,.18,.16)],"#a9b8a8")
    tiers("Upper scalloped bowl",0,0,[(.74,.19,.17),(.79,.27,.24),(.88,.38,.34),(.91,.37,.33)],"#c1c6af",10)
    cylinder("Top pool",0,0,.923,.31,.273,.035,"#6dbdb5",10)
    tiers("Aqua spout",0,0,[(.91,.11,.09),(1.07,.052,.055),(1.23,.059,.06),(1.30,.028,.031)],
          "#96d5cd",7)
    for i in range(3):
        a=math.pi*(.98+i*.50)
        x,y=.32*math.cos(a),.27*math.sin(a)
        beam("Falling water",(x,y,.91),(x*1.23,y*1.20,.41),.025,"#a5dad1",5)
    for x,y,w in [(-.43,-.22,.18),(.31,-.39,.16),(.48,.08,.13),(-.38,.32,.14)]:
        box("Water glint",x,y,.378,w,.033,.015,"#b4d9c6")


def pine(snow=False):
    tiers("Pine trunk",0,0,[(0,.125,.105),(.23,.095,.087),(.83,.079,.074),(1.86,.052,.052)],
          "#82694d",7)
    # A jagged lip and a brighter second band define each staggered whorl.
    for index,(z,radius,height,dx,dy,shadow,needle) in enumerate([
            (.45,.75,.95,-.025,.02,"#30564f","#476e5b"),
            (.82,.67,.97,.041,-.02,"#345d52","#4c795e"),
            (1.18,.50,.92,-.035,.01,"#396451","#558263"),
            (1.55,.38,.86,.025,0,"#406c57","#608b67")]):
        n=12
        points=[]
        phase=.20+index*.32
        for j in range(n):
            a=math.tau*j/n+phase
            magnitude=radius*(1 if j%2==0 else .82)
            points.append((dx+magnitude*math.cos(a),dy+magnitude*.89*math.sin(a),z+(.02 if j%2==0 else .17)))
        for j in range(n):
            a=math.tau*j/n+phase
            magnitude=radius*(.76 if j%2==0 else .69)
            points.append((dx+magnitude*math.cos(a),dy+magnitude*.89*math.sin(a),z+height*.34+.03*(j%2)))
        points.append((dx-.026,dy+.008,z+height))
        faces=[tuple(reversed(range(n)))]
        colors=[shadow]
        for j in range(n):
            nxt=(j+1)%n
            faces += [(j,nxt,n+nxt,n+j),(n+j,n+nxt,n*2)]
            colors += [shadow if (j+index)%3 else needle,needle]
        mesh("Faceted evergreen tier",points,faces,colors)
        if snow:
            # Snow sits on the sloped tops of the whorls; the pointed dark
            # needles still project from beneath the scalloped lip.
            lip, shoulder = [], []
            for j in range(n):
                a = math.tau*j/n+phase
                sag = (j*7 + index*3) % 5 / 5
                r = radius*((.91-.08*sag) if j%2==0 else (.70-.10*sag))
                lip.append((dx+r*math.cos(a), dy+r*.89*math.sin(a),
                            z+height*(.18+.10*sag+.10*(j%2))))
                r = radius*(.72 if j%2==0 else .61)
                shoulder.append((dx+r*math.cos(a), dy+r*.89*math.sin(a), z+height*.59))
            cap_colors = ["#889faf"]
            for j in range(n):
                cap_colors.extend(("#ccdde1" if (j+index)%4 else "#b7ced6", "#e9f1ed"))
            mesh("Shelf of snow", lip+shoulder+[(dx-.026,dy+.008,z+height+.035)],
                 faces, cap_colors)


def spreading_boughs(snow=False):
    bark = "#886d70" if snow else "#855c5b"
    tiers("Old spreading trunk",0,0,[(0,.26,.19),(.10,.21,.17),
          (.37,.12,.12,-.040,0),(.68,.105,.10,.045,0),(1.02,.07,.07,-.02,.01)],
          bark,8)
    for i in range(5):
        a = i*math.tau/5
        beam("Root flare",(0,0,.19),(math.cos(a)*.26,math.sin(a)*.18,.025),
             .05,bark,5)
    limbs = [
        [(0,0,.65),(-.26,-.05,1.05),(-.60,-.08,1.26),(-.78,-.04,1.53),(-.94,0,1.65)],
        [(-.33,-.05,1.10),(-.35,.12,1.40),(-.58,.16,1.65),(-.55,.18,1.92)],
        [(0,0,.71),(.17,-.14,.99),(.47,-.20,1.14),(.72,-.21,1.42),(.89,-.16,1.53)],
        [(.45,-.20,1.14),(.48,-.09,1.49),(.66,.03,1.73),(.79,.07,1.83)],
        [(-.01,.01,.96),(.08,.14,1.39),(-.08,.18,1.70),(-.18,.17,2.03),(-.31,.17,2.16)],
        [(.06,.13,1.38),(.31,.25,1.66),(.37,.28,1.99),(.48,.26,2.10)],
        [(-.05,.17,1.68),(.03,.16,1.92),(.02,.19,2.20)],
    ]
    for k, limb in enumerate(limbs):
        base = .091 if k in (0,2,4) else .051
        for j, (start, end) in enumerate(zip(limb, limb[1:])):
            r = base*(1-.72*j/(len(limb)-2))
            beam("Tapered bough",start,end,r,bark,6)
            if not snow:
                continue
            # Branches hold snow where they lean outward; the underside and
            # the last narrow length of reddish twig remain visible.
            if abs(end[0]-start[0]) > .11:
                a,b = Vector(start),Vector(end)
                p,q = a.lerp(b,.08),a.lerp(b,.87)
                dz = Vector((0,-.004,r*.68))
                beam("Snow tracing branch",p+dz,q+dz,max(.022,r*.65),"#d3e5e9",6)
            if j == len(limb)-3:
                x,y,z = end
                side = -1 if x<0 else 1
                beam("Terminal fork",end,(x-side*.10,y-.02,z+.15),.024,bark,5)
                boulder("Snow at fork",x,y,z+.024,.10,.062,.065,"#eff3ee",83+k)
    if snow:
        for i,(x,y,z,rx) in enumerate([(-.68,-.08,1.36,.15),(.60,-.20,1.29,.13),
                                       (.28,.24,1.66,.10),(-.45,.15,1.57,.11),
                                       (-.12,.17,1.83,.09),(-.21,.04,.02,.18)]):
            boulder("Pocket of settled snow",x,y,z+.035,rx*1.22,rx*.76,.089,"#e1e9e7",176+i)


def blossom(x,y,z,size):
    # Five petals open toward the evening sky above the canopy's front edge.
    verts = [(x,y,z)]
    for j in range(10):
        a = math.tau*j/10
        r = size*(1 if j%2==0 else .52)
        verts.append((x+r*math.cos(a),y+r*.53*math.sin(a),z+r*.81*math.sin(a)))
    mesh("Cherry flower", verts, [(0,j+1,(j+1)%10+1) for j in range(10)],
         ["#ffe7dd" if j%4<2 else "#f9c7cd" for j in range(10)])


def seasonal_crown(kind):
    spreading_boughs()
    tones = {
        "cherry": ("#9e677b","#cd899b","#d899a9","#e9aab6","#f4c2c9","#f7d2d3"),
        "maple":  ("#803c42","#a84644","#bd4d45","#d26044","#e17a4d","#e98a52"),
        "gold":   ("#8b5e38","#b97b3b","#d59a42","#dfac51","#edbf66","#eed087"),
    }[kind]
    # Low stepped fans leave small windows between the sprays and reveal the
    # forked trunk. The paler upper fans face the same key light as the roofs.
    fans = [
        (.00,.24,1.36,.64,.44,.44,0),(-.58,.11,1.29,.48,.38,.39,1),
        (.64,.02,1.31,.46,.37,.37,1),(-.37,.28,1.65,.51,.36,.41,2),
        (.45,.23,1.64,.47,.33,.38,3),(-.16,.21,1.94,.44,.34,.37,4),
        (.21,.13,1.92,.33,.30,.34,5),(-.74,-.12,1.52,.36,.32,.27,3),
        (.68,-.19,1.50,.38,.30,.30,2),(-.13,-.17,1.47,.43,.35,.41,2),
        (.32,-.23,1.44,.35,.32,.31,1),(-.30,-.17,1.74,.42,.33,.34,4),
        (.23,-.10,1.75,.40,.32,.33,3),(-.06,-.04,2.09,.30,.25,.25,5),
    ]
    for i,(x,y,z,w,d,h,tone) in enumerate(fans):
        if kind=="gold":
            x,w = x*.86,w*.84
        if kind=="cherry":
            h *= 1.15
        boulder("Scalloped spray",x,y,z,w,d,h,tones[tone],852+i)
        # Small clusters of two light leaves break up the broad lit planes.
        for j in range(2):
            px,py,pz = x-w*(.25-j*.27),y-d*.80,z+h*(.73+j*.10)
            if kind=="cherry":
                blossom(px,py,pz,.087 if not j else .056)
            else:
                boulder("Leaf tips",px,py,pz,.060,.040,.047,
                        tones[min(5,tone+2)],901+i*2+j)


def handcart():
    # Rails end in a pair of long handles on the side away from the barrels.
    for y in (-.25,.25):
        beam("Oak handle and frame",(-1.21,y,.32),(.73,y,.53),.055,DEEP_WOOD,6)
        beam("Polished handle grip",(-1.22,y,.32),(-.96,y,.351),.068,WARM_WOOD,6)
    for i in range(6):
        x=-.43+i*.21
        box("Cart bed planks",x,0,.52,.199,.75,.10,"#ac7d52" if i%2 else "#bf915d")
    for y in (-.39,.39):
        for i in range(2):
            box("Cart sideboards",.083,y,.64+i*.13,1.29,.067,.105,"#b5804e" if i else "#966a48")
        for x in (-.55,.69):
            box("Corner bracket",x,y,.71,.068,.084,.39,"#76604a")
    box("Tailboard",.715,0,.70,.082,.81,.28,"#b17e52")
    beam("Iron axle",(.07,-.54,.34),(.07,.54,.34),.061,"#626865",7)
    for y in (-.49,.49):
        # Hollow wheel extruded along the axle, so barrel and frame show through the spokes.
        n=12
        verts=[]
        for radius,side in [(.34,-.041),(.34,.041),(.262,.041),(.262,-.041)]:
            for j in range(n):
                a=math.tau*j/n
                verts.append((.07+radius*math.cos(a),y+side,.35+radius*math.sin(a)))
        faces=[]
        colors=[]
        for band in range(4):
            for j in range(n):
                nxt=(j+1)%n
                faces.append((band*n+j,band*n+nxt,((band+1)%4)*n+nxt,((band+1)%4)*n+j))
                colors.append("#69716c" if band==0 else "#a27850")
        mesh("Iron-bound wheel",verts,faces,colors)
        for j in range(4):
            a=math.pi*j/4
            beam("Wooden spoke",(.07-.275*math.cos(a),y,.35-.275*math.sin(a)),
                 (.07+.275*math.cos(a),y,.35+.275*math.sin(a)),.024,"#bf9760",4)
        beam("Wheel hub",(.07,y-.078,.35),(.07,y+.078,.35),.076,"#7e6e53",8)
    for i,(x,y,s) in enumerate([(-.25,.11,1.13),(.30,.12,1.24),(.49,-.22,.77)]):
        rings=[(.58+z*s,r*s,r*s) for z,r in [(0,.183),(.10,.21),(.32,.225),(.52,.19)]]
        tiers("Banded cargo barrel",x,y,rings,"#a77749" if i%2 else "#be8953",10)
        for z,r in [(.10,.215),(.44,.206)]:
            cylinder("Cargo barrel hoop",x,y,.58+z*s,r*s,r*s,.04*s,"#64716a",10)
        cylinder("Barrel lid",x,y,.589+.52*s,.165*s,.165*s,.021,"#d0a36b",10)
        box("Lid seam",x,y,.607+.52*s,.24*s,.019,.009,"#a47d52")


def ranch_gate():
    # Leave an open lane between the posts. The white rails and hay mark the pasture.
    for side in (-1, 1):
        x = side * .78
        box("Hewn oak gatepost", x, 0, .89, .22, .26, 1.78, WARM_WOOD)
        box("Stone post footing", x, 0, .14, .32, .36, .28, "#949783")
        box("Post collar", x, 0, .33, .24, .28, .09, DEEP_WOOD)
        beam("Lintel brace", (x, 0, 1.38), (x-side*.32, 0, 1.75), .073, "#b98a55")
        for z in (.35, .64):
            box("Whitewash fence rail", side*1.30, .02, z, 1.06, .12, .12, "#e6d8ab")
        box("Fence end post", side*1.79, .02, .435, .14, .17, .87, "#e9ddbd")
        tiers("Pointed fence cap", side*1.79, .02, [(.87,.11,.13),(.99,.02,.025)], "#d7c59a", 4, math.pi/4)
    box("Gate lintel", 0, 0, 1.78, 1.97, .30, .22, DEEP_WOOD)
    shingled_roof(0, 0, 1.88, 2.21, .82, .31, ROOF, rows=3, cols=7)
    plank_face("Painted stable sign", 0, -.23, 1.65,
               [(-.37,.16),(.37,.16),(.37,-.12),(0,-.32),(-.37,-.12)], .11, "#48746a")
    shoe = [(-.16,.12),(-.18,-.025),(-.10,-.155),(0,-.19),(.10,-.155),(.18,-.025),(.16,.12)]
    for (x1,z1),(x2,z2) in zip(shoe,shoe[1:]):
        beam("Brass horseshoe", (x1,-.31,1.60+z1), (x2,-.31,1.60+z2), .041, "#f9d57b")
    for x,y,z in [(-1.42,-.22,.14),(-1.14,-.25,.12),(-1.34,-.19,.36)]:
        box("Baled straw", x,y,z,.49,.34,.23, "#d9ad53")
        for dx in (-.135,.135):
            box("Bale twine", x+dx,y,z,.028,.35,.24,"#946744")


def save_png(path, pixels):
    height, width = pixels.shape[:2]
    def chunk(tag, payload):
        return struct.pack(">I",len(payload))+tag+payload+struct.pack(">I",zlib.crc32(tag+payload))
    raw = b"".join(b"\x00"+row.tobytes() for row in pixels)
    path.write_bytes(b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",width,height,8,6,0,0,0))
                     +chunk(b"IDAT",zlib.compress(raw,9))+chunk(b"IEND",b""))


def roof_snow(x, y, eave, width, depth, rise, cols):
    # Wind has scoured the eaves and drawn fingers of snow down the warmer tiles.
    sections = cols*2
    wind = random.Random(round(width*1300))
    for side in (-1, 1):
        verts, faces, colors = [], [], []
        drift_center = wind.uniform(.22,.78)
        for i in range(sections+1):
            t = i/sections
            xx = x+width*(t-.5)*.994
            drift = .27*math.exp(-((t-drift_center)/.25)**2)
            edge = .49 + drift + .12*math.sin(i*.83+side) + wind.uniform(-.064,.064)
            for distance, lift in [(0,.160),(.22,.168),(edge-.07,.148),(edge,.122),(edge,.096)]:
                verts.append((xx,y+side*depth*.5*distance,eave+rise*(1-distance)+lift))
        for i in range(sections):
            for row in range(4):
                j = i*5+row
                faces.append((j,j+1,j+6,j+5))
                colors.append(["#e0e8e7","#dce7e6","#c8dbe0","#9db4bf"][row])
        mesh("Wind-shaped snow blanket",verts,faces,colors)
        angle = -side*math.atan2(rise,depth/2)
        for i in range(cols):
            distance = wind.uniform(.21,.39) if i%3 else wind.uniform(.77,.85)
            lift = .166 if i%3 else .118
            box("Wind ripple" if i%3 else "Isolated tile snow", x+width*((i+.45)/cols-.5),
                y+side*depth*.5*distance, eave+rise*(1-distance)+lift, width/cols*wind.uniform(.4,.82),
                depth*wind.uniform(.023,.039), .022, "#e9eeeb" if i%3 else "#d4e1e1", angle)
    # Keep the last tiles of the clay ridge visible on each side.
    box("Soft ridge crest",x-width*.015,y,eave+rise+.170,width*.90,.10,.052,"#e6ebe7")


def export_pixel_camera(name, width, height, destination, frame_count=None, write_sprite=True):
    # Sample the real Blender meshes at pixel centres with a one-pixel ink contour.
    # Unfiltered samples and a fixed warm key light keep each tiny sprite readable.
    direction=np.array([.20,-1,.87])
    direction/=np.linalg.norm(direction)
    right=np.cross([0,0,1],direction)
    right/=np.linalg.norm(right)
    up=np.cross(direction,right)
    light=np.array([-.47,-.55,.83])
    light/=np.linalg.norm(light)
    all_mesh=[]
    for obj, palette in geometry[collection.name]:
        data=obj.data
        data.calc_loop_triangles()
        coords=np.array([list(v.co) for v in data.vertices])
        projected=np.stack([coords@right,coords@up,coords@direction],axis=1)
        all_mesh.append((data,projected,palette))
    # A snow topping must not shift the original building, doorway or sign.
    points=np.concatenate([v for _,v,_ in all_mesh[:frame_count]])
    low,high=points.min(axis=0),points.max(axis=0)
    scale=min((width-4)/(high[0]-low[0]),(height-4)/(high[1]-low[1]))
    cx=(high[0]+low[0])/2
    cy=low[1]+(height/2-2)/scale
    target=Vector(tuple(cx*right+cy*up+np.array([offset,0,0])))
    camera_data=bpy.data.cameras.new(name)
    camera=bpy.data.objects.new(name+" | sprite camera",camera_data)
    collection.objects.link(camera)
    camera.location=target+Vector(direction)*12
    camera.rotation_euler=(target-camera.location).to_track_quat("-Z","Y").to_euler()
    camera_data.type="ORTHO"
    camera_data.ortho_scale=max(width,height)/scale
    if name in {"smithy", "statue-dual", "campfire"}:
        scene.camera=camera
    depth=np.full((height,width),-np.inf)
    pixels=np.zeros((height,width,4),dtype=np.uint8)
    for data,coords,palette in all_mesh:
        coords[:,0]=(coords[:,0]-cx)*scale+width/2
        coords[:,1]=height/2-(coords[:,1]-cy)*scale
        for tri in data.loop_triangles:
            a,b,c=coords[list(tri.vertices)]
            x0=max(0,int(math.floor(min(a[0],b[0],c[0]))))
            x1=min(width,int(math.ceil(max(a[0],b[0],c[0]))))
            y0=max(0,int(math.floor(min(a[1],b[1],c[1]))))
            y1=min(height,int(math.ceil(max(a[1],b[1],c[1]))))
            if x1<=x0 or y1<=y0:
                continue
            dx1,dy1=b[:2]-a[:2]
            dx2,dy2=c[:2]-a[:2]
            den=dx1*dy2-dx2*dy1
            if abs(den)<.0001:
                continue
            yy,xx=np.mgrid[y0:y1,x0:x1]
            xx=xx+.5-a[0]
            yy=yy+.5-a[1]
            u=(xx*dy2-yy*dx2)/den
            v=(yy*dx1-xx*dy1)/den
            z=a[2]+u*(b[2]-a[2])+v*(c[2]-a[2])
            region=depth[y0:y1,x0:x1]
            mask=(u>=-.000001)&(v>=-.000001)&(u+v<=1.000001)&(z>=region)
            if not mask.any():
                continue
            face=data.polygons[tri.polygon_index]
            normal=np.array(list(face.normal))
            if normal@direction < 0:
                normal=-normal
            shading=round((.75+.29*max(0,normal@light)+.035*normal[2])*22)/22
            color=np.array(rgb(palette[face.material_index]))*255
            color=np.clip(color*shading + (1-min(shading,1))*np.array([0,8,22]),0,255).astype(np.uint8)
            pixels[y0:y1,x0:x1,:3][mask]=color
            pixels[y0:y1,x0:x1,3][mask]=255
            region[mask]=z[mask]
    # A contour follows deep overlaps, so the eaves and cave stones read clearly.
    valid=np.isfinite(depth)
    padded=np.pad(depth,1,constant_values=-np.inf)
    occupied=np.pad(valid,1)
    contour=np.zeros_like(valid)
    for dy,dx in [(1,0),(-1,0),(0,1),(0,-1)]:
        other=padded[1+dy:1+dy+height,1+dx:1+dx+width]
        other_filled=occupied[1+dy:1+dy+height,1+dx:1+dx+width]
        contour |= valid & (~other_filled | (other<depth-12/scale))
    pixels[contour,:3]=(pixels[contour,:3]*.67+np.array([3,5,8])).astype(np.uint8)
    destination.mkdir(parents=True, exist_ok=True)
    if write_sprite:
        save_png(destination/(name+".png"),pixels)
    print("Sprite:",name,width,height,flush=True)
    return pixels


def manager_statue(title):
    """Cast a cloaked effigy, its trophy and a stepped granite pedestal."""
    bronze, hair, dark = "#ae7950", "#79543c", "#5b5242"
    patina, velvet, gold = "#578475", "#647764", "#dda95e"
    double = title == "dual"
    plinth_width = 1.85 if double else 1.53
    for name, z, width, depth, height, color in [
        ("Footing", .07, plinth_width, 1.02, .14, "#61635b"),
        ("Lower bevel", .17, plinth_width-.09, .94, .07, "#a3a394"),
        ("Granite die", .34, plinth_width-.25, .80, .29, "#7c8278"),
        ("Bronze cornice", .52, plinth_width-.07, .96, .08, gold if double else bronze),
        ("Top course", .59, plinth_width-.15, .87, .07, "#a6a693")
    ]:
        box(name, 0, 0, z, width, depth, height, color)
    box("Inset tablet", 0, -.411, .34, .83, .034, .19, dark)
    for x in [-.34, .34]:
        box("Plate rivet", x, -.432, .34, .04, .022, .045, gold)
    for side in [-1, 1]:
        box("Boot", side*.15, -.10, .70, .19, .34, .16, hair)
    tiers("Coat, cast folds", 0, .03, [(.77,.36,.23),(.86,.34,.22),(1.20,.25,.19),
          (1.43,.35,.22),(1.52,.25,.18)], velvet, 8, .16)
    for side in [-1, 1]:
        beam("Cloak seam", (side*.19,-.13,1.42),(side*.24,-.15,.83),.031,bronze)
    plank_face("Mantle", 0, -.15, 1.46, [(-.34,.01),(-.17,.09),(.26,.07),(.37,-.03),
               (.15,-.17),(.01,-.34),(-.12,-.16)], .065, bronze)
    cylinder("Turned neck", 0, 0, 1.57, .12, .11, .23, dark)
    tiers("Chiselled face",0,-.015,[(1.55,.11,.12),(1.64,.21,.18),
          (1.86,.23,.19),(1.96,.15,.13)], bronze, 8,.16)
    tiers("Parted hair",0,.04,[(1.77,.22,.18),(1.91,.25,.205),(2,.14,.135)],hair,8,.16)
    plank_face("Swept forelock",0,-.189,1.84,[(-.21,.015),(-.13,.115),(.09,.10),
               (.18,.04),(.05,.06),(-.09,-.035)],.042,hair)
    box("Nose",.012,-.206,1.72,.076,.078,.083,bronze)
    for x in [-.10,.11]:
        box("Brows",x,-.194,1.785,.079,.034,.035,dark)
    beam("Collar piping",(-.18,-.208,1.48),(-.015,-.234,1.30),.021,gold)
    box("Buckle",-.013,-.229,1.24,.117,.035,.094,gold)
    if title != "harvest":
        beam("Raised arm",(-.26,0,1.42),(-.44,-.075,1.27),.109,patina)
        beam("Gloved fist",(-.44,-.075,1.27),(-.53,-.14,1.51),.083,bronze)
        beam("Standard",(-.52,-.14,.73),(-.52,-.14,2.23),.035,gold)
        plank_face("Cast pennant",-.52,-.14,2.12,[(-.02,.025),(-.46,.15),(-.38,-.02),
                   (-.49,-.17),(-.20,-.17),(0,-.25)],.055,patina)
        plank_face("Emblem",-.78,-.177,2.085,[(0,.079),(.063,-.008),(0,-.070),(-.06,.004)],.024,gold)
    else:
        beam("Reaching sleeve",(-.27,0,1.42),(-.38,-.17,1.23),.105,patina)
        beam("Supporting hand",(-.38,-.17,1.23),(-.19,-.28,1.16),.079,bronze)
    if title != "challenge":
        beam("Crook of elbow",(.28,0,1.42),(.44,-.11,1.19),.12,patina)
        beam("Gathering hand",(.44,-.11,1.19),(.32,-.28,1.29),.079,bronze)
        tiers("Reed basket",.38,-.18,[(1.13,.13,.11),(1.31,.25,.16),
              (1.35,.25,.17)],hair,8)
        cylinder("Basket lip",.38,-.18,1.34,.25,.17,.046,bronze)
        for stalk in range(3):
            x=.40+.135*stalk
            top=1.84-.055*abs(stalk-1)
            beam("Wheat stem",(.36,-.19,1.33),(x,-.18,top),.023,bronze)
            for i in range(3):
                z=top-i*.076
                beam("Wheat grain",(x,-.19,z-.1),(x+.060,-.19,z+.007),.036,gold)
                beam("Wheat grain",(x,-.19,z-.1),(x-.042,-.20,z-.005),.031,gold)
    else:
        beam("Folded sleeve",(.27,0,1.42),(.40,-.06,1.22),.117,patina)
        beam("Hand upon chest",(.40,-.06,1.22),(.15,-.22,1.39),.083,bronze)
    if double:
        cylinder("Crown circlet",0,0,1.929,.26,.22,.087,gold)
        for i in range(7):
            angle=math.tau*i/7
            x,y=.22*math.cos(angle),.18*math.sin(angle)
            tiers("Crown fleur",x,y,[(1.95,.064,.056),(2.09,.074,.063),(2.19,.011,.012)],gold,5)
        for side in [-1,1]:
            for i in range(4):
                x=side*(.45+.080*i)
                z=.65+.055*i
                beam("Laurel branch",(x,.05,z),(x+side*.095,.03,z+.11),.030,patina)
                beam("Laurel leaf",(x,.05,z),(x+side*.024,.02,z+.13),.046,gold)


def campfire(frame):
    """Fire ring, cross-laid logs and a river fish roasting on a forked spit."""
    cylinder("Bed of ash",0,0,.05,.92,.68,.11,"#514440",12)
    stone_colors = ["#87877b", "#a79981", "#9b8b78", "#857b72"]
    for i in range(11):
        a = math.tau*i/11
        boulder("River stone",.94*math.cos(a),.72*math.sin(a),.015,
                .24,.19,.24+.04*(i%3),stone_colors[i%4],46+i)
    for i,(start,end) in enumerate([
        ((-.69,-.37,.22),(.38,.47,.25)),((.67,-.42,.24),(-.39,.47,.30)),
        ((-.47,-.52,.32),(.51,.32,.36))]):
        beam("Charred bark",start,end,.152,"#694331",8)
        cap = Vector(start).lerp(Vector(end),-.038)
        beam("Cut end",cap,start,.119,"#cb9558",8)
        beam("Heartwood",cap,Vector(cap).lerp(Vector(start),-.16),.054,"#97613f",7)
    for x,y in [(-.40,-.16),(.12,-.29),(.33,.07),(-.20,.14)]:
        cylinder("Live coals",x,y,.26,.14,.10,.075,"#f28443",7)
    # The fork on either end supports the spit above the fire.
    for side in (-1,1):
        x,y=side*.83,.22
        beam("Greenwood uprights",(x,0,.08),(x+.03,y,1.31),.044,"#88633f")
        beam("Fork of branch",(x+.015,y-.04,1.08),(x-.11,y+.03,1.32),.034,"#be9861")
    beam("Willow spit",(-1.07,.22,1.22),(1.08,.22,1.25),.032,"#d5ae73")
    # Profile of a whole fish, including its forked tail, dorsal fin and eye.
    fish=[(-.48,.04),(-.29,.11),(-.11,.13),(-.04,.20),(.04,.12),(.23,.07),
          (.40,.20),(.36,.04),(.44,-.08),(.22,-.04),(.08,-.12),(-.19,-.13),(-.41,-.06)]
    plank_face("Roasting river trout",.13,.18,1.24,fish,.10,"#dcac6a")
    for x in (-.03,.11):
        beam("Grill mark",(x,.122,1.32),(x+.053,.118,1.20),.018,"#94623e",5)
    box("Trout eye",-.19,.118,1.27,.055,.03,.047,"#554336")
    # All four poses share a fixed camera anchored to the hearth and spit.
    fixed_meshes=len(geometry[collection.name])
    for i,(x,y,r,height) in enumerate([(-.34,.02,.23,.67),(.14,.08,.32,1.04),(.33,-.03,.20,.58)]):
        angle=math.tau*(i/3+frame/4)
        h=height+.14*math.cos(angle)
        sway=.12*math.sin(angle)
        tiers("Amber flame",x,y,[(.29,r*.68,r*.44),(.45,r,r*.62),(.51+h*.34,r*.69,r*.46,-sway,0),
              (.41+h*.71,r*.35,r*.27,sway*.75,0),(.32+h,.012,.012,sway-.09,0)],"#ff833b",7)
        tiers("Hot yellow core",x-.02,y-r*.40,[(.32,r*.57,r*.28),(.45,r*.62,r*.35),
              (.51+h*.16,r*.34,r*.25,-sway*.32,0),(.49+h*.46,.012,.012,sway*.60,0)],"#ffdb70",6)
    return fixed_meshes


statues_only = "--ranch-statues" in sys.argv
campfire_only = "--campfire" in sys.argv
models = [
        ("smithy",125,105,shop),("cottage",95,82,cottage),("gate",110,88,grotto),
        ("tree",49,64,tree),("fountain",57,52,fountain),
        ("pine",49,64,pine),("cart",43,40,handcart),
        ("item-shop",109,87,item_shop),("herb",40,40,herb_bundle),("scroll",40,40,return_scroll),
        ("ranch-gate",106,70,ranch_gate),
        ("tree-spring",49,64,lambda: seasonal_crown("cherry")),
        ("tree-autumn",49,64,lambda: seasonal_crown("maple")),
        ("tree-autumn-gold",49,64,lambda: seasonal_crown("gold")),
        ("tree-winter",49,64,lambda: spreading_boughs(snow=True)),
        ("pine-winter",49,64,lambda: pine(snow=True)),("guild",101,94,guild_hall)]
if statues_only:
    models = [("statue-challenge",56,61,lambda: manager_statue("challenge")),
              ("statue-harvest",52,59,lambda: manager_statue("harvest")),
              ("statue-dual",65,70,lambda: manager_statue("dual"))]
elif campfire_only:
    models = [("campfire" if i==0 else f"campfire-{i}",52,44,lambda i=i: campfire(i)) for i in range(4)]
    campfire_frames = []
for index,(name,width,height,builder) in enumerate(models):
    collection=bpy.data.collections.new(name.title())
    scene.collection.children.link(collection)
    geometry[collection.name]=[]
    offset=index*6
    frame_count=builder()
    destination = ASSETS.parent/"items" if name in {"herb","scroll"} else ASSETS
    if campfire_only:
        campfire_frames.append(export_pixel_camera(name,width,height,destination,frame_count,write_sprite=index==0))
    else:
        export_pixel_camera(name,width,height,destination)

if campfire_only:
    save_png(ASSETS/"campfire-flames.png",np.concatenate(campfire_frames,axis=1))

for index,(name,width,height,_) in enumerate(models):
    base = name.title()
    if base not in roofs:
        continue
    # Link the original meshes so the winter and summer facades edit together.
    collection=bpy.data.collections.new(base+" Winter")
    scene.collection.children.link(collection)
    meshes=geometry[collection.name]=[]
    offset=(len(models)+index)*6
    for original,palette in geometry[base]:
        linked=original.copy()
        collection.objects.link(linked)
        linked.location.x=offset
        meshes.append((linked,palette))
    frame_count=len(meshes)
    roof_snow(*roofs[base])
    export_pixel_camera(name+"-winter",width,height,ASSETS,frame_count)

scene.render.resolution_x=260 if statues_only else 500
scene.render.resolution_y=280 if statues_only else 420
scene.render.resolution_percentage=100
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=="VIEW_3D":
            area.spaces.active.shading.color_type="MATERIAL"
            area.spaces.active.region_3d.view_perspective="CAMERA"
bpy.context.preferences.filepaths.save_version=0
scene_file="campfire.blend" if campfire_only else "ranch-statues.blend" if statues_only else "town.blend"
bpy.ops.wm.save_as_mainfile(filepath=str(ART/scene_file),compress=True)
