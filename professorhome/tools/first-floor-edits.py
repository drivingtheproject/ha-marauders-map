#!/usr/bin/env python3
"""One-off edits to the Marauder First Floor art (day, night and the ink layer), the family's calls of 12-14:
- the three bedroom windows are made wider (the frame is rebuilt longer, centred where it was);
- the puja room loses its window (the wall's hatching is carried across) and the stairs get one in their bottom wall;
- the little arrow on the steps by the hallway goes (its treads are carried across), and an arrow pointing the way
  down is drawn along the flight of stairs.
Not safe to run twice (it moves things): run it on the art from git.  python3 tools/first-floor-edits.py
Needs numpy, opencv-python-headless, Pillow. The Bluey art is then re-made from this (tools/bluey-art.py)."""
import os
import numpy as np
import cv2
from PIL import Image

MAP = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'map')
FILES = ['floorplan.jpg', 'floorplan-night.jpg', 'floorplan-ink.webp']

# top windows: frame x0..x1 (rows 335..367) -> new width, same centre
TOP_ROWS = (335, 368)
TOP = [(306, 437), (658, 788), (977, 1104)]
NEW_W = 196
# bottom wall: the puja window's block, and where the stairs' window goes
PUJA = (492, 558)          # columns of the puja window block
BOT_ROWS = (907, 940)      # rows of the block (frame pokes into the room from 909)
WALL = (913, 936)          # the wall's own rows
STAIR_WIN_X = 697          # left edge of the new stairs window
# the little arrow by the hallway: columns and rows wiped, refilled from column REF
ARROW = (839, 863, 765, 849)
ARROW_REF = 834
# the new arrow along the flight: from (x0) to (x1) at row y, head at x1
FLIGHT = (795, 668, 883)


def period(a):
    """horizontal repeat of the wall hatching (from the long stairs wall)"""
    row = a[WALL[0] + 4:WALL[1] - 4, 660:880].astype(float).mean(2) if a.ndim == 3 else a[WALL[0] + 4:WALL[1] - 4, 660:880].astype(float)
    row = row - row.mean(1, keepdims=True)
    best = max(range(3, 16), key=lambda p: (row[:, :-p] * row[:, p:]).mean())
    return best


def widen(im, x0, x1):
    y0, y1 = TOP_ROWS
    blk = im[y0:y1, x0:x1 + 1].copy()
    w = blk.shape[1]
    cap = 10
    plain = blk[:, cap + 6:cap + 26]                      # a stretch of frame with no latch
    mid_w = NEW_W - 2 * cap
    mid = np.concatenate([plain] * (mid_w // plain.shape[1] + 1), axis=1)[:, :mid_w]
    new = np.concatenate([blk[:, :cap], mid, blk[:, -cap:]], axis=1)
    c = w // 2
    latch = blk[:, c - 9:c + 9]
    nc = NEW_W // 2
    new[:, nc - 9:nc + 9] = latch
    cx = (x0 + x1) // 2
    nx0 = cx - NEW_W // 2
    im[y0:y1, nx0:nx0 + NEW_W] = new


def main():
    ink = np.array(Image.open(os.path.join(MAP, 'floorplan-ink.webp')))
    p = period(ink[..., 3])
    dx = int(round(72 / p)) * p
    for f in FILES:
        path = os.path.join(MAP, f)
        im = np.array(Image.open(path))
        for x0, x1 in TOP: widen(im, x0, x1)
        # the puja window block, kept to become the stairs' window
        a0, a1 = PUJA
        win = im[909:BOT_ROWS[1], a0:a1].copy()
        # wall hatching carried across from the wall to its right; room floor and outside from just beside them
        im[WALL[0]:WALL[1], a0:a1] = im[WALL[0]:WALL[1], a0 + dx:a1 + dx]
        im[BOT_ROWS[0]:WALL[0], a0:a1] = im[BOT_ROWS[0] - 7:WALL[0] - 7, a0:a1]
        im[WALL[1]:BOT_ROWS[1], a0:a1] = im[WALL[1] + 5:BOT_ROWS[1] + 5, a0:a1]
        im[909:BOT_ROWS[1], STAIR_WIN_X:STAIR_WIN_X + (a1 - a0)] = win
        # the little arrow: each row takes the colour just left of it (the treads run straight across)
        x0, x1, y0, y1 = ARROW
        im[y0:y1, x0:x1] = im[y0:y1, ARROW_REF:ARROW_REF + 1]
        Image.fromarray(im).save(path, **({'quality': 90} if f.endswith('.jpg') else {'quality': 82, 'alpha_quality': 85}))
    draw_arrow()


def draw_arrow():
    # in each picture's own ink colour (the darkest pixels of the stairs' bars)
    xs, xe, y = FLIGHT
    for f in FILES:
        path = os.path.join(MAP, f)
        im = np.array(Image.open(path))
        if f.endswith('.webp'):
            col = (42, 26, 14, 255)
        else:
            g = im[860:900, 650:810].reshape(-1, 3).astype(int)
            col = tuple(int(v) for v in g[g.sum(1).argsort()[:40]].mean(0))   # the darkest pixels: the bars' ink
        layer = np.zeros(im.shape[:2], np.uint8)
        cv2.line(layer, (xs, y), (xe + 14, y), 255, 5, cv2.LINE_AA)
        tri = np.array([[xe, y], [xe + 18, y - 9], [xe + 18, y + 9]], np.int32)
        cv2.fillPoly(layer, [tri], 255, cv2.LINE_AA)
        k = (layer.astype(np.float32) / 255)[..., None]
        out = im.astype(np.float32)
        out = out * (1 - k) + np.array(col, np.float32)[:im.shape[2]] * k
        Image.fromarray(out.round().astype(np.uint8)).save(path, **({'quality': 90} if f.endswith('.jpg') else {'quality': 82, 'alpha_quality': 85}))


if __name__ == '__main__':
    main()
    print('ok')
