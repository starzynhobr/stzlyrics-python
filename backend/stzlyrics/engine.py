"""Turns the media session into messages for the interface.

The backend never decides what is on screen: it sends the track, its lyrics with
timing, and the playback clock. The interface animates from those on its own.
"""

from __future__ import annotations

import base64
import logging
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Callable

from .cache import CachedLyrics, LyricsCache, build_track_cache_key
from .clock import PlaybackClock
from .lrclib_client import SAME_RECORDING_SECONDS, LrclibClient
from .lyrics_sync import parse_lrc
from .media_session import MediaSessionService, MediaState
from .settings import Settings
from .visualizer import Visualizer
from .volume import change_volume
from .wallpaper import sample_wallpaper

logger = logging.getLogger("stzlyrics.engine")

TRACK_SETTLE_SECONDS = 0.35  # players flicker through metadata while changing track
RETRY_SECONDS = 5.0
WALLPAPER_SECONDS = 4.0  # animated wallpapers change colour slowly
Send = Callable[[dict[str, Any]], None]


def lyrics_payload(text: str, synced: bool) -> list[dict[str, Any]]:
    parsed = parse_lrc(text) if synced else None
    if parsed is None or not parsed.is_synced:
        return []
    return [
        {
            "start": line.time_seconds,
            "end": line.end_seconds,
            "text": line.text,
            "words": [[start, word] for start, word in line.words],
        }
        for line in parsed.lines
    ]


def cover_url(data: bytes) -> str | None:
    kinds = ((b"\x89PNG", "png"), (b"\xff\xd8", "jpeg"), (b"RIFF", "webp"), (b"GIF8", "gif"))
    kind = next((name for magic, name in kinds if data.startswith(magic)), None)
    return f"data:image/{kind};base64,{base64.b64encode(data).decode()}" if kind else None


