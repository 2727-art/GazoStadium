"""Model and print the five promotion uniforms on the existing traveler rigs.

blender --background --factory-startup --python grade_travelers_source.py
Each rank occupies eight rows: male then female, each front/left/right/back.
The three 36x40 cells in each row are idle, left step and right step.
"""
import math
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
from actors_source import (OUTPUT, SCENE, badge, box, build_actor, camera, egg,
                           linear, materials, png, pose, print_sprite, tapered)


# Saturated cloth stays legible after the same studio lighting as the town cast.
DYES = {
    "guild green": "348e75", "fern shadow": "246351", "sage linen": "c9d9a4",
    "honey felt": "e8ad52", "russet": "ae6336", "pine": "306c59",
    "leaf": "83cea0", "deep steel": "345571", "blue steel": "7599b1",
    "steel rim": "c9e0df", "wine": "8e3546", "plume": "e05353",
    "amethyst": "8262aa", "dusk": "4d467e", "pearlcloth": "fff1c9",
    "lilac": "c8a4e0", "scarlet": "ca4745", "garnet": "853443",
    "gold leaf": "f2be57", "bright gold": "ffe098", "sunstone": "57d9d4",
    "deep teal": "276c77", "wing": "fff4cd", "wing shade": "dba85a",
}
for identifier, color in DYES.items():
    mat = bpy.data.materials.new(identifier)
    mat.diffuse_color = tuple(linear(color[n:n+2]) for n in (0, 2, 4)) + (1,)
    materials[identifier] = mat


def diamond(name, parent, x, y, z, w, h, color):
    return badge(name, parent, [(x,z+h/2), (x+w/2,z), (x,z-h/2), (x-w/2,z)],
                 y, .035, color)


def cloth(core, body_color, hem_color, ribbon):
    # Preserve the different coat cuts, hairstyles, palms and boot pivots.
    # Replace the default mantles with each uniform's own shoulder/back pieces.
    retire = {"Traveler cape", "Scarlet collar", "Knotted neckerchief",
              "Hooded plum mantle", "Plum shoulder mantle", "Mantle point",
              "Mantle brooch"}
    recolor = {"Coat": body_color, "Shoulder sleeve": body_color,
               "Flared field coat": body_color, "Coat hem": hem_color,
               "Coat piping": hem_color, "Split ivory coat front": hem_color,
               "Outer ribbon": ribbon, "Upper ribbon": ribbon, "Braid tie": ribbon}
    for piece in list(core.children_recursive):
        name = piece.name.partition(".")[0]
        if name in retire:
            bpy.data.objects.remove(piece, do_unlink=True)
        elif name in recolor:
            piece.data.materials[0] = materials[recolor[name]]


def cape(core, name, outer, lining, tip, spread):
    outline = [(-.25,.74), (.25,.74), (spread,tip+.08),
               (.15,tip+.09), (0,tip), (-.15,tip+.09), (-spread,tip+.08)]
    badge(name + " hem", core, outline, .201, .09, lining)
    inset = [(x*.89, z+.057 if z<.60 else z) for x,z in outline]
    badge(name + " field", core, inset, .255, .035, outer)


def baldric(core, color):
    badge("Shoulder to hip baldric", core,
          [(-.22,.73),(-.12,.755),(.238,.425),(.198,.351)], -.218,.041,color)
    box("Baldric buckle", core, (.035,-.247,.56), (.104,.034,.078), "gold leaf")


def pauldrons(arms, color, edging):
    for arm in arms:
        tapered("Pauldron binding",arm,0,.002,-.030,.068,.227,.28,edging,.219,.26)
        egg("Riveted shoulder",arm,(0,.006,.063),(.261,.291,.164),color)


