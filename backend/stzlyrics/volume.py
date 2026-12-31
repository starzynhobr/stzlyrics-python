"""Volume of the default output, the one the Windows volume keys change."""

from __future__ import annotations

import ctypes
from ctypes import c_float, c_int, c_uint32, c_void_p

from .loopback import Com, default_device, guid, start_com

IID_ENDPOINT_VOLUME = guid("5CDF2C82-841E-4546-9722-0CF74078229A")


def change_volume(change: float = 0.0, level: float | None = None, toggle_mute: bool = False) -> tuple[float, bool]:
    """Moves the volume by `change` or to `level`, and says where it is now, 0 to 1, and whether it is muted.

    Without arguments it only reads. Raises OSError without an output.
    """
    start_com()
    device, volume = default_device(), Com()
    try:
        device.call(3, (c_void_p, ctypes.addressof(IID_ENDPOINT_VOLUME)), (c_uint32, 23), (c_void_p, None), (c_void_p, ctypes.addressof(volume.pointer)))
        now, silent = c_float(), c_int()
        volume.call(9, (c_void_p, ctypes.addressof(now)))
        volume.call(15, (c_void_p, ctypes.addressof(silent)))
        current, muted = round(now.value, 2), bool(silent.value)
        wanted = min(1.0, max(0.0, round(current + change if level is None else level, 2)))
        if wanted != current:
            volume.call(7, (c_float, wanted), (c_void_p, None))
        # Turning it up is asking to hear it.
        mute = not muted if toggle_mute else muted and wanted <= current
        if mute != muted:
            volume.call(14, (c_int, int(mute)), (c_void_p, None))
        return wanted, mute
    finally:
        volume.release()
        device.release()
