// Bakes four repeating limestone surfaces from height fields. For each map
// the output is N*N RGBA colour+height followed by N*N RGBA normal XY,
// ambient occlusion and roughness. One map spans four tiles.
#include "cave.hpp"
#include <cstdio>
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif
using namespace cave;

constexpr int N = 1024;
constexpr double SPAN = 4;
struct Colour { double r, g, b; };
Colour blend(Colour a, Colour b, double t) { t = clamp(t); return {mix(a.r, b.r, t), mix(a.g, b.g, t), mix(a.b, b.b, t)}; }
Colour operator*(Colour c, double s) { return {c.r * s, c.g * s, c.b * s}; }

struct Surface {
    std::vector<double> height = std::vector<double>(N * N), rough = std::vector<double>(N * N);
    std::vector<double> occlusion = std::vector<double>(N * N), edge = std::vector<double>(N * N);
    std::vector<Colour> colour = std::vector<Colour>(N * N);
    double at(int x, int y) const { return height[wrap(y, N) * N + wrap(x, N)]; }
};

void eachPixel(const std::function<void(int, int, double, double)>& paint) {
    parallel(N, [&](int y) { for (int x = 0; x < N; ++x) paint(x, y, (x + .5) / N, (y + .5) / N); });
}

// Horizon occlusion over the wrapped height field, plus a signed curvature
// that later brightens worn arrises and darkens grit-filled hollows.
void relief(Surface& s) {
    constexpr int directions = 14;
    const double texel = SPAN / N;
    eachPixel([&](int x, int y, double, double) {
        double here = s.at(x, y), open = 0;
        double turn = chance(x & 7, y & 7, 3, 41) * 6.28318 / directions;
        for (int k = 0; k < directions; ++k) {
            double a = turn + 6.28318 * k / directions, horizon = 0;
            for (double r = 1.5; r < 52; r *= 1.38) {
                double rise = s.at(int(std::lround(x + r * std::cos(a))), int(std::lround(y + r * std::sin(a)))) - here;
                horizon = std::max(horizon, rise / std::sqrt(rise * rise + r * r * texel * texel) * (1 - r / 74));
            }
            open += 1 - horizon;
        }
        s.occlusion[y * N + x] = open / directions;
        double ring = 0;
        for (int k = 0; k < 8; ++k)
            ring += s.at(x + int(std::lround(5 * std::cos(k * .785398))), y + int(std::lround(5 * std::sin(k * .785398))));
        s.edge[y * N + x] = (here - ring / 8) / texel;
    });
}

void write(const Surface& s) {
    std::vector<uint8_t> out(N * N * 8);
    auto byte = [](double v) { return uint8_t(clamp(v) * 255 + .5); };
    auto srgb = [](double v) { v = clamp(v); return v <= .0031308 ? v * 12.92 : 1.055 * std::pow(v, 1 / 2.4) - .055; };
    const auto [low, high] = std::minmax_element(s.height.begin(), s.height.end());
    const double base = *low, range = *high - *low, texel = SPAN / N;
    eachPixel([&](int x, int y, double, double) {
        int i = y * N + x;
        uint8_t *a = &out[i * 4], *b = &out[N * N * 4 + i * 4];
        a[0] = byte(srgb(s.colour[i].r)); a[1] = byte(srgb(s.colour[i].g)); a[2] = byte(srgb(s.colour[i].b));
        a[3] = byte((s.height[i] - base) / range);
        double dx = (s.at(x + 1, y) - s.at(x - 1, y)) / (2 * texel), dy = (s.at(x, y + 1) - s.at(x, y - 1)) / (2 * texel);
        Vec n = unit({-dx, -dy, 1});
        b[0] = byte(n.x * .5 + .5); b[1] = byte(n.y * .5 + .5);
        b[2] = byte(s.occlusion[i]); b[3] = byte(s.rough[i]);
    });
    std::fwrite(out.data(), 1, out.size(), stdout);
}

