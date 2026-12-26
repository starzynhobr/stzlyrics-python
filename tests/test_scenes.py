import logging
import time

import pytest
from PySide6.QtCore import QObject, QRectF, Signal
from PySide6.QtGui import QImage, QPainter
from PySide6.QtWidgets import QApplication

from app.config import AppConfig, AppPaths
from app.controller import AppController
from app.i18n import SETTINGS_UI_TEXTS
from app.layout_presets import PRESET_ORDER, LayoutPreset, normalize_layout_preset
from app.services.lyrics_sync import LyricsSynchronizer, parse_lrc
from app.services.media_session import MediaState
from app.ui.overlay_window import OverlayWindow
from app.ui.scene_state import SceneState, line_progress, split_words, sung_seconds, word_starts
from app.ui.scenes import paint_scene, scene_size
from app.ui.settings_window import SettingsWindow
from app.ui.system_tray import TrayController

SCENES = ("karaoke", "kinetic", "terminal")


@pytest.fixture(scope="module")
def app():
    return QApplication.instance() or QApplication([])


def render(scene: str, state: SceneState) -> QImage:
    size = scene_size(scene, state.font_px, 960)
    image = QImage(round(size.width()), round(size.height()), QImage.Format_ARGB32)
    image.fill(0)
    painter = QPainter(image)
    paint_scene(scene, painter, QRectF(image.rect()), state)
    painter.end()
    return image


def test_every_preset_is_listed_and_translated():
    assert set(PRESET_ORDER) == {preset.value for preset in LayoutPreset}
    for texts in SETTINGS_UI_TEXTS.values():
        for preset in PRESET_ORDER:
            assert texts[f"preset_{preset}"]
    assert normalize_layout_preset("nope") == "detailed"


def test_current_span_handles_shared_timestamps_and_last_line():
    sync = LyricsSynchronizer()
    assert sync.current_span() is None
    sync.load(parse_lrc("[00:01.00]a\n[00:01.00]b\n[00:05.00]c"))
    sync.current_line(0.0)
    assert sync.current_span() == (1.0, 5.0)
    sync.current_line(6.0)
    start, end = sync.current_span()
    assert start == 5.0 and end > start


def test_long_gap_does_not_stretch_the_line():
    assert sung_seconds("two words", 60.0) < 5.0
    assert sung_seconds("two words", 1.0) < 1.0


def test_progress_and_word_starts_are_monotonic():
    state = SceneState(lines=["one two three"], line_start=10.0, line_end=14.0)
    values = []
    for position in (0.0, 10.0, 11.0, 12.0, 20.0):
        state.position = position
        values.append(line_progress(state))
    assert values == sorted(values) and values[0] == 0.0 and values[-1] == 1.0
    starts = word_starts(["one", "two", "three"], 3.0)
    assert starts == sorted(starts) and starts[0] == 0.0 and starts[-1] < 3.0


def test_unspaced_scripts_are_revealed_in_chunks():
    text = "音楽が私たちを連れていく"
    assert len(split_words(text)) > 1
    assert "".join(split_words(text)) == text


@pytest.mark.parametrize("scene", SCENES)
@pytest.mark.parametrize("text", ["", "Hi", "音楽が私たちを連れていく", "word " * 60, "x" * 300])
def test_scenes_render_edge_cases(app, scene, text):
    for start in (None, 5.0):
        for position in (0.0, 5.05, 7.0):
            state = SceneState(lines=[text, text], position=position, duration=0.0, line_start=start,
                               line_end=9.0, line_age=0.05, step=1, previous_text=text, shadow=None)
            assert not render(scene, state).isNull()


@pytest.mark.parametrize("scene", ("karaoke", "kinetic"))
def test_scene_changes_while_the_line_is_sung(app, scene):
    state = SceneState(lines=["one two three four"], line_start=0.0, line_end=4.0, position=0.4)
    early = render(scene, state)
    state.position = 2.0
    assert render(scene, state) != early


def test_terminal_is_not_on_top_unless_chosen():
    config = AppConfig()
    assert config.get_preset_always_on_top("karaoke") is True
    assert config.get_preset_always_on_top("terminal") is False
    config.set_preset_always_on_top("terminal", True)
    assert config.get_preset_always_on_top("terminal") is True


