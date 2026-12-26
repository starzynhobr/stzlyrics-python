"""Convert LRCLib's word-synced "lyricsfile" (YAML) into enhanced LRC.

Enhanced LRC is what the cache stores: ``[mm:ss.xxx]<mm:ss.xxx>word <...>word <end>``.
"""

from __future__ import annotations

import logging
from typing import Any

logger = logging.getLogger("stzlyrics_overlay.lyricsfile")

# A pause at least this long becomes an empty line, i.e. an instrumental gap.
GAP_SECONDS = 4.0


def _stamp(milliseconds: int) -> str:
    minutes, rest = divmod(max(0, milliseconds), 60_000)
    return f"{minutes:02d}:{rest // 1000:02d}.{rest % 1000:03d}"


def lyricsfile_to_lrc(content: str) -> str:
    """Return enhanced LRC, or "" when the file has no usable word timing."""
    try:
        import yaml

        # BaseLoader keeps every scalar as text: lyrics such as "No" or "1999" stay words.
        document: Any = yaml.load(content, Loader=getattr(yaml, "CBaseLoader", yaml.BaseLoader))
        return _convert(document.get("lines") or [])
    except ImportError:
        logger.warning("PyYAML is not installed; word timing is unavailable")
    except Exception as exc:
        logger.warning("Could not read lyricsfile: %s", exc)
    return ""


def _convert(lines: list[dict[str, Any]]) -> str:
    output: list[str] = []
    has_words = False
    previous_end: int | None = None
    for line in lines:
        start = int(line["start_ms"])
        if previous_end is not None and start - previous_end >= GAP_SECONDS * 1000:
            output.append(f"[{_stamp(previous_end)}]")
        words = [word for word in (line.get("words") or []) if str(word.get("text", "")).strip()]
        end = int(line["end_ms"]) if line.get("end_ms") else None
        body = str(line.get("text") or "").strip()
        if words:
            has_words = True
            body = "".join(f"<{_stamp(int(word['start_ms']))}>{word['text']}" for word in words).rstrip()
            if end is not None:
                body += f"<{_stamp(end)}>"
        output.append(f"[{_stamp(start)}]{body}")
        previous_end = end
    return "\n".join(output) if has_words else ""
