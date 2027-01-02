"""Turns the source photos into web assets.

    python tools/photos.py SOURCE_DIR        (needs pillow, numpy, scipy)

rose/oud/saffron/magnolia/bergamot: each loose piece is cut out and packed into a
3 x 3 sheet with soft transparent edges -> assets/raw/NAME.webp
wall-tall/wall-wide/silk/caustic/sand: resized page backgrounds -> assets/bg/NAME.webp
"""
import sys, os, glob
import numpy as np
from PIL import Image
from scipy import ndimage as nd
src, out = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
os.makedirs(out + '/raw', exist_ok=True); os.makedirs(out + '/bg', exist_ok=True)
CELL, PAD = 340, 30

def load(n): return Image.open(glob.glob(f'{src}/{n}.*')[0]).convert('RGB')

def cut(name, blue):
    a = np.asarray(load(name)).astype(float) / 255
    edge = np.concatenate([a[:4].reshape(-1, 3), a[-4:].reshape(-1, 3)])
    bg = np.median(edge, 0)
    if blue:                                   # blue card: key on how blue a pixel is
        key = a[..., 2] - a[..., 0]; kb = bg[2] - bg[0]
        alpha = np.clip(1 - (key - .1 * kb) / (.72 * kb), 0, 1)
    else:                                      # white card: key on distance from white
        d = np.abs(a - bg).max(-1); alpha = np.clip((d - .035) / .16, 0, 1)
    solid = nd.binary_fill_holes(alpha > .5) if not blue and name == 'rose' else alpha > .5
    alpha = np.maximum(alpha, nd.binary_erosion(solid, iterations=2) * 1.)
    rgb = np.clip((a - bg * (1 - alpha[..., None])) / np.maximum(alpha[..., None], .12), 0, 1)
    if blue: rgb[..., 2] = np.minimum(rgb[..., 2], np.maximum(rgb[..., 0], rgb[..., 1]) * 1.02)
    size = a.shape[0]
    lab, n = nd.label(nd.binary_dilation(alpha > .25, iterations=max(1, size // 160)))
    parts = []
    for i, s in enumerate(nd.find_objects(lab), 1):
        m = (lab[s] == i) * alpha[s]
        if m.sum() > size * size * .002: parts.append(np.dstack([rgb[s], m]))
    parts.sort(key=lambda p: -p[..., 3].sum())
    print(name, len(parts), 'pieces')
    big = max(max(p.shape[:2]) for p in parts)
    sheet = Image.new('RGBA', (CELL * 3,) * 2)
    for i in range(9):
        p = Image.fromarray((parts[i % len(parts)] * 255).astype('uint8'), 'RGBA')
        if i >= len(parts): p = p.transpose(Image.FLIP_LEFT_RIGHT)
        k = (CELL - PAD * 2) / max(big * .85, *p.size); p = p.resize([max(1, round(v * k)) for v in p.size], Image.LANCZOS)
        sheet.paste(p, (i % 3 * CELL + (CELL - p.width) // 2, i // 3 * CELL + (CELL - p.height) // 2))
    sheet.save(f'{out}/raw/{name}.webp', quality=86, alpha_quality=90, method=6)

def ground(name, w, depth=0):
    im = load(name); im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    a = np.asarray(im).astype(float)
    if depth:                                  # white with warm shadows, so a colour can be multiplied in
        g = a.mean(-1); d = np.clip(np.percentile(g, 98) - g, 0, None); d *= depth / np.median(d)
        d = 70 * np.tanh(d / 70); a = 255 - d[..., None] * np.array([.5, .8, 1.25])
    else: a = 255 - (255 - a) * .74            # let more light in
    Image.fromarray(np.clip(a, 0, 255).astype('uint8')).save(f'{out}/bg/{name}.webp', quality=80, method=6)

for n, b in [('rose', 0), ('oud', 0), ('saffron', 0), ('magnolia', 1), ('bergamot', 1)]: cut(n, b)
ground('wall-tall', 1200); ground('wall-wide', 2000); ground('sand', 1600)
ground('silk', 1600, 14); ground('caustic', 1600, 16)
