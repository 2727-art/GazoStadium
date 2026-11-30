"""Bake the cavern's seamless stone and orthographic pixel-art wall fittings.

    blender -b --factory-startup --python quest/art/cavern_source.py

Dimensions in the mesh builders are sprite pixels. The editable Blender scene
uses the same vertices and materials as the small software orthographic bake.
"""
import math
from pathlib import Path
import random
import struct
import zlib

import bpy
import numpy as np
from mathutils import Vector


ART = Path(__file__).resolve().parent
OUT = ART.parent / 'assets' / 'dungeon' / 'cavern.png'
PERIOD = 128


def rgb(hex_value):
    return tuple(bytes.fromhex(hex_value))


def chipped_planes(kind):
    """Cell boundaries follow bent, staggered bedding through the tile repeats."""
    floor = kind == 'floor'
    rng = random.Random(1986 if floor else 5942)
    nx, ny = (5, 7) if floor else (4, 5)
    yy, xx = np.mgrid[0:PERIOD, 0:PERIOD]
    phase = np.pi * 2 / PERIOD
    u = xx + 2.5 * np.sin(phase * (yy * 3 + xx)) + 1.8 * np.cos(phase * (yy + xx * 2))
    v = yy + 2.0 * np.sin(phase * (xx * 2 - yy)) + .75 * np.cos(phase * (xx * 4 + yy))
    distances, centers, inks = [], [], []
    colors = (['62757a', '67787b', '65787b', '68797b', '607477', '687b7c'] if floor else
              ['253345', '2b3749', '2a3748', '263444', '2c394b', '293647'])
    for j in range(ny):
        for i in range(nx):
            x = (i + .45 * (j % 2) + rng.uniform(.20, .70)) * PERIOD / nx
            y = (j + rng.uniform(.22, .68)) * PERIOD / ny
            dx = (u - x + PERIOD / 2) % PERIOD - PERIOD / 2
            dy = (v - y + PERIOD / 2) % PERIOD - PERIOD / 2
            distances.append(np.hypot(dx * .82, dy * 1.39))
            centers.append((x, y))
            inks.append(rgb(rng.choice(colors)))
    distances = np.stack(distances)
    near = np.argmin(distances, axis=0)
    first, second = np.partition(distances, 1, axis=0)[:2]
    seam = second - first
    stone = np.array(inks, dtype=float)[near]
    grain = np.sin(phase * (3 * xx + 4 * yy)) + np.sin(phase * (xx - 5 * yy))
    flakes = grain + .6 * np.cos(phase * (xx + yy))
    relief = np.where(seam < 1.5, -4, 0) if floor else np.where(seam < 2.4, -5, 0)
    # Many joints have weathered level with the floor. Only a few retain a lip.
    open_joint = ((near * 5 + 9) % 11 < (4 if floor else 6)) & (grain < 1.2)
    relief += ((seam < 1.0) & open_joint) * (-9 if floor else -5)
    forward_edge = (near != np.roll(near, 1, axis=0)) & (grain > -.12)
    relief += forward_edge * (7 if floor else 4)
    relief += (flakes > 1.40) * 2 - (flakes < -1.15) * 2
    if not floor:
        # Broken caprock cleaves into large, angular planes. The eroded left
        # bevel catches bluish skylight; the underside of each shelf is dark.
        center = np.array(centers)[near]
        dx = (u - center[..., 0] + PERIOD / 2) % PERIOD - PERIOD / 2
        dy = (v - center[..., 1] + PERIOD / 2) % PERIOD - PERIOD / 2
        shoulder = dy + .45 * dx
        cut = (near * 7 % 11 - 5) * .7
        relief += ((shoulder < cut - 3.5) & (seam < 11)) * 6
        relief += ((dx - dy * .67 < -3) & (shoulder < cut) & (seam < 8)) * 3
        relief -= ((shoulder > cut + 2.7) & (seam > 1)) * 3
        relief -= ((dx > 3) & (shoulder > cut) & (seam < 7)) * 3
        stone[..., 1] += ((near % 7 == 0) & (shoulder < cut)) * 4
    stone += relief[..., None]
    # Long flat waterproof laminae, spaced, short and slightly bent.
    for _ in range(32 if floor else 28):
        x, y = rng.randrange(PERIOD), rng.randrange(PERIOD)
        length, jog = rng.randint(3, 11), rng.randint(1, 4)
        sign = rng.choice([-1, 1])
        for t in range(length):
            rise = sign * int(t >= jog) if length >= 5 else 0
            stone[(y + rise) % PERIOD, (x + t) % PERIOD] += rng.choice([2, 3, 4])
    if floor:
        # Damp, silty depressions collect along the same weathered joints.
        # Wrap the pattern so an old floor keeps its continuous surface.
        wet = grain + 1.4 * np.sin(phase * (xx + 2 * yy + 12))
        stone += np.maximum(wet - .25, 0)[..., None] * np.array([-4.2, -3.3, -2.8])
        stone += np.maximum(-wet - .7, 0)[..., None] * np.array([2.1, .6, -1.4])
        for _ in range(8):
            x, y = rng.randrange(PERIOD), rng.randrange(PERIOD)
            side = rng.choice([-1, 1])
            for j in range(rng.randrange(6, 21)):
                x = (x + side) % PERIOD
                y = (y + rng.choice([0, 0, 0, 1, 1, -1])) % PERIOD
                if j % 7 != 4:
                    stone[y,x] -= [12, 13, 13]
                    stone[(y+1) % PERIOD,x] += [3, 3, 2]
    return np.clip(stone, 0, 255).astype(np.uint8)


