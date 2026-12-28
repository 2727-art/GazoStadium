// Sculpts the cavern's rocks, dripstone, crystals, brazier, stairs, bridge and
// the dressed stone of the temple as distance fields, extracts them with surface nets, then simplifies the mesh
// by quadric error. Normals, occlusion and wear are measured on the original
// field afterwards, so a small mesh keeps the light of the full sculpture.
//
// stdout: "CAVE", u32 count, then for each model a 12-byte name, u32 vertices,
// u32 indices, f32 scale, vertices (i16 xyz, i8 normal xyz, u8 occlusion, u8
// wear, u8 material: 12 bytes) and u16 indices.
#include "cave.hpp"
#include <array>
#include <cstdio>
#include <cstring>
#include <map>
#include <mutex>
#include <queue>
#include <string>
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif
using namespace cave;

using Field = std::function<double(Vec)>;
enum Material { STONE = 0, CRYSTAL = 1, IRON = 2, COAL = 3, TREAD = 4, WOOD = 5, ROPE = 6, HEWN = 7, EYE = 8, LIME = 9 };
struct Vertex { Vec p, n; double occlusion = 1, wear = 0; int material = STONE; };
struct Mesh { std::vector<Vertex> v; std::vector<std::array<int, 3>> t; };
struct Model {
    std::string name; Field field; Vec low, high; double step; int triangles;
    std::function<int(Vec)> material = [](Vec) { return int(STONE); };
    std::function<Mesh()> direct = nullptr;
    double ground = 0; // height of the floor that shades the foot
};

Mesh surfaceNet(const Model& m) {
    const int nx = int((m.high.x - m.low.x) / m.step) + 2, ny = int((m.high.y - m.low.y) / m.step) + 2, nz = int((m.high.z - m.low.z) / m.step) + 2;
    std::vector<float> d(size_t(nx) * ny * nz);
    auto id = [&](int x, int y, int z) { return (size_t(z) * ny + y) * nx + x; };
    auto place = [&](double x, double y, double z) { return m.low + Vec{x, y, z} * m.step; };
    for (int z = 0; z < nz; ++z) for (int y = 0; y < ny; ++y) for (int x = 0; x < nx; ++x)
        d[id(x, y, z)] = float(m.field(place(x, y, z)));
    Mesh out;
    std::vector<int> cell(d.size(), -1);
    for (int z = 0; z + 1 < nz; ++z) for (int y = 0; y + 1 < ny; ++y) for (int x = 0; x + 1 < nx; ++x) {
        Vec sum; int hits = 0;
        for (int e = 0; e < 12; ++e) {
            int axis = e / 4, a = e & 1, b = (e >> 1) & 1;
            int p[3] = {0, 0, 0}, q[3];
            p[(axis + 1) % 3] = a; p[(axis + 2) % 3] = b;
            std::copy(p, p + 3, q); q[axis] = 1;
            double da = d[id(x + p[0], y + p[1], z + p[2])], db = d[id(x + q[0], y + q[1], z + q[2])];
            if ((da < 0) == (db < 0)) continue;
            double t = da / (da - db);
            sum = sum + Vec{p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), p[2] + t * (q[2] - p[2])}; ++hits;
        }
        if (!hits) continue;
        cell[id(x, y, z)] = int(out.v.size());
        out.v.push_back({place(x + sum.x / hits, y + sum.y / hits, z + sum.z / hits), {}});
    }
    auto quad = [&](int a, int b, int c, int e, bool flip) {
        if (a < 0 || b < 0 || c < 0 || e < 0) return;
        if (flip) std::swap(b, e);
        out.t.push_back({a, b, c}); out.t.push_back({a, c, e});
    };
    for (int z = 1; z + 1 < nz; ++z) for (int y = 1; y + 1 < ny; ++y) for (int x = 1; x + 1 < nx; ++x) {
        bool in = d[id(x, y, z)] < 0;
        if (in != (d[id(x + 1, y, z)] < 0)) quad(cell[id(x, y - 1, z - 1)], cell[id(x, y, z - 1)], cell[id(x, y, z)], cell[id(x, y - 1, z)], !in);
        if (in != (d[id(x, y + 1, z)] < 0)) quad(cell[id(x - 1, y, z - 1)], cell[id(x - 1, y, z)], cell[id(x, y, z)], cell[id(x, y, z - 1)], !in);
        if (in != (d[id(x, y, z + 1)] < 0)) quad(cell[id(x - 1, y - 1, z)], cell[id(x, y - 1, z)], cell[id(x, y, z)], cell[id(x - 1, y, z)], !in);
    }
    return out;
}

