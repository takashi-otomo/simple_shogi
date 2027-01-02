"""着せ替えの姿（髪型・小物・衣装）を、動かすためのパーツにし、数値（avatar.json の parts・bones・soft・wardrobe）に足す。
顔と頭は、元の人物のものをそのまま使う（首の線より上は、元の bodyB.webp）。胸のパーツの形も、元の人物の胸（bust.webp）の形をそのまま使う（大きさと位置を変えない）。

使い方（numpy と OpenCV が要る）:
  uv run --with numpy --with pillow --with opencv-python-headless python -I tools/outfit.py <avatar.json（広げた側）> <art/outfits/名前> <出力の parts（元の人物と同じ所）> <art/base1/spread/spread.png>
読むもの（どれも緑の背景。Codex が、着せ替えの姿の絵から分けて描いたもの）:
  upper/look_wide.png … 腕を真横に広げた姿（1536×1024。広げた姿の絵と同じ置き方）。位置合わせの基準
  upper/nohair.png    … 髪と頭の飾りを外した姿。首から下の胴と、腕に使う
  chest/chest.png     … あれば、胸を描き直した姿（nohair.png と同じ置き方）。胴は、こちらから取る
  upper/hair_front.png・hair_back.png・hair_acc.png、あれば hair_tails.png（体の手前に垂れる髪）
  tails2/tails_back.png・tails_front.png … あれば、ツインテールを 2 重にする（後ろの束は体と腕の後ろ、前の細い房は肩の前）
  lower/look.png      … 脚を開いた全身（1024×1536）。位置合わせの基準
  lower/legs.png・skirt.png、あれば tail.png
avatar.json の cut.looks.<名前> を読む:
  sway … あれば、胸の揺れ（NatuPy）の設定の上書き。例 {"data": "635.07_bikini"}（支えの条件）
  name・about … 姿の呼び名と、ひとことの説明。label … { hair, acc, outfit } それぞれの中身の説明
  neck  … 首の線（これより上は、元の人物の頭）。着せ替えの姿のチョーカーの、上の端のすぐ上
  gloves … true なら、気をつけの手を、元の手を黒く塗り替えて作る（手袋）。false なら、元の人物の気をつけの手をそのまま使う
出力: <名前>_*.webp と、確認用の <名前>_check.jpg。avatar.json は、その名前の分を入れ直す（何度動かしても重ならない）"""
import json, sys
from pathlib import Path
import cv2, numpy as np
from PIL import Image

jf = Path(sys.argv[1]); spec = json.loads(jf.read_text()); look = Path(sys.argv[2]); out = Path(sys.argv[3]); spread0 = Path(sys.argv[4])
name = look.name; P = name + '_'; cut = spec['cut']; cfg = cut['looks'][name]; W, H = spec['size']; dx = cut['from']['dx']; mid = spec['face']['center'][0]
ys, xs = np.mgrid[:H, :W]
ell = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))
grow = lambda m, n: cv2.dilate(m.astype(np.uint8), ell(n)) > 0
shrink = lambda m, n: cv2.erode(m.astype(np.uint8), ell(n)) > 0
GREEN = (0, 255, 0)
rgba = lambda f: np.array(Image.open(f).convert('RGBA')); rgb = lambda f: np.array(Image.open(f).convert('RGB'))
gray = lambda im: cv2.GaussianBlur(cv2.cvtColor(im, cv2.COLOR_RGB2GRAY), (0, 0), 1.5).astype(np.float32)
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
save = lambda a, k: Image.fromarray(bleed(a)).save(out / f'{P}{k}.webp', quality=95, method=6)

def place(a, x):
    o = np.zeros((H, W, 3), np.uint8); o[:] = GREEN; h, w = a.shape[:2]; o[:h, x:x + w] = a; return o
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
def ecc(im, ref, mask, kind):
    M = np.eye(2, 3, dtype=np.float32)
    _, M = cv2.findTransformECC(gray(ref), gray(im), M, kind, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-6), mask.astype(np.uint8) * 255, 5); return M
