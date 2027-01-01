"""画像生成（Codex）で作った「胴・腕・三つ編み」の絵を元絵に合わせ、動かすためのパーツにする。
元絵で腕と髪が胴から離れている人物向け（境目を手で測らない）。境目を測って切る人物は parts.py・hair_split.py・codex_body.py を使う。

使い方（numpy と OpenCV が要る）:
  uv run --with numpy --with pillow --with opencv-python-headless python -I tools/layers.py <届いた絵のフォルダー> <avatar.json> <parts のフォルダー> [胸を描き直した胴の絵]
届いた絵（緑の背景、元絵と同じ構図）:
  torso.png … 腕と三つ編みを外し、隠れていた所を描いた胴
  arms.png … 胴に隠れていた所まで描いた腕（いまは、位置合わせの確認にだけ使う）
avatar.json の "cut" を読む:
  arms[] … seam=胴との境目の線（肩の上の、絵の外から、わきの下のすき間まで。上から下へ）、seed=腕の中の 1 点、side=腕のある側（-1=画面の左）、
            joints=関節（ひじ→手首）。at=関節の上の 1 点、dir=先へ向かう向き
  pit … わきの下の高さ。境目の線は、これより下では、腕の内側のふちをなぞる
  hairTop … 三つ編みの付け根の高さ。これより上の髪は、胴（頭）の側に残す
  hairBox … 三つ編みを探す範囲（左右に 1 つずつ）[x0, y0, x1, y1]
  hairTail … 毛先が服に重なる所の、測った輪郭。from=この高さから下は、違いから取らずに poly（多角形の並び）を使う
  chest … 胸を描き直した絵を使う範囲 [x0, y0, x1, y1]
出力（parts/）: body・upper・fore・hand・braid の .webp、合わせ直した絵（*A.png）、確認用の check.jpg

考え方:
  胴   … 見えている所は元絵のまま。元絵で腕だった所は胴の絵に（丸く閉じた肩と腋）、三つ編みだった所も胴の絵に、胸の範囲は描き直した絵にする
  腕   … 元絵のまま、胴の上に重ねる（描く順は 胴 → 上腕 → 髪 → 前腕 → 手）。肩の切り口はぼかす。関節で 上腕・前腕・手 に分け、
          体に近い側のパーツを、関節の丸の分だけ先へ伸ばす（曲げたときのすき間を埋める）
  髪   … 元絵と、三つ編みを外した胴の絵との違いから、形を取る。絵は元絵のまま
  生成した絵は、位置と大きさが少しずれるので、変わっていない所どうしで合わせ直してから使う（ECC）"""
import json, sys
from pathlib import Path
import cv2, numpy as np
from PIL import Image

src, spec, parts = Path(sys.argv[1]), json.loads(Path(sys.argv[2]).read_text()), Path(sys.argv[3])
chest_f = Path(sys.argv[4]) if len(sys.argv) > 4 else None
cut = spec['cut']; base = np.array(Image.open(parts / 'base.webp').convert('RGBA')); H, W = base.shape[:2]
ys, xs = np.mgrid[:H, :W]; mid = W / 2
ell = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))
grow = lambda m, n: cv2.dilate(m.astype(np.uint8), ell(n)) > 0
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
save = lambda a, f, **k: Image.fromarray(bleed(a)).save(f, **k)
green = np.zeros((H, W, 3), np.uint8); green[:] = (0, 255, 0); al = base[..., 3:4] / 255
tmpl = (base[..., :3] * al + green * (1 - al)).astype(np.uint8)
gray = lambda im: cv2.GaussianBlur(cv2.cvtColor(im, cv2.COLOR_RGB2GRAY), (0, 0), 1.5).astype(np.float32)

