import asyncio
import time

import pytest

from stzlyrics.media_session import MediaSessionService, MediaState
from stzlyrics.settings import PLUGINS, Settings


class Session:
    source_app_user_model_id = "Spotify.exe"

    def __init__(self):
        self.calls = []

    def __getattr__(self, name):
        if not name.startswith("try_"):
            raise AttributeError(name)

        async def call(*arguments):
            self.calls.append((name, *arguments))

        return call


def control(*arguments, **state):
    session = Session()
    service = MediaSessionService(lambda _: None, lambda _: None, lambda _: None)
    service._pick_session = lambda _: session
    service._last_state = MediaState(is_active=True, polled_at=time.time(), **state)
    asyncio.run(service._control(*arguments))
    return session.calls


def test_buttons_reach_the_player():
    assert control("next", 0) == [("try_skip_next_async",)]
    assert control("previous", 0) == [("try_skip_previous_async",)]
    assert control("toggle", 0) == [("try_toggle_play_pause_async",)]
    assert control("anything", 0) == []


@pytest.mark.parametrize(("position", "seconds", "expected"), [(60, 10, 70), (60, -10, 50), (4, -10, 0), (195, 10, 199.5)])
def test_seeking_stays_inside_the_song(position, seconds, expected):
    ((name, ticks),) = control("seek", seconds, position_seconds=position, duration_seconds=200, playback_status="Paused")
    assert name == "try_change_playback_position_async" and ticks / 10_000_000 == pytest.approx(expected)


def test_every_plugin_keeps_only_valid_settings(tmp_path):
    settings = Settings(tmp_path / "s.json")
    for name, schema in PLUGINS.items():
        assert all(check(default) for default, check in schema.values())
        assert settings.update({name: {"on": True, "barWidth": 5, "style": "nope", "taskbar": True}})
        kept = settings.values[name]
        assert kept["on"] and kept["taskbar"] and kept["barWidth"] == schema["barWidth"][0] and kept["style"] == schema["style"][0]
