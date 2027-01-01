"""New Year's miniature for Komorebi. Built by komorebi.py -- --new-year."""
from math import pi, sin, cos, tau, sqrt
from random import Random
from mathutils import Vector


def decorate(k):
    from newyear_gates import build_gates
    from newyear_pines import kadomatsu

    rng = Random(1027)
    gold = k.material('Gilt edges', 'ffbf38', 8, .31, emission=.34)
    red = k.material('Scarlet lacquer', 'd71c19', 7, .32, emission=.13)
    wine = k.material('Cinnabar shade', '790e1a', 7, .39)
    black = k.material('Lacquer', '25191e', 7, .2)
    rice = k.material('Rice cake', 'fff7e3', 26, .45, bump=.006, emission=.09)
    citrus = k.material('Daidai', 'ff6807', 31, .4, bump=.01, emission=.19)
    leaves = [k.material('Evergreen', c, 10) for c in ['13613f','488330','87a32e']]
    pink = [k.material('Plum petals', c, emission=.15) for c in ['fb4262','ef184a','ffadb3','fff6df']]
    lamp_red = k.material('Vermilion paper', 'ff271a', 19, emission=.68)
    lamp_white = k.material('Mulberry paper', 'ffe4a9', 19, emission=.64)
    lamp_rib = k.material('Paper lantern frame', 'a01f18', emission=.42)

    def turn(name,x,y,rings,m,foot,n=24,smooth=True):
        verts = [(x+r*cos(tau*i/n),y+r*sin(tau*i/n),z) for r,z in rings for i in range(n)]
        faces = []
        for u in range(len(rings)-1):
            for i in range(n):
                a=u*n+i
                b=u*n+(i+1)%n
                faces.append((a,b,b+n,a+n))
        faces.extend([tuple(reversed(range(n))),tuple(range(len(verts)-n,len(verts)))])
        o=k.mark(k.mesh(name,verts,faces,m),foot)
        if smooth:
            for face in o.data.polygons:
                face.use_smooth=True
        return o

    def orb(x,y,z,r,h,m,foot,name='Ornament',n=20):
        return turn(name,x,y,[(r*cos(t*pi/14),z+h*sin(t*pi/14)) for t in range(-6,7)],m,foot,n)

    def lantern(x,y,top,foot,s=1,white=False):
        # Small wood collars and bamboo hoops around ribbed, translucent paper.
        m=lamp_white if white else lamp_red
        def band(a,b,r,mat):
            k.mark(k.beam((x,y,top-s*a),(x,y,top-s*b),r*s,mat,'Chochin',14),foot)
        band(0,.15,.016,black)
        band(.06,.122,.131,black)
        band(.103,.132,.138,gold)
        band(.55,.61,.112,black)
        band(.59,.616,.094,gold)
        profile=[(.115,.111),(.18,.165),(.21,.245),(.21,.41),(.18,.49),(.114,.554)]
        turn('Chochin shade',x,y,[(r*s,top-z*s) for r,z in reversed(profile)],m,foot,16)
        for r,t in [(.185,.169),(.214,.266),(.214,.374),(.189,.48)]:
            band(t,t+.012,r,gold if white else lamp_rib)
        k.light(x,y-.23*s,top-.36*s,8*s*s,.27*s,(1,.37 if white else .17,.031))

    # Match the tilt and overhang of each individual shop front.
    for cx,cy,angle,w,z,n in [
        (5.21,6.74,-.20,3.94,2.03,7),(9.83,4.02,.22,2.71,1.61,5),
        (13.42,4.02,-.06,3.12,1.86,5),(17.32,4.91,-.18,3.44,1.95,7)]:
        for i in range(n):
            dx=(i/(n-1)-.5)*w
            lantern(cx+cos(angle)*dx,k.wy(cy)+sin(angle)*dx,z,cy,.91,i%2)
    # Larger lanterns around the square, on the existing lampposts.
    for x,y in [(9.23,6.92),(14.72,9.83),(3.17,6.94),(6.38,10.8),(14.29,13.1)]:
        lantern(x,k.wy(y)-.08,1.64,y,1.36)
    for side in [-1,1]:
        kadomatsu(k,11.5+side*1.38,8.36,.98,side)
        kadomatsu(k,19.5+side*1.32,9.01,.96,side)
        kadomatsu(k,16.5+side*.98,13.13,.79,side)
        kadomatsu(k,13.47+side*.87,4.17,.62,side)
    build_gates(k)

    # A five-petal brass inlay on a lacquer-red band set into the plaza.
    cx,cy=11.5,k.wy(8.12)
    def strip(r1,r2,mat,height):
        pts=[]
        for i in range(160):
            a=tau*i/160
            pts.extend((cx+v*cos(a),cy+v*1.29*sin(a),height) for v in (r1,r2))
        k.mesh('Urushi inlay',pts,[(i,i+1,(i+3)%320,(i+2)%320) for i in range(0,320,2)],mat)
    strip(2.27,2.55,wine,.057)
    for r in [2.28,2.51]:
        strip(r,r+.032,gold,.06)
    for i in range(24):
        a=tau*i/24
        x,y=cx+2.41*cos(a),cy+2.41*sin(a)*1.29
        if i%3:
            k.box('Gold lozenge',x,y,.064,.093,.093,.006,gold,a+pi/4,0)
        else:
            for j in range(5):
                b=tau*j/5
                k.beam((x+.068*cos(b),y+.078*sin(b),.061),(x+.068*cos(b),y+.078*sin(b),.067),
                       .058,gold,'Plum blossom')

    # Fit a removable lacquer stand over the existing basin. Its stone foot remains.
    for o in k.bpy.data.collections['Fountain'].objects:
        if not o.name.startswith(('Flagstone','Fountain footing','Carved basin')):
            o.hide_render=True
    for lamp,power in k.evening:
        if lamp.data.color.g>.8:
            lamp.hide_render=True
    f=8.3
    def disk(r,z,h,m):
        return turn('Festival dais',cx,cy,[(r,z),(r,z+h)],m,f,32,False)
    disk(1.032,.46,.09,black)
    disk(1.046,.55,.04,gold)
    disk(1.04,.59,.24,red)
    disk(1.05,.83,.052,gold)
    disk(1.08,.882,.084,black)
    disk(1,.962,.024,red)
    for i in range(9):
        a=(i-4)*pi/9
        x,y=cx+1.045*sin(a),cy-1.045*cos(a)
        for j in range(5):
            b=tau*j/5
            orb(x+.072*cos(b)*cos(a),y+.072*cos(b)*sin(a),.72+.07*sin(b),.05,.053,
                gold if i%2 else rice,f,n=8)
    # Fan, with alternating gold folds and a fine vermilion edge.
    base=Vector((cx,cy+.36,1.1))
    for j in range(32):
        a,b=[(i/32-.5)*2.34 for i in (j,j+1)]
        for r,t,m in [(.33,1.44,gold if j%2 else k.brass),(1.44,1.5,red),(1.5,1.56,gold)]:
            verts=[tuple(base+Vector((v*sin(u),v*(.13+.09*p),v*cos(u)))) for v,u,p in
                   [(r,a,j%2),(t,a,j%2),(t,b,(j+1)%2),(r,b,(j+1)%2)]]
            k.mark(k.mesh('Folding fan',verts,[(0,1,2,3)],m),f)
    for s in [-1,1]:
        for j in range(6):
            # Ferns, draped over the corners of the stand.
            a=j*.52
            dx,dy=s*(.47+cos(a)*.46),-.26+sin(a)*.46
            k.mark(k.mesh('Fern',[(cx,cy,1.04),(cx+dx,cy+dy+.14,1.2),
                       (cx+dx*1.26,cy+dy,1.24),(cx+dx,cy+dy-.15,1.11)],[(0,1,2,3)],leaves[j%3]),f)
        for j in range(2):
            x=cx+s*(.52+.18*j)
            z=1.08+j*.04
            pts=[(x,cy-.17,z),(x+s*.19,cy-.18,z),(x+s*.23,cy-.98,z-.05),
                 (x+s*.02,cy-1.02,z-.05),(x+s*.16,cy-1.15,.77),(x+s*.34,cy-1.12,.77),
                 (x+s*.27,cy-1.12,.55),(x+s*.47,cy-1.1,.53)]
            k.mark(k.mesh('Folded paper',pts,[(0,1,2,3),(2,3,4,5),(4,5,7,6)],rice if j==0 else red),f)
    for z,r,h in [(1.32,.80,.37),(1.84,.585,.294)]:
        turn('Kagami mochi',cx,cy,[(r*sqrt(1-(u/10)**2),z+u*.097*h) for u in range(-10,11)],rice,f,40)
    disk(.555,1.57,.046,red)
    # Mizuhiki loops are tied where the two cakes meet.
    for s in [-1,1]:
        for j,m in enumerate([red,gold]):
            last=None
            for i in range(19):
                a=tau*i/18
                point=(cx+s*(.18-.18*cos(a))*(1-j*.27),cy-.676-.016*j,1.61+.104*sin(a)*(1-j*.43)-.038*cos(a))
                if last:
                    k.mark(k.beam(last,point,.026,m,'Mizuhiki',6),f)
                last=point
        k.mark(k.beam((cx,cy-.69,1.59),(cx+.21*s,cy-.825,1.31),.035,red,'Silk tie'),f)
    orb(cx,cy-.71,1.61,.09,.09,gold,f)
    orb(cx,cy,2.304,.264,.229,citrus,f,'Daidai',24)
    k.mark(k.beam((cx,cy,2.51),(cx+.026,cy,2.63),.04,leaves[0]),f)
    for s in [-1,1]:
        k.mark(k.mesh('Citrus leaf',[(cx,cy,2.57),(cx+.16*s,cy+.11,2.65),
                   (cx+.34*s,cy,2.64+s*.147),(cx+.19*s,cy-.12,2.56)],[(0,1,2),(2,3,0)],leaves[1]),f)
    k.light(cx-.47,cy-.45,3.32,32,.56,(1,.71,.44))
    for s in [-1,1]:
        k.light(cx+s*1.27,cy-.75,1.83,23,.61,(1,.52,.18))
        k.light(cx+s*2.35,cy+.16,.48,6,.46,(1,.32,.082))

    plum_trees(k,rng,pink,gold)


