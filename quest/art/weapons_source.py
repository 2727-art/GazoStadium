"""Build the two smithy swords and render inventory icons and walking overlays.

Run with blender --background --factory-startup --python weapons_source.py.
The scene stores both editable models. actors.blend supplies the walking rig
and temporary occluders for the sprite export.
"""
import math
from pathlib import Path
import struct
import tempfile
import zlib

import bpy
from mathutils import Vector
import numpy as np

HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parent / "assets" / "actors"
OUTPUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
colors = {
    "Oak heartwood": "af6f3d", "Honey oak": "edb570", "Carved grain": "945b38",
    "Walnut": "704631", "Linen binding": "d7ae73", "Leather": "7d4036",
    "Steel ridge": "829eb7", "Tempered edge": "dde8e5", "Fuller": "526e86",
    "Brass": "e6ac55", "Old brass": "a66e3c", "Steel cap": "b5c8cf",
}
materials = {}
for name, rgb in colors.items():
    values = [int(rgb[n:n + 2], 16) / 255 for n in (0, 2, 4)]
    material = bpy.data.materials.new(name)
    material.diffuse_color = tuple(v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in values) + (1,)
    materials[name] = material


def mesh(root, name, vertices, faces, material):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    root.users_collection[0].objects.link(obj)
    obj.parent = root
    obj.data.materials.append(materials[material])
    obj.color = materials[material].diffuse_color
    return obj


def cylinder(root, name, rings, material):
    sides = 8
    vertices = []
    for z, width, depth in rings:
        for i in range(sides):
            angle = (i+.5)*math.tau/sides
            vertices.append((width*math.cos(angle), depth*math.sin(angle), z))
    faces = [tuple(reversed(range(sides))), tuple(range(len(vertices)-sides, len(vertices)))]
    for j in range(len(rings)-1):
        for i in range(sides):
            a = j*sides+i
            b = j*sides+(i+1)%sides
            faces.append((a, b, b+sides, a+sides))
    return mesh(root, name, vertices, faces, material)


def relief(root, name, profile, near, far, material):
    vertices = [(x, y, z) for y in (near, far) for x, z in profile]
    n = len(profile)
    # Keep the front face toward the negative Y side of the actor rig.
    if sum(x*profile[(i+1)%n][1] - z*profile[(i+1)%n][0] for i,(x,z) in enumerate(profile)) < 0:
        profile = list(reversed(profile))
        vertices = [(x, y, z) for y in (near, far) for x, z in profile]
    faces = [tuple(range(n)), tuple(reversed(range(n, 2*n)))]
    faces += [(i, i+n, n+(i+1)%n, (i+1)%n) for i in range(n)]
    return mesh(root, name, vertices, faces, material)


def blade(root, rings, ridge, edge):
    vertices = []
    for z, half_width, thickness in rings:
        vertices += [(-half_width,0,z),(0,-thickness,z),(half_width,0,z),(0,thickness,z)]
    faces = [tuple(reversed(range(4))),tuple(range(len(vertices)-4,len(vertices)))]
    for j in range(len(rings)-1):
        for i in range(4):
            a = j*4+i
            b = j*4+(i+1)%4
            faces.append((a,b,b+4,a+4))
    obj = mesh(root, "Ground blade" if edge=="Tempered edge" else "Carved blade", vertices, faces, ridge)
    obj.data.materials.append(materials[edge])
    for face in list(obj.data.polygons)[2:]:
        face.material_index = (face.index-2)%4 in (1,3)