// Broken faces: every neighbouring plane is a chisel cut and the highest one
// wins, so blocks meet in real ridges and valleys instead of drawn outlines.
double chisel(double u, double v, int nx, int ny, int salt, double slope, double drop) {
    double x = u * nx, y = v * ny, best = -9;
    int ix = int(std::floor(x)), iy = int(std::floor(y));
    for (int b = -2; b <= 2; ++b) for (int a = -2; a <= 2; ++a) {
        int cx = wrap(ix + a, nx), cy = wrap(iy + b, ny);
        auto lot = [&](int k) { return chance(cx, cy, k, salt); };
        double dx = x - (ix + a + .1 + .8 * lot(1)), dy = y - (iy + b + .1 + .8 * lot(2));
        double plane = lot(3) - .5 + slope * ((lot(4) - .5) * dx + (lot(5) - .5) * dy);
        best = std::max(best, plane - drop * (dx * dx + dy * dy));
    }
    return best;
}
// A fissure follows the zero line of a rough field and fades in and out.
double fissure(double u, double v, int nx, int ny, int salt, double width, double cover) {
    double line = fbm(u, v, nx, ny, 5, salt, .56);
    return bell(line / width) * ramp(cover, cover + .13, fbm(u, v, nx + 2, ny + 1, 3, salt + 71));
}

// Old flagstones laid in uneven courses. Two courses share each random split.
Surface flagstones() {
    Surface s;
    constexpr int courses = 7;
    double edge[courses + 1] = {0};
    for (int i = 0; i < courses; ++i) edge[i + 1] = edge[i] + .72 + .56 * chance(i, 5, 0, 77);
    for (double& e : edge) e *= SPAN / edge[courses];
    std::vector<std::vector<double>> joints(courses);
    for (int r = 0; r < courses; ++r) {
        double x = 0; int k = 0;
        std::vector<double> widths;
        while (x < SPAN - .3) { double w = .48 + .68 * chance(r, k++, 1, 78); widths.push_back(w); x += w; }
        double at = chance(r, 9, 2, 79) * .7;
        for (double w : widths) { joints[r].push_back(at); at += w * SPAN / x; }
        joints[r].push_back(joints[r][0] + SPAN);
    }
    std::vector<double> moss(N * N), dirt(N * N), tone(N * N), split(N * N);
    eachPixel([&](int px, int py, double u, double v) {
        double x = u * SPAN + .038 * fbm(u, v, 14, 14, 3, 11) + .013 * fbm(u, v, 90, 90, 2, 12);
        double y = v * SPAN + .038 * fbm(u, v, 14, 14, 3, 13) + .013 * fbm(u, v, 90, 90, 2, 14);
        y = std::fmod(y + SPAN, SPAN);
        int row = 0; while (row < courses - 1 && y >= edge[row + 1]) ++row;
        const auto& cut = joints[row];
        while (x < cut[0]) x += SPAN;
        while (x >= cut.back()) x -= SPAN;
        int col = 0; while (col < int(cut.size()) - 2 && x >= cut[col + 1]) ++col;
        double w = cut[col + 1] - cut[col], h = edge[row + 1] - edge[row];
        double lx = x - (cut[col] + cut[col + 1]) / 2, ly = y - (edge[row] + edge[row + 1]) / 2;
        auto lot = [&](int k) { return chance(row, col, k, 80); };
        // Rounded slab with each corner knocked back by a different amount.
        double corner = .035 + .11 * std::pow(lot(int(lx > 0) + 2 * int(ly > 0)), 3);
        double qx = std::abs(lx) - w / 2 + corner, qy = std::abs(ly) - h / 2 + corner;
        double inside = corner - std::hypot(std::max(qx, 0.0), std::max(qy, 0.0)) - std::min(std::max(qx, qy), 0.0);
        inside -= .009 + .050 * std::max(0.0, fbm(u, v, 10, 10, 4, 15)) + .016 * fbm(u, v, 52, 52, 3, 16);
        double lift = ramp(-.003, .026 + .05 * lot(4), inside);
        double worn = .026 * fbm(u, v, 9, 9, 6, 21) + .012 * chisel(u + .01 * fbm(u, v, 30, 30, 3, 20), v, 26, 26, 22, 1.1, .35)
            + .007 * fbm(u, v, 128, 128, 3, 19);
        double crater = .019 * ramp(.10, .24, fbm(u, v, 34, 34, 3, 23)) * ramp(-.02, .14, fbm(u, v, 8, 8, 3, 24));
        double tilt = (lot(5) - .5) * .06 * lx + (lot(6) - .5) * .06 * ly + (lot(7) - .5) * .034;
        double crack = lot(8) > .45 ? fissure(u, v, 7, 7, 27, .0085, -.03) : 0;
        crack *= ramp(0, .05, inside);
        double gravel = .012 * chisel(u, v, 120, 120, 28, .8, .9) + .02 * fbm(u, v, 24, 24, 4, 29);
        int i = py * N + px;
        s.height[i] = mix(gravel - .012, .058 + tilt + worn - crater - .026 * crack, lift);
        split[i] = crack; tone[i] = lot(9); dirt[i] = 1 - lift;
        moss[i] = ramp(.02, .17, fbm(u, v, 5, 5, 4, 31)) * (.34 + .66 * (1 - ramp(.0, .13, inside)));
    });
    relief(s);
    eachPixel([&](int px, int py, double u, double v) {
        int i = py * N + px;
        Colour stone = blend({.235, .232, .228}, {.385, .352, .300}, tone[i]);
        stone = blend(stone, {.225, .255, .275}, 1.1 * ramp(.02, .2, fbm(u, v, 4, 4, 4, 33)));
        stone = stone * (1 + 1.0 * fbm(u, v, 13, 13, 6, 34, .62) + .3 * fbm(u, v, 220, 220, 1, 35));
        stone = blend(stone, {.53, .49, .42}, .5 * clamp(s.edge[i] * .55));
        stone = blend(stone, {.075, .064, .052}, clamp(.86 * dirt[i] + .8 * split[i] - .22 * s.edge[i]));
        stone = blend(stone, Colour{.085, .135, .042} * (1 + 1.2 * fbm(u, v, 130, 130, 2, 36)), .84 * moss[i]);
        s.colour[i] = stone;
        s.rough[i] = clamp(.52 + .7 * fbm(u, v, 7, 7, 4, 37) + .3 * dirt[i] + .35 * moss[i], .14, 1);
    });
    return s;
}