// Garland-Heckbert simplification with midpoint/endpoint placement.
void simplify(Mesh& m, int target) {
    using Quadric = std::array<double, 10>;
    const int n = int(m.v.size());
    std::vector<Quadric> q(n, Quadric{});
    std::vector<std::vector<int>> around(n);
    std::vector<int> stamp(n, 0); std::vector<char> live(m.t.size(), 1), gone(n, 0);
    for (int i = 0; i < int(m.t.size()); ++i) {
        auto [a, b, c] = m.t[i];
        Vec w = cross(m.v[b].p - m.v[a].p, m.v[c].p - m.v[a].p);
        double area = length(w); Vec u = unit(w); double e = -dot(u, m.v[a].p);
        const Quadric k = {u.x*u.x, u.x*u.y, u.x*u.z, u.x*e, u.y*u.y, u.y*u.z, u.y*e, u.z*u.z, u.z*e, e*e};
        for (int v : m.t[i]) { around[v].push_back(i); for (int j = 0; j < 10; ++j) q[v][j] += k[j] * area; }
    }
    auto error = [](const Quadric& k, Vec p) {
        return k[0]*p.x*p.x + 2*k[1]*p.x*p.y + 2*k[2]*p.x*p.z + 2*k[3]*p.x + k[4]*p.y*p.y + 2*k[5]*p.y*p.z + 2*k[6]*p.y + k[7]*p.z*p.z + 2*k[8]*p.z + k[9];
    };
    struct Edge { double cost; int a, b, sa, sb; Vec p; bool operator<(const Edge& o) const { return cost > o.cost; } };
    std::priority_queue<Edge> heap;
    auto push = [&](int a, int b) {
        Quadric k; for (int j = 0; j < 10; ++j) k[j] = q[a][j] + q[b][j];
        Vec best = (m.v[a].p + m.v[b].p) * .5; double cost = error(k, best);
        for (Vec p : {m.v[a].p, m.v[b].p}) if (error(k, p) < cost) { cost = error(k, p); best = p; }
        Vec span = m.v[a].p - m.v[b].p;
        heap.push({cost + 1e-7 * dot(span, span), a, b, stamp[a], stamp[b], best});
    };
    for (auto& t : m.t) for (int e = 0; e < 3; ++e) if (t[e] < t[(e + 1) % 3]) push(t[e], t[(e + 1) % 3]);
    int count = int(m.t.size());
    while (count > target && !heap.empty()) {
        Edge e = heap.top(); heap.pop();
        if (gone[e.a] || gone[e.b] || stamp[e.a] != e.sa || stamp[e.b] != e.sb) continue;
        bool folds = false; int shared = 0;
        for (int v : {e.a, e.b}) for (int i : around[v]) if (live[i]) {
            auto t = m.t[i]; int other = v == e.a ? e.b : e.a;
            if (t[0] == other || t[1] == other || t[2] == other) { ++shared; continue; }
            Vec before = cross(m.v[t[1]].p - m.v[t[0]].p, m.v[t[2]].p - m.v[t[0]].p);
            Vec p[3]; for (int j = 0; j < 3; ++j) p[j] = t[j] == v ? e.p : m.v[t[j]].p;
            Vec after = cross(p[1] - p[0], p[2] - p[0]);
            if (dot(unit(before), unit(after)) < .25) folds = true;
        }
        if (folds || shared != 4) continue;
        m.v[e.a].p = e.p; gone[e.b] = 1; ++stamp[e.a];
        for (int j = 0; j < 10; ++j) q[e.a][j] += q[e.b][j];
        for (int i : around[e.b]) if (live[i]) {
            auto& t = m.t[i];
            if (t[0] == e.a || t[1] == e.a || t[2] == e.a) { live[i] = 0; --count; continue; }
            for (int& v : t) if (v == e.b) v = e.a;
            around[e.a].push_back(i);
        }
        std::erase_if(around[e.a], [&](int i) { return !live[i]; });
        for (int i : around[e.a]) for (int v : m.t[i]) if (v != e.a) push(e.a, v);
    }
    std::vector<int> renamed(n, -1); Mesh small;
    for (int i = 0; i < int(m.t.size()); ++i) if (live[i]) {
        auto t = m.t[i];
        for (int& v : t) { if (renamed[v] < 0) { renamed[v] = int(small.v.size()); small.v.push_back(m.v[v]); } v = renamed[v]; }
        small.t.push_back(t);
    }
    m = small;
}