warp = lambda im, M: cv2.warpAffine(im, M, (W, H), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderValue=GREEN)
person = lambda im: (im[..., 1].astype(np.int16) - np.maximum(im[..., 0], im[..., 2])) < 40

def snap(im, ref, what, erode=7):
    """描き直した絵を、元の絵の同じ物に合わせ直す（平行移動だけ）。合わなければ、届いたまま使う"""
    m = shrink(person(im), erode) & person(ref) & (np.abs(im.astype(np.int16) - ref.astype(np.int16)).max(axis=2) < 70)   # 元の絵と同じ物が見えている所だけで合わせる
    try:
        M = ecc(im, ref, m, cv2.MOTION_TRANSLATION); c = M[:, 2]
        if np.hypot(*c) > 8: raise ValueError(f'ずれが大きすぎる {c}')
        o = warp(im, M); d = np.abs(o.astype(np.int16) - ref.astype(np.int16)).mean(axis=2)[m].mean(); print(f'{what}: ずれ ({c[0]:+.1f}, {c[1]:+.1f})px、合わせた所の差 {d:.1f}'); return o
    except Exception as e:
        print(f'{what}: 合わせ直せず、届いたまま使う（{str(e)[:60]}）'); return im

def over(dst, srcs):
    o = dst.astype(np.float32)
    for s in srcs:
        a = s[..., 3:].astype(np.float32) / 255; o[..., :3] = o[..., :3] * (1 - a) + s[..., :3] * a; o[..., 3:] = o[..., 3:] + (255 - o[..., 3:]) * a
    return o.round().astype(np.uint8)

# ---- 絵を、広げた姿の枠に置く ----
bind = rgb(out.parent / 'bind.png'); assert bind.shape[:2] == (H, W)
LW = place(rgb(look / 'upper/look_wide.png'), 0)
up = lambda k: snap(place(rgb(look / f'upper/{k}.png'), 0), LW, k) if (look / f'upper/{k}.png').exists() else None
NH, HF, HB, HA, HT = up('nohair'), up('hair_front'), up('hair_back'), up('hair_acc'), up('hair_tails')
sp = place(rgb(spread0), dx); legs0 = person(sp) & person(bind) & (ys > 1075)
Ms = ecc(sp, bind, shrink(legs0, 5), cv2.MOTION_AFFINE); print(f'全身の絵の置き方: ずれ ({Ms[0, 2]:+.1f}, {Ms[1, 2]:+.1f})px、大きさ {np.sqrt(abs(np.linalg.det(Ms[:, :2]))):.3f} 倍')
full = lambda k: warp(place(rgb(look / f'lower/{k}.png'), dx), Ms) if (look / f'lower/{k}.png').exists() else None
LF = full('look'); LG = snap(full('legs'), LF, 'legs'); SK = snap(full('skirt'), LF, 'skirt'); TL = full('tail'); TL = snap(TL, LF, 'tail', 3) if TL is not None else None