def cliff_face():
    """Three irregular, continuous sediment beds, lit from the upper left."""
    yy, xx = np.mgrid[0:20, 0:128]
    wave = np.pi * 2 / 128
    first = (5 + 1.5 * np.sin(wave * xx * 2) + np.cos(wave * (xx * 5 + 28))).astype(int)
    second = (13.5 + 1.4 * np.sin(wave * (xx * 2 + 17)) + 1.4 * np.cos(wave * (xx * 3 + 5))).astype(int)
    image = np.zeros((20, 128, 3), dtype=float)
    rng = random.Random(32)
    for bed, cuts in enumerate(([4, 22, 47, 60, 93, 115], [13, 42, 65, 83, 108], [3, 30, 62, 95, 122])):
        upper = (np.zeros_like(xx), first, second)[bed]
        lower = (first, second, np.full_like(xx, 20))[bed]
        layer = (yy >= upper) & (yy < lower)
        incline = (yy - upper) * (.49 if bed != 1 else -.42)
        phase_x = (xx + incline + 1.5 * np.sin(wave * (xx + yy * 4))) % PERIOD
        ink = np.array(rgb(['546477', '435468', '354657'][bed]))
        delta = np.zeros_like(xx)
        for i, cut in enumerate(cuts):
            width = (cuts[(i + 1) % len(cuts)] - cut) % PERIOD
            within = (phase_x - cut) % PERIOD
            value = rng.randint(-3, 4)
            delta += ((within < width) * value + (within < 1.6) * -14
                      + ((within >= 1.6) & (within < 3.3)) * 5)
        delta += (yy == upper) * (12 if bed == 0 else 5)
        delta += (yy == lower - 1) * -13 + (yy == lower - 2) * -5
        delta += (np.sin(wave * (2 * xx + yy * 7)) > .75) * 2
        image[layer] = (ink + delta[..., None])[layer]
    # Water follows a handful of irregular seams. Algae darken their shoulders,
    # and damp stone picks up a green cast along the top of the exposed face.
    damp = np.sin(wave*(xx*3+yy*2))+.8*np.cos(wave*(xx*5-yy))+.5*np.sin(wave*(xx+yy))
    image += (np.maximum(damp-.6,0)*np.clip(1.1-yy/24,.1,1))[...,None]*[-8,-3,-8]
    moss = (yy <= first+1) & (damp>1.24) & (np.sin(wave*(xx*12+yy*3))>-.38)
    image[moss] += [2,6,-8]
    for start,cut in [(10,7),(55,12),(95,9)]:
        for k in range(cut):
            x=(start+k//4+(1 if 4<=k<8 else 0)) % PERIOD
            y=3+k
            image[y,x] -= [7,8,9]
            if k<cut-2 and k%3: image[y,(x+1)%PERIOD] += [2,3,2]
    return np.clip(image, 0, 255).astype(np.uint8)


# x is screen right, -y is the front of a fixture, z is height. Cross sections
# are authored in x/z. Keeping the rear face flat lets each piece hug the rock.
def extrusion(name, outline, near, far, color):
    # Extrude a consistently outward-wound closed mesh for Blender editing.
    outline = list(outline)
    winding = sum(x * outline[(i+1) % len(outline)][1] - z * outline[(i+1) % len(outline)][0]
                  for i, (x,z) in enumerate(outline))
    if winding < 0:
        outline.reverse()
    front = [(x, near, z) for x, z in outline]
    back = [(x, far, z) for x, z in outline]
    n = len(front)
    faces = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
    faces.extend(((i + 1) % n, i, i + n, (i + 1) % n + n) for i in range(n))
    return name, front + back, faces, color


def box(name, x, z, w, h, depth, color, offset=0):
    return extrusion(name, [(x, z), (x+w, z), (x+w, z+h), (x, z+h)],
                     -depth-offset, -offset, color)


def plate(name, shape, depth, color, offset=0):
    return extrusion(name, shape, -depth-offset, -offset, color)


def link(name, a, b, width, depth, color, offset=0):
    dx, dz = b[0]-a[0], b[1]-a[1]
    length = math.hypot(dx, dz)
    u, v = -dz / length * width / 2, dx / length * width / 2
    return plate(name, [(a[0]+u,a[1]+v), (a[0]-u,a[1]-v),
                        (b[0]-u,b[1]-v), (b[0]+u,b[1]+v)], depth, color, offset)


def arch_points(x, z, rx, rz, count):
    return [(x + rx * math.cos(t * math.pi / count), z + rz * math.sin(t * math.pi / count))
            for t in range(count+1)]


def niche():
    # A memorial niche with a shallow scallop and a stepped basalt sill.
    pieces = []
    arch = arch_points(20, 14, 13.5, 14, 10)
    pieces.append(plate('Recess shade', [(6.5,4), (33.5,4), *arch], .6, '273b49'))
    inner = arch_points(20, 14, 9, 9, 10)
    pieces.append(plate('Weathered back', [(11,6), (29,6), *inner], .7, '344c55', .2))
    for side in [0, 1]:
        x = 3.5 if side == 0 else 32.3
        for j in range(2):
            pieces.append(box('Jamb stone', x + j * .25, 4 + j * 5.2, 4.4, 4.9, 3.5,
                              ('607379','566970')[(side+j) % 2]))
    outside = arch_points(20, 14.1, 16.3, 16.6, 9)
    inside = arch_points(20, 14.1, 11.5, 11.8, 9)
    for i in range(9):
        points = np.array([inside[i], outside[i], outside[i+1], inside[i+1]])
        center = points.mean(axis=0)
        points = center + (points - center) * .94
        pieces.append(plate('Arch keystone' if i==4 else 'Chipped voussoir', points,
                            4.5 if i==4 else 3.2, ['68797b','61747a','72817e'][i%3]))
    for i in [-1, 0, 1]:
        pieces.append(link('Fan relief', (20, 8), (20+i*6.4, 16.5-abs(i)*2),
                           .9, .7, '657874', 1))
    pieces.extend([box('Sill base', 4, 3, 32, 2.8, 4, '445961'),
                   box('Sill lip', 2.4, 5.1, 35, 1.9, 5, '788381')])
    return pieces


def sconce():
    pieces = [plate('Hammered backplate', [(7,3),(13,3),(15,6),(15,15),(12,18),
                     (8,18),(5,15),(5,6)], 1.8, '394551'),
              box('Forged bracket',9,5,2.2,9,5.4,'876950'),
              plate('Brazier bowl',[(4,13),(16,13),(13,9),(10,8),(7,9)],2.5,'aa744e',3.9),
              plate('Outer flame',[(5.8,14),(5.7,19),(7.7,17.9),(8,24.2),(10,27.2),
                    (10.4,23.3),(12.2,21.6),(12,29),(14.2,24.4),(14.8,20),(13.8,15.5),
                    (12.7,13.2),(8,13)],.8,'e58149',4),
              plate('Golden flame',[(7.1,14.1),(8.1,18.7),(10.2,19.1),(11,24.3),
                    (12.6,21.3),(13.3,17),(12.3,14)],.8,'ffc275',5),
              plate('Flame heart',[(9,14),(8.8,17.3),(10.5,16.8),(11.6,20.1),
                    (12.2,17),(11.4,14)],.6,'fff0b3',6),
              box('Bronze rim',3.5,13.3,13,1.65,1.2,'d9a46e',6.2),
              box('Rim bevel',4.7,14.7,4,1,1,'edd195',6.2)]
    return pieces


def roots():
    stems = [[(3,23),(12,21),(18,17),(24,16),(29,12),(36,10)],
             [(13,21),(13,16),(16,13),(15,8)], [(18,17),(19,12),(21,9),(20,4)],
             [(25,16),(28,16),(35,14)], [(28,12),(27,9),(29,6)],
             [(15,13),(12,12),(10,9)], [(33,11),(34,8),(36,6)]]
    parts = []
    for i, path in enumerate(stems):
        for j, (a, b) in enumerate(zip(path, path[1:])):
            w = (2.8 if i==0 else 1.7) * (1 - j / (len(path)+1))
            parts.append(link('Dry hanging root', a, b, w, max(.8,w),
                              ['7d7867','817c68','787966'][i%3]))
    return parts


def seal():
    pieces = [plate('Basalt cartouche', [(3,5),(7,2),(25,2),(29,6),(29,17),
                   (25,20),(7,20),(3,17)],1.6,'435b65'),
              box('Weathered moulding',4,19,24,1.6,2.5,'758180'),
              box('Lower moulding',6,3,20,1.3,2.1,'586e73')]
    for x in [6.5,24.5]:
        pieces.append(box('Bronze pin',x,10.5,1.4,1.5,2.5,'9a987b'))
    points = [(16,18),(20.7,11.5),(16,5),(11.3,11.5),(16,18)]
    for a,b in zip(points,points[1:]):
        pieces.append(link('Pilgrim seal',a,b,1.2,1.5,'84958d',1.4))
    pieces.append(box('Seal center',15,10.4,2,2,1.6,'a4ac96',1.4))
    return pieces


def splinter(name, x, z, width, height, angle, depth, color, offset, rng):
    """A hand-sized block or stone flake, chipped around an off-centre face."""
    corners = [(-.50,-.18),(-.33,-.50),(.23,-.47),(.49,-.21),
               (.46,.26),(.20,.47),(-.27,.50),(-.50,.28)]
    a = math.radians(angle)
    def point(u,v):
        dx,dz = u*width,v*height
        return (x+dx*math.cos(a)-dz*math.sin(a),z+dz*math.cos(a)+dx*math.sin(a))
    corners = [(u+rng.uniform(-.055,.055),v+rng.uniform(-.055,.055)) for u,v in corners]
    outer = [point(u,v) for u,v in corners]
    inner = [point(u*.72-.045,v*.63-.025) for u,v in corners]
    verts = [(px,-offset,pz) for px,pz in outer] + [(px,-offset-depth,pz) for px,pz in inner]
    faces = [tuple(range(7,-1,-1)), tuple(range(8,16))]
    faces += [(i,(i+1)%8,(i+1)%8+8,i+8) for i in range(8)]
    return name,verts,faces,color


def ivy_leaf(x, z, size, turn, depth, color):
    # A folded, pointed ivy leaf. The lobes and midrib take light on different planes.
    outline = [(0,0),(-.63,-.02),(-.45,-.39),(-.75,-.48),(-.37,-.68),
               (0,-1.20),(.39,-.63),(.72,-.41),(.40,-.36),(.54,.08)]
    sn,cs = math.sin(turn),math.cos(turn)
    def vertex(u,v,fold):
        return (x+size*(u*cs-v*sn), -depth-fold, z+size*(v*cs+u*sn))
    verts = [vertex(u,v,0) for u,v in outline]
    verts.append(vertex(.015,-.46,size*.31))
    faces = [(i,(i+1)%len(outline),len(outline)) for i in range(len(outline))]
    return 'Folded ivy leaf',verts,faces,color


def creepers(width, height, dense):
    rng = random.Random(3147 if dense else 7428)
    if dense:
        spines = [[(3,29),(12,35),(24,32),(33,37),(44,31),(55,34),(61,31)],
                  [(10,33),(9,25),(14,21),(12,16),(14,10)],
                  [(21,33),(26,28),(22,25),(25,18),(20,14),(23,8),(21,4)],
                  [(34,34),(32,29),(36,23),(33,19)],
                  [(44,32),(49,27),(46,23),(51,18),(48,12),(50,7)],
                  [(53,32),(56,27),(54,23)]]
    else:
        spines = [[(3,36),(12,41),(16,38),(24,41),(30,36),(39,38),(44,34)],
                  [(13,39),(10,34),(14,30),(10,26),(12,23)],
                  [(23,39),(28,34),(23,29),(25,25),(20,21),(23,15),
                   (21,11),(24,7),(21,3)],
                  [(31,36),(34,31),(30,27),(34,22),(32,17)],
                  [(39,37),(41,33),(39,30)]]
    leaves = ['49634c','526b4b','5b734e','62794d','6f8253','78885a','8b9464']
    pieces = []
    for j in range(10 if dense else 6):
        # Damp moss on the lip gives the curtain of leaves a solid attachment.
        x = 5 + j*(width-10)/(9 if dense else 5)
        z = height - (8 if dense else 10) + 2.9*math.sin(j*1.8)
        pieces.append(splinter('Mossy capstone',x,z,rng.uniform(7,13),rng.uniform(4.4,7.5),
                               rng.uniform(-13,12),2.4,rng.choice(['3b5147','40574b','485d4d']),.1,rng))
    for i,path in enumerate(spines):
        for j,(a,b) in enumerate(zip(path,path[1:])):
            width0 = max(.8, (3 if i == 0 else 2.4)-j*.20)
            pieces.append(link('Clinging runner',a,b,width0,1.3,'6c6850' if i==0 else '59634d',1.8))
            if i==0 or j<len(path)-2:
                # Thin secondary shoot for a few clasping roots under the leaves.
                x,z=b
                pieces.append(link('Aerial root',b,(x+rng.choice([-3,3]),z-rng.uniform(3,5)),
                                   .85,.7,'8a8060',2.0))
            distance=math.dist(a,b)
            n = max(2,round(distance / (2.1 if i==0 else 2.55)))
            for k in range(n):
                t=(k+.3)/n
                side=(-1 if (k+j)%2 else 1)
                mid_x=a[0]+(b[0]-a[0])*t
                mid_z=a[1]+(b[1]-a[1])*t
                size=rng.uniform(2.55,4.5) if i else rng.uniform(3.5,5.2)
                if j>=len(path)-2 and i:
                    size *= .72
                pieces.append(ivy_leaf(mid_x+side*rng.uniform(.2,1.3),mid_z,size,
                                       side*rng.uniform(.50,.99),2.7+(i%3)*.21+rng.random()*.4,
                                       rng.choice(leaves)))
                if i == 0 and k % 2 == 0:
                    pieces.append(ivy_leaf(mid_x,mid_z+1.7,size*.76,side*rng.uniform(1.1,2.3),
                                           2.7,rng.choice(leaves[:-1])))
    return pieces


def ruined_masonry(pier):
    # The hollow behind a wall spall is partly filled with heavy rubble at its foot.
    # A diagonal break crosses three courses; the back remains solid rock.
    rng = random.Random(601 if pier else 964)
    if pier:
        hollow = [(3,5),(8,15),(11,15),(13,23),(19,28),(21,34),(27,29),
                  (26,23),(32,25),(35,18),(37,10),(44,6),(41,3),(10,3)]
        blocks = [(9,8,11,6,-8),(10,14,9,6,2),(12,19,7,5,10),
                  (31,24,13,6,-16),(33,17,11,6,-8),(32,11,12,6,3),
                  (35,7,15,5,2),(17,15,14,6,31),(23,8,12,6,-13)]
        chips = [(4,4,5,3),(8,4,5,3),(15,5,13,6),(20,3,6,3),
                 (26,4,8,4),(38,4,7,3),(44,4,5,3)]
        crack = [(21,34),(19,28),(22,25),(19,21),(21,18)]
    else:
        hollow = [(2,7),(5,17),(12,20),(15,28),(23,26),(26,31),(31,24),
                  (36,25),(39,19),(48,20),(52,15),(57,12),(61,6),(59,3),(6,3)]
        blocks = [(7,12,11,6,-13),(13,18,12,6,8),(18,23,10,6,-14),(28,21,13,6,22),
                  (40,16,16,6,-10),(51,12,13,6,-3),(50,7,15,5,2),
                  (13,7,14,6,3),(26,10,13,6,-17),(34,7,11,8,20)]
        chips = [(4,4,6,3),(9,4,8,4),(18,4,9,4),(22,4,6,4),(28,4,7,3),
                 (38,4,9,4),(43,5,7,3),(53,4,7,4),(59,4,6,3)]
        crack = [(26,31),(24,27),(27,24),(24,20),(26,15)]
    parts = [plate('Fractured backing',hollow,.4,'29353a')]
    # Half-buried courses still follow the exposed wall. The front row breaks
    # their straight lines and leaves narrow wedges of deep shadow between them.
    courses = ([(5,7,11),(9,13,10),(13,18,9),(29,14,11),(28,8,15)] if pier else
               [(5,11,14),(11,16,15),(16,21,11),(29,12,18),(39,7,16),(46,12,11)])
    for x,z,w in courses:
        parts.append(plate('Exposed course',[(x,z),(x+w-1,z+.4),(x+w,z+3.3),
                                             (x+w-2,z+4.7),(x+1,z+4)],1.3,
                           rng.choice(['465256','4e5a5b','475655']),.35))
    if pier:
        # Two interlocked, half-intact jamb stones and a rotated moulding are
        # still attached to the pier. Its other half has peeled away.
        parts.extend([box('Broken pier base',27,3.8,13.4,3.3,3,'66706d',2),
                      plate('Jamb remnant',[(30,8),(39,7),(37.8,13.2),(32.6,14.3),
                                            (31,12.8)],2.9,'69746f',1.9),
                      plate('Slipped capstone',[(24.2,22.5),(32,20),(38,23),(37.1,25.8),
                                                (36,26.8),(24,25.1)],2.5,'78817a',1.6),
                      link('Chipped moulding',(25.4,24.8),(35.8,26.25),1.25,.6,'939a8d',3.8)])
    for i,(x,z,w,h,a) in enumerate(blocks):
        color = rng.choice(['516068','67736f','556463','66716d','596b6c','626d6b'])
        parts.append(splinter('Broken masonry course',x,z,w,h,a,rng.uniform(2.2,3.4),color,1.7,rng))
        if i%3==0:
            parts.append(link('Stratified stone seam',(x-w*.29,z+.25),(x+w*.22,z+.8),.86,.5,'89918a',5.5))
    for a,b in zip(crack,crack[1:]):
        parts.append(link('Splintered fault',a,b,1.25,.7,'7b8580',.65))
    for x,z,w,h in chips:
        parts.append(splinter('Fallen wall stone',x,z,w,h,rng.uniform(-23,25),2,
                              rng.choice(['768079','63716e','58615e','69736a']),4.5,rng))
    return parts


def fixture(collection, pieces, width, height, scene_x, scene_z):
    """Evaluate Blender's actual triangulated surfaces with a 14° orthographic camera."""
    rgba = np.zeros((height,width,4), dtype=np.uint8)
    depth = np.full((height,width), -np.inf)
    for label, vertices, faces, color in pieces:
        mesh = bpy.data.meshes.new(label)
        mesh.from_pydata(vertices, [], faces)
        mesh.update()
        mesh.calc_loop_triangles()
        obj = bpy.data.objects.new(label,mesh)
        collection.objects.link(obj)
        obj.location.x = scene_x
        obj.location.z = scene_z
        material = bpy.data.materials.get(color) or bpy.data.materials.new(color)
        # Material viewport colors are linear; the atlas palette is sRGB.
        base = np.array(rgb(color))
        material.diffuse_color = (*((base / 255 + .055) / 1.055)**2.4, 1)
        mesh.materials.append(material)
        points = np.array(vertices, dtype=float)
        screen = np.column_stack([points[:,0], height-1-points[:,2]*.97-points[:,1]*.24])
        distance = -points[:,1]*.97 + points[:,2]*.24
        for tri in mesh.loop_triangles:
            ids = list(tri.vertices)
            a,b,c = screen[ids]
            ab,ac = b-a,c-a
            det = ab[0]*ac[1]-ab[1]*ac[0]
            if abs(det)<1e-5:
                continue
            x0,y0 = np.maximum(0,np.floor(np.min([a,b,c],axis=0)).astype(int))
            x1,y1 = np.minimum([width,height],np.ceil(np.max([a,b,c],axis=0)).astype(int))
            if x1<=x0 or y1<=y0:
                continue
            yy,xx = np.mgrid[y0:y1,x0:x1]
            xx,yy = xx+.5-a[0],yy+.5-a[1]
            u,v = (xx*ac[1]-yy*ac[0])/det,(ab[0]*yy-ab[1]*xx)/det
            dz = distance[ids]
            z = dz[0]+u*(dz[1]-dz[0])+v*(dz[2]-dz[0])
            sub = depth[y0:y1,x0:x1]
            seen = (u>=-1e-7)&(v>=-1e-7)&(u+v<=1+1e-7)&(z>sub)
            sub[seen]=z[seen]
            n = np.cross(points[ids[1]]-points[ids[0]],points[ids[2]]-points[ids[0]])
            n /= np.linalg.norm(n)
            if -n[1]*.97+n[2]*.24<0:
                n=-n
            brightness = .78 + .30 * np.dot(n,[-.34,-.74,.62])
            rgba[y0:y1,x0:x1][seen] = [*np.clip(base*brightness,0,255).astype(int),255]
    return rgba


def png(path, image):
    h,w = image.shape[:2]
    def chunk(tag, contents):
        return struct.pack('>I',len(contents))+tag+contents+struct.pack('>I',zlib.crc32(tag+contents))
    rows = b''.join(b'\x00'+row.tobytes() for row in image)
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>2I5B',w,h,8,6,0,0,0))
                     +chunk(b'IDAT',zlib.compress(rows,9))+chunk(b'IEND',b''))


