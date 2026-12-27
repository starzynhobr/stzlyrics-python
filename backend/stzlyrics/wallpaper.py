"""Reads the desktop wallpaper as it looks now, animated ones included.

Only the desktop layer is read: open windows, icons and the lyrics never enter the picture.
"""

from __future__ import annotations

import ctypes
import sys
from ctypes import wintypes

SIDE = 48  # enough to find a colour, too small to show anything
_PW_RENDERFULLCONTENT = 2
_SRCCOPY = 0x00CC0020
_HALFTONE = 4
_PER_MONITOR_V2 = -4


class _MonitorInfo(ctypes.Structure):
    _fields_ = [
        ("size", wintypes.DWORD),
        ("monitor", wintypes.RECT),
        ("work", wintypes.RECT),
        ("flags", wintypes.DWORD),
        ("device", wintypes.WCHAR * 32),
    ]


def _libraries():
    user32, gdi32 = ctypes.WinDLL("user32"), ctypes.WinDLL("gdi32")
    handle, integer = ctypes.c_void_p, ctypes.c_int
    signatures = {
        user32: {
            "FindWindowW": (handle, [wintypes.LPCWSTR, wintypes.LPCWSTR]),
            "FindWindowExW": (handle, [handle, handle, wintypes.LPCWSTR, wintypes.LPCWSTR]),
            "GetWindowRect": (integer, [handle, handle]),
            "GetDC": (handle, [handle]),
            "ReleaseDC": (integer, [handle, handle]),
            "PrintWindow": (integer, [handle, handle, wintypes.UINT]),
            "GetMonitorInfoW": (integer, [handle, handle]),
            "EnumDisplayMonitors": (integer, [handle, handle, handle, wintypes.LPARAM]),
            "SetThreadDpiAwarenessContext": (handle, [handle]),
        },
        gdi32: {
            "CreateCompatibleDC": (handle, [handle]),
            "CreateCompatibleBitmap": (handle, [handle, integer, integer]),
            "SelectObject": (handle, [handle, handle]),
            "DeleteObject": (integer, [handle]),
            "DeleteDC": (integer, [handle]),
            "SetStretchBltMode": (integer, [handle, integer]),
            "StretchBlt": (integer, [handle] + [integer] * 4 + [handle] + [integer] * 4 + [wintypes.DWORD]),
            "GetDIBits": (integer, [handle, handle, wintypes.UINT, wintypes.UINT, handle, handle, wintypes.UINT]),
        },
    }
    for library, functions in signatures.items():
        for name, (result, arguments) in functions.items():
            function = getattr(library, name)
            function.restype, function.argtypes = result, arguments
    return user32, gdi32


def _wallpaper_window(user32) -> int | None:
    """The layer under the icons; its place in the window tree changed along Windows versions."""
    progman = user32.FindWindowW("Progman", None)
    layer = user32.FindWindowExW(progman, None, "WorkerW", None) if progman else None
    if layer:
        return layer
    # Older layout: the icons sit in one top-level WorkerW and the wallpaper in the next one.
    holder = user32.FindWindowExW(None, None, "WorkerW", None)
    while holder:
        if user32.FindWindowExW(holder, None, "SHELLDLL_DefView", None):
            return user32.FindWindowExW(None, holder, "WorkerW", None) or progman
        holder = user32.FindWindowExW(None, holder, "WorkerW", None)
    return progman


def _monitor_area(user32, name: str | None) -> tuple[int, int, int, int] | None:
    """Bounds of the named monitor, or of the primary one."""
    found: dict[str, tuple[int, int, int, int]] = {}
    primary: list[str] = []

    @ctypes.WINFUNCTYPE(ctypes.c_int, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, wintypes.LPARAM)
    def visit(monitor, _dc, _rect, _data):
        info = _MonitorInfo(size=ctypes.sizeof(_MonitorInfo))
        if user32.GetMonitorInfoW(monitor, ctypes.byref(info)):
            box = info.monitor
            found[info.device] = (box.left, box.top, box.right - box.left, box.bottom - box.top)
            if info.flags & 1:
                primary.append(info.device)
        return 1

    user32.EnumDisplayMonitors(None, None, ctypes.cast(visit, ctypes.c_void_p), 0)
    return found.get(name or "") or (found[primary[0]] if primary else None)


def sample_wallpaper(monitor: str | None = None) -> bytes | None:
    """SIDE x SIDE RGBA pixels of the wallpaper on a monitor, or None when it cannot be read."""
    if sys.platform != "win32":
        return None
    user32, gdi32 = _libraries()
    before = user32.SetThreadDpiAwarenessContext(_PER_MONITOR_V2)
    try:
        area = _monitor_area(user32, monitor)
        desktop = _wallpaper_window(user32)
        bounds = wintypes.RECT()
        if not area or not desktop or not user32.GetWindowRect(desktop, ctypes.byref(bounds)):
            return None
        width, height = bounds.right - bounds.left, bounds.bottom - bounds.top
        screen = user32.GetDC(desktop)
        full_dc, small_dc = gdi32.CreateCompatibleDC(screen), gdi32.CreateCompatibleDC(screen)
        full, small = gdi32.CreateCompatibleBitmap(screen, width, height), gdi32.CreateCompatibleBitmap(screen, SIDE, SIDE)
        full_old, small_old = gdi32.SelectObject(full_dc, full), gdi32.SelectObject(small_dc, small)
        try:
            if not user32.PrintWindow(desktop, full_dc, _PW_RENDERFULLCONTENT):
                return None
            gdi32.SetStretchBltMode(small_dc, _HALFTONE)
            x, y, w, h = area
            gdi32.StretchBlt(small_dc, 0, 0, SIDE, SIDE, full_dc, x - bounds.left, y - bounds.top, w, h, _SRCCOPY)
            gdi32.SelectObject(small_dc, small_old)  # GetDIBits needs the bitmap released
            header = (ctypes.c_uint32 * 10)(40, SIDE, ctypes.c_uint32(-SIDE).value, 1 | (32 << 16))
            pixels = (ctypes.c_ubyte * (SIDE * SIDE * 4))()
            if not gdi32.GetDIBits(small_dc, small, 0, SIDE, pixels, header, 0):
                return None
        finally:
            gdi32.SelectObject(full_dc, full_old)
            gdi32.SelectObject(small_dc, small_old)
            for bitmap in (full, small):
                gdi32.DeleteObject(bitmap)
            for dc in (full_dc, small_dc):
                gdi32.DeleteDC(dc)
            user32.ReleaseDC(desktop, screen)
    finally:
        user32.SetThreadDpiAwarenessContext(before)
    rgba = bytearray(pixels)
    rgba[0::4], rgba[2::4] = rgba[2::4], rgba[0::4]
    rgba[3::4] = b"\xff" * (SIDE * SIDE)
    # A black frame means the wallpaper is still loading or was not drawn.
    return bytes(rgba) if any(rgba[0::4]) or any(rgba[1::4]) or any(rgba[2::4]) else None
