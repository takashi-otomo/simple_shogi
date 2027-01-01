"""腕と脚を広げた姿（ウィトルウィウス的人体図の形）の絵から、動かすためのパーツを作る。
畳んだ立ち絵の腕を回すと、腋と肩のつけ根が切れる。広げた姿で描いた腕と脚を元にし、立ち姿は、骨の「元の姿（pose）」で戻す。

使い方（numpy と OpenCV が要る）:
  uv run --with numpy --with pillow --with opencv-python-headless python -I tools/spread.py <avatar.json（幅を広げた側）> <絵のフォルダー art/名前> <出力の parts>
先に tools/layers.py で、立ち絵から 胴（body.webp。腕と三つ編みを外し、胸を描き直したもの）と 三つ編み（braid.webp）を作っておく。
絵のフォルダーから読むもの（どれも緑の背景。Codex が描いた絵）:
  parts/body.webp・braid.webp・e_*.webp … layers.py と expr_import.py の出力（元の幅）
  tpose/tpose.png          … 腕を真横に広げた姿（左右に余白を足した幅。頭から太ももまで）
  tpose/tpose_nobraid.png  … そこから三つ編みを外した姿（肩のつけ根を、三つ編みの下まで取るため）
  legs/legs.png            … 立ち絵のままの脚（スカートを外したもの）。スカートの形を取るのに使う
  spread/spread.png        … 脚を開いた姿（全身）。位置合わせに使う
  spread/spread_legs.png   … 脚を開いた姿の、脚だけ（スカートを外し、太ももを付け根まで描いたもの）。cut.legs で、別の絵に替えられる
avatar.json の "cut" を読む（座標は、幅を広げたあとの絵で）:
  from.dx … 元の幅の絵を、左へ何 px ずらして置くか
  arms[]  … side=腕のある側（-1=画面の左）、cutX=腕と胴を分ける縦の線、reach=そこから内側へ、ぼかして重ねる幅、
             seed=腕の中の 1 点、joints=関節（ひじ→手首）。at=関節の上の 1 点、dir=先へ向かう向き
  handsRest … 気をつけの手の絵（絵のフォルダーからの道）。あれば handRest・wrist・wristRest も出す（手首ののりしろを、手と一緒に差し替えるため）
  bust    … 胸（チューブトップ）を探す範囲 [x0, y0, x1, y1]
  skirt   … top=帯の上の端、bodyTo=胴を残す下の端、bottom=リボンの垂れの下の端、diff=脚の絵との違いの境目
出力: legL・legR・body・upper・bust・braid・skirt・fore・hand と e_* の .webp、確認用の check.jpg

考え方（描く順は 脚 → 胴 → 上腕 → 胸 → 三つ編み → スカート → 前腕 → 手）:
  腕     … 広げた姿の絵から。肩のつけ根は、三つ編みを外した絵から内側へ少し取り、ぼかして胴に重ねる。下の胴には、丸く閉じた肩がある
  胸     … 胴の絵から、黄色のチューブトップだけを別のパーツにする。腕より手前に描く（横の張り出しが、腕に隠れない）。胸の揺れは、ここだけに掛ける
  スカート … 立ち絵と「スカートを外した脚の絵」の違いから、形を取る。絵は立ち絵のまま。脚より手前に描き、スカートだけを揺らす
  脚     … 開いた姿の絵から、左右を別のパーツにする。スカートの下の太ももと、インナーパンツまで入る
  生成した絵は、位置と大きさが少しずれるので、変わっていない所どうしで合わせ直してから使う（ECC）"""
import json, sys
from pathlib import Path
import cv2, numpy as np
from PIL import Image

spec = json.loads(Path(sys.argv[1]).read_text()); art = Path(sys.argv[2]); out = Path(sys.argv[3]); out.mkdir(parents=True, exist_ok=True)
cut = spec['cut']; W, H = spec['size']; dx = cut['from']['dx']; src = art / 'parts'; mid = spec['face']['center'][0]
ys, xs = np.mgrid[:H, :W]
ell = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))
grow = lambda m, n: cv2.dilate(m.astype(np.uint8), ell(n)) > 0
shrink = lambda m, n: cv2.erode(m.astype(np.uint8), ell(n)) > 0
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
save = lambda a, f: Image.fromarray(bleed(a)).save(out / f, quality=95, method=6)
GREEN = (0, 255, 0)