void shade(Mesh& mesh, const Model& m) {
    const double h = m.step * .8;
    for (auto& v : mesh.v) {
        auto g = [&](Vec p, double e) { return Vec{m.field({p.x + e, p.y, p.z}) - m.field({p.x - e, p.y, p.z}),
            m.field({p.x, p.y + e, p.z}) - m.field({p.x, p.y - e, p.z}), m.field({p.x, p.y, p.z + e}) - m.field({p.x, p.y, p.z - e})}; };
        v.n = unit(g(v.p, h));
        v.material = m.material(v.p);
        Vec side = unit(cross(v.n, std::abs(v.n.y) < .9 ? Vec{0, 1, 0} : Vec{1, 0, 0})), up = cross(side, v.n);
        double open = 0; constexpr int rays = 40;
        for (int i = 0; i < rays; ++i) {
            double z = std::sqrt((i + .5) / rays), a = i * 2.39996323, r = std::sqrt(1 - z * z);
            Vec dir = v.n * z + side * (r * std::cos(a)) + up * (r * std::sin(a));
            double t = .022, clear = 1;
            for (int k = 0; k < 14 && t < .55; ++k) {
                Vec p = v.p + dir * t;
                double d = std::min(m.field(p), p.y - m.ground + .02);
                if (d < .002) { clear = t / .55 * .8; break; }
                t += std::max(d, .014);
            }
            open += clear;
        }
        v.occlusion = clamp(open / rays * 1.06);
        // Mean curvature over about a twentieth of a tile.
        double bend = 0, w = .036, c = m.field(v.p);
        for (Vec o : {Vec{w,0,0}, Vec{-w,0,0}, Vec{0,w,0}, Vec{0,-w,0}, Vec{0,0,w}, Vec{0,0,-w}}) bend += m.field(v.p + o) - c;
        v.wear = clamp(.5 + bend / w * .55);
    }
}

double ledge(double y, int salt) {
    double c = y * 8.5; int i = int(std::floor(c)); double f = c - i;
    return mix(chance(i, 1, 2, salt), chance(i + 1, 1, 2, salt), ramp(.7, 1, f)) - .5 - .55 * bell((f - .84) * 9);
}
double weather(Vec p, int salt, double scale = 1) {
    double crack = bell(fracture(p * 2.6 + Vec{salt * 3.1, 0, 0}, salt) * 13) * ramp(-.12, .14, solid(p * 2.1, salt + 3));
    return scale * (.030 * ledge(p.y + .09 * turbulence(p * 2.4, 3, salt), salt) - .022 * crack
        + .060 * turbulence(p * 4.1, 4, salt + 7) + .014 * turbulence(p * 21, 2, salt + 9));
}
Field boulder(int salt, Vec size) {
    std::vector<std::pair<Vec, double>> planes;
    for (int i = 0; i < 19; ++i) {
        double z = 1 - 2 * (i + .5) / 19, a = i * 2.39996 + 1.1 * chance(i, salt, 0, 5), r = std::sqrt(1 - z * z);
        Vec n = unit(Vec{r * std::cos(a), z, r * std::sin(a)} + Vec{chance(i, salt, 1, 5) - .5, chance(i, salt, 2, 5) - .5, chance(i, salt, 3, 5) - .5} * .55);
        planes.push_back({n, .33 + .14 * chance(i, salt, 4, 5)});
    }
    return [=](Vec p) {
        Vec s{p.x / size.x, (p.y - .36 * size.y) / size.y, p.z / size.z};
        double d = -9;
        for (auto& [n, r] : planes) d = smax(d, dot(s, n) - r, .035);
        d *= std::min({size.x, size.y, size.z});
        return std::max(d - weather(p, salt), -.09 - p.y) * .8;
    };
}
// Dripstone grows by rings. Each cone keeps its own lean and flutes.
Field dripstone(int salt, int count, double tall, double thick, double spread = 1) {
    struct Cone { double x, z, h, r, lean, turn; };
    std::vector<Cone> cones;
    for (int i = 0; i < count; ++i) {
        double a = 6.283 * (i / double(count) + .3 * chance(i, salt, 1, 6)), far = i ? (.17 + .13 * chance(i, salt, 2, 6)) * spread : 0;
        double h = i ? tall * (.30 + .38 * chance(i, salt, 3, 6)) : tall;
        cones.push_back({far * std::cos(a), far * std::sin(a), h, thick * (i ? .55 + .3 * chance(i, salt, 4, 6) : 1), .1 * (chance(i, salt, 5, 6) - .5), a});
    }
    return [=](Vec p) {
        double d = 9;
        for (auto& c : cones) {
            double t = clamp(p.y / c.h), x = p.x - c.x - c.lean * p.y, z = p.z - c.z - c.lean * .6 * p.y;
            double turn = std::atan2(z, x), rings = .5 + .5 * std::cos((p.y * 17 + 1.4 * solid(p * 3, salt)) * 1.9);
            double r = c.r * (.10 + .90 * std::pow(1 - t, .82)) + c.r * .75 * bell(p.y * 9) + .016 * rings * (1 - .6 * t)
                + .013 * std::cos(turn * 7 + c.turn + 3 * solid(p * 2, salt)) * (1 - t);
            double body = (std::hypot(x, z) - r) * .84;
            double cap = p.y - c.h + .5 * std::hypot(x, z);
            d = smin(d, smax(body, cap, .03), .075);
        }
        return std::max(d - .5 * .06 * turbulence(p * 5, 4, salt) - .01 * turbulence(p * 24, 2, salt + 2), -.08 - p.y) * .85;
    };
}
double box(Vec p, Vec c, Vec half, double round) {
    Vec q{std::abs(p.x - c.x) - half.x + round, std::abs(p.y - c.y) - half.y + round, std::abs(p.z - c.z) - half.z + round};
    return length({std::max(q.x, 0.), std::max(q.y, 0.), std::max(q.z, 0.)}) + std::min(std::max({q.x, q.y, q.z}), 0.) - round;
}
double chips(Vec p, int salt) { return .034 * turbulence(p * 7, 4, salt) + .02 * std::max(0., turbulence(p * 3.3, 2, salt + 5)); }

