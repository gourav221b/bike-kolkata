"""Bundles single leaf sprays into full clumps. Usage: python3 -I scripts/models/leaves.py <ez-tree package folder>"""
import sys, random, numpy as np
from PIL import Image, ImageEnhance
s = sys.argv[1] + '/src/lib/assets/'; random.seed(4)
for src, out, n in (('ash', 'leaf-ash', 15), ('aspen', 'leaf-aspen', 13), ('pine', 'leaf-pine', 9)):
    im = Image.open(f'{s}leaves/{src}_color.png').convert('RGBA').resize((380, 380), Image.LANCZOS)
    if src == 'aspen':  # autumn yellow to the green of a peepal
        a = np.asarray(im).astype(np.float32); y = a[..., :3].mean(2, keepdims=True); im = Image.fromarray(np.dstack([np.clip(y * np.array([.62, .92, .34]), 0, 255), a[..., 3:]]).astype(np.uint8))
    W = Image.new('RGBA', (768, 768), (70, 96, 44, 0))
    for i in range(n):
        t = Image.new('RGBA', (768, 768), (0, 0, 0, 0)); t.paste(im, (194 + random.randint(-70, 70), 60 + random.randint(-10, 60))); t = t.rotate(i * 360 / n + random.randint(-14, 14), Image.BICUBIC)
        k = .62 + .5 * i / n; rgb = ImageEnhance.Brightness(t.convert('RGB')).enhance(k); rgb.putalpha(t.getchannel('A')); W = Image.alpha_composite(W, rgb)
    a = np.asarray(W.resize((512, 512), Image.LANCZOS)).copy(); m = a[..., 3] < 8; a[m, :3] = (62, 88, 40); Image.fromarray(a).save(f'public/models/{out}.webp', quality=84, exact=True)
Image.open(s + 'bark/willow_color_1k.jpg').convert('RGB').resize((512, 512), Image.LANCZOS).save('public/models/bark.webp', quality=80)