# ---- 胴と頭 ----
base_body = rgba(out / 'bodyB.webp'); base_bust = rgba(out / 'bust.webp')[..., 3]; A = cut['arms']; T = key(NH); skirt = key(SK)
TB = key(snap(place(rgb(look / 'chest/chest.png'), 0), NH, 'chest')) if (look / 'chest/chest.png').exists() else T   # 胸を描き直した絵があれば、胴はそちらから
col = skirt[:, mid - 40:mid + 40, 3] > 128; sk_top = int(np.nonzero(col.any(axis=1))[0].min()); body_to = sk_top + cfg.get('under', 34)      # 帯の下まで、胴を残す
neck = cfg['neck']; inner = (xs >= min(a['cutX'] for a in A)) & (xs <= max(a['cutX'] for a in A))
body = np.zeros((H, W, 4), np.uint8); m = inner & (ys >= neck) & (ys < body_to); body[m] = TB[m]; m = ys < neck; body[m] = base_body[m]
# 首: 首の線で、元の人物の首の肌と、着せ替えの絵の首の肌の色が違うと、横一文字の段に見える。線の上 10px で、肌どうしの所だけ、なめらかに替える
skinlike = lambda im: (im[..., 3] > 200) & (im[..., 0] > 180) & (im[..., 1] > 130) & (im[..., 2] > 100) & (im[..., 0] >= im[..., 1]) & (im[..., 1] >= im[..., 2]) & (im[..., 0].astype(np.int16) - im[..., 2] < 110)
fade = inner & (ys >= neck - 10) & (ys < neck) & skinlike(base_body) & skinlike(TB)
k_f = ((ys - (neck - 10)) / 10.0)[..., None]
body[..., :3][fade] = (base_body[..., :3] * (1 - k_f) + TB[..., :3] * k_f).astype(np.uint8)[fade]
# 肩: 元の人物の胴と同じ、丸く閉じた形にする（腕の切り口の外側へ、元の胴の輪郭まで）。切り口でまっすぐ切ると、腕を下ろした立ち姿で、肩の上に四角い角と、透ける帯が出る
capm = ~inner & (ys >= neck) & (ys < body_to) & (base_body[..., 3] > 0) & (TB[..., 3] > 0)
body[capm] = TB[capm]; body[..., 3][capm] = np.minimum(TB[..., 3], base_body[..., 3])[capm]
bust = body.copy(); bust[..., 3] = (body[..., 3].astype(np.float32) * base_bust / 255).astype(np.uint8); bust[bust[..., 3] == 0] = 0   # 胸: 元の人物の胸の形のまま（大きさと位置を変えない）

# ---- 腕: 髪のない姿の絵から。肩のつけ根は、内側へぼかして胴に重ねる。ひじは、上腕の先と前腕の根元を、ひじを中心にした丸い形にする ----
arm = np.zeros((H, W, 4), np.uint8)
for a in A:
    s, cx, reach = a['side'], a['cutX'], a['reach']; outer = (xs - cx) * s > 0
    n, lab = cv2.connectedComponents(((T[..., 3] > 24) & outer).astype(np.uint8), connectivity=4); k = lab[a['seed'][1], a['seed'][0]]; assert k, f'seed {a["seed"]} が腕の上にない'
    m = lab == k; arm[m] = T[m]
    rows = np.nonzero(m[:, cx + s])[0]; yt, yb = rows.min(), rows.max(); d = (xs - cx) * -s
    band = (d >= 0) & (d < reach) & (ys >= yt - 14) & (ys <= yb + 4) & (T[..., 3] > 128)
    ext = T.copy(); ext[..., 3] = (T[..., 3] * np.clip(1 - d / reach, 0, 1) ** 1.2).astype(np.uint8); arm[band] = ext[band]
NAMES = ['upper', 'fore', 'hand']; L = {k: np.zeros_like(arm) for k in NAMES + ['wrist']}; joints = []
for a in A:
    side = (xs < mid) if a['side'] < 0 else (xs >= mid); m = (arm[..., 3] > 0) & side; s = []; info = []
    for j in a['joints']:
        d = np.array(j['dir'], float); d /= np.linalg.norm(d); t = (xs - j['at'][0]) * d[0] + (ys - j['at'][1]) * d[1]
        on = m & (np.abs(t) < 1.5); c = np.array([xs[on].mean(), ys[on].mean()]); r = np.hypot(xs[on] - c[0], ys[on] - c[1]).max()
        s.append(t); info.append({'at': [round(float(c[0]), 1), round(float(c[1]), 1)], 'r': round(float(r), 1)})
    seg = (s[0] > 0).astype(int) + (s[1] > 0).astype(int)
    disc = [m & (np.hypot(xs - i['at'][0], ys - i['at'][1]) < i['r'] - 1) for i in info]
    pick = (m & (seg == 0)) | disc[0]; L['upper'][pick] = arm[pick]
    pick = (m & (seg == 1)) | (disc[0] & (s[0] <= 0)) | (disc[1] & (s[1] < 3)); L['fore'][pick] = arm[pick]
    pick = disc[1] & (seg == 2); L['wrist'][pick] = arm[pick]                                                      # 手首ののりしろ（開いた手の付け根）。手と一緒に差し替える
    pick = m & (seg == 2); L['hand'][pick] = arm[pick]
    joints.append({'side': a['side'], 'joints': info})
