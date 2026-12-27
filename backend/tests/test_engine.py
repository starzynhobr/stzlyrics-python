import json
import subprocess
import sys
import time

import pytest

from stzlyrics.engine import Engine, cover_url
from stzlyrics.lrclib_client import LrclibResult
from stzlyrics.media_session import MediaState
from stzlyrics.settings import Settings
from stzlyrics.wallpaper import SIDE, sample_wallpaper

LRC = "[00:01.000]<00:01.000>one <00:01.500>two<00:02.000>\n[00:05.000]end"


class FakeClient:
    def __init__(self, *results):
        self.results = list(results)
        self.calls = 0

    def search(self, artist, title, **_):
        self.calls += 1
        return self.results.pop(0)


def found(text=LRC):
    return LrclibResult(found=True, lyrics_text=text, is_synced=True)


def playing(position=1.0, title="Song", status="Playing"):
    return MediaState("Artist", title, position, 200.0, status, "x!Spotify.exe", True, position_is_live=True)


@pytest.fixture
def make(tmp_path, monkeypatch):
    monkeypatch.setattr("stzlyrics.engine.TRACK_SETTLE_SECONDS", 0.01)
    monkeypatch.setattr("stzlyrics.engine.RETRY_SECONDS", 0.05)
    engines = []

    def build(*results):
        sent = []
        engine = Engine(tmp_path, sent.append, FakeClient(*results))
        engines.append(engine)
        return engine, sent

    yield build
    for engine in engines:
        engine.stop()


def wait_for(sent, status):
    deadline = time.time() + 3
    while time.time() < deadline:
        match = [m for m in sent if m["type"] == "lyrics" and m["status"] == status]
        if match:
            return match[-1]
        time.sleep(0.01)
    raise AssertionError([m.get("status") for m in sent])


def test_track_lyrics_and_clock_reach_the_interface(make):
    engine, sent = make(found())
    engine.on_state(playing())
    lines = wait_for(sent, "synced")["lines"]
    assert lines[0] == {"start": 1.0, "end": 2.0, "text": "one two", "words": [[1.0, "one"], [1.5, "two"]]}
    assert next(m for m in sent if m.get("track"))["track"]["source"] == "Spotify"
    clock = [m for m in sent if m["type"] == "clock"][-1]
    assert clock["playing"] and clock["position"] >= 1.0 and abs(clock["at"] - time.time()) < 3


def test_second_play_comes_from_the_cache(make):
    engine, sent = make(found())
    engine.on_state(playing())
    wait_for(sent, "synced")
    engine.on_state(playing(title="Other"))  # its search has no answer left, so it fails quietly
    sent.clear()
    engine.on_state(playing())
    wait_for(sent, "synced")
    assert engine.cache.count() == 1


def test_offline_retries_by_itself(make):
    engine, sent = make(LrclibResult(found=False, transient_error=True), found())
    engine.on_state(playing())
    wait_for(sent, "offline")
    wait_for(sent, "synced")


def test_failed_reload_keeps_the_lyrics(make):
    engine, sent = make(found(), LrclibResult(found=False, transient_error=True))
    engine.on_state(playing())
    wait_for(sent, "synced")
    engine.handle({"cmd": "reload"})
    time.sleep(0.1)
    assert engine.client.calls == 2
    assert [m["status"] for m in sent if m["type"] == "lyrics"][-1] == "synced"


def test_late_window_gets_the_whole_picture(make):
    engine, sent = make(found())
    engine.on_state(playing())
    wait_for(sent, "synced")
    sent.clear()
    engine.handle({"cmd": "hello"})
    assert {m["type"] for m in sent} == {"settings", "track", "cover", "lyrics", "clock", "cache"}


def test_settings_reject_bad_values_one_by_one(tmp_path):
    settings = Settings(tmp_path / "settings.json")
    assert settings.update({"mode": "karaoke", "size": 9000, "text": "red", "nope": 1, "top": {"karaoke": True}})
    assert (settings.values["mode"], settings.values["size"], settings.values["text"]) == ("karaoke", 100, "#ffffff")
    assert not settings.update({"mode": "karaoke"})
    again = Settings(tmp_path / "settings.json")
    assert again.values["top"] == {"karaoke": True} and "nope" not in again.values
    (tmp_path / "settings.json").write_text("{broken", encoding="utf-8")
    assert Settings(tmp_path / "settings.json").values["mode"] == "kinetic"


def test_wallpaper_is_read_only_while_the_accent_follows_it(make, monkeypatch):
    reads = []
    monkeypatch.setattr("stzlyrics.engine.WALLPAPER_SECONDS", 0.02)
    monkeypatch.setattr("stzlyrics.engine.sample_wallpaper", lambda monitor: reads.append(monitor) or bytes([len(reads) > 3]) * 4)
    engine, sent = make()
    engine.media.start = lambda: None
    engine.start()
    time.sleep(0.1)
    assert not reads
    engine.handle({"cmd": "set", "patch": {"accent": "desktop"}})
    time.sleep(0.4)
    assert len(reads) > 4
    assert len([m for m in sent if m["type"] == "desktop"]) == 2  # only when the picture changes
    engine.handle({"cmd": "set", "patch": {"accent": "#ff0000"}})
    time.sleep(0.1)
    count = len(reads)
    time.sleep(0.1)
    assert len(reads) == count


def test_wallpaper_pixels_have_the_expected_shape():
    pixels = sample_wallpaper()
    assert pixels is None or len(pixels) == SIDE * SIDE * 4


def test_cover_url_only_accepts_images():
    assert cover_url(b"\x89PNG....").startswith("data:image/png;base64,")
    assert cover_url(b"<svg onload=x>") is None and cover_url(b"") is None


def test_process_speaks_json_and_ends_with_stdin(tmp_path):
    process = subprocess.run(
        [sys.executable, "-m", "stzlyrics"],
        input='not json\n{"cmd":"set","patch":{"size":120}}\n', text=True, encoding="utf-8",
        capture_output=True, timeout=20, env={**__import__("os").environ, "STZLYRICS_DATA": str(tmp_path)},
    )
    messages = [json.loads(line) for line in process.stdout.splitlines()]
    assert process.returncode == 0
    assert any(m["type"] == "settings" and m["settings"]["size"] == 120 for m in messages)


def test_lyrics_are_looked_up_again_when_the_length_changes(make):
    engine, sent = make(found(), LrclibResult(found=True, lyrics_text="plain words", is_synced=False))
    engine.on_state(playing())
    wait_for(sent, "synced")
    longer = playing()
    longer.duration_seconds = 301.0  # another version under the same name
    engine.on_state(longer)
    assert wait_for(sent, "unsynced")["lines"] == []
    assert engine.client.calls == 2
    engine.on_state(longer)
    assert engine.client.calls == 2


def test_lyrics_saved_without_a_length_are_checked_once_and_still_work_offline(make):
    engine, sent = make(LrclibResult(found=False, transient_error=True), found())
    engine.cache.put("artist - song", LRC, True)
    engine.on_state(playing())
    wait_for(sent, "synced")
    assert engine.client.calls == 1
    sent.clear()
    engine.on_state(playing(title="Other"))
    wait_for(sent, "synced")
    engine._fetch(use_cache=True)
    assert engine.client.calls == 2  # the second song came from the cache this time