double ball(Vec p, Vec c, Vec r) {
    Vec q{(p.x - c.x) / r.x, (p.y - c.y) / r.y, (p.z - c.z) / r.z}, g{q.x / r.x, q.y / r.y, q.z / r.z};
    double k = length(q); return k * (k - 1) / std::max(length(g), 1e-6);
}
double limb(Vec p, Vec a, Vec b, double from, double to) {
    Vec d = b - a, q = p - a; double t = clamp(dot(q, d) / dot(d, d));
    return length(q - d * t) - mix(from, to, t);
}
// Round shaft on a square plinth. Flutes stop short of both ends.
double shaft(Vec p, double tall) {
    double r = std::hypot(p.x, p.z), turn = std::atan2(p.z, p.x), y = p.y;
    double body = .245 - .040 * clamp(y / tall), flute = ramp(.27, .36, y) * ramp(tall - .16, tall - .28, y);
    double d = std::max((r - body + .020 * flute * std::pow(std::abs(std::cos(turn * 7)), .7)) * .92, y - tall);
    d = smin(d, std::max(std::hypot(std::max(r - .235, 0.), y - .17) - .062, r - .32), .012);
    return std::min(d, box(p, {0, .04, 0}, {.345, .085, .345}, .018));
}
// A beast at rest on a plinth, wings folded, looking south.
double beast(Vec p) {
    Vec q{std::abs(p.x), p.y, p.z};
    double d = ball(p, {0, .55, -.10}, {.235, .235, .255});
    d = smin(d, ball(p, {0, .76, .03}, {.180, .270, .165}), .07);
    d = smin(d, ball(q, {.165, .43, -.02}, {.100, .135, .185}), .03);
    d = smin(d, limb(q, {.105, .76, .10}, {.118, .36, .205}, .072, .050), .03);
    d = smin(d, ball(q, {.120, .335, .245}, {.066, .046, .085}), .015);
    d = smin(d, ball(q, {.190, .335, .165}, {.070, .046, .100}), .015);
    d = smin(d, limb(p, {0, .93, .03}, {0, 1.05, .10}, .125, .120), .05);
    double head = smin(ball(p, {0, 1.10, .12}, {.142, .135, .150}), ball(p, {0, 1.045, .255}, {.082, .062, .105}), .035);
    head = smin(head, limb(q, {.030, 1.165, .235}, {.115, 1.185, .175}, .024, .030), .015);
    head = smax(head, -ball(q, {.062, 1.125, .262}, {.030, .024, .034}), .006);
    head = smax(head, -box(p, {0, 1.012, .35}, {.060, .006, .07}, .003), .004);
    d = smin(d, head, .030);
    d = smin(d, limb(q, {.082, 1.205, .055}, {.185, 1.345, -.045}, .040, .026), .012);
    d = std::min(d, limb(q, {.185, 1.345, -.045}, {.170, 1.455, -.015}, .026, .008));
    // Three rows of feathers step across each wing.
    Vec w{q.x - .215 - .05 * (p.y - .8), p.y, p.z + .10 + .22 * (p.y - .8)};
    double feather = .010 * std::cos((w.z * 1.0 + .35 * w.y) * 62);
    d = smin(d, ball(w, {0, .82, -.06}, {.052, .355, .165}) - feather, .018);
    return std::min(d, box(p, {0, .13, 0}, {.335, .170, .335}, .018));
}

