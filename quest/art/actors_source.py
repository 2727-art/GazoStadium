"""Build the Hariai Quest cast and print its pixel sprites with Blender Workbench.

Run with blender --background --factory-startup --python actors_source.py
After printing the actor, weapon and relic sprites, add -- --forge-finishes
to render only the upgrade layers used by the walking sprites and portraits.
Use -- --grade-shields to extract the smithy's shields for the grade outfits.
"""
import math
import struct
import sys
import tempfile
import zlib
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector


HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parent / "assets" / "actors"
OUTPUT.mkdir(parents=True, exist_ok=True)
SCENE = bpy.context.scene
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

COLORS = {
    "skin": "efa16d", "cheek": "d97451", "skin_light": "ffc28a",
    "hair": "794126", "hair_dark": "482b29", "hair_gold": "ad6434",
    "ink": "28303b", "ivory": "fff0bb", "jade": "208c8d",
    "jade_dark": "165f70", "pants": "34445c", "leather": "674332",
    "boot": "503734", "suede": "98633e", "red": "da5039",
    "red_dark": "9c3532", "gold": "efb856", "gold_dark": "a86d32",
    "wood": "c78445", "wood_light": "e5a45b", "plank": "84512f",
    "iron": "8199b2", "iron_light": "cedadd", "iron_dark": "465971",
    "blue": "466b89", "smith_hair": "646275", "smith_light": "98949c",
    "apron": "68483d", "shirt": "bd6840", "mauve": "85629b",
    "violet": "584573", "blonde": "c1854b",
    "auburn": "95513e", "auburn_dark": "653641", "copper": "d27b4e",
    "plum": "a55582", "plum_dark": "653d68", "mint": "63c7b9",
    "linen": "e9d39b",
}


def linear(value):
    value = int(value, 16) / 255
    return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4


materials = {}
for identifier, hex_color in COLORS.items():
    material = bpy.data.materials.new(identifier)
    material.diffuse_color = tuple(linear(hex_color[n:n+2]) for n in (0, 2, 4)) + (1,)
    materials[identifier] = material


def empty(name, parent=None, position=(0, 0, 0)):
    item = bpy.data.objects.new(name, None)
    SCENE.collection.objects.link(item)
    item.empty_display_size = 0.11
    item.parent = parent
    item.location = position
    return item


def surface(name, parent, verts, faces, color):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    item = bpy.data.objects.new(name, mesh)
    SCENE.collection.objects.link(item)
    item.parent = parent
    item.data.materials.append(materials[color])
    return item


def tapered(name, parent, x, y, bottom, top, width, depth, color,
            top_width=None, top_depth=None, corner=0.18):
    """An eight-sided cross section with flat front and a readable beveled edge."""
    def ring(z, w, d):
        a, b = w / 2, d / 2
        u, v = min(a, b) * corner * 2, min(a, b) * corner * 2
        return [(x-a+u,y-b,z), (x+a-u,y-b,z), (x+a,y-b+v,z), (x+a,y+b-v,z),
                (x+a-u,y+b,z), (x-a+u,y+b,z), (x-a,y+b-v,z), (x-a,y-b+v,z)]
    verts = ring(bottom, width, depth) + ring(top, top_width or width, top_depth or depth)
    faces = [tuple(reversed(range(8))), tuple(range(8, 16))]
    faces.extend((i, (i+1)%8, (i+1)%8+8, i+8) for i in range(8))
    return surface(name, parent, verts, faces, color)


def egg(name, parent, position, size, color, segments=10):
    x, y, z = position
    a, b, c = (v/2 for v in size)
    verts = [(x, y, z-c)]
    rings = 5
    for level in range(1, rings):
        angle = math.pi * level / rings
        for side in range(segments):
            longitude = math.tau * (side + 0.5 * (level % 2)) / segments
            verts.append((x+a*math.sin(angle)*math.cos(longitude),
                          y+b*math.sin(angle)*math.sin(longitude), z-c*math.cos(angle)))
    pole = len(verts)
    verts.append((x, y, z+c))
    faces = [(0, 1+(i+1)%segments, 1+i) for i in range(segments)]
    for level in range(rings-2):
        for i in range(segments):
            p = 1 + level*segments
            faces.append((p+i,p+(i+1)%segments,p+segments+(i+1)%segments,p+segments+i))
    faces.extend((pole, pole-segments+i, pole-segments+(i+1)%segments) for i in range(segments))
    return surface(name, parent, verts, faces, color)


