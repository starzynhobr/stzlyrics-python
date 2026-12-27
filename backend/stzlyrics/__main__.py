"""One JSON message per line: commands on stdin, events on stdout. Ends when stdin closes."""

from __future__ import annotations

import json
import sys
import threading

from .engine import Engine
from .logging_utils import setup_logging
from .settings import data_dir


def main() -> int:
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")
    folder = data_dir()
    logger = setup_logging(folder / "logs", debug="--debug" in sys.argv)
    lock = threading.Lock()

    def send(message: dict) -> None:
        line = json.dumps(message, ensure_ascii=False, separators=(",", ":"))
        with lock:
            try:
                sys.stdout.write(line + "\n")
                sys.stdout.flush()
            except OSError:
                pass  # the shell is gone; stdin is about to close too

    engine = Engine(folder, send)
    engine.start()
    for line in sys.stdin:
        try:
            message = json.loads(line)
        except ValueError:
            logger.warning("Ignored malformed command")
            continue
        if isinstance(message, dict):
            try:
                engine.handle(message)
            except Exception:
                logger.exception("Command failed")
    engine.stop()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
