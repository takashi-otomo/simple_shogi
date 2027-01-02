"""Nano Banana が描いた顔の絵（1024 四方）を、元絵の位置に貼り戻して、mesh-avatar-studio の差分（variants/*.png）にする。
変えるのは、道具が用意したマスクの中（目・口）だけ。外は元絵のまま。位置のずれは、マスクの外の絵が最もよく重なる所を探して直す。
使い方: uv run --with numpy --with pillow --with opencv-python-headless to_variants.py <プロジェクトのフォルダー> <絵のあるフォルダー>"""
import sys
from pathlib import Path
import cv2, numpy as np
from PIL import Image
proj, art = Path(sys.argv[1]), Path(sys.argv[2])
BOX = (574, 164, 1086, 676)  # face.png に切り出した範囲（元絵の座標）
MAP = {'joy': ['eyes_smile', 'mouth_a'], 'angry': ['eyes_angry', 'mouth_angry'], 'sad': ['eyes_sad', 'mouth_sad'],
       'fun': ['eyes_fun', 'mouth_fun', 'mouth_a_half'], 'blink': ['eyes_closed', 'mouth_i'], 'half': ['eyes_half', 'mouth_o']}
src = np.array(Image.open(proj / 'source.png').convert('RGBA')); x0, y0, x1, y1 = BOX; size = x1 - x0
def editable(kind):  # マスクの透明な所 = 変えてよい所
    m = np.array(Image.open(proj / 'variant-requests' / f'{kind}_closed/mask.png' if kind == 'eyes' else proj / 'variant-requests' / 'mouth_a/mask.png').convert('RGBA'))
    return m[..., 3] == 0
ED = {'eyes': editable('eyes'), 'mouth': editable('mouth')}
both = (ED['eyes'] | ED['mouth'])[y0:y1, x0:x1]
keep = cv2.erode((~both).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0  # ずれを測るのに使う所（マスクの外）
crop = src[y0:y1, x0:x1].astype(np.float32); al = crop[..., 3:] / 255   # face.png と同じく、白の上に重ねてから比べる
ref = cv2.cvtColor((crop[..., :3] * al + 255 * (1 - al)).astype(np.uint8), cv2.COLOR_RGB2GRAY).astype(np.float32)
(proj / 'variants').mkdir(exist_ok=True)
for name, outs in MAP.items():
    f = next((p for p in (art / f'{name}.png', art / f'{name}.jpg') if p.exists()), None)
    if not f: print(f'{name}: 絵がない。飛ばす'); continue
    im = Image.open(f).convert('RGB'); w, h = im.size
    if abs(w / h - 1) > 0.02: print(f'{name}: 縦横比が違う（{w}×{h}）。飛ばす'); continue
    g = np.array(im.resize((size, size), Image.LANCZOS)); gray = cv2.cvtColor(g, cv2.COLOR_RGB2GRAY).astype(np.float32)
    best = (1e9, 0, 0)
    for dy in range(-10, 11):
        for dx in range(-10, 11):
            sh = np.roll(np.roll(gray, dy, 0), dx, 1); ok = keep.copy(); ok[:12] = ok[-12:] = False; ok[:, :12] = ok[:, -12:] = False
            e = float(np.abs(sh - ref)[ok].mean())
            if e < best[0]: best = (e, dx, dy)
    e, dx, dy = best; g = np.roll(np.roll(g, dy, 0), dx, 1)
    full = src.copy(); patch = full[y0:y1, x0:x1]
    for out in outs:
        kind = out.split('_')[0]; res = src.copy(); m = ED[kind][y0:y1, x0:x1]
        res[y0:y1, x0:x1, :3][m] = g[m]
        Image.fromarray(res).save(proj / 'variants' / f'{out}.png')
    print(f'{name}: {w}×{h}、ずれ ({dx}, {dy})、マスクの外の差の平均 {e:.1f} → {", ".join(outs)}')
