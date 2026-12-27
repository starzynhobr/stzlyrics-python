"""Original backing track of the promo film: 8 bars that loop. Usage: python film_music.py out.wav (needs numpy and scipy)"""
import sys

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

SR, BPM, BEATS = 48000, 96, 32
BEAT = 60 / BPM
N = round(BEATS * BEAT * SR)
rng = np.random.default_rng(7)
# Two passes are rendered and the second one kept, so every tail wraps into the start of the loop.
buses = {name: np.zeros((2 * N + SR * 4, 2)) for name in ("drums", "bass", "pad", "arp", "fx")}


def band(x, kind, freq, order=2):
    return sosfilt(butter(order, freq, kind, fs=SR, output="sos"), x, axis=0)


def put(bus, beat, sound, gain=1.0, pan=0.0):
    left, right = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    stereo = sound if sound.ndim == 2 else np.stack([sound * left, sound * right], 1) * 1.414
    for turn in (0, 1):
        at = round(beat * BEAT * SR) + turn * N
        if at >= 0:
            piece = stereo[: len(buses[bus]) - at]
            buses[bus][at : at + len(piece)] += piece * gain


def time(seconds):
    return np.arange(round(seconds * SR)) / SR


def saw(freq, t, phase=0.0):
    out = np.zeros_like(t)
    for k in range(1, int(min(40, 14000 / freq)) + 1):
        out += np.sin(2 * np.pi * k * (freq * t + phase)) / k
    return out * 0.6


note = lambda midi: 440 * 2 ** ((midi - 69) / 12)

t = time(0.5)
KICK = np.sin(2 * np.pi * (46 * t + 9.5 * (1 - np.exp(-t * 34)))) * np.exp(-t * 7.5) + band(rng.normal(size=len(t)), "highpass", 2500) * np.exp(-t * 320) * 0.35
KICK = np.tanh(KICK * 1.9)
t = time(0.6)
SNARE = band(rng.normal(size=(len(t), 2)), "bandpass", [900, 8500]) * np.exp(-t * 11)[:, None] * 0.9 + (np.sin(2 * np.pi * (185 * t + 1.2 * (1 - np.exp(-t * 60)))) * np.exp(-t * 20))[:, None] * 0.8
t = time(0.12)
HAT = band(rng.normal(size=len(t)), "highpass", 8000) * np.exp(-t * 60)
t = time(3.5)
IMPACT = np.sin(2 * np.pi * (34 * t + 7 * (1 - np.exp(-t * 9)))) * np.exp(-t * 1.6)
IMPACT = np.stack([IMPACT] * 2, 1) + band(rng.normal(size=(len(t), 2)), "lowpass", 3800) * np.exp(-t * 2.6)[:, None] * 0.35


def riser(beats):
    t = time(beats * BEAT)
    rise = (t / t[-1]) ** 2.2
    noise = rng.normal(size=(len(t), 2))
    dark, light = band(noise, "bandpass", [300, 1500]), band(noise, "bandpass", [1800, 9000])
    return (dark * (1 - rise)[:, None] + light * rise[:, None]) * rise[:, None]


CHORDS = [(45, (57, 60, 64, 71)), (41, (57, 60, 65, 69)), (48, (55, 60, 64, 71)), (43, (55, 59, 62, 69))] * 2
kicks = []
for bar, (root, chord) in enumerate(CHORDS):
    start = bar * 4
    part = 0 if bar < 2 else 1 if bar < 4 else 2
    t = time(4 * BEAT + 0.5)
    shape = np.minimum(1, t / 0.12) * np.minimum(1, np.maximum(0, (t[-1] - t) / 0.5))
    for i, key in enumerate(chord):
        for detune, pan in ((-0.09, -0.8), (0.0, 0.0), (0.1, 0.8)):
            tone = band(saw(note(key + detune), t, rng.random()), "lowpass", [900, 1500, 2600][part])
            put("pad", start, tone * shape, [0.1, 0.1, 0.12][part], pan)
    for step in range(16):
        t = time(0.45)
        key = chord[[0, 2, 1, 3, 2, 1, 3, 2][step % 8]] + (12 if step % 3 else 24)
        pluck = band(saw(note(key), t), "lowpass", [2200, 3200, 5200][part]) * np.exp(-t * 11)
        for echo in range(4):
            put("arp", start + step / 4 + echo * 0.75, pluck, [0.13, 0.2, 0.24][part] * 0.45**echo, [-0.5, 0.5][(step + echo) % 2])
    if part:
        for step in range(8):
            if part == 2 and step in (1,):
                continue
            t = time(0.3)
            tone = band(saw(note(root - 12), t) + 0.9 * np.sin(2 * np.pi * note(root - 12) * t), "lowpass", [0, 420, 900][part])
            put("bass", start + step / 2, tone * np.minimum(1, t / 0.004) * np.exp(-t * 4), 0.27)
    beats = [[0], [0, 1, 2, 3], [0, 1.5, 2.5]][part] if bar != 1 else []
    for beat in beats:
        kicks.append(start + beat)
        put("drums", start + beat, KICK, [0.5, 0.8, 0.95][part])
    for beat in [[], [1, 3], [1, 3]][part]:
        put("drums", start + beat, SNARE, [0, 0.36, 0.55][part])
    for step in range(16 if part == 2 else 8 if part else 0):
        beat = step / 4 if part == 2 else step / 2 + 0.25
        put("drums", start + beat, HAT, 0.5 if step % 2 else 0.25, 0.3)
for beat in (31, 31.25, 31.5, 31.75):
    put("drums", beat, SNARE, 0.25 + (beat - 31) * 0.3)
put("fx", 5, riser(2.75), 0.3)
put("fx", 13, riser(2.75), 0.42)
put("fx", 8, IMPACT, 0.6)
put("fx", 16, IMPACT, 0.95)

# Everything ducks under the kick, which is what makes the track breathe.
duck = np.ones(2 * N + SR * 4)
for beat in kicks:
    for turn in (0, 1):
        at = round(beat * BEAT * SR) + turn * N
        t = np.arange(round(0.42 * SR)) / SR
        duck[at : at + len(t)] = np.minimum(duck[at : at + len(t)], 1 - 0.75 * np.exp(-t * 9))
# Half a beat of silence before each drop.
gate = np.ones_like(duck)
for beat in (7.6, 15.6):
    for turn in (0, 1):
        a, b = (round(x * BEAT * SR) + turn * N for x in (beat, np.ceil(beat)))
        gate[a:b] = np.linspace(1, 0, b - a) ** 3
mix = buses["drums"] + buses["fx"] + sum(buses[name] * duck[:, None] for name in ("bass", "pad", "arp")) * gate[:, None]
mix = band(mix, "highpass", 28)[N : 2 * N]
mix = np.tanh(mix / np.percentile(np.abs(mix), 99.7) * 1.05)
wavfile.write(sys.argv[1], SR, (mix / np.abs(mix).max() * 0.89 * 32767).astype(np.int16))
