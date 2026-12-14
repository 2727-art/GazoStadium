"""Sunlit woodland miniatures for the quest field. Run inside Blender."""

import math
from random import Random

import bpy
from mathutils import Vector


def _material(name, rgb, backlit=False):
    color = tuple((v / 255) ** 2.2 for v in rgb) + (1,)
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = color
    mat.use_nodes = True
    nodes, link = mat.node_tree.nodes, mat.node_tree.links.new
    shader = nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Specular IOR Level"].default_value = .12
    shader.inputs["Roughness"].default_value = .86
    if backlit:
        # A warm, translucent reverse catches the sun behind each leaf.
        bounce = nodes.new('ShaderNodeBsdfTranslucent')
        bounce.inputs["Color"].default_value = (color[0]*1.65, color[1], color[2]*.72, 1)
        mix = nodes.new('ShaderNodeMixShader')
        mix.inputs[0].default_value = .31
        link(shader.outputs[0], mix.inputs[1])
        link(bounce.outputs[0], mix.inputs[2])
        link(mix.outputs[0], nodes.get("Material Output").inputs[0])
        shader.location = (-350, 50)
        bounce.location = (-350, 270)
        mix.location = (10, 140)
    return mat


def _palette():
    bark = [(67, 40, 30), (103, 61, 38), (136, 89, 50)]
    foliage = [
        [(15, 67, 39), (27, 99, 40), (60, 138, 37), (104, 170, 41), (159, 202, 52)],
        [(9, 61, 52), (13, 90, 54), (25, 122, 53), (61, 161, 49), (113, 193, 58)],
        [(16, 68, 50), (19, 94, 62), (29, 128, 69), (63, 161, 70), (129, 198, 70)],
    ]
    petals = [(255, 226, 167), (250, 97, 92), (255, 173, 31)]
    return ([_material("Bark", rgb) for rgb in bark]
            + [_material("New growth", rgb, True) for row in foliage for rgb in row]
            + [_material("Blossom", rgb) for rgb in petals])


def _radial(angle, distance, z=0):
    return Vector((math.cos(angle)*distance, math.sin(angle)*distance, z))


class _Plant:
    """One unit-height mesh per variety, with a local palette of face colours."""

    def __init__(self, seed, hue, aspect):
        self.rand = Random(seed)
        self.r = self.rand.uniform
        self.hue = 3 + 5*hue
        self.aspect = aspect
        self.vertices, self.faces, self.colors = [], [], []

    def mesh(self, name, palette):
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.vertices, [], self.faces)
        for material in palette:
            data.materials.append(material)
        data.polygons.foreach_set("material_index", self.colors)
        data.update()
        return data

    def branch(self, rings, sides=6):
        base = len(self.vertices)
        direction = (rings[-1][0] - rings[0][0]).normalized()
        cross = Vector((1, 0, 0)) if abs(direction.x) < .9 else Vector((0, 1, 0))
        u = direction.cross(cross).normalized()
        v = direction.cross(u)
        for j in range(sides):
            angle = math.tau*j/sides
            offset = (u*math.cos(angle)+v*math.sin(angle))*self.r(.84, 1.18)
            color = self.rand.choice((0, 1, 1, 1, 2))
            for i, (point, radius) in enumerate(rings):
                self.vertices.append(point + offset*radius)
                if not i:
                    continue
                a = base + j*len(rings) + i
                b = base + ((j+1) % sides)*len(rings) + i
                self.faces.append((a-1, b-1, b, a))
                self.colors.append(color)

    def trunk(self, height, thickness):
        origin = Vector((0, 0, -.012))
        lean = _radial(self.r(0, math.tau), self.r(.02, .095))
        base = Vector((0, 0, .105))
        fork = lean + Vector((0, 0, height))
        mid = base.lerp(fork, .5) + _radial(self.r(0, math.tau), .033)
        self.branch([(origin, thickness*1.6), (base, thickness), (mid, thickness*.86),
                     (fork, thickness*.63), (Vector((0, 0, .87)), .009)], 10)
        for i in range(6):
            end = _radial(i*1.047, self.r(.09, .17), -.013)
            self.branch([(base, thickness*.6), (end*.44, thickness*.58), (end, .008)])
        return fork

    def leaf(self, root, angle, size, tilt, color, width):
        # The middle pinches up and the tip droops. Each leaf casts its own shadow.
        length = size*math.cos(tilt)
        rise = size*math.sin(tilt)*self.aspect
        side = _radial(angle+math.pi/2, size*width, size*self.r(-.15, .15)*self.aspect)
        mid = root + _radial(angle, length*.47, rise*.47 + size*.13*self.aspect)
        tip = root + _radial(angle, length, rise)
        n = len(self.vertices)
        self.vertices.extend((root, mid-side, tip, mid+side))
        self.faces.append((n, n+1, n+2, n+3))
        self.colors.append(color)

    def crown(self, origin, radius, height, shade, bloom=None):
        # Irregular sprays overlap, with small gaps between the lower boughs.
        phases = [self.r(0, math.tau) for _ in range(2)]
        for i in range(66):
            angle = i*2.39996 + self.r(-.18, .18)
            lift = self.r(-.90, 1.)
            wobble = 1 + .11*math.sin(3*angle+phases[0]) + .14*math.sin(5*angle+phases[1])
            reach = self.r(.55, 1)*wobble
            dx = radius*reach*math.sqrt(1-lift*lift)
            root = origin + _radial(angle, dx, height*lift*reach)
            if i % 5 == 0:
                self.branch([(origin, radius*.045), (root, .001)], 4)
            for j in range(5):
                pitch = lift*.53 + self.r(-.68, .68)
                tint = int(shade + lift*1.15 + self.r(-1, 2))
                color = self.hue + min(4, max(0, tint))
                self.leaf(root, angle+(j-2)*1.05, radius*self.r(.22, .45), pitch,
                          color, self.r(.23, .35))
            if bloom is not None and lift > .2 and self.rand.random() < .14:
                center = root + _radial(angle, radius*.20, height*.32)
                for j in range(5):
                    self.leaf(center, j*math.tau/5, radius*.18, .32, bloom, .51)
                self.leaf(center, angle, radius*.13, 1.1, 20, .52)

    def broadleaf(self, spread):
        fork = self.trunk(.36, self.r(.039, .057))
        sway = _radial(self.r(0, math.tau), .074)
        for j in range(12):
            t = j/12
            angle = 2.39996*j + self.r(-.48, .48)
            z = .49 + t*.35 + self.r(-.039, .039)
            center = _radial(angle, spread*(1-t*t)*self.r(.77, 1.24), z) + sway*t
            start = fork.lerp(Vector((0, 0, .87)), t*.70)
            bend = start.lerp(center, .56) + _radial(angle+.93, .045, -.049)
            self.branch([(start, .027-t*.012), (bend, .017), (center, .005)])
            self.crown(center, self.r(.138, .20), self.r(.078, .128), 1.5+t)
        self.crown(Vector((0, 0, .856))+sway, .167, .115, 2.65)

    def cedar(self):
        self.branch([(Vector((0, 0, -.01)), .063), (Vector((0, 0, .45)), .039),
                     (Vector((0, 0, .98)), .005)], 9)
        for j in range(45):
            angle = 2.39996*j
            z = .27 + j*.015
            length = (.98-z)**.78 * self.r(.40, .56)
            start = Vector((0, 0, z))
            delta = _radial(angle, length, -length*self.r(.08, .24))
            self.branch([(start, .014), (start+delta, .002)], 4)
            for k in range(19):
                along = k/19
                loc = start + delta*along
                fan = self.r(.08, .25)*(1-along*.75)*length
                for side in (-1, 1):
                    point = loc + _radial(angle+side*1.12, fan, .017)
                    for tip in (-1, 0, 1):
                        tint = self.r(0, 2) + along*1.82 + z + .66
                        size = self.r(.042, .084)*min(1, length*8)
                        self.leaf(point, angle+side*.66+tip*.92, size, self.r(-.23, 1.14),
                                  self.hue+max(0, min(4, int(tint))), .19)

    def bush(self, bloom):
        base = Vector((0, 0, 0))
        for i in range(8):
            center = _radial(i*2.39996, .251 if i else .02, self.r(.31, .54) if i else .68)
            self.branch([(base, .03), (center, .002)], 4)
            self.crown(center, self.r(.162, .205), .261, 1.73, bloom)


