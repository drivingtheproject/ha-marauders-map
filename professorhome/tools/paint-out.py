#!/usr/bin/env python3
"""Paints things out of the Marauder floor art (day, night and the ink layer), the family's calls of 12-14:
the compass rose, and the floor title scrolls ("GROUND FLOOR", "The FIRST FLOOR", "I solemnly swear...").
Each is found in the ink layer: ink blobs that lie wholly inside its box (the corner flourishes and the border
reach outside, so they stay). Day and night are filled with the blank parchment, tinted to the colour around it.
Safe to run again: python3 tools/paint-out.py   (needs numpy, opencv-python-headless, Pillow)"""
import os
import numpy as np
import cv2
from PIL import Image

MAP = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'map')
BOXES = [('ground', (1430, 665, 1618, 888)), ('floorplan', (1225, 838, 1362, 1000))]       # compass: its ink blobs
# the title scrolls are wiped whole (their ribbons join up with other ink): rectangles clear of the border and corners
WIPES = {'ground': [(482, 17, 1190, 163), (560, 158, 686, 172), (960, 158, 1110, 172)],
         'floorplan': [(213, 14, 1220, 282), (118, 110, 213, 282), (1220, 110, 1332, 282)]}
# the border lines the scrolls crossed: rows redrawn across the wipe from a clean stretch of border (x0, x1)
BORDER = {'ground': ((18, 36), (300, 480)), 'floorplan': ((27, 48), (300, 480))}


def compass_mask(base, box):
    ink = np.asarray(Image.open(os.path.join(MAP, base + '-ink.webp')))
    a = ink[..., 3] > 30
    n, lab, stats, _ = cv2.connectedComponentsWithStats(a.astype(np.uint8), 8)
    x0, y0, x1, y1 = box
    m = np.zeros(a.shape, np.uint8)
    for i in range(1, n):
        x, y, w, h, area = stats[i]
        if x >= x0 and y >= y0 and x + w <= x1 and y + h <= y1 and area > 3:
            m[lab == i] = 255
    # the whole rose, with its shaded disc: close the gaps, then fill the holes
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    cv2.drawContours(m, cs, -1, 255, -1)
    return cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))), a


def fill(path, paper, mask, inkmask):
    img = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    # the colour around it, pixel by pixel (night has a vignette): a blur that skips the rose and all ink
    valid = ((mask == 0) & ~cv2.dilate(inkmask.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)).astype(np.float32)
    def blur(x, sig):
        return cv2.GaussianBlur(x * valid[..., None], (0, 0), sig), cv2.GaussianBlur(valid, (0, 0), sig)[..., None]
    def local(x):
        # near the edge of a hole: the colour right there; deep inside a wide hole: the colour from further off
        ns, ds = blur(x, 18); nb, db = blur(x, 90)
        w = np.clip(ds / 0.15, 0, 1)
        return w * ns / np.maximum(ds, 1e-6) + (1 - w) * nb / np.maximum(db, 1e-6)
    patch = np.clip(paper * local(img) / np.maximum(local(paper), 1), 0, 255)
    soft = cv2.GaussianBlur(mask.astype(np.float32) / 255, (0, 0), 2.5)[..., None]
    out = img * (1 - soft) + patch * soft
    q = {'quality': 90} if path.endswith('.jpg') else {}
    Image.fromarray(out.round().astype(np.uint8)).save(path, **q)


def wipe_mask(base):
    a = np.asarray(Image.open(os.path.join(MAP, base + '-ink.webp')))[..., 3] > 30
    m = np.zeros(a.shape, np.uint8)
    for x0, y0, x1, y1 in WIPES.get(base, []): m[y0:y1, x0:x1] = 255
    return m, a


JOBS = [(b, lambda b=b, x=x: compass_mask(b, x)) for b, x in BOXES] + [(b, lambda b=b: wipe_mask(b)) for b in WIPES]
for base, make in JOBS:
    box = base
    mask, inkmask = make()
    print(base, box, 'pixels', int((mask > 0).sum()))
    if not mask.any(): continue
    is_wipe = make.__defaults__ is not None and len(make.__defaults__) == 1
    if is_wipe and base in BORDER:      # take the clean border before anything is wiped
        (y0, y1), (s0, s1) = BORDER[base]
        border_src = {f: np.array(Image.open(os.path.join(MAP, f)))[y0:y1, s0:s1].copy()
                      for f in (base + '.jpg', base + '-night.jpg', base + '-ink.webp')}
    paper = np.asarray(Image.open(os.path.join(MAP, base + '-paper.jpg')).convert('RGB')).astype(np.float32)
    for v in ('.jpg', '-night.jpg'):
        fill(os.path.join(MAP, base + v), paper, mask, inkmask)
    ink = np.array(Image.open(os.path.join(MAP, base + '-ink.webp')))
    ink[mask > 0, 3] = 0
    Image.fromarray(ink).save(os.path.join(MAP, base + '-ink.webp'), quality=82, alpha_quality=85)
    if is_wipe and base in BORDER:
        cols = [x for r in WIPES[base] if r[1] <= y0 + 2 for x in range(r[0] - 6, r[2] + 6)]
        for f in (base + '.jpg', base + '-night.jpg', base + '-ink.webp'):
            path = os.path.join(MAP, f)
            im = np.array(Image.open(path))
            src = border_src[f]
            for x in cols: im[y0:y1, x] = src[:, (x - s0) % (s1 - s0)]
            q = {'quality': 90} if f.endswith('.jpg') else {'quality': 82, 'alpha_quality': 85}
            Image.fromarray(im).save(path, **q)
