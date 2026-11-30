"""Blender background export for the two inhabitants of the crystal caves."""
import math
import struct
import tempfile
import zlib
from pathlib import Path

import bpy
from mathutils import Vector
import numpy as np

HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parent / "assets" / "monsters"
OUTPUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def paint(name, color, opacity=1):
    mat = bpy.data.materials.new(name)
    rgb = [int(color[i:i+2], 16) / 255 for i in (0, 2, 4)]
    linear = [c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4 for c in rgb]
    mat.diffuse_color = (*linear, 1)
    mat.use_nodes = True
    surface = mat.node_tree.nodes["Principled BSDF"]
    surface.inputs["Base Color"].default_value = (*linear, 1)
    surface.inputs["Alpha"].default_value = opacity
    surface.inputs["Roughness"].default_value = .46
    return mat


aqua = paint("Glacier jelly", "59d9ce", .88)
dark_aqua = paint("Deep water", "258995", .92)
mint = paint("Foam on glass", "b4ffdd")
amber = paint("Cave amber", "ffd083")
ink = paint("Midnight ink", "263040")
cheek = paint("Warm coral", "f19b80")
plum = paint("Plum velour", "664578")
orchid = paint("Mulberry membrane", "ba679a")
berry = paint("Purple shadow", "8e4f87")
fur = paint("Butterscotch fur", "f3d4a3")
ivory = paint("Ivory tooth", "fff4ce")


def pivot(name, owner, xyz):
    obj = bpy.data.objects.new(name, None)
    scene.collection.objects.link(obj)
    obj.parent = owner
    obj.location = xyz
    obj.empty_display_size = .12
    return obj


def ellipsoid(name, owner, xyz, size, material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8)
    obj = bpy.context.object
    obj.name = name
    obj.parent = owner
    obj.location = xyz
    obj.scale = size
    obj.data.materials.append(material)
    return obj