// Hexagonal prisms with exact faces. They stay faceted at any viewing size.
Mesh crystals(int salt, int count, double tall) {
    Mesh m;
    for (int i = 0; i < count; ++i) {
        auto lot = [&](int k) { return chance(i, k, salt, 9); };
        double turn = i * 2.4 + lot(1), lean = i ? .22 + .62 * lot(2) : .07, h = tall * (i ? .36 + .46 * lot(3) : 1), r = (.052 + .040 * lot(4)) * (i ? 1 : 1.5);
        Vec axis = unit({std::cos(turn) * lean, 1, std::sin(turn) * lean}), side = unit(cross(axis, {.3, .1, 1})), other = cross(axis, side);
        Vec root{std::cos(turn) * .11 * (i > 0), -.05, std::sin(turn) * .11 * (i > 0)}, tip = root + axis * h;
        Vec low[6], high[6];
        for (int k = 0; k < 6; ++k) {
            double a = k * 1.04719755 + lot(5), wide = r * (.82 + .3 * lot(10 + k));
            Vec out = side * std::cos(a) + other * std::sin(a);
            low[k] = root + out * (wide * .78); high[k] = root + axis * (h * (.70 + .12 * lot(20 + k))) + out * wide;
        }
        auto face = [&](std::initializer_list<Vec> points) {
            std::vector<Vec> p(points); int first = int(m.v.size());
            Vec n = unit(cross(p[1] - p[0], p[2] - p[0]));
            // Wear stores height along the prism for the glow in its core.
            for (Vec q : p) m.v.push_back({q, n, 1, clamp(dot(q - root, axis) / h), CRYSTAL});
            for (int k = 2; k < int(p.size()); ++k) m.t.push_back({first, first + k - 1, first + k});
        };
        for (int k = 0; k < 6; ++k) {
            int j = (k + 1) % 6;
            face({low[k], high[k], high[j], low[j]}); face({high[k], tip, high[j]});
        }
    }
    return m;
}

