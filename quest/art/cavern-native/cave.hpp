// Shared numeric helpers for the limestone cavern bakes. Lengths are in map
// tiles. The 2D fields wrap, so every surface map repeats without a seam.
#pragma once
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <functional>
#include <thread>
#include <vector>

namespace cave {

inline double clamp(double v, double lo = 0, double hi = 1) { return v < lo ? lo : v > hi ? hi : v; }
inline double mix(double a, double b, double t) { return a + (b - a) * t; }
inline double ramp(double a, double b, double v) {
    double t = clamp((v - a) / (b - a));
    return t * t * (3 - 2 * t);
}
inline double bell(double v) { return std::exp(-v * v); }
inline int wrap(int i, int n) { i %= n; return i < 0 ? i + n : i; }

inline uint32_t scramble(uint32_t n) {
    n = (n ^ (n >> 15)) * 0x2c1b3c6dU;
    n = (n ^ (n >> 12)) * 0x297a2d39U;
    return n ^ (n >> 15);
}
inline double chance(int x, int y, int z, int salt) {
    uint32_t n = uint32_t(x) * 0x8da6b343U ^ uint32_t(y) * 0xd8163841U ^ uint32_t(z) * 0xcb1ab31fU;
    return scramble(n ^ scramble(uint32_t(salt) * 0x9e3779b9U + 0x51ed27U)) / 4294967296.0;
}

// Periodic value noise with quintic easing. px and py are the whole periods.
inline double field(double x, double y, int px, int py, int salt) {
    int ix = int(std::floor(x)), iy = int(std::floor(y));
    double fx = x - ix, fy = y - iy;
    fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    auto at = [&](int a, int b) { return chance(wrap(ix + a, px), wrap(iy + b, py), 0, salt); };
    return mix(mix(at(0, 0), at(1, 0), fx), mix(at(0, 1), at(1, 1), fx), fy);
}
// u and v run from 0 to 1 over the whole map. Result is centred on zero.
inline double fbm(double u, double v, int nx, int ny, int octaves, int salt, double gain = .5) {
    double sum = 0, weight = 1, total = 0;
    for (int i = 0; i < octaves; ++i) {
        sum += weight * (field(u * nx, v * ny, nx, ny, salt + i * 17) - .5);
        total += weight; weight *= gain; nx *= 2; ny *= 2;
    }
    return sum / total;
}

struct Cell { double first, second; int id; double dx, dy; };
inline Cell cells(double u, double v, int nx, int ny, int salt, double jitter = .8) {
    double x = u * nx, y = v * ny;
    int ix = int(std::floor(x)), iy = int(std::floor(y));
    Cell out{9, 9, 0, 0, 0};
    for (int b = -1; b <= 1; ++b) for (int a = -1; a <= 1; ++a) {
        int cx = wrap(ix + a, nx), cy = wrap(iy + b, ny);
        double dx = x - (ix + a + .5 + jitter * (chance(cx, cy, 1, salt) - .5));
        double dy = y - (iy + b + .5 + jitter * (chance(cx, cy, 2, salt) - .5));
        double d = std::sqrt(dx * dx + dy * dy);
        if (d < out.first) { out.second = out.first; out = {d, out.second, cy * nx + cx, dx, dy}; }
        else out.second = std::min(out.second, d);
    }
    return out;
}

inline void parallel(int count, const std::function<void(int)>& work) {
    std::atomic<int> next{0};
    int workers = std::max(1, int(std::thread::hardware_concurrency()) - 4);
    std::vector<std::thread> pool;
    for (int t = 0; t < workers; ++t)
        pool.emplace_back([&] { for (int i; (i = next++) < count;) work(i); });
    for (auto& t : pool) t.join();
}

struct Vec {
    double x = 0, y = 0, z = 0;
    Vec operator+(Vec o) const { return {x + o.x, y + o.y, z + o.z}; }
    Vec operator-(Vec o) const { return {x - o.x, y - o.y, z - o.z}; }
    Vec operator*(double s) const { return {x * s, y * s, z * s}; }
};
inline double dot(Vec a, Vec b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline Vec cross(Vec a, Vec b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
inline double length(Vec a) { return std::sqrt(dot(a, a)); }
inline Vec unit(Vec a) { double l = length(a); return l > 1e-12 ? a * (1 / l) : Vec{0, 1, 0}; }

inline double solid(Vec p, int salt) {
    int ix = int(std::floor(p.x)), iy = int(std::floor(p.y)), iz = int(std::floor(p.z));
    double fx = p.x - ix, fy = p.y - iy, fz = p.z - iz;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    auto at = [&](int a, int b, int c) { return chance(ix + a, iy + b, iz + c, salt); };
    double lo = mix(mix(at(0,0,0), at(1,0,0), fx), mix(at(0,1,0), at(1,1,0), fx), fy);
    double hi = mix(mix(at(0,0,1), at(1,0,1), fx), mix(at(0,1,1), at(1,1,1), fx), fy);
    return mix(lo, hi, fz) - .5;
}
inline double turbulence(Vec p, int octaves, int salt) {
    double sum = 0, weight = 1, total = 0;
    for (int i = 0; i < octaves; ++i) {
        sum += weight * solid(p, salt + 13 * i); total += weight;
        weight *= .5; p = p * 2.03;
    }
    return sum / total;
}
// Gap between the two nearest feature points: zero on a fracture plane.
inline double fracture(Vec p, int salt) {
    int ix = int(std::floor(p.x)), iy = int(std::floor(p.y)), iz = int(std::floor(p.z));
    double first = 9, second = 9;
    for (int c = -1; c <= 1; ++c) for (int b = -1; b <= 1; ++b) for (int a = -1; a <= 1; ++a) {
        int x = ix + a, y = iy + b, z = iz + c;
        Vec q{x + chance(x, y, z, salt), y + chance(x, y, z, salt + 1), z + chance(x, y, z, salt + 2)};
        double d = length(p - q);
        if (d < first) { second = first; first = d; } else second = std::min(second, d);
    }
    return second - first;
}
inline double smin(double a, double b, double k) {
    double h = std::max(k - std::abs(a - b), 0.0) / k;
    return std::min(a, b) - h * h * k * .25;
}
inline double smax(double a, double b, double k) { return -smin(-a, -b, k); }

}  // namespace cave