def badge(name, parent, shape, y, depth, color):
    """Extruded profile, with points listed around the perimeter in the X/Z plane."""
    verts = [(x, y-depth/2, z) for x, z in shape] + [(x, y+depth/2, z) for x, z in shape]
    n = len(shape)
    direction = sum(shape[i][0]*shape[(i+1)%n][1]-shape[(i+1)%n][0]*shape[i][1] for i in range(n))
    front = list(range(n)) if direction > 0 else list(reversed(range(n)))
    faces = [front, list(reversed([i+n for i in front]))]
    faces.extend((front[i],front[i]+n,front[(i+1)%n]+n,front[(i+1)%n]) for i in range(n))
    return surface(name, parent, verts, faces, color)


def box(name, parent, position, size, color):
    x,y,z = position
    w,d,h = size
    return tapered(name,parent,x,y,z-h/2,z+h/2,w,d,color)


def shield(parent, kind):
    root = empty(kind + " shield", parent)
    if kind == "wood":
        silhouette = [(-.20,.20),(-.10,.27),(.11,.27),(.21,.17),(.21,-.09),
                      (.13,-.20),(0,-.27),(-.13,-.20),(-.20,-.10)]
        badge("Oxhide binding",root,silhouette,0,.094,"leather")
        badge("Honey oak boards",root,[(x*.83,z*.84) for x,z in silhouette],-.058,.028,"wood")
        for x in (-.073,.061):
            box("Oak seam",root,(x,-.079,0),(.021,.011,.334),"plank")
        box("Carved grain",root,(-.111,-.08,.069),(.018,.016,.147),"wood_light")
        for z in (-.125,.131):
            box("Wrought crossbrace",root,(0,-.088,z),(.302,.021,.036),"plank")
            for x in (-.118,.116):
                box("Brace rivet",root,(x,-.103,z),(.028,.014,.03),"gold")
        egg("Brass umbo",root,(0,-.087,.015),(.115,.06,.115),"gold")
    else:
        silhouette = [(-.236,.22),(0,.29),(.236,.22),(.204,-.045),
                      (.14,-.16),(0,-.31),(-.14,-.16),(-.204,-.045)]
        badge("Riveted edge",root,silhouette,0,.105,"iron_dark")
        badge("Silver rim",root,[(x*.96,z*.96) for x,z in silhouette],-.056,.021,"iron_light")
        badge("Blued iron",root,[(x*.80,z*.80) for x,z in silhouette],-.074,.020,"blue")
        badge("Four-point emblem",root,[(0,.163),(.036,.045),(.119,.015),(.033,-.013),
                                        (0,-.172),(-.034,-.013),(-.117,.015),(-.036,.045)],-.091,.015,"gold")
    return root


