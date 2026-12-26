"""Kinetic typography scene.

Every lyric line becomes a poster: a composition is laid out once (cached) and
each word enters with its own move at the moment it is sung. All geometry lives
in a fixed STAGE and is scaled by the caller, so it is resolution independent.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass
from functools import lru_cache
from zlib import crc32

from PySide6.QtCore import QPointF, QRectF, Qt
from PySide6.QtGui import QColor, QFont, QFontMetricsF, QImage, QPainter, QPainterPath, QPainterPathStroker, QPen, QRadialGradient

from app.ui.fonts import load_bundled_fonts
from app.ui.scene_state import SceneState, clamp, ease_out, split_words, timed_words

STAGE = (1120.0, 560.0)
REF = 100.0  # glyph outlines are built once at this pixel size and scaled
ENTER_SECONDS = 0.34
EXIT_SECONDS = 0.16
GAP_TITLE_SECONDS = 3.0
GLOW_SCALE = 0.25


@dataclass(frozen=True, slots=True)
class Voice:
    """Typeface set for a song."""

    display: str
    weight: int
    stretch: int
    upper: bool
    leading: float  # row pitch relative to the pixel size
    small: str
    small_italic: bool
    small_spacing: float


VOICES = (
    Voice("Bahnschrift", 700, 75, True, 0.86, "Barlow Condensed", False, 22.0),
    Voice("Anton", 400, 0, True, 1.02, "Barlow Condensed", False, 22.0),
    Voice("Archivo Black", 400, 0, False, 0.94, "Instrument Serif", True, 0.0),
)


@dataclass(slots=True)
class Glyphs:
    path: QPainterPath
    advance: float
    cap: float


@dataclass(slots=True)
class Item:
    """One word placed on the stage; x/baseline are in stage units."""

    index: int
    text: str
    small: bool
    x: float
    baseline: float
    px: float
    move: str
    accent: bool = False
    outline: bool = False
    tilt: float = 0.0


@dataclass(slots=True)
class Poster:
    items: list[Item]
    rule: tuple[float, float, float] | None = None  # x, y, width; drawn when the line completes
    echo: float = 0.0  # vertical distance of the outlined repeats


@lru_cache(maxsize=512)
def _glyphs(text: str, voice: Voice, small: bool) -> Glyphs:
    load_bundled_fonts()
    font = QFont(voice.small if small else voice.display)
    font.setPixelSize(int(REF))
    if small:
        font.setWeight(QFont.Normal if voice.small_italic else QFont.Medium)
        font.setItalic(voice.small_italic)
        if voice.small_spacing:
            font.setLetterSpacing(QFont.AbsoluteSpacing, voice.small_spacing)
    else:
        font.setWeight(QFont.Weight(voice.weight))
        if voice.stretch:
            font.setStretch(voice.stretch)
    path = QPainterPath()
    path.addText(QPointF(0, 0), font, text)
    metrics = QFontMetricsF(font)
    # Merging overlapping contours keeps outlined letters clean.
    return Glyphs(path.simplified(), metrics.horizontalAdvance(text), metrics.capHeight())


@lru_cache(maxsize=128)
def _outline(text: str, voice: Voice, small: bool, width: float) -> QPainterPath:
    """Outline as a fillable shape: stroking text again on every frame is several times slower."""
    stroker = QPainterPathStroker()
    stroker.setWidth(width)
    stroker.setJoinStyle(Qt.MiterJoin)
    return stroker.createStroke(_glyphs(text, voice, small).path)


@lru_cache(maxsize=48)
def _outline_image(text: str, voice: Voice, px: float, rgb: int) -> tuple[QImage, QPointF]:
    """Rasterised outline for rows that stay on screen; origin in stage units."""
    factor = px / REF
    box = _glyphs(text, voice, False).path.boundingRect()
    box = QRectF(box.topLeft() * factor, box.size() * factor).adjusted(-3, -3, 3, 3)
    density = 1.5
    image = QImage(math.ceil(box.width() * density), math.ceil(box.height() * density), QImage.Format_ARGB32_Premultiplied)
    image.fill(0)
    p = QPainter(image)
    p.setRenderHint(QPainter.Antialiasing)
    p.scale(density, density)
    p.translate(-box.topLeft())
    p.scale(factor, factor)
    p.fillPath(_outline(text, voice, False, round(2.0 / factor, 2)), QColor.fromRgb(rgb))
    p.end()
    image.setDevicePixelRatio(density)
    return image, box.topLeft()


@lru_cache(maxsize=96)
def _glow(text: str, voice: Voice, small: bool, rgb: int, spread: float) -> tuple[QImage, QPointF]:
    """Soft halo, drawn small and enlarged when painted. Returns image and its origin in REF units."""
    path = _glyphs(text, voice, small).path
    margin = spread * 1.6 + 6
    box = path.boundingRect().adjusted(-margin, -margin, margin, margin)
    image = QImage(max(1, math.ceil(box.width() * GLOW_SCALE)), max(1, math.ceil(box.height() * GLOW_SCALE)),
                   QImage.Format_ARGB32_Premultiplied)
    image.fill(0)
    p = QPainter(image)
    p.setRenderHint(QPainter.Antialiasing)
    p.scale(GLOW_SCALE, GLOW_SCALE)
    p.translate(-box.topLeft())
    p.fillPath(path, QColor.fromRgb(rgb))
    p.end()
    sigma = spread * GLOW_SCALE * 0.62
    return _blur_axis(_blur_axis(image, sigma, 1, 0), sigma, 0, 1), box.topLeft()


def _blur_axis(source: QImage, sigma: float, dx: int, dy: int) -> QImage:
    """One pass of a separable Gaussian blur: weighted, shifted copies added together."""
    reach = max(1, math.ceil(sigma * 2.4))
    weights = [math.exp(-(offset * offset) / (2 * sigma * sigma)) for offset in range(-reach, reach + 1)]
    total = sum(weights)
    result = QImage(source.size(), QImage.Format_ARGB32_Premultiplied)
    result.fill(0)
    p = QPainter(result)
    p.setCompositionMode(QPainter.CompositionMode_Plus)
    for offset, weight in zip(range(-reach, reach + 1), weights):
        p.setOpacity(weight / total)
        p.drawImage(offset * dx, offset * dy, source)
    p.end()
    return result


def warm_up() -> None:
    """Load every typeface once; the first glyph of a font can take over half a second."""
    for voice in VOICES:
        _glyphs("A", voice, False)
        _glyphs("A", voice, True)


def ease_back(value: float, overshoot: float = 1.9) -> float:
    t = clamp(value) - 1.0
    return 1.0 + (overshoot + 1.0) * t ** 3 + overshoot * t ** 2


# --- Composition -----------------------------------------------------------


def _is_connector(word: str) -> bool:
    return sum(char.isalnum() for char in word) <= 3 and ord(word[0]) < 0x2E80


# Function words never carry the colour while the line has something stronger.
_WEAK_WORDS = frozenset("""
    all and are but can for get got had has her him his how its let not now off our out she the too was who why yes yet you
    about after again been before being could did does doesn't don't didn't down ever every from have haven't
    into it'll i'll i've i'm just like make more much only over should than that that's them then there these they
    they're this those through till until upon very wasn't we'll we're we've were what when where which while will
    with without won't would you'd you'll you're you've your isn't it's can't
    aquela aquele assim até com como das depois dela dele dos ela ele eles entre era essa esse esta este eu foi
    isso isto já mais mas mesmo meu minha muito nas nem nos não nossa nosso onde para pela pelo por porque pra
    quando quem que sem seu sobre sua só também tem todo toda tudo uma você vocês
    como cuando desde donde esta este ella ellos hasta para pero porque según sobre también una
