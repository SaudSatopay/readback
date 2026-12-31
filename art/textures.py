"""Draws the flat images the 3D scenes need: chalk, road paint, tape, phone screen, marker faces, smudges.

    python textures.py <work folder>
"""
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt as edt
from scipy.ndimage import gaussian_filter as blur
from scipy.ndimage import zoom

OUT = sys.argv[1]
FONTS = os.environ.get("FONTS", "C:/Users/USER/AppData/Local/Microsoft/Windows/Fonts") + "/"
BLACK, BOLD = FONTS + "BarlowCondensed-Black.ttf", FONTS + "BarlowCondensed-Bold.ttf"
SANS, SEMI = "C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/seguisb.ttf"


def noise(h, w, size, seed, octaves=4):
    """Soft random texture, 0 to 1."""
    rng, out, total, amp = np.random.default_rng(seed), np.zeros((h, w), np.float32), 0, 1.0
    for k in range(octaves):
        s = max(size / 2**k, 1.01)
        g = rng.random((int(h / s) + 4, int(w / s) + 4)).astype(np.float32)
        out += amp * zoom(g, s, order=1)[:h, :w]
        total, amp = total + amp, amp * 0.55
    return out / total


def save(name, a):
    Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(f"{OUT}/{name}.png")


# ---- chalk and road paint, on one 24 x 24 unit patch (1 unit = 10 cm) ----
Q, X0, X1, Y0, Y1 = 170, -12, 12, -8, 16
W, H = int((X1 - X0) * Q), int((Y1 - Y0) * Q)
px, py = lambda x: (x - X0) * Q, lambda y: (Y1 - y) * Q


def limb(draw, pts, r):
    for (a, b), (c, d) in zip(pts, pts[1:]):
        draw.line([px(a), py(b), px(c), py(d)], 255, int(2 * r * Q))
    for a, b in pts:
        draw.ellipse([px(a - r), py(b + r), px(a + r), py(b - r)], 255)


# A figure lying up the road, one arm stretched towards the phone.
body = Image.new("L", (W, H), 0)
d = ImageDraw.Draw(body)
limb(d, [(2.6, 5.4)], 0.98)                                            # head
limb(d, [(2.7, 6.2), (2.75, 7.0)], 0.5)                                # neck
limb(d, [(1.55, 7.5), (4.0, 7.5)], 0.72)                               # shoulders
limb(d, [(2.2, 7.8), (2.35, 11.2)], 0.98); limb(d, [(3.4, 7.8), (3.3, 11.2)], 0.98)
limb(d, [(1.35, 7.3), (0.35, 5.2), (1.05, 2.6)], 0.42)                 # arm to the phone
for tip in ((0.72, 1.5), (0.98, 1.3), (1.24, 1.36), (1.5, 1.62)):      # fingers
    limb(d, [(1.1, 2.4), tip], 0.13)
limb(d, [(4.15, 7.4), (5.9, 6.3), (6.4, 8.2)], 0.42)
limb(d, [(2.2, 11.3), (1.2, 15.8)], 0.62); limb(d, [(3.4, 11.3), (4.9, 15.8)], 0.62)
# (figure drawn above, outline below)
s = blur((np.asarray(body) / 255).astype(np.float32), 0.05 * Q)
dist = edt(s > 0.5) - edt(s <= 0.5)
line = np.clip(1.5 - np.abs(dist) / (0.075 * Q), 0, 1)

words = Image.new("L", (W, H), 0)
d = ImageDraw.Draw(words)
for text, x, y, size, turn in (("NO PAYMENTS", 3.55, -1.95, 0.50, 3), ("NO DEADLINE", 1.35, 1.05, 0.62, -3)):
    f = ImageFont.truetype(BOLD, int(size * Q))
    w = int(f.getlength(text)) + 40
    t = Image.new("L", (w, int(size * Q * 1.4)), 0)
    ImageDraw.Draw(t).text((20, 10), text, 255, font=f)
    t = t.rotate(turn, expand=True, resample=Image.BICUBIC)
    words.paste(t, (int(px(x) - t.width / 2), int(py(y) - t.height / 2)), t)
line = np.maximum(line, blur(np.asarray(words, np.float32) / 255, 1.2))
grain, worn = noise(H, W, 3.4, 1), noise(H, W, 42, 2)
dust = blur(line, 0.07 * Q) * 0.34
chalk = np.clip(line * np.clip((grain * 0.7 + worn * 0.5 - 0.30) * 3.0, 0, 1) + dust * np.clip(grain * 2.2 - 0.6, 0, 1), 0, 1)
save("chalk", chalk)

