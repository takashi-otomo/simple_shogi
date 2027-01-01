"""画像生成（Codex）で描き足した絵を、元絵に合わせて、パーツに取り込む。
使い方（numpy と OpenCV が要る）:
  uv run --with numpy --with pillow --with opencv-python-headless python -I tools/codex_body.py pre  <届いた絵のフォルダー> <avatar.json> <parts のフォルダー>
  python3 tools/parts.py <parts>/under.png <avatar.json> <parts> --no-back
  uv run … python -I tools/codex_body.py post <届いた絵のフォルダー> <avatar.json> <parts のフォルダー>
届いた絵: torso.png（腕と三つ編みを外した胴）・arms.png（胴に隠れていた所まで描いた腕）。どちらも緑の背景、元絵と同じ構図

考え方: 胴は「見えている所は元絵のまま、隠れていた所だけ届いた絵」。腕は、届いた絵をそのまま使う
（元絵の袖に描き足した分をつなぐと、胴との境目にあった線が、袖の途中に残るため）。
生成した絵は、位置と大きさが少しずれるので、変わっていない所どうしで合わせ直してから使う（ECC）。
  pre  … 三つ編みの下を埋め、腕を差し替えた絵（under.png）を作る。合わせ直した絵は torsoA.png・armsA.png に置く
  post … parts.py のあとで、袖の胴に隠れる側と、手と前腕に隠れていたスカートを足す"""
import json, sys
from pathlib import Path
import cv2, numpy as np
from PIL import Image

mode, src, spec, parts = sys.argv[1], Path(sys.argv[2]), json.loads(Path(sys.argv[3]).read_text()), Path(sys.argv[4])
cut = spec['cut']; rgba = lambda f: np.array(Image.open(f).convert('RGBA')); save = lambda a, f, **k: Image.fromarray(a).save(f, **k)
base = rgba(parts / 'base.webp'); H, W = base.shape[:2]
ell = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))

def seam_x(seam, y):
    for (x0, y0), (x1, y1) in zip(seam, seam[1:]):
        if y0 <= y <= y1: return x0 + (x1 - x0) * (y - y0) / ((y1 - y0) or 1)
    return None
# 腕の側（境目の線より外）と、胴の側（線より内。線のある高さだけ）
arm_side, torso_side = np.zeros((H, W), bool), np.zeros((H, W), bool); xs = np.arange(W)
for a in cut['arms']:
    for y in range(H):
        sx = seam_x(a['seam'], y)
        if sx is None: continue
        arm_side[y] |= (xs - sx) * a['side'] > 0; torso_side[y] |= ((xs - sx) * a['side'] <= 0) & (np.abs(xs - sx) < 60)