def build_actor(name, role, with_shields=True):
    root = empty(name)
    core = empty(name+" torso",root)
    is_hero = role == "hero"
    heroine = role == "heroine"
    broad = role == "smith"
    village = role == "villager"
    skin = "skin" if not broad else "skin_light"
    legs = []
    arms = []
    for side in (-1, 1):
        x = side*(.165 if broad else .141)
        leg = empty(name+" boot pivot", root,(x,0,0))
        legs.append(leg)
        tapered("Trouser leg",leg,0,0,.12,.4,.21,.245,"pants")
        tapered("Boot top",leg,0,0,.105,.237,.228,.254,"suede")
        tapered("Boot foot",leg,0,-.047,.025,.141,.245,.346,"boot",.221,.30)
    if heroine:
        chest = "linen"
    else:
        chest = "jade" if is_hero else "shirt" if broad else "mauve"
    tapered("Coat",core,0,0,.30,.72,.51 if not broad else .66,.36,chest,.47 if not broad else .61,.32)
    if is_hero:
        tapered("Coat hem",core,0,0,.302,.361,.52,.365,"jade_dark",.515,.36)
        tapered("Chest pocket belt",core,0,-.006,.417,.475,.515,.37,"leather")
        box("Buckle",core,(0,-.198,.447),(.098,.029,.069),"gold")
        box("Map pouch",core,(-.179,-.182,.435),(.098,.088,.120),"suede")
        badge("Traveler cape",core,[(-.24,.77),(.25,.75),(.33,.37),(.15,.41),
                                     (.05,.34),(-.03,.44),(-.23,.39)],.19,.083,"red_dark")
        tapered("Scarlet collar",core,0,-.008,.671,.795,.625,.398,"red",.54,.36)
        badge("Knotted neckerchief",core,[(-.23,.733),(.08,.73),(-.025,.552),(-.13,.637)],-.204,.044,"red")
    elif heroine:
        tapered("Flared field coat",core,0,.002,.246,.522,.606,.403,"plum",.442,.311)
        tapered("Coat piping",core,0,.001,.248,.283,.608,.405,"plum_dark",.594,.399)
        badge("Split ivory coat front",core,[(-.127,.48),(.11,.48),(.137,.289),
              (.049,.302),(0,.341),(-.053,.293),(-.142,.279)],-.198,.035,"linen")
        tapered("Turquoise waist sash",core,0,-.005,.452,.514,.50,.381,"jade")
        box("Field journal",core,(-.18,-.178,.441),(.123,.083,.118),"leather")
        box("Brass sash clasp",core,(.042,-.204,.488),(.071,.031,.067),"gold")
        badge("Hooded plum mantle",core,[(-.258,.763),(.251,.763),(.30,.408),
              (.18,.426),(.041,.36),(-.103,.41),(-.291,.387)],.184,.088,"plum_dark")
        tapered("Plum shoulder mantle",core,0,-.002,.639,.755,.634,.409,"plum",.478,.326)
        badge("Mantle point",core,[(-.26,.714),(.024,.701),(-.102,.552),
              (-.236,.592)],-.205,.044,"plum")
        egg("Mantle brooch",core,(-.095,-.229,.673),(.081,.045,.083),"gold")
    elif broad:
        badge("Work apron",core,[(-.18,.72),(.18,.72),(.20,.55),(.29,.31),(.28,.255),(-.27,.255),(-.29,.34),(-.2,.54)],-.200,.054,"apron")
        box("Apron pocket",core,(0,-.244,.406),(.271,.024,.1),"suede")
        box("Apron stitching",core,(0,-.260,.447),(.255,.018,.032),"gold_dark")
    else:
        tapered("Skirt",core,0,0,.16,.50,.58,.39,"violet",.41,.31)
        box("Waist sash",core,(0,-.01,.505),(.48,.353,.071),"gold_dark")
        tapered("Shawl",core,0,0,.646,.76,.59,.371,"ivory",.46,.3)
    for side in (-1,1):
        x = side*(.36 if broad else .295)
        arm = empty(name+" sleeve pivot",core,(x,0,.635))
        arms.append(arm)
        egg("Shoulder sleeve",arm,(0,0,0),(.243 if broad else .197,.26,.235),chest)
        egg("Forearm",arm,(side*.013,-.051,-.134),(.196 if broad else .152,.195,.199),skin)
        if not village:
            tapered("Glove cuff",arm,0,-.069,-.221,-.156,.178 if broad else .148,.185,"leather")
        egg("Hand",arm,(side*.01,-.085,-.233),(.193 if broad else .163,.181,.156),skin)
        if broad and side == 1:
            box("Hammer handle",arm,(.008,-.107,-.141),(.071,.081,.446),"wood")
            box("Forging hammer",arm,(.008,-.107,.083),(.244,.193,.149),"iron_dark")
    # Chunky planes maintain stable eyes and face highlights at sprite scale.
    head = empty(name+" head",core)
    head_width = .69 if heroine else .73 if not broad else .80
    tapered("Face jaw",head,0,-.026,.739,1.015,head_width*.77,.475,skin,head_width,.55,.38)
    tapered("Face forehead",head,0,-.027,1.012,1.231,head_width,.55,skin,head_width*.91,.50,.38)
    for side in (-1,1):
        egg("Ear",head,(side*(head_width*.455),-.018,.965),(.136,.175,.190),skin)
        box("Warm cheeks",head,(side*.22,-.273,.898),(.083,.034,.039),"cheek")
        box("Eye",head,(side*.144,-.316,.978),(.085,.034,.105),"ink")
    egg("Nose",head,(0,-.303,.933),(.095,.096,.096),"skin_light")
    if not broad:
        box("Smile",head,(.018,-.284,.852),(.077,.026,.022),"cheek")
    if is_hero:
        egg("Chestnut crown",head,(0,.026,1.163),(.84,.68,.51),"hair")
        egg("Back of crop",head,(0,.177,1.033),(.76,.43,.49),"hair_dark")
        for side in (-1,1):
            egg("Sideburn",head,(side*.334,-.088,1.044),(.151,.229,.259),"hair")
        badge("Swept fringe",head,[(-.373,1.178),(-.23,1.274),(.048,1.311),
                                   (.31,1.252),(.352,1.096),(.238,1.021),(.221,1.124),
                                   (.035,1.052),(.042,1.144),(-.142,1.043),(-.133,1.127),
                                   (-.289,1.064),(-.302,1.119),(-.36,1.072)],-.254,.159,"hair")
        badge("Amber forelock",head,[(-.274,1.234),(-.070,1.33),(.119,1.306),(.010,1.253),(-.173,1.206)],-.294,.119,"hair_gold")
        badge("Wind-tossed lock",head,[(-.13,1.326),(-.24,1.432),(-.081,1.403),(.083,1.326)],.027,.185,"hair_gold")
        for side in (-1,1):
            eye = box("Profile eye",head,(side*.29,-.214,.956),(.049,.059,.081),"ink")
            eye["profile_detail"] = True
    elif heroine:
        egg("Auburn crown",head,(.014,.051,1.155),(.78,.655,.475),"auburn")
        egg("Gathered hair at back",head,(.005,.17,1.038),(.715,.427,.48),"auburn_dark")
        badge("Side-swept bangs",head,[(-.368,1.174),(-.25,1.29),(.009,1.318),
              (.286,1.254),(.35,1.144),(.303,1.033),(.23,1.116),(.165,1.09),
              (.142,1.18),(.023,1.106),(-.125,1.045),(-.218,1.012),
              (-.167,1.121),(-.28,1.081),(-.326,1.018)],-.252,.14,"auburn")
        badge("Copper side part",head,[(-.231,1.221),(-.104,1.309),(.048,1.311),
              (.149,1.27),(.012,1.255),(-.124,1.186)],-.285,.09,"copper")
        for side in (-1,1):
            egg("Temple lock",head,(side*.299,-.089,1.007),(.157,.203,.313),"auburn")
            eye = box("Profile eye",head,(side*.27,-.211,.954),(.048,.062,.083),"ink")
            eye["profile_detail"] = True
        # Offset the braid to the free shoulder so it also reads from the front.
        braid = empty("Side braid pivot",head,(-.26,.164,1.122))
        braid["braid_swing"] = True
        egg("Top braided loop",braid,(-.097,.024,-.045),(.288,.33,.337),"auburn")
        egg("High three-strand plait",braid,(-.199,.112,-.226),(.278,.297,.292),"auburn_dark")
        egg("Copper plait ridge",braid,(-.227,.015,-.208),(.173,.17,.197),"auburn")
        egg("Lower plait",braid,(-.23,.18,-.388),(.238,.252,.257),"auburn")
        egg("Loose braid end",braid,(-.217,.214,-.553),(.143,.162,.203),"auburn_dark")
        tapered("Braid tie",braid,-.226,.205,-.50,-.44,.192,.187,"mint")
        # Wide turquoise bow gives the tied hair a second, brighter silhouette.
        badge("Outer ribbon",braid,[(-.28,.095),(-.056,.047),(-.103,-.03),
              (-.272,-.054),(-.25,.021)],-.16,.14,"mint")
        badge("Upper ribbon",braid,[(-.103,.037),(-.03,.145),(.045,.14),
              (.015,.036),(-.057,-.017)],-.139,.12,"mint")
        box("Ribbon knot",braid,(-.087,-.165,.018),(.093,.107,.087),"jade")
    elif broad:
        egg("Smith curls",head,(0,.035,1.184),(.865,.68,.452),"smith_hair")
        egg("Hair at nape",head,(0,.177,1.021),(.771,.45,.459),"smith_hair")
        tapered("Copper headband",head,0,0,1.095,1.165,.815,.65,"red",.823,.64,.33)
        for side in (-1,1):
            egg("Bushy eyebrow",head,(side*.147,-.305,1.052),(.19,.06,.068),"smith_hair")
            egg("Moustache",head,(side*.095,-.300,.881),(.218,.098,.094),"smith_hair")
            egg("Temple",head,(side*.358,-.054,1.006),(.119,.234,.26),"smith_light")
    else:
        egg("Ochre crown",head,(0,.054,1.158),(.82,.67,.49),"blonde")
        badge("Fringe",head,[(-.335,1.21),(.29,1.229),(.32,1.069),(.08,1.10),
                             (-.09,1.153),(-.295,1.038)],-.261,.125,"blonde")
        for side in (-1,1):
            egg("Braided bun",head,(side*.351,.107,.965),(.235,.25,.31),"blonde")
            box("Hair bow",head,(side*.367,.087,1.042),(.147,.201,.077),"violet")
    shields = {}
    if with_shields and (is_hero or heroine):
        for kind in ("wood","iron"):
            held = shield(arms[1],kind)
            held.location = (.046,-.158,-.146)
            held.rotation_euler[1] = -.10
            held.rotation_euler[2] = .28
            shields[kind] = held
    return root, core, arms, legs, shields


