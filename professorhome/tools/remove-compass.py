#!/usr/bin/env python3
"""Paints the compass rose out of the Marauder floor art (day, night, paper-free ink layer), family's call 12-14.
The compass is found in the ink layer: ink blobs that lie wholly inside its box (the corner flourish and the border
reach outside it, so they stay). Day and night are filled with the blank parchment, tinted to the colour around it.
Run once: python3 tools/remove-compass.py   (needs numpy, opencv-python-headless, Pillow)"""
import os
import numpy as np
import cv2
from PIL import Image

MAP = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'map')
BOXES = {'ground': (1430, 665, 1618, 888), 'floorplan': (1225, 838, 1362, 1000)}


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
    def local(x):
        num = cv2.GaussianBlur(x * valid[..., None], (0, 0), 18)
        return num / np.maximum(cv2.GaussianBlur(valid, (0, 0), 18)[..., None], 1e-3)
    patch = np.clip(paper * local(img) / np.maximum(local(paper), 1), 0, 255)
    soft = cv2.GaussianBlur(mask.astype(np.float32) / 255, (0, 0), 2.5)[..., None]
    out = img * (1 - soft) + patch * soft
    q = {'quality': 90} if path.endswith('.jpg') else {}
    Image.fromarray(out.round().astype(np.uint8)).save(path, **q)


for base, box in BOXES.items():
    mask, inkmask = compass_mask(base, box)
    print(base, 'compass pixels', int((mask > 0).sum()))
    paper = np.asarray(Image.open(os.path.join(MAP, base + '-paper.jpg')).convert('RGB')).astype(np.float32)
    for v in ('.jpg', '-night.jpg'):
        fill(os.path.join(MAP, base + v), paper, mask, inkmask)
    ink = np.array(Image.open(os.path.join(MAP, base + '-ink.webp')))
    ink[mask > 0, 3] = 0
    Image.fromarray(ink).save(os.path.join(MAP, base + '-ink.webp'), quality=82, alpha_quality=85)