paint = np.zeros((H, W), np.float32)
for x0 in (-4.9, -3.9):
    paint[:, int(px(x0)):int(px(x0 + 0.62))] = 1
paint = blur(paint, 2) * np.clip((noise(H, W, 70, 3) * 0.55 + noise(H, W, 6, 4) * 0.6 - 0.40) * 7, 0, 1)
save("paint", paint)

# ---- tape ----
f = ImageFont.truetype(BLACK, 205)
gap = int(f.getlength("NOBODY SAID THIS")) + 150
t = Image.new("RGB", (gap * 3, 300), (255, 192, 0))                    # whole phrases only, so the tape repeats cleanly
d = ImageDraw.Draw(t)
for y in (0, 284):
    d.rectangle([0, y, gap * 3, y + 16], fill=(12, 12, 12))
for i in range(3):
    d.text((75 + i * gap, 150), "NOBODY SAID THIS", (12, 12, 12), font=f, anchor="lm")
t.save(f"{OUT}/tape.png")

# ---- phone, dark mode ----
def screen(name, lines, bubble, note):
    w, h = 1080, 2280
    im = Image.new("RGB", (w, h), (5, 6, 9))
    d = ImageDraw.Draw(im)
    d.text((92, 58), "23:14", (240, 240, 244), font=ImageFont.truetype(SEMI, 58))
    d.rounded_rectangle([890, 72, 980, 116], 12, outline=(200, 200, 206), width=5); d.rectangle([900, 82, 922, 106], fill=(235, 60, 50))
    d.ellipse([w / 2 - 26, 62, w / 2 + 26, 114], fill=(0, 0, 0))
    d.rectangle([0, 180, w, 380], fill=(17, 19, 25))
    d.ellipse([70, 215, 200, 345], fill=(74, 80, 94)); d.text((135, 278), "C", (230, 232, 238), font=ImageFont.truetype(SEMI, 74), anchor="mm")
    d.text((236, 214), "Client", (245, 246, 250), font=ImageFont.truetype(SEMI, 68)); d.text((238, 300), "last seen 23:14", (150, 156, 170), font=ImageFont.truetype(SANS, 44))
    f = ImageFont.truetype(SEMI, 132)
    d.rounded_rectangle([54, 520, 900, 520 + 165 * 4 + 120], 78, fill=bubble)
    for i, l in enumerate(lines):
        d.text((122, 560 + i * 165), l, (255, 255, 255), font=f)
    d.text((78, 1330), note, (150, 156, 170), font=ImageFont.truetype(SANS, 52))
    d.rounded_rectangle([54, 2070, 1026, 2200], 65, fill=(24, 27, 35)); d.text((120, 2098), "Message", (128, 134, 148), font=ImageFont.truetype(SANS, 58))
    im.save(f"{OUT}/{name}.png")


screen("screen", ["I need a", "website or", "online", "store."], (0, 86, 255), "Delivered")
screen("screen_done", ["That’s", "everything.", "Please", "start."], (0, 86, 255), "Delivered")

# ---- finger smudges and hairline scratches for the glass and plastic ----
n = 2048
ridge = np.clip(noise(n, n, 38, 21) * 2.4 - 0.7, 0, 1)
smudge = np.clip(noise(n, n, 260, 11) * 1.6 - 0.62, 0, 1) * 0.35
rng = np.random.default_rng(5)
yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
for _ in range(9):
    cx, cy, a, r = rng.uniform(150, n - 150), rng.uniform(150, n - 150), rng.uniform(0, 3.14), rng.uniform(70, 110)
    u, v = (xx - cx) * math.cos(a) + (yy - cy) * math.sin(a), -(xx - cx) * math.sin(a) + (yy - cy) * math.cos(a)
    e = np.sqrt((u / r) ** 2 + (v / (r * 1.45)) ** 2)
    smudge = np.maximum(smudge, np.clip(1.15 - e, 0, 1) ** 0.6 * (0.5 + 0.5 * np.sin(e * r * 0.5 + 2.2 * np.sin(u / 31 + cx) + 1.4 * np.sin(v / 19))) * 0.3 * ridge)
save("smudge", blur(smudge, 1))
scr = Image.new("L", (n, n), 0)
d = ImageDraw.Draw(scr)
for _ in range(420):
    x, y, a, l = rng.uniform(0, n), rng.uniform(0, n), rng.normal(0.4, 0.8), rng.exponential(110)
    d.line([x, y, x + l * math.cos(a), y + l * math.sin(a)], int(rng.uniform(50, 230)), int(rng.choice([1, 1, 1, 2, 3])))
