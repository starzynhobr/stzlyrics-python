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


def _name(value: Any) -> bool:
    return value is None or (isinstance(value, str) and len(value) < 200)


Schema = dict[str, tuple[Any, Callable[[Any], bool]]]


def _spot(width: int, along: int, place: dict[str, int]) -> Schema:
    """Where a plugin lives: anywhere on a monitor, or inside its taskbar. Sizes are CSS pixels, places percent of the free space."""
    return {
        "on": (False, _boolean),
        "taskbar": (False, _boolean),
        "barWidth": (width, _number(80, 1600)),
        "barX": (along, _number(0, 100)),
        "top": (False, _boolean),
        "monitor": (None, _name),
        "place": (place, _place),
    }


# Each plugin is a dictionary of its own inside the settings.
PLUGINS: dict[str, Schema] = {
    "visualizer": {
        **_spot(360, 0, {"x": 50, "y": 88}),
        "style": ("bars", _one_of("bars", "blocks", "mirror", "wave", "silk", "ridges", "sparks", "city", "orbit")),
        "lines": (61, _one_of(11, 31, 61, 121, 241)),
        "detail": ("fast", _one_of("fast", "balanced", "precise")),
        "width": (900, _number(120, 3840)),
        "height": (240, _number(40, 1200)),
        "contrast": (50, _number(0, 100)),
        "smooth": (45, _number(0, 100)),
        "speed": (55, _number(0, 100)),
        "paint": ("gradient", _one_of("accent", "gradient", "text", "custom")),
        "color": ("#ffffff", _color),
        "opacity": (100, _number(20, 100)),
        "gap": (30, _number(0, 80)),  # percent of each line's space
        "round": (True, _boolean),
        "outline": (False, _boolean),
        "hold": (False, _boolean),
        "cover": (True, _boolean),
        # True levels, in dBFS, instead of the movement that follows the volume.
        "technical": (False, _boolean),
        "curve": ("linear", _one_of("linear", "decibel")),
        "floor": (-72, _number(-120, -24)),
        "ceiling": (-18, _number(-60, 0)),
        "fall": (60, _number(6, 120)),  # dB per second
        "scale": (True, _boolean),
        "readout": (True, _boolean),
    },
    "playing": {
        **_spot(300, 22, {"x": 4, "y": 88}),
        "style": ("frame", _one_of("frame", "poster", "vinyl", "ticket", "cassette", "strip")),
        "size": (100, _number(40, 250)),
        "cover": (True, _boolean),
        "title": (True, _boolean),
        "artist": (True, _boolean),
        "progress": (True, _boolean),
    },
    "controls": {
        **_spot(260, 78, {"x": 50, "y": 70}),
        "style": ("plain", _one_of("plain", "pill", "tiles")),
        "size": (100, _number(40, 250)),
        "seek": (True, _boolean),
        "volume": (True, _boolean),
        "tower": (True, _boolean),
    },
}


def _valid(schema: Schema, patch: Any) -> dict[str, Any]:
    return {key: value for key, value in patch.items() if key in schema and schema[key][1](value)} if isinstance(patch, dict) else {}


# key: (default, check)
SCHEMA: Schema = {
    "mode": ("kinetic", _one_of(*MODES)),
    "size": (100, _number(40, 250)),
    "stage": (False, _boolean),
    "night": (False, _boolean),
    # None follows the album cover, "desktop" the wallpaper; anything else is a fixed colour.
    "accent": (None, lambda value: value in (None, "desktop") or _color(value)),
    "text": ("#ffffff", _color),
    "shadow": (True, _boolean),
    # How much the lyrics move with the sound, in percent; 0 does not listen.
    "beat": (50, _number(0, 100)),
    # Seconds a pause must last to show the title of the song; 0 never does.
    "pauseTitle": (8, _number(0, 60)),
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


# What a theme may set. Themes come from other people too, so everything else is left out.
LOOK = ("mode", "size", "stage", "night", "accent", "text", "shadow", "beat", "places", "top")
MAX_THEMES = 40


def _theme(value: Any) -> dict[str, Any] | None:
    if not isinstance(value, dict) or not isinstance(value.get("name"), str) or not isinstance(value.get("look"), dict):
        return None
    name, look = value["name"].strip()[:40], value["look"]
    if not name:
        return None
    clean = _valid({key: SCHEMA[key] for key in LOOK}, look)
    for plugin, schema in PLUGINS.items():
        if plugin in look:
            clean[plugin] = {key: item for key, item in _valid(schema, look[plugin]).items() if key != "monitor"}
    return {"name": name, "look": clean}


class Settings:
    def __init__(self, path: Path) -> None:
        self.path = path
        self.values: dict[str, Any] = {key: default for key, (default, _) in SCHEMA.items()}
        for name, schema in PLUGINS.items():
            self.values[name] = {key: default for key, (default, _) in schema.items()}
        self.values["themes"] = []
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
        for name, schema in PLUGINS.items():
            if isinstance(patch, dict) and name in patch:
                merged = {**self.values[name], **_valid(schema, patch[name])}
                changed = changed or merged != self.values[name]
                self.values[name] = merged
        if isinstance(patch, dict) and isinstance(patch.get("themes"), list):
            themes = [theme for theme in map(_theme, patch["themes"]) if theme][:MAX_THEMES]
            changed = changed or themes != self.values["themes"]
            self.values["themes"] = themes
        return changed

    def update(self, patch: Any) -> bool:
        if not self._merge(patch):
            return False
        self.path.parent.mkdir(parents=True, exist_ok=True)
        temporary = self.path.with_suffix(".tmp")
        temporary.write_text(json.dumps(self.values, ensure_ascii=False, indent=2), encoding="utf-8")
        temporary.replace(self.path)
        return True