if mode == 'pre':
    green = np.zeros((H, W, 3), np.uint8); green[:] = (0, 255, 0); al = base[..., 3:4] / 255
    tmpl = (base[..., :3] * al + green * (1 - al)).astype(np.uint8)
    gray = lambda im: cv2.GaussianBlur(cv2.cvtColor(im, cv2.COLOR_RGB2GRAY), (0, 0), 1.5).astype(np.float32)
    def key(im):
        r, g, b = [im[..., i].astype(np.int16) for i in range(3)]; m = np.maximum(r, b); d = g - m
        a = (255 - np.clip((d - 24) * 4, 0, 255)).astype(np.uint8); g2 = np.where(d > 6, np.minimum(g, m), g)   # 緑を抜き、ふちの緑の照り返しを消す
        return np.dstack([r, g2, b, a]).astype(np.uint8)
    def fit(name, mask):
        im = np.array(Image.open(src / f'{name}.png').convert('RGB').resize((W, H), Image.LANCZOS)); M = np.eye(2, 3, dtype=np.float32)
        _, M = cv2.findTransformECC(gray(tmpl), gray(im), M, cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-6), mask.astype(np.uint8) * 255, 5)
        out = cv2.warpAffine(im, M, (W, H), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
        d = np.abs(out.astype(np.int16) - tmpl.astype(np.int16)).mean(axis=2)
        print(f'{name}: ずれ ({M[0, 2]:+.1f}, {M[1, 2]:+.1f})px、大きさ {np.sqrt(abs(np.linalg.det(M[:, :2]))):.3f} 倍、合わせた所の差 {d[mask].mean():.1f}（0〜255）')
        return key(out)
    if not (parts / 'under-inpaint.png').exists(): save(rgba(parts / 'under.png'), parts / 'under-inpaint.png')   # 周りの色から埋めただけの版を、残しておく
    if not (parts / 'arm-mask.png').exists():                                                                       # 元絵での腕の範囲（三つ編みの下も含む）
        save(((base[..., 3] > 24) & (rgba(parts / 'body.webp')[..., 3] < 128)).astype(np.uint8) * 255, parts / 'arm-mask.png')
    arm = np.array(Image.open(parts / 'arm-mask.png').convert('L')) > 128; braid = rgba(parts / 'braid.webp')[..., 3] > 128
    person = base[..., 3] > 200; moved = cv2.dilate((arm | braid).astype(np.uint8), ell(25)) > 0
    F = spec['face']['rect']; ys, xx = np.mgrid[:H, :W]
    still = person & ~moved & ((ys > 520) | ((xx > F[0]) & (xx < F[0] + F[2]) & (ys > F[1]) & (ys < F[1] + F[3])))   # 胴の絵で、変わっていないはずの所: 顔と、帯から下
    torso = fit('torso', still); arms = fit('arms', cv2.erode(arm.astype(np.uint8), ell(5)) > 0)
    save(torso, parts / 'torsoA.png'); save(arms, parts / 'armsA.png')
    P = rgba(parts / 'under-inpaint.png')
    hole = (cv2.dilate(braid.astype(np.uint8), ell(3)) > 0) & (ys >= min(h.get('from', 0) for h in cut['hair']))
    t_ok = hole & ~arm_side
    P[t_ok] = torso[t_ok]                                                                                            # 三つ編みの下: 胴の側は、胴の絵から。胴の絵で何も無い所（首の横など）は、透明にする
    near = (cv2.dilate(arm.astype(np.uint8), ell(13)) > 0) & (arm | (P[..., 3] < 24)) & (arm_side | ~torso_side)
    P[near] = arms[near]; P[..., 3][near & (arms[..., 3] < 128)] = 0                                                 # 腕: 届いた絵に差し替える（胴の画素には触らない）
    save(P, parts / 'under.png')
    print(f'三つ編みの下 {int(hole.sum())}px のうち、胴の絵から {int((t_ok & (torso[..., 3] > 128)).sum())}px（透明にした所 {int((t_ok & (torso[..., 3] <= 128)).sum())}px）、腕の絵から {int((hole & near).sum())}px。腕の差し替え {int(near.sum())}px')
else:
    up, body, arms, torso = [rgba(parts / f) for f in ('upper.webp', 'body.webp', 'armsA.png', 'torsoA.png')]
    under = torso_side & (body[..., 3] > 200)                               # 袖の、胴に隠れる側（立っている間は、胴の下。腕を上げると見える）
    put = under & (arms[..., 3] > 128); gone = under & ~put & (up[..., 3] > 0)
    up[put] = arms[put]; up[..., 3][gone] = 0                               # 仮ののりしろは、届いた絵の形に置き換える
    hid = cv2.dilate(np.maximum(rgba(parts / 'fore.webp')[..., 3], rgba(parts / 'hand.webp')[..., 3]), ell(7)) > 128
    fill = hid & (body[..., 3] < 128) & (torso[..., 3] > 200); body[fill] = torso[fill]   # 手と前腕に隠れていたスカート
    save(up, parts / 'upper.webp', quality=94, method=6); save(body, parts / 'body.webp', quality=94, method=6)
    print(f'袖の、胴に隠れる側 {int(put.sum())}px（仮ののりしろを消した所 {int(gone.sum())}px）、手と前腕の下 {int(fill.sum())}px')
