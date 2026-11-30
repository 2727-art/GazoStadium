"""Bake the town's shadow atlas from its editable orthographic Blender models.

Run after rebuilding town.blend:
    blender --background --factory-startup --python quest/art/town_shadows_source.py

The atlas stores cropped, ground-plane projections, including independently
lit mirrored trees. Offsets in the generated JS are relative to the sprite's
bottom center. No renderer, display, network connection or extra package needed.
"""
import json
from pathlib import Path
import struct
import zlib

import bpy
import numpy as np


ART = Path(__file__).resolve().parent
TOWN = ART.parent / "assets" / "town"
SS = 2
PERIODS = ("morning", "day", "night")
# Horizontal and down-screen displacement per unit of world height, followed
# by the maximum shadow opacity. The light points the same way on mirrored art.
SUN = {"morning": (-.90, .34, 48), "day": (.38, .14, 40)}
MODELS = ("smithy", "cottage", "item-shop", "gate", "ranch-gate", "fountain", "cart",
          "tree", "tree-spring", "tree-autumn", "tree-autumn-gold", "tree-winter", "pine", "pine-winter","guild")


def geometry(collection):
    points, faces = [], []
    for obj in collection.objects:
        if obj.type != "MESH":
            continue
        mesh = obj.data
        mesh.calc_loop_triangles()
        offset = len(points)
        points.extend(tuple(obj.matrix_world @ vertex.co) for vertex in mesh.vertices)
        faces.extend(tuple(offset + i for i in tri.vertices) for tri in mesh.loop_triangles)
    return np.array(points), np.array(faces)


def contact_slice(vertices, faces, limit):
    """Clip intersecting triangles at ankle height to preserve each actual footing."""
    triangles = []
    zs = vertices[:, 2][faces]
    for face in faces[zs.min(axis=1) <= limit]:
        source = vertices[face]
        clipped = []
        previous = source[-1]
        for point in source:
            if (previous[2] <= limit) != (point[2] <= limit):
                t = (limit - previous[2]) / (point[2] - previous[2])
                clipped.append(previous + t * (point - previous))
            if point[2] <= limit:
                clipped.append(point)
            previous = point
        for i in range(1, len(clipped) - 1):
            triangles.append((clipped[0], clipped[i], clipped[i + 1]))
    return np.array(triangles)


def rasterize(triangles, low, size):
    """Union projected triangles at subpixel centers, then resolve coverage."""
    width, height = size
    mask = np.zeros((height * SS, width * SS), dtype=np.uint8)
    for triangle in (triangles - low) * SS:
        a, b, c = triangle
        left, top = np.floor(triangle.min(axis=0)).astype(int)
        right, bottom = np.ceil(triangle.max(axis=0)).astype(int)
        ab, ac = b - a, c - a
        det = ab[0] * ac[1] - ab[1] * ac[0]
        if right <= left or bottom <= top or abs(det) < 1e-8:
            continue
        y, x = np.ogrid[top:bottom, left:right]
        x, y = x + .5 - a[0], y + .5 - a[1]
        u = (x * ac[1] - y * ac[0]) / det
        v = (ab[0] * y - ab[1] * x) / det
        mask[top:bottom, left:right] |= (u >= 0) & (v >= 0) & (u + v <= 1)
    return mask.reshape(height, SS, width, SS).mean(axis=(1, 3))