// Quarried and weathered strata. V is vertical on a wall.
Surface strata() {
    Surface s;
    constexpr int layers = 9;
    std::vector<double> damp(N * N), seam(N * N), flow(N * N);
    eachPixel([&](int px, int py, double u, double v) {
        double bend = 1.9 * fbm(u, v, 3, 3, 4, 101) + .3 * fbm(u, v, 22, 22, 3, 102);
        double course = v * layers + bend;
        int band = wrap(int(std::floor(course)), layers);
        double part = course - std::floor(course);
        double shelf = mix(chance(band, 0, 0, 103), chance(wrap(band + 1, layers), 0, 0, 103), ramp(.74, 1, part));
        double groove = bell((part - .86) * 11) * ramp(.03, .2, fbm(u, v, 6, 11, 3, 104));
        double wx = u + .030 * fbm(u, v, 6, 6, 5, 105), wy = v + .022 * fbm(u, v, 6, 6, 5, 106);
        double large = chisel(wx, wy, 6, 8, 111, 1.5, .34), small = chisel(wx, wy, 17, 25, 121, 1.6, .4);
        double crack = std::max(.8 * fissure(wx, v, 7, 3, 131, .006, .07), .6 * fissure(u, wy, 3, 9, 137, .006, .09));
        double grit = fbm(u, v, 60, 60, 4, 132);
        double pores = ramp(.10, .26, fbm(u, v, 48, 48, 3, 133)) * ramp(.0, .16, fbm(u, v, 7, 7, 3, 134));
        int i = py * N + px;
        // Flowstone: rounded curtains of calcite with creases between the runs.
        double sheet = ramp(.05, .20, fbm(u, v, 4, 3, 4, 143));
        double run = fbm(u + .012 * fbm(u, v, 5, 9, 3, 144), v, 7, 2, 4, 145), fine = fbm(u, v, 22, 5, 3, 146);
        double curtain = .105 * std::pow(std::min(1.0, std::abs(run) * 4), .7) + .014 * std::min(1.0, std::abs(fine) * 5)
            + .022 * std::cos(v * 6.28318 * 26 + 5 * fbm(u, v, 9, 5, 3, 147)) * ramp(-.05, .15, fbm(u, v, 7, 5, 2, 148));
        double broken = .050 * shelf - .022 * groove + .330 * large + .135 * small - .030 * crack - .017 * pores;
        s.height[i] = mix(broken, curtain + .10 * large, sheet) + .030 * grit;
        flow[i] = sheet;
        seam[i] = clamp(crack + .7 * groove);
        damp[i] = ramp(-.04, .16, fbm(u, v, 30, 2, 3, 141)) * (.25 + .75 * flow[i]);
        seam[i] *= 1 - .8 * flow[i];
    });
    relief(s);
    eachPixel([&](int px, int py, double u, double v) {
        int i = py * N + px;
        double layer = field(u * 3, v * layers * 2 + 1.8 * fbm(u, v, 3, 3, 3, 151), 3, layers * 2, 152);
        Colour rock = blend({.215, .222, .232}, {.335, .315, .285}, layer);
        rock = blend(rock, {.225, .178, .136}, .42 * ramp(.05, .22, fbm(u, v, 6, 9, 4, 153)));
        rock = rock * (1 + .95 * fbm(u, v, 15, 19, 6, 154, .6) + .2 * fbm(u, v, 240, 240, 1, 155));
        rock = blend(rock, {.57, .54, .48}, .62 * clamp(s.edge[i] * .34));
        // Calcite dries into pale vertical runs where water leaves the seams.
        rock = blend(rock, {.43, .405, .35}, .30 * flow[i]);
        rock = blend(rock, {.60, .56, .47}, .56 * damp[i]);
        rock = rock * mix(1, clamp(1 + .16 * s.edge[i], .55, 1.2), flow[i]);
        rock = blend(rock, {.052, .049, .050}, clamp(.66 * seam[i] - .16 * s.edge[i]));
        s.colour[i] = rock;
        s.rough[i] = clamp(.66 + .5 * fbm(u, v, 9, 9, 3, 156) - .34 * damp[i], .16, 1);
    });
    return s;
}