def place(a, x=dx, fill=(0, 0, 0, 0)):
    """小さい絵を、広い絵の (x, 0) に置く"""
    o = np.zeros((H, W, a.shape[2]), np.uint8); o[:] = fill[:a.shape[2]]; h, w = a.shape[:2]; o[:h, x:x + w] = a; return o
rgba = lambda f: np.array(Image.open(f).convert('RGBA')); rgb = lambda f: np.array(Image.open(f).convert('RGB'))
def flat(a):
    al = a[..., 3:4] / 255; return (a[..., :3] * al + np.array(GREEN) * (1 - al)).astype(np.uint8)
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

def fit(im, ref, mask, name):
    """絵を ref に合わせ直す。mask は、変わっていないはずの所"""
    M = np.eye(2, 3, dtype=np.float32)
    _, M = cv2.findTransformECC(gray(ref), gray(im), M, cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-6), mask.astype(np.uint8) * 255, 5)
    o = cv2.warpAffine(im, M, (W, H), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderValue=GREEN)
    d = np.abs(o.astype(np.int16) - ref.astype(np.int16)).mean(axis=2)
    print(f'{name}: ずれ ({M[0, 2]:+.1f}, {M[1, 2]:+.1f})px、大きさ {np.sqrt(abs(np.linalg.det(M[:, :2]))):.3f} 倍、合わせた所の差 {d[mask].mean():.1f}（0〜255）')
    return o

def over(dst, srcs):
    o = dst.astype(np.float32)
    for s in srcs:
        a = s[..., 3:].astype(np.float32) / 255; o[..., :3] = o[..., :3] * (1 - a) + s[..., :3] * a; o[..., 3:] = o[..., 3:] + (255 - o[..., 3:]) * a
    return o.round().astype(np.uint8)
clear = np.zeros((H, W, 4), np.uint8)
yellow = lambda a: ((a[..., 1].astype(np.int16) - a[..., 2]) > 45) & ((a[..., 0].astype(np.int16) - a[..., 1]) < 45)   # チューブトップ・スカートの黄色と、その線
skin = lambda a: (a[..., 0] > 232) & (a[..., 1] > 200) & (a[..., 2] > 180) & ((a[..., 0].astype(np.int16) - a[..., 2]) < 62)

def biggest(m):
    n, lab, stat, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8))
    return lab == 1 + int(np.argmax(stat[1:, cv2.CC_STAT_AREA])) if n > 1 else m
def filled(m):
    o = np.zeros((H, W), np.uint8); cs, _ = cv2.findContours(m.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); cv2.drawContours(o, cs, -1, 1, -1); return o > 0

# ---- 立ち絵から作った 胴・三つ編み ----
body = place(rgba(src / 'body.webp')); braid = place(rgba(src / 'braid.webp')); stand = place(rgba(src / 'base.webp'))
person = stand[..., 3] > 200; tmpl = flat(over(clear, [stand])); tmpl[stand[..., 3] == 0] = GREEN
F = spec['face']['rect']; face = (xs > F[0]) & (xs < F[0] + F[2]) & (ys > F[1]) & (ys < F[1] + F[3])

# ---- 腕: 広げた姿の絵から ----
def wide_pic(f):
    a = rgb(f); assert a.shape[1] == W, f'{f} の幅が {W} でない'; return place(a, 0, GREEN)
sk = cut['skirt']; A = cut['arms']; xin = [a['cutX'] - a['side'] * 12 for a in A]                                # 腕を除いた、体の幅
column = person & (xs > min(xin)) & (xs < max(xin)) & ((ys < cut['bust'][1] - 40) | ((ys > sk['top']) & (ys < 1000)))   # 頭と、帯からスカート。胸は描き直したので除く
T_rgb = fit(wide_pic(art / 'tpose/tpose.png'), tmpl, column, 'tpose.png'); T = key(T_rgb)
nb_mask = shrink(T[..., 3] > 200, 9) & ~((xs > min(xin) + 30) & (xs < max(xin) - 30) & (ys > 330) & (ys < 600))   # 三つ編みのあった所は除く
NB = key(fit(wide_pic(art / 'tpose/tpose_nobraid.png'), T_rgb, nb_mask, 'tpose_nobraid.png'))
arm = np.zeros((H, W, 4), np.uint8)
for a in A:
    s, cx, reach = a['side'], a['cutX'], a['reach']; outer = (xs - cx) * s > 0
    n, lab = cv2.connectedComponents(((T[..., 3] > 24) & outer).astype(np.uint8), connectivity=4); k = lab[a['seed'][1], a['seed'][0]]; assert k, f'seed {a["seed"]} が腕の上にない'
    m = lab == k; arm[m] = T[m]
    rows = np.nonzero(m[:, cx + s])[0]; yt, yb = rows.min(), rows.max()                                          # 切り口での、腕の上と下
    d = (xs - cx) * -s; band = (d >= 0) & (d < reach) & (ys >= yt - 14) & (ys <= yb + 4) & (NB[..., 3] > 128) & ~yellow(NB)
    ext = NB.copy(); ext[..., 3] = (NB[..., 3] * np.clip(1 - d / reach, 0, 1) ** 1.2).astype(np.uint8); arm[band] = ext[band]   # 肩のつけ根: 三つ編みを外した絵から、内側へぼかして重ねる
    a['_y'] = [int(yt), int(yb)]