def guild(core, head, arms, female):
    cloth(core, "guild green", "sage linen", "sage linen")
    cape(core, "Short guild capelet", "guild green", "fern shadow", .41, .30)
    baldric(core, "suede")
    tapered("Woven headband",head,0,-.015,1.142,1.212,.824,.691,
            "sage linen",.833,.695,.32)
    # The knot is worn opposite the braid, keeping both visible from behind.
    badge("Ribbon tails",head,[(.28,1.20),(.45,1.24),(.535,1.18),(.41,1.153),
                              (.50,1.072),(.392,1.084),(.309,1.15)], .19,.088,"guild green")
    diamond("Copper guild pin",head,.128,-.369,1.177,.099,.107,"gold")
    if female:
        badge("Sash end",core,[(.058,.503),(.180,.51),(.211,.303),(.096,.338)],
              -.224,.038,"sage linen")
    box("Trail satchel",core,(.10,.271,.5),(.337,.155,.281),"leather")
    box("Satchel flap",core,(.10,.36,.56),(.343,.047,.134),"suede")
    box("Satchel catch",core,(.10,.391,.514),(.063,.022,.070),"gold")


def ranger(core, head, arms, female):
    cloth(core, "russet", "honey felt", "honey felt")
    cape(core, "Deepwood mantle", "pine", "leaf", .30, .329)
    tapered("Ranger neckerchief",core,0,-.016,.652,.748,.562,.396,"pine",.519,.343)
    badge("Folded neckerchief",core,[(-.202,.701),(.177,.701),(.051,.524)],-.221,.046,"leaf")
    # The raised side of the folded brim frames an oversized leaf feather.
    tapered("Broad felt brim",head,.005,.007,1.194,1.253,1.039,.814,
            "russet",1.031,.813,.34)
    tapered("Brim binding",head,.005,.007,1.245,1.278,1.04,.815,
            "honey felt",.989,.787,.34)
    tapered("Creased felt crown",head,-.025,.027,1.24,1.396,.79,.632,
            "honey felt",.54,.432,.33)
    tapered("Leather hat band",head,-.014,.025,1.253,1.313,.784,.639,
            "leather",.738,.603,.33)
    badge("Kingfisher feather",head,[(.225,1.20),(.26,1.32),(.34,1.391),
                                     (.475,1.425),(.451,1.357),(.372,1.318),
                                     (.398,1.293),(.302,1.242)],-.08,.116,"sage linen" if female else "leaf")
    badge("Feather spine",head,[(.235,1.19),(.3,1.292),(.429,1.389),(.317,1.255)],
          -.147,.022,"pine")
    # The bedroll and double binding also distinguish the back at 36 pixels.
    egg("Rolled camp blanket",core,(0,.304,.548),(.554,.202,.17),"honey felt")
    for x in (-.141,.141):
        box("Bedroll binding",core,(x,.313,.548),(.065,.2,.169),"leather")


def vanguard(core, head, arms, female):
    cloth(core, "blue steel", "deep steel", "plume")
    cape(core, "Guard's pennon", "wine", "plume", .238, .333)
    pauldrons(arms,"blue steel","steel rim")
    badge("Articulated cuirass",core,[(-.222,.704),(.222,.704),(.183,.523),
                                    (0,.445),(-.183,.523)],-.206,.055,"deep steel")
    badge("V-shaped gorget",core,[(-.207,.696),(0,.624),(.207,.696),
                                 (.163,.614),(0,.544),(-.163,.614)],-.246,.025,"steel rim")
    # Open-faced sallet leaves the front of the hair and the entire face exposed.
    egg("Sallet dome",head,(0,.039,1.25),(.893,.73,.323),"blue steel",12)
    tapered("Sallet rim",head,0,.026,1.175,1.242,.89,.735,
            "deep steel",.9,.746,.40)
    badge("Pointed visor ridge",head,[(-.397,1.245),(0,1.308),(.397,1.245),
                                      (.324,1.19),(.094,1.209),(0,1.142),
                                      (-.094,1.209),(-.324,1.19)],-.298,.095,"steel rim")
    for side in (-1,1):
        tapered("Cheek guard",head,side*.361,.035,1.025,1.213,.123,.254,
                "deep steel",.152,.275,.30)
    badge("Carmine crest",head,[(-.181,1.347),(-.154,1.438),(-.054,1.466),
                               (.071,1.451),(.158,1.368),(.042,1.378)],
          .082,.441,"plume")
    if female:
        badge("Burgundy guard tabard",core,[(-.100,.482),(.102,.482),(.107,.308),
                                           (0,.230),(-.111,.306)],-.222,.041,"wine")
    badge("Crest fall",head,[(-.129,1.416),(.106,1.401),(.097,1.128),
                            (-.018,1.061),(-.08,1.202)],.32,.092,"wine")