// Broken shelf rock, silt and pebbles used beside walls and on their crowns.
Surface rubble() {
    Surface s;
    std::vector<double> stone(N * N), hue(N * N), moss(N * N);
    eachPixel([&](int px, int py, double u, double v) {
        double bed = .085 * fbm(u, v, 5, 5, 6, 201) + .062 * chisel(u + .02 * fbm(u, v, 9, 9, 4, 203), v, 9, 9, 202, 1.3, .4);
        double top = 0, colour = .5, mask = 0;
        const int counts[] = {15, 31, 67}; const double tall[] = {.074, .042, .020}, rare[] = {.80, .66, .50};
        for (int k = 0; k < 3; ++k) {
            Cell c = cells(u + .006 * fbm(u, v, 40, 40, 2, 211 + k), v + .006 * fbm(u, v, 40, 40, 2, 214 + k), counts[k], counts[k], 220 + k, .72);
            if (chance(c.id, 0, 7, 230 + k) < rare[k]) continue;
            double size = .23 + .22 * chance(c.id, 0, 8, 230 + k);
            // Angular chips: intersect a few half-planes around each centre.
            double t = 0, spin = 6.283 * chance(c.id, 2, 0, 230 + k);
            for (int e = 0; e < 6; ++e) {
                double a = spin + e * 1.047 + .7 * chance(c.id, 2, 1 + e, 230 + k);
                t = std::max(t, (c.dx * std::cos(a) + c.dy * std::sin(a)) / (size * (.62 + .38 * chance(c.id, 3, e, 230 + k))));
            }
            if (t >= 1) continue;
            double plane = .75 * ((chance(c.id, 1, 1, 230 + k) - .5) * c.dx + (chance(c.id, 1, 2, 230 + k) - .5) * c.dy) / size;
            double h = tall[k] * (std::min(1.0, 2.4 * (1 - t)) * (.8 + plane) + .4 * fbm(u, v, 90, 90, 3, 243));
            if (h > top) { top = h; colour = chance(c.id, 0, 9, 230 + k); mask = 1; }
        }
        int i = py * N + px;
        s.height[i] = bed + top + .011 * fbm(u, v, 128, 128, 3, 241);
        stone[i] = mask; hue[i] = colour;
        moss[i] = ramp(.03, .2, fbm(u, v, 6, 6, 5, 242)) * (1 - .55 * mask);
    });
    relief(s);
    eachPixel([&](int px, int py, double u, double v) {
        int i = py * N + px;
        Colour silt = blend({.150, .132, .110}, {.235, .222, .205}, .5 + 1.8 * fbm(u, v, 9, 9, 5, 251));
        Colour pebble = blend({.205, .210, .222}, {.41, .372, .31}, hue[i]);
        Colour c = blend(silt, pebble, .75 * stone[i]) * (1 + .95 * fbm(u, v, 14, 14, 6, 252, .62));
        c = blend(c, {.50, .47, .41}, .34 * clamp(s.edge[i] * .4));
        c = blend(c, Colour{.082, .128, .043} * (1 + fbm(u, v, 140, 140, 2, 253)), .8 * moss[i]);
        s.colour[i] = c;
        s.rough[i] = clamp(.74 + .5 * fbm(u, v, 8, 8, 3, 254) - .1 * stone[i], .2, 1);
    });
    return s;
}

