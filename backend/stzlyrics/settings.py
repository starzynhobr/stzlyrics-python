"""User settings: a flat, validated dictionary stored as JSON."""

from __future__ import annotations

import json
import os
import re
from pathlib import Path
from typing import Any, Callable

MODES = ("minimal", "detailed", "context", "karaoke", "kinetic", "terminal")
LANGUAGES = ("pt-BR", "en", "es", "it", "de", "fr", "ja")
_COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")


def display_language() -> str:
    if os.name != "nt":
        return ""
    import ctypes

    kernel = ctypes.windll.kernel32
    name = ctypes.create_unicode_buffer(85)
    kernel.LCIDToLocaleName(kernel.GetUserDefaultUILanguage(), name, len(name), 0)
    return name.value


def default_language(tag: str) -> str:
    language = tag.lower().replace("_", "-").split("-")[0]
    if language == "pt":
        return "pt-BR"
    return language if language in LANGUAGES else "en"


def data_dir() -> Path:
    base = os.getenv("STZLYRICS_DATA") or os.path.join(os.getenv("APPDATA") or str(Path.home()), "STZLyrics")
    return Path(base)


def _one_of(*options: Any) -> Callable[[Any], bool]:
    return lambda value: value in options


def _number(low: float, high: float) -> Callable[[Any], bool]:
    return lambda value: isinstance(value, (int, float)) and not isinstance(value, bool) and low <= value <= high


def _boolean(value: Any) -> bool:
    return isinstance(value, bool)


def _color(value: Any) -> bool:
    return isinstance(value, str) and bool(_COLOR.match(value))


def _place(value: Any) -> bool:
    return isinstance(value, dict) and all(_number(0, 100)(value.get(axis)) for axis in ("x", "y"))


def _by_mode(check: Callable[[Any], bool]) -> Callable[[Any], bool]:
    return lambda value: isinstance(value, dict) and all(key in MODES and check(item) for key, item in value.items())


# key: (default, check)
SCHEMA: dict[str, tuple[Any, Callable[[Any], bool]]] = {
    "mode": ("kinetic", _one_of(*MODES)),
    "size": (100, _number(40, 250)),
    "stage": (False, _boolean),
    "night": (False, _boolean),
    # None follows the album cover, "desktop" the wallpaper; anything else is a fixed colour.
    "accent": (None, lambda value: value in (None, "desktop") or _color(value)),
    "text": ("#ffffff", _color),
    "shadow": (True, _boolean),
    # Percent of the free space of the monitor, so places survive resolution changes.
    "places": ({}, _by_mode(_place)),
    "monitor": (None, lambda value: value is None or (isinstance(value, str) and len(value) < 200)),
    "top": ({}, _by_mode(_boolean)),
    "through": (True, _boolean),
    "snap": (True, _boolean),
    "wordOffset": (0.0, _number(-5, 5)),
    "phraseOffset": (0.1, _number(-5, 5)),
    "language": ("en", _one_of(*LANGUAGES)),
    "visible": (True, _boolean),
    "onboarded": (False, _boolean),
}


class Settings:
    def __init__(self, path: Path) -> None:
        self.path = path
        self.values: dict[str, Any] = {key: default for key, (default, _) in SCHEMA.items()}
        try:
            stored = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            stored = {}
        if not isinstance(stored, dict) or stored.get("language") not in LANGUAGES:
            self.values["language"] = default_language(display_language())
        self._merge(stored)

    def _merge(self, patch: Any) -> bool:
        """Accept the valid entries; one bad value never discards the others."""
        changed = False
        for key, value in patch.items() if isinstance(patch, dict) else ():
            if key in SCHEMA and SCHEMA[key][1](value) and self.values[key] != value:
                self.values[key] = value
                changed = True
        return changed

    def update(self, patch: Any) -> bool:
        if not self._merge(patch):
            return False
        self.path.parent.mkdir(parents=True, exist_ok=True)
        temporary = self.path.with_suffix(".tmp")
        temporary.write_text(json.dumps(self.values, ensure_ascii=False, indent=2), encoding="utf-8")
        temporary.replace(self.path)
        return True
