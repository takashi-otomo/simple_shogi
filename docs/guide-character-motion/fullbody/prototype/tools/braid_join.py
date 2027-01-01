"""三つ編みのつけ根を、横髪（前髪のパーツ）とつなぐ。

三つ編みは、横髪と水平な線でまっすぐ切り分けてあり、別々のばねで揺れるので、動くと切り口が段になっていた。
ここでは、絵の側を直す（動きの側は、avatar.json の parts[].joint と、rig.js の「つなぎ目」）。
  1. 三つ編みの絵を、切り口から上へ 50px 延ばす。延ばす分は、横髪の絵の同じ場所の画素で、上の端は少しずつ透明にする。
     止まっているときは、下にある横髪とまったく同じ絵なので、見た目は変わらない。動いたときは、延ばした分が横髪と同じ動きをして、切り口を隠す
  2. 三つ編みの縁に残った肌色の切れ端（三つ編みを切り抜いたときに、まわりの肩や首の肌が付いてきたもの）を取る

使い方（numpy と OpenCV が要る）。tools/spread.py と tools/split.py のあと、tools/outfit.py の前に:
  uv run --with numpy --with pillow --with opencv-python-headless python -I tools/braid_join.py <avatar.json（広げた側）> <parts>
何度かけても、結果は同じ。"""
import json, sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

spec = json.loads(Path(sys.argv[1]).read_text()); parts = Path(sys.argv[2])
rgba = lambda f: np.array(Image.open(f).convert('RGBA'))
braid = rgba(parts / 'braid.webp'); front = rgba(parts / 'hairFront.webp'); H, W = braid.shape[:2]
ys, xs = np.mgrid[:H, :W]
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# ---- 2. 縁の肌色の切れ端 ----
r, g, b, a = [braid[..., i].astype(np.int16) for i in range(4)]
skin = (a > 0) & (r > 215) & (b > 165) & (g - b > 4) & (g - b < 34) & (r - g > 6) & (r - g < 52)      # 明るい桃色の肌。髪（黄色。g − b が大きい）と、リボン（桃色。g < b）は当たらない
depth = cv2.distanceTransform((a > 128).astype(np.uint8), cv2.DIST_L2, 5)
n, lab, stat, _ = cv2.connectedComponentsWithStats((skin & (depth <= 9)).astype(np.uint8), connectivity=8)
gone = np.zeros((H, W), bool)
for k in range(1, n):
    m = lab == k
    if depth[m].min() <= 1.5: gone |= m                                                               # 縁に触れているかたまりだけ（中のつやは残す）
keep = 1 - cv2.GaussianBlur(gone.astype(np.float32), (0, 0), 0.7)
braid[..., 3] = (braid[..., 3] * np.clip(keep * 2 - 1, 0, 1)).round().astype(np.uint8)
print(f'肌色の切れ端: {int(gone.sum())}px を取った')

# ---- 1. つけ根を上へ延ばす ----
for bone in [o for o in spec['bones'] if o['id'] in ('braidL', 'braidR')]:
    x0 = bone['pivot'][0]; col = (xs > x0 - 50) & (xs < x0 + 50); m = (braid[..., 3] > 128) & col
    rows = np.where(m.sum(axis=1) >= 8)[0]; top = int(rows.min())
    cx = np.where(m[top:top + 7].any(axis=0))[0]; xa, xb = int(cx.min()) - 8, int(cx.max()) + 8
    box = (ys >= top - 50) & (ys <= top + 10) & (xs >= xa) & (xs <= xb)
    w = smooth(top - 50, top - 26, ys) * box                                                           # 上の端は、少しずつ透明に
    sa = front[..., 3].astype(np.float32) / 255 * w; ba = braid[..., 3].astype(np.float32) / 255      # 横髪の画素を下に、いまの三つ編みを上に重ねる
    oa = ba + sa * (1 - ba); rgb = (braid[..., :3] * ba[..., None] + front[..., :3] * (sa * (1 - ba))[..., None]) / np.maximum(oa, 1e-6)[..., None]
    sel = box & (oa > 0); braid[..., :3][sel] = rgb[sel].round().astype(np.uint8); braid[..., 3][sel] = (oa[sel] * 255).round().astype(np.uint8)
    print(f"{bone['id']}: 切り口 y={top}、x={xa + 8}〜{xb - 8}。{top - 50}〜{top} を横髪の絵で延ばした（{int((sa > 0.02).sum())}px）。つなぎ目の範囲の目安: y = [{top - 24}, {top + 34}]")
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
Image.fromarray(bleed(braid)).save(parts / 'braid.webp', quality=95, method=6)
