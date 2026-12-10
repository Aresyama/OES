#!/usr/bin/env python3
"""Derives OES web and installation assets from the supplied master artwork.

Usage: python3 -I scripts/derive-oes-brand-assets.py
Input:  branding/oes/source/oes-logo-california-master.png (never modified)
Output: branding/oes/logos/*, branding/oes/icons/*
Only crops, pads with the artwork's own background color and downsizes
(Lanczos); nothing is redrawn or upscaled. See docs/BRANDING.md.
"""
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'branding/oes/source/oes-logo-california-master.png'
LOGOS = ROOT / 'branding/oes/logos'
ICONS = ROOT / 'branding/oes/icons'

master = Image.open(SRC).convert('RGB')
pixels = np.asarray(master).astype(int)
background = tuple(int(v) for v in np.median(pixels[:100, :100].reshape(-1, 3), axis=0))
ink = np.abs(pixels - background).sum(axis=2) > 60

def bbox(mask):
    rows, cols = np.where(mask.any(axis=1))[0], np.where(mask.any(axis=0))[0]
    return cols.min(), rows.min(), cols.max() + 1, rows.max() + 1

# The symbol (sun, mountains, waves) is everything above the first wide empty band under it.
profile = ink.sum(axis=1)
top = bbox(ink)[1]
gap = next(y for y in range(top, master.height) if profile[y:y + 40].sum() == 0)
symbol_box = bbox(ink[:gap])
symbol = master.crop(symbol_box)

def fit(image, canvas, fraction):
    """Places image (downscaled only) centered on a square canvas, using `fraction` of its width."""
    width = round(canvas * fraction)
    height = round(image.height * width / image.width)
    if width > image.width:
        raise SystemExit('refusing to upscale')
    out = Image.new('RGB', (canvas, canvas), background)
    out.paste(image.resize((width, height), Image.LANCZOS), ((canvas - width) // 2, (canvas - height) // 2))
    return out

def save_png(image, path):
    image.save(path, optimize=True)

LOGOS.mkdir(parents=True, exist_ok=True)
ICONS.mkdir(parents=True, exist_ok=True)
# Full logo: the whole artwork with its own margins, proportions unchanged.
full = master.resize((1200, 1200), Image.LANCZOS)
save_png(full, LOGOS / 'oes-logo-full-1200.png')
full.save(LOGOS / 'oes-logo-full-1200.webp', quality=90, method=6)
# Compact landscape symbol with a small margin of the artwork's background.
margin = round(symbol.width * 0.04)
padded = Image.new('RGB', (symbol.width + 2 * margin, symbol.height + 2 * margin), background)
padded.paste(symbol, (margin, margin))
save_png(padded, LOGOS / 'oes-symbol.png')
save_png(padded.resize((640, round(padded.height * 640 / padded.width)), Image.LANCZOS), LOGOS / 'oes-symbol-640.png')

# Icons: symbol only (the wordmark is illegible at icon sizes).
save_png(fit(symbol, 192, 0.84), ICONS / 'icon-192.png')
save_png(fit(symbol, 512, 0.84), ICONS / 'icon-512.png')
# Maskable: the symbol stays inside the central safe circle (diameter 80%).
save_png(fit(symbol, 512, 0.62), ICONS / 'icon-maskable-512.png')
save_png(fit(symbol, 180, 0.80), ICONS / 'apple-touch-icon.png')
save_png(fit(symbol, 32, 0.94), ICONS / 'favicon-32.png')
fit(symbol, 48, 0.94).save(ICONS / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
print('background', '#%02x%02x%02x' % background, 'symbol box', symbol_box)
