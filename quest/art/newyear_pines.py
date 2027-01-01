"""Paired kadomatsu for the Komorebi winter village. Units are map tiles."""

from math import cos, sin, tau
from random import Random


def kadomatsu(k, x, y, scale=1, side=1):
    """Mirror the stalk arrangement and plum blossoms across an entrance."""
    name = 'New Year | Kadomatsu'
    if not hasattr(k, '_kadomatsu_mesh'):
        obj = _build(k, name)
        k._kadomatsu_mesh = obj.data
    else:
        obj = k.attach(name, k._kadomatsu_mesh)
    obj.location = x, k.wy(y), 0
    obj.scale = side * scale, scale, scale
    return k.mark(obj, y)


def _build(k, name):
    # One linked mesh for all the planters, including the needles and fine cords.
    palette = [
        ('Rice straw', 'e2a74e'), ('Straw highlights', 'ffd77c'),
        ('Red lacquer', 'ed1c20'), ('Gold leaf', 'ffc443'),
        ('Bamboo', '53922a'), ('Joint', '9cce46'),
        ('Cut bamboo', 'ffefa7'), ('Hollow centre', '8b7f26'),
        ('Black pine', '105130'), ('Pine', '208346'), ('Tips', '7aba3c'),
        ('Ume', 'ff3640'), ('White paper', 'fff5df'),
    ]
    materials = [k.material('Kadomatsu | ' + label, code,
                            rough=.34 if i in (2, 3, 4, 11) else .72,
                            emission=.26 if i in (2, 3, 6, 11, 12) else .06)
                 for i, (label, code) in enumerate(palette)]
    verts, faces, colors = [], [], []
    rng = Random(1101)

    def face(points, color):
        start = len(verts)
        verts.extend(points)
        faces.append(tuple(range(start, len(verts))))
        colors.append(color)

    def lathe(x, y, profile, n=16):
        # Each ring's slope controls the angle of the bamboo cut. Trace the
        # profile back down the inside wall so the hole has real depth.
        previous = None
        for z, radius, slope, color in profile:
            ring = []
            for i in range(n):
                angle = tau*i/n
                dy = radius*sin(angle)
                ring.append((x + radius*cos(angle), y + dy, z + slope*dy))
            if previous:
                for i in range(n):
                    tint = i % 2 if color == 0 else 0
                    face([previous[i-1], previous[i], ring[i], ring[i-1]], color+tint)
            previous = ring
        face(ring, color)

    # Bundled straw skirt, lacquered foot, and gold-edged red mizuhiki.
    lathe(0, 0, [(-.03, .31, 0, 2), (.11, .34, 0, 2), (.14, .35, 0, 3),
                 (.28, .36, 0, 0), (.30, .38, 0, 3), (.42, .38, 0, 2),
                 (.45, .38, 0, 3), (.57, .37, 0, 0), (.60, .39, 0, 3)], 28)
    for x, y, top in [(0, .115, 1.92), (.19, -.115, 1.58), (-.155, -.15, 1.31)]:
        lathe(x, y, [(.58, .148, 0, 4), (top-.36, .148, 0, 4),
                     (top-.35, .16, 0, 5), (top-.31, .16, 0, 5),
                     (top-.30, .148, 0, 4), (top-.018, .148, .55, 4),
                     (top, .148, .55, 6), (top, .095, .55, 6),
                     (top-.092, .095, 0, 7)])

    # Layered, upward-sweeping tufts. The blades are folded down the central
    # vein to catch two shades of light at the field camera's low resolution.
    for side in (-1, 1):
        for bx, by, bz, length in [(.25, .14, .69, .55), (.24, -.01, .65, .45),
                                   (.30, .08, .61, .30), (.23, -.20, .61, .34),
                                   (.10, -.29, .58, .26)]:
            base = (side*bx, by, bz)
            for i in range(19):
                a = tau*i/19
                fan = rng.uniform(.2, 1)
                dx = side*(length*.4 + .18*fan*cos(a))
                dy = .24*fan*sin(a)
                dz = length*(1-.59*fan) + rng.uniform(.04, .17)
                tip = (base[0]+dx, by+dy, bz+dz)
                mid = (base[0]+dx*.60, by+dy*.6, bz+dz*.39)
                for s in (-1, 1):
                    wing = (mid[0]+s*.046*cos(a), mid[1]+s*.046*sin(a), mid[2]+.062)
                    face([base, wing, tip] if s == 1 else [base, tip, wing],
                         rng.choice((8, 9, 9, 10)))

    # Folded gold fan with a white border and a vermilion sun. The inclined
    # paper faces the camera and leaves all three bamboo openings visible.
    def paper(a, radius):
        lift = radius*cos(a)
        return radius*sin(a), -.415 + lift*.32 + .018*cos(a*24), .65 + lift

    for i in range(-8, 8):
        a, b = i*tau/48, (i+1)*tau/48
        for r, outer, color in [(.02, .37, 3 if i % 2 else 1), (.37, .42, 12)]:
            face([paper(a, r), paper(b, r), paper(b, outer), paper(a, outer)], color)

    def disc(x, y, z, radius, color):
        def rim(j):
            angle = j*tau/10
            return x+radius*cos(angle), y+.32*radius*sin(angle), z+radius*sin(angle)
        for i in range(10):
            face([(x, y-.024, z), rim(i), rim(i+1)], color)

    disc(0, -.37, .89, .108, 2)
    for x, z, r, color in [(-.32, .75, .063, 11), (-.435, .862, .05, 12),
                           (.35, .81, .072, 11), (.05, .36, .052, 12)]:
        for j in range(5):
            a = j*tau/5
            disc(x+r*cos(a), -.434, z+r*sin(a), r*.88, color)
        disc(x, -.469, z, r*.68, 3)
    return k.mesh(name, verts, faces, materials, colors)