def oathbearer(core, head, arms, female):
    cloth(core, "amethyst", "pearlcloth", "lilac")
    cape(core,"Oath cloak","amethyst","pearlcloth",.191,.338)
    tapered("Ivory shoulder stole",core,0,.004,.653,.763,.661,.427,
            "pearlcloth",.506,.329)
    if female:
        for side in (-1,1):
            badge("Stole end",core,[(side*.218,.70),(side*.108,.70),
                                   (side*.078,.399),(side*.169,.331)],
                  -.221,.051,"pearlcloth")
    else:
        badge("Oath scapular",core,[(-.103,.697),(.103,.697),(.129,.383),
                                    (0,.286),(-.129,.383)],-.221,.051,"pearlcloth")
    diamond("Amethyst clasp",core,0,-.248,.654,.139,.151,"lilac")
    # An open travel hood with raised pearl edging; the braid exits below it.
    egg("Hood lining",head,(0,.118,1.207),(.889,.712,.437),"dusk",12)
    tapered("Fitted cowl",head,0,.076,1.228,1.37,.909,.734,
            "amethyst",.688,.583,.41)
    badge("Hood folded peak",head,[(-.391,1.248),(-.32,1.362),(-.128,1.433),
                                  (.057,1.456),(.239,1.386),(.378,1.272),
                                  (.184,1.268),(.013,1.311),(-.215,1.242)],
          -.158,.296,"amethyst")
    for side in (-1,1):
        badge("Cowl side panel",head,[(side*.267,1.324),(side*.407,1.249),
                                     (side*.457,1.066),(side*.405,.908),
                                     (side*.306,.952),(side*.326,1.143)],
              -.064,.355,"amethyst")
        badge("Pearl hood facing",head,[(0,1.337),(side*.249,1.304),
                                       (side*.383,1.182),(side*.403,.991),
                                       (side*.337,1.023),(side*.309,1.157),
                                       (side*.216,1.243),(0,1.278)],
              -.277,.089,"pearlcloth")
    diamond("Oath star setting",head,0,-.327,1.301,.113,.147,"gold leaf")
    diamond("Star's light",head,0,-.353,1.307,.057,.076,"sunstone")
    diamond("Mantle star",core,0,.293,.461,.191,.219,"pearlcloth")


def champion(core, head, arms, female):
    cloth(core,"pearlcloth","gold leaf","scarlet")
    cape(core,"Sun mantle","scarlet","bright gold",.159,.350)
    pauldrons(arms,"bright gold","garnet")
    badge("Ceremonial breastplate",core,[(-.225,.715),(.225,.715),(.195,.508),
                                        (0,.389),(-.195,.508)],-.206,.051,"gold leaf")
    badge("Enamel chest field",core,[(-.183,.696),(.183,.696),(.145,.541),
                                    (0,.447),(-.145,.541)],-.240,.029,"deep teal")
    diamond("Heart of the dawn",core,0,-.266,.595,.162,.183,"bright gold")
    diamond("Heart enamel",core,0,-.287,.595,.084,.100,"sunstone")
    if female:
        for side in (-1,1):
            badge("Scarlet split overskirt",core,[(side*.255,.457),(side*.121,.427),
                        (side*.173,.254),(side*.298,.233)],-.194,.045,"garnet")
    tapered("Golden circlet",head,0,-.008,1.165,1.241,.853,.708,
            "gold leaf",.869,.72,.39)
    for side in (-1,1):
        # Wingtips form an asymmetric stepped contour even in a 36px cell.
        wing = [(side*x,z-.076) for x,z in [
            (.204,1.185),(.279,1.307),(.375,1.392),(.533,1.465),
            (.511,1.362),(.459,1.317),(.534,1.34),(.493,1.255),
            (.428,1.211),(.479,1.21),(.409,1.138),(.319,1.117)]]
        badge("Circlet wing",head,wing,-.105,.151,"wing shade")
        inner = [(side*x,z-.076) for x,z in [
            (.263,1.21),(.339,1.332),(.509,1.443),(.471,1.356),
            (.374,1.263),(.464,1.31),(.416,1.235),(.337,1.188)]]
        badge("Ivory flight feathers",head,inner,-.193,.035,"wing")
    badge("Dawn diadem",head,[(-.306,1.196),(-.205,1.283),(-.130,1.24),
                             (0,1.447),(.130,1.24),(.205,1.283),(.306,1.196),
                             (.105,1.173),(0,1.082),(-.105,1.173)],-.291,.123,"bright gold")
    diamond("Circlet jewel",head,0,-.366,1.233,.142,.204,"deep teal")
    diamond("Circlet gleam",head,0,-.39,1.249,.087,.126,"sunstone")
    # Keep the emblem on the rear face of the mantle; it is visible facing up.
    badge("Rising sun",core,[(0,.666),(.040,.579),(.118,.617),(.081,.536),
                             (.162,.493),(.074,.459),(.102,.381),(.035,.423),
                             (0,.328),(-.033,.423),(-.105,.38),(-.077,.463),
                             (-.166,.494),(-.081,.534),(-.121,.615),(-.039,.58)],
          .295,.034,"bright gold")


