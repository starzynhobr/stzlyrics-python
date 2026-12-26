from datetime import datetime, timedelta, timezone

import pytest
from PySide6.QtCore import QBuffer, QIODevice
from PySide6.QtGui import QColor, QImage

from app.controller import _PlaybackClock
from app.services.media_session import LivePosition, MediaState
from app.ui.cover_color import accent_from_cover

NOW = datetime(2026, 12, 26, 20, 0, tzinfo=timezone.utc)


def at(seconds):
    return NOW + timedelta(seconds=seconds)


def test_stale_position_is_advanced_to_now():
    assert LivePosition().resolve(28.0, 200.0, True, at(-4.2), "t", NOW) == (pytest.approx(32.2), True)


def test_paused_and_unusable_timestamps_are_left_alone():
    live = LivePosition()
    assert live.resolve(28.0, 200.0, False, at(-60), "t", NOW) == (28.0, False)
    assert LivePosition().resolve(28.0, 200.0, True, datetime(1601, 1, 1, tzinfo=timezone.utc), "t", NOW) == (28.0, False)
    assert LivePosition().resolve(28.0, 200.0, True, None, "t", NOW) == (28.0, False)
    assert LivePosition().resolve(199.0, 200.0, True, at(-4), "t", NOW) == (200.0, True)


def test_time_spent_paused_is_not_counted_on_resume():
    live = LivePosition()
    live.resolve(28.0, 200.0, True, at(-1), "t", at(0))
    live.resolve(29.0, 200.0, False, at(0), "t", at(1))
    # Playing again, but the timeline still carries the timestamp from before the pause.
    assert live.resolve(29.0, 200.0, True, at(0), "t", at(60))[0] == pytest.approx(29.0)
    assert live.resolve(29.0, 200.0, True, at(0), "t", at(61))[0] == pytest.approx(30.0)
    assert live.resolve(31.5, 200.0, True, at(62.5), "t", at(63))[0] == pytest.approx(32.0)


def state(position, live=True):
    return MediaState("A", "T", position, 200.0, "Playing", "x", True, position_is_live=live)


@pytest.mark.parametrize("offset", (-0.9, 0.9))
def test_clock_converges_to_a_live_position(offset):
    clock = _PlaybackClock()
    clock.apply_state(state(10.0 + offset), now_mono=100.0)
    for step in range(1, 21):
        clock.apply_state(state(10.0 + step * 0.3), now_mono=100.0 + step * 0.3)
    assert clock.estimated_position(106.0) == pytest.approx(16.0, abs=0.06)


def cover(*colors):
    image = QImage(60, 60, QImage.Format_RGB32)
    for x in range(60):
        for y in range(60):
            image.setPixelColor(x, y, QColor(colors[x * len(colors) // 60]))
    buffer = QBuffer()
    buffer.open(QIODevice.WriteOnly)
    image.save(buffer, "PNG")
    return bytes(buffer.data())


def test_accent_follows_the_cover_and_stays_readable():
    green = accent_from_cover(cover("#101010", "#101010", "#3a7d22"))
    assert 80 < green.hsvHue() < 130 and green.value() > 200
    blue = accent_from_cover(cover("#0000aa"))
    assert blue.lightness() > 120
    tint = accent_from_cover(cover("#c3cfc6", "#111111"))
    assert 100 < tint.hsvHue() < 170 and tint.hsvSaturation() > 120
    assert accent_from_cover(cover("#222222", "#dddddd")) is None
    assert accent_from_cover(b"not an image") is None


def test_resume_is_immediate_and_exact_when_the_player_stamps_it():
    live = LivePosition()
    live.resolve(29.0, 200.0, False, at(0), "t", at(1))
    # Resumed at 60.0 and noticed by the poll at 60.25.
    position, is_live = live.resolve(29.0, 200.0, True, at(60), "t", at(60.25))
    assert (position, is_live) == (pytest.approx(29.25), True)
    clock = _PlaybackClock()
    clock.apply_state(MediaState("A", "T", 29.0, 200.0, "Paused", "x", True), now_mono=99.0)
    clock.apply_state(state(29.25), now_mono=100.0)
    assert clock.is_playing and clock.estimated_position(100.5) == pytest.approx(29.75)