def plum_trees(k,rng,pink,gold):
    """Young red plum trees, keeping the paths and the landing visible."""
    bark=k.material('Plum wood','532723',16)
    for x,y,s,side in [(2.03,7.39,1.33,-1),(21.45,6.06,1.22,1),(7.49,3.68,1,-1),
                       (3.57,9.98,.87,-1),(21.54,12.86,1.26,1),(11.88,14.37,.94,-1)]:
        verts,faces,ids=[],[],[]
        def petal(p,r,m):
            j=len(verts)
            verts.append(tuple(p+Vector((0,-.23*r,.25*r))))
            for i in range(6):
                a=tau*i/6
                verts.append(tuple(p+Vector((r*cos(a),.59*r*sin(a),.83*r*sin(a)))))
                ids.append(m)
                faces.append((j,j+i+1,j+1+(i+1)%6))
        def branch(p,a,h,r,level):
            v=Vector((side*sin(a),rng.uniform(-.48,.48),cos(a)))
            end=p+v*h
            k.mark(k.beam(p,end,r,bark,'Winter plum',6),y)
            if level>0:
                for j in [-1,1]:
                    branch(end,a+j*rng.uniform(.28,.96),h*.71,r*.68,level-1)
            if level<2:
                for _ in range(17):
                    v=Vector((rng.uniform(-1,1),rng.uniform(-1,1),rng.uniform(-1,1)))*s*.21
                    q=end+v
                    r=rng.uniform(.045,.119)*s
                    hue=rng.choice([0,0,0,1,1,2,2,2,3])
                    for i in range(5):
                        a=tau*i/5
                        petal(q+Vector((cos(a),.59*sin(a),.83*sin(a)))*r*.55,r*.52,hue)
                    petal(q+Vector((0,-.03,.02)),r*.31,4)
        p=Vector((x,k.wy(y),0))
        branch(p,.25,.98*s,.103*s,3)
        branch(p+Vector((0,0,.6*s)),-.82,.68*s,.052*s,2)
        branch(p+Vector((.11*side,0,.56*s)),.91,.7*s,.064*s,2)
        k.mark(k.mesh('First blossoms',verts,faces,[*pink,gold],ids),y)
        k.light(x,k.wy(y)-.47,1.38*s,19,.73,(1,.162,.207))
