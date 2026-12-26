#!/usr/bin/env python3
"""Generate PNG PWA icons (192, 512, maskable 512, apple 180) using only stdlib.
Chrome requires PNG icons (192px + 512px) before it offers PWA install;
SVG-only icons do not trigger the install prompt on Android.
Run: python3 tools/make_icons.py
"""
import math
import os
import struct
import zlib

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "icons")

SKY_TOP = (2, 132, 199)
SKY_BOT = (56, 189, 248)
SUN = (251, 191, 36)
RAY = (253, 230, 138)
CLOUD = (255, 255, 255)


def pixel(x, y, s, maskable=False):
    """Colour at (x, y) in an s x s icon. Sun behind a cloud on sky blue."""
    scale = 512.0 / s
    px, py = x * scale, y * scale
    if maskable:
        px = 256 + (px - 256) / 0.8
        py = 256 + (py - 256) / 0.8
    t = max(0.0, min(1.0, py / 512.0))
    col = tuple(int(SKY_TOP[i] + (SKY_BOT[i] - SKY_TOP[i]) * t) for i in range(3))
    # Sun rays (short thick lines around the sun, top-left).
    for ang in (180, 225, 270, 315):
        a = math.radians(ang)
        x1, y1 = 190 + 96 * math.cos(a), 185 + 96 * math.sin(a)
        x2, y2 = 190 + 128 * math.cos(a), 185 + 128 * math.sin(a)
        # distance from point to segment
        dx, dy = x2 - x1, y2 - y1
        tt = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)))
        dist = math.hypot(px - (x1 + tt * dx), py - (y1 + tt * dy))
        if dist < 11:
            col = RAY
    # Sun.
    if math.hypot(px - 190, py - 185) <= 78:
        col = SUN
    # Cloud: overlapping ellipses + rounded base.
    for cx, cy, rx, ry in ((255, 345, 135, 72), (340, 300, 95, 82), (185, 315, 82, 62)):
        if ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 <= 1:
            col = CLOUD
    if 120 <= px <= 405 and 330 <= py <= 408:
        # rounded ends
        if px < 159 and math.hypot(px - 159, py - 369) > 39:
            pass
        elif px > 366 and math.hypot(px - 366, py - 369) > 39:
            pass
        else:
            col = CLOUD
    return col


def write_png(path, size, maskable=False):
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            raw.extend(pixel(x, y, size, maskable))

    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(bytes(raw), 9))
    png += chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)
    print(path, size, len(png), "bytes")


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    write_png(os.path.join(OUT, "icon-192.png"), 192)
    write_png(os.path.join(OUT, "icon-512.png"), 512)
    write_png(os.path.join(OUT, "maskable-512.png"), 512, maskable=True)
    write_png(os.path.join(OUT, "apple-touch-icon.png"), 180)
