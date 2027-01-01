"""立ち絵（緑の背景）から、ふちを取り直した透明な絵（parts/base.webp）を作り直す。

前の抜き方（tools/key.py）は、緑が 4 割ほど混ざったふちの画素をすべて消し、それより薄い混ざりは、くすんだ黄緑で残していた。
ここでは、縁から 2 画素の帯で、緑の量を g −（r と b の平均）から求め直し、混ざった緑を引いて、輪郭の線の色と濃さに戻す。
中身（前の絵で不透明だった所のうち、縁の帯の外。苺の葉など、緑がかった物も含む）は、前の絵のまま残す。

使い方（numpy と OpenCV が要る）:
  uv run --with numpy --with pillow --with opencv-python-headless python -I tools/rekey_base.py <元の絵（緑の背景）> <parts/base.webp>
前の絵は、同じフォルダーに base.before-rekey.webp として 1 回だけ残す。"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

src, out = Path(sys.argv[1]), Path(sys.argv[2])
keep = out.with_name('base.before-rekey.webp')
if not keep.exists(): keep.write_bytes(out.read_bytes())
old = np.array(Image.open(keep).convert('RGBA')); im = np.array(Image.open(src).convert('RGB'))
assert old.shape[:2] == im.shape[:2], '大きさが違う'

f = im.astype(np.float32); r, g, b = f[..., 0], f[..., 1], f[..., 2]
rough = np.clip((232 - (g - np.maximum(r, b))) / 224, 0, 1)
band = cv2.dilate((rough < 0.995).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))) > 0   # 緑が少しでも混ざった所と、そこから 2 画素の帯（髪のすき間に残る緑も引く。絵の中に、緑の物は描かない決まり）
green = np.clip((g - (r + b) / 2 - 4) / 232, 0, 1)                                                              # 緑の量。縁の帯では g −（r と b の平均）で測る
a = np.where(band, 1 - green, 1.0).astype(np.float32); a[rough < 0.06] = 0; a[a < 0.06] = 0; a[a > 0.97] = 1
o = np.clip((f - (1 - a[..., None]) * np.array([2, 249, 3], np.float32)) / np.maximum(a[..., None], 0.06), 0, 255)
near = cv2.dilate((rough < 0.5).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))) > 0   # 背景（緑が半分より多い所）の、すぐそば
inside = (old[..., 3] >= 250) & ~near                             # 前の絵で不透明だった所のうち、背景のすぐそばでない所は、そのまま（苺の葉の緑を守る）
a[inside] = 1; o[inside] = old[..., :3][inside]
firm = a >= 0.6
dist, lab = cv2.distanceTransformWithLabels((~firm).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
lut = np.zeros((int(lab.max()) + 1, 3), np.float32); lut[lab[firm]] = o[firm]
thin = (a > 0) & ~firm & (dist <= 3); o[thin] = lut[lab[thin]]
new = np.dstack([o, a * 255]).round().astype(np.uint8)
def bleed(a, reach=6):
    """透明な所の色を、いちばん近い絵の色で埋める（濃さは、透明のまま）。
    WebP の圧縮は、色を 2×2 画素ごと・16 画素のかたまりごとにまとめるので、透明な所が黒いと、縁の色が黒と混ざって、縁にくすんだ点線の枠ができる"""
    if a.ndim != 3 or a.shape[2] != 4: return a
    on = a[..., 3] > 24                       # 色を取るのは、はっきり見える画素から（ごく薄い画素は、色が黒に寄っていることがある）
    if on.all() or not on.any(): return a
    dist, lab = cv2.distanceTransformWithLabels((~on).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    lut = np.zeros((int(lab.max()) + 1, 3), np.uint8); lut[lab[on]] = a[..., :3][on]
    o = a.copy(); near = ~on & (dist <= reach); o[..., :3][near] = lut[lab[near]]
    return o
Image.fromarray(bleed(new)).save(out, quality=95, method=6)
was, now = old[..., 3], new[..., 3]
print(f'ふちの画素（半透明）: {int(((was > 0) & (was < 250)).sum())} → {int(((now > 0) & (now < 250)).sum())}、前は消えていて、今回残した画素: {int(((was == 0) & (now > 0)).sum())}')