save("scratch", np.asarray(scr, np.float32) / 255)
# ---- marker faces: number, measuring scale, wear ----
def face(name, number, plain):
    w, h = 1024, 1240
    base = np.ones((h, w, 3), np.float32) * (np.array([238, 238, 232]) if plain else np.array([255, 186, 0]))
    im = Image.fromarray(base.astype(np.uint8))
    d = ImageDraw.Draw(im)
    if plain:                                                          # unclear points: hazard stripes round the edge
        for x in range(-h, w + h, 150):
            d.polygon([(x, 0), (x + 75, 0), (x + 75 - h, h), (x - h, h)], fill=(26, 26, 28))
        d.rounded_rectangle([88, 88, w - 88, h - 250], 26, fill=(240, 240, 234))
        d.rectangle([0, h - 210, w, h], fill=(240, 240, 234))
    ink = (14, 14, 15)
    if number:
        f = ImageFont.truetype(BLACK, 960 if len(str(number)) == 1 else 800)
        d.text((w / 2, 500), str(number), ink, font=f, anchor="mm")
    for i in range(41):                                                # centimetre scale along the foot
        x = 60 + i * (w - 120) / 40
        d.line([x, h - 34, x, h - (120 if i % 10 == 0 else 92 if i % 5 == 0 else 72)], ink, 5)
    for i in range(0, 40, 10):
        if (i // 10) % 2 == 0:
            d.rectangle([60 + i * (w - 120) / 40, h - 30, 60 + (i + 10) * (w - 120) / 40, h - 12], fill=ink)
    a = np.asarray(im, np.float32) / 255
    seed = 100 + (number or 0) + (500 if plain else 0)
    grime = np.clip(noise(h, w, 210, seed) * 1.5 - 0.62, 0, 1) * 0.35 + np.clip(np.linspace(-1.6, 1, h), 0, 1)[:, None] ** 2 * 0.5 * noise(h, w, 60, seed + 1)
    scuff = np.asarray(Image.open(f"{OUT}/scratch.png").rotate(37 * (number or 1)).crop((400, 300, 400 + w, 300 + h)), np.float32) / 255 * np.clip(noise(h, w, 160, seed + 2) * 2 - 0.7, 0, 1)
    chips = np.clip(noise(h, w, 9, seed + 3) * 6 - 4.55, 0, 1) * np.clip(noise(h, w, 120, seed + 4) * 3 - 1.4, 0, 1)
    dark = a.mean(2, keepdims=True) < 0.2
    a = np.where(dark, a + chips[..., None] * 0.5, a)
    a = a * (1 - grime[..., None] * np.array([0.62, 0.66, 0.75])) + scuff[..., None] * 0.16
    save_rgb(name, a)


def save_rgb(name, a):
    Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(f"{OUT}/{name}.jpg", quality=93)


for i in range(0, 25):
    face(f"face_{i}", i, False)
    face(f"stripe_{i}", i, True)
# ---- wear for the painted headlines on the site, taken from the height of the scanned road ----
from scipy.ndimage import zoom as _zoom

Image.MAX_IMAGE_PIXELS = None
road = np.asarray(Image.open(f"{OUT}/asphalt_02/disp.png").convert("RGBA"))[..., 0].astype(np.float32)[600:2648, 900:2948]
road -= blur(road, 60)
road = np.asarray(Image.fromarray(road).resize((640, 640), Image.LANCZOS))
low, high = np.percentile(road, [9, 38])
rng = np.random.default_rng(7)


def tile(size, octaves=4):
    out, total, amp = 0, 0, 1.0
    for k in range(octaves):
        n = max(int(640 / (size / 2**k)), 2)
        g = np.pad(rng.random((n, n)).astype(np.float32), ((0, 1), (0, 1)), mode="wrap")
        out, total, amp = out + amp * _zoom(g, 641 / (n + 1), order=1)[:640, :640], total + amp, amp * 0.55
    return out / total


catch = np.clip((road - low) / (high - low), 0, 1)                      # paint stays on the tops of the stones
patch = np.clip((tile(190) * 0.7 + tile(17) * 0.3 - 0.34) * 5, 0, 1)    # and wears off in patches
wear = np.clip(catch * (0.55 + 0.45 * patch) + 0.35 * patch * catch**0.4, 0, 1)
Image.fromarray(np.dstack([np.full((640, 640, 3), 255, np.uint8), (np.clip(wear * 1.2, 0, 1) * 255).astype(np.uint8)])).save("../public/film/worn.webp" if os.path.isdir("../public/film") else f"{OUT}/worn.webp", quality=62, method=6)
print("textures done")