if __name__ == "__main__":
    hero = build_actor("01 Chamomile traveler","hero")
    smith = build_actor("02 Coppergate blacksmith","smith")
    villager = build_actor("03 Lavender villager","villager")
    icons = [shield(None,kind) for kind in ("wood","iron")]
    heroine = build_actor("04 Rosehip traveler","heroine")
    roots = [actor[0] for actor in (hero,smith,villager)] + icons + [heroine[0]]
    slots = (0, 3, 6, 9, 12, 15)
    for root,x in zip(roots,slots):
        root.location.x = x
    for icon in icons:
        icon.rotation_euler[2] = math.radians(-12)

SCENE.render.engine = "BLENDER_WORKBENCH"
SCENE.display.shading.light = "STUDIO"
SCENE.display.shading.studio_light = "paint.sl"
SCENE.display.shading.color_type = "MATERIAL"
SCENE.display.shading.show_shadows = False
SCENE.display.shading.show_cavity = False
SCENE.display.shading.show_specular_highlight = False
SCENE.display.render_aa = "FXAA"
SCENE.render.film_transparent = True
SCENE.render.image_settings.file_format = "PNG"
SCENE.render.image_settings.color_mode = "RGBA"
SCENE.render.image_settings.color_depth = "8"
SCENE.view_settings.view_transform = "Standard"
SCENE.world.color = (.35,.35,.35)
bpy.ops.object.camera_add()
cam = bpy.context.object
cam.name = "Pixel portrait camera"
cam.data.type = "ORTHO"
SCENE.camera = cam
SCENE.render.resolution_percentage = 100
bpy.context.preferences.filepaths.save_version = 0


