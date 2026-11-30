"""Rebuild the quest's original chip-style effects from oscillators and noise."""

import math
import random
import struct
import wave
from pathlib import Path


RATE = 32000
TAU = math.tau
OUTPUT = Path(__file__).resolve().parents[1] / "assets" / "sfx"


def edge(t, duration, attack, release):
    """Round the leading and trailing edges of a short sound."""
    ramp = max(0.0, min(1.0, t / attack, (duration - t) / release))
    return 0.5 - 0.5 * math.cos(math.pi * ramp)


def key(t, duration, hz):
    if not 0 <= t < duration:
        return 0.0
    # A little initial bend gives the otherwise quite square tone a plucked edge.
    phase = TAU * (hz * t + 0.10 * (1 - math.exp(-t / 0.003)))
    wavelet = math.sin(phase) + 0.25 * math.sin(3 * phase) + 0.10 * math.sin(5 * phase)
    return wavelet * math.exp(-1.6 * t / duration) * edge(t, duration, 0.002, 0.011)


def selection():
    for i in range(round(0.128 * RATE)):
        t = i / RATE
        lower = key(t, 0.047, 723)
        upper = key(t - 0.043, 0.085, 967)
        yield 0.78 * lower + upper


def one_pole(hz):
    return 1 - math.exp(-TAU * hz / RATE)


def slash():
    rng = random.Random(3719)
    low = high = wind_phase = held = 0.0
    for i in range(round(0.296 * RATE)):
        t = i / RATE
        u = min(1.0, t / 0.151)
        # Clocked noise rises through a moving band as the blade sweeps in.
        wind_phase += (2300 + 10400 * u * u) / RATE
        if wind_phase >= 1:
            wind_phase -= 1
            held = rng.uniform(-1, 1)
        low += one_pole(300 + 1200 * u) * (held - low)
        high += one_pole(1200 + 4700 * u) * (held - high)
        swish = (high - low) * (0.2 + 0.8 * u) * edge(t, 0.151, 0.100, 0.050)
        age = t - 0.125
        hit = 0.0
        if age >= 0:
            # Separate the sharp contact from the lower falling body and steel ring.
            crack = rng.uniform(-1, 1) * math.exp(-age / 0.009)
            phase = TAU * (175 * age + 4.4 * (1 - math.exp(-age / 0.017)))
            body = (math.sin(phase) + 0.20 * math.sin(3 * phase)) * math.exp(-age / 0.028)
            ring = (math.sin(TAU * 1137 * age) + 0.48 * math.sin(TAU * 1861 * age))
            hit = (0.69 * crack + 0.61 * body + 0.22 * ring * math.exp(-age / 0.033))
            hit *= edge(age, 0.171, 0.001, 0.014)
        yield 1.5 * swish + hit


def fish_catch():
    rng = random.Random(5308)
    low = high = 0.0
    # The first three notes are short; the last rings above a softer lower octave.
    notes = [(0.062, 0.081, 392), (0.129, 0.090, 494),
             (0.202, 0.099, 587), (0.286, 0.269, 784)]
    for i in range(round(0.555 * RATE)):
        t = i / RATE
        spray = rng.uniform(-1, 1)
        low += one_pole(625) * (spray - low)
        high += one_pole(3100) * (spray - high)
        splash = (high - low) * math.exp(-t / 0.023) * edge(t, 0.087, 0.004, 0.018)
        # A rounded water pop rises through the spray at the front of the cue.
        bubble = math.sin(TAU * (280 * t + 3000 * t * t))
        bubble *= math.exp(-t / 0.032) * edge(t, 0.092, 0.005, 0.015)
        phrase = sum(key(t - start, duration, hz) for start, duration, hz in notes)
        finish = 0.25 * key(t - 0.286, 0.224, 392)
        yield 0.75 * splash + 0.48 * bubble + 0.88 * phrase + finish


def save(name, sound, peak):
    # Remove subsonic rumble before setting the final level. Keep both ends at zero.
    samples = []
    dc = 0.0
    for sample in sound:
        dc += one_pole(30) * (sample - dc)
        samples.append(sample - dc)
    gain = 32767 * peak / max(map(abs, samples))
    duration = (len(samples) - 1) / RATE
    pcm = [round(v * gain * edge(i / RATE, duration, 0.001, 0.005))
           for i, v in enumerate(samples)]
    with wave.open(str(OUTPUT / name), "wb") as wav:
        wav.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        wav.writeframes(struct.pack(f"<{len(pcm)}h", *pcm))


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    save("select.wav", selection(), 0.59)
    save("slash.wav", slash(), 0.82)
    save("catch.wav", fish_catch(), 0.70)