def key(im):
    """緑の背景を抜く。ふちの画素は「絵の色 ×（1 − 緑の量）＋ 背景の緑 × 緑の量」の混ざりなので、緑の量を求めて、混ざった緑を引き、絵の色と濃さに戻す。
    緑の量は、縁から 2 画素の帯では g −（r と b の平均）で測る。輪郭の線（茶色。g は r と b の間）に 3 割の緑が混ざると、g − max(r, b) では 1 割ほどにしか見えず、
    引き残した緑で線が黄緑にくすみ、外側の半分は消えて、点線の枠に見えていた。帯の外（中身）は、黄色の髪や服を透かさないよう、そのまま残す"""
    f = im[..., :3].astype(np.float32); r, g, b = f[..., 0], f[..., 1], f[..., 2]
    rough = np.clip((232 - (g - np.maximum(r, b))) / 224, 0, 1)                                                    # 大まかな濃さ: 背景は g − max(r, b) ≒ 246、絵は 8 以下
    band = cv2.dilate((rough < 0.995).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))) > 0  # 緑が少しでも混ざった所と、そこから 2 画素の帯（髪のすき間に残る緑も引く。絵の中に、緑の物は描かない決まり）
    green = np.clip((g - (r + b) / 2 - 4) / 232, 0, 1)                                                             # 緑の量: 背景は g −（r と b の平均）≒ 246
    a = np.where(band, 1 - green, 1.0).astype(np.float32); a[rough < 0.06] = 0; a[a < 0.06] = 0; a[a > 0.97] = 1
    o = np.clip((f - (1 - a[..., None]) * np.array([2, 249, 3], np.float32)) / np.maximum(a[..., None], 0.06), 0, 255)   # 混ざった緑を引く
    firm = a >= 0.6                                                                                                # 薄い画素の色は、割り算で荒れるので、近くの濃い画素から取る
    if firm.any() and not firm.all():
        dist, lab = cv2.distanceTransformWithLabels((~firm).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        lut = np.zeros((int(lab.max()) + 1, 3), np.float32); lut[lab[firm]] = o[firm]
        thin = (a > 0) & ~firm & (dist <= 3); o[thin] = lut[lab[thin]]
    out = np.dstack([o, a * 255]).round().astype(np.uint8); out[a == 0] = 0
    return out

def fit(f, mask, ref=None):
    """絵を、元絵（か ref）に合わせ直す。mask は、変わっていないはずの所"""
    im = np.array(Image.open(f).convert('RGB').resize((W, H), Image.LANCZOS)); M = np.eye(2, 3, dtype=np.float32); t = tmpl if ref is None else ref
    _, M = cv2.findTransformECC(gray(t), gray(im), M, cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-6), mask.astype(np.uint8) * 255, 5)
    out = cv2.warpAffine(im, M, (W, H), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderValue=(0, 255, 0))
    d = np.abs(out.astype(np.int16) - t.astype(np.int16)).mean(axis=2)
    print(f'{Path(f).name}: ずれ ({M[0, 2]:+.1f}, {M[1, 2]:+.1f})px、大きさ {np.sqrt(abs(np.linalg.det(M[:, :2]))):.3f} 倍、合わせた所の差 {d[mask].mean():.1f}（0〜255）')
    return out

person = base[..., 3] > 200; F = spec['face']['rect']; top = cut['hairTop']; cb = cut.get('chest')
face = (xs > F[0]) & (xs < F[0] + F[2]) & (ys > F[1]) & (ys < F[1] + F[3])
still = person & (face | ((ys > cut.get('stillFrom', H * 0.46)) & (np.abs(xs - mid) < W * 0.17)))            # 胴の絵で、変わっていないはずの所: 顔と、帯から下（腕とリボンの内側）
raw = lambda f: np.array(Image.open(f).convert('RGB').resize((W, H), Image.LANCZOS))
fgm = lambda im: (im[..., 1].astype(np.int16) - np.maximum(im[..., 0], im[..., 2])) < 100
torso_rgb = fit(src / 'torso.png', still); torso = key(torso_rgb)
arms = key(fit(src / 'arms.png', cv2.erode((fgm(raw(src / 'arms.png')) & person).astype(np.uint8), ell(9)) > 0))
for n, a in (('torsoA', torso), ('armsA', arms)): save(a, parts / f'{n}.png')

T, A = torso[..., 3] > 128, arms[..., 3] > 40; solid = base[..., 3] > 24

def seam_x(seam, y):
    for (x0, y0), (x1, y1) in zip(seam, seam[1:]):
        if y0 <= y <= y1: return x0 + (x1 - x0) * (y - y0) / ((y1 - y0) or 1)
    return None
# 境目の線より外（腕の側）。線のある高さだけ
outer = np.zeros((H, W), bool); wall = np.zeros((H, W), np.uint8)
for a in cut['arms']:
    cv2.polylines(wall, [np.array(a['seam'], np.int32)], False, 255, 3)
    for y in range(a['seam'][0][1], a['seam'][-1][1] + 1):
        outer[y] |= (xs[y] - seam_x(a['seam'], y)) * a['side'] > 0

