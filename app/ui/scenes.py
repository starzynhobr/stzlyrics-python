"""Painters for the animated lyric scenes (Karaoke, Kinetic, Terminal).

Scenes are pure functions of a SceneState, so the overlay and the welcome
preview render exactly the same thing.
"""

from __future__ import annotations

import re
from functools import lru_cache

from PySide6.QtCore import QLocale, QPointF, QRectF, QSizeF, Qt
from PySide6.QtGui import QColor, QFont, QFontMetricsF, QLinearGradient, QPainter, QPainterPath, QPen, QPolygonF

from app.i18n import normalize_ui_language
from app.layout_presets import SCENE_KARAOKE, SCENE_KINETIC, SCENE_TERMINAL
from app.ui.kinetic import STAGE as KINETIC_STAGE
from app.ui.kinetic import paint_kinetic
from app.ui.scene_state import BASE_FONT_PX, SceneState, clamp, ease_out, line_progress, timed_words

LINE_TRANSITION_SECONDS = 0.28
TERMINAL_SIZE = (780.0, 400.0)
TERMINAL_FONT = "Bahnschrift"
TERMINAL_THEMES = {
    "daylight": {"paper": "#D2CCB4", "ink": "#46423A", "soft": "#8B8470", "panel": "#DDD8C3"},
    "night": {"paper": "#1D1C19", "ink": "#D2CCB4", "soft": "#8D8775", "panel": "#282621"},
}
_LOCALES = {"PT-BR": "pt_BR", "EN": "en_US", "ES": "es_ES", "IT": "it_IT", "DE": "de_DE", "FR": "fr_FR", "JP": "ja_JP"}


def scene_size(scene: str, font_px: float, width: int, kinetic_scale: float = 1.0) -> QSizeF:
    if scene == SCENE_TERMINAL:
        scale = _terminal_scale(font_px)
        return QSizeF(TERMINAL_SIZE[0] * scale, TERMINAL_SIZE[1] * scale)
    if scene == SCENE_KINETIC:
        return QSizeF(KINETIC_STAGE[0] * kinetic_scale, KINETIC_STAGE[1] * kinetic_scale)
    return QSizeF(width, font_px * 3.1)


def _terminal_scale(font_px: float) -> float:
    return max(0.6, min(2.2, font_px / BASE_FONT_PX))


def _font(family: str, px: float, weight: int = 400, spacing: float = 0.0) -> QFont:
    font = QFont(family)
    font.setPixelSize(max(1, round(px)))
    font.setWeight(QFont.Weight(weight))
    if spacing:
        font.setLetterSpacing(QFont.AbsoluteSpacing, spacing)
    return font


@lru_cache(maxsize=256)
def _text_path(text: str, family: str, px: int, weight: int) -> tuple[QPainterPath, float]:
    font = _font(family, px, weight)
    path = QPainterPath()
    path.addText(QPointF(0, 0), font, text)
    return path, QFontMetricsF(font).horizontalAdvance(text)


@lru_cache(maxsize=64)
def _line_paths(text: str, family: str, px: int, weight: int) -> tuple[list[QPainterPath], float]:
    """One path per word: outlining a whole sentence at once costs several times more."""
    metrics = QFontMetricsF(_font(family, px, weight))
    paths = [
        _text_path(match.group(), family, px, weight)[0].translated(metrics.horizontalAdvance(text[:match.start()]), 0)
        for match in re.finditer(r"\S+", text)
    ]
    return paths, metrics.horizontalAdvance(text)


def _fit(text: str, family: str, px: float, weight: int, width: float) -> tuple[str, int]:
    """Shrink down to 55% before resorting to an ellipsis."""
    advance = QFontMetricsF(_font(family, px, weight)).horizontalAdvance(text)
    if advance > width:
        px = max(px * 0.55, px * width / advance * 0.99)
    size = max(1, int(px))
    metrics = QFontMetricsF(_font(family, size, weight))
    return metrics.elidedText(text, Qt.ElideRight, width), size


