"""Grades the renders like film (glow, vignette, grain) and saves small web versions.

    python art/develop.py <work folder>     reads final/, writes public/film/
"""
import glob
import os
import sys

from scipy.ndimage import gaussian_filter
import numpy as np
from PIL import Image, ImageFilter

WORK, OUT = sys.argv[1] + "/final/", "public/film/"
os.makedirs(OUT, exist_ok=True)


def film(im, glow=0.55, vignette=0.42, grain=0.012, centre=(0.55, 0.5)):
    x = np.asarray(im.convert("RGB"), np.float32) / 255
    h, w, _ = x.shape
    soft = np.asarray(im.convert("RGB").filter(ImageFilter.GaussianBlur(w / 74)), np.float32) / 255
    x = 1 - (1 - x) * (1 - np.clip(soft - 0.42, 0, 1) * glow)
    yy, xx = np.mgrid[0:h, 0:w]
    x *= (1 - vignette * np.clip(((xx / w - centre[0]) ** 2 + (yy / h - centre[1]) ** 2) * 1.5, 0, 1))[..., None]
    x += np.random.default_rng(1).normal(0, grain, (h, w, 1))
    return Image.fromarray((np.clip(x, 0, 1) * 255).astype(np.uint8))


def levels(im, gain, gamma=1.0, tint=(1, 1, 1)):
    a = np.asarray(im, np.float32) / 255
    rgb = np.clip(a[..., :3] * gain * np.array(tint), 0, 1) ** gamma
    return Image.fromarray((np.dstack([rgb, a[..., 3:]]) * 255).astype(np.uint8))


def have(name):
    return os.path.exists(WORK + name)


for f in sorted(glob.glob(WORK + "*.jpg")):
    name = os.path.basename(f)[:-4]
    if name.startswith("read") or name[0] in "yw" and name[1:].isdigit() or name in ("dawn", "ruler", "desk"):
        im = film(Image.open(f), centre=(0.5, 0.6) if name.startswith("read") else (0.55, 0.5), vignette=0.15 if name == "dawn" else 0.42)
        im.resize((1600, round(1600 * im.height / im.width)), Image.LANCZOS).save(f"{OUT}{name}.webp", quality=74, method=6)

if have("paper.png"):
    levels(Image.open(WORK + "paper.png"), 1.13, 0.92, (1.0, 0.992, 0.965)).resize((900, 1980), Image.LANCZOS).save(OUT + "paper.webp", quality=82, method=6)
if have("pad.png"):
    levels(Image.open(WORK + "pad.png"), 1.12, 1.0, (1.03, 0.98, 0.42)).resize((900, 1980), Image.LANCZOS).save(OUT + "pad.webp", quality=82, method=6)
if have("phone.png"):
    im = Image.open(WORK + "phone.png")
    im.resize((im.width // 2, im.height // 2), Image.LANCZOS).save(OUT + "phone.webp", quality=88, method=6)
if have("tag.png"):                                      # lying on its side, with the string on the left
    card, ring = Image.open(WORK + "tag.png"), Image.open(WORK + "eyelet.png")
    card.resize((card.width * 5 // 8, card.height * 5 // 8), Image.LANCZOS).rotate(90, expand=True).save(OUT + "tag-left.webp", quality=84, method=6)
    ring.rotate(90, expand=True).save(OUT + "eyelet-left.webp", quality=90, method=6)

for kind in "ms":                                        # small markers 1 to 16 on one sheet each
    if all(have(f"{kind}{n}.png") for n in range(1, 17)):
        first = Image.open(WORK + f"{kind}1.png")
        box = (24, 34, 196, 206)
        sheet = Image.new("RGBA", (4 * 132, 4 * 132))
        for n in range(1, 17):
            sheet.paste(Image.open(WORK + f"{kind}{n}.png").crop(box).resize((132, 132), Image.LANCZOS), (((n - 1) % 4) * 132, ((n - 1) // 4) * 132))
        levels(sheet, 1.14, 0.95, (1.06, 1.0, 0.62) if kind == "m" else (1, 1, 1)).save(f"{OUT}markers-{kind}.webp", quality=88, method=6)
for f in sorted(glob.glob(OUT + "*")):
    print(os.path.basename(f), Image.open(f).size if not f.endswith("mp4") else "", os.path.getsize(f) // 1024, "KB")

if os.path.exists(WORK + "../still.png") or have("../out/full.png"):   # the picture shown when someone shares the link
    from PIL import ImageDraw, ImageFont
    src = WORK + "../still.png" if os.path.exists(WORK + "../still.png") else WORK + "../out/full.png"
    im = film(Image.open(src)).resize((1200, 675), Image.LANCZOS).crop((0, 22, 1200, 652))
    shade = Image.linear_gradient("L").rotate(270).resize((760, 630))
    im.paste((5, 7, 12), (0, 0, 760, 630), shade.point(lambda v: int(v * 0.93)))
    d = ImageDraw.Draw(im)
    face = "C:/Users/USER/AppData/Local/Microsoft/Windows/Fonts/BarlowCondensed-Black.ttf"
    d.text((62, 178), "Readback", (255, 255, 255), font=ImageFont.truetype(face, 56))
    d.multiline_text((58, 240), "Nobody\nsaid it.", (255, 196, 0), font=ImageFont.truetype(face, 160), spacing=-18)
    im.save("app/opengraph-image.jpg", quality=86, optimize=True)

# Paper without its folds, as a tile that repeats without a seam, for reports of any length.
sheet = Image.open(OUT + "paper.webp").convert("RGB")
flat = np.asarray(sheet.crop((90, 70, 810, 610))).astype(np.float32)
light = np.dstack([gaussian_filter(flat[..., c], 60) for c in range(3)])
flat = np.clip((1 + (flat / light - 1) * 2.2) * np.array([243, 240, 230], np.float32), 0, 255).astype(np.uint8)
flat = np.concatenate([flat, flat[:, ::-1]], 1)
Image.fromarray(np.concatenate([flat, flat[::-1]], 0)).resize((960, 720), Image.LANCZOS).save(OUT + "sheet.webp", quality=90, method=6)
