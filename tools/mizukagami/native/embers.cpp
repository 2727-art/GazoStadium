// Offline, periodic material fields for the lakeside hearth. RGB8 in stdout.
// U wraps around a split branch; V runs along its grain. No lighting is baked.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <vector>
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif

namespace {
using RGB=std::array<double,3>;
constexpr double tau=6.283185307179586;
double sat(double x){return std::clamp(x,0.,1.);}
double ease(double x){x=sat(x);return x*x*(3-2*x);}
int wrap(int i,int n){return (i%n+n)%n;}
double hash(int i,int j,int seed){
    uint32_t z=0x81c5d15fu*uint32_t(i) ^ 0xa9df690du*uint32_t(j) ^ 0x9e3779b9u*uint32_t(seed);
    z=(z^(z>>16))*0x7feb352du;
    z=(z^(z>>15))*0x846ca68bu;
    return (z^(z>>16))/4294967296.;
}
double noise(double u,double v,int nx,int ny,int s){
    double x=u*nx,y=v*ny;
    int i=int(std::floor(x)),j=int(std::floor(y));
    double a=ease(x-i),b=ease(y-j);
    auto row=[&](int r){return hash(wrap(i,nx),wrap(r,ny),s)*(1-a)+hash(wrap(i+1,nx),wrap(r,ny),s)*a;};
    return row(j)*(1-b)+row(j+1)*b;
}
// Char shrinks in plates. An anisotropic cellular partition with skewed
// edges and both dormant and open seams avoids a uniform glowing grid.
struct Plate {double edge,seed;};
Plate plate(double u,double v,int nx,int ny,int seed){
    double x=u*nx,y=v*ny,first=20,second=20,mark=0;
    int ix=int(std::floor(x)),iy=int(std::floor(y));
    for(int j=iy-1;j<=iy+1;j++)for(int i=ix-1;i<=ix+1;i++){
        const int a=wrap(i,nx),b=wrap(j,ny);
        double dx=std::abs(x-i-.08-.84*hash(a,b,seed)),dy=std::abs(y-j-.08-.84*hash(a,b,seed+1));
        double d=std::max(dx,dy)+.20*std::min(dx,dy)+.13*(dx*dx+dy*dy);
        if(d<first){second=first;first=d;mark=hash(a,b,seed+7);}
        else if(d<second)second=d;
    }
    return {second-first,mark};
}
RGB charcoal(double u,double v){
    double knots=noise(u,v,7,5,31);
    double x=u+.032*knots+.011*noise(u,v,14,9,9)+.004*noise(u,v,48,21,91)
                +.002*noise(u,v,120,80,18)+.0012*noise(u,v,340,191,37);
    double y=v+.024*noise(x,v,6,10,7)+.009*noise(x,v,27,38,19)+.006*noise(x,v,91,76,41);
    auto blocks=plate(x,y,15,10,133), flake=plate(x,y,36,21,473);
    double grooves=noise(x,y,141,11,185), fibre=noise(x,y,354,27,78);
    double pore=noise(u,v,512,437,33),ash=noise(x,y,18,12,774);
    double cracked=noise(x,y,23,33,35),split=noise(x,y,57,6,201);
    double big=1-ease(blocks.edge/(.052+.19*cracked));
    double small=(1-ease(flake.edge/.19))*ease((split-.22)*2);
    double lines=ease((split-.57)*4)*ease((grooves-.45)*2.7);
    double path=std::max({big,.72*small,.80*lines});
    double depth=.47+.17*blocks.seed+.10*flake.seed+.12*grooves+.10*fibre+.075*pore
               -.29*path-.20*big-.11*std::exp(-blocks.edge*4.0);
    double cracks=std::max(big*(.51+.49*cracked),std::max(small*.61,lines*.72));
    double chalk=.33*ash+.19*pore+.16*fibre+.18*flake.seed+.14*blocks.seed;
    return {depth,cracks,sat((chalk-.19)*1.6)};
}

// Advect dye along a time-dependent incompressible velocity field on a torus.
// Stream function derivatives turn the filaments into counter-rotating curls.
// The two displacements and a fine scalar field drive both flame and smoke.
RGB convection(double u,double v){
    double x=u,y=v;
    for(int i=0;i<14;i++){
        double t=i*.084;
        double dx=0,dy=0;
        for(int k=0;k<4;k++){
            int f=3<<k;
            double a=tau*f*x+1.7*k+t*(1.+.38*k),b=tau*f*y+2.1*k-t*(1.6+.25*k);
            double amp=.0075*std::pow(.46,k);
            dx+=amp*std::sin(a)*std::cos(b);
            dy-=amp*std::cos(a)*std::sin(b);
        }
        x+=dx+.004*std::sin(2*tau*y-t);y+=dy+.003*std::cos(2*tau*x+t);
    }
    double d=.45*noise(x,y,7,6,61)+.30*noise(x,y,14,18,64)+.15*noise(x,y,33,28,39)
                +.07*noise(x,y,65,82,381)+.03*noise(u,v,138,173,15);
    return {.5+3.55*(x-u),.5+3.55*(y-v),.5+(d-.5)*1.58};
}
template<class F> void field(int n,F sample,int samples){
    std::vector<uint8_t> row(3*n);
    for(int y=0;y<n;y++){
        for(int x=0;x<n;x++){
            RGB sum{};
            for(int i=0;i<samples;i++)for(int j=0;j<samples;j++){
                RGB a=sample((x+(i+.5)/samples)/n,(y+(j+.5)/samples)/n);
                for(int k=0;k<3;k++)sum[k]+=sat(a[k]);
            }
            for(int k=0;k<3;k++)row[3*x+k]=uint8_t(std::lround(255*sum[k]/(samples*samples)));
        }
        if(std::fwrite(row.data(),1,row.size(),stdout)!=row.size())std::abort();
    }
}
}
int main(){
#ifdef _WIN32
    _setmode(_fileno(stdout),_O_BINARY);
#endif
    field(768,charcoal,2);
    field(512,convection,1);
}