def _fill_text(p: QPainter, paths: list[QPainterPath], brush, shadow: QColor | None, px: float) -> None:
    if shadow is not None:
        halo = QColor(shadow)
        halo.setAlpha(round(shadow.alpha() * 0.45))
        pen = QPen(halo, max(2.0, px * 0.09), Qt.SolidLine, Qt.RoundCap, Qt.RoundJoin)
        for path in paths:
            p.strokePath(path, pen)
    for path in paths:
        p.fillPath(path, brush)


def _faded(color: QColor, opacity: float) -> QColor:
    result = QColor(color)
    result.setAlphaF(clamp(color.alphaF() * opacity))
    return result


def _sung_width(state: SceneState, text: str, family: str, px: int, weight: int, advance: float) -> float:
    """How far the karaoke fill has travelled, following real word times when available."""
    if not state.words:
        return advance * line_progress(state)
    metrics = QFontMetricsF(_font(family, px, weight))
    cursor, reached = 0, 0.0
    words = timed_words(state)
    for number, (start, word) in enumerate(words):
        if state.position < start:
            break
        found = text.find(word, cursor)
        if found < 0:  # the tail was elided
            return advance
        cursor = found + len(word)
        following = words[number + 1][0] if number + 1 < len(words) else state.line_end
        # A word before a pause is not stretched over the pause.
        length = max(0.08, min(following - start, 0.35 + 0.12 * len(word)))
        left = metrics.horizontalAdvance(text[:found])
        right = metrics.horizontalAdvance(text[:cursor])
        reached = left + (right - left) * clamp((state.position - start) / length)
    return reached


def _draw_gap_dots(p: QPainter, state: SceneState, center: QPointF, progress: float) -> None:
    """Three dots that fill up until the next line, like a karaoke count-in."""
    radius = state.font_px * 0.13
    for index in range(3):
        level = clamp(progress * 3 - index)
        dot = QPointF(center.x() + (index - 1) * radius * 4.2, center.y())
        size = radius * (0.8 + 0.35 * level)
        if state.shadow is not None:
            p.setPen(QPen(_faded(state.shadow, 0.45), radius * 0.5))
        else:
            p.setPen(Qt.NoPen)
        p.setBrush(_faded(state.color, 0.35 + 0.65 * level))
        p.drawEllipse(dot, size, size)


# --- Karaoke ---------------------------------------------------------------


def paint_karaoke(p: QPainter, rect: QRectF, state: SceneState) -> None:
    px = state.font_px
    width = rect.width() - px
    enter = ease_out(state.line_age / LINE_TRANSITION_SECONDS) if state.step == 1 else 1.0
    baseline = rect.top() + px * 1.45
    next_baseline = rect.top() + px * 2.55

    if state.text:
        text, size = _fit(state.text, state.family, px * 1.1, 700, width)
        paths, advance = _line_paths(text, state.family, size, 700)
        # The line grows out of the "next line" slot it was waiting in.
        scale = 0.58 + 0.42 * enter
        p.save()
        p.translate(rect.center().x(), next_baseline + (baseline - next_baseline) * enter)
        p.scale(scale, scale)
        p.translate(-advance / 2, 0)
        reached = _sung_width(state, text, state.family, size, 700, advance)
        waiting = _faded(state.color, 0.38)
        if state.line_start is not None and reached <= 0.0:
            brush = waiting
        elif state.line_start is None or reached >= advance - 0.5:
            brush = state.color
        else:
            edge = max(size * 0.35, 1.0)
            x = -edge + (advance + edge) * reached / advance
            brush = QLinearGradient(x, 0, x + edge, 0)
            brush.setColorAt(0, state.color)
            brush.setColorAt(1, waiting)
        _fill_text(p, paths, brush, state.shadow, size)
        p.restore()
    elif state.line_start is not None:
        _draw_gap_dots(p, state, QPointF(rect.center().x(), baseline - px * 0.35), line_progress(state))

    upcoming = state.line_at(1)
    if upcoming:
        text, size = _fit(upcoming, state.family, px * 0.6, 600, width)
        paths, advance = _line_paths(text, state.family, size, 600)
        p.save()
        p.translate(rect.center().x() - advance / 2, next_baseline)
        p.setOpacity(p.opacity() * enter)
        _fill_text(p, paths, _faded(state.color, 0.6), state.shadow, size)
        p.restore()