# ---- 三つ編み: 元絵と「三つ編みを外した胴の絵」の違いから取る（届いた三つ編みの絵は、形と位置がずれるので、使わない） ----
dif = np.abs(base[..., :3].astype(np.int16) - torso[..., :3].astype(np.int16)).max(axis=2)
cand = solid & ((dif > cut.get('hairDiff', 30)) | ~T) & ~outer & (ys >= top); B = np.zeros((H, W), bool)
for x0, y0, x1, y1 in cut['hairBox']:
    box = np.zeros((H, W), np.uint8); box[y0:y1, x0:x1] = 1
    m = cv2.morphologyEx((cand & (box > 0)).astype(np.uint8), cv2.MORPH_CLOSE, ell(9)); m = cv2.morphologyEx(m, cv2.MORPH_OPEN, ell(5))   # 細い線（服のふちの違いなど）は落とす
    n, lab, stat, _ = cv2.connectedComponentsWithStats(m); m = (lab == 1 + int(np.argmax(stat[1:, cv2.CC_STAT_AREA]))).astype(np.uint8)   # いちばん大きい塊だけ
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, ell(21))                                                                                      # 髪と服の色が近くて抜けた所を、ふさぐ
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); cv2.drawContours(m, cs, -1, 1, -1)                              # 中の穴は埋める
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((9, 1), np.uint8))                                                                     # 横に出た薄いひげ（肩の線の違い）は落とす
    B |= (cv2.dilate(m, ell(3)) > 0) & (box > 0) & ~outer
tail = cut.get('hairTail')                                                                                      # 毛先が服に重なる所は、色が近くて違いから取れないので、測った輪郭を使う
if tail:
    B[tail['from']:] = False; m = np.zeros((H, W), np.uint8)
    for poly in tail['poly']: cv2.fillPoly(m, [np.round(np.array(poly)).astype(np.int32)], 1)
    B |= cv2.dilate(m, ell(3)) > 0
B &= solid & (ys >= top)

# ---- 腕: 境目の線と三つ編みで区切り、手からつながっている所を、元絵での腕とする ----
free = (solid & ~B & (wall == 0)).astype(np.uint8); n, lab = cv2.connectedComponents(free, connectivity=4); armfill = np.zeros((H, W), bool)
for a in cut['arms']:
    k = lab[a['seed'][1], a['seed'][0]]; assert k, f'seed {a["seed"]} が絵の外'
    m = lab == k; assert m.sum() < solid.sum() * 0.2, f'腕が胴までつながった（{int(m.sum())}px）。境目の線を見直す'
    armfill |= m
armfill |= grow(armfill, 5) & (wall > 0) & solid & ~B & (outer | (ys > cut.get('pit', H)))                      # 線の上の画素は、外側だけ腕に。わきの下より下（線が、腕の内側のふちをなぞる所）は、すべて腕に

# ---- 胴 ----
body = base.copy()
hole = grow(B, 7) & (ys >= top + 6) & ~armfill
body[hole] = torso[hole]                                                                                        # 三つ編みの下は、胴の絵から（何も無い所は透明）
body[armfill] = torso[armfill]                                                                                  # 元絵で腕だった所は、胴の絵から（丸く閉じた肩と、腋の線。何も無い所は透明）
if chest_f:
    chest = key(fit(chest_f, still, torso_rgb))
    save(chest, parts / 'chestA.png')
    x0, y0, x1, y1 = cb; w = np.zeros((H, W), np.float32); w[y0:y1, x0:x1] = 1; w = cv2.GaussianBlur(w, (0, 0), 4)[..., None]
    body = (body * (1 - w) + chest * w).round().astype(np.uint8)

# ---- 三つ編み ----
braid = base.copy(); soft = cv2.GaussianBlur(B.astype(np.uint8) * 255, (0, 0), 0.6).astype(np.float32) / 255
braid[..., 3] = (base[..., 3] * np.clip(soft * 1.6, 0, 1)).astype(np.uint8)

