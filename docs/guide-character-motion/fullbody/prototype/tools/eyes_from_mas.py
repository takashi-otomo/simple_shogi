"""mesh-avatar-studio が描き出したポーズ（review/）から、閉じた目・にっこりの目の絵を、自作の見本の大きさで作る。
使い方: uv run --with numpy --with pillow --with opencv-python-headless python -I eyes_from_mas.py <mesh-avatar-studio のプロジェクト> <パーツのフォルダー>

道具が埋めたまぶたの色は、周りの肌より少し明るく、そのまま貼ると四角く見える。そこで、
  1. 元絵の目の所を、目の周りの肌に当てはめた、なだらかな色の面で塗る
  2. 描き出した絵から「線だけ」を取り出す（絵 ÷ 線を消した絵。線のない所は 1 になる）
  3. 埋め直した肌に、線を掛け合わせる
とする。描き出した絵は、元絵の 1.2×1.1 倍の枠に、左 167px・上 250px の余白を付けて置かれている（rest.png と元絵を重ねて測った）"""
import json, sys
from pathlib import Path
import cv2, numpy as np
from PIL import Image
proj, parts = Path(sys.argv[1]), Path(sys.argv[2])
OFF = (167, 250)
src = np.asarray(Image.open(proj / 'source.png').convert('RGBA')); h, w = src.shape[:2]
rig = json.loads((proj / 'rig.draft.json').read_text())
mask = np.zeros((h, w), np.uint8)
for e in rig['eyes']: cv2.fillPoly(mask, [np.array(e['opening'], np.int32)], 255)
mask = cv2.dilate(mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (35, 35)))       # 目の開き + まつげの幅
# 肌の色: 目と目の間の肌を基準にし、目の周りの輪から「基準に近い色の所だけ」を拾って、なだらかな面（1 次式）を当てはめる。
# 周りから埋める方法（inpaint）は、髪と眉の色を引き込んで黄色くにじんだので、やめた
ea, eb = (np.mean(e['opening'], axis=0) for e in rig['eyes']); cx, cy = ((ea + eb) / 2).astype(int)
base = np.median(src[cy - 15:cy + 15, cx - 15:cx + 15, :3].reshape(-1, 3), axis=0)
ring = (cv2.dilate(mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (61, 61))) > 0) & (mask == 0) & (np.abs(src[..., :3].astype(np.float32) - base).max(axis=2) < 14)
ys, xs = np.nonzero(ring); A = np.column_stack([np.ones(len(xs)), xs, ys])
coef = np.linalg.lstsq(A, src[ys, xs, :3].astype(np.float32), rcond=None)[0]
gy, gx = np.mgrid[0:h, 0:w]; skin = (coef[0] + gx[..., None] * coef[1] + gy[..., None] * coef[2]).astype(np.float32)
soft = cv2.GaussianBlur(mask.astype(np.float32) / 255, (0, 0), 4)[..., None]
print('肌の基準', base.round(), '拾った点', len(xs))
bw, bh = Image.open(parts / 'base.webp').size
for pose, out in (('eyes-closed', 'closed'), ('smile', 'smile')):
    r = np.asarray(Image.open(proj / 'review' / f'{pose}.png').convert('RGB'))[OFF[1]:OFF[1] + h, OFF[0]:OFF[0] + w].astype(np.float32)
    flat = cv2.morphologyEx(r, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (33, 33)))   # 細い線を消した絵
    ink = np.clip((r + 1) / (cv2.GaussianBlur(flat, (0, 0), 3) + 1), 0, 1)
    rgb = src[..., :3] * (1 - soft) + np.clip(skin * ink, 0, 255) * soft
    im = Image.fromarray(np.dstack([rgb.astype(np.uint8), src[..., 3]])).resize((bw, bh), Image.LANCZOS)
    im.save(parts / f'{out}.webp', quality=92, method=6); print(out, im.size, (parts / f'{out}.webp').stat().st_size)
