import pytest

from stzlyrics.lrclib_client import LrclibClient, base_title, version_of

LRC = "[00:17.00]one\n[03:20.00]two"


def item(title, duration, synced=LRC, **more):
    return {"artistName": "Band", "trackName": title, "duration": duration, "syncedLyrics": synced, "plainLyrics": "one\ntwo", **more}


def pick(items, title, duration):
    return LrclibClient()._select_best(items, "Band", title, duration)


def test_timing_of_another_recording_is_not_used():
    result = pick([item("Song", 214), item("Song", 301, synced=None)], "Song", 301)
    assert result.found and not result.is_synced
    assert pick([item("Song", 306)], "Song", 301).is_synced  # a few seconds of silence
    assert pick([item("Song", 214)], "Song", 0).is_synced  # the player gives no length
    assert not pick([item("Song", 0, synced="[05:30.00]late")], "Song", 301).is_synced


def test_versions_are_told_apart():
    assert version_of("Song - (2017 Version)") == version_of("Song 2017") == {"2017"}
    assert version_of("Song - Remastered 2011") == version_of("Song") == frozenset()
    assert version_of("Canção (Ao Vivo)") == {"live"}
    # Same length on paper, but timed for the original.
    assert not pick([item("Song", 284)], "Song - (2017 Version)", 284).is_synced
    assert pick([item("Song", 284)], "Song - Remastered 2011", 284).is_synced


@pytest.mark.parametrize("title, base", [("Song - (2017 Version)", "Song"), ("Song (feat. X) [Live]", "Song"), ("Anti-Hero", "Anti-Hero"), ("(Intro)", "(Intro)")])
def test_base_title(title, base):
    assert base_title(title) == base


def test_second_search_finds_the_version_under_another_spelling(monkeypatch):
    answers = {"Song - (2017 Version)": [item("Song (2017 Version)", 284, synced=None)], "Song": [item("Song", 284), item("Song 2017", 284, synced="[00:26.00]right")]}

    class Response:
        status_code = 200

        def __init__(self, payload):
            self.json = lambda: payload

        def raise_for_status(self):
            pass

    client = LrclibClient()
    monkeypatch.setattr(client.session, "get", lambda url, params, timeout: Response(answers[params["track_name"]]))
    result = client.search("Band", "Song - (2017 Version)", duration_seconds=284)
    assert result.is_synced and "right" in result.lyrics_text