parts = {'body': body, 'bust': bust, **L}
cut_src = {}; cut_span = {}   # 気をつけの手の、切り口のそばの上下の範囲（手の絵で測り、手首ののりしろにも使う）
for k in ('handRest', 'wristRest'):
    g = rgba(out / f'{k}.webp')
    if cfg.get('gloves'):   # 気をつけの手: 元の人物の手を、手袋の色に塗り替える（線と陰の明るさの比は残す）
        lum = g[..., :3].astype(np.float32).mean(axis=2, keepdims=True) / 255
        g[..., :3] = np.clip(np.array(cfg.get('gloveColor', [52, 48, 56])) * (0.25 + 1.05 * lum ** 1.6), 0, 255).astype(np.uint8)
    else:                   # 素手: 手首の切り口に、元の人物の腕おおいの縁の色（赤）が 1〜2 列残っている。腕おおいのない衣装では、手首を横切る赤い線に見えるので、消す
        red = (g[..., 3] > 0) & (g[..., 0].astype(np.int16) - g[..., 1] > 55); ok = (g[..., 3] > 128) & ~red; edge_red = np.zeros_like(red)
        for side in (xs < mid, xs >= mid):
            cols = np.nonzero((ok & side).any(axis=0))[0]
            if not len(cols): continue
            ex = cols.max() if side[0, 0] else cols.min()          # 手首の側の端（絵の左の手は右の端、右の手は左の端）
            edge_red |= red & side & (np.abs(xs - ex) <= 6)
        between = np.maximum.accumulate(ok, axis=0) & np.maximum.accumulate(ok[::-1], axis=0)[::-1]      # 上にも下にも、手の画素がある列の中
        fill_r = edge_red & between; g[..., :3][fill_r] = cv2.inpaint(np.ascontiguousarray(g[..., :3]), edge_red.astype(np.uint8) * 255, 3, cv2.INPAINT_TELEA)[fill_r]
        g[edge_red & ~between] = 0                                 # 手の外へ飛び出した分は、消す
        print(f'{k}: 手首の切り口の赤い縁 {int(edge_red.sum())}px（埋めた {int(fill_r.sum())}・消した {int((edge_red & ~between).sum())}）')
        # 切り口の 1〜2 列は、元の人物の腕おおいの縁の高さ（手首より上下に長い）で、線のとげになって腕の外へ出る。切り口のそばを、手首の上下の範囲に切りそろえる
        solid = g[..., 3] > 128; cutoff = np.zeros_like(solid)
        for si, side in enumerate((xs < mid, xs >= mid)):
            cols = np.nonzero((solid & side).any(axis=0))[0]
            if not len(cols): continue
            inward = -1 if side[0, 0] else 1; ex = cols.max() if side[0, 0] else cols.min()
            if k == 'handRest':
                rows = np.nonzero(solid[:, ex + inward * 9] & side[:, ex + inward * 9])[0]
                if len(rows): cut_span[si] = (int(rows.min()), int(rows.max()))
            if si not in cut_span: continue
            y0, y1 = cut_span[si]; near = side & (np.abs(xs - ex) <= 8)
            cutoff |= near & (g[..., 3] > 0) & ((ys < y0) | (ys > y1))
        g[cutoff] = 0
        # 切り口のそばの 10 列は、元の人物の腕おおいが落とす陰で、手首の側ほど赤く濃い。素肌の前腕の先と色が合わず、手首を横切る線に見える。
        # 手の内側の色（切り口から 10 列）から、前腕の先の色へ、なめらかに替える。前腕の先が肌の色でない所（リストバンドなど）は、触らない
        FS = skinlike(L['fore']); blended = 0
        for si, side in enumerate((xs < mid, xs >= mid)):
            if si not in cut_span: continue
            cols = np.nonzero((solid & side).any(axis=0))[0]
            if not len(cols): continue
            inward = -1 if side[0, 0] else 1; ex = cols.max() if side[0, 0] else cols.min(); y0, y1 = cut_span[si]
            near_f = [ex - inward * d for d in range(1, 11)]; on = L['fore'][:, near_f, 3] > 128                # 手の切り口の先の、前腕の 10 列
            if not on.any() or FS[:, near_f][on].mean() < 0.8: continue                                        # 鎖・リストバンドなどが手首にある衣装は、替えない（肌と飾りが混ざって、横じまになる。ゆめいろで起きた）
            # つなぎ目の縁: 手と前腕の、上下の範囲が 2〜3px ずれていると、手首の輪郭に段が見える。重なる範囲へ、どちらも 8 列かけて細らせる
            fr = np.nonzero(L['fore'][:, ex - inward * 3, 3] > 128)[0]
            if len(fr):
                i0, i1 = max(y0, int(fr.min())), min(y1, int(fr.max()))
                for d in range(8):
                    w_t = 1 - d / 8; x = ex + inward * d; lo, hi = y0 + (i0 - y0) * w_t, y1 - (y1 - i1) * w_t
                    col = np.arange(H); g[(col < round(lo)) | (col > round(hi)), x] = 0
                    if k == 'handRest':                                                                    # 前腕は 1 回だけ（手の下にもぐる分と、手首の側の 8 列）
                        for x2 in {ex - inward * (d + 1), ex + inward * d}:
                            fc_ = np.nonzero(L['fore'][:, x2, 3] > 128)[0]
                            if not len(fc_): continue
                            a0, a1 = int(fc_.min()), int(fc_.max()); lo2, hi2 = a0 + max(0, i0 - a0) * w_t, a1 - max(0, a1 - i1) * w_t
                            L['fore'][(col < round(lo2)) | (col > round(hi2)), x2] = 0
                if k == 'handRest': print(f'handRest: つなぎ目の上下の範囲 手 {(y0, y1)}・前腕 {(int(fr.min()), int(fr.max()))} → {(i0, i1)} へ細らせた')
            fcols = [ex - inward * d for d in range(2, 6)]; fs = FS[:, fcols]; rows = np.nonzero(fs.any(axis=1))[0]
            if len(rows) < 10: continue
            f0, f1 = int(rows.min()), int(rows.max()); fpx = L['fore'][:, fcols, :3].astype(np.float32)
            med = np.median(fpx[fs], axis=0); prof = np.tile(med, (H, 1))
            for y in rows: prof[y] = fpx[y][fs[y]].mean(axis=0)
            prof[f0:f1 + 1] = cv2.blur(prof[f0:f1 + 1][None], (9, 1))[0]                                       # 行ごとの色を、上下にならす（しまを作らない）
            if k == 'handRest': cut_src[si] = g[:, ex + inward * 10, :3].astype(np.float32).copy()   # 手の内側の色は、手の絵で測る（手首ののりしろは丸く、10 列先が透明な行がある）
            src = cut_src[si]
            for d in range(10):
                x = ex + inward * d; w_f = 1 - d / 10
                for y in range(y0 + 2, y1 - 1):
                    fy = min(f1, max(f0, int(round(f0 + (y - y0) * (f1 - f0) / max(1, y1 - y0)))))
                    if g[y, x, 3] > 128: g[y, x, :3] = np.clip((1 - w_f) * src[y] + w_f * prof[fy], 0, 255).astype(np.uint8); blended += 1
        print(f'{k}: 切り口のそばを、前腕の先の色へなめらかに替えた {blended}px')
        print(f'{k}: 切り口のとげ {int(cutoff.sum())}px を消した（上下の範囲 {cut_span}）')
    g[g[..., 3] == 0] = 0; parts[k] = g

