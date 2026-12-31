"""Listens to the output on a thread of its own and reports, about 60 times a second, every band and the beat."""

from __future__ import annotations

import logging
import threading
import time
from typing import Any, Callable

import numpy as np

from . import loopback
from .pulse import Pulse
from .spectrum import FLOOR_DB, Analyzer

logger = logging.getLogger("stzlyrics.visualizer")

FRAME_SECONDS = 1 / 60
DEVICE_CHECK_SECONDS = 1.0
RETRY_SECONDS = 1.0
QUIET_SECONDS = 0.06  # Windows sends nothing at all while nothing plays
# After a while of silence it looks less often, which costs next to nothing.
IDLE_AFTER_SECONDS = 3.0
IDLE_FRAME_SECONDS = 0.05


class Visualizer:
    def __init__(self, send: Callable[[dict[str, Any]], None], source: Callable[[], Any] | None = None) -> None:
        self._send = send
        self._open = source or loopback.Loopback
        self._wanted: tuple[int, str] | None = None  # lines and detail of the bands
        self._pulse = False
        self._wake = threading.Event()
        self._thread: threading.Thread | None = None
        self._closing = False

    def configure(self, bands: tuple[int, str] | None, pulse: bool = False) -> None:
        self._wanted, self._pulse = bands, pulse
        if (bands or pulse) and self._thread is None and not self._closing:
            self._thread = threading.Thread(target=self._run, name="visualizer", daemon=True)
            self._thread.start()
        self._wake.set()

    def stop(self) -> None:
        self._closing = True
        self._wanted, self._pulse = None, False
        self._wake.set()
        if self._thread is not None:
            self._thread.join(timeout=2.0)

    def _run(self) -> None:
        loopback.start_com()
        while not self._closing:
            if self._wanted is None and not self._pulse:
                self._wake.wait()
                self._wake.clear()
                continue
            try:
                self._listen()
            except OSError as error:
                logger.info("Audio output lost: %s", error)
                self._send({"type": "audio", "device": None, "rate": 0})
                self._wake.wait(RETRY_SECONDS)
                self._wake.clear()

    def _listen(self) -> None:
        source = self._open()
        try:
            self._send({"type": "audio", "device": source.name, "rate": source.rate})
            built: tuple[int, str] | None = None
            analyzer: Analyzer | None = None
            heard = checked = time.monotonic()
            silent = False
            pulse = Pulse(source.rate)
            told = (0.0, 0.0)
            before = heard
            while self._wanted is not None or self._pulse:
                began = time.monotonic()
                wanted = self._wanted
                if wanted != built:
                    analyzer, built, silent = Analyzer(source.rate, *wanted) if wanted else None, wanted, False
                if began - checked > DEVICE_CHECK_SECONDS:
                    checked = began
                    if loopback.default_output() != source.id:
                        return
                samples = source.read()
                if len(samples):
                    heard = began
                elif began - heard > QUIET_SECONDS:
                    samples = np.zeros((int(source.rate * FRAME_SECONDS), 2), np.float32)
                if self._pulse:
                    pulse.feed(samples)
                    beat, lift = (round(value, 2) for value in pulse.advance(began - before))
                    if (beat, lift) != told:
                        told = (beat, lift)
                        self._send({"type": "pulse", "beat": beat, "lift": lift})
                before = began
                if analyzer is not None:
                    analyzer.feed(samples)
                    levels = analyzer.levels()
                    now_silent = bool(levels.max() <= FLOOR_DB)
                    if not (silent and now_silent):
                        peak = analyzer.peak()
                        self._send(
                            {
                                "type": "bands",
                                "levels": [round(float(level), 1) for level in levels],
                                "peak": peak and [round(peak[0], 2), round(peak[1], 1)],
                            }
                        )
                    silent = now_silent
                frame = IDLE_FRAME_SECONDS if began - heard > IDLE_AFTER_SECONDS else FRAME_SECONDS
                time.sleep(max(0.001, frame - (time.monotonic() - began)))
        finally:
            source.close()
