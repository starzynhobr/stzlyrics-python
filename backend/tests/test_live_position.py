from datetime import datetime, timedelta, timezone

import pytest

from stzlyrics.clock import PlaybackClock
from stzlyrics.media_session import LivePosition, MediaState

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
    clock = PlaybackClock()
    clock.apply_state(state(10.0 + offset), now_mono=100.0)
    for step in range(1, 21):
        clock.apply_state(state(10.0 + step * 0.3), now_mono=100.0 + step * 0.3)
    assert clock.estimated_position(106.0) == pytest.approx(16.0, abs=0.06)


def test_resume_is_immediate_and_exact_when_the_player_stamps_it():
    live = LivePosition()
    live.resolve(29.0, 200.0, False, at(0), "t", at(1))
    # Resumed at 60.0 and noticed by the poll at 60.25.
    position, is_live = live.resolve(29.0, 200.0, True, at(60), "t", at(60.25))
    assert (position, is_live) == (pytest.approx(29.25), True)
    clock = PlaybackClock()
    clock.apply_state(MediaState("A", "T", 29.0, 200.0, "Paused", "x", True), now_mono=99.0)
    clock.apply_state(state(29.25), now_mono=100.0)
    assert clock.is_playing and clock.estimated_position(100.5) == pytest.approx(29.75)


def test_an_old_position_published_again_does_not_replay_the_song():
    live = LivePosition()
    # The player keeps saying 30.0 with a new timestamp every 4.5 s while the song goes on.
    for step in range(60):
        now = step * 0.3
        position, is_live = live.resolve(30.0, 200.0, True, at(now // 4.5 * 4.5), "t", at(now))
        assert is_live and position == pytest.approx(30.0 + now)
    # A real seek is followed at once.
    assert live.resolve(90.0, 200.0, True, at(18), "t", at(18.1))[0] == pytest.approx(90.1)


def test_new_track_starts_at_zero_while_the_timeline_is_still_the_old_one():
    live = LivePosition()
    live.resolve(180.0, 200.0, True, at(0), "old", at(1))
    assert live.resolve(180.0, 200.0, True, at(0), "new", at(2))[0] == pytest.approx(0.0)
    assert live.resolve(180.0, 200.0, True, at(0), "new", at(3))[0] == pytest.approx(1.0)
    assert live.resolve(3.5, 220.0, True, at(4), "new", at(4.2))[0] == pytest.approx(3.7)


def test_a_late_clock_is_corrected_in_one_step():
    clock = PlaybackClock()
    clock.apply_state(state(10.0), now_mono=100.0)
    jumps, before = 0, 10.0
    for step in range(1, 15):
        clock.apply_state(state(9.0 + step * 0.3), now_mono=100.0 + step * 0.3)
        now = clock.estimated_position(100.0 + step * 0.3)
        jumps += abs(now - before - 0.3) > 0.12
        before = now
    assert jumps == 1