# ---- 脚・スカート・尾・髪 ----
legs = key(LG); legL = legs.copy(); legL[:, mid:] = 0; legR = legs.copy(); legR[:, :mid] = 0
parts.update({'legL': legL, 'legR': legR, 'skirt': skirt, 'hairFront': key(HF), 'hairBack': key(HB), 'hairAcc': key(HA)})
if HT is not None: parts['tails'] = key(HT)
# ツインテールを 2 重に描き分けた絵（tails2/）があれば、後ろの束（腕と体の後ろ）と、前の細い房（肩の前）に分ける。腕は、その間を通る
T2 = look / 'tails2'
if (T2 / 'tails_back.png').exists() and (T2 / 'tails_front.png').exists():
    tb = place(rgb(T2 / 'tails_back.png'), 0); parts['tails'] = key(snap(tb, HT, 'tails_back') if HT is not None else tb)
    parts['tailsFront'] = key(place(rgb(T2 / 'tails_front.png'), 0))   # 細い房は、合わせる相手がないので、届いたままの位置
if TL is not None: parts['tail'] = key(TL)
for k, v in parts.items(): save(v, k)

# ---- 数値: 揺れる所と骨を、絵から測る ----
def box_of(a, pad=0):
    m = a[..., 3] > 128; x = np.nonzero(m.any(axis=0))[0]; y = np.nonzero(m.any(axis=1))[0]; return [int(x.min()) - pad, int(y.min()) - pad, int(x.max()) + pad, int(y.max()) + pad]
