import pytest

from stzlyrics.lrclib_client import LrclibClient
from stzlyrics.lyrics_sync import LyricsSynchronizer, parse_lrc
from stzlyrics.lyricsfile import lyricsfile_to_lrc

LYRICSFILE = """version: '1.0'
lines:
- text: No 1999, you're un-bound
  start_ms: 1000
  end_ms: 3000
  words:
  - text: 'No '
    start_ms: 1000
  - text: '1999, '
    start_ms: 1400
  - text: 'you''re '
    start_ms: 1900
  - text: un-
    start_ms: 2200
  - text: bound
    start_ms: 2500
- text: Next line
  start_ms: 9000
  end_ms: 10000
"""


def test_lyricsfile_round_trip_keeps_words_and_gaps():
    lines = parse_lrc(lyricsfile_to_lrc(LYRICSFILE)).lines
    assert [line.text for line in lines] == ["No 1999, you're un-bound", "", "Next line"]
    assert lines[0].words == ((1.0, "No"), (1.4, "1999,"), (1.9, "you're"), (2.2, "un-bound"))
    assert lines[0].end_seconds == 3.0
    assert lines[1].time_seconds == 3.0  # instrumental gap
    assert lines[2].words == ()


@pytest.mark.parametrize("content", ["", "{", "lines: 3", "lines:\n- text: a\n", "[]", "lines:\n- text: a\n  start_ms: 5\n"])
def test_unusable_lyricsfile_is_ignored(content):
    assert lyricsfile_to_lrc(content) == ""


def test_unspaced_words_stay_separate():
    line = parse_lrc("[00:01.000]<00:01.000>音楽<00:01.500>が<00:02.000>").lines[0]
    assert line.text == "音楽が"
    assert [word for _, word in line.words] == ["音楽", "が"]


def test_sync_exposes_real_line_end():
    sync = LyricsSynchronizer()
    sync.load(parse_lrc(lyricsfile_to_lrc(LYRICSFILE)))
    sync.current_line(1.5)
    assert sync.current_span() == (1.0, 3.0)
    assert sync.has_words() and len(sync.current_words()) == 4


def item(duration, words=False, artist="A"):
    return {"artistName": artist, "trackName": "T", "duration": duration, "hasWordSync": words,
            "syncedLyrics": f"[00:01.00]line {duration}", "lyricsfile": LYRICSFILE if words else None}


def test_best_match_prefers_same_recording_then_words():
    pick = LrclibClient()._select_best
    assert "<00:01.400>" in pick([item(200), item(201, True)], "A", "T", 200).lyrics_text
    # A different edit must not win just because it has word timing.
    assert "line 200" in pick([item(260, True), item(200)], "A", "T", 200).lyrics_text
    # The artist still matters most.
    assert "line 200" in pick([item(200, True, "Other"), item(200)], "A", "T", 200).lyrics_text
