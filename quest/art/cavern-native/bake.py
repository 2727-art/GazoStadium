"""Compile the C++ sculptors and publish quest/assets/cavern.

python quest/art/cavern-native/bake.py [path to clang++]
Needs a C++20 compiler and Pillow with WebP. The compiler path may also be
given by CXX or by .build/compiler.txt.
"""
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

here = Path(__file__).resolve().parent
build = here / ".build"
out = here.parents[1] / "assets" / "cavern"
build.mkdir(exist_ok=True)
out.mkdir(parents=True, exist_ok=True)
saved = build / "compiler.txt"
compiler = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("CXX") or (
    saved.read_text(encoding="utf-8").strip() if saved.exists() else "clang++")


def make(name):
    exe = build / (name + (".exe" if os.name == "nt" else ""))
    flags = ["-static"] if os.name == "nt" else ["-pthread"]
    subprocess.run([compiler, "-std=c++20", "-O3", "-ffast-math", "-Wall", "-Wextra", *flags,
                    str(here / (name + ".cpp")), "-o", str(exe)], check=True)
    return subprocess.run([str(exe)], check=True, stdout=subprocess.PIPE).stdout


with ThreadPoolExecutor() as pool:
    pixels, models = pool.map(make, ["surfaces", "models"])
    (out / "models.bin").write_bytes(models)
    side, names = 1024, ["slab", "strata", "rubble", "bedrock"]
    size = side * side * 4
    assert len(pixels) == size * 2 * len(names)

    def publish(job):
        index, name = job
        path = out / (name + ".webp")
        # Alpha holds height or roughness, so transparent pixels must keep RGB.
        Image.frombytes("RGBA", (side, side), pixels[index * size:(index + 1) * size]).save(
            path, quality=84 if index % 2 == 0 else 88, method=6, exact=True, alpha_quality=80, use_sharp_yuv=True)
        return path

    jobs = [(i * 2 + j, n + suffix) for i, n in enumerate(names) for j, suffix in enumerate(["-colour", "-detail"])]
    for path in pool.map(publish, jobs):
        print(path.name, path.stat().st_size)
print("models.bin", len(models))