def bake_frames(name):
    camera = bpy.data.objects[name + " | sprite camera"]
    width, height = struct.unpack(">II", (TOWN / (name + ".png")).read_bytes()[16:24])
    scale = max(width, height) / camera.data.ortho_scale
    basis = camera.matrix_world.to_3x3()
    right, up = np.array(basis.col[0]), np.array(basis.col[1])
    eye = np.array(camera.matrix_world.translation)
    vertices, faces = geometry(camera.users_collection[0])
    foot = contact_slice(vertices, faces, 1.7 / scale)

    def ground_coords(points):
        relative = points.copy()
        relative[..., 2] = 0
        relative -= eye
        return np.stack((relative @ right * scale + (width % 2) / 2,
                         -height / 2 - relative @ up * scale), axis=-1)

    elevations = np.maximum(vertices[:, 2:3], 0) * scale
    for mirrored in ([False, True] if name.startswith(("tree", "pine")) else [False]):
        sign = np.array([-1 if mirrored else 1, 1])
        footing = ground_coords(foot) * sign
        base = ground_coords(vertices) * sign
        for period in PERIODS:
            casts = []
            if period in SUN:
                dx, dy, strength = SUN[period]
                # Two rays gently soften distant canopy/roof edges; the feet
                # remain crisp because their projection converges at z = 0.
                for spread in (-.015, .015):
                    offsets = np.array([dx + spread, dy - spread])
                    casts.append((base + elevations * offsets)[faces])
            points = np.concatenate([footing, *casts]).reshape(-1, 2)
            low = np.floor(points.min(axis=0)).astype(int) - 2
            size = np.ceil(points.max(axis=0)).astype(int) + 2 - low
            contact = rasterize(footing, low, size)
            # A one-pixel ambient rim grounds toes and posts after the opaque
            # sprite covers the actual footprint. Night keeps only this contact.
            padded = np.pad(contact, 1)
            h, w = contact.shape
            rim = np.maximum.reduce([padded[y:y+h, x:x+w] for x, y in ((0,1),(2,1),(1,0),(1,2))])
            alpha = np.maximum(contact * 66, rim * 26)
            if casts:
                cast = sum(rasterize(tri, low, size) for tri in casts) / len(casts)
                alpha = np.maximum(alpha, strength * cast)
            values = np.rint(alpha / 4).astype(np.uint8)
            ys, xs = np.nonzero(values)
            x0, x1, y0, y1 = xs.min(), xs.max()+1, ys.min(), ys.max()+1
            yield (name + ("-flip" if mirrored else ""), period,
                   int(low[0]+x0), int(low[1]+y0), values[y0:y1, x0:x1])


def write_indexed_png(path, values):
    def chunk(tag, payload):
        return struct.pack(">I", len(payload)) + tag + payload + struct.pack(">I", zlib.crc32(tag+payload))

    height, width = values.shape
    entries = int(values.max()) + 1
    raw = b"".join(b"\0" + row.tobytes() for row in values)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" +
                     chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 3, 0, 0, 0)) +
                     chunk(b"PLTE", bytes((46,61,81)) * entries) +
                     chunk(b"tRNS", bytes(4*i for i in range(entries))) +
                     chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def export(frames):
    width = 512
    x = y = row_height = 0
    packed, layout = [], {}
    for name, period, dx, dy, values in sorted(frames, key=lambda f: -f[-1].shape[0]):
        h, w = values.shape
        if x + w > width:
            x, y, row_height = 0, y + row_height + 1, 0
        layout.setdefault(name, {})[period] = [x, y, w, h, dx, dy]
        packed.append((x, y, values))
        x += w + 1
        row_height = max(h, row_height)
    atlas = np.zeros((y + row_height, width), dtype=np.uint8)
    for x, y, values in packed:
        h, w = values.shape
        atlas[y:y+h, x:x+w] = values
    write_indexed_png(TOWN / "town-shadows.png", atlas)
    rows = []
    for name in sorted(layout):
        rects = [layout[name][period] for period in PERIODS]
        rows.append("  " + json.dumps(name) + ": " + json.dumps(rects, separators=(",", ":")) + ",")
    data = """// Generated by art/town_shadows_source.py. Source rectangle and offsets from the sprite's feet.
const frames = {
""" + "\n".join(rows) + """
};
const periodIndex = {morning:0, day:1, night:2};

export function townShadowFrame(spriteName, period, flipped=false) {
  const base = frames[spriteName] ? spriteName : spriteName?.replace(/-winter$/, '');
  const poses = (flipped && frames[base+'-flip']) || frames[base];
  return poses?.[periodIndex[period]];
}
"""
    (ART.parent / "town-shadow-frames.mjs").write_bytes(data.encode("utf-8"))


bpy.ops.wm.open_mainfile(filepath=str(ART / "town.blend"))
export(frame for model in MODELS for frame in bake_frames(model))
