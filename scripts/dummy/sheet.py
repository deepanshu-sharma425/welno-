"""Contact sheet of poses, for checking by eye: python3 sheet.py out.png [names...]"""
import sys
import numpy as np
from PIL import Image, ImageDraw
from make import pair
from poses import POSES
names = sys.argv[2:] or list(POSES)
C, W = 5, 150
sheet = Image.new('RGB', (C * 2 * W, -(-len(names) // C) * (W + 14)), '#e9e9ec')
d = ImageDraw.Draw(sheet)
for i, n in enumerate(names):
    p, _, g = n.partition("|"); im = Image.fromarray(pair(p, W, 1, g))
    x, y = i % C * 2 * W, i // C * (W + 14)
    sheet.paste(im, (x, y + 14), im); d.text((x + 4, y + 1), n, fill='black')
sheet.save(sys.argv[1])
