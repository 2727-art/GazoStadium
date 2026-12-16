"""Render the bestiary models into a direction and palette atlas.

Run with Blender in background mode. Rows follow dungeon-battle.mjs, columns
are the four facing directions within each of the four encounter palettes.
Pass -- --grove to render the viper and fairy from grove-companions.blend.
"""
import math
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
import struct
import zlib

import bpy
import numpy as np
from mathutils import Vector

HERE = Path(__file__).resolve().parent
grove = "--grove" in sys.argv
sheet = "grove-companions" if grove else "companions"
bpy.ops.wm.open_mainfile(filepath=str(HERE / ("grove-companions.blend" if grove else "bestiary.blend")))
scene = bpy.context.scene
names = ["viper", "fairy"] if grove else ["01 Shizuku | springwater jelly", "02 Cavern bat | plumwing", "rat",
         "toadstool", "spider", "beetle", "wolf", "skeleton", "golem", "mage", "wyvern", "dragon"]
models = [bpy.data.objects[name] for name in names]
for obj in scene.objects:
    if obj.type == "MESH":
        root = obj
        while root.parent:
            root = root.parent
        obj.hide_render = root not in models

scene.frame_set(1)
scene.render.engine = "BLENDER_WORKBENCH"
scene.render.film_transparent = True
scene.display.render_aa = "OFF"
scene.render.resolution_percentage = 100
scene.render.resolution_x, scene.render.resolution_y = 32 * len(models), 32
camera = scene.camera
pitch = Vector((0, -10, 4.5))
center = Vector(((len(models)-1)*1.5, 0, 1.0))
camera.location = center + pitch
camera.rotation_euler = (-pitch).to_track_quat("-Z", "Y").to_euler()
camera.data.ortho_scale = 3 * len(models)
for i, model in enumerate(models):
    model.location = (i*3, 0, 0)
    if model.name in ("02 Cavern bat | plumwing", "wyvern", "dragon", "fairy"):
        model.scale *= .82


def tint(original, variant):
    if variant == 0:
        return original.copy()
    strength, sat, angle, brightness = [(0.80, 2.7, 158, 1), (.85, 3, 322, 1), (.9, 2.9, 242, 1.2)][variant-1]
    sepia = np.array([[.393,.769,.189],[.349,.686,.168],[.272,.534,.131]])
    lum = np.array([.213,.715,.072])
    cos, sin = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    hue = lum + cos*(np.eye(3)-lum) + sin*np.array([[-.213,-.715,.928],[.143,.140,-.283],[-.787,.715,.072]])
    matrix = hue @ (lum + sat*(np.eye(3)-lum)) @ (np.eye(3)*(1-strength) + strength*sepia)
    pixels = original.copy()
    pixels[:,:,:3] = np.rint(np.clip(original[:,:,:3] @ matrix.T * brightness, 0, 255))
    return pixels


def png(path, pixels):
    def chunk(kind, data):
        return struct.pack(">I", len(data))+kind+data+struct.pack(">I", zlib.crc32(kind+data))
    h, w, _ = pixels.shape
    data = b"".join(b"\0"+row.tobytes() for row in pixels)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">2I5B",w,h,8,6,0,0,0))
                     + chunk(b"IDAT",zlib.compress(data,9)) + chunk(b"IEND", b""))


atlas = np.zeros((32*len(models), 32*16, 4), dtype=np.uint8)
with TemporaryDirectory() as tmp:
    for facing, angle in enumerate((-.16, -math.pi/2+.16, math.pi/2-.16, math.pi+.16)):
        for model in models:
            model.rotation_euler.z = angle
        scene.render.filepath = str(Path(tmp)/"companions.png")
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(scene.render.filepath, check_existing=False)
        img.colorspace_settings.name = "Non-Color"
        raw = np.empty(scene.render.resolution_x*32*4, dtype=np.float32)
        img.pixels.foreach_get(raw)
        bpy.data.images.remove(img)
        strip = np.rint(np.clip(raw.reshape(32,-1,4)[::-1],0,1)*255).astype(np.uint8)
        for i, model in enumerate(models):
            cell = strip[:,i*32:(i+1)*32]
            yy, xx = np.nonzero(cell[:,:,3] > 127)
            cell = cell[yy.min():yy.max()+1,xx.min():xx.max()+1]
            sprite = np.zeros((32,32,4), dtype=np.uint8)
            h,w = cell.shape[:2]
            left = (32-w)//2
            sprite[31-h:31,left:left+w] = cell
            mask = sprite[:,:,3] > 127
            outline = mask.copy()
            for axis in (0,1):
                for delta in (-1,1):
                    outline |= np.roll(mask,delta,axis)
            for variant in range(4):
                column = (variant*4+facing)*32
                colored = tint(sprite,variant)
                colored[outline & ~mask] = (40,39,53,255)
                atlas[32*i:32*(i+1),column:column+32] = colored
png(HERE.parent/"assets"/"actors"/(sheet+".png"), atlas)
