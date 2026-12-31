"""Volume of the default output, the one the Windows volume keys change."""

from __future__ import annotations

import ctypes
from ctypes import c_float, c_int, c_uint32, c_void_p

from .loopback import Com, default_device, guid, start_com

IID_ENDPOINT_VOLUME = guid("5CDF2C82-841E-4546-9722-0CF74078229A")


def change_volume(change: float) -> tuple[float, bool]:
    """Moves the volume and says where it is now, 0 to 1, and whether it is muted. Raises OSError without an output."""
    start_com()
    device, volume = default_device(), Com()
    try:
        device.call(3, (c_void_p, ctypes.addressof(IID_ENDPOINT_VOLUME)), (c_uint32, 23), (c_void_p, None), (c_void_p, ctypes.addressof(volume.pointer)))
        level, muted = c_float(), c_int()
        volume.call(9, (c_void_p, ctypes.addressof(level)))
        volume.call(15, (c_void_p, ctypes.addressof(muted)))
        wanted, mute = min(1.0, max(0.0, round(level.value + change, 2))), bool(muted.value)
        if change:
            volume.call(7, (c_float, wanted), (c_void_p, None))
        if mute and change > 0:
            mute = False
            volume.call(14, (c_int, 0), (c_void_p, None))
        return (wanted if change else round(level.value, 2)), mute
    finally:
        volume.release()
        device.release()
