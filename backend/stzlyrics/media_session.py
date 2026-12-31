from __future__ import annotations

import asyncio
import logging
import threading
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Callable

try:
    from winsdk.windows.media.control import (  # type: ignore
        GlobalSystemMediaTransportControlsSessionManager as GSMTCSessionManager,
    )

    WINSKD_AVAILABLE = True
except Exception:  # pragma: no cover - depends on Windows/winsdk install
    GSMTCSessionManager = None  # type: ignore[assignment]
    WINSKD_AVAILABLE = False


logger = logging.getLogger("stzlyrics.media")
DEBUG_SAMPLE_SECONDS = 0.5
MAX_THUMBNAIL_BYTES = 8 * 1024 * 1024
# The art can arrive after the title, so it is read again a little later.
COVER_READ_DELAYS = (0.0, 1.5, 4.0)
# Windows sometimes fails to answer for a moment; only a lasting silence means nothing is playing.
MISSED_POLLS_ALLOWED = 4
NEW_TRACK_SECONDS = 5.0


def _timespan_to_seconds(value: Any) -> float:
    if value is None:
        return 0.0
    if hasattr(value, "total_seconds"):
        try:
            return float(value.total_seconds())
        except Exception:
            pass
    if hasattr(value, "duration"):
        try:
            return float(value.duration) / 10_000_000.0
        except Exception:
            pass
    if isinstance(value, (int, float)):
        if abs(float(value)) > 100_000:
            return float(value) / 10_000_000.0
        return float(value)
    return 0.0


def _enum_name(value: Any) -> str:
    if value is None:
        return "Unknown"
    name = getattr(value, "name", None)
    if isinstance(name, str) and name:
        return name
    text = str(value)
    if "." in text:
        return text.rsplit(".", 1)[-1]
    return text


def _normalize_track_part(value: str) -> str:
    return " ".join((value or "").strip().lower().split())


@dataclass(slots=True)
class MediaState:
    artist: str = ""
    title: str = ""
    position_seconds: float = 0.0
    duration_seconds: float = 0.0
    playback_status: str = "Unknown"
    source_app: str = ""
    is_active: bool = False
    polled_at: float = 0.0
    position_is_live: bool = False  # position was advanced to the moment of the poll

    @property
    def is_playing(self) -> bool:
        return self.playback_status.lower() == "playing"

    @property
    def track_key(self) -> str:
        artist = _normalize_track_part(self.artist)
        title = _normalize_track_part(self.title)
        base = f"{artist}|{title}"
        if self.duration_seconds > 1:
            duration_bucket = int(round(self.duration_seconds))
            return f"{base}|{duration_bucket}"
        return base

    @property
    def display_track(self) -> str:
        artist = self.artist.strip()
        title = self.title.strip()
        if artist and title:
            return f"{artist} - {title}"
        return title or artist

    @classmethod
    def empty(cls) -> "MediaState":
        return cls(is_active=False, polled_at=time.time())


async def _read_thumbnail(reference: Any) -> bytes:
    from winsdk.windows.storage.streams import DataReader  # type: ignore

    stream = await reference.open_read_async()
    try:
        size = int(stream.size)
        if not 0 < size <= MAX_THUMBNAIL_BYTES:
            return b""
        reader = DataReader(stream.get_input_stream_at(0))
        await reader.load_async(size)
        data = bytearray(size)
        reader.read_bytes(data)
        return bytes(data)
    finally:
        stream.close()


class LivePosition:
    """Advance the reported position to "now".

    Players publish the timeline only every few seconds (Spotify: about 4.5 s)
    together with the time it was measured; read as is, it can be seconds old.
    """

    def __init__(self) -> None:
        self._track = ""
        self._playing: bool | None = None
        self._since: datetime | None = None
        self._measured: Any = None
        self._anchor: Any = None
        self._position = 0.0
        self._new_track_at: datetime | None = None

    def resolve(
        self, position: float, duration: float, playing: bool, measured_at: Any, track: str,
        now: datetime, rate: float = 1.0,
    ) -> tuple[float, bool]:
        # Right after resuming or changing track the timeline can still carry its old
        # timestamp: time before the change was not played.
        changed = bool(self._track) and track != self._track
        fresh = measured_at != self._measured
        # Spotify at times publishes an old position again under a new timestamp. While playing the
        # position has to move, so that says nothing new: following it would replay the same seconds.
        repeated = fresh and playing and self._playing is True and not changed and position == self._position
        if (self._playing is False and playing) or changed:
            self._since = now
        if changed:
            self._new_track_at = now
        if fresh and not repeated:
            self._new_track_at = None
            self._since = None  # a fresh measurement already accounts for the change
            self._anchor = measured_at
        self._playing, self._track, self._measured, self._position = playing, track, measured_at, position
        if not playing or not isinstance(measured_at, datetime):
            return position, False
        if self._since is not None and self._new_track_at is not None and position > NEW_TRACK_SECONDS:
            position = 0.0  # still the end of the previous track
        try:
            start = self._anchor if self._since is None else max(self._anchor, self._since)
            age = (now - start).total_seconds()
        except TypeError:
            return position, False
        limit = duration if duration > 0 else 3600.0
        if not 0.0 <= age <= limit:  # players that never fill the timestamp report the year 1601
            return position, False
        advanced = position + age * (rate if rate > 0 else 1.0)
        return (min(advanced, duration) if duration > 0 else advanced), True