def _seasonal_foliage(season):
    # Slots run from the shaded branch base to the outermost leaf tips.
    colors = {
        'spring': ['823c4a c35972 f78dad ffbad0 ffe3e5',
                   '86374b ce758d ffa6c6 ffd5e6 fff5fa'],
        'autumn': ['512416 972c13 c8360f ee5915 ff9936',
                   '60461a 9d5415 d48710 f8ac25 ffd458',
                   '683224 952b1d b72912 d93116 f66a21'],
        'winter': ['12302b 1e5142 386659 8daead e1f3ff'],
    }
    return [[_material(season,bytes.fromhex(code),season!='winter')
             for code in row.split()] for row in colors.get(season,[])]


def build_grove(anchors, bushes, season='summer'):
    """Link (x, y, height, width) plants. Tree pass IDs follow the input order."""
    group = bpy.data.collections.new("Woodland")
    bpy.context.scene.collection.children.link(group)
    palette = _palette()
    accents = _seasonal_foliage(season)
    meshes = {}
    for shrub, items in ((False, anchors), (True, bushes)):
        rng = Random(7357 + shrub)
        for i, (x, y, height, width) in enumerate(items):
            variant = rng.randrange(5 if shrub else 7)
            key = shrub, variant
            hue = 2 if variant == 6 else variant % 2
            if key not in meshes:
                plant = _Plant(542 + variant, hue, 1.6 if shrub else .65)
                if shrub:
                    plant.bush([None, 18, None, 19, None][variant])
                    name = "Wild rose"
                elif variant == 6:
                    plant.cedar()
                    name = "Cedar"
                else:
                    plant.broadleaf(.29 - .027*(variant % 3))
                    name = "Broadleaf"
                meshes[key] = plant.mesh(name, palette)
            mesh = meshes[key]
            obj = bpy.data.objects.new(mesh.name, mesh)
            group.objects.link(obj)
            obj.location = (x, y, 0)
            obj.scale = (width, width, height)
            obj.rotation_euler.z = rng.random()*math.tau
            obj.pass_index = 0 if shrub else i+1
            # Override materials on selected instances. The silhouettes and
            # shared depth map stay identical at all four times of year.
            if season=='spring':
                change=(i%7==1 if shrub else i in {2,6,10,14,18,19,24,26,29,34,38,59,62})
            elif season=='autumn':
                change=i%4!=0 if shrub else i%5!=0 and variant!=6
            else:
                change=season=='winter'
            if change:
                leaves=accents[(i+i//4)%len(accents)]
                for j,leaf in enumerate(leaves):
                    slot=obj.material_slots[3+hue*5+j]
                    slot.link='OBJECT'
                    slot.material=leaf
                if season=='winter' and shrub:
                    for slot in obj.material_slots[18:]:
                        slot.link='OBJECT'
                        slot.material=leaves[-1]
    return group