def make_sword(kind):
    steel = kind == "iron"
    name = "Iron arming sword" if steel else "Oak practice sword"
    collection = bpy.data.collections.new(name)
    scene.collection.children.link(collection)
    root = bpy.data.objects.new(name, None)
    collection.objects.link(root)
    root.empty_display_size = .065
    root["grip_origin"] = "Parent this origin at the free hand."
    cylinder(root,"Wrapped grip", [(-.13,.044,.039),(-.075,.047,.041),(.10,.045,.040),(.135,.052,.044)],
             "Leather" if steel else "Walnut")
    for z in (-.072,-.018,.036,.089):
        cylinder(root,"Raised grip winding", [(z,.049,.044),(z+.016,.049,.044)],
                 "Old brass" if steel else "Linen binding")
    if steel:
        cylinder(root,"Faceted wheel pommel", [(-.205,.031,.029),(-.183,.062,.046),(-.153,.071,.050),
                 (-.120,.047,.039)],"Steel cap")
        blade(root,[(.14,.060,.038),(.23,.085,.043),(.71,.066,.036),(.826,.049,.025),(.948,.002,.002)],
              "Steel ridge","Tempered edge")
        relief(root,"Recessed blue fuller",[(-.014,.232),(.012,.232),(.008,.644),(-.005,.697),(-.014,.653)],
               -.044,-.035,"Fuller")
        guard = [(-.175,.105),(-.184,.147),(-.144,.171),(-.064,.158),(-.036,.186),(.035,.186),(.066,.158),
                 (.144,.171),(.184,.147),(.175,.105),(.146,.12),(.122,.137),(.055,.125),(.039,.104),
                 (-.039,.104),(-.055,.125),(-.122,.137),(-.146,.12)]
        relief(root,"Swept brass crossguard",guard,-.057,.057,"Brass")
        relief(root,"Guard lozenge",[(0,.101),(.047,.144),(0,.195),(-.047,.144)],-.069,-.052,"Old brass")
    else:
        cylinder(root,"Turned pommel",[(-.174,.045,.037),(-.158,.063,.05),(-.124,.062,.05),(-.116,.045,.04)],
                 "Honey oak")
        blade(root,[(.13,.065,.046),(.218,.084,.048),(.636,.081,.043),(.758,.061,.032),(.823,.016,.015)],
              "Oak heartwood","Honey oak")
        relief(root,"Long grain",[(-.044,.238),(-.037,.247),(-.021,.47),(-.023,.567),(-.036,.484)],
               -.039,-.028,"Carved grain")
        guard = [(-.151,.096),(-.158,.148),(-.135,.163),(.135,.163),(.158,.148),(.151,.096),
                 (.073,.107),(-.073,.107)]
        relief(root,"Octagonal walnut guard",guard,-.061,.061,"Walnut")
        cylinder(root,"Wrapped collar",[(.121,.072,.062),(.176,.064,.055)],"Linen binding")
    return root


weapons = {kind:make_sword(kind) for kind in ("wood","iron")}
for i,obj in enumerate(weapons.values()):
    obj.location.x = i*1.2
    obj.rotation_euler = (math.radians(3),math.radians(34),math.radians(-10))

bpy.ops.object.camera_add()
camera = bpy.context.object
camera.name = "Pixel engraving camera"
camera.data.type = "ORTHO"
scene.camera = camera
scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.light = "STUDIO"
scene.display.shading.studio_light = "paint.sl"
scene.display.shading.color_type = "MATERIAL"
scene.display.shading.show_shadows = False
scene.display.shading.show_cavity = False
scene.display.shading.show_specular_highlight = False
scene.display.render_aa = "FXAA"
scene.render.film_transparent = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "Standard"


def frame(target, scale, width, height, tilt):
    angle = math.radians(tilt)
    direction = Vector((0,-math.cos(angle),math.sin(angle)))
    camera.location = Vector(target) + 6*direction
    camera.rotation_euler = (-direction).to_track_quat("-Z","Y").to_euler()
    camera.data.ortho_scale = scale
    scene.render.resolution_x = width*3
    scene.render.resolution_y = height*3


def write_png(path, rgba):
    h,w,_ = rgba.shape
    def chunk(tag, data):
        return struct.pack(">I",len(data))+tag+data+struct.pack(">I",zlib.crc32(tag+data)&0xffffffff)
    rows = b"".join(b"\0"+row.tobytes() for row in rgba)
    path.write_bytes(b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",w,h,8,6,0,0,0))
                     +chunk(b"IDAT",zlib.compress(rows,9))+chunk(b"IEND",b""))


