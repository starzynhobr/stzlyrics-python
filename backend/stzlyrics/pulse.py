"""The beat and the intensity of what plays, each 0 to 1, for the lyrics to move with."""

from __future__ import annotations

import numpy as np

SILENCE_DB = -70.0
KICK_HZ = (35.0, 150.0)
KICK_DB = 8.0  # above the usual level of the lows, a full beat
LIFT_DB = 5.0  # above the usual level of the song, a full chorus
BEAT_FADE = 0.17  # seconds


def _follow(value: float, goal: float, seconds: float, pace: float) -> float:
    return value + (goal - value) * (1.0 - float(np.exp(-seconds / pace)))


class Pulse:
    def __init__(self, rate: int) -> None:
        size = 2048 * 2 ** round(np.log2(rate / 48_000))
        # Leans on the newest samples, so a kick shows while it is heard.
        rise = int(size * 0.85)
        self._window = np.concatenate([np.sin(np.linspace(0, np.pi / 2, rise)) ** 2, np.cos(np.linspace(0, np.pi / 2, size - rise)) ** 2])
        self._gain = 4.0 / float(size * np.sum(self._window**2))
        self._low = slice(max(1, int(KICK_HZ[0] * size / rate)), int(KICK_HZ[1] * size / rate) + 1)
        self._recent = np.zeros(size)
        self._usual: float | None = None  # of the lows
        self._short = self._long = 0.0  # mean power
        self._heard = 0.0
        self.beat = self.lift = 0.0

    def feed(self, samples: np.ndarray) -> None:
        if len(samples):
            mono = samples.mean(axis=1)[-len(self._recent) :]
            self._recent = np.concatenate([self._recent[len(mono) :], mono])

    def advance(self, seconds: float) -> tuple[float, float]:
        power = np.abs(np.fft.rfft(self._recent * self._window)) ** 2 * self._gain
        total = max(float(power.sum()), 1e-14)
        low = 10.0 * np.log10(max(float(power[self._low].sum()), 1e-14))
        self.beat *= float(np.exp(-seconds / BEAT_FADE))
        if total < 10 ** (SILENCE_DB / 10):
            self.lift = _follow(self.lift, 0.0, seconds, 0.5)
            return self.beat, self.lift
        if self._usual is None:
            self._usual, self._short, self._long = low, total, total
        self.beat = max(self.beat, min(1.0, max(0.0, (low - self._usual) / KICK_DB)))
        self._usual = max(SILENCE_DB, _follow(self._usual, low, seconds, 0.7))
        # A plain average at first, so the opening second does not count more than the rest.
        self._heard += seconds
        self._short = _follow(self._short, total, seconds, min(1.2, self._heard))
        self._long = _follow(self._long, total, seconds, min(24.0, self._heard))
        louder = 10.0 * float(np.log10(self._short / self._long))
        self.lift = _follow(self.lift, min(1.0, max(0.0, louder / LIFT_DB)), seconds, 0.6)
        return self.beat, self.lift