std::vector<Model> catalogue() {
    std::vector<Model> list;
    auto add = [&](const char* name, Field f, Vec low, Vec high, double step, int triangles) -> Model& {
        list.push_back({name, f, low, high, step, triangles}); return list.back();
    };
    const Vec sizes[] = {{1.05, .86, .9}, {.92, 1.20, .84}, {1.25, .72, .95}, {.80, 1.45, .78}, {1.02, 1.02, 1.02}, {.7, .5, .62}};
    for (int i = 0; i < 6; ++i) {
        Vec s = sizes[i];
        add(("rock" + std::to_string(i)).c_str(), boulder(31 + i * 7, s), {-s.x * .62, -.12, -s.z * .62}, {s.x * .62, s.y, s.z * .62}, .021, i == 5 ? 300 : 620);
    }
    add("drip0", dripstone(3, 4, .95, .145), {-.62, -.1, -.62}, {.62, 1.05, .62}, .018, 1200);
    add("drip1", dripstone(8, 6, .62, .115), {-.62, -.1, -.62}, {.62, .75, .62}, .017, 1200);
    add("drip2", dripstone(15, 3, 1.42, .19), {-.66, -.1, -.66}, {.66, 1.55, .66}, .021, 1300);
    // A flowstone pillar broken off above the reach of the lamps.
    add("pillar", [](Vec p) {
        double turn = std::atan2(p.z, p.x), far = std::hypot(p.x, p.z);
        double r = .20 + .20 * std::exp(-p.y * 3.6) + .10 * std::exp((p.y - 1.75) * 3) + .024 * std::cos(turn * 9 + 4 * solid(p * 1.3, 61))
            + .018 * std::cos(p.y * 21 + 2 * solid(p * 2, 62));
        double top = p.y - 1.62 - .55 * solid(Vec{p.x * 3, 0, p.z * 3}, 63) - .16 * turbulence(p * 7, 2, 64);
        return std::max(smax((far - r) * .8 - .05 * turbulence(p * 4, 4, 65), top, .03), -.08 - p.y) * .85;
    }, {-.58, -.1, -.58}, {.58, 2.05, .58}, .021, 1300);
    // Brazier: a footed stone drum, an iron bowl with three horns, live coals.
    auto stand = [](Vec p) {
        double r = std::hypot(p.x, p.z), drum = std::max(r - .115 - .035 * bell((p.y - .42) * 9) - .05 * bell(p.y * 11), std::max(p.y - .43, -.05 - p.y));
        double foot = box(p, {0, .03, 0}, {.17, .06, .17}, .02);
        return smin(drum, foot, .03) - chips(p, 71) * .6;
    };
    auto bowl = [](Vec p) {
        double r = std::hypot(p.x, p.z), y = p.y - .72;
        double shell = std::max(std::abs(std::sqrt(r * r + y * y * 1.25) - .225) - .016, p.y - .66);
        double rim = std::hypot(r - .218, p.y - .655) - .024;
        double a = std::atan2(p.z, p.x), sector = std::fmod(a + 9.42478, 2.0944) - 1.0472;
        double horn = std::hypot(r * std::sin(sector), std::hypot(r * std::cos(sector) - .235 - .25 * std::max(0., p.y - .66), std::max(0., std::abs(p.y - .70) - .06))) - .020;
        return std::min({shell, rim, horn});
    };
    auto coals = [](Vec p) { return std::max(std::hypot(p.x, p.z) - .195, std::abs(p.y - .60) - .035) - .07 * turbulence(p * 13, 2, 73); };
    auto& brazier = add("brazier", [=](Vec p) { return std::min({stand(p), bowl(p), coals(p)}) * .85; }, {-.36, -.07, -.36}, {.36, .84, .36}, .0115, 2600);
    brazier.material = [=](Vec p) { double a = stand(p), b = bowl(p), c = coals(p); return a < b && a < c ? int(STONE) : b < c ? int(IRON) : int(COAL); };
    // Steps climb north from the player's place at the front of the cell.
    auto rise = [](Vec p) {
        double d = 9;
        for (int i = 0; i < 5; ++i) {
            double z = .25 - i * .165;
            d = std::min(d, box(p, {0, .075 * (i + 1) - .06, (z - .52) / 2}, {.365, .075 * (i + 1) + .06, (z + .52) / 2 + .012}, .016));
        }
        return d - chips(p, 81) * .55;
    };
    auto cheeks = [](Vec p) {
        double x = std::abs(p.x), d = 9;
        d = std::min(d, box({x, p.y, p.z}, {.43, .16, -.12}, {.075, .24, .42}, .02));
        d = std::min(d, box({x, p.y, p.z}, {.43, .40, -.40}, {.09, .40, .11}, .025));
        d = std::min(d, box({x, p.y, p.z}, {.43, .14, .26}, {.09, .24, .10}, .025));
        return d - chips(p, 83) * .7;
    };
    auto& up = add("stair-up", [=](Vec p) { return std::min(rise(p), cheeks(p)) * .9; }, {-.6, -.1, -.6}, {.6, .9, .45}, .0155, 2600);
    up.material = [=](Vec p) { return rise(p) < cheeks(p) ? int(TREAD) : int(STONE); };
    auto well = [](Vec p) {
        double d = 9;
        for (int i = 0; i < 5; ++i) {
            // Steps come down toward the viewer, so every riser faces the camera.
            double front = -.43 + .155 * (i + 1);
            d = std::min(d, box(p, {0, -.115 * i - .55, (front - .56) / 2}, {.40, .5, (front + .56) / 2}, .010));
        }
        return d - chips(p, 91) * .45;
    };
    auto curb = [](Vec p) {
        double x = std::abs(p.x);
        double d = std::min(box({x, p.y, p.z}, {.445, -.42, -.10}, {.085, .53, .46}, .02), box(p, {0, -.52, -.50}, {.5, .53, .075}, .02));
        d = std::min(d, box({x, p.y, p.z}, {.445, -.10, .33}, {.10, .29, .09}, .025));
        d = std::min(d, box({x, p.y, p.z}, {.445, .0, -.48}, {.10, .33, .10}, .025));
        return d - chips(p, 93) * .7;
    };
    auto& down = add("stair-down", [=](Vec p) { return std::max(std::min(well(p), curb(p)), -.98 - p.y) * .9; }, {-.6, -1.02, -.64}, {.6, .4, .46}, .0165, 2800);
    down.material = [=](Vec p) { return well(p) < curb(p) ? int(TREAD) : int(STONE); };
    // One tile of a plank bridge along X. The walkway is level with the floor.
    auto planks = [](Vec p) {
        double d = 9;
        for (int i = 0; i < 5; ++i) {
            auto lot = [&](int k) { return chance(i, k, 7, 95); };
            double x = -.4 + i * .2, turn = (lot(0) - .5) * .11, dx = p.x - x, c = std::cos(turn), s = std::sin(turn);
            Vec q{dx * c + p.z * s, p.y + .030 + .022 * lot(1) + .05 * (lot(4) - .5) * p.z, p.z * c - dx * s - (lot(2) - .5) * .07};
            d = std::min(d, box(q, {0, 0, 0}, {.086, .028, .405 + .05 * lot(3)}, .010) - .007 * turbulence({p.x * 26, p.y * 20, p.z * 3.5}, 2, 96 + i));
        }
        for (double z : {-.27, .27}) d = std::min(d, std::hypot(p.y + .115 + .012 * solid({p.x * 3, z, 1}, 97), p.z - z) - .046 - .01 * solid(p * 9, 98));
        return d;
    };
    auto ropes = [](Vec p) {
        double z = std::abs(p.z) - .445, sag = 4 * p.x * p.x, twist = .004 * std::sin(p.x * 120 + std::atan2(p.y, z) * 2);
        double d = std::min(std::hypot(p.y - .35 - .055 * sag, z) - .019, std::hypot(p.y - .17 - .035 * sag, z) - .013) - twist;
        double hang = std::max(std::hypot(std::abs(p.x) - .5, z) - .016, std::max(p.y - .42, -.10 - p.y));
        return std::min(d, hang);
    };
    auto& bridge = add("bridge", [=](Vec p) { return std::max(std::min(planks(p), ropes(p)), std::abs(p.x) - .506) * .85; }, {-.53, -.2, -.51}, {.53, .46, .51}, .0125, 3400);
    bridge.material = [=](Vec p) { return planks(p) < ropes(p) ? int(WOOD) : int(ROPE); };
    auto stake = [](Vec p) {
        double lean = p.x - .05 * p.y, r = std::hypot(lean, p.z), top = p.y - .60 - .5 * lean;
        return smax(r - .058 - .012 * solid({p.x * 9, p.y * 2, p.z * 9}, 99) - .006 * turbulence({p.x * 30, p.y * 4, p.z * 30}, 2, 100), std::max(top, -.12 - p.y), .012);
    };
    auto lashing = [](Vec p) {
        double r = std::hypot(p.x - .05 * p.y, p.z), d = 9;
        for (int i = 0; i < 4; ++i) d = std::min(d, std::hypot(r - .066, p.y - .345 - i * .031) - .017);
        return d;
    };
    auto& post = add("bridge-post", [=](Vec p) { return std::min(stake(p), lashing(p)) * .85; }, {-.12, -.14, -.12}, {.16, .7, .12}, .0095, 900);
    post.material = [=](Vec p) { return stake(p) < lashing(p) ? int(WOOD) : int(ROPE); };
    // Stairs cut into the edge of a terrace: one tile down to the south.
    auto cutting = [](Vec p) {
        double d = 9;
        for (int i = 0; i < 4; ++i) {
            double front = -.25 + .25 * i, y = -.0775 - .155 * i;
            d = std::min(d, box(p, {0, (y - .80) / 2, (front - .56) / 2}, {.515, (y + .80) / 2, (front + .56) / 2 + .012}, .020));
        }
        // Many feet have hollowed the middle of each tread.
        return d - chips(p, 111) * .62 + .018 * bell(p.x * 3.4);
    };
    auto& steps = add("steps", [=](Vec p) { return std::max({cutting(p), -.80 - p.y, std::abs(p.x) - .52, std::abs(p.z) - .53}) * .88; }, {-.55, -.84, -.58}, {.55, .06, .58}, .0155, 2300);
    steps.material = [](Vec) { return int(HEWN); };
    steps.ground = -.85;
    // Flat stones just above the water of a lake.
    for (int i = 0; i < 2; ++i) {
        Field body = boulder(141 + i * 9, i ? Vec{1.16, .92, 1.02} : Vec{1.02, .98, 1.12});
        add(("stone" + std::to_string(i)).c_str(), [=](Vec p) {
            return smax(body({p.x, p.y + .46, p.z}), p.y + .012 - .030 * turbulence({p.x * 3, 1, p.z * 3}, 3, 145 + i), .035);
        }, {-.62, -.60, -.62}, {.62, .06, .62}, .0175, 620).ground = -.62;
    }
    // Temple columns, whole and broken off, and what fell from the roof.
    auto whole = [](Vec p) {
        double r = std::hypot(p.x, p.z), bell_ = std::max(r - .215 - .115 * ramp(1.98, 2.14, p.y), std::abs(p.y - 2.05) - .10);
        double d = std::min({shaft(p, 2.06), bell_, box(p, {0, 2.21, 0}, {.345, .068, .345}, .014)});
        return d - chips(p, 121) * .62 + .10 * std::max(0., turbulence(p * 2.3, 2, 122) - .22);
    };
    add("column", [=](Vec p) { return std::max(whole(p), -.06 - p.y) * .85; }, {-.40, -.08, -.40}, {.40, 2.32, .40}, .0165, 2600).material = [](Vec) { return int(HEWN); };
    auto broken = [](Vec p) {
        double top = p.y - .98 - .42 * p.x + .20 * p.z - .16 * turbulence(p * 4.6, 3, 124);
        return std::max(smax(shaft(p, 1.9), top, .014) - chips(p, 125) * .7, -.06 - p.y);
    };
    add("stump", [=](Vec p) { return broken(p) * .85; }, {-.40, -.08, -.40}, {.40, 1.36, .40}, .0155, 1700).material = [](Vec) { return int(HEWN); };
    auto fallen = [](Vec p) {
        // One drum on its side between tumbled blocks.
        double c = std::cos(.42), s = std::sin(.42), x = p.x * c + p.z * s, z = p.z * c - p.x * s, y = p.y - .195;
        double turn = std::atan2(y, z + .02), r = std::hypot(y, z + .02);
        double d = std::max(r - .225 + .017 * std::pow(std::abs(std::cos(turn * 7)), .7), std::abs(x + .03) - .37 - .07 * turbulence(p * 5, 3, 131));
        auto block = [&](Vec at, Vec half, double yaw, double tip) {
            Vec q{p.x - at.x, p.y - at.y, p.z - at.z};
            q = {q.x * std::cos(yaw) + q.z * std::sin(yaw), q.y, q.z * std::cos(yaw) - q.x * std::sin(yaw)};
            q = {q.x * std::cos(tip) + q.y * std::sin(tip), q.y * std::cos(tip) - q.x * std::sin(tip), q.z};
            return box(q, {0, 0, 0}, half, .02);
        };
        d = std::min({d, block({.24, .13, -.27}, {.20, .15, .15}, .7, .12), block({-.27, .11, -.25}, {.15, .13, .18}, -.4, -.16),
            block({.27, .08, .22}, {.13, .10, .11}, 1.2, .3), block({-.05, .40, -.20}, {.17, .10, .13}, .3, .34)});
        return d - chips(p, 133) * .8;
    };
    add("rubble", [=](Vec p) { return std::max(fallen(p), -.06 - p.y) * .85; }, {-.56, -.08, -.56}, {.56, .66, .56}, .0165, 2000).material = [](Vec) { return int(HEWN); };
    auto idol = [](Vec p) { return beast(p) - chips(p, 135) * .34; };
    auto& guard = add("idol", [=](Vec p) { return std::max(idol(p), -.05 - p.y) * .80; }, {-.42, -.07, -.42}, {.42, 1.49, .46}, .0125, 3800);
    guard.material = [](Vec p) { Vec q{std::abs(p.x), p.y, p.z}; return ball(q, {.062, 1.125, .255}, {.036, .030, .040}) < 0 ? int(EYE) : int(HEWN); };
    // Dripstone that grew for an age and covers two tiles by two.
    add("spire0", dripstone(52, 10, 2.18, .40, 2.35), {-1.02, -.1, -1.02}, {1.02, 2.32, 1.02}, .031, 2600).material = [](Vec) { return int(LIME); };
    add("spire1", dripstone(67, 8, 1.86, .46, 2.15), {-1.02, -.1, -1.02}, {1.02, 2.02, 1.02}, .031, 2400).material = [](Vec) { return int(LIME); };
    for (int i = 0; i < 3; ++i) {
        Model m{"crystal" + std::to_string(i), nullptr, {}, {}, 0, 0};
        const int counts[] = {9, 7, 11}; const double tall[] = {.86, .62, .74};
        m.direct = [=] { return crystals(40 + i, counts[i], tall[i]); };
        list.push_back(m);
    }
    return list;
}