def render_sprite(raw, occluded=False):
    scene.render.filepath = str(raw)
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(str(raw),check_existing=False)
    image.colorspace_settings.name = "Non-Color"
    w,h = image.size
    pixels = np.empty(w*h*4,dtype=np.float32)
    image.pixels.foreach_get(pixels)
    rgba = np.rint(pixels.reshape(h,w,4)[::-1]*255).clip(0,255).astype(np.uint8)
    bpy.data.images.remove(image)
    small = rgba[1::3,1::3].copy()
    solid = (rgba[:,:,3].reshape(h//3,3,w//3,3).mean(axis=(1,3))>97) & (small[:,:,3]>100)
    green = (small[:,:,1].astype(float) > small[:,:,0]*1.38) & (small[:,:,1].astype(float) > small[:,:,2]*1.38)
    face = solid & ~green if occluded else solid
    edge = face.copy()
    edge[1:] |= face[:-1]
    edge[:-1] |= face[1:]
    edge[:,1:] |= face[:,:-1]
    edge[:,:-1] |= face[:,1:]
    small[~face] = 0
    small[face,3] = 255
    small[edge & ~solid] = [49,43,48,255]
    return small


frame((.76,0,.30),2.35,110,72,10)
scene.render.filepath = "//../assets/actors/"
bpy.context.preferences.filepaths.save_version = 0
bpy.context.preferences.filepaths.file_preview_type = 'NONE'
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=="VIEW_3D":
            area.spaces.active.region_3d.view_perspective="CAMERA"
            area.spaces.active.shading.color_type="MATERIAL"
scene["export"] = "40px icons; 36×40 walking overlays, idle/step A/step B. First four rows male, last four female."
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/"weapons.blend"),compress=True)

with tempfile.TemporaryDirectory(prefix=".sword-render-",dir=HERE) as temp:
    raw = Path(temp)/"raw.png"
    bpy.context.view_layer.update()
    for kind,root in weapons.items():
        center_z = .358 if kind=="iron" else .318
        frame(root.matrix_world @ Vector((0,0,center_z)),1.07,40,40,8)
        write_png(OUTPUT/f"sword-{kind}.png",render_sprite(raw))
    # Use each rig as a matte, including both shields, so the far hand, hair
    # and cuirass naturally hide the sword. Keep both silhouettes in one atlas.
    with bpy.data.libraries.load(str(HERE/"actors.blend")) as (src,dest):
        dest.objects = list(src.objects)
    rigs = [bpy.data.objects[name] for name in ("01 Chamomile traveler","04 Rosehip traveler")]
    matte = bpy.data.materials.new("Temporary actor and shield holdout")
    matte.diffuse_color = (.001,1.,.001,1.)
    occluders = []
    for rig in rigs:
        rig.location = (0,0,0)
        meshes = []
        for obj in [rig,*rig.children_recursive]:
            scene.collection.objects.link(obj)
            if obj.type=="MESH":
                obj.data.materials.clear()
                obj.data.materials.append(matte)
                meshes.append(obj)
        occluders.append(meshes)
    frame((0,0,.700),1.65,36,40,16)
    for kind,sword in weapons.items():
        for other,root in weapons.items():
            for obj in root.children_recursive:
                obj.hide_render = other!=kind
        atlas = np.zeros((320,108,4),dtype=np.uint8)
        for index,rig in enumerate(rigs):
            for who,meshes in enumerate(occluders):
                for obj in meshes:
                    obj.hide_render = who!=index
            torso = next(o for o in rig.children if "torso" in o.name)
            arms = [o for o in torso.children if "sleeve pivot" in o.name]
            legs = [o for o in rig.children if "boot pivot" in o.name]
            sword.parent = next(arm for arm in arms if arm.location.x<0)
            sword.location = (-.015,-.117,-.230)
            rest_angles = (30,-23,1) if kind=="iron" else (34,-27,-3)
            sword.rotation_euler = tuple(math.radians(n) for n in rest_angles)
            for row,facing in enumerate((0,-90,90,180),index*4):
                for col,stride in enumerate((0,-1,1)):
                    rig.rotation_euler[2] = math.radians(facing)
                    torso.location.z = .025 if stride else 0
                    for arm in arms:
                        arm.rotation_euler[0] = stride*(1 if arm.location.x>0 else -1)*.24
                    for leg in legs:
                        step = stride*(1 if leg.location.x>0 else -1)
                        leg.location.y = step*.111
                        leg.location.z = .042 if step<0 else 0
                    for obj in torso.children_recursive:
                        if obj.get("braid_swing"):
                            obj.rotation_euler[0] = stride*.14
                    atlas[row*40:(row+1)*40,col*36:(col+1)*36] = render_sprite(raw,occluded=True)
        write_png(OUTPUT/f"blade-{kind}.png",atlas)
