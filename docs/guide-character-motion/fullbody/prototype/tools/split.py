"""衣装と体の部位を、できるだけ別のパーツに分ける（spread.py のあとに動かす）。
頭を「髪のない頭と顔」「前髪と横髪」「後ろ髪」「髪飾り」に、前腕を「素肌の腕」「腕おおい」に分ける。

考え方（着せ替えの分け方と同じ）:
  見えている所は、元の絵のまま使う。上のパーツは、元の絵から形どおりに切り出す
  ほかの物に隠れていた所だけを、画像生成で描き足した絵（素体・髪）から取る
  → 立っている姿では、重ねると元の絵と同じになる。描き足した所は、上のパーツが動いたときにだけ見える

使い方（numpy と OpenCV が要る）:
  uv run --with numpy --with pillow --with opencv-python-headless python -I tools/split.py <avatar.json> <描き足した絵のフォルダー> <parts>
描き足した絵のフォルダーから読むもの（どれも緑の背景、幅は avatar.json の size と同じ。Codex が描いた絵）:
  base.png        … 描き足しの元にした絵（パーツを重ねた、広げた姿）。位置合わせの基準
  skin.png        … 素体（髪・飾り・衣装を外した体。無地の白い上下）
  hair_front.png  … 前髪と横髪（髪飾りの下も描いてある）
  hair_back.png   … 後ろ髪（顔と首の後ろも描いてある）
  hair_acc.png    … 髪飾り
  armcovers.png   … 腕おおい
parts から読むもの: body.webp・fore.webp・upper.webp・joints.json（spread.py の出力）
出力: bodyB.webp（髪と髪飾りを外した胴）・hairFront.webp・hairBack.webp・hairAcc.webp・foreB.webp（素肌の前腕）・upperB.webp（先を丸くした上腕）・armcover.webp、確認用の split-check.jpg"""
import json, sys
from pathlib import Path
import cv2, numpy as np
from PIL import Image

spec = json.loads(Path(sys.argv[1]).read_text()); gen = Path(sys.argv[2]); out = Path(sys.argv[3])
W, H = spec['size']; GREEN = (0, 255, 0); ys, xs = np.mgrid[:H, :W]
ell = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))
grow = lambda m, n: cv2.dilate(m.astype(np.uint8), ell(n)) > 0
shrink = lambda m, n: cv2.erode(m.astype(np.uint8), ell(n)) > 0
close = lambda m, n: cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_CLOSE, ell(n)) > 0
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
rgba = lambda f: np.array(Image.open(f).convert('RGBA'))
gray = lambda im: cv2.GaussianBlur(cv2.cvtColor(im, cv2.COLOR_RGB2GRAY), (0, 0), 1.5).astype(np.float32)

def wide(f):
    a = np.array(Image.open(f).convert('RGB')); assert a.shape[1] == W, f'{f} の幅が {W} でない'
    o = np.zeros((H, W, 3), np.uint8); o[:] = GREEN; o[:a.shape[0]] = a; return o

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

def fit(im, ref, mask, name, kind=cv2.MOTION_AFFINE):
    """絵を ref に合わせ直す。mask は、変わっていないはずの所。小さい物は、ずらすだけ（kind=MOTION_TRANSLATION）。合わせられなければ、そのまま使う"""
    M = np.eye(2, 3, dtype=np.float32); c = np.array([xs[mask].mean(), ys[mask].mean(), 1.0])
    try:
        _, M = cv2.findTransformECC(gray(ref), gray(im), M, kind, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-6), mask.astype(np.uint8) * 255, 5)
    except cv2.error:
        print(f'{name}: 合わせ直せなかったので、届いたままの位置で使う'); return im
    move = M @ c - c[:2]; scale = np.sqrt(abs(np.linalg.det(M[:, :2])))
    if np.abs(move).max() > 14 or abs(scale - 1) > 0.03:
        print(f'{name}: 合わせ直しの結果が大きすぎる（{move[0]:+.1f}, {move[1]:+.1f}、{scale:.3f} 倍）ので、届いたままの位置で使う'); return im
    o = cv2.warpAffine(im, M, (W, H), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderValue=GREEN)
    d = np.abs(o.astype(np.int16) - ref.astype(np.int16)).mean(axis=2)
    print(f'{name}: 合わせた所の真ん中でのずれ ({move[0]:+.1f}, {move[1]:+.1f})px、大きさ {scale:.3f} 倍、合わせた所の差 {d[mask].mean():.1f}（0〜255）')
    return o