NAMES = ['upper', 'fore', 'hand']; layers = {k: np.zeros_like(arm) for k in NAMES}; joints = []
swap_hand = bool(cut.get('handsRest')) and (art / cut['handsRest']).exists()   # 気をつけの手があるか
if swap_hand: layers['wrist'] = np.zeros_like(arm)                            # 手首ののりしろ（開いた手の付け根）。手と一緒に差し替える
for a in A:
    side = (xs < mid) if a['side'] < 0 else (xs >= mid); m = (arm[..., 3] > 0) & side; s = []; info = []
    for j in a['joints']:
        d = np.array(j['dir'], float); d /= np.linalg.norm(d); t = (xs - j['at'][0]) * d[0] + (ys - j['at'][1]) * d[1]
        on = m & (np.abs(t) < 1.5); c = np.array([xs[on].mean(), ys[on].mean()]); r = np.hypot(xs[on] - c[0], ys[on] - c[1]).max()
        s.append(t); info.append({'at': [round(float(c[0]), 1), round(float(c[1]), 1)], 'r': round(float(r), 1)})
    seg = (s[0] > 0).astype(int) + (s[1] > 0).astype(int)
    for k, name in enumerate(NAMES):
        pick = m & (seg == k)
        if k < 2:
            c, r = info[k]['at'], info[k]['r']; lap = m & (seg == k + 1) & (np.hypot(xs - c[0], ys - c[1]) < r - 1)   # 関節の丸の分だけ、先へ伸ばす
            if k == 1 and swap_hand: layers['wrist'][lap] = arm[lap]; lap = lap & (s[1] < 3)
            pick |= lap
        layers[name][pick] = arm[pick]
    a['_wrist'] = s[1]; joints.append({'side': a['side'], 'cut': a['_y'], 'joints': info})

# ---- 気をつけの手（手のひらを体の側に向けた手）: あれば、開いた手と差し替えて使う ----
hand_rest = None
if swap_hand:
    xw = [a['joints'][1]['at'][0] for a in A]; cx = [a['cutX'] for a in A]
    arms_only = shrink(T[..., 3] > 200, 9) & ((xs < min(cx)) | (xs > max(cx))) & (xs > min(xw) + 10) & (xs < max(xw) - 10)   # 腕。手（描き直した所）は除く
    HS = key(fit(wide_pic(art / cut['handsRest']), T_rgb, arms_only, 'hands_side.png')); hand_rest = np.zeros_like(arm); wrist_rest = np.zeros_like(arm)
    for a, j in zip(A, joints):
        side = (xs < mid) if a['side'] < 0 else (xs >= mid); c, r = j['joints'][1]['at'], j['joints'][1]['r']
        pick = (HS[..., 3] > 0) & side & (a['_wrist'] > -1) & (np.abs(ys - c[1]) < 90); hand_rest[pick] = HS[pick]
        lap = pick & (np.hypot(xs - c[0], ys - c[1]) < r - 1); wrist_rest[lap] = HS[lap]