# --- Terminal --------------------------------------------------------------


def _time(seconds: float) -> str:
    minutes, secs = divmod(max(0, int(seconds)), 60)
    return f"{minutes:02d}:{secs:02d}"


def paint_terminal(p: QPainter, rect: QRectF, state: SceneState) -> None:
    colors = {key: QColor(value) for key, value in TERMINAL_THEMES.get(state.theme, TERMINAL_THEMES["daylight"]).items()}
    paper, ink, soft, panel = colors["paper"], colors["ink"], colors["soft"], colors["panel"]
    w, h = TERMINAL_SIZE

    def text(box: QRectF, value: str, px: float, color: QColor, *, spacing: float = 0.0,
             align=Qt.AlignLeft | Qt.AlignVCenter, weight: int = 400) -> None:
        font = _font(TERMINAL_FONT, px, weight, spacing)
        p.setFont(font)
        p.setPen(color)
        p.drawText(box, align | Qt.TextSingleLine, QFontMetricsF(font).elidedText(value, Qt.ElideRight, box.width()))

    p.save()
    p.translate(rect.topLeft())
    p.scale(rect.width() / w, rect.height() / h)
    p.setClipRect(QRectF(0, 0, w, h))

    p.fillRect(QRectF(0, 0, w, h), paper)
    p.setPen(QPen(_faded(ink, 0.055), 1))
    for x in range(8, int(w), 8):
        p.drawLine(QPointF(x, 0), QPointF(x, h))
    for y in range(8, int(h), 8):
        p.drawLine(QPointF(0, y), QPointF(w, y))

    # Header rule
    p.fillRect(QRectF(28, 27, 7, 7), ink)
    text(QRectF(44, 20, 300, 21), "STZLYRICS", 14, ink, spacing=3.5)
    text(QRectF(w - 328, 20, 300, 21), state.source, 13, soft, spacing=0.6, align=Qt.AlignRight | Qt.AlignVCenter)
    p.setPen(QPen(ink, 1))
    p.drawLine(QPointF(28, 48.5), QPointF(w - 28, 48.5))
    p.setPen(QPen(_faded(ink, 0.4), 1))
    p.drawLine(QPointF(28, 51.5), QPointF(w - 28, 51.5))

    # Left column: clock, date, track
    left, left_w = 28.0, 206.0
    text(QRectF(left, 66, left_w, 64), state.now.strftime("%H:%M"), 62, ink, spacing=1.0, weight=300)
    locale = QLocale(_LOCALES[normalize_ui_language(state.language)])
    text(QRectF(left, 134, left_w, 20), locale.toString(state.now.date(), "dddd, d MMM yyyy"), 14, ink, spacing=0.4)
    p.setPen(QPen(_faded(ink, 0.4), 1))
    p.drawLine(QPointF(left, 170.5), QPointF(left + left_w, 170.5))
    if state.title or state.artist:
        p.setPen(Qt.NoPen)
        p.setBrush(ink)
        if state.playing:
            p.drawPolygon(QPolygonF([QPointF(left, 189), QPointF(left + 11, 195), QPointF(left, 201)]))
        else:
            p.drawRect(QRectF(left, 189, 4, 12))
            p.drawRect(QRectF(left + 7, 189, 4, 12))
        text(QRectF(left + 22, 184, left_w - 22, 23), state.title, 17, ink, weight=600)
        text(QRectF(left + 22, 208, left_w - 22, 20), state.artist, 14, ink)
    if state.status:
        p.setFont(_font(TERMINAL_FONT, 13))
        p.setPen(ink)
        p.drawText(QRectF(left, 244, left_w, 84), Qt.AlignLeft | Qt.AlignTop | Qt.TextWordWrap, state.status)

    # Lyric list
    box = QRectF(262, 68, w - 262 - 28, 264)
    p.fillRect(box.translated(4, 4), _faded(ink, 0.18))
    p.fillRect(box, panel)
    row_h, bar_y = 38.0, box.top() + 18 + 2 * 38.0
    enter = ease_out(state.line_age / LINE_TRANSITION_SECONDS)
    slide = row_h * (1.0 - enter) if state.step == 1 else 0.0
    p.save()
    # Whole rows only at rest; lines enter and leave under the panel's margin.
    p.setClipRect(box.adjusted(0, 18, 0, -18))
    for relative in range(-3, 5):
        value = state.line_at(relative)
        y = bar_y + relative * row_h + slide
        if relative == 0 or not value or y + row_h < box.top() or y > box.bottom():
            continue
        color = soft if relative < 0 else ink
        p.fillRect(QRectF(box.left() + 30, y + row_h / 2 - 2.5, 5, 5), color)
        text(QRectF(box.left() + 46, y, box.width() - 66, row_h), value, 17, color)
    # Selected row: the bar wipes in and carries the current line.
    bar = QRectF(box.left() + 20, bar_y + 2, box.width() - 40, row_h - 4)
    current = state.text or ("· · ·" if state.line_start is not None else "")
    if current:
        p.fillRect(bar, _faded(ink, 0.25))
        wipe = QRectF(bar.left(), bar.top(), bar.width() * enter, bar.height())
        p.fillRect(wipe, ink)
        p.setPen(Qt.NoPen)
        p.setBrush(ink)
        cy = bar.center().y()
        p.drawPolygon(QPolygonF([QPointF(box.left() + 5, cy - 6), QPointF(box.left() + 14, cy), QPointF(box.left() + 5, cy + 6)]))
        p.setClipRect(wipe, Qt.IntersectClip)
        p.fillRect(QRectF(bar.left() + 10, cy - 2.5, 5, 5), paper)
        label, size = _fit(current, TERMINAL_FONT, 19, 600, bar.width() - 40)
        text(QRectF(bar.left() + 26, bar.top(), bar.width() - 40, bar.height()), label, size, paper, weight=600)
    p.restore()

    # Segmented progress
    y = 361.0
    text(QRectF(28, y - 11, 60, 22), _time(state.position), 14, ink)
    text(QRectF(w - 88, y - 11, 60, 22), _time(state.duration) if state.duration > 0 else "--:--", 14, ink,
         align=Qt.AlignRight | Qt.AlignVCenter)
    segments, x0, track_w = 60, 84.0, w - 168.0
    filled = segments * clamp(state.position / state.duration) if state.duration > 0 else 0.0
    pitch = track_w / segments
    for index in range(segments):
        cell = QRectF(x0 + index * pitch, y - 4, pitch - 3, 8)
        p.fillRect(cell, _faded(ink, 0.2))
        level = clamp(filled - index)
        if level > 0:
            p.fillRect(QRectF(cell.left(), cell.top(), cell.width() * level, cell.height()), ink)
    p.restore()


_PAINTERS = {SCENE_KARAOKE: paint_karaoke, SCENE_KINETIC: paint_kinetic, SCENE_TERMINAL: paint_terminal}


def paint_scene(scene: str, p: QPainter, rect: QRectF, state: SceneState) -> None:
    p.save()
    p.setRenderHints(QPainter.Antialiasing | QPainter.TextAntialiasing)
    _PAINTERS[scene](p, rect, state)
    p.restore()
