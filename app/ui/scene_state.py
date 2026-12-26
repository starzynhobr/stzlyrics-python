"""State shared by the lyric scenes, and the timing derived from it."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime

from PySide6.QtGui import QColor

BASE_FONT_PX = 37.0  # 28pt at 96 DPI, the default lyric size
MIN_WORD_GAP = 0.13  # words closer than this read as one block


@dataclass(slots=True)
class SceneState:
    lines: list[str] = field(default_factory=lambda: [""])
    slot: int = 0
    previous_text: str = ""
    step: int = 0  # +1 when the lyric advanced by exactly one line
    line_age: float = 10.0  # seconds since the current line appeared
    position: float = 0.0
    duration: float = 0.0
    line_start: float | None = None  # None: plain message, no timing available
    line_end: float = 0.0
    words: list[tuple[float, str]] = field(default_factory=list)  # real word starts, when the source has them
    previous: list[str] = field(default_factory=list)  # words of the previous line
    index: int = 0  # position of the line in the song
    playing: bool = False
    artist: str = ""
    title: str = ""
    source: str = ""
    status: str = ""
    family: str = "Segoe UI"
    font_px: float = BASE_FONT_PX
    color: QColor = field(default_factory=lambda: QColor("#FFFFFF"))
    shadow: QColor | None = field(default_factory=lambda: QColor("#000000"))
    accent: QColor = field(default_factory=lambda: QColor("#4CC9D8"))
    stage: bool = False  # Kinetic: paint a backdrop instead of staying transparent
    theme: str = "daylight"
    language: str = "PT-BR"
    now: datetime = field(default_factory=datetime.now)

    @property
    def text(self) -> str:
        return self.lines[self.slot].strip() if 0 <= self.slot < len(self.lines) else ""

    def previous_words(self) -> list[str]:
        return self.previous or split_words(self.previous_text)

    def line_at(self, relative: int) -> str:
        index = self.slot + relative
        return self.lines[index].strip() if 0 <= index < len(self.lines) else ""


def clamp(value: float) -> float:
    return max(0.0, min(1.0, value))


def ease_out(value: float) -> float:
    return 1.0 - (1.0 - clamp(value)) ** 3


def split_words(text: str) -> list[str]:
    """Split into reveal units; unspaced scripts are revealed in short chunks."""
    words: list[str] = []
    for word in text.split():
        if len(word) > 6 and sum(ord(char) >= 0x2E80 for char in word) > len(word) / 2:
            words.extend(word[i:i + 3] for i in range(0, len(word), 3))
        else:
            words.append(word)
    return words


def sung_seconds(text: str, gap: float) -> float:
    """Estimate how long a line is sung.

    LRC only stores when each line starts, so a line followed by a long
    instrumental gap must not stretch over the whole gap.
    """
    estimate = 0.6 + sum(0.22 + 0.055 * len(word) for word in split_words(text))
    return max(0.2, min(gap * 0.92, estimate * 1.35))


def line_progress(state: SceneState) -> float:
    if state.line_start is None:
        return 1.0
    gap = max(0.2, state.line_end - state.line_start)
    length = sung_seconds(state.text, gap) if state.text else gap
    return clamp((state.position - state.line_start) / length)


def word_starts(words: list[str], total: float) -> list[float]:
    weights = [2.0 + len(word) for word in words]
    scale = total / max(1.0, sum(weights))
    starts, elapsed = [], 0.0
    for weight in weights:
        starts.append(elapsed * scale)
        elapsed += weight
    return starts


def pace_starts(starts: list[float], line_start: float, line_end: float) -> list[float]:
    """Spread out words that the source stamps almost at the same instant.

    Aligned lyrics often bunch several words within a few milliseconds, which
    makes a whole phrase appear at once. Earlier words move ahead first, since a
    slightly early word goes unnoticed and a late one does not.
    """
    if len(starts) < 2:
        return list(starts)
    gap = min(MIN_WORD_GAP, max(0.0, line_end - line_start) / len(starts))
    paced = list(starts)
    for index in range(len(paced) - 2, -1, -1):
        paced[index] = min(paced[index], paced[index + 1] - gap)
    paced[0] = max(paced[0], min(line_start, starts[0]))
    for index in range(1, len(paced)):
        paced[index] = max(paced[index], paced[index - 1] + gap)
    return paced


def timed_words(state: SceneState) -> list[tuple[float, str]]:
    """(start, word) in song time: from the source when word-synced, estimated otherwise."""
    start = state.line_start or 0.0
    if state.words:
        paced = pace_starts([begin for begin, _ in state.words], start, state.line_end)
        return [(begin, word) for begin, (_, word) in zip(paced, state.words)]
    words = split_words(state.text)
    gap = max(0.2, state.line_end - start)
    return [(start + offset, word) for offset, word in zip(word_starts(words, sung_seconds(state.text, gap)), words)]