def filled(m):
    o = np.zeros((H, W), np.uint8); cs, _ = cv2.findContours(m.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); cv2.drawContours(o, cs, -1, 1, -1); return o > 0

def over(layers, bg=None):
    o = np.zeros((H, W, 4), np.float32) if bg is None else bg.astype(np.float32)
    for s in layers:
        a = s[..., 3:].astype(np.float32) / 255; o[..., :3] = o[..., :3] * (1 - a) + s[..., :3] * a; o[..., 3:] = o[..., 3:] + (255 - o[..., 3:]) * a
    return o.round().astype(np.uint8)

ref = wide(gen / 'base.png'); body = rgba(out / 'body.webp'); fore = rgba(out / 'fore.webp')
f = spec['face']; (cx, cy), (rx, ry) = f['center'], f['radius']; R = f['rect']
solid = body[..., 3] > 128; r, g, b = [body[..., i].astype(np.int16) for i in range(3)]
HB = (xs > cx - 170) & (xs < cx + 170) & (ys < cy + 158)                                   # 頭と髪のある範囲
face_box = (xs > R[0] + 12) & (xs < R[0] + R[2] - 12) & (ys > R[1] + 40) & (ys < R[1] + R[3] - 6)   # 目・ほお・口（髪の掛からない所）

# ---- 描き足した絵を、基準の絵に合わせる ----
SK = key(fit(wide(gen / 'skin.png'), ref, face_box, 'skin.png（顔で）'))
gf = wide(gen / 'hair_front.png'); m = shrink(key(gf)[..., 3] > 200, 13) & (ys < cy + 40)
HF = key(fit(gf, ref, m, 'hair_front.png', cv2.MOTION_TRANSLATION))
ga = wide(gen / 'hair_acc.png'); HA = key(fit(ga, ref, shrink(key(ga)[..., 3] > 200, 5), 'hair_acc.png', cv2.MOTION_TRANSLATION))
HK = key(wide(gen / 'hair_back.png'))                                                       # 後ろ髪は、元の絵に同じ所が無いので、届いたまま

# ---- 頭: 顔の肌・髪・髪飾りに分ける ----
skinish = solid & (r > 225) & (g > 195) & (b > 168) & (r - b < 60)
n, lab = cv2.connectedComponents(skinish.astype(np.uint8), connectivity=4)
seeds = {int(lab[int(cy + 0.6 * ry), int(cx + s * 0.68 * rx)]) for s in (-1, 1)} - {0}; assert seeds, 'ほおの上に肌が見つからない'
F = filled(np.isin(lab, list(seeds)))                                                       # 顔から首・肩までの肌（目・口・首飾りは、肌に囲まれているので入る）
blonde = solid & (r > 196) & (g > 160) & (b > 104) & (r - b >= 58) & (g - b >= 30)   # 肌とほおの赤み（緑と青の差が小さい）は入れない
zone = ((xs - cx) / (rx * 1.02)) ** 2 + ((ys - cy) / (ry * 1.05)) ** 2 < 1                   # 顔の中: 眉と目を髪に入れないように、金色の所だけを髪にする
below = grow(SK[..., 3] > 128, 9) & (ys > cy + ry - 6)                                      # あごから下の体（首・首飾り・肩）は、髪にしない
acc = grow(HA[..., 3] > 128, 5) & solid & HB
# 目（まつげ・眉を含むだ円）。髪の輪郭の線を髪に入れるときに、触らない所
eyes_keep = np.zeros(body.shape[:2], bool)
for x0, y0, x1, y1 in spec['face']['eyes']:
    eyes_keep |= ((xs - (x0 + x1) / 2) / ((x1 - x0) / 2 * 0.92)) ** 2 + ((ys - (y0 + y1) / 2) / ((y1 - y0) / 2 * 0.9)) ** 2 < 1
