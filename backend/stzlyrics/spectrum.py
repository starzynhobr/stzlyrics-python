"""Levels per frequency band, in dBFS: a full-scale sine reads 0 dB in its band, wherever it is.

One transform cannot serve the whole range: what tells 40 Hz from 45 Hz is far too slow for
a hi-hat. So each part of the range has its own length, longest for the lows.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

FLOOR_DB = -140.0
LOW, HIGH = 20.0, 20_000.0
# Bands per octave for each number of lines, and a frequency the bands are centred on.
# 11 lines are the bands of common octave equalizers (20, 39, 78, 156 ... 20000 Hz).
LAYOUTS = {11: (1, 1250.0, -6), 31: (3, 1000.0, -17), 61: (6, 1000.0, -34), 121: (12, 1000.0, -68), 241: (24, 1000.0, -136)}
# From this frequency up, the length of the transform at 48 kHz.
ZONES = ((0.0, 16384), (200.0, 8192), (800.0, 4096), (3200.0, 2048))
DETAIL = {"fast": 0.5, "balanced": 1.0, "precise": 2.0}
# A pure tone spreads over this many bins; narrower bands would not hold all of it.
TONE_BINS = 4.0


def band_centres(lines: int) -> np.ndarray:
    per_octave, reference, first = LAYOUTS[lines]
    return reference * 2.0 ** ((np.arange(lines) + first) / per_octave)


@dataclass(slots=True)
class _Zone:
    size: int
    window: np.ndarray
    scale: float
    bands: slice
    low: np.ndarray  # band edges, in bins
    high: np.ndarray


class Analyzer:
    def __init__(self, rate: int, lines: int = 61, detail: str = "balanced") -> None:
        self.rate = rate
        self.centres = band_centres(lines)
        half = 2.0 ** (0.5 / LAYOUTS[lines][0])
        factor = DETAIL[detail] * 2.0 ** round(np.log2(rate / 48_000))
        self._zones: list[_Zone] = []
        starts = [int(np.searchsorted(self.centres, start)) for start, _ in ZONES] + [lines]
        for (_, base), first, last in zip(ZONES, starts, starts[1:]):
            size = int(base * factor)
            if first == last:
                continue
            centre = self.centres[first:last] * size / rate
            reach = np.maximum(centre * (half - 1 / half) / 2, TONE_BINS / 2)
            middle = centre * (half + 1 / half) / 2
            limit = size / 2 + 0.5
            window = np.hanning(size + 1)[:-1]
            self._zones.append(
                _Zone(size, window[:, None], 4.0 / (size * float(np.sum(window**2))), slice(first, last),
                      np.clip(middle - reach, 0.5, limit), np.clip(middle + reach, 0.5, limit))
            )  # fmt: skip
        self._spectra: dict[int, np.ndarray] = {}
        self.length = max(zone.size for zone in self._zones)
        self._recent = np.zeros((self.length, 2))

    def feed(self, samples: np.ndarray) -> None:
        """Newest samples last, one column per channel; mono counts as both."""
        if not len(samples):
            return
        samples = samples[-self.length :]
        self._recent = np.roll(self._recent, -len(samples), axis=0)
        self._recent[-len(samples) :] = samples

    def levels(self) -> np.ndarray:
        """dBFS of every band now. The two channels are averaged in power, so opposite phases never cancel."""
        power = np.empty(len(self.centres))
        for zone in self._zones:
            spectrum = np.abs(np.fft.rfft(self._recent[-zone.size :] * zone.window, axis=0)) ** 2
            bins = spectrum.mean(axis=1) * zone.scale
            self._spectra[zone.size] = bins
            total = np.concatenate(([0.0], np.cumsum(bins)))
            edges = np.arange(len(total)) - 0.5
            power[zone.bands] = np.interp(zone.high, edges, total) - np.interp(zone.low, edges, total)
        return 10.0 * np.log10(np.maximum(power, 10 ** (FLOOR_DB / 10)))

    def peak(self) -> tuple[float, float] | None:
        """Frequency and level of the strongest tone, read between the bins of the longest transform."""
        size = self._zones[0].size
        bins = self._spectra[size]
        first, last = int(LOW * size / self.rate), min(len(bins) - 2, int(HIGH * size / self.rate))
        top = first + int(np.argmax(bins[first : last + 1]))
        level = 10.0 * np.log10(max(float(bins[max(0, top - 2) : top + 3].sum()), 1e-14))
        if level < FLOOR_DB + 30 or top < 1:
            return None
        a, b, c = np.sqrt(bins[top - 1 : top + 2])
        # Exact for a Hann window: the ratio of the two largest bins gives the offset.
        side, other = (1, c) if c >= a else (-1, a)
        offset = side * (2 * other - b) / (other + b)
        return float((top + offset) * self.rate / size), float(level)
