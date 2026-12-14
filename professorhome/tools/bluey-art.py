#!/usr/bin/env python3
"""Makes the Bluey theme's floor pictures from the Marauder plans, so every overlay stays aligned:
the walls, doors and furniture come from the same picture, re-drawn as a flat, sunny cartoon
(cream walls with brown outlines, warm wooden floors, teal tiles, pastel furniture, a green garden).

usage: python3 professorhome/tools/bluey-art.py <font.ttf>     (needs numpy, opencv-python-headless, pillow)
writes professorhome/app/map/bluey-{ground,first}{,-night,-paper}.jpg and bluey-*-ink.webp
The font is any rounded display font (we used Fredoka 600, SIL OFL)."""
import sys, os, zlib
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
MAP = os.path.join(HERE, '..', 'app', 'map')
FONT = sys.argv[1] if len(sys.argv) > 1 else None

INK = (78, 52, 38)
WALL, WALL_EDGE = (255, 245, 214), (122, 75, 46)
GRASS, GRASS_DARK, BUSH = (184, 222, 134), (150, 200, 105), (120, 182, 92)
BACK = (252, 238, 196)
FLOORS = {
    'wood':    ((236, 170, 108), (214, 143, 84), 'planks'),
    'wood2':   ((240, 190, 132), (222, 163, 104), 'planks'),
    'kitchen': ((248, 230, 168), (232, 207, 133), 'tiles'),
    'bath':    ((214, 240, 232), (158, 214, 198), 'tiles'),
    'laundry': ((205, 230, 240), (166, 204, 222), 'tiles'),
    'stairs':  ((214, 150, 100), (186, 120, 74), 'planks'),
    'puja':    ((248, 205, 120), (230, 178, 90), 'tiles'),
    'kid':     ((200, 228, 150), (176, 208, 124), 'planks'),
}
PALETTE = [(242, 139, 110), (247, 210, 107), (143, 211, 199), (183, 217, 122), (244, 182, 194),
           (156, 201, 239), (217, 162, 107), (255, 243, 214), (250, 168, 120), (120, 190, 170)]

FLOORS_SPEC = {
    'ground': dict(src='ground.jpg', out='bluey-ground', title='Ground Floor', house=(249, 258, 1422, 878),
        banner=(560, 40, 1112, 130), windows=[(322, 259, 604, 272), (704, 259, 959, 272), (1063, 259, 1347, 272)], garden=(250, 165, 702, 258), deck=(702, 165, 1416, 258), compass=(1440, 670, 1615, 885),
        rooms=[('kitchen', (265, 273, 620, 553)), ('wood', (620, 273, 920, 553)), ('wood', (920, 273, 1408, 553)),
               ('bath', (265, 567, 405, 715)), ('wood2', (405, 553, 935, 730)), ('wood2', (265, 715, 570, 860)),
               ('stairs', (570, 730, 822, 860)), ('laundry', (935, 568, 1408, 860)), ('laundry', (835, 730, 935, 860))]),
    'first': dict(src='floorplan.jpg', out='bluey-first', title='First Floor', house=(173, 341, 1223, 934),
        banner=(480, 90, 968, 190), windows=[(308, 343, 434, 359), (659, 343, 784, 359), (978, 343, 1099, 359), (175, 724, 195, 762), (501, 912, 545, 932), (1068, 912, 1118, 932)], compass=(1240, 840, 1345, 965),
        rooms=[('wood2', (196, 360, 545, 660)), ('kid', (545, 360, 885, 660)), ('wood2', (885, 360, 1203, 660)),
               ('bath', (196, 676, 445, 912)), ('bath', (962, 676, 1203, 912)), ('wood', (445, 660, 962, 775)),
               ('puja', (455, 775, 648, 912)), ('stairs', (648, 775, 888, 912)), ('wood', (888, 676, 962, 912))]),
}