int main(int count, char** args) {
#ifdef _WIN32
    _setmode(_fileno(stdout), _O_BINARY);
#endif
    auto list = catalogue();
    std::vector<std::vector<uint8_t>> packed(list.size());
    std::mutex log;
    parallel(int(list.size()), [&](int i) {
        const Model& m = list[i];
        Mesh mesh = m.direct ? m.direct() : surfaceNet(m);
        size_t raw = mesh.t.size();
        if (!m.direct) { simplify(mesh, m.triangles); shade(mesh, m); }
        double reach = 0;
        for (auto& v : mesh.v) reach = std::max({reach, std::abs(v.p.x), std::abs(v.p.y), std::abs(v.p.z)});
        auto& out = packed[i];
        auto put = [&](const void* p, size_t n) { auto b = static_cast<const uint8_t*>(p); out.insert(out.end(), b, b + n); };
        char name[12] = {0}; std::strncpy(name, m.name.c_str(), 11); put(name, 12);
        uint32_t counts[2] = {uint32_t(mesh.v.size()), uint32_t(mesh.t.size() * 3)}; float scale = float(reach);
        put(counts, 8); put(&scale, 4);
        for (auto& v : mesh.v) {
            int16_t p[3] = {int16_t(std::lround(v.p.x / reach * 32767)), int16_t(std::lround(v.p.y / reach * 32767)), int16_t(std::lround(v.p.z / reach * 32767))};
            int8_t n[3] = {int8_t(std::lround(v.n.x * 127)), int8_t(std::lround(v.n.y * 127)), int8_t(std::lround(v.n.z * 127))};
            uint8_t extra[3] = {uint8_t(v.occlusion * 255), uint8_t(v.wear * 255), uint8_t(v.material)};
            put(p, 6); put(n, 3); put(extra, 3);
        }
        for (auto& t : mesh.t) for (int k : t) { uint16_t s = uint16_t(k); put(&s, 2); }
        while (out.size() & 3) out.push_back(0);
        std::lock_guard lock(log);
        std::fprintf(stderr, "%-11s %7zu -> %5zu triangles, %5zu vertices\n", m.name.c_str(), raw, mesh.t.size(), mesh.v.size());
    });
    uint32_t total = uint32_t(list.size());
    std::fwrite("CAVE", 1, 4, stdout); std::fwrite(&total, 4, 1, stdout);
    for (auto& p : packed) std::fwrite(p.data(), 1, p.size(), stdout);
    (void)count; (void)args;
}
