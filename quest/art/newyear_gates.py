"""Decorations for the three crossings in the winter village."""
import math


def build_gates(k):
    vermilion = k.material('Torii | cinnabar', 'ef3816', 7, .34, bump=.009, emission=.11)
    red = k.material('Torii | lacquer', 'a71510', rough=.33, emission=.08)
    black = k.material('Torii | black pine', '201b24', rough=.33)
    gold = k.material('Torii | gilt', 'ffc041', rough=.29, emission=.37)
    snow = k.material('Torii | drift', 'e4f6ff', 5, bump=.014)
    cord = k.material('Shimenawa | rice straw', 'e6a842', 22, bump=.008, emission=.23)
    straw = k.material('Shimenawa | sunlit braid', 'ffda72', rough=.64, emission=.23)
    paper = k.material('Shide | washi', 'fffcf4', rough=.93, emission=.45)
    silk = k.material('Chochin | silk', 'ff2510', rough=.69, emission=1.85)
    stone = k.material('Torii | granite', '635962', 10, bump=.021)

    def rope(cx, cy, z, half, sag, scale, depth, tilt=0, middle=True):
        # Counter-twisted straw cords. A full turn remains several pixels
        # wide on the phone, making the braid visible between the shide.
        def anchor(t):
            return cx+half*t, cy+tilt*t-.055*(1-t*t), z-sag*(1-t*t)

        turns = round(half*5/scale)
        for side, mat in ((-1, cord), (1, straw)):
            vertices, faces = [], []
            for i in range(12*turns+1):
                x, y, h = anchor(i/(6*turns)-1)
                a = i*math.pi/6
                y += side*.032*scale*math.cos(a)
                h += side*.032*scale*math.sin(a)
                for j in range(6):
                    b = j*math.pi/3
                    vertices.append((x, y+.042*scale*math.cos(b), h+.042*scale*math.sin(b)))
                    if i:
                        p = (i-1)*6+j
                        q = (i-1)*6+(j+1)%6
                        faces.append((p, q, q+6, p+6))
            k.mark(k.mesh('Shimenawa | twist', vertices, faces, mat), depth)

        for t in ((-.65, 0, .65) if middle else (-.55, .55)):
            x, y, h = anchor(t)
            # Back-and-forth folds in the strips of white paper.
            verts = []
            for dx, dy, dz in [(0,0,0),(-.06,-.02,.135),(.05,-.067,.16),
                               (-.035,-.05,.298),(.065,-.09,.33),(-.025,-.12,.47)]:
                for d in (-.068, .068):
                    verts.append((x+(dx+d)*scale, y+dy*scale, h-dz*scale))
            faces = [(i, i+2, i+3, i+1) for i in range(0,10,2)]
            k.mark(k.mesh('Shide | folded washi', verts, faces, paper), depth)
        for side in (-1, 1):
            x, y, h = anchor(side)
            k.mark(k.box('Knot | crimson', x,y,h,.17*scale,.2*scale,.21*scale,red,edge=.04), depth)
            for i in (-1,0,1):
                k.mark(k.beam((x,y-.04,h-.05*scale),
                             (x+i*.065*scale,y-.07,h-(.41-.04*abs(i))*scale),
                             .037*scale, straw if i==0 else cord, 'Knot | fringe'), depth)

    # The cave rocks are forward of the opening. Follow the small rotations
    # of both arches and keep the horseshoe on the ranch sign visible.
    rope(19.52, k.wy(8.75)-.18, 1.71, 1.13, .24, 1.02, 8.75, .051)
    rope(16.48, k.wy(12.85)-.33, 1.86, .815, .105, .77, 12.85, -.037, False)

    cx, depth = 5.5, 13.13
    cy = k.wy(depth)

    def post(obj):
        return k.mark(obj, depth)

    # The pillars lean inwards slightly, with stone shoes on the stringers.
    for s in (-1,1):
        x = cx+s*.61
        def axis(z):
            return x-s*.023*z, cy, z
        for lo,hi,r,mat in [(-.35,.23,.172,stone),(.21,.29,.189,black),(.28,.62,.133,black),
                             (.57,.65,.14,gold),(.63,2.82,.115,vermilion),
                             (2.67,2.74,.153,black),(2.74,2.84,.172,vermilion)]:
            post(k.beam(axis(lo), axis(hi), r, mat, 'Torii | pillar', 16))
        post(k.box('Torii | wedge',cx+s*.57,cy,2.395,.48,.16,.081,red))
        post(k.box('Torii | end cap',cx+s*1.28,cy,2.265,.1,.226,.197,black))
        post(k.box('Torii | gilt',cx+s*1.197,cy,2.265,.06,.224,.196,gold))
    post(k.box('Torii | tie',cx,cy,2.265,2.55,.2,.185,vermilion))

    # Stack swept beams across the top. The ends rise and broaden towards
    # the sky, with a slightly uneven snow ridge over the black cap.
    def crown(name, half, width, bottom, height, mat):
        verts, faces = [], [(3,2,1,0)]
        for i in range(33):
            t = (i-16)/16
            h = bottom+.20*t**4+.028*t*t
            for side, top in ((-1,0),(1,0),(1,1),(-1,1)):
                drift = .021*math.sin(19*t+side) if mat==snow else 0
                verts.append((cx+t*(half+.039*top), cy+side*width/2, h+top*(height+drift)))
            if i:
                for j in range(4):
                    p = 4*i-4+j
                    q = 4*i-4+(j+1)%4
                    faces.append((p,q,q+4,p+4))
        faces.append((128,129,130,131))
        post(k.bevel(k.mesh('Torii | '+name, verts, faces, mat), .012))

    crown('lintel',1.395,.305,2.79,.174,vermilion)
    crown('gold fillet',1.444,.336,2.951,.047,gold)
    crown('cap',1.506,.42,2.99,.135,black)
    crown('snow',1.49,.386,3.12,.065,snow)

    # A five-petalled plum crest in relief on a gilded tablet.
    post(k.box('Torii | tablet',cx,cy-.15,2.58,.412,.13,.63,gold,edge=.027))
    post(k.box('Torii | enamel',cx,cy-.222,2.58,.326,.026,.54,black))
    for i in range(5):
        angle = i*math.tau/5
        x, z = cx+.093*math.sin(angle), 2.59+.108*math.cos(angle)
        post(k.beam((x,cy-.236,z),(x,cy-.265,z),.062,gold,'Torii | plum',10))
    post(k.beam((cx,cy-.235,2.59),(cx,cy-.275,2.59),.048,vermilion,'Torii | heart'))
    rope(cx,cy-.145,2.14,.567,.137,.76,depth)

    for side in (-1,1):
        x = cx+side*1.026
        def band(a,b,r,mat):
            post(k.beam((x,cy,a),(x,cy,b),r,mat,'Chochin | rib',16))
        band(1.93,2.2,.022,gold)
        band(1.32,1.95,.109,black)
        band(1.386,1.889,.172,silk)
        band(1.474,1.794,.201,silk)
        for z in (1.423,1.85):
            band(z,z+.028,.176,gold)
        for z in (1.51,1.595,1.68,1.765):
            band(z,z+.017,.205,red)
        band(1.15,1.32,.033,gold)
        k.light(x,cy-.23,1.56,22,.28,(1,.25,.048))
