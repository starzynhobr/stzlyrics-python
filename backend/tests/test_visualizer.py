import time

import numpy as np

from stzlyrics.settings import Settings
from stzlyrics.visualizer import Visualizer


class Source:
    id = name = "Speakers"
    rate = 48_000
    opened = closed = 0

    def __init__(self):
        Source.opened += 1
        self.at = 0
        self.began = time.monotonic()

    def read(self):
        end = int((time.monotonic() - self.began) * self.rate)
        wave = 0.1 * np.sin(2 * np.pi * 1000 * np.arange(self.at, end) / self.rate)
        self.at = end
        return np.column_stack([wave, wave]).astype(np.float32)

    def close(self):
        Source.closed += 1


def until(condition, seconds=3.0):
    deadline = time.monotonic() + seconds
    while not condition():
        assert time.monotonic() < deadline
        time.sleep(0.01)


def test_listens_only_while_it_is_on(monkeypatch):
    monkeypatch.setattr("stzlyrics.visualizer.loopback.default_output", lambda: "Speakers")
    sent = []
    visualizer = Visualizer(sent.append, Source)
    visualizer.configure(None)
    time.sleep(0.05)
    assert not sent and not Source.opened
    visualizer.configure((31, "balanced"))
    until(lambda: len(sent) > 30)
    assert sent[0] == {"type": "audio", "device": "Speakers", "rate": 48_000}
    assert len(sent[-1]["levels"]) == 31 and abs(max(sent[-1]["levels"]) + 20) < 0.2
    assert abs(sent[-1]["peak"][0] - 1000) < 0.1
    visualizer.configure((121, "fast"))
    until(lambda: len(sent[-1]["levels"]) == 121)
    visualizer.configure(None)
    until(lambda: Source.closed == 1)
    count = len(sent)
    time.sleep(0.1)
    assert len(sent) == count and Source.opened == 1
    visualizer.stop()


def test_recovers_when_the_output_disappears(monkeypatch):
    monkeypatch.setattr("stzlyrics.visualizer.RETRY_SECONDS", 0.02)
    monkeypatch.setattr("stzlyrics.visualizer.loopback.default_output", lambda: "Speakers")
    attempts = []

    def open_source():
        attempts.append(1)
        if len(attempts) < 3:
            raise OSError("unplugged")
        return Source()

    sent = []
    visualizer = Visualizer(sent.append, open_source)
    visualizer.configure((11, "balanced"))
    until(lambda: any(m["type"] == "bands" for m in sent))
    assert sent[0]["device"] is None
    visualizer.stop()


def test_settings_merge_field_by_field(tmp_path):
    settings = Settings(tmp_path / "s.json")
    assert settings.update({"visualizer": {"on": True, "lines": 50, "height": 400, "what": 1}})
    kept = Settings(tmp_path / "s.json").values["visualizer"]
    assert (kept["on"], kept["lines"], kept["height"]) == (True, 61, 400) and "what" not in kept
    assert not settings.update({"visualizer": {"height": 400}})


class Kicks(Source):
    def read(self):
        start = self.at
        time_ = np.arange(start, start + len(super().read())) / self.rate
        wave = 0.4 * np.sin(2 * np.pi * 60 * time_) * np.exp(-(time_ % 0.3) * 20)
        return np.column_stack([wave, wave]).astype(np.float32)


def test_the_beat_alone_needs_no_bands(monkeypatch):
    monkeypatch.setattr("stzlyrics.visualizer.loopback.default_output", lambda: "Speakers")
    sent = []
    visualizer = Visualizer(sent.append, Kicks)
    visualizer.configure(None, True)
    until(lambda: any(m["type"] == "pulse" and m["beat"] > 0.5 for m in sent))
    time.sleep(0.1)
    assert not any(m["type"] == "bands" for m in sent)
    visualizer.stop()
