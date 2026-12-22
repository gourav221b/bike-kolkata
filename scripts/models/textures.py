"""Packs the people's and animals' textures, with skin tones and clothes that suit Kolkata.
Usage: python3 -I scripts/models/textures.py <Microsoft-Rocketbox folder> <folder of glTF vehicles>"""
import sys, glob, os, numpy as np
from PIL import Image
rb, gl = sys.argv[1:3]; out = 'public/models/'
# How brown each person's skin becomes, and an optional dye for their clothes.
LOOK = {'Male_Adult_02': (.62, None), 'Male_Adult_03': (.7, None), 'Male_Adult_08': (.58, None), 'Male_Adult_10': (.55, None), 'Male_Adult_13': (.66, None), 'Male_Adult_14': (.6, None), 'Male_Adult_15': (.82, None), 'Male_Adult_20': (.64, None),
        'Female_Adult_03': (.68, None), 'Female_Adult_05': (.66, None), 'Female_Adult_06': (.7, (176, 60, 88)), 'Female_Adult_09': (.6, None), 'Female_Adult_10': (.74, None), 'Female_Adult_14': (.64, None)}
def brown(im, k):
    a = np.asarray(im.convert('RGB')).astype(np.float32); y = Image.fromarray(a.astype(np.uint8)).convert('YCbCr'); c = np.asarray(y).astype(np.float32)
    m = np.exp(-((c[..., 1] - 108) / 13) ** 2 - ((c[..., 2] - 151) / 11) ** 2) * np.clip((c[..., 0] - 50) / 45, 0, 1); m = np.clip(m * 1.5, 0, 1)[..., None]
    t = np.array([k, k * .84, k * .70], np.float32) * 1.03; return Image.fromarray(np.clip(a * (1 - m) + a * t * m, 0, 255).astype(np.uint8))
for who, (k, dye) in LOOK.items():
    d = f'{rb}/Assets/Avatars/Adults/{who}/Textures/'; f = {n: glob.glob(d + f'*_{n}_color.tga') for n in ('body', 'head', 'opacity')}
    W = Image.new('RGBA', (1536, 1024), (60, 45, 38, 255)); body = Image.open(f['body'][0]).convert('RGB').resize((1024, 1024), Image.LANCZOS)
    if dye:
        a = np.asarray(body).astype(np.float32); hsv = np.asarray(body.convert('HSV')).astype(np.float32); m = (np.clip((hsv[..., 1] - 40) / 40, 0, 1) * np.clip((hsv[..., 0] - 19) / 5, 0, 1))[..., None]; g = a.mean(2, keepdims=True) / 118; body = Image.fromarray(np.clip(a * (1 - m) + np.array(dye) * g * m, 0, 255).astype(np.uint8))
    W.paste(brown(body, k), (0, 0)); W.paste(brown(Image.open(f['head'][0]).resize((512, 512), Image.LANCZOS), k), (1024, 0))
    if f['opacity']: o = Image.open(f['opacity'][0]).convert('RGBA').resize((512, 512), Image.LANCZOS); a = np.asarray(o).copy(); a[..., :3] = (a[..., :3] * .7).astype(np.uint8); W.paste(Image.fromarray(a), (1024, 512))
    W.save(out + who.lower() + '.webp', quality=80, method=5)
for n, w in (('Goat_Brown_01', 'goat'), ('Dog_GermanShepard_01', 'dog'), ('Goat_White_01', 'goat2')):
    Image.open(glob.glob(f'{rb}/Assets/Animals/{n}/Textures/*color.tga')[0]).convert('RGB').resize((512, 512), Image.LANCZOS).save(out + w + '.webp', quality=80)
# Kolkata's autos are green below the hood, not yellow.
au = Image.open(glob.glob(f'{gl}/auto_rickshaw/textures/*')[0]).convert('RGB').resize((1024, 1024), Image.LANCZOS); h = np.asarray(au.convert('HSV')).astype(np.float32); a = np.asarray(au).astype(np.float32)
m = (np.clip((h[..., 1] - 110) / 50, 0, 1) * np.exp(-((h[..., 0] - 27) / 13) ** 4))[..., None]; g = np.array([.12, .62, .32]) * a.max(2, keepdims=True); Image.fromarray(np.clip(a * (1 - m) + g * m, 0, 255).astype(np.uint8)).save(out + 'auto.webp', quality=82)