def chain_down(m, n=4):
    """下へ垂れる物の、中心の線（上から下へ n 点）"""
    y = np.nonzero(m.any(axis=1))[0]; y0, y1 = int(y.min()), int(y.max()); pts = []
    for t in np.linspace(0.03, 0.97, n):
        yy = int(y0 + (y1 - y0) * t); row = np.nonzero(m[max(y0, yy - 10):yy + 11].any(axis=0))[0]; pts.append([int(np.median(row)), yy])
    return pts
HANG = [["headR", -0.75], ["neckR", -0.75], ["chestR", -0.75], ["spineR", -0.75], ["rootR", -0.75]]   # 頭や体が傾いても、ほぼまっすぐ下がる
ST = lambda slot: f'{slot}/{name}'
bones, soft, new = [], [], []
add = lambda k, slot, **kw: new.append({'id': P + k, 'img': P + k, 'set': ST(slot), **kw})
add('legL', 'outfit', z=1, bones=['hips', 'legL', 'footL']); add('legR', 'outfit', z=1.1, bones=['hips', 'legR', 'footR'])
if 'tail' in parts:
    m = parts['tail'][..., 3] > 128; py, px = np.nonzero(m); root = np.argmin(np.hypot(px - mid, py - 800)); dist = np.hypot(px - px[root], py - py[root]); pts = []
    for q in (0, 0.35, 0.7, 1):
        near = np.abs(dist - dist.max() * q) < 14; pts.append([int(np.median(px[near])), int(np.median(py[near]))])
    add('tail', 'outfit', z=0.5, bones=['hips']); soft.append({'id': P + 'tail', 'chain': pts, 'r': 46, 'bone': 'hips', 'anchor': pts[0], 'on': ['hips'], 'k': 34, 'c': 3.2, 'gain': 1.0, 'max': 22, 'part': P + 'tail', 'set': ST('outfit')})
