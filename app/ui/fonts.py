"""Display fonts bundled with the app (SIL Open Font License, see assets/fonts)."""

from __future__ import annotations

import logging
from functools import lru_cache
from pathlib import Path

from PySide6.QtGui import QFontDatabase

logger = logging.getLogger("stzlyrics_overlay.fonts")
FONTS_DIR = Path(__file__).resolve().parent.parent / "assets" / "fonts"


@lru_cache(maxsize=1)
def load_bundled_fonts() -> tuple[str, ...]:
    """Register the fonts for this process only; nothing is installed in Windows."""
    families: list[str] = []
    for path in sorted(FONTS_DIR.glob("*.ttf")):
        font_id = QFontDatabase.addApplicationFont(str(path))
        if font_id < 0:
            logger.warning("Could not load font %s", path.name)
        else:
            families.extend(QFontDatabase.applicationFontFamilies(font_id))
    return tuple(families)
