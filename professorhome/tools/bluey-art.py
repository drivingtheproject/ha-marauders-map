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
WALL, WALL_EDGE = (255, 241, 196), (122, 75, 46)
GRASS, GRASS_DARK, BUSH = (184, 222, 134), (150, 200, 105), (120, 182, 92)
BACK = (252, 238, 196)
FLOORS = {
    'wood':    ((242, 196, 128), (224, 166, 96), 'planks'),     # warm honey boards, like a sunny living room
    'wood2':   ((246, 206, 142), (228, 176, 106), 'planks'),
    'bath':    ((176, 230, 216), (112, 198, 178), 'tiles'),
    'stairs':  ((214, 150, 96), (184, 118, 70), 'planks'),
    'puja':    ((250, 204, 112), (232, 172, 76), 'tiles'),
}
PALETTE = [(244, 124, 92), (251, 208, 90), (79, 193, 176), (140, 207, 90), (245, 155, 181),
           (108, 184, 239), (232, 150, 84), (255, 238, 196), (250, 150, 110), (90, 170, 220)]
# rugs: (outer, main, pattern) colours
RUGS = {'coral': ((206, 78, 64), (239, 111, 85), (253, 227, 160)), 'blue': ((70, 140, 210), (124, 192, 240), (240, 250, 255)),
        'pink': ((220, 110, 150), (247, 166, 192), (255, 240, 230)), 'green': ((96, 170, 80), (154, 211, 122), (250, 245, 200)),
        'yellow': ((226, 168, 52), (250, 208, 96), (255, 246, 220))}