// The floor of a living cave: pale bedrock planed and dished by running water,
// split by a few joints, with silt in the hollows and scattered grit.
Surface bedrock() {
    Surface s;
    std::vector<double> silt(N * N), crack(N * N), grit(N * N), hue(N * N);
    eachPixel([&](int px, int py, double u, double v) {
        double wu = u + .022 * fbm(u, v, 7, 7, 4, 301), wv = v + .022 * fbm(u, v, 7, 7, 4, 302);
        double slabs = .150 * chisel(wu, wv, 5, 5, 303, .95, .34) + .050 * chisel(wu + .3, wv, 13, 13, 304, 1.1, .4);
        // Scallops: shallow overlapping dishes left by the current.
        Cell dish = cells(wu, wv, 27, 21, 305, .8), fine = cells(wu, wv, 61, 49, 306, .8);
        double scallop = .021 * std::min(1., dish.first * dish.first * 1.7) + .008 * std::min(1., fine.first * fine.first * 1.7);
        double joint = fissure(u, v, 4, 5, 307, .010, .00) + .6 * fissure(u, v, 9, 8, 308, .016, .04);
        double h = slabs + scallop + .075 * fbm(u, v, 4, 4, 5, 309) + .014 * fbm(u, v, 40, 40, 4, 310, .6) - .055 * joint;
        double bed = -.045 + .05 * fbm(u, v, 6, 6, 4, 311), fill = ramp(-.01, .03, bed - h);
        h = mix(h, bed + .006 * fbm(u, v, 110, 110, 3, 312), fill);
        double stone = 0;
        for (int k = 0; k < 2; ++k) {
            const int n = k ? 74 : 37;
            Cell c = cells(u + .005 * fbm(u, v, 50, 50, 2, 313 + k), v + .005 * fbm(u, v, 50, 50, 2, 315 + k), n, n, 317 + k, .7);
            double size = .20 + .22 * chance(c.id, 0, 1, 319 + k), t = c.first / size;
            if (t < 1 && chance(c.id, 0, 2, 319 + k) > (k ? .80 : .90) - .16 * fill) { double r = std::sqrt(1 - t * t); if (r > stone) { stone = r; hue[py * N + px] = chance(c.id, 0, 3, 319 + k); h += (k ? .014 : .032) * r; } }
        }
        int i = py * N + px;
        s.height[i] = h; silt[i] = fill; crack[i] = clamp(joint); grit[i] = stone > .1;
    });
    relief(s);
    eachPixel([&](int px, int py, double u, double v) {
        int i = py * N + px;
        double tone = .5 + 1.7 * fbm(u, v, 5, 5, 6, 321, .58), stain = ramp(.03, .22, fbm(u, v, 5, 7, 5, 322));
        Colour c = blend({.215, .218, .226}, {.420, .402, .365}, tone);
        c = blend(c, {.335, .245, .155}, .5 * stain);
        c = blend(c, {.170, .152, .128}, .72 * silt[i]);
        c = blend(c, blend({.20, .205, .215}, {.46, .42, .35}, hue[i]), .7 * grit[i]);
        c = c * (1 + .75 * fbm(u, v, 20, 20, 6, 323, .62));
        c = blend(c, {.60, .57, .50}, .50 * clamp(s.edge[i] * .30));
        c = blend(c, {.075, .070, .066}, .55 * crack[i] + .35 * clamp(-s.edge[i] * .22));
        s.colour[i] = c;
        s.rough[i] = clamp(.60 + .55 * fbm(u, v, 9, 9, 4, 324) + .14 * silt[i], .2, 1);
    });
    return s;
}

int main() {
#ifdef _WIN32
    _setmode(_fileno(stdout), _O_BINARY);
#endif
    write(flagstones()); write(strata()); write(rubble()); write(bedrock());
}
