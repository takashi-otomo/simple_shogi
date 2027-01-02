"""胴に重なっている髪（三つ編み・リボンなど）を、別のパーツに分ける。
使い方: uv run --with numpy --with pillow --with opencv-python-headless python -I tools/hair_split.py <透明の元絵> <avatar.json> <出力フォルダー>
avatar.json の "cut.hair" を読む:
  [{id: 名前, poly: 輪郭の多角形（元絵の座標）, from: この高さより上は、胴の側にも絵を残す（付け根ののりしろ）}]
出力:
  braid.webp … 髪だけの絵（見えている所は、元の絵をそのまま使う）
  under.png  … 髪を抜いて、その下に隠れていた所を埋めた絵。腕の切り分け（parts.py）は、こちらを元にする
  hair-check.jpg … 確認用（髪・埋めた絵・重ね直した絵と元絵の違い）
隠れていた所は、周りの色から埋めただけの仮のもの（inpaint）。画像生成で描き足した絵が届いたら、under.png を差し替える。"""
import json, sys
from pathlib import Path
import cv2, numpy as np
from PIL import Image
src, spec, out = Path(sys.argv[1]), json.loads(Path(sys.argv[2]).read_text()), Path(sys.argv[3])
im = np.asarray(Image.open(src).convert('RGBA')); H, W = im.shape[:2]
hair = np.zeros((H, W), np.uint8); hole = np.zeros((H, W), np.uint8)
ell = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))
for h in spec['cut']['hair']:
    m = np.zeros((H, W), np.uint8); cv2.fillPoly(m, [np.round(np.array(h['poly'])).astype(np.int32)], 255)
    # 手で測った輪郭は 1〜2px ずれるので、色と線を手がかりに、境目を絵に合わせ直す（GrabCut）。
    # 輪郭の 2px 内側は必ず髪、2px 外側は必ず髪でない、その間だけを絵から決める（髪と服の黄色は色が近く、幅を広げると肩ひもまで髪に入る）
    ys, xs = np.nonzero(m); x0, x1, y0, y1 = max(0, xs.min() - 12), min(W, xs.max() + 13), max(0, ys.min() - 12), min(H, ys.max() + 13)
    sub = m[y0:y1, x0:x1]; gc = np.full(sub.shape, cv2.GC_BGD, np.uint8)
    gc[cv2.dilate(sub, ell(5)) > 0] = cv2.GC_PR_BGD; gc[sub > 0] = cv2.GC_PR_FGD; gc[cv2.erode(sub, ell(5)) > 0] = cv2.GC_FGD
    top = h.get('from', 0) - y0
    if top > 0: gc[:top][sub[:top] > 0] = cv2.GC_FGD                                 # 付け根（髪どうしが続く所）は、測った線のまま切る
    cv2.grabCut(np.ascontiguousarray(im[y0:y1, x0:x1, :3][..., ::-1]), gc, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
    fit = np.where((gc == cv2.GC_FGD) | (gc == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    n, lab, stat, _ = cv2.connectedComponentsWithStats(fit); fit = np.where(lab == 1 + np.argmax(stat[1:, cv2.CC_STAT_AREA]), 255, 0).astype(np.uint8)   # 飛び地は捨てる
    fit = cv2.morphologyEx(fit, cv2.MORPH_CLOSE, ell(3))
    m[:] = 0; m[y0:y1, x0:x1] = fit; m = cv2.dilate(m, ell(3))                        # 輪郭の線を 1px 多めに取る
    hair |= m
    g = cv2.dilate(m, ell(3)); g[:h.get('from', 0)] = 0                                # 埋めるのは 1px だけ広く（広げると、となりの肩ひもまで消える）。付け根より上は埋めない
    hole |= g
hair[im[..., 3] < 8] = 0; hole[im[..., 3] < 8] = 0
layer = im.copy(); layer[..., 3] = np.where(hair > 0, im[..., 3], 0)
soft = cv2.GaussianBlur(hair, (0, 0), 0.6).astype(np.float32) / 255                    # ふちだけ、わずかにぼかす
layer[..., 3] = (np.minimum(layer[..., 3], 255) * np.clip(soft * 1.6, 0, 1)).astype(np.uint8)
under = im.copy(); under[..., :3] = cv2.inpaint(np.ascontiguousarray(im[..., :3]), hole, 4, cv2.INPAINT_TELEA)
out.mkdir(parents=True, exist_ok=True)
Image.fromarray(layer).save(out / 'braid.webp', quality=94, method=6); Image.fromarray(under).save(out / 'under.png')
# 確認: 重ね直した絵と、元絵の違い
a = layer[..., 3:].astype(np.float32) / 255; both = under[..., :3] * (1 - a) + layer[..., :3] * a
bad = int((np.abs(both - im[..., :3]).max(axis=2)[im[..., 3] > 8] > 8).sum())
x0, y0, x1, y1 = spec['cut'].get('hairCheck', [0, 0, W, H]); k = 3
grey = lambda rgba: (rgba[..., :3] * (rgba[..., 3:] / 255) + np.array([150, 150, 165]) * (1 - rgba[..., 3:] / 255)).astype(np.uint8)
diff = im.copy(); diff[np.abs(both - im[..., :3]).max(axis=2) > 8] = (255, 0, 0, 255)
sheet = np.hstack([cv2.resize(grey(v)[y0:y1, x0:x1], None, fx=k, fy=k, interpolation=cv2.INTER_LANCZOS4) for v in (layer, under, diff)])
Image.fromarray(sheet).save(out / 'hair-check.jpg', quality=88)
print(f'髪: {int((hair > 0).sum())}px、埋めた所: {int((hole > 0).sum())}px、重ね直した絵と元絵の違い: {bad}px')
