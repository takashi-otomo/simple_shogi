"""飾りを作り直すための下絵を作る: 頭・首・腰・太ももの飾りを消した、広げた姿（権利の確認の指摘。README の経緯 51・52）。
変える飾りを先に消してから画像生成に渡すのは、前の飾りの種類や並びが、そのまま残らないようにするため。参考の写真は使わない。
使い方: python -I tools/redo_clean.py <avatar.json> <split-upper> <parts（飾りを替える前のもの）> <出力のフォルダー> [ribbons]
  ribbons を付けると、スカートの両脇のリボンを残す（2 回目の直し。利用者の「以前のモチーフに」）
出力: clean_upper.png（1536×1024）・clean_legs.png（1024×1536。x は 256 から）・clean_full.png（確認用）と、透明な下地 under_*.png"""
import sys
from pathlib import Path
D = Path(sys.argv[4]); src = (Path(__file__).parent / 'split.py').read_text()
exec(src[:src.index("ref = wide(gen / 'base.png')")])          # 背景の抜き方・位置合わせは、split.py と同じものを使う
ref = wide(gen / 'base.png'); P = {n: rgba(out / f'{n}.webp') for n in ('hairBack', 'bodyB', 'hairFront', 'upperB', 'bust', 'braid', 'skirt', 'foreB', 'armcover', 'hand', 'wrist', 'legL', 'legR')}
f = spec['face']; (cx, cy), (rx, ry) = f['center'], f['radius']; R = f['rect']

# 前髪: 元の絵のまま残し、飾りの下だけを、飾りの無い絵で埋める。色は、かたまりごとに、まわりの髪に合わせる
# （1 枚まるごと替えると、ほおの毛先や前髪のすそに、描き足しの乱れと緑が出た。埋めただけだと、色の違うつぎはぎになった）
old = P['hairFront']; oa = rgba(out / 'hairAcc.webp')[..., 3] > 0
gf = wide(gen / 'hair_front.png'); m = shrink(key(gf)[..., 3] > 200, 13) & (ys < cy + 40)
GF = key(fit(gf, ref, m, 'hair_front.png', cv2.MOTION_TRANSLATION)); HF = old.copy(); n_, lab_ = cv2.connectedComponents(grow(oa, 9).astype(np.uint8))
for i_ in range(1, n_):
    hole = (lab_ == i_) & (GF[..., 3] > 200); ring = grow(lab_ == i_, 25) & ~(lab_ > 0) & (old[..., 3] > 250) & (GF[..., 3] > 250) & (old[..., 2] > 110) & (GF[..., 2] > 110)
    if ring.sum() < 40 or not hole.any(): continue
    fill_ = GF[..., :3].astype(np.float32) + np.median(old[ring][:, :3].astype(np.float32) - GF[ring][:, :3], axis=0)
    w = cv2.GaussianBlur((lab_ == i_).astype(np.float32), (0, 0), 2.5)[..., None] * 1.0; w[grow(oa, 5) & (lab_ == i_)] = 1
    both = hole & (old[..., 3] > 0) | hole; mix = np.clip(old[..., :3] * (1 - w) + fill_ * w, 0, 255); use = hole & (old[..., 3] > 0); HF[use, :3] = mix[use].round(); new = hole & (old[..., 3] == 0); HF[new, :3] = np.clip(fill_[new], 0, 255).round(); HF[hole, 3] = np.maximum(HF[hole, 3], GF[hole, 3])
inner = grow(oa, 9) & (HF[..., 3] > 0); g_ = HF[..., 1].astype(int); cap = HF[..., 0].astype(int) - 8; HF[inner, 1] = np.minimum(g_, np.maximum(cap, 0))[inner]   # 緑の残り

# 前の飾りの輪郭の、細い線の残り（髪の外や首の横に、離れて浮く）を消す
n_, lab_, st_, _ = cv2.connectedComponentsWithStats((HF[..., 3] > 0).astype(np.uint8), connectivity=8); bits = st_[:, cv2.CC_STAT_AREA] < 400; bits[0] = False
thin_ = (HF[..., 3] > 0) & ~grow(shrink(HF[..., 3] > 0, 5), 7) & (ys < cy + 20); HF[bits[lab_] | thin_] = 0; print('前髪から消した線', int((bits[lab_] | thin_).sum()), 'px')

# 首: 素体の首に替える（首輪と首飾りを消す）
SK = key(fit(wide(gen / 'skin.png'), ref, (xs > R[0] + 12) & (xs < R[0] + R[2] - 12) & (ys > R[1] + 40) & (ys < R[1] + R[3] - 6), 'skin.png（顔で）'))
body = P['bodyB'].copy(); box = np.zeros((H, W), np.float32); box[334:428, 708:824] = 1; box = cv2.GaussianBlur(box, (0, 0), 2)[..., None]
body = np.where((SK[..., 3:] > 0) & (box > 0.01), (body * (1 - box) + SK * box).round(), body).astype(np.uint8)

