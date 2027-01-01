"""描いた表情（顔の拡大 1024×1024、背景は白）を、元絵の位置に貼り戻して、見本の絵（parts/e_<名前>.webp）にする。
使い方: uv run --with numpy --with pillow --with opencv-python-headless python -I tools/expr_import.py <表情の絵のフォルダー> <avatar.json> <parts のフォルダー>
  フォルダーには、渡した face.png と、joy / angry / sad / fun / blink / half の .png を置く
  face.png は、元絵の CROP の範囲を 4 倍にしたもの。生成した絵は、少しずれたり、大きさが変わったりするので、
  目と口を除いた所で位置を合わせ直してから（ECC）、4 分の 1 に縮めて貼る
出すもの: parts/e_<名前>.webp（目と口の周りだけ。ほかは透明）と、確認用の <フォルダー>/check.jpg"""
import json, sys
from pathlib import Path
import cv2, numpy as np

CROP, K = (287, 82, 543, 338), 4          # 元絵の中の、顔の範囲と、拡大率
src, spec, out = Path(sys.argv[1]), json.loads(Path(sys.argv[2]).read_text()), Path(sys.argv[3])
W, H = 832, 1248
face = cv2.imread(str(src / 'face.png')); S = face.shape[0]
eyes, mouth = spec['face']['eyes'], spec['face']['painted']['mouth']['box']
to_big = lambda b, pad: [int((b[0] - CROP[0] - pad) * K), int((b[1] - CROP[1] - pad) * K), int((b[2] - CROP[0] + pad) * K), int((b[3] - CROP[1] + pad) * K)]
keep = np.full((S, S), 255, np.uint8)     # 位置合わせに使う所（目と口の外）
for b in eyes + [mouth]:
    x0, y0, x1, y1 = to_big(b, 6); keep[max(0, y0):y1, max(0, x0):x1] = 0
gray = lambda im: cv2.GaussianBlur(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY), (0, 0), 2).astype(np.float32)
rows, tiles = [], [cv2.resize(face, (384, 384), interpolation=cv2.INTER_AREA)]
for name in ('joy', 'angry', 'sad', 'fun', 'blink', 'half'):
    f = src / f'{name}.png'
    if not f.exists(): rows.append(f'{name}: 絵がない'); continue
    im = cv2.imread(str(f)); size0 = im.shape[:2]
    if im.shape[:2] != (S, S): im = cv2.resize(im, (S, S), interpolation=cv2.INTER_AREA if im.shape[0] > S else cv2.INTER_CUBIC)
    M = np.eye(2, 3, dtype=np.float32)
    try:
        _, M = cv2.findTransformECC(gray(face), gray(im), M, cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6), keep, 5)
        fit = cv2.warpAffine(im, M, (S, S), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
    except cv2.error as e:
        fit = im; rows.append(f'{name}: 位置合わせに失敗（そのまま使う）: {e.msg[:60]}')
    # 目と口の外が、どれだけ変わったか（0〜255 の差の平均。小さいほど、元の絵のまま）
    d = np.abs(fit.astype(np.int16) - face.astype(np.int16)).mean(axis=2)
    outside, inside = float(d[keep > 0].mean()), float(d[keep == 0].mean())
    scale = float(np.sqrt(abs(np.linalg.det(M[:, :2]))))
    rows.append(f'{name}: 元の大きさ {size0[1]}×{size0[0]}、ずれ ({M[0, 2] / K:+.1f}, {M[1, 2] / K:+.1f})px、大きさ {scale:.3f} 倍、目と口の外の差 {outside:.1f}、中の差 {inside:.1f}')
    small = cv2.resize(fit, (CROP[2] - CROP[0], CROP[3] - CROP[1]), interpolation=cv2.INTER_AREA)
    canvas = np.zeros((H, W, 4), np.uint8)
    for b in eyes + [mouth]:
        x0, y0, x1, y1 = [int(v) for v in b]
        canvas[y0:y1, x0:x1, :3] = small[y0 - CROP[1]:y1 - CROP[1], x0 - CROP[0]:x1 - CROP[0]]; canvas[y0:y1, x0:x1, 3] = 255
    cv2.imwrite(str(out / f'e_{name}.webp'), canvas, [cv2.IMWRITE_WEBP_QUALITY, 95])
    t = cv2.resize(fit, (384, 384), interpolation=cv2.INTER_AREA); cv2.putText(t, name, (8, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 0, 200), 2); tiles.append(t)
while len(tiles) % 4: tiles.append(np.full((384, 384, 3), 255, np.uint8))
cv2.imwrite(str(src / 'check.jpg'), np.vstack([np.hstack(tiles[i:i + 4]) for i in range(0, len(tiles), 4)]), [cv2.IMWRITE_JPEG_QUALITY, 88])
print('\n'.join(rows))