FLOORS_SPEC = {
    'ground': dict(src='ground.jpg', out='bluey-ground', title='Ground Floor', house=(249, 258, 1422, 878),
        banner=(560, 40, 1112, 130), windows=[(322, 259, 604, 272), (704, 259, 959, 272), (1063, 259, 1347, 272)], garden=(250, 165, 702, 258), deck=(702, 165, 1416, 258), compass=(1440, 670, 1615, 885),
        rooms=[('wood', (265, 273, 620, 553)), ('wood', (620, 273, 920, 553)), ('wood', (920, 273, 1408, 553)),
               ('bath', (265, 567, 405, 715)), ('wood2', (405, 553, 935, 730)), ('wood2', (265, 715, 570, 860)),
               ('stairs', (570, 730, 822, 860)), ('wood', (935, 568, 1408, 860)), ('wood', (835, 730, 935, 860))],
        rugs=[('coral', (1040, 300, 1360, 480)), ('coral', (680, 320, 885, 525)), ('yellow', (322, 300, 418, 530)),
              ('blue', (980, 600, 1300, 770)), ('green', (450, 600, 880, 690)), ('pink', (300, 765, 520, 845))]),
    'first': dict(src='floorplan.jpg', out='bluey-first', title='First Floor', house=(173, 341, 1223, 934),
        banner=(480, 90, 968, 190), windows=[(308, 343, 434, 359), (659, 343, 784, 359), (978, 343, 1099, 359), (175, 724, 195, 762), (501, 912, 545, 932), (1068, 912, 1118, 932)], compass=(1240, 840, 1345, 965),
        rugs=[('pink', (250, 545, 510, 615)), ('blue', (585, 545, 800, 615)), ('green', (965, 520, 1120, 640)),
              ('coral', (470, 690, 870, 752)), ('yellow', (1050, 740, 1130, 880))],
        rooms=[('wood2', (196, 360, 545, 660)), ('wood', (545, 360, 885, 660)), ('wood2', (885, 360, 1203, 660)),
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
        t[3:26:26] = np.minimum(255, base + np.array([10, 8, 6])).astype(np.uint8)
    else:
        for y in range(0, h, 34): t[y:y + 2] = line
        for x in range(0, w, 34): t[:, x:x + 2] = line
    return t


DUSK = np.array([[40, 26, 66], [92, 58, 118], [168, 92, 146], [226, 150, 178], [246, 206, 214]], np.float32)
LANTERNS = [(255, 196, 214), (190, 236, 214), (255, 232, 160), (186, 214, 250), (232, 200, 246)]


def night_img(day, spec, key):
    a = np.array(day).astype(np.float32) / 255
    lum = np.clip(a @ np.array([.3, .55, .15]), 0, 1) ** 1.6 * (len(DUSK) - 1) * .78
    i = np.clip(lum.astype(int), 0, len(DUSK) - 2); f = (lum - i)[..., None]
    dusk = DUSK[i] * (1 - f) + DUSK[i + 1] * f
    img = dusk * .9 + a * 255 * .07
    bg = (np.abs(a * 255 - np.array(BACK, np.float32)).sum(-1) < 12)
    img[bg] = (118, 72, 126)          # the sky outside: deep plum
    H, W = img.shape[:2]
    x0, y0, x1, y1 = spec['house']
    rng = np.random.default_rng(zlib.crc32((key + 'night').encode()))
    glow = np.zeros((H, W, 3), np.float32)

    def blob(cx, cy, r, col, k):
        yy, xx = np.ogrid[max(0, cy - 3 * r):min(H, cy + 3 * r), max(0, cx - 3 * r):min(W, cx + 3 * r)]
        d2 = ((xx - cx) ** 2 + (yy - cy) ** 2) / float(r * r)
        glow[max(0, cy - 3 * r):min(H, cy + 3 * r), max(0, cx - 3 * r):min(W, cx + 3 * r)] += np.exp(-d2)[..., None] * np.array(col, np.float32) * k

    # warm lamplight: a few soft pools inside the rooms
    for kind, (a1, b1, c1, e1) in spec['rooms']:
        if (c1 - a1) * (e1 - b1) < 20000: continue
        blob(int(a1 + (c1 - a1) * rng.uniform(.25, .75)), int(b1 + (e1 - b1) * rng.uniform(.3, .7)), int(min(c1 - a1, e1 - b1) * .28), (255, 176, 96), .42)
    img = np.clip(img + glow, 0, 255)

    out = Image.fromarray(img.astype(np.uint8)).convert('RGBA')
    over = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(over)
    # star stickers, pale green-yellow, scattered on the floors
    for _ in range(48):
        cx, cy = rng.uniform(x0 + 20, x1 - 20), rng.uniform(y0 + 20, y1 - 20)
        r, rot = rng.uniform(5, 9), rng.uniform(0, np.pi)
        pts = [(cx + (r if j % 2 == 0 else r * .45) * np.cos(rot + j * np.pi / 5), cy + (r if j % 2 == 0 else r * .45) * np.sin(rot + j * np.pi / 5)) for j in range(10)]
        d.polygon(pts, fill=(214, 240, 160, 150))
    # strings of paper lanterns: along the top of the house, and along the bottom
    halo = Image.new('RGBA', (W, H), (0, 0, 0, 0)); hd = ImageDraw.Draw(halo)
    for (ya, sag) in ((y0 - 22, 16), (y1 + 22, 12)):
        xs = np.linspace(x0 - 10, x1 + 10, 120)
        ys = ya + sag * np.sin((xs - xs[0]) / (xs[-1] - xs[0]) * np.pi * 4) ** 2
        d.line(list(zip(xs, ys)), fill=(70, 44, 70, 230), width=2)
        for j, t in enumerate(np.linspace(0.03, .97, 16)):
            k = int(t * (len(xs) - 1)); cx, cy = xs[k], ys[k] + 9
            col = LANTERNS[j % len(LANTERNS)]
            hd.ellipse((cx - 26, cy - 26, cx + 26, cy + 26), fill=col + (110,))
            d.ellipse((cx - 10, cy - 10, cx + 10, cy + 10), fill=col + (255,), outline=(120, 80, 110, 255), width=2)
            d.line((cx - 7, cy, cx + 7, cy), fill=(255, 255, 255, 150), width=2)
    halo = halo.filter(ImageFilter.GaussianBlur(12))
    out = Image.alpha_composite(Image.alpha_composite(out, halo), over)
    return out.convert('RGB')


def rug(d, box, cols):
    """a flat patterned rug: a dark edge, a bright field, a stepped diamond and little corner marks"""
    x0, y0, x1, y1 = box
    outer, main, pat = cols
    d.rounded_rectangle(box, radius=10, fill=outer)
    d.rounded_rectangle((x0 + 6, y0 + 6, x1 - 6, y1 - 6), radius=7, fill=main)
    d.rounded_rectangle((x0 + 12, y0 + 12, x1 - 12, y1 - 12), radius=5, outline=pat, width=3)
    cx, cy, w, h = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 - 22, (y1 - y0) / 2 - 22
    if w > 12 and h > 12:
        steps = 4
        for i in range(steps, 0, -1):
            fw, fh = w * i / steps, h * (steps - i + 1) / steps
            d.rectangle((cx - fw, cy - fh * .55, cx + fw, cy + fh * .55), fill=pat if i % 2 else outer)
        d.rectangle((cx - w * .18, cy - h * .18, cx + w * .18, cy + h * .18), fill=outer)
    for fx in (x0 + 4, x1 - 4):            # fringe
        for fy in range(int(y0) + 8, int(y1) - 6, 7): d.line((fx - 3, fy, fx + 3, fy), fill=pat, width=2)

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
    rim = Image.fromarray(img); rd = ImageDraw.Draw(rim)
    for col, box in spec.get('rugs', []): rug(rd, box, RUGS[col])
    img = np.array(rim)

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

    # night: a cosy purple-and-pink dusk (same shapes), paper lanterns strung along the walls,
    # glow-in-the-dark star stickers on the floors and warm pools of lamplight
    night_img(out, spec, key).save(base + '-night.jpg', quality=86)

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