bpy.ops.wm.read_factory_settings(use_empty=True)
atlas = np.zeros((240,256,4),dtype=np.uint8)
atlas[:128,:128,:3] = chipped_planes('floor')
atlas[:128,128:,:3] = chipped_planes('roof')
atlas[:128,:,3] = 255
atlas[128:148,:128,:3] = cliff_face()
atlas[128:148,:128,3] = 255
for label, make, x, y, width, height in [
        ('Brazier',sconce,0,160,20,30), ('Memorial niche',niche,24,160,40,32),
        ('Roots',roots,68,160,40,24), ('Pilgrim seal',seal,112,160,32,24),
        ('Ivy-covered ledge',lambda: creepers(64,42,True),0,192,64,42),
        ('Trailing wall ivy',lambda: creepers(48,48,False),64,192,48,48),
        ('Collapsed courses',lambda: ruined_masonry(False),112,192,64,34),
        ('Broken pier',lambda: ruined_masonry(True),176,192,48,36)]:
    group = bpy.data.collections.new(label)
    bpy.context.scene.collection.children.link(group)
    atlas[y:y+height,x:x+width] = fixture(group,make(),width,height,x,51 if y==160 else 0)
OUT.parent.mkdir(parents=True,exist_ok=True)
png(OUT,atlas)
scene = bpy.context.scene
scene.render.engine = 'BLENDER_WORKBENCH'
scene.display.shading.light = 'STUDIO'
scene.display.shading.color_type = 'MATERIAL'
scene.display.shading.show_shadows = True
aim = Vector((111, 0, 41))
bpy.ops.object.camera_add(location=aim+Vector((0,-194,48)))
camera = bpy.context.object
camera.name = 'Wall fitting lineup'
camera.rotation_euler = (aim-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 240
camera.data.clip_end = 400
scene.camera = camera
scene.render.resolution_x,scene.render.resolution_y = 1200,480
scene.render.resolution_percentage = 100
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        area.spaces.active.region_3d.view_perspective = 'CAMERA'
        area.spaces.active.shading.color_type = 'MATERIAL'
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ART/'cavern.blend'),compress=True)
