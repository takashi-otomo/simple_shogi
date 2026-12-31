"""イトハの 6 枚の絵から、動かすための部品を作る（描き足しはしない）。numpy と Pillow が要る。
使い方: python3 parts.py <design/characters/itoha> <書き出し先>"""
import sys, json
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
CELL = 512
# 姿ごとの、鼻の上端 (x, y) と、左右の目の上端の中央。絵を測った値
POSE = {
    'talk':  dict(file='guide-faces', at=0, nose=(257, 305), eyes=((210, 257), (302, 257))),
    'point': dict(file='guide-faces', at=1, nose=(258, 305), eyes=((211, 257), (302, 257))),
    'think': dict(file='guide-faces', at=2, nose=(258, 308), eyes=((211, 259), (303, 257))),
    'cheer': dict(file='guide-faces', at=3, nose=(257, 307), eyes=((210, 259), (302, 259))),
    'joy':   dict(file='emotions', at=0, nose=(257, 308), eyes=((212, 262), (302, 262))),
    'show':  dict(file='emotions', at=3, nose=(258, 315), eyes=((211, 262), (303, 262))),
}
MOUTH_TOP = 18  # 鼻の上端から、口の部品の上端まで

def cell(file, at):
    im = Image.open(SRC / f'{file}.webp').convert('RGBA')
    x, y = at % 2 * CELL, at // 2 * CELL
    return np.array(im.crop((x, y, x + CELL, y + CELL))).astype(float)

def blur(mask, r):
    return np.array(Image.fromarray((mask * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))) / 255

def grow(mask, n):
    return np.array(Image.fromarray((mask * 255).astype('uint8')).filter(ImageFilter.MaxFilter(2 * n + 1))) > 0

def region(mask, seed):
    """seed を含む、つながった範囲"""
    out = np.zeros_like(mask); stack = [seed]
    while stack:
        y, x = stack.pop()
        if not (0 <= y < CELL and 0 <= x < CELL) or out[y, x] or not mask[y, x]: continue
        out[y, x] = True
        stack += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
    return out

yy, xx = np.mgrid[0:CELL, 0:CELL]
save = lambda a, name: Image.fromarray(np.clip(a, 0, 255).astype('uint8')).save(OUT / f'{name}.webp', quality=88, alpha_quality=95, method=6)
raw = {k: cell(p['file'], p['at']) for k, p in POSE.items()}
skin = {k: np.median(raw[k][322:334, 196:216, :3].reshape(-1, 3), 0) for k in POSE}
meta = dict(cell=CELL, mouthTop=MOUTH_TOP, poses={}, mouths={}, eye={})

# 1) 体: 目・鼻・口を、顔の色で消す
for k, p in POSE.items():
    a = raw[k].copy()
    m = np.zeros((CELL, CELL), bool)
    for ex, ey in p['eyes']:
        m |= ((xx - ex) / 33) ** 2 + ((yy - ey - 27) / 32) ** 2 < 1
    nx, ny = p['nose']
    bottom = ny + (38 if k == 'think' else 62)
    m |= (abs(xx - nx) < 34) & (yy > ny - 5) & (yy < min(bottom, 370))
    # まゆ・髪・あごの線にかかった所は、残す（顔の色から続く範囲だけを消す）
    soft = blur(m, 1.0)[..., None]
    a[..., :3] = a[..., :3] * (1 - soft) + skin[k] * soft
    save(a, k)
    meta['poses'][k] = dict(nose=[nx, ny], eyes=[list(e) for e in p['eyes']], skin=[int(v) for v in skin[k]])

def keyed(k, x0, y0, x1, y1):
    """顔の色と違うところだけを残す"""
    a = raw[k][y0:y1, x0:x1].copy()
    d = np.abs(a[..., :3] - skin[k]).sum(2)
    a[..., 3] = np.clip((d - 22) / 60, 0, 1) * 255
    return a

# 2) 口（音ごとの形）と鼻
def mouth(name, k, half, height):
    nx, ny = POSE[k]['nose']; top = ny + MOUTH_TOP
    save(keyed(k, nx - half, top, nx + half, top + height), f'mouth-{name}')
    meta['mouths'][name] = dict(w=half * 2, h=height)
mouth('close', 'point', 32, 22)
mouth('small', 'talk', 20, 36)
mouth('wide', 'show', 26, 28)
mouth('big', 'cheer', 32, 44)
mouth('flat', 'think', 20, 18)
nx, ny = POSE['show']['nose']
save(keyed('show', nx - 14, ny - 4, nx + 14, ny + MOUTH_TOP + 1), 'nose')
meta['nose'] = dict(w=28, h=MOUTH_TOP + 5, dy=-4)

# 3) 目: 輪郭と黒目を分ける
s = raw['show']; ex, ey = POSE['show']['eyes'][0]
box = (ex - 32, ey - 4, ex + 32, ey + 58)
dark = s[..., :3].sum(2) < 400
pupil = region(dark, (ey + 35, ex)); ring = region(dark, tuple(np.argwhere(dark[ey - 4:ey + 8, ex:ex + 1])[0][:1] + ey - 4) + (ex,))
print('黒目', pupil.sum(), '輪郭', ring.sum(), '重なり', (pupil & ring).sum())
ys, xs = np.nonzero(pupil)
pcx, pcy, prx, pry = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2, (xs.max() - xs.min()) / 2 + 1, (ys.max() - ys.min()) / 2 + 1
a = s.copy(); edge = ((xx - pcx) / prx) ** 2 + ((yy - pcy) / pry) ** 2
a[..., 3] = np.clip((1.0 - edge) * 14 + .5, 0, 1) * 255
rim = (edge > .86); a[rim, :3] = np.median(s[pupil][:, :3], 0)
px0, py0, px1, py1 = int(pcx - prx - 2), int(pcy - pry - 2), int(pcx + prx + 3), int(pcy + pry + 3)
save(a[py0:py1, px0:px1], 'pupil')
a = s.copy(); lum = s[..., :3].sum(2)
a[..., 3] = np.where(grow(ring, 1) & ~grow(pupil, 1) | ring, np.clip((715 - lum) / 330, 0, 1), 0) * 255
a[a[..., 3] > 0, :3] = np.median(s[ring][:, :3], 0)
save(a[box[1]:box[3], box[0]:box[2]], 'ring')
meta['eye'] = dict(ring=dict(dx=-32, dy=-4, w=64, h=62), pupil=dict(dx=px0 - ex, dy=py0 - ey, w=px1 - px0, h=py1 - py0),
                   ink=[int(v) for v in np.median(s[ring][:, :3], 0)])
j = POSE['joy']['eyes']
save(keyed('joy', j[0][0] - 32, 274, j[0][0] + 32, 306), 'happy')
meta['eye']['happy'] = dict(dx=-32, dy=12, w=64, h=32)
(OUT / 'parts.json').write_text(json.dumps(meta))
print({f.name: f.stat().st_size for f in sorted(OUT.iterdir())}, '合計', sum(f.stat().st_size for f in OUT.iterdir()))