# ---- 腕: 元絵のまま。胴の上に重ねる。関節で 上腕・前腕・手 に分ける ----
# 肩の切り口（境目の線のそば。わきの下より上）は、ぼかす。下に、胴の絵の丸い肩があるので、腕を上げても、肌どうしがなじみ、腋は胴の線で閉じる
arm = np.zeros_like(base); arm[armfill] = base[armfill]; fw = cut.get('seamFeather', 0)
if fw:
    ramp = np.ones((H, W), np.float32)
    for a in cut['arms']:
        for y in range(a['seam'][0][1], min(cut.get('pit', H), a['seam'][-1][1]) + 1):
            d = (xs[y] - seam_x(a['seam'], y)) * a['side']; ok = (d >= 0) & (d < fw) & (body[y, :, 3] > 200)
            ramp[y][ok] = np.minimum(ramp[y][ok], (d[ok] / fw) ** 1.2)
    arm[..., 3] = (arm[..., 3] * ramp).astype(np.uint8)
NAMES = ['upper', 'fore', 'hand']; layers = {k: np.zeros_like(base) for k in NAMES}; joints = []
for a in cut['arms']:
    side = (xs < mid) if a['side'] < 0 else (xs >= mid); m = (arm[..., 3] > 0) & side; s = []; info = []
    for j in a['joints']:
        d = np.array(j['dir'], float); d /= np.linalg.norm(d); t = (xs - j['at'][0]) * d[0] + (ys - j['at'][1]) * d[1]
        on = m & (np.abs(t) < 1.5); c = np.array([xs[on].mean(), ys[on].mean()]); r = np.hypot(xs[on] - c[0], ys[on] - c[1]).max()   # 関節の線の上の、腕の中心と半幅
        s.append(t); info.append({'at': [round(float(c[0]), 1), round(float(c[1]), 1)], 'r': round(float(r), 1)})
    seg = (s[0] > 0).astype(int) + (s[1] > 0).astype(int)
    for k, name in enumerate(NAMES):
        pick = m & (seg == k)
        if k < 2:                                                                                               # 関節の丸の分だけ、先へ伸ばす（先の側のパーツの下に隠れる）
            c, r = info[k]['at'], info[k]['r']; pick |= m & (seg == k + 1) & (np.hypot(xs - c[0], ys - c[1]) < r - 1)
        layers[name][pick] = arm[pick]
    joints.append(info)
for k, v in layers.items(): save(v, parts / f'{k}.webp', quality=95, method=6)
save(body, parts / 'body.webp', quality=95, method=6); save(braid, parts / 'braid.webp', quality=95, method=6)
(parts / 'joints.json').write_text(json.dumps(joints, ensure_ascii=False))

# ---- 確認: 重ね直した絵と、元絵の違い ----
def over(dst, srcs):
    out = dst.astype(np.float32)
    for s in srcs:
        a = s[..., 3:].astype(np.float32) / 255; out[..., :3] = out[..., :3] * (1 - a) + s[..., :3] * a; out[..., 3:] = out[..., 3:] + (255 - out[..., 3:]) * a
    return out.round().astype(np.uint8)
bg = np.zeros_like(base); bg[..., :3] = (150, 150, 165); bg[..., 3] = 255
both = over(bg, [body, layers['upper'], braid, layers['fore'], layers['hand']]); ref = over(bg, [base])
dif = np.abs(both[..., :3].astype(np.int16) - ref[..., :3]).max(axis=2); inbox = np.zeros((H, W), bool)
if chest_f: inbox[cb[1]:cb[3], cb[0]:cb[2]] = True
bad = (dif > 40) & ~inbox
x0, y0, x1, y1 = cut.get('check', [0, 0, W, H]); mark = both.copy(); mark[bad] = (255, 0, 0, 255)
only = lambda L: over(bg, L)
sheet = np.hstack([v[y0:y1, x0:x1, :3] for v in (ref, both, mark, only([body]), only([layers['upper'], layers['fore'], layers['hand'], braid]))])
Image.fromarray(sheet).save(parts / 'check.jpg', quality=88)
print(f'三つ編み {int(B.sum())}px、その下を胴の絵から {int((hole & T).sum())}px（透明 {int((hole & ~T).sum())}px）、元絵での腕 {int(armfill.sum())}px、丸い肩を胴の絵から {int((armfill & T).sum())}px')
print(f'関節: {json.dumps(joints)}')
print(f'重ね直した絵と元絵の違い（胸の範囲を除く、差 40 より上）: {int(bad.sum())}px')
