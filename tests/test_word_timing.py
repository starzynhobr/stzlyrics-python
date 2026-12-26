import pytest
from PySide6.QtWidgets import QApplication

from app.config import AppConfig
from app.services.cache import LyricsCache, build_track_cache_key, build_word_cache_key
from app.services.lrclib_client import LrclibClient
from app.services.lyrics_sync import LyricsSynchronizer, parse_lrc
from app.services.lyricsfile import lyricsfile_to_lrc
from app.ui import kinetic
from app.ui.fonts import FONTS_DIR, load_bundled_fonts
from app.ui.scene_state import SceneState, pace_starts, timed_words
from app.ui.settings_window import SettingsWindow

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


@pytest.fixture(scope="module")
def app():
    return QApplication.instance() or QApplication([])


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


def test_word_entries_do_not_replace_the_ones_older_versions_read(tmp_path):
    cache = LyricsCache(tmp_path, tmp_path / "index.json")
    cache.put(build_track_cache_key("A", "T"), "[00:01.00]old", True)
    cache.put(build_word_cache_key("A", "T"), "[00:01.00]<00:01.00>new", True)
    assert cache.get(build_track_cache_key("A", "T")).content == "[00:01.00]old"


def test_bundled_fonts_load_with_licenses(app):
    families = load_bundled_fonts()
    for voice in kinetic.VOICES[1:]:
        assert voice.display in families and voice.small in families
    assert len(list(FONTS_DIR.glob("OFL-*.txt"))) == len(list(FONTS_DIR.glob("*.ttf")))


@pytest.mark.parametrize("voice", kinetic.VOICES)
@pytest.mark.parametrize("text", [
    "Hi", "You stay in my head", "Tired of feeling this pain", "Guess you haven't left it yet, haven't left it yet",
    "Supercalifragilisticexpialidocious", " ".join(["palavra"] * 30), "A E O", "Coração não é tão simples quanto pensa",
])
def test_posters_place_every_word_inside_the_stage(app, voice, text):
    words = tuple(word.upper() if voice.upper else word for word in text.split())
    for index in range(10):
        poster = kinetic.compose(words, voice, index)
        assert sorted(entry.index for entry in poster.items) == list(range(len(words)))
        for entry in poster.items:
            width = kinetic._glyphs(entry.text, voice, entry.small).advance * entry.px / kinetic.REF
            assert -1 <= entry.x and entry.x + width <= kinetic.STAGE[0] + 1, (poster, entry)
            assert entry.baseline - entry.px * 0.75 >= -1 and entry.baseline <= kinetic.STAGE[1] + 1, entry


def test_real_word_times_win_over_estimates():
    state = SceneState(lines=["one two"], line_start=0.0, line_end=8.0, words=[(0.0, "one"), (5.0, "two")])
    assert timed_words(state)[1][0] == 5.0
    state.words = []
    assert timed_words(state)[1][0] < 5.0


def test_kinetic_settings_round_trip(app):
    config = AppConfig.from_dict({"overlay": {"layout_preset": "kinetic", "kinetic_scale": 9999, "kinetic_background": "x"}})
    assert (config.overlay.kinetic_scale, config.overlay.kinetic_background) == (250, "none")
    window = SettingsWindow(config)
    saved = []
    window.save_requested.connect(saved.append)
    window.kinetic_scale_spin.setValue(130)
    window.kinetic_background_combo.setCurrentIndex(window.kinetic_background_combo.findData("stage"))
    window.kinetic_accent_edit.setText("nope")
    window._emit_save()
    assert not saved
    window.kinetic_accent_edit.setText("#FF8800FF")
    window.word_offset_spin.setValue(0.2)
    window.kinetic_cover_check.setChecked(False)
    window._emit_save()
    values = saved[0]
    assert (values.kinetic_scale, values.kinetic_background, values.kinetic_accent) == (130, "stage", "#FF8800FF")
    assert values.word_offset_seconds == pytest.approx(0.2)
    assert values.kinetic_accent_from_cover is False
    window.close()


def test_colour_goes_to_a_meaningful_word():
    assert kinetic._emphasis(("DON'T", "BLINK,", "YOU'LL", "MISS", "IT")) == 1
    assert kinetic._emphasis(("porque", "você", "sonha")) == 2
    assert kinetic._emphasis(("you're", "it")) == 0


@pytest.mark.parametrize("title, short", [
    ("And We Run (feat. Xzibit)", "And We Run"), ("Song - Remastered 2011", "Song"),
    ("Song - 2011 Remaster", "Song"), ("(I Can't Get No) Satisfaction", "(I Can't Get No) Satisfaction"),
])
def test_title_credits_are_dropped(title, short):
    assert kinetic._short_title(title) == short


def test_bunched_words_are_spread_without_running_late():
    starts = [10.0, 10.8, 10.82, 10.84, 11.6]
    paced = pace_starts(starts, 10.0, 12.0)
    assert all(b - a >= 0.129 for a, b in zip(paced, paced[1:]))
    assert all(p <= s + 1e-6 for p, s in zip(paced, starts))
    # Bunched right at the beginning there is no room before, so they follow each other.
    paced = pace_starts([10.0, 10.01, 10.02], 10.0, 12.0)
    assert paced == pytest.approx([10.0, 10.13, 10.26])
    # Fast rap keeps its own density and never overruns the line.
    fast = pace_starts([10 + i * 0.05 for i in range(20)], 10.0, 11.0)
    assert fast[-1] <= 11.0
    assert pace_starts([5.0, 6.0, 7.0], 5.0, 8.0) == [5.0, 6.0, 7.0]