def mesh(name, owner, points, faces, materials, indices=()):
    data = bpy.data.meshes.new(name)
    data.from_pydata(points, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.parent = owner
    for mat in materials:
        data.materials.append(mat)
    for polygon, idx in zip(data.polygons, indices):
        polygon.material_index = idx
    return obj


def drop(name, owner, rings, material):
    sides = 12
    points = [(cx+rx*math.cos(i*2*math.pi/sides), cy+ry*math.sin(i*2*math.pi/sides), z)
              for cx, cy, z, rx, ry in rings for i in range(sides)]
    faces = [tuple(reversed(range(sides)))]
    for j in range(len(rings)-1):
        for i in range(sides):
            a = j*sides+i
            b = j*sides+(i+1)%sides
            faces.append((a, b, b+sides, a+sides))
    faces.append(tuple(range(len(points)-sides, len(points))))
    return mesh(name, owner, points, faces, [material])


def pose(obj, prop, first, second):
    for frame, value in [(1, first), (9, second), (17, first)]:
        setattr(obj, prop, value)
        obj.keyframe_insert(data_path=prop, frame=frame)


gel = pivot("01 Shizuku | springwater jelly", None, (-2, 0, 0))
body = pivot("Bell and crest | breathing", gel, (0, 0, 0))
drop("Fluted jelly bell", body, [
    (0, 0, .17, .78, .55), (0, 0, .35, 1.02, .71), (-.03, 0, .79, .87, .62),
    (-.07, 0, 1.07, .57, .43), (-.05, 0, 1.19, .26, .22), (0, 0, 1.22, .04, .05)
], aqua)
for x, y, scale in [(-.67,-.21,.32),(0,-.44,.44),(.63,-.22,.36)]:
    ellipsoid("Lobed jelly foot", body, (x,y,.20), (scale,.38,.18), dark_aqua)
drop("Curved springwater plume", body, [
    (-.05,.06,1.04,.17,.13),(.15,.05,1.24,.25,.17),(.39,.04,1.48,.21,.15),
    (.45,.04,1.66,.10,.08),(.42,.04,1.76,.02,.02)
], aqua)
ellipsoid("Long window glint", body, (-.39,-.45,1.00), (.23,.055,.083), mint).rotation_euler.y = -.48
ellipsoid("Light in droplet", body, (.35,-.094,1.53), (.065,.037,.09), mint)
for side in (-1, 1):
    ellipsoid("Obsidian eye", body, (side*.25,-.64,.64), (.092,.069,.13), ink)
    ellipsoid("Blush through jelly", body, (side*.46,-.58,.51), (.124,.039,.055), cheek)
ellipsoid("Ripple mouth", body, (0,-.71,.47), (.084,.047,.046), dark_aqua)
pose(body, "scale", (1,1,1), (1.07,1.04,.86))

bat = pivot("02 Cavern bat | plumwing", None, (2,0,0))
bob = pivot("Body in flight", bat, (0,0,0))
ellipsoid("Velvet body", bob, (0,0,.88), (.41,.35,.49), plum)
ellipsoid("Buff ruff", bob, (0,-.21,.91), (.34,.21,.29), fur)
ellipsoid("Round head", bob, (0,-.035,1.28), (.49,.40,.41), plum)
ellipsoid("Cream facial disk", bob, (0,-.34,1.26), (.405,.20,.30), fur)
for side in (-1, 1):
    ear_pts = [(side*.19,-.08,1.46),(side*.35,-.23,1.49),(side*.54,.02,2.02),
               (side*.43,.14,1.48),(side*.27,.15,1.45)]
    mesh("Angular ear", bob, ear_pts, [(0,1,2),(1,3,2),(3,4,2),(4,0,2),(0,4,3,1)], [plum])
    mesh("Warm ear lining", bob, [(side*.27,-.14,1.54),(side*.37,-.16,1.55),(side*.49,-.036,1.88)],
         [(0,1,2)], [orchid])
    ellipsoid("Dark eye", bob, (side*.202,-.52,1.33), (.105,.090,.13), ink)
    ellipsoid("Amber eye glint", bob, (side*.202-.024,-.588,1.37), (.028,.022,.033), amber)
    mesh("Tiny fang", bob, [(side*.090,-.545,1.16),(side*.19,-.532,1.16),(side*.126,-.542,1.01)],
         [(0,1,2)], [ivory])
    ellipsoid("Amber toes", bob, (side*.16,-.035,.47), (.101,.11,.074), amber)
    wing = pivot("Left wing" if side<0 else "Right wing", bob, (side*.28,0,1.15))
    # The scalloped edge and faceted membrane share the same radial finger bones.
    tips = [(0,0,0),(.46,.01,.43),(1.22,.065,.55),(1.10,.035,.17),(.88,-.01,.03),
            (.79,-.025,-.21),(.59,-.06,-.13),(.42,-.08,-.30),(.20,-.09,-.20),(.02,-.05,-.32)]
    points = [(side*x,y,z) for x,y,z in tips] + [(side*.50,-.13,.23)]
    mesh("Pleated wing",wing,points,[(10,i,(i+1)%10) for i in range(10)],
         [plum,orchid,berry], [0,0,1,1,2,1,2,1,2,0])
    pose(wing, "rotation_euler", (0,-side*.18,0), (0,side*.46,0))
ellipsoid("Heart nose", bob, (0,-.565,1.19), (.093,.072,.067), plum)
pose(bob, "location", (0,0,.09), (0,0,-.03))

scene.frame_start, scene.frame_end = 1, 16
scene.render.fps = 12
scene.frame_set(1)
bpy.ops.object.camera_add()
camera = bpy.context.object
camera.name = "Sprite portrait camera"
camera.data.type = "ORTHO"
scene.camera = camera
scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.light = "STUDIO"
scene.display.shading.studio_light = "paint.sl"
scene.display.shading.color_type = "MATERIAL"
scene.display.shading.show_specular_highlight = False
scene.display.shading.show_shadows = False
scene.display.render_aa = "FXAA"
scene.render.film_transparent = True
scene.view_settings.view_transform = "Standard"
scene.render.resolution_percentage = 100
scene.render.image_settings.color_mode = "RGBA"


def aim(x, z, span, width, height):
    target = Vector((x,0,z))
    camera.location = target + Vector((.78,-9,2.8))
    camera.rotation_euler = (target-camera.location).to_track_quat("-Z","Y").to_euler()
    camera.data.ortho_scale = span
    scene.render.resolution_x, scene.render.resolution_y = width,height


def sprite(raw, jelly):
    scene.render.filepath = str(raw)
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(str(raw), check_existing=False)
    img.colorspace_settings.name = "Non-Color"
    samples = np.empty(96*96*4, dtype=np.float32)
    img.pixels.foreach_get(samples)
    bpy.data.images.remove(img)
    pixels = np.rint(np.clip(samples.reshape(96,96,4)[::-1],0,1)*255).astype(np.uint8)
    small = pixels[1::3,1::3].copy()
    face = (pixels[:,:,3].reshape(32,3,32,3).mean(axis=(1,3))>95) & (small[:,:,3]>80)
    small[~face] = 0
    small[face,3] = 255
    if jelly:
        water = face & (small[:,:,1].astype(int)>small[:,:,0].astype(int)+28)
        small[water,3] = 225
    edge = face.copy()
    edge[1:] |= face[:-1]
    edge[:-1] |= face[1:]
    edge[:,1:] |= face[:,:-1]
    edge[:,:-1] |= face[:,1:]
    small[edge & ~face] = (34,53,66,255) if jelly else (45,35,53,255)
    return small


def png(path, rgba):
    def chunk(kind, data):
        return struct.pack(">I",len(data)) + kind + data + struct.pack(">I",zlib.crc32(kind+data))
    h,w,_ = rgba.shape
    rows = b"".join(b"\0"+row.tobytes() for row in rgba)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR",struct.pack(">2I5B",w,h,8,6,0,0,0))
                     + chunk(b"IDAT",zlib.compress(rows,9)) + chunk(b"IEND",b""))


aim(0,.96,7.7,330,128)
bpy.context.preferences.filepaths.save_version = 0
bpy.context.preferences.filepaths.file_preview_type = "NONE"
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=="VIEW_3D":
            area.spaces.active.region_3d.view_perspective = "CAMERA"
            area.spaces.active.shading.color_type = "MATERIAL"
scene["animation"] = "Idle poses at frames 1 and 9. Exported as two adjacent 32px sprites."
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/"monsters.blend"), compress=True)
with tempfile.TemporaryDirectory(prefix=".cave-creatures-",dir=HERE) as scratch:
    for name, x, z, span in [("gel",-2,.91,2.41),("bat",2,1.08,3.36)]:
        aim(x,z,span,96,96)
        frames = []
        for frame in (1,9):
            scene.frame_set(frame)
            frames.append(sprite(Path(scratch)/"render.png", name=="gel"))
        png(OUTPUT/(name+".png"), np.concatenate(frames,axis=1))