class MediaSessionService:
    """Polls the Windows media session on its own thread and reports through callbacks."""

    def __init__(
        self,
        on_state: Callable[[MediaState], None],
        on_cover: Callable[[bytes], None],  # empty when the track has no art
        on_error: Callable[[str], None],
        poll_interval_ms: int = 300,
    ) -> None:
        self._on_state = on_state
        self._on_cover = on_cover
        self._on_error = on_error
        self._poll_interval_ms = max(150, int(poll_interval_ms))
        self._stop_event = threading.Event()
        self._thread: threading.Thread | None = None
        self._last_debug_poll_log_at = 0.0
        self._last_poll_started_mono = 0.0
        self._live_position = LivePosition()
        self._cover_track = ""
        self._cover_since = 0.0
        self._cover_reads = 0
        self._cover_data: bytes | None = None
        self._loop: asyncio.AbstractEventLoop | None = None
        self._manager: Any = None
        self._soon: asyncio.Event | None = None
        self._last_state = MediaState.empty()

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop_event.clear()
        self._thread = threading.Thread(target=self._thread_main, name="GSMTCWorker", daemon=True)
        self._thread.start()

    def stop(self, timeout: float = 2.0) -> None:
        self._stop_event.set()
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=timeout)
        self._thread = None

    def set_poll_interval_ms(self, poll_interval_ms: int) -> None:
        self._poll_interval_ms = max(150, int(poll_interval_ms))

    def control(self, action: str, seconds: float = 0.0) -> None:
        """previous, next, toggle or seek (by `seconds`), on the player the app follows. Never waits."""
        if self._loop is not None and self._manager is not None:
            asyncio.run_coroutine_threadsafe(self._control(action, seconds), self._loop)

    async def _control(self, action: str, seconds: float) -> None:
        session = self._pick_session(self._manager)
        if session is None:
            return
        try:
            if action == "seek":
                state = self._last_state
                position = state.position_seconds + (time.time() - state.polled_at if state.is_playing else 0.0) + seconds
                if state.duration_seconds > 0:
                    position = min(position, state.duration_seconds - 0.5)
                await session.try_change_playback_position_async(int(max(0.0, position) * 10_000_000))
            elif action == "toggle":
                await session.try_toggle_play_pause_async()
            elif action == "next":
                await session.try_skip_next_async()
            elif action == "previous":
                await session.try_skip_previous_async()
        except Exception as exc:  # pragma: no cover - depends on the player
            logger.info("The player refused %s: %s", action, exc)
            return
        # Show the change now instead of at the next poll.
        await asyncio.sleep(0.08)
        if self._soon is not None:
            self._soon.set()

    def _thread_main(self) -> None:
        try:
            asyncio.run(self._async_loop())
        except Exception as exc:  # pragma: no cover - runtime-specific
            self._on_error(f"GSMTC worker falhou: {exc}")

    async def _async_loop(self) -> None:
        if not WINSKD_AVAILABLE:
            self._on_error("winsdk não está instalado. Execute: pip install winsdk")
            self._on_state(MediaState.empty())
            return

        try:
            manager = await GSMTCSessionManager.request_async()
        except Exception as exc:  # pragma: no cover - depends on Windows runtime
            self._on_error(f"Falha ao inicializar GSMTC: {exc}")
            self._on_state(MediaState.empty())
            return

        self._manager, self._loop, self._soon = manager, asyncio.get_running_loop(), asyncio.Event()
        missed = 0
        while not self._stop_event.is_set():
            state: MediaState | None = None
            try:
                poll_started = time.monotonic()
                gap_ms = 0.0
                if self._last_poll_started_mono > 0.0:
                    gap_ms = max(0.0, (poll_started - self._last_poll_started_mono) * 1000.0)
                self._last_poll_started_mono = poll_started
                state = await self._poll_once(manager)
                poll_elapsed_ms = max(0.0, (time.monotonic() - poll_started) * 1000.0)
                self._emit_poll_debug_log(state, poll_elapsed_ms=poll_elapsed_ms, poll_gap_ms=gap_ms)
            except Exception as exc:  # pragma: no cover - runtime-specific
                self._on_error(f"Erro no polling GSMTC: {exc}")
            if state is not None and state.is_active:
                missed = 0
                self._last_state = state
                self._on_state(state)
            else:
                missed += 1
                if missed > MISSED_POLLS_ALLOWED:
                    self._on_state(MediaState.empty())
            try:
                await asyncio.wait_for(self._soon.wait(), self._poll_interval_ms / 1000.0)
                self._soon.clear()
            except asyncio.TimeoutError:
                pass

    async def _poll_once(self, manager: Any) -> MediaState:
        session = self._pick_session(manager)
        if session is None:
            return MediaState.empty()

        playback_info = self._safe_call(session, "get_playback_info")
        playback_status = _enum_name(getattr(playback_info, "playback_status", None))

        timeline = self._safe_call(session, "get_timeline_properties")
        position_seconds = _timespan_to_seconds(getattr(timeline, "position", None))
        duration_seconds = _timespan_to_seconds(getattr(timeline, "end_time", None))

        try:
            media_props = await session.try_get_media_properties_async()
        except Exception:
            media_props = None

        artist = str(getattr(media_props, "artist", "") or "").strip()
        title = str(getattr(media_props, "title", "") or "").strip()
        source_app = str(getattr(session, "source_app_user_model_id", "") or "")
        position_seconds, is_live = self._live_position.resolve(
            position_seconds,
            duration_seconds,
            playback_status.lower() == "playing",
            getattr(timeline, "last_updated_time", None),
            f"{source_app}|{artist}|{title}",
            datetime.now(timezone.utc),
            float(getattr(playback_info, "playback_rate", None) or 1.0),
        )
        await self._update_cover(f"{artist}|{title}", getattr(media_props, "thumbnail", None))
        return MediaState(
            artist=artist,
            title=title,
            position_seconds=max(0.0, position_seconds),
            duration_seconds=max(0.0, duration_seconds),
            playback_status=playback_status,
            source_app=source_app,
            is_active=bool(artist or title),
            polled_at=time.time(),
            position_is_live=is_live,
        )

    async def _update_cover(self, track: str, thumbnail: Any) -> None:
        now = time.monotonic()
        if track != self._cover_track:
            self._cover_track, self._cover_since, self._cover_reads = track, now, 0
        if self._cover_reads >= len(COVER_READ_DELAYS) or now - self._cover_since < COVER_READ_DELAYS[self._cover_reads]:
            return
        self._cover_reads += 1
        data = b""
        if thumbnail is not None:
            try:
                data = await asyncio.wait_for(_read_thumbnail(thumbnail), timeout=1.0)
            except Exception as exc:  # pragma: no cover - runtime-specific
                logger.debug("Could not read album art: %s", exc)
                return
        if data != self._cover_data:
            self._cover_data = data
            self._on_cover(data)

    def _emit_poll_debug_log(self, state: MediaState, *, poll_elapsed_ms: float = 0.0, poll_gap_ms: float = 0.0) -> None:
        now = time.monotonic()
        if (now - self._last_debug_poll_log_at) < DEBUG_SAMPLE_SECONDS:
            return
        self._last_debug_poll_log_at = now
        logger.debug(
            "player_poll pos=%.3f dur=%.3f playing=%s state=%s source=%r active=%s poll_ms=%.1f gap_ms=%.1f",
            state.position_seconds,
            state.duration_seconds,
            state.is_playing,
            state.playback_status,
            state.source_app,
            state.is_active,
            poll_elapsed_ms,
            poll_gap_ms,
        )

    def _safe_call(self, obj: Any, method_name: str) -> Any:
        method = getattr(obj, method_name, None)
        if callable(method):
            return method()
        return None

    def _pick_session(self, manager: Any) -> Any:
        current = None
        try:
            current = manager.get_current_session()
        except Exception:
            current = None

        sessions: list[Any] = []
        try:
            raw_sessions = manager.get_sessions()
            sessions = list(raw_sessions) if raw_sessions is not None else []
        except Exception:
            sessions = []

        if not sessions and current is not None:
            return current
        if not sessions:
            return None

        def score(session: Any) -> tuple[int, int]:
            source = str(getattr(session, "source_app_user_model_id", "") or "").lower()
            playback_info = self._safe_call(session, "get_playback_info")
            status_name = _enum_name(getattr(playback_info, "playback_status", None)).lower()
            pts = 0
            if "spotify" in source:
                pts += 20
            if status_name == "playing":
                pts += 10
            if current is not None and session == current:
                pts += 5
            return pts, len(source)

        sessions.sort(key=score, reverse=True)
        return sessions[0]