add('body', 'outfit', z=2, bones=['hips', 'spine', 'chest', 'neck', 'head', 'shoulderL', 'shoulderR'], tint='hair', tintBox=[620, 90, 912, 236])
add('upper', 'outfit', z=3, bones=['shoulderL', 'armL.upper', 'shoulderR', 'armR.upper'])
add('bust', 'outfit', z=4, bones=['spine', 'chest'], follow='@body')
add('skirt', 'outfit', z=6, bones=['hips', 'spine'], follow='@body')
add('fore', 'outfit', z=7, bones=['armL.fore', 'armR.fore']); add('hand', 'outfit', z=8, bones=['handL', 'handR'], show='open'); add('wrist', 'outfit', z=7.1, bones=['armL.fore', 'armR.fore'], show='open')
add('wristRest', 'outfit', z=7.1, bones=['armL.fore', 'armR.fore'], show='rest'); add('handRest', 'outfit', z=8, bones=['handL', 'handR'], show='rest')
sb = box_of(skirt); soft.append({'id': P + 'skirt', 'box': [sb[0] - 8, body_to, sb[2] + 8, sb[3]], 'bone': 'hips', 'anchor': [mid, sk_top + 30], 'on': ['hips', 'spine'], 'k': 55, 'c': 6, 'gain': 0.8, 'max': 14, 'gainY': 0.6, 'part': P + 'skirt', 'set': ST('outfit')})
hb, hf = box_of(parts['hairBack']), box_of(parts['hairFront']); long_hair = hb[3] > 520
add('hairBack', 'hair', z=1.9, bones=['head', P + 'long'] if long_hair else ['head'], tint='hair', tintAll=True)
add('hairFront', 'hair', z=2.3, bones=['head'], tint='hair', tintAll=True)
soft.append({'id': P + 'hairF', 'box': [hf[0] - 6, 196, hf[2] + 6, hf[3]], 'bone': 'head', 'anchor': [mid, 200], 'on': ['head'], 'k': 75, 'c': 7, 'gain': 0.55, 'max': 6, 'gainY': 0.2, 'part': P + 'hairFront', 'set': ST('hair')})
if long_hair:   # 長い後ろ髪: 頭から下がる骨に付け、先ほど大きく揺らす
    bones.append({'id': P + 'long', 'parent': 'head', 'a': [mid, 400], 'b': [mid, hb[3] - 20], 'r': 170, 'z': 1.9, 'pivot': [mid, 340], 'rot': HANG, 'set': ST('hair')})
    soft.append({'id': P + 'hairB', 'box': [hb[0] - 6, 260, hb[2] + 6, hb[3]], 'bone': 'head', 'anchor': [mid, 260], 'k': 30, 'c': 3.6, 'gain': 0.9, 'max': 26, 'gainY': 0.25, 'part': P + 'hairBack', 'set': ST('hair')})
else:
    soft.append({'id': P + 'hairB', 'box': [hb[0] - 6, 196, hb[2] + 6, hb[3]], 'bone': 'head', 'anchor': [mid, 200], 'on': ['head'], 'k': 48, 'c': 5, 'gain': 0.45, 'max': 6, 'gainY': 0.2, 'part': P + 'hairBack', 'set': ST('hair')})
if 'tails' in parts:   # 体の手前に垂れる髪（ツインテール）: 左右に、結び目から下がる骨を 1 本ずつ
    ids = []
    for sd, m in (('L', (parts['tails'][..., 3] > 128) & (xs < mid)), ('R', (parts['tails'][..., 3] > 128) & (xs >= mid))):
        c = chain_down(m); b = P + 'tail' + sd; ids.append(b)
        bones.append({'id': b, 'parent': 'head', 'a': c[0], 'b': c[-1], 'r': 90, 'z': 3.2, 'pivot': c[0], 'rot': HANG, 'set': ST('hair')})
        soft.append({'id': b, 'chain': c, 'r': 80, 'bone': 'head', 'anchor': c[0], 'on': [b], 'k': 46 if sd == 'L' else 40, 'c': 4.4 if sd == 'L' else 4, 'gain': 0.9, 'max': 20, 'part': P + 'tails', 'set': ST('hair')})
    if 'tailsFront' in parts:   # 2 重: 後ろの束は、体と腕の後ろ。前の細い房は、後ろの束に付いて動き（同じ骨・同じ揺れ）、胸と上腕の手前
        add('tails', 'hair', z=1.95, bones=ids, tint='hair', tintAll=True); add('tailsFront', 'hair', z=5, bones=ids, follow=P + 'tails', tint='hair', tintAll=True)
    else: add('tails', 'hair', z=5, bones=ids, tint='hair', tintAll=True)