""".split())


def _emphasis(words: tuple[str, ...]) -> int:
    """The strongest word carries the colour: meaningful first, then longest, then latest."""

    def strength(index: int) -> tuple[bool, int, int]:
        bare = words[index].lower().replace("\u2019", "'").strip(".,;:!?\"()[]-\u2026")
        return len(bare) > 2 and bare not in _WEAK_WORDS, sum(char.isalnum() for char in bare), index

    return max(range(len(words)), key=strength)


def _wrap(words: tuple[str, ...], voice: Voice, px: float, width: float) -> list[list[int]] | None:
    space = 0.26 * px
    rows: list[list[int]] = [[]]
    used = 0.0
    for index, word in enumerate(words):
        advance = _glyphs(word, voice, False).advance * px / REF
        if advance > width:
            return None
        if rows[-1] and used + space + advance > width:
            rows.append([])
            used = 0.0
        used += (space if rows[-1] else 0.0) + advance
        rows[-1].append(index)
    return rows


def _fit_rows(words: tuple[str, ...], voice: Voice, width: float, height: float, largest: float):
    px = largest
    while px > 22:
        rows = _wrap(words, voice, px, width)
        if rows and len(rows) * px * voice.leading <= height:
            return px, rows
        px *= 0.95
    return px, _wrap(words, voice, px, 1e9) or [list(range(len(words)))]


def _row_width(row: list[int], words, voice: Voice, px: float) -> float:
    return sum(_glyphs(words[i], voice, False).advance * px / REF for i in row) + 0.26 * px * (len(row) - 1)


def _block(words, voice: Voice, seed: int) -> Poster:
    """Flush-left slab; the key word is revealed by a colour block and a rule closes the line."""
    width, height = STAGE
    px, rows = _fit_rows(words, voice, width - 150, height - 130, 190)
    key = _emphasis(words)
    block_w = max(_row_width(row, words, voice, px) for row in rows)
    x0 = 75.0 if seed % 2 else (width - block_w) / 2
    pitch = px * voice.leading
    top = (height - pitch * len(rows)) / 2 - 10
    items = []
    for number, row in enumerate(rows):
        x = x0
        for index in row:
            items.append(Item(index, words[index], False, x, top + pitch * (number + 1) - px * 0.08, px,
                              "block" if index == key else ("rise" if number % 2 else "slam"), accent=index == key))
            x += _glyphs(words[index], voice, False).advance * px / REF + 0.26 * px
    return Poster(items, rule=(x0, top + pitch * len(rows) + px * 0.14, block_w))


def _mixed(words, voice: Voice, seed: int) -> Poster:
    """Centred rows of heavy words with small connectors tucked between them."""
    width, height = STAGE
    key = _emphasis(words)
    small = [_is_connector(word) and i != key for i, word in enumerate(words)]
    # Advance of each word for a row set at 1 px.
    units = [_glyphs(word, voice, flag).advance / REF * (0.46 if flag else 1.0) for word, flag in zip(words, small)]
    gap = 0.24
    px, rows = 150.0, []
    while True:
        rows, used = [[]], 0.0
        for index, unit in enumerate(units):
            if rows[-1] and (used + gap + unit) * px > width - 150:
                rows.append([])
                used = 0.0
            used += (gap if rows[-1] else 0.0) + unit
            rows[-1].append(index)
        widest = max(sum(units[i] for i in row) + gap * (len(row) - 1) for row in rows) * px
        if (widest <= width - 150 and len(rows) * px * voice.leading <= height - 90) or px < 14:
            break
        px *= 0.95
    pitch = px * voice.leading
    top = (height - pitch * len(rows)) / 2
    items = []
    for number, row in enumerate(rows):
        x = (width - (sum(units[i] for i in row) + gap * (len(row) - 1)) * px) / 2
        x += (26 if number % 2 else -26) * (1 if seed % 2 else -1)
        baseline = top + pitch * (number + 1) - px * 0.1
        for index in row:
            flag = small[index]
            items.append(Item(index, words[index], flag, x, baseline, px * (0.46 if flag else 1.0),
                              "fade" if flag else ("drop" if index == key else "slam"), accent=index == key))
            x += (units[index] + gap) * px
    return Poster(items)


def _stairs(words, voice: Voice, seed: int) -> Poster:
    """Words step down the diagonal and grow towards the end."""
    width, height = STAGE
    count = len(words)
    key = _emphasis(words)
    scale = 1.0
    sizes = [92 + 62 * (i / max(1, count - 1)) for i in range(count)]
    advances = [_glyphs(word, voice, False).advance / REF for word in words]
    drop = sum(size * voice.leading * 0.84 for size in sizes)
    scale = min(1.0, (height - 90) / drop, (width - 130) / max(a * s for a, s in zip(advances, sizes)))
    items, y = [], (height - drop * scale) / 2
    for i, word in enumerate(words):
        px = sizes[i] * scale
        y += px * voice.leading * 0.84
        room = width - 130 - advances[i] * px
        along = i / max(1, count - 1)
        x = 65 + room * (along if seed % 2 == 0 else 1 - along)
        items.append(Item(i, word, False, x, y, px, "drop" if i % 2 else "slam", accent=i == key))
    return Poster(items)


def _stack(words, voice: Voice, seed: int) -> Poster:
    """One word per row: strong words are huge, connectors small and spaced between them."""
    width, height = STAGE
    key = _emphasis(words)
    small = [_is_connector(word) and i != key for i, word in enumerate(words)]
    units = [(0.40 if is_small else 1.0) for is_small in small]
    advances = [_glyphs(word, voice, is_small).advance / REF for word, is_small in zip(words, small)]
    px = min(172.0, (height - 80) / (sum(units) * voice.leading),
             (width - 260) / max(a * (0.34 if s else 1.0) for a, s in zip(advances, small)))
    y = (height - sum(units) * px * voice.leading) / 2
    centre = width * (0.42 if seed % 2 else 0.58)
    items = []
    for i, word in enumerate(words):
        size = px * (0.34 if small[i] else 1.0)
        y += units[i] * px * voice.leading
        shift = ((crc32(word.encode()) >> 3) % 100 / 100 - 0.5) * (260 if small[i] else 130)
        x = max(60.0, min(width - 60 - advances[i] * size, centre + shift - advances[i] * size / 2))
        items.append(Item(i, word, small[i], x, y - units[i] * px * 0.08, size, "fade" if small[i] else "wipe",
                          accent=i == key, tilt=0.0 if small[i] else (-2.2 if i % 2 else 1.6)))
    return Poster(items)


def _hero(words, voice: Voice, seed: int) -> Poster:
    """A quiet run-up, then the last word fills the stage."""
    width, height = STAGE
    last = len(words) - 1
    hero = _glyphs(words[last], voice, False).advance / REF
    hero_px = min(300.0, (width - 150) / hero)
    lead = words[:last]
    px, rows = _fit_rows(lead, voice, width - 200, height - 90 - hero_px * voice.leading, 96)
    pitch = px * voice.leading * 1.05
    top = (height - pitch * len(rows) - hero_px * voice.leading) / 2
    x0 = (width - hero * hero_px) / 2
    items = []
    for number, row in enumerate(rows):
        x = max(60.0, min(x0, width - 60 - _row_width(row, words, voice, px)))
        for index in row:
            items.append(Item(index, words[index], False, x, top + pitch * (number + 1) - px * 0.1, px, "rise",
                              outline=len(rows) > 1 and number == len(rows) - 1))
            x += _glyphs(words[index], voice, False).advance * px / REF + 0.26 * px
    items.append(Item(last, words[last], False, x0, top + pitch * len(rows) + hero_px * voice.leading - hero_px * 0.06,
                      hero_px, "slam", accent=True))
    return Poster(items)


def _echo(words, voice: Voice, seed: int) -> Poster:
    """A single row with outlined repeats above and below."""
    width, height = STAGE
    px = min(168.0, (width - 110) / (_row_width(list(range(len(words))), words, voice, REF) / REF))
    key = _emphasis(words)
    x = (width - _row_width(list(range(len(words))), words, voice, px)) / 2
    items = []
    for i, word in enumerate(words):
        items.append(Item(i, word, False, x, height / 2 + px * 0.36, px, "wipe", accent=i == key))
        x += _glyphs(word, voice, False).advance * px / REF + 0.26 * px
    return Poster(items, echo=px * 1.02)


@lru_cache(maxsize=16)
def compose(words: tuple[str, ...], voice: Voice, index: int) -> Poster:
    """Pick a composition the words fit in; neighbouring lines never repeat one."""
    count = len(words)
    options = [_block]
    if count >= 4:
        options.append(_mixed)
    if 3 <= count <= 5:
        options += [_stairs, _echo]
    if 2 <= count <= 5:
        options.append(_stack)
    if 3 <= count <= 8 and not _is_connector(words[-1]) and len(words[-1]) <= 9:
        options.append(_hero)
    order = [_block, _stack, _mixed, _hero, _echo, _stairs]
    start = index % len(order)
    chosen = next(option for option in order[start:] + order[:start] if option in options)
    return chosen(words, voice, index // len(order))


def voice_for(state: SceneState) -> Voice:
    return VOICES[crc32(f"{state.artist}|{state.title}".encode()) % len(VOICES)]


# --- Painting --------------------------------------------------------------


def _mix(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def _alpha(color: QColor, opacity: float) -> QColor:
    result = QColor(color)
    result.setAlphaF(clamp(color.alphaF() * opacity))
    return result


def _draw_glow(p: QPainter, item: Item, voice: Voice, color: QColor, spread: float, opacity: float) -> None:
    if opacity <= 0.01:
        return
    image, origin = _glow(item.text, voice, item.small, color.rgb(), spread)
    before = p.opacity()
    p.setOpacity(before * clamp(opacity))
    p.drawImage(QRectF(origin, image.size().toSizeF() / GLOW_SCALE), image)
    p.setOpacity(before)


def _draw_word(p: QPainter, item: Item, voice: Voice, state: SceneState, age: float, until_next: float) -> None:
    glyphs = _glyphs(item.text, voice, item.small)
    factor = item.px / REF
    width, cap = glyphs.advance, glyphs.cap
    # Quick words enter quicker, so each one lands before the next arrives.
    tempo = ENTER_SECONDS / max(0.15, min(ENTER_SECONDS, (age + until_next) * 1.5))
    since, age = age, age * tempo
    enter = clamp(age / ENTER_SECONDS)
    fill = state.accent if item.accent else state.color
    opacity = clamp(since / 0.07)

    p.save()
    # Origin at the optical centre of the word so it scales and tilts in place.
    p.translate(item.x + width * factor / 2, item.baseline - cap * factor / 2)
    p.rotate(item.tilt)
    # A held note keeps swelling very slightly.
    p.scale(factor * (1 + 0.035 * ease_out(age / 3.0)), factor * (1 + 0.035 * ease_out(age / 3.0)))
    origin = QPointF(-width / 2, cap / 2)
    clip: QRectF | None = None
    bar: QRectF | None = None

    if item.move == "slam":
        scale = 1.0 + 0.75 * (1.0 - ease_back(enter))
        p.scale(scale, scale)
    elif item.move == "drop":
        p.translate(0, -cap * 1.1 * (1.0 - ease_back(enter, 2.6)))
        p.rotate(-9 * (1.0 - ease_back(enter)))
    elif item.move == "rise":
        clip = QRectF(-width / 2 - 20, -cap * 1.05, width + 40, cap * 1.9)
        origin.setY(origin.y() + cap * 1.5 * (1.0 - ease_out(enter)))
    elif item.move == "wipe":
        clip = QRectF(-width / 2 - 10, -cap * 1.2, (width + 20) * ease_out(age / 0.26), cap * 2.4)
        p.translate(-cap * 0.35 * (1.0 - ease_out(enter)), 0)
    elif item.move == "block":
        # A colour block sweeps in, then leaves the word behind.
        grow, leave = ease_out(age / 0.13), ease_out((age - 0.15) / 0.22)
        left, full = -width / 2 - 8, width + 16
        opacity = 1.0
        clip = QRectF(left, -cap * 1.3, full * leave, cap * 2.6)
        if leave < 1.0:
            bar = QRectF(left + full * leave, -cap * 0.72, full * (grow - leave), cap * 1.44)
    elif item.move == "fade":
        p.translate(0, cap * 0.3 * (1.0 - ease_out(enter)))

    p.setOpacity(p.opacity() * opacity)
    current = clamp(age / 0.12) * clamp((until_next + 0.45) / 0.45)
    p.save()
    p.translate(origin)
    if state.shadow is not None and not state.stage and clip is None:
        _draw_glow(p, item, voice, state.shadow, 16, 0.9)
    if clip is None or enter >= 1.0:
        if state.shadow is not None and not state.stage and clip is not None:
            _draw_glow(p, item, voice, state.shadow, 16, 0.9 * clamp((age - ENTER_SECONDS) / 0.15))
        _draw_glow(p, item, voice, state.accent, 24, 0.85 * current * (1.0 if clip is None else clamp((age - ENTER_SECONDS) / 0.12)))
    p.restore()
    if clip is not None and enter < 1.0:
        p.setClipRect(clip, Qt.IntersectClip)
    p.translate(origin)
    if item.outline:
        p.fillPath(_outline(item.text, voice, item.small, round(max(2.0, 2.2 / factor), 2)), fill)
        # The outline fills up while its word is being sung.
        p.fillPath(glyphs.path, _alpha(fill, current * 0.9))
    else:
        p.fillPath(glyphs.path, fill)
    if bar is not None:
        p.translate(-origin)
        p.setClipping(False)
        p.fillRect(bar, state.accent)
    p.restore()


def _draw_poster(p: QPainter, poster: Poster, voice: Voice, state: SceneState, starts: list[float], position: float) -> None:
    if poster.echo:
        first = clamp((position - starts[0] + 0.1) / 0.3)
        before = p.opacity()
        for direction in (-1, 0, 1):
            p.setOpacity(before * first * (0.26 if direction else 0.8))
            shift = direction * poster.echo * _mix(0.55, 1.0, ease_out(first))
            for item in poster.items:
                if direction == 0 and position >= starts[item.index]:
                    continue  # the sung word replaces its outline
                image, origin = _outline_image(item.text, voice, item.px, state.color.rgb())
                p.drawImage(QPointF(item.x, item.baseline + shift) + origin, image)
        p.setOpacity(before)
    for item in poster.items:
        age = position - starts[item.index]
        if age <= 0:
            continue
        following = starts[item.index + 1] if item.index + 1 < len(starts) else math.inf
        _draw_word(p, item, voice, state, age, following - position)
    if poster.rule is not None:
        x, y, width = poster.rule
        drawn = ease_out((position - starts[-1] - 0.3) / 0.45)
        if drawn > 0:
            p.fillRect(QRectF(x, y, width * drawn, 4), state.color)


def _short_title(title: str) -> str:
    """Drop credits such as "(feat. X)" or "- Remastered 2011"."""
    short = re.sub(r"\s*[(\[](?:feat|ft|with|remaster|\d{4} remaster)[^)\]]*[)\]]", "", title, flags=re.IGNORECASE)
    short = re.sub(r"\s+-\s+(?:\d{4}\s+)?remaster.*$", "", short, flags=re.IGNORECASE)
    return short.strip() or title


@lru_cache(maxsize=2)
def _ghost_title(title: str) -> tuple[QImage, float]:
    """Outlined title, repeated along the bottom of the stage."""
    font = QFont("Bahnschrift")
    font.setPixelSize(190)
    font.setWeight(QFont.Bold)
    font.setStretch(75)
    text = f"{title.upper()} — "
    width = max(1.0, QFontMetricsF(font).horizontalAdvance(text))
    image = QImage(math.ceil(width), 200, QImage.Format_ARGB32_Premultiplied)
    image.fill(0)
    p = QPainter(image)
    p.setRenderHint(QPainter.Antialiasing)
    path = QPainterPath()
    path.addText(QPointF(0, 165), font, text)
    p.strokePath(path.simplified(), QPen(QColor(255, 255, 255, 26), 1.6))
    p.end()
    return image, width


@lru_cache(maxsize=4)
def _light(rgb: int) -> QImage:
    image = QImage(128, 128, QImage.Format_ARGB32_Premultiplied)
    image.fill(0)
    gradient = QRadialGradient(64, 64, 64)
    for stop, alpha in ((0.0, 0.30), (0.35, 0.16), (0.7, 0.05), (1.0, 0.0)):
        color = QColor.fromRgb(rgb)
        color.setAlphaF(alpha)
        gradient.setColorAt(stop, color)
    p = QPainter(image)
    p.fillRect(image.rect(), gradient)
    p.end()
    return image


def _draw_stage(p: QPainter, state: SceneState, focus: QPointF) -> None:
    width, height = STAGE
    path = QPainterPath()
    path.addRoundedRect(QRectF(0, 0, width, height), 22, 22)
    p.setClipPath(path)
    p.fillRect(QRectF(0, 0, width, height), QColor("#07090B"))
    p.drawImage(QRectF(focus.x() - 480, focus.y() - 420, 960, 840), _light(state.accent.rgb()))
    if state.title:
        image, repeat = _ghost_title(_short_title(state.title))
        x = -((state.position * 22) % repeat)
        while x < width:
            p.drawImage(QPointF(x, height - 178), image)
            x += repeat


def _draw_title(p: QPainter, state: SceneState, voice: Voice, start: float, end: float) -> None:
    """Instrumental passage: the track itself takes the stage, with a rule counting down to the next line."""
    length = end - start
    if length < GAP_TITLE_SECONDS or not state.title:
        return
    age = state.position - start
    visible = ease_out(age / 0.5) * clamp((end - state.position) / 0.3)
    if visible <= 0:
        return
    width, height = STAGE
    title = _short_title(state.title)
    title = title.upper() if voice.upper else title
    words = tuple(title.split())
    px, rows = _fit_rows(words, voice, width - 200, 250, 130)
    pitch = px * voice.leading
    y = (height - pitch * len(rows)) / 2 - 30
    p.save()
    p.setOpacity(p.opacity() * visible)
    for row in rows:
        y += pitch
        x = (width - _row_width(row, words, voice, px)) / 2
        for index in row:
            glyphs = _glyphs(words[index], voice, False)
            item = Item(index, words[index], False, x, y, px, "fade")
            p.save()
            p.translate(x, y)
            p.scale(px / REF, px / REF)
            if state.shadow is not None and not state.stage:
                _draw_glow(p, item, voice, state.shadow, 16, 0.9)
            p.fillPath(_outline(words[index], voice, False, round(2.4 * REF / px, 2)), state.color)
            p.restore()
            x += glyphs.advance * px / REF + 0.26 * px
    artist = _glyphs(state.artist.upper(), VOICES[0], True)
    size = min(26.0, (width - 200) / max(1.0, artist.advance) * REF)
    p.save()
    p.translate((width - artist.advance * size / REF) / 2, y + 52)
    p.scale(size / REF, size / REF)
    p.fillPath(artist.path, state.accent)
    p.restore()
    rule = QRectF(width / 2 - 130, y + 84, 260, 3)
    p.fillRect(rule, _alpha(state.color, 0.25))
    p.fillRect(QRectF(rule.left(), rule.top(), rule.width() * clamp(age / length), 3), state.color)
    p.restore()


def _draw_message(p: QPainter, state: SceneState) -> None:
    glyphs = _glyphs(state.text, VOICES[0], True)
    size = min(30.0, (STAGE[0] - 160) / max(1.0, glyphs.advance) * REF)
    p.translate((STAGE[0] - glyphs.advance * size / REF) / 2, STAGE[1] / 2)
    p.scale(size / REF, size / REF)
    if state.shadow is not None and not state.stage:
        _draw_glow(p, Item(0, state.text, True, 0, 0, size, "fade"), VOICES[0], state.shadow, 16, 0.9)
    p.fillPath(glyphs.path, state.color)


def _words_of(state: SceneState, voice: Voice) -> tuple[tuple[str, ...], list[float]]:
    timed = timed_words(state)
    return tuple(word.upper() if voice.upper else word for _, word in timed), [start for start, _ in timed]


_prepared: dict[tuple, int] = {}


def _prepare_next(state: SceneState, voice: Voice) -> None:
    """Build the next line's shapes ahead, one small step per frame, so entrances never stutter."""
    if state.line_age < 0.35:
        return  # the current line is still entering: leave the frame to it
    words = tuple(word.upper() if voice.upper else word for word in split_words(state.line_at(1)))
    if not words:
        return
    count = len(words)
    key = (words, voice, state.index + 1, state.accent.rgb(), state.stage)
    step = _prepared.get(key, 0)
    if step >= count * 3 + 1:
        return
    if key not in _prepared and len(_prepared) > 8:
        _prepared.clear()
    _prepared[key] = step + 1
    if step < count * 2:
        _glyphs(words[step // 2], voice, bool(step % 2))
        return
    poster = compose(words, voice, state.index + 1)
    if step == count * 2:
        return
    item = poster.items[step - count * 2 - 1]
    _glow(item.text, voice, item.small, state.accent.rgb(), 24)
    if state.shadow is not None and not state.stage:
        _glow(item.text, voice, item.small, state.shadow.rgb(), 16)
    if poster.echo:
        _outline_image(item.text, voice, item.px, state.color.rgb())


def _centre(item: Item, voice: Voice) -> QPointF:
    return QPointF(item.x + _glyphs(item.text, voice, item.small).advance * item.px / REF / 2, item.baseline - item.px * 0.35)


def paint_kinetic(p: QPainter, rect: QRectF, state: SceneState) -> None:
    voice = voice_for(state)
    p.setRenderHint(QPainter.SmoothPixmapTransform)
    p.translate(rect.topLeft())
    p.scale(rect.width() / STAGE[0], rect.height() / STAGE[1])
    middle = QPointF(STAGE[0] / 2, STAGE[1] / 2)

    _prepare_next(state, voice)

    words, starts, poster = (), [], None
    if state.text and state.line_start is not None:
        words, starts = _words_of(state, voice)
        poster = compose(words, voice, state.index)

    if state.stage:
        focus = middle
        if poster is not None:
            # The light travels to the word being sung.
            placed = {item.index: _centre(item, voice) for item in poster.items}
            now = max((i for i, start in enumerate(starts) if start <= state.position), default=0)
            origin = placed[now - 1] if now else middle
            travel = ease_out((state.position - starts[now]) / 0.5)
            focus = QPointF(_mix(origin.x(), placed[now].x(), travel), _mix(origin.y(), placed[now].y(), travel))
        _draw_stage(p, state, focus)

    leaving = clamp(state.line_age / EXIT_SECONDS)
    if state.previous_text and state.step == 1 and leaving < 1.0:
        old = tuple((word.upper() if voice.upper else word) for word in state.previous_words())
        p.save()
        p.translate(middle)
        p.scale(1 + 0.10 * leaving, 1 + 0.10 * leaving)
        p.translate(-middle)
        p.setOpacity(p.opacity() * (1 - leaving))
        _draw_poster(p, compose(old, voice, state.index - 1), voice, state, [0.0] * len(old), 60.0)
        p.restore()

    if state.line_start is None:
        if state.text:
            _draw_message(p, state)
        return
    if state.index == 0 and state.position < state.line_start and state.text:
        _draw_title(p, state, voice, 0.0, state.line_start)
        return
    if poster is None:
        _draw_title(p, state, voice, state.line_start, state.line_end)
        return

    # Slow camera: a slight tilt that settles while the frame pushes in.
    span = max(1.0, state.line_end - state.line_start)
    progress = clamp((state.position - state.line_start) / span)
    side = 1 if state.index % 2 else -1
    p.save()
    p.translate(middle)
    p.rotate(side * _mix(1.5, 0.5, ease_out(progress)))
    p.scale(_mix(0.955, 1.0, progress), _mix(0.955, 1.0, progress))
    p.translate(-middle)
    _draw_poster(p, poster, voice, state, starts, state.position)
    p.restore()
