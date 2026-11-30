"""Run with Blender --background --python props_source.py to rebuild the field props."""
import math
from pathlib import Path

import bpy
from mathutils import Vector


HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "assets" / "props"
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
palette = {}


def material(hex_color):
    if hex_color not in palette:
        values = [int(hex_color[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        linear = [c / 12.92 if c < 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in values]
        mat = bpy.data.materials.new(hex_color)
        mat.diffuse_color = (*linear, 1)
        mat.use_nodes = True
        shader = mat.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Base Color"].default_value = (*linear, 1)
        shader.inputs["Roughness"].default_value = .95
        shader.inputs["Specular IOR Level"].default_value = .08
        palette[hex_color] = mat
    return palette[hex_color]


def finish(obj, name, color):
    obj.name = name
    obj.data.materials.append(material(color))
    return obj


def cube(name, xyz, size, color):
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz)
    obj = bpy.context.object
    obj.dimensions = size
    return finish(obj, name, color)


def cone(name, xyz, r1, r2, height, color, n=6):
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r1, radius2=r2, depth=height, location=xyz)
    return finish(bpy.context.object, name, color)


def planter():
    cube("Oak planter", (0, 0, .18), (2.45, .87, .36), "835738")
    cube("Soil", (0, 0, .39), (2.28, .72, .08), "533f35")
    for x in [-1, -.66, -.28, .08, .47, .88]:
        for j, y in enumerate([-.17, .15]):
            z = .6 + .13 * (1 + math.cos(8*x+j))
            cone("Leaf", (x, y, .54), .17, .05, .38, "44934d", 5)
            color = "f9d26b" if j else ("e89ba1" if x > 0 else "f6efe1")
            cone("Bloom", (x, y, z), .18, .15, .14, color, 5)
    for x in [-1.04, 0, 1.04]:
        cube("Planter strap", (x, -.445, .2), (.1, .055, .33), "be925e")


def lantern():
    for z, radius, h, c in [(.10, .36, .20, "707c78"), (.30, .24, .28, "4d6060"),
                             (1.2, .105, 1.6, "574439"), (2.08, .28, .13, "39464a"),
                             (2.39, .235, .55, "ffdb80"), (2.73, .35, .16, "424f50")]:
        cone("Lantern", (0, 0, z), radius, radius, h, c, 4)
    cone("Copper cap", (0, 0, 2.91), .32, .04, .31, "83614a", 4)
    for x in [-.17, .17]:
        cube("Lamp ribs", (x, -.13, 2.4), (.05, .05, .57), "4b4a43")


def crystal():
    cone("Rock base", (0, 0, .15), .92, .71, .3, "444256")
    for x, y, height, radius, tilt, c in [
        (0, .08, 2.0, .35, -.08, "59bfdc"), (-.53, .04, 1.21, .27, -.40, "73b1d6"),
        (.48, -.06, 1.55, .28, .29, "8982e6"), (.09, -.48, .68, .22, .22, "90d8de")]:
        body = cone("Crystal prism", (x, y, height/2+.14), radius, radius*.82, height, c)
        body.rotation_euler.y = tilt
        cap = cone("Crystal point", (x+math.sin(tilt)*height*.51, y, height+.29), radius*.82, 0, .44, c)
        cap.rotation_euler.y = tilt


def boulder():
    for x, y, r, h, c in [(-.4, .13, .67, .99, "677181"), (.49, .09, .41, .65, "737785"),
                           (.05, -.32, .5, .51, "515c71"), (.86, -.25, .21, .32, "7b8391")]:
        cone("Stone", (x,y,h*.40), r, r*.52, h*.8, c, 5)
        cone("Stone top", (x,y,h*.87), r*.52, .14, h*.15, c, 5)


scene.render.engine = "CYCLES"
scene.cycles.samples = 10
scene.cycles.use_denoising = False
scene.render.threads_mode = "FIXED"
scene.render.threads = 4
scene.render.film_transparent = True
scene.render.filter_size = .38
scene.view_settings.view_transform = "Standard"
world = bpy.data.worlds.new("Soft daylight")
scene.world = world
world.use_nodes = True
world.node_tree.nodes.get("Background").inputs[1].default_value = .74
world.node_tree.nodes.get("Background").inputs[0].default_value = (.78, .85, 1, 1)
bpy.ops.object.light_add(type="SUN", location=(-4, -6, 8))
sun = bpy.context.object
sun.rotation_euler = Vector((.52, .7, -1)).to_track_quat("-Z", "Y").to_euler()
sun.data.energy = 3.2
sun.data.angle = .04
bpy.ops.object.camera_add()
camera = bpy.context.object
camera.data.type = "ORTHO"
scene.camera = camera
scene.render.image_settings.color_mode = "RGBA"
scene.render.resolution_percentage = 100

for i, (name, build, width, height, span, aim) in enumerate([
    ("flowers", planter, 44, 24, 2.8, .4), ("lamp", lantern, 21, 43, 3.64, 1.45),
    ("crystal", crystal, 32, 39, 2.95, 1.12), ("boulder", boulder, 38, 25, 2.7, .43)
]):
    before = set(scene.objects)
    build()
    for obj in set(scene.objects) - before:
        obj.location.x += i * 12
    target = Vector((i*12, 0, aim))
    camera.location = target + Vector((.7, -9, 5.8))
    camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.ortho_scale = span
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.filepath = str(OUT / (name + ".png"))
    bpy.ops.render.render(write_still=True)

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(HERE / "props.blend"), compress=True)