def test_settings_terminal_options(app):
    window = SettingsWindow(AppConfig())
    saved = []
    window.save_requested.connect(saved.append)
    assert window.terminal_theme_combo.isHidden()
    window.layout_preset_combo.setCurrentIndex(window.layout_preset_combo.findData("terminal"))
    assert not window.terminal_theme_combo.isHidden()
    assert not window.font_color_edit.isEnabled()
    assert not window.always_on_top_check.isChecked()
    window.terminal_theme_combo.setCurrentIndex(window.terminal_theme_combo.findData("night"))
    window.language_combo.setCurrentText("EN")  # relabelling keeps the selection
    window._emit_save()
    assert (saved[0].layout_preset, saved[0].terminal_theme) == ("terminal", "night")
    window.layout_preset_combo.setCurrentIndex(window.layout_preset_combo.findData("karaoke"))
    assert window.font_color_edit.isEnabled()
    assert window.always_on_top_check.isChecked()
    window.close()


class FakeMedia(QObject):
    state_changed = Signal(object)
    cover_changed = Signal(bytes)
    error = Signal(str)

    def start(self):
        pass

    def stop(self):
        pass


@pytest.fixture
def controller(app, tmp_path):
    config = AppConfig(onboarding_completed=True)
    config.overlay.layout_preset = "karaoke"
    config.lyrics.offset_seconds = 0.0
    paths = AppPaths(tmp_path, tmp_path / "config.json", tmp_path / "cache", tmp_path / "logs", tmp_path / "i.json")
    result = AppController(config, paths, logging.getLogger("test"), OverlayWindow(config), TrayController(),
                           FakeMedia(), None, None)
    result.start()
    yield result
    result.shutdown()
    result.overlay.close()


def play(controller, position, status="Playing"):
    controller._on_media_state(MediaState("Artist", "Song", position, 60.0, status, "x!Spotify", True))


def test_controller_drives_scene_timing(controller):
    overlay = controller.overlay
    play(controller, 2.5)
    controller._track_debounce_timer.stop()
    controller._apply_lyrics_payload("[00:02.00]same\n[00:04.00]same\n[00:08.00]\n[00:12.00]end", True)
    state = overlay._scene_state()
    assert (state.text, state.line_at(1), state.line_start, state.line_end) == ("same", "same", 2.0, 4.0)
    assert overlay._scene_timer.isActive() and overlay._scene_timer.interval() == 33

    # A repeated line must advance on the UI tick, without waiting for a media poll.
    controller._playback_clock.anchor_pos = 4.5
    controller._playback_clock.anchor_time = time.monotonic()
    controller._on_ui_clock_tick()
    state = overlay._scene_state()
    assert (state.line_start, state.step) == (4.0, 1)

    play(controller, 9.0)
    assert overlay._scene_state().text == ""
    assert overlay._scene_state().line_start == 8.0

    for preset in PRESET_ORDER:
        controller._switch_layout_preset(preset)
        play(controller, 9.0)
        assert not overlay.grab().isNull()
        assert overlay._scene_timer.isActive() == (preset in SCENES)


def test_scene_animation_stops_when_idle(controller):
    overlay = controller.overlay
    play(controller, 2.5)
    play(controller, 2.5, "Paused")
    overlay._line_changed_at = 0.0
    overlay._sync_scene_timer()
    assert not overlay._scene_timer.isActive()
    controller._switch_layout_preset("terminal")
    assert overlay._scene_timer.interval() == 1000
    overlay.hide()
    assert not overlay._scene_timer.isActive()
    controller._on_media_state(MediaState.empty())
    assert overlay._scene_state().title == ""


def test_word_scenes_use_their_own_offset(controller):
    controller.config.lyrics.offset_seconds = 0.3
    play(controller, 2.5)
    controller._track_debounce_timer.stop()
    controller._apply_lyrics_payload("[00:02.000]<00:02.000>one <00:03.000>two<00:04.000>\n[00:05.000]end", True)
    state = controller.overlay._scene_state()
    lead = controller.overlay.word_lead()
    assert 0 < lead < 0.2
    assert [(start + lead, word) for start, word in state.words] == [
        (pytest.approx(2.0), "one"), (pytest.approx(3.0), "two")]
    assert (state.line_start + lead, state.line_end + lead) == (pytest.approx(2.0), pytest.approx(4.0))
    controller._switch_layout_preset("context_2_2")
    assert controller._lyric_offset() == 0.3


def test_upgrade_failure_keeps_current_lyrics(controller):
    play(controller, 2.5)
    controller._track_debounce_timer.stop()
    controller._apply_lyrics_payload("[00:02.00]keep", True)
    base = {"request_id": 1, "track_seq": controller._current_track_seq, "track_key": controller._current_track_key,
            "upgrade": True}
    controller._on_lyrics_result({**base, "found": False, "transient_error": True, "outcome": "FAIL_TRANSIENT_NETWORK"})
    assert controller.overlay._scene_state().text == "keep"
    assert not controller._transient_retry_timer.isActive()
    controller._on_lyrics_result({**base, "found": True, "is_synced": True, "lyrics_text": "[00:02.00]<00:02.00>better"})
    assert controller.overlay._scene_state().text == "better"