class Engine:
    def __init__(self, folder: Path, send: Send, client: LrclibClient | None = None) -> None:
        self._send = send
        self._lock = threading.RLock()
        self.settings = Settings(folder / "settings.json")
        self.cache = LyricsCache(folder / "cache", folder / "cache" / "index.json", max_entries=1000)
        self.client = client or LrclibClient(timeout_connect=3.0, timeout_read=20.0)
        self.clock = PlaybackClock()
        self.clock.configure(
            seek_threshold_s=1.2, enable_soft_correction=False, soft_correction_gain=0.15, soft_correction_clamp_s=0.8
        )
        self.media = MediaSessionService(self.on_state, self.on_cover, self.on_error)
        self._pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="lyrics")
        self._state = MediaState.empty()
        self._track = ""
        self._length = 0.0  # duration the lyrics were chosen for
        self._timer: threading.Timer | None = None
        self._cancel = threading.Event()
        self._closing = False
        self._wallpaper_wake = threading.Event()
        self._last: dict[str, dict[str, Any]] = {}  # latest message of each kind, for windows that open later
        self.visualizer = Visualizer(self._emit_audio)
        self._emit({"type": "track", "track": None})
        self._emit({"type": "cover", "url": None})
        self._emit({"type": "lyrics", "status": "idle", "lines": []})

    # --- lifecycle ---------------------------------------------------------

    def start(self) -> None:
        self.media.start()
        self._configure_visualizer()
        threading.Thread(target=self._watch_wallpaper, name="wallpaper", daemon=True).start()

    def stop(self) -> None:
        self._closing = True
        self.visualizer.stop()
        self._wallpaper_wake.set()
        self._forget_fetch()
        self.media.stop()
        self._pool.shutdown(wait=False, cancel_futures=True)

    # --- from the interface -------------------------------------------------

    def handle(self, message: dict[str, Any]) -> None:
        command = message.get("cmd")
        if command == "media":
            self.media.control(str(message.get("action")), float(message.get("seconds") or 0.0))
            return
        if command == "volume":
            try:
                wanted = message.get("level")
                level, muted = change_volume(
                    float(message.get("change") or 0.0), None if wanted is None else float(wanted), bool(message.get("mute"))
                )
            except OSError as error:
                logger.info("Could not change the volume: %s", error)
                return
            self._send({"type": "volume", "level": level, "muted": muted})
            return
        with self._lock:
            if command == "hello":
                self._send_settings()
                for item in self._last.values():
                    self._send(item)
                self._send_cache()
            elif command == "set":
                self.settings.update(message.get("patch"))
                self._wallpaper_wake.set()
                self._configure_visualizer()
                self._send_settings()
            elif command == "reload":
                if self._track:
                    self._fetch(use_cache=False)
            elif command == "clear_cache":
                self.cache.clear()
                self._send_cache()
            else:
                logger.warning("Unknown command %r", command)

    # --- from the media thread -----------------------------------------------

    def on_state(self, state: MediaState) -> None:
        with self._lock:
            self._state = state
            if not state.is_active:
                if self._track:
                    self._track = ""
                    self._forget_fetch()
                    self.clock.reset_inactive()
                    self._emit({"type": "track", "track": None})
                    self._emit({"type": "lyrics", "status": "idle", "lines": []})
                return
            self.clock.apply_state(state)
            track = build_track_cache_key(state.artist, state.title)
            if track != self._track and state.artist.strip() and state.title.strip():
                self._track, self._length = track, state.duration_seconds
                self._emit(
                    {
                        "type": "track",
                        "track": {
                            "id": track,
                            "artist": state.artist,
                            "title": state.title,
                            "source": state.source_app.split("!")[-1].removesuffix(".exe"),
                        },
                    }
                )
                self._emit({"type": "lyrics", "status": "loading", "lines": []})
                self._forget_fetch()
                self._later(TRACK_SETTLE_SECONDS, True)
            elif track == self._track and abs(state.duration_seconds - self._length) > SAME_RECORDING_SECONDS:
                # The length arrives after the title, or another version of the same song came on.
                self._length = state.duration_seconds
                self._emit({"type": "lyrics", "status": "loading", "lines": []})
                self._forget_fetch()
                self._later(TRACK_SETTLE_SECONDS, True)
            self._emit(
                {
                    "type": "clock",
                    "position": round(self.clock.estimated_position(), 3),
                    "duration": state.duration_seconds,
                    "playing": self.clock.is_playing,
                    "at": time.time(),
                }
            )

    def on_cover(self, data: bytes) -> None:
        with self._lock:
            self._emit({"type": "cover", "url": cover_url(data)})

    def on_error(self, message: str) -> None:
        logger.warning(message)

    # --- visualizer ---------------------------------------------------------------

    def _configure_visualizer(self) -> None:
        values = self.settings.values
        wanted = values["visualizer"]
        # The terminal is a panel: it does not move with the beat.
        pulse = values["beat"] > 0 and values["visible"] and values["mode"] != "terminal"
        self.visualizer.configure((wanted["lines"], wanted["detail"]) if wanted["on"] else None, pulse)

    def _emit_audio(self, message: dict[str, Any]) -> None:
        # Not under the lock: levels come 60 times a second, and `stop` waits for that thread.
        if message["type"] == "audio":
            self._last["audio"] = message
        self._send(message)

    # --- wallpaper --------------------------------------------------------------

    def _watch_wallpaper(self) -> None:
        """Send the wallpaper's pixels while the accent follows it; otherwise sleep until a setting changes."""
        shown: bytes | None = None
        while not self._closing:
            following = self.settings.values["accent"] == "desktop"
            self._wallpaper_wake.wait(WALLPAPER_SECONDS if following and shown else None if not following else 0)
            self._wallpaper_wake.clear()
            if self._closing or self.settings.values["accent"] != "desktop":
                shown = None
                continue
            try:
                pixels = sample_wallpaper(self.settings.values["monitor"])
            except OSError:
                logger.exception("Could not read the wallpaper")
                pixels = None
            if pixels and pixels != shown:
                with self._lock:
                    self._emit({"type": "desktop", "pixels": base64.b64encode(pixels).decode()})
            shown = pixels or shown or b"unreadable"

    # --- lyrics ---------------------------------------------------------------

    def _later(self, seconds: float, use_cache: bool) -> None:
        self._timer = threading.Timer(seconds, self._fetch, kwargs={"use_cache": use_cache})
        self._timer.daemon = True
        self._timer.start()

    def _forget_fetch(self) -> None:
        self._cancel.set()
        if self._timer is not None:
            self._timer.cancel()

    def _fetch(self, use_cache: bool) -> None:
        with self._lock:
            self._forget_fetch()
            track, state = self._track, self._state
            if not track:
                return
            cached = self.cache.get(track) if use_cache else None
            if cached is not None:
                known, length = cached.entry.duration, state.duration_seconds
                if length <= 0 or (known > 0 and abs(known - length) <= SAME_RECORDING_SECONDS):
                    self._show(cached.content, cached.is_synced)
                    return
            self._cancel = threading.Event()
            self._pool.submit(self._search, track, state, self._cancel)

    def _search(self, track: str, state: MediaState, cancel: threading.Event) -> None:
        try:
            result = self.client.search(
                state.artist, state.title, duration_seconds=state.duration_seconds, cancel_event=cancel
            )
        except Exception:
            logger.exception("Lyrics search failed")
            return
        with self._lock:
            if cancel.is_set() or track != self._track:
                return
            if result.found:
                self.cache.put(track, result.lyrics_text, result.is_synced, state.artist, state.title, state.duration_seconds)
                self._send_cache()
                self._show(result.lyrics_text, result.is_synced)
            elif self._last["lyrics"]["lines"]:
                return  # a failed reload keeps what is already showing
            elif result.transient_error and (cached := self._saved_without_length(track)):
                self._show(cached.content, cached.is_synced)
            elif result.transient_error:
                self._emit({"type": "lyrics", "status": "offline", "lines": []})
                self._later(RETRY_SECONDS, True)
            else:
                self._emit({"type": "lyrics", "status": "missing", "lines": []})

    def _saved_without_length(self, track: str) -> CachedLyrics | None:
        """Lyrics saved by older versions, unchecked but better than nothing while offline."""
        cached = self.cache.get(track)
        return cached if cached is not None and cached.entry.duration <= 0 else None

    def _show(self, text: str, synced: bool) -> None:
        lines = lyrics_payload(text, synced)
        self._emit({"type": "lyrics", "status": "synced" if lines else "unsynced", "lines": lines})

    # --- messages -------------------------------------------------------------

    def _emit(self, message: dict[str, Any]) -> None:
        self._last[message["type"]] = message
        self._send(message)

    def _send_settings(self) -> None:
        self._send({"type": "settings", "settings": self.settings.values})

    def _send_cache(self) -> None:
        self._send({"type": "cache", "count": self.cache.count()})