hair = (body[..., 3] > 0) & HB & ~acc & ~below & np.where(zone, close(blonde, 7), ~F)   # ふちの半透明の所まで髪に入れる（胴に、輪郭のかけらを残さない）
# 髪の輪郭の線（茶色）も、髪に入れる。顔の中では、金色の所だけを髪にしているので、肌の上を通る毛束の輪郭の線が顔の側に残り、別の髪型にしたとき、ほおや額に傷のように見える
# 入れるのは、髪から 5px 以内の、肌でない濃い画素だけ（あごの線や耳を、遠くまで巻き込まない）。目のだ円の中は触らない
lineish = solid & ~skinish & (np.maximum(np.maximum(r, g), b) < 204) & zone & ~eyes_keep & ~acc & ~below
edge = lineish & grow(hair, 5) & ~hair
edge |= solid & ~skinish & zone & ~eyes_keep & ~acc & ~below & grow(edge, 2) & ~hair   # 線のふちの、薄い画素も一緒に（元の姿で、髪の輪郭のふちが欠けない）
hair = hair | edge
front = np.zeros_like(body); under_acc = acc & (HF[..., 3] > 0); front[under_acc] = HF[under_acc]; front[hair] = body[hair]
accL = np.zeros_like(body); accL[acc] = body[acc]
bodyB = body.copy(); gone = hair | acc; bodyB[gone] = SK[gone]                               # 髪の下は、素体の頭（頭皮・おでこ・耳）。素体に無い所は、透明
gB = bodyB[..., 1].astype(np.int16); sk_brow = gone & zone & (ys < min(e[1] for e in spec['face']['eyes']) + 8) & (ys > cy - 0.62 * ry) & (gB < 214) & (bodyB[..., 3] > 0)
fill = (grow(edge, 1) | grow(sk_brow, 2)) & zone & ~eyes_keep & (bodyB[..., 3] > 0)
bodyB[..., :3][fill] = cv2.inpaint(np.ascontiguousarray(bodyB[..., :3]), fill.astype(np.uint8) * 255, 4, cv2.INPAINT_TELEA)[fill]
print(f'髪の輪郭の線 {int(edge.sum())}px を髪の側へ入れ、頭の {int(fill.sum())}px を周りの色で埋めた')
# 仕上げ: 髪を外した所のまわりと額に残る、薄い線のかけら（髪の輪郭のふちの、にじみ）を、なめらかな肌に戻す。短い前髪の衣装で、額に点線として見えるため
# 戻すのは、まわりの色（21px の中央値）から外れた、明るい画素だけ。濃い線（あご・耳・まつげ）と、目のだ円の中は触らない
med = cv2.medianBlur(np.ascontiguousarray(bodyB[..., :3]), 21)
dev = np.abs(bodyB[..., :3].astype(np.int16) - med.astype(np.int16)).max(axis=2)
eye_top = min(e[1] for e in spec['face']['eyes'])
brow_zone = (np.abs(xs - cx) < rx * 1.02) & (ys > cy - 1.25 * ry) & (ys < eye_top - 1)
light = bodyB[..., :3].max(axis=2) >= 150
spot = (brow_zone | (grow(gone, 4) & zone)) & ~eyes_keep & (dev > 5) & light & (bodyB[..., 3] > 128)
spot = grow(spot, 1) & ~eyes_keep & light & (bodyB[..., 3] > 128) & (brow_zone | zone)
bodyB[..., :3][spot] = med[spot]
print(f'額とほおの、薄い線のかけら {int(spot.sum())}px を、まわりの肌の色に戻した')
# 濃い線のかけら: 素体の絵と、元の顔の線の位置が少し違うので、髪を外した所の境に、短い濃い線が残る。小さなかたまり（70px 以下）だけを、まわりの色で埋める
# 長い線（あご・耳・口・まつげ）は、かたまりが大きいので残る。顔の外へ続く線も、触らない
dark = (bodyB[..., :3].max(axis=2) < 175) & (bodyB[..., 3] > 128)
n_cc, lab_cc, st_cc, _ = cv2.connectedComponentsWithStats(dark.astype(np.uint8), connectivity=8)
inside = (zone | brow_zone) & ~eyes_keep; near_gone = grow(gone, 8); crumbs = np.zeros_like(dark)
for i_cc in range(1, n_cc):
    if st_cc[i_cc, cv2.CC_STAT_AREA] > 70: continue
    m_cc = lab_cc == i_cc
    if inside[m_cc].all() and near_gone[m_cc].any(): crumbs |= m_cc
crumbs = grow(crumbs, 2) & ~eyes_keep & (bodyB[..., 3] > 128)
bodyB[..., :3][crumbs] = cv2.inpaint(np.ascontiguousarray(bodyB[..., :3]), crumbs.astype(np.uint8) * 255, 4, cv2.INPAINT_TELEA)[crumbs]
print(f'濃い線のかけら {int(crumbs.sum())}px を、まわりの色で埋めた')
back = HK.copy(); keep = shrink(solid, 11) & HB & ~below; back[~keep] = 0                    # 後ろ髪は、元の輪郭の内側だけ（立っている姿で、はみ出さない）