inbox = (xs > 706) & (xs < 826) & (ys > 332) & (ys < 440); body[inbox & (SK[..., 3] < 128) & (ys < 385)] = 0       # 首の外へ出ていた、首飾りの端
tank = inbox & (ys > 372) & (body[..., 3] > 0) & ((body[..., 0].astype(int) - body[..., 2] < 24) | (SK[..., 2] > 228))                        # 素体の白い肌着が見える所は、胸もとの肌の色にする
tone = np.median(body[388:396, 756:776, :3].reshape(-1, 3), axis=0); body[grow(tank, 5) & inbox & (ys > 372) & (body[..., 3] > 0), :3] = tone.round()
body[(ys > 652) & ((xs < 660) | (xs > 872))] = 0                       # 腰の脇の蝶結び（胴の側に残っていた分）

# スカート: 鎖・うさぎ・苺・星・ハートの留め具を消し、脇のリボンを切り落とす
sk = P['skirt'].copy(); X0, Y0, K = 542, 639, 620 / 353; px = lambda x, y: (x / K + X0, y / K + Y0); mid = 392 / K + X0
def col(y): return sk[int(y), :, :3]
u, v = (xs - X0) * K, (ys - Y0) * K                                 # 拡大した絵の座標で考える
seam = 297 - 57 * ((u - 388) / 258) ** 2; under = 100 - 30 * ((u - 392) / 185) ** 2   # 段の縫い目と、帯の下の端
mir = sk[:, np.clip((2 * mid - np.arange(W)).round().astype(int), 0, W - 1)]
bunny = (u > 165) & (u < 290) & (v > seam - 6) & (v < 300); sk[bunny] = mir[bunny]
panel = (v > under + 2) & (v < seam - 4) & (u > 207 - (v - 60) * 0.30) & (u < 580 + (v - 60) * 0.30)
Yc = np.median(sk[panel & (u > 330) & (u < 450) & (v > 190)][:, :3], axis=0); sk[panel] = (*Yc.round().astype(int), 255)
for y in range(int(30 / K + Y0), int(114 / K + Y0)):                 # 帯の真ん中は、両脇の色でつなぐ
    a, b = int(350 / K + X0), int(440 / K + X0); t = np.linspace(0, 1, b - a + 1)[:, None]; sk[y, a:b + 1] = (sk[y, a] * (1 - t) + sk[y, b] * t).round()
plain = (np.abs(u - 394) < 62) & (v > 64) & (v < 82); belt = np.median(sk[int(52 / K + Y0), int(360 / K + X0):int(430 / K + X0), :3], axis=0); sk[plain, :3] = belt.round()
inside = (u > 207 - (v - 60) * 0.303) & (u < 580 + (v - 60) * 0.303) & (v < 505); RIB = 'ribbons' in sys.argv[5:]; sk[~inside & (not RIB)] = 0; sk[(not RIB) & (v > 440) & ((u < 98) | (u > 688))] = 0
skinish = (sk[..., 0] > 215) & (sk[..., 1] > 150) & (sk[..., 1] < 232) & (sk[..., 2] > 150) & (v > 478); sk[skinish & (sk[..., 0].astype(int) - sk[..., 2] < 90) & (sk[..., 1].astype(int) - sk[..., 2] > 8)] = 0

# 脚: 帯とレースの輪を消す（上下のきれいな行の間を、脚の幅に合わせてつなぐ）
def wipe(a, y0, y1):
    a = a.copy(); ends = []
    for y in (y0, y1):
        x = np.flatnonzero(a[y, :, 3] > 128); ends.append((x[0], x[-1], a[y].astype(np.float32)))
    t_ = np.linspace(0, 1, 64)
    def row(e): l, r, c = e; q = l + (r - l) * np.linspace(0, 1, 400); return np.stack([np.interp(q, np.arange(W), c[:, i]) for i in range(4)], 1)
    A, B = row(ends[0]), row(ends[1])
    for y in range(y0 + 1, y1):
        t = (y - y0) / (y1 - y0); l = ends[0][0] * (1 - t) + ends[1][0] * t; r = ends[0][1] * (1 - t) + ends[1][1] * t; c = A * (1 - t) + B * t
        a[y] = 0; xx = np.arange(int(np.ceil(l)), int(r) + 1); q = (xx - l) / (r - l) * 399
        a[y, xx] = np.stack([np.interp(q, np.arange(400), c[:, i]) for i in range(4)], 1).round()
    return a
yy = lambda v: int(round(686 + v * 734 / 620))
legL, legR = wipe(P['legL'], yy(190), yy(292)), wipe(P['legR'], yy(190), yy(258))

full = over([legL, legR, P['hairBack'], body, HF, P['upperB'], P['bust'], P['braid'], sk, P['foreB'], P['armcover'], P['hand'], P['wrist']], np.dstack([np.zeros((H, W)), np.full((H, W), 255), np.zeros((H, W)), np.full((H, W), 255)]))[..., :3]
legs = over([legL, legR], np.dstack([np.zeros((H, W)), np.full((H, W), 255), np.zeros((H, W)), np.full((H, W), 255)]))[..., :3]
Image.fromarray(full).save(D / 'clean_full.png'); Image.fromarray(full[:1024]).save(D / 'clean_upper.png'); Image.fromarray(legs[:, 256:1280]).save(D / 'clean_legs.png')
for n, a in (('hairFront', HF), ('body', body), ('legL', legL), ('legR', legR)): Image.fromarray(a).save(D / f'under_{n}.png')
