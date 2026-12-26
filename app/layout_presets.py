from __future__ import annotations

from dataclasses import dataclass
from enum import Enum


class LayoutPreset(str, Enum):
    DETAILED = "detailed"
    MINIMAL = "minimal"
    CONTEXT_2_2 = "context_2_2"
    KARAOKE = "karaoke"
    KINETIC = "kinetic"
    TERMINAL = "terminal"


# Display order in the tray, settings and welcome screen.
# Labels are the "preset_<value>" i18n keys.
PRESET_ORDER = ("minimal", "detailed", "context_2_2", "karaoke", "kinetic", "terminal")

SCENE_KARAOKE = "karaoke"
SCENE_KINETIC = "kinetic"
SCENE_TERMINAL = "terminal"

TERMINAL_THEME_ORDER = ("daylight", "night")
KINETIC_BACKGROUND_ORDER = ("none", "stage")


class ContextAnimationStyle(str, Enum):
    NONE = "none"
    FADE = "fade"
    SLIDE = "slide"
    SLIDE_FADE = "slide_fade"


@dataclass(frozen=True, slots=True)
class LayoutRenderModel:
    preset: LayoutPreset
    show_header: bool
    header_height: int
    header_gap: int
    context_before: int = 0
    context_after: int = 0
    context_line_gap: int = 4
    animate_context_transition: bool = False
    context_anim_duration_ms: int = 220
    scene: str = ""  # painted by app.ui.scenes when set


def normalize_layout_preset(value: str | None) -> str:
    raw = (value or "").strip().lower()
    return raw if raw in PRESET_ORDER else LayoutPreset.DETAILED.value


def normalize_terminal_theme(value: str | None) -> str:
    raw = str(value or "").strip().lower()
    return raw if raw in TERMINAL_THEME_ORDER else TERMINAL_THEME_ORDER[0]


def normalize_context_animation_style(value: str | None) -> str:
    raw = (value or "").strip().lower()
    if raw == ContextAnimationStyle.NONE.value:
        return ContextAnimationStyle.NONE.value
    if raw == ContextAnimationStyle.FADE.value:
        return ContextAnimationStyle.FADE.value
    if raw == ContextAnimationStyle.SLIDE.value:
        return ContextAnimationStyle.SLIDE.value
    return ContextAnimationStyle.SLIDE.value


def build_layout_render_model(preset_value: str | None) -> LayoutRenderModel:
    preset = LayoutPreset(normalize_layout_preset(preset_value))
    if preset == LayoutPreset.MINIMAL:
        return LayoutRenderModel(
            preset=preset,
            show_header=False,
            header_height=0,
            header_gap=0,
        )
    if preset == LayoutPreset.CONTEXT_2_2:
        return LayoutRenderModel(
            preset=preset,
            show_header=False,
            header_height=0,
            header_gap=0,
            context_before=2,
            context_after=2,
            context_line_gap=4,
            animate_context_transition=True,
            context_anim_duration_ms=220,
        )
    scenes = {
        LayoutPreset.KARAOKE: (SCENE_KARAOKE, 0, 1),
        LayoutPreset.KINETIC: (SCENE_KINETIC, 0, 1),
        LayoutPreset.TERMINAL: (SCENE_TERMINAL, 3, 4),
    }
    if preset in scenes:
        scene, before, after = scenes[preset]
        return LayoutRenderModel(
            preset=preset,
            show_header=False,
            header_height=0,
            header_gap=0,
            context_before=before,
            context_after=after,
            scene=scene,
        )
    return LayoutRenderModel(
        preset=LayoutPreset.DETAILED,
        show_header=True,
        header_height=18,
        header_gap=2,
    )