# ---- 前腕: 素肌の腕と、腕おおいに分ける ----
arms = (ref[..., 1].astype(np.int16) - np.maximum(ref[..., 0], ref[..., 2]) < 30) & (ys > cy + 110) & (ys < cy + 250)
bare_ref = shrink(arms, 9) & ((np.abs(xs - cx) > 130) & (np.abs(xs - cx) < 262) | (np.abs(xs - cx) > 470))   # 上腕と手（腕おおいの無い所）
SA = key(fit(wide(gen / 'skin.png'), ref, bare_ref, 'skin.png（腕で）', cv2.MOTION_TRANSLATION))
gc = wide(gen / 'armcovers.png'); AC = key(fit(gc, ref, shrink(key(gc)[..., 3] > 200, 9), 'armcovers.png', cv2.MOTION_TRANSLATION))
cover_m = grow(AC[..., 3] > 128, 7) & (fore[..., 3] > 0)
cover = np.zeros_like(fore); cover[cover_m] = fore[cover_m]
bare = SA.copy(); bare[..., 3] = np.minimum(bare[..., 3], shrink(fore[..., 3] > 128, 7) * 255).astype(np.uint8)   # 素肌の腕は、腕おおいより少し細く
foreB = fore.copy(); foreB[cover_m] = bare[cover_m]

# ---- ひじ: 上腕の先と、前腕の根元を、ひじを中心にした丸い形にする（素肌で）。曲げたときに、角や、腕おおいの切れ端が出ない ----
upper = rgba(out / 'upper.webp'); upperB = upper.copy(); J = json.loads((out / 'joints.json').read_text())
for a, j in zip(spec['cut']['arms'], J):
    d = np.array(a['joints'][0]['dir'], float); d /= np.linalg.norm(d); (ex, ey), er = j['joints'][0]['at'], j['joints'][0]['r']
    side = (xs < cx) if a['side'] < 0 else (xs >= cx); t = (xs - ex) * d[0] + (ys - ey) * d[1]; disc = np.hypot(xs - ex, ys - ey) < er
    upperB[side & (t > 0)] = 0; cap = side & (t > -1) & disc & (SA[..., 3] > 0); upperB[cap] = SA[cap]       # 上腕の先: ひじから先は、素肌の丸い先だけ
    root = side & (t <= 0) & disc & (SA[..., 3] > 0) & (foreB[..., 3] == 0); foreB[root] = SA[root]           # 前腕の根元: ひじの手前へ、素肌の丸い根元を足す

for k, v in {'bodyB': bodyB, 'hairFront': front, 'hairBack': back, 'hairAcc': accL, 'foreB': foreB, 'upperB': upperB, 'armcover': cover}.items(): save(v, f'{k}.webp')

# ---- 確かめ: 重ねると、元に戻るか ----
G = np.array([150, 150, 165, 255], np.uint8); bg = np.zeros((H, W, 4), np.uint8); bg[:] = G
again = over([back, bodyB, front, accL], bg); d = np.abs(again.astype(np.int16) - over([body], bg).astype(np.int16)).max(axis=2); print(f'頭: 重ね直しと元の違い {int((d > 24).sum())}px。髪 {int(hair.sum())}px、髪飾り {int(acc.sum())}px')
again = over([foreB, cover], bg); d = np.abs(again.astype(np.int16) - over([fore], bg).astype(np.int16)).max(axis=2); print(f'前腕: 重ね直しと元の違い {int((d > 24).sum())}px。腕おおい {int(cover_m.sum())}px')
x0, x1, y0, y1 = int(cx - 175), int(cx + 175), int(cy - 175), int(cy + 165)
tiles = [over(t, bg)[y0:y1, x0:x1, :3] for t in ([bodyB], [front], [back], [accL], [back, bodyB, front, accL])]
ax0, ax1, ay0, ay1 = int(cx - 480), int(cx - 240), int(cy + 100), int(cy + 270)
arm_t = [cv2.resize(over(t, bg)[ay0:ay1, ax0:ax1, :3], None, fx=1.4, fy=1.4) for t in ([foreB], [cover], [foreB, cover])]
row2 = np.hstack(arm_t); pad = np.zeros((row2.shape[0], np.hstack(tiles).shape[1] - row2.shape[1], 3), np.uint8)
Image.fromarray(np.vstack([np.hstack(tiles), np.hstack([row2, pad])])).save(out / 'split-check.jpg', quality=88)