def floor_texture(kind, w, h):
    base, line, pat = FLOORS[kind]
    t = np.zeros((h, w, 3), np.uint8); t[:] = base
    if pat == 'planks':
        for y in range(0, h, 26):
            t[y:y + 2] = line
            off = (y // 26 % 3) * 70
            for x in range(off, w, 210): t[y:y + 26, x:x + 2] = line
    else:
        for y in range(0, h, 34): t[y:y + 2] = line
        for x in range(0, w, 34): t[:, x:x + 2] = line
    return t


def make(key, spec):
    src = cv2.imread(os.path.join(MAP, spec['src']))
    H, W = src.shape[:2]
    g = cv2.cvtColor(src, cv2.COLOR_BGR2GRAY)
    x0, y0, x1, y1 = spec['house']

    # walls: the thick dark strokes inside the house
    dark = (g < 150).astype(np.uint8) * 255
    c = cv2.morphologyEx(dark, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (5, 5)))
    o = cv2.morphologyEx(c, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (9, 9)))
    walls = np.zeros_like(o)
    walls[y0 - 4:y1 + 4, x0 - 4:x1 + 4] = o[y0 - 4:y1 + 4, x0 - 4:x1 + 4]
    n, lab, st, _ = cv2.connectedComponentsWithStats(walls)
    keep = np.zeros(n, bool); keep[1:] = st[1:, 4] > 1500
    walls = (keep[lab] * 255).astype(np.uint8)
    walls = cv2.morphologyEx(walls, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3)))

    # the picture: a sunny garden all round, the house's floors, then furniture, lines and walls
    img = np.zeros((H, W, 3), np.uint8); img[:] = BACK
    pad = 34
    gx0, gy0 = x0 - pad, (spec['garden'][1] if 'garden' in spec else y0) - pad
    grass = Image.new('L', (W, H), 0)
    ImageDraw.Draw(grass).rounded_rectangle((gx0, gy0, x1 + pad, y1 + pad), radius=40, fill=255)
    gm = np.array(grass) > 0
    img[gm] = GRASS
    rng = np.random.default_rng(zlib.crc32(key.encode()))
    pim = Image.fromarray(img); d = ImageDraw.Draw(pim)
    for _ in range(46):              # tufts of grass and round bushes along the edges
        side = rng.integers(4)
        if side == 0: x, y = rng.integers(gx0 + 10, x1 + pad - 10), rng.integers(gy0 + 6, gy0 + pad - 6)
        elif side == 1: x, y = rng.integers(gx0 + 10, x1 + pad - 10), rng.integers(y1 + 6, y1 + pad - 6)
        elif side == 2: x, y = rng.integers(gx0 + 6, x0 - 6), rng.integers(gy0 + 10, y1 + pad - 10)
        else: x, y = rng.integers(x1 + 6, x1 + pad - 6), rng.integers(gy0 + 10, y1 + pad - 10)
        r = int(rng.integers(7, 13))
        d.ellipse((x - r, y - r, x + r, y + r), fill=BUSH if rng.random() < .5 else GRASS_DARK)
        if rng.random() < .35: d.ellipse((x - 3, y - 3 - r // 2, x + 3, y + 3 - r // 2), fill=(244, 182, 194))
    img = np.array(pim)

    inside = np.zeros((H, W), bool); inside[y0:y1, x0:x1] = True
    for kind, (a, b, c2, e) in spec['rooms']:
        img[b:e, a:c2] = floor_texture(kind, c2 - a, e - b)

    # furniture: closed shapes inside the house (and the garden and deck) get flat pastel colours
    lines = (g < 165).astype(np.uint8)
    closed = cv2.dilate(lines, np.ones((3, 3), np.uint8))
    area = np.zeros((H, W), bool); area[y0:y1, x0:x1] = True
    extra = [spec[k] for k in ('garden', 'deck') if k in spec]
    for (a, b, c2, e) in extra: area[b:e, a:c2] = True
    free = ((closed == 0) & area & (cv2.dilate(walls, np.ones((7, 7), np.uint8)) == 0)).astype(np.uint8)
    n, lab, st, cen = cv2.connectedComponentsWithStats(free, connectivity=4)
    near_wall = cv2.dilate(walls, np.ones((11, 11), np.uint8)) > 0
    for i in range(1, n):
        a = st[i, 4]
        if a < 40: continue
        m = lab == i
        cx, cy = cen[i]
        in_garden = 'garden' in spec and spec['garden'][0] <= cx < spec['garden'][2] and spec['garden'][1] <= cy < spec['garden'][3]
        in_deck = 'deck' in spec and spec['deck'][0] <= cx < spec['deck'][2] and spec['deck'][1] <= cy < spec['deck'][3]
        if in_garden:
            img[m] = (GRASS_DARK, BUSH, (183, 217, 122), (214, 170, 120))[int(cx * 7 + cy * 3) % 4]; continue
        if in_deck:
            img[m] = (232, 176, 122) if a > 400 else (245, 240, 228); continue
        if a > 30000 or (a > 6000 and (m & near_wall).any() and st[i, 2] > 120 and st[i, 3] > 120): continue   # floor
        img[m] = PALETTE[(int(cx) * 31 + int(cy) * 17) % len(PALETTE)]

    # the original's lines, in warm brown, inside the house, the garden, the deck and the compass
    alpha = np.clip((205.0 - g) / 110.0, 0, 1)
    show = area.copy()
    if 'compass' in spec:
        a, b, c2, e = spec['compass']; show[b:e, a:c2] = True
    alpha = alpha * show * (walls == 0)
    for ch in range(3): img[..., ch] = (img[..., ch] * (1 - alpha) + INK[ch] * alpha).astype(np.uint8)

    # walls: cream with a brown outline and a soft shadow
    wm = walls > 0
    sh = cv2.GaussianBlur(cv2.dilate(walls, np.ones((5, 5), np.uint8)).astype(np.float32) / 255, (0, 0), 3)
    sh = np.roll(np.roll(sh, 3, 0), 3, 1)[..., None] * 0.25
    img = (img * (1 - sh)).astype(np.uint8)
    edge = cv2.dilate(walls, np.ones((5, 5), np.uint8)) > 0
    img[edge] = WALL_EDGE
    img[wm] = WALL
    inner = cv2.erode(walls, np.ones((3, 3), np.uint8)) > 0
    img[wm & ~inner] = (238, 214, 168)

    # windows: sky-blue glass in the wall gaps the Marauder plan draws as thin frames
    out = Image.fromarray(img)
    d = ImageDraw.Draw(out)
    for (a, b, c2, e) in spec.get('windows', []):
        d.rounded_rectangle((a, b, c2, e), radius=3, fill=(176, 226, 246), outline=WALL_EDGE, width=3)

    # the title: a rounded coral badge
    if FONT:
        bx0, by0, bx1, by1 = spec['banner']
        d.rounded_rectangle((bx0 + 4, by0 + 8, bx1 + 4, by1 + 8), radius=(by1 - by0) // 2, fill=(196, 104, 80))
        d.rounded_rectangle((bx0, by0, bx1, by1), radius=(by1 - by0) // 2, fill=(242, 139, 110), outline=(255, 250, 235), width=6)
        f = ImageFont.truetype(FONT, int((by1 - by0) * .56))
        tw = d.textlength(spec['title'], font=f)
        d.text(((bx0 + bx1) / 2 - tw / 2, (by0 + by1) / 2), spec['title'], font=f, fill=(255, 252, 240), anchor='lm')
    base = os.path.join(MAP, spec['out'])
    out.save(base + '.jpg', quality=88)

    # night: deep blue and dim, with the same shapes
    a = np.array(out).astype(np.float32) / 255
    lum = a @ np.array([.3, .55, .15])
    night = np.stack([lum * .38 + .05, lum * .45 + .08, lum * .7 + .2], -1) * .85 + a * .12
    Image.fromarray((np.clip(night, 0, 1) * 255).astype(np.uint8)).save(base + '-night.jpg', quality=85)

    # the draw-in: the lines on their own, and the plain garden to draw them on
    paper = Image.new('RGB', (W, H), BACK)
    pd = ImageDraw.Draw(paper)
    pd.rounded_rectangle((gx0, gy0, x1 + pad, y1 + pad), radius=40, fill=GRASS)
    paper.save(base + '-paper.jpg', quality=80)
    og = cv2.cvtColor(np.array(out), cv2.COLOR_RGB2GRAY).astype(np.float32)
    lifted = cv2.blur(cv2.morphologyEx(og, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17))), (7, 7))
    la = np.clip((lifted - og - 12) / 60, 0, 1)
    ink = np.zeros((H, W, 4), np.uint8); ink[..., :3] = INK; ink[..., 3] = (la * 255).astype(np.uint8)
    Image.fromarray(ink, 'RGBA').save(base + '-ink.webp', quality=82)
    print('wrote', base + '{,-night,-paper}.jpg', base + '-ink.webp')


if __name__ == '__main__':
    for k, s in FLOORS_SPEC.items(): make(k, s)