COSTUMES = (
    ("正規冒険者", guild), ("熟練冒険者", ranger), ("精鋭冒険者", vanguard),
    ("勇者候補", oathbearer), ("勇者", champion),
)


def print_grades():
    cell_w, cell_h = 36, 40
    pitch = 1.65 * cell_w / cell_h
    models = []
    for rank, (label, dress) in enumerate(COSTUMES, 1):
        group = bpy.data.collections.new(f"{rank:02d} · {label}")
        SCENE.collection.children.link(group)
        for role in ("hero", "heroine"):
            model = build_actor(f"{rank:02d} {label} · {role}", role, with_shields=False)
            root, core, arms, _, _ = model
            head = next(part for part in core.children if part.name.endswith(" head"))
            dress(core, head, arms, role == "heroine")
            # Fit the crests in their 40 px cell even at the apex of a stride.
            # Scale above the jaw, preserving every palm and boot attachment.
            head.scale.z = .85
            head.location.z = .79 * (1-head.scale.z)
            root.location.x = len(models)*pitch
            for part in [root, *root.children_recursive]:
                group.objects.link(part)
                SCENE.collection.objects.unlink(part)
            models.append(model)

    # One orthographic strip per pose. Camera scale and palm/foot positions
    # are identical to the bare traveler and the separately rendered equipment.
    span = pitch * len(models)
    camera((len(models)-1)*pitch/2,.700,span,cell_w*len(models),cell_h,math.radians(16))
    result = np.zeros((cell_h*4*len(models), cell_w*3, 4), dtype=np.uint8)
    with tempfile.TemporaryDirectory(prefix="quest-grade-travelers-") as folder:
        raw = Path(folder) / "strip.png"
        for row, facing in enumerate((0,-90,90,180)):
            for col, step in enumerate((0,-1,1)):
                for model in models:
                    pose(model, facing, step, None)
                strip = print_sprite(raw)
                for i in range(len(models)):
                    y = (i*4+row)*cell_h
                    result[y:y+cell_h,col*cell_w:(col+1)*cell_w] = strip[:,i*cell_w:(i+1)*cell_w]
    png(OUTPUT / "grade-travelers.png", result)

    for model in models:
        pose(model, 0, 0, None)
    SCENE["spritesheet_layout"] = "36x40. Each rank: male then female; front/left/right/back; idle, step A, step B."
    SCENE.render.filepath = "//../assets/actors/"
    # Open the source to the full editable lineup, with room around its ends.
    camera((len(models)-1)*pitch/2,.67,span+.25,800,125,math.radians(16))
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            area.spaces.active.region_3d.view_perspective = "CAMERA"
            area.spaces.active.shading.color_type = "MATERIAL"
            area.spaces.active.overlay.show_overlays = False
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / "grade-travelers.blend"), compress=True)


if __name__ == "__main__":
    print_grades()