# ---- 脚とスカート ----
def narrow(f): return place(rgb(f), dx, GREEN)
low = person & (ys > 1070) & (np.abs(xs - mid) < 140)                                                            # ひざから下
legs0 = key(fit(narrow(art / 'legs/legs.png'), tmpl, low, 'legs.png'))                                            # 立ち絵のままの脚
solid = body[..., 3] > 24; L0 = legs0[..., 3] > 128
dif = np.abs(body[..., :3].astype(np.int16) - legs0[..., :3].astype(np.int16)).max(axis=2)
belt = ys < sk['top'] + sk.get('belt', 60)                                                                       # 帯の高さでは、脚の絵（インナーパンツの黄色）と比べず、肌でない所をスカートとする
S = solid & (ys >= sk['top']) & (ys <= sk['bottom']) & np.where(belt, ~skin(body), ~L0 | (dif > sk.get('diff', 38)))
S = cv2.morphologyEx(S.astype(np.uint8), cv2.MORPH_OPEN, ell(5)); S = filled(cv2.morphologyEx(biggest(S).astype(np.uint8), cv2.MORPH_CLOSE, ell(9))) & solid
soft = lambda m, k=1.6: np.clip(cv2.GaussianBlur(m.astype(np.uint8) * 255, (0, 0), 0.6).astype(np.float32) / 255 * k, 0, 1)
skirt = body.copy(); skirt[..., 3] = (body[..., 3] * soft(S)).astype(np.uint8)
sp_rgb = fit(narrow(art / 'spread/spread.png'), tmpl, person & (ys < sk['top'] + 200) & (ys > 120) & (np.abs(xs - mid) < 110), 'spread.png')
sp = key(sp_rgb); leg_mask = shrink((sp[..., 3] > 200) & (ys > sk['bottom'] + 30), 7)                             # 開いた脚の、スカートより下
legs = key(fit(narrow(art / cut.get('legs', 'spread/spread_legs.png')), sp_rgb, leg_mask, 'spread_legs.png'))
legL = legs.copy(); legL[:, mid:] = 0; legR = legs.copy(); legR[:, :mid] = 0

# ---- 胸（チューブトップ）を、胴から分ける ----
x0, y0, x1, y1 = cut['bust']; box = (xs >= x0) & (xs < x1) & (ys >= y0) & (ys < y1)
Bm = biggest(cv2.morphologyEx((yellow(body) & box & solid).astype(np.uint8), cv2.MORPH_CLOSE, ell(7))); Bm = grow(filled(Bm), 5) & box & solid
bust = body.copy(); bust[..., 3] = (body[..., 3] * soft(Bm)).astype(np.uint8)
# 胴の側: 胸の下には、ひとまわり小さい布を残す（揺れても、すき間から向こうが見えない）。ふちの輪は、上下は肌でつなぎ、左右は透明にする
inner = shrink(Bm, 17); ring = Bm & ~inner; other = solid & ~grow(Bm, 5)
fillc = body[..., :3].copy(); fillc[~solid] = np.median(body[..., :3][skin(body) & solid], axis=0)
paint = cv2.inpaint(fillc, grow(ring, 5).astype(np.uint8) * 255, 5, cv2.INPAINT_TELEA)
under = body.copy(); under[ring, :3] = paint[ring]; under[ring & ~grow(other, 25), 3] = 0
body = under; body[ys >= sk['bodyTo']] = 0                                                                       # 帯から下は、スカートと脚のパーツに

# ---- 保存と確認 ----
for k, v in {**layers, 'body': body, 'braid': braid, 'bust': bust, 'skirt': skirt, 'legL': legL, 'legR': legR, **({'handRest': hand_rest, 'wristRest': wrist_rest} if hand_rest is not None else {})}.items(): save(v, f'{k}.webp')
for f in sorted(src.glob('e_*.webp')): save(place(rgba(f)), f.name)
(out / 'joints.json').write_text(json.dumps(joints, ensure_ascii=False))
for n, a in (('tposeA', T), ('nobraidA', NB), ('legsA', legs), ('legs0A', legs0)): Image.fromarray(a).save(out / f'{n}.png')
bg = np.zeros((H, W, 4), np.uint8); bg[..., :3] = (150, 150, 165); bg[..., 3] = 255
order = [legL, legR, body, layers['upper'], bust, braid, skirt, layers['fore'], layers['hand']]
one = lambda L: over(bg, L)[..., :3]
sheet = np.hstack([cv2.resize(v, (W // 2, H // 2), interpolation=cv2.INTER_AREA) for v in (one(order), one([body]), one([legL, legR, layers['upper'], layers['fore'], layers['hand']]), one([bust, braid, skirt]))])
Image.fromarray(sheet).save(out / 'check.jpg', quality=88)
print(f'関節: {json.dumps(joints)}')
print(f'胸 {int(Bm.sum())}px、スカート {int(S.sum())}px、脚 {int((legs[..., 3] > 128).sum())}px')