def camera(x, z, ortho, width, height, tilt):
    direction = Vector((0,-math.cos(tilt),math.sin(tilt)))
    cam.location = Vector((x,0,z)) + direction*6
    cam.rotation_euler = (-direction).to_track_quat("-Z","Y").to_euler()
    cam.data.ortho_scale = ortho
    SCENE.render.resolution_x = width * 3
    SCENE.render.resolution_y = height * 3


def pose(actor, direction, stride, kind):
    root,core,arms,legs,shields = actor
    root.rotation_euler[2] = math.radians(direction)
    core.location.z = .025 if stride else 0
    for side,(arm,leg) in enumerate(zip(arms,legs)):
        step = stride * (1 if side else -1)
        leg.location.y = step*.111
        leg.location.z = .042 if step < 0 else 0
        arm.rotation_euler[0] = step*.24
    for which,item in shields.items():
        for mesh in item.children_recursive:
            mesh.hide_render = which != kind
            mesh.hide_viewport = which != kind
    for item in core.children_recursive:
        if item.get("braid_swing"):
            item.rotation_euler[0] = stride * .14
        if item.get("profile_detail"):
            item.hide_render = abs(direction) != 90
            item.hide_viewport = abs(direction) != 90


def png(path, rgba):
    height,width,_ = rgba.shape
    def chunk(tag, data):
        return struct.pack(">I",len(data))+tag+data+struct.pack(">I",zlib.crc32(tag+data)&0xffffffff)
    rows = b"".join(b"\0"+r.tobytes() for r in rgba)
    path.write_bytes(b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",width,height,8,6,0,0,0))
                     +chunk(b"IDAT",zlib.compress(rows,9))+chunk(b"IEND",b""))


