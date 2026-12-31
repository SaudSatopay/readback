"""Finishes a rendered picture: real screenshots in the screens, real glare on the glass, and a lens glow.

    python screens.py <picture.jpg> <the same picture with the screens off> <folder with the screenshots> <result.png>

The render keeps the road, the light and the reflections. scene.py writes where the screens are next to each picture.
"""
import json
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter, gaussian_filter1d

picture, dark, folder, result = sys.argv[1:5]
UP = 2                                                  # work at twice the size, then shrink, for smooth edges
base = Image.open(picture).convert("RGB")
W, H = base.size
big = base.resize((W * UP, H * UP), Image.LANCZOS)
glass = Image.open(dark).convert("RGB").resize(big.size, Image.LANCZOS)      # only what the glass reflects
glass = glass.filter(ImageFilter.GaussianBlur(big.width / 460))              # soft, so no scratch crosses the words
light = lambda im: (np.asarray(im).astype(np.float32) / 255) ** 2.2


def warp(size, corners):
    """The eight numbers PIL needs to map the picture back onto the flat screenshot."""
    w, h = size
    rows, want = [], []
    for (X, Y), (x, y) in zip(corners, ((0, 0), (w, 0), (w, h), (0, h))):
        rows += [[X, Y, 1, 0, 0, 0, -x * X, -x * Y], [0, 0, 0, X, Y, 1, -y * X, -y * Y]]
        want += [x, y]
    return np.linalg.solve(np.array(rows, float), np.array(want, float))


for screen in json.load(open(picture + ".json")):
    shot = Image.open(f"{folder}/{screen['file']}").convert("RGB")
    tall = shot.height > shot.width
    corners = [(x * W * UP, y * H * UP) for x, y in screen["corners"]]
    # Shrink first, or fine text would sparkle.
    wide = max(abs(corners[1][0] - corners[0][0]), 1)
    if shot.width > wide * 1.3:
        shot = shot.resize((int(wide * 1.3), int(shot.height * wide * 1.3 / shot.width)), Image.LANCZOS)
    mask = Image.new("L", shot.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, shot.width - 1, shot.height - 1), radius=shot.width * (0.143 if tall else 0.017), fill=255)
    how = warp(shot.size, corners)
    flat = shot.transform(big.size, Image.PERSPECTIVE, how, Image.BICUBIC)
    where = mask.transform(big.size, Image.PERSPECTIVE, how, Image.BICUBIC)
    lit = 0.92 * light(flat) + (0.5 if tall else 0.9) * light(glass)                      # light adds up: the picture, plus the glare on top
    big.paste(Image.fromarray((np.clip(lit, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)), (0, 0), where)

# The lens: bright things bleed into the air around them, with a faint streak to the sides.
small = light(big.resize((W // 2, H // 2), Image.LANCZOS))
peak = small.max(2, keepdims=True)
bright = small * np.clip((peak - 0.42) / 0.5, 0, 1) ** 1.5
blur = lambda a, s: gaussian_filter(a, (s * W / 2560, s * W / 2560, 0))
bloom = 0.30 * blur(bright, 5) + 0.30 * blur(bright, 20) + 0.42 * blur(bright, 70)
hot = small * np.clip((small.min(2, keepdims=True) - 0.75) / 0.25, 0, 1)     # only the lamps, never the paper on a screen
hot[int(H * 0.30 / 2):] = 0
streak = gaussian_filter(gaussian_filter1d(hot, 150 * W / 2560, axis=1), (1.6, 0, 0)) * np.array([0.55, 0.75, 1.25], np.float32)
air = bloom + 1.6 * streak
air = np.dstack([np.asarray(Image.fromarray(air[..., c]).resize((W, H), Image.BICUBIC)) for c in range(3)])
done = light(big.resize((W, H), Image.LANCZOS))
done = 1 - (1 - np.clip(done, 0, 1)) * (1 - np.clip(air, 0, 1))
Image.fromarray((done ** (1 / 2.2) * 255).round().astype(np.uint8)).save(result)
print("saved", result)