add('hairAcc', 'acc', z=2.4, bones=['head'], follow='@front')
hair_px = parts['hairFront'][shrink(parts['hairFront'][..., 3] > 200, 5)][:, :3].astype(np.float32); bright = hair_px[hair_px.sum(axis=1) > np.percentile(hair_px.sum(axis=1), 60)]
color = [int(v) for v in np.median(bright, axis=0)]

# ---- avatar.json に入れ直す ----
mine = lambda x: isinstance(x.get('set'), str) and x['set'].endswith('/' + name)
spec['parts'] = [x for x in spec['parts'] if not mine(x)] + new
spec['bones'] = [x for x in spec['bones'] if not mine(x)] + bones
spec['soft'] = [x for x in spec['soft'] if not mine(x)] + soft
for x in spec['parts']:   # 元の人物の気をつけの手から、この衣装の札を外す（前の版では、素手の衣装が、元の人物の手をそのまま使っていた）
    if x['id'] in ('handRest', 'wristRest'):
        s = [t for t in ([x['set']] if isinstance(x.get('set'), str) else x.get('set', ['outfit/base'])) if t != ST('outfit')]; x['set'] = s   # どの衣装も、自分の気をつけの手を持つ（手袋か、手首の切り口を直した素手）
Wd = spec.setdefault('wardrobe', {'hair': {}, 'acc': {}, 'outfit': {}}); lb = cfg['label']
Wd['hair'][name] = {'label': cfg['name'], 'note': lb['hair'], 'front': P + 'hairFront', 'color': color}; Wd['acc'][name] = {'label': cfg['name'], 'note': lb['acc']}; Wd['outfit'][name] = {'label': cfg['name'], 'note': lb['outfit'], 'body': P + 'body', 'bust': P + 'bust', **({'sway': cfg['sway']} if cfg.get('sway') else {})}
spec.setdefault('looks', {})[name] = {'name': cfg['name'], 'note': cfg['about']}
jf.write_text(json.dumps(spec, ensure_ascii=False) + '\n')

# ---- 確認: パーツを重ねた姿と、届いた絵 ----
bg = np.zeros((H, W, 4), np.uint8); bg[..., :3] = (150, 150, 165); bg[..., 3] = 255
g = lambda k: parts.get(k, np.zeros_like(bg))
order = [g('tail'), legL, legR, g('hairBack')] + ([g('tails'), body, g('hairFront'), g('hairAcc'), L['upper'], bust, g('tailsFront')] if 'tailsFront' in parts else [body, g('hairFront'), g('hairAcc'), L['upper'], bust, g('tails')]) + [skirt, L['fore'], L['hand']]
one = lambda Ls: over(bg, Ls)[..., :3]; half = lambda a: cv2.resize(a, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
ref = np.where((ys < 700)[..., None], LW, LF)
Image.fromarray(np.hstack([half(one(order)), half(one([body, L['upper'], L['fore'], L['hand'], legL, legR])), half(one([g('hairBack'), g('hairFront'), g('hairAcc'), g('tails'), bust, skirt, g('tail')])), half(ref)])).save(out / f'{P}check.jpg', quality=88)
print(f'{name}: 首の線 y={neck}、帯の上 y={sk_top}、胴の下の端 y={body_to}、髪の色 {color}、長い後ろ髪 {long_hair}、関節 {json.dumps(joints)}')
print('パーツ', {k: int((v[..., 3] > 128).sum()) for k, v in parts.items()})