def print_sprite(raw_file):
    SCENE.render.filepath = str(raw_file)
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(str(raw_file),check_existing=False)
    image.colorspace_settings.name = "Non-Color"
    width,height = image.size
    pixels = np.empty(width*height*4,dtype=np.float32)
    image.pixels.foreach_get(pixels)
    rgba = np.rint(pixels.reshape((height,width,4))[::-1]*255).clip(0,255).astype(np.uint8)
    bpy.data.images.remove(image)
    # Sample a single texel for crisp interior colors; multisample only silhouette coverage.
    coverage = rgba[:,:,3].reshape(height//3,3,width//3,3).mean(axis=(1,3))
    small = rgba[1::3,1::3,:].copy()
    mask = (coverage > 97) & (small[:,:,3] > 100)
    # Expand alpha one pixel on the cardinal axes to create the dark hand-inked silhouette.
    edge = mask.copy()
    edge[1:] |= mask[:-1]
    edge[:-1] |= mask[1:]
    edge[:,1:] |= mask[:,:-1]
    edge[:,:-1] |= mask[:,1:]
    small[~mask] = [0,0,0,0]
    small[mask,3] = 255
    small[edge & ~mask] = [49,43,48,255]
    return small


def read_sheet(path):
    image = bpy.data.images.load(str(path), check_existing=False)
    image.colorspace_settings.name = "Non-Color"
    w, h = image.size
    pixels = np.empty(w*h*4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    return np.rint(pixels.reshape(h,w,4)[::-1]*255).astype(np.uint8)


def smithy_shield_layers(raw, include_outline=False):
    # These starter shields were painted directly onto the hero sheets. Render
    # an object-ID matte with the original camera, strides and occluding body.
    SCENE.display.shading.light = "FLAT"
    SCENE.display.shading.color_type = "OBJECT"
    layers = np.zeros((320,216,4),dtype=np.uint8)
    for who, (actor, prefix) in enumerate(((hero,"hero"),(heroine,"heroine"))):
        for obj in actor[0].children_recursive:
            obj.color = (0,0,0,1)
        for item in actor[4].values():
            for obj in item.children_recursive:
                obj.color = (1,1,1,1)
        camera(actor[0].location.x,.700,1.65,36,40,math.radians(16))
        for index, kind in enumerate(("wood","iron")):
            sheet = read_sheet(OUTPUT/f"{prefix}-{kind}.png")
            for row, facing in enumerate((0,-90,90,180)):
                for col, step in enumerate((0,-1,1)):
                    pose(actor,facing,step,kind)
                    visible = print_sprite(raw)[:,:,0] > 180
                    pixels = sheet[row*40:row*40+40,col*36:col*36+36].copy()
                    if include_outline:
                        # Ink follows the exterior of the complete actor in the baked
                        # sprite. Keep only the ink that touches the visible shield.
                        p = np.pad(visible, 1)
                        neighbors = p[:-2,1:-1] | p[2:,1:-1] | p[1:-1,:-2] | p[1:-1,2:]
                        visible |= neighbors & np.all(pixels == [49,43,48,255], axis=2)
                    pixels[~visible] = 0
                    top, left = who*160+row*40, index*108+col*36
                    layers[top:top+40,left:left+36] = pixels
    return layers


def print_forge_finishes(raw):
    gear_dir = OUTPUT.parent/"gear"
    # Left to right in each sheet: wood, iron, then the relic atlas columns.
    swords = np.concatenate([read_sheet(OUTPUT/"blade-wood.png"),read_sheet(OUTPUT/"blade-iron.png"),
                             read_sheet(gear_dir/"weapons.png")],axis=1)
    shields = np.concatenate([smithy_shield_layers(raw),read_sheet(gear_dir/"shields.png")],axis=1)
    # Shadow and highlight of the silver, gold and amethyst metalwork.
    metals = [((62,143,174),(219,251,255)), ((183,101,25),(255,231,131)), ((139,74,199),(247,209,255))]
    for name, sheet in (("sword-finishes",swords),("shield-finishes",shields)):
        rgb = sheet[:,:,:3].astype(np.float32)
        surface = (sheet[:,:,3]>0) & ~np.all(rgb==[49,43,48],axis=2)
        p = np.pad(surface,1)
        rim = surface & ~(p[:-2,1:-1] & p[2:,1:-1] & p[1:-1,:-2] & p[1:-1,2:])
        lit_edge = surface & (~p[:-2,1:-1] | ~p[1:-1,:-2])
        luminance = rgb @ np.array([.21,.72,.07],dtype=np.float32)
        light = np.clip(luminance/255 + lit_edge*.32,0,1)[:,:,None]
        finishes = []
        for level,(dark,bright) in enumerate(metals,1):
            tint = np.array(dark)*(1-light) + np.array(bright)*light
            # Preserve the original wood grain, gems and engraved emblems.
            strength = np.where(rim,.91,.14+.07*level)[:,:,None]
            layer = np.zeros_like(sheet)
            layer[:,:,:3] = np.rint(rgb*(1-strength) + tint*strength).astype(np.uint8)
            layer[:,:,3] = sheet[:,:,3]
            layer[~surface] = 0
            finishes.append(layer)
        png(gear_dir/(name+".png"),np.concatenate(finishes,axis=0))


if __name__ == "__main__":
    if "--" in sys.argv and "--grade-shields" in sys.argv[sys.argv.index("--")+1:]:
        with tempfile.TemporaryDirectory(prefix="quest-grade-shields-") as folder:
            png(OUTPUT.parent/"gear"/"smithy-shields.png",
                smithy_shield_layers(Path(folder)/"matte.png", include_outline=True))
        sys.exit(0)

    if "--" in sys.argv and "--forge-finishes" in sys.argv[sys.argv.index("--")+1:]:
        with tempfile.TemporaryDirectory(prefix="quest-forge-finishes-") as folder:
            print_forge_finishes(Path(folder)/"matte.png")
        sys.exit(0)


    with tempfile.TemporaryDirectory(prefix=".actor-render-",dir=HERE) as folder:
        raw = Path(folder) / "render.png"
        for actor,filename in ((hero,"hero"),(heroine,"heroine")):
            camera(actor[0].location.x,.700,1.65,36,40,math.radians(16))
            for kind in ("wood","iron"):
                atlas = np.zeros((160,108,4),dtype=np.uint8)
                for row,facing in enumerate((0,-90,90,180)):
                    for column,step in enumerate((0,-1,1)):
                        pose(actor,facing,step,kind)
                        atlas[row*40:row*40+40,column*36:column*36+36] = print_sprite(raw)
                png(OUTPUT / f"{filename}-{kind}.png",atlas)
        for slot,name in ((3,"smith"),(6,"villager")):
            camera(slot,.700,1.65,36,40,math.radians(16))
            png(OUTPUT / f"{name}.png",print_sprite(raw))
        for slot,kind in ((9,"wood"),(12,"iron")):
            camera(slot,0,.69,40,40,math.radians(8))
            png(OUTPUT / f"{kind}.png",print_sprite(raw))

    pose(hero,0,0,"wood")
    pose(heroine,0,0,"wood")
    camera(heroine[0].location.x,.700,1.65,36,40,math.radians(16))
    SCENE.render.filepath = "//../assets/actors/"
    SCENE["spritesheet_layout"] = "36x40 pixels | columns: idle, step A, step B | rows: front, left, right, back"
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = heroine[0]
    heroine[0].select_set(True)
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            area.spaces.active.region_3d.view_perspective = "CAMERA"
            area.spaces.active.shading.color_type = "MATERIAL"
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / "actors.blend"),compress=True)
