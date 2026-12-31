"""What the default output is playing, as float samples. WASAPI loopback, called directly through COM."""

from __future__ import annotations

import ctypes
import uuid
from ctypes import POINTER, byref, c_float, c_int, c_longlong, c_uint16, c_uint32, c_void_p, c_wchar_p

import numpy as np

_ole32 = ctypes.WinDLL("ole32")
_ole32.CoTaskMemFree.argtypes = [c_void_p]
_ole32.CoTaskMemFree.restype = None


def _guid(text: str) -> ctypes.Array:
    return (ctypes.c_byte * 16).from_buffer_copy(uuid.UUID(text).bytes_le)


CLSID_ENUMERATOR = _guid("BCDE0395-E52F-467C-8E3D-C4579291692E")
IID_ENUMERATOR = _guid("A95664D2-9614-4F35-A746-DE8DB63617E6")
IID_AUDIO_CLIENT = _guid("1CB9AD4C-DBFA-4C32-B178-C2F568A703B2")
IID_CAPTURE_CLIENT = _guid("C8ADBD64-E71E-48A0-A4DE-185C395CD317")
SUBTYPE_FLOAT = uuid.UUID("00000003-0000-0010-8000-00aa00389b71").bytes_le
FRIENDLY_NAME = _guid("A45C254E-DF1C-4EFD-8020-67D146A850E0"), 14

LOOPBACK = 0x00020000
SILENT = 0x2
BUFFER_100NS = 2_000_000  # 0.2 s


class _Format(ctypes.Structure):
    _pack_ = 1
    _fields_ = [
        ("tag", c_uint16), ("channels", c_uint16), ("rate", c_uint32), ("bytes_per_second", c_uint32),
        ("align", c_uint16), ("bits", c_uint16), ("extra", c_uint16),
        ("valid_bits", c_uint16), ("mask", c_uint32), ("subtype", ctypes.c_byte * 16),
    ]  # fmt: skip


class _PropertyKey(ctypes.Structure):
    _fields_ = [("group", ctypes.c_byte * 16), ("id", c_uint32)]


class _Variant(ctypes.Structure):
    _fields_ = [("kind", c_uint16), ("reserved", c_uint16 * 3), ("text", c_wchar_p), ("rest", c_void_p)]


class _Com:
    """A COM object: methods are called by their place in the interface."""

    def __init__(self) -> None:
        self.pointer = c_void_p()

    def call(self, index: int, *arguments: tuple[type, object]) -> None:
        table = ctypes.cast(self.pointer, POINTER(POINTER(c_void_p))).contents
        method = ctypes.WINFUNCTYPE(ctypes.HRESULT, c_void_p, *(kind for kind, _ in arguments))(table[index])
        method(self.pointer, *(value for _, value in arguments))  # raises OSError on failure

    def release(self) -> None:
        if self.pointer:
            table = ctypes.cast(self.pointer, POINTER(POINTER(c_void_p))).contents
            ctypes.WINFUNCTYPE(c_uint32, c_void_p)(table[2])(self.pointer)
            self.pointer = c_void_p()


def _default_device() -> _Com:
    enumerator, device = _Com(), _Com()
    result = _ole32.CoCreateInstance(byref(CLSID_ENUMERATOR), None, 23, byref(IID_ENUMERATOR), byref(enumerator.pointer))
    if result:
        raise OSError(f"No audio service: {result & 0xFFFFFFFF:#x}")
    try:
        enumerator.call(4, (c_int, 0), (c_int, 0), (c_void_p, ctypes.addressof(device.pointer)))
    finally:
        enumerator.release()
    return device


def _device_id(device: _Com) -> str:
    text = c_wchar_p()
    device.call(5, (c_void_p, ctypes.addressof(text)))
    try:
        return text.value or ""
    finally:
        _ole32.CoTaskMemFree(ctypes.cast(text, c_void_p))


def _device_name(device: _Com) -> str:
    store, value = _Com(), _Variant()
    key = _PropertyKey(*FRIENDLY_NAME)
    device.call(4, (c_uint32, 0), (c_void_p, ctypes.addressof(store.pointer)))
    try:
        store.call(5, (c_void_p, ctypes.addressof(key)), (c_void_p, ctypes.addressof(value)))
        return (value.text or "") if value.kind == 31 else ""
    finally:
        _ole32.PropVariantClear(byref(value))
        store.release()


def start_com() -> None:
    """Once per thread that uses this module."""
    _ole32.CoInitializeEx(None, 0)


def default_output() -> str:
    device = _default_device()
    try:
        return _device_id(device)
    finally:
        device.release()


class Loopback:
    """Listens to the default output until closed. Any failure, such as an unplugged device, raises OSError."""

    def __init__(self) -> None:
        self._client, self._capture = _Com(), _Com()
        device = _default_device()
        try:
            self.id, self.name = _device_id(device), _device_name(device)
            device.call(3, (c_void_p, ctypes.addressof(IID_AUDIO_CLIENT)), (c_uint32, 23), (c_void_p, None), (c_void_p, ctypes.addressof(self._client.pointer)))
            pointer = c_void_p()
            self._client.call(8, (c_void_p, ctypes.addressof(pointer)))
            try:
                mix = ctypes.cast(pointer, POINTER(_Format)).contents
                self.rate, self.channels = int(mix.rate), int(mix.channels)
                if mix.bits != 32 or not (mix.tag == 3 or (mix.tag == 0xFFFE and bytes(mix.subtype) == SUBTYPE_FLOAT)):
                    raise OSError("The output does not mix in 32-bit float")
                self._client.call(3, (c_int, 0), (c_uint32, LOOPBACK), (c_longlong, BUFFER_100NS), (c_longlong, 0), (c_void_p, pointer), (c_void_p, None))
            finally:
                _ole32.CoTaskMemFree(pointer)
            self._client.call(14, (c_void_p, ctypes.addressof(IID_CAPTURE_CLIENT)), (c_void_p, ctypes.addressof(self._capture.pointer)))
            self._client.call(10)
        except BaseException:
            self.close()
            raise
        finally:
            device.release()

    def read(self) -> np.ndarray:
        """Everything that arrived since the last call, as (frames, up to 2 channels). Empty while nothing plays."""
        blocks = []
        waiting, frames, flags, data = c_uint32(), c_uint32(), c_uint32(), c_void_p()
        while True:
            self._capture.call(5, (c_void_p, ctypes.addressof(waiting)))
            if not waiting.value:
                break
            self._capture.call(3, (c_void_p, ctypes.addressof(data)), (c_void_p, ctypes.addressof(frames)), (c_void_p, ctypes.addressof(flags)), (c_void_p, None), (c_void_p, None))
            count = frames.value
            if flags.value & SILENT or not data:
                blocks.append(np.zeros((count, min(2, self.channels)), np.float32))
            else:
                samples = np.ctypeslib.as_array(ctypes.cast(data, POINTER(c_float)), (count, self.channels))
                blocks.append(samples[:, :2].copy())
            self._capture.call(4, (c_uint32, count))
        return np.concatenate(blocks) if blocks else np.zeros((0, min(2, self.channels)), np.float32)

    def close(self) -> None:
        self._capture.release()
        self._client.release()
