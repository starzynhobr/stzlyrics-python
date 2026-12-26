"""Pick a readable accent colour from album art."""

from __future__ import annotations

from PySide6.QtCore import Qt
from PySide6.QtGui import QColor, QImage

HUE_BINS = 24


def accent_from_cover(data: bytes) -> QColor | None:
    """Dominant hue of the cover, or None for grey or unreadable art."""
    image = QImage.fromData(data)
    if image.isNull():
        return None
    image = image.scaled(48, 48, Qt.IgnoreAspectRatio, Qt.SmoothTransformation).convertToFormat(QImage.Format_RGB32)
    pixels = [image.pixelColor(x, y).getHsvF()[:3] for y in range(image.height()) for x in range(image.width())]
    # A vivid colour wins even when small; otherwise a faint overall tint is amplified.
    found = _dominant(pixels, 0.25, 0.2, 0.012) or _dominant(pixels, 0.05, 0.35, 0.015)
    if found is None:
        return None
    hue, saturation = found
    saturation = max(0.55, min(0.82, saturation))
    color = QColor.fromHsvF(hue % 1.0, saturation, 0.9)
    # Blues and violets look much darker than greens at the same value.
    while _luminance(color) < 0.25 and saturation > 0.3:
        saturation -= 0.05
        color = QColor.fromHsvF(hue % 1.0, saturation, 1.0)
    return color


def _dominant(
    pixels: list[tuple[float, float, float]], min_saturation: float, min_value: float, min_share: float
) -> tuple[float, float] | None:
    """Weighted hue and saturation of the strongest hue bin, if it covers enough of the image."""
    weights = [0.0] * HUE_BINS
    hues = [0.0] * HUE_BINS
    saturations = [0.0] * HUE_BINS
    for hue, saturation, value in pixels:
        if hue < 0 or saturation < min_saturation or value < min_value:
            continue
        weight = saturation * value
        index = int(hue * HUE_BINS) % HUE_BINS
        weights[index] += weight
        hues[index] += hue * weight
        saturations[index] += saturation * weight
    best = max(range(HUE_BINS), key=weights.__getitem__)
    if weights[best] < len(pixels) * min_share:
        return None
    return hues[best] / weights[best], saturations[best] / weights[best]


def _luminance(color: QColor) -> float:
    def linear(channel: float) -> float:
        return channel / 12.92 if channel <= 0.04045 else ((channel + 0.055) / 1.055) ** 2.4

    return 0.2126 * linear(color.redF()) + 0.7152 * linear(color.greenF()) + 0.0722 * linear(color.blueF())
