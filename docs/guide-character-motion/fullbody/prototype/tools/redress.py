"""作り直した飾り（頭・首・腰・太もも）を、元の姿のパーツに入れる（権利の確認の指摘。README の経緯 52）。
split.py のあと、braid_join.py の前に流す。替えるのは hairFront・hairAcc・bodyB（首もとと、腰の帯の裏）・skirt・legL・legR だけ。顔・胸・腕・三つ編みは触らない。
使い方: python -I tools/redress.py <avatar.json> <split-upper> <parts> <下地のフォルダー（redo_clean.py の under_*.png）> <Codex の絵のフォルダー>"""
import sys
from pathlib import Path
U, N = Path(sys.argv[4]), Path(sys.argv[5]); src = (Path(__file__).parent / 'split.py').read_text()
exec(src[:src.index("ref = wide(gen / 'base.png')")])          # 背景の抜き方・位置合わせは、split.py と同じもの
clean, look = wide(N / 'clean_upper.png'), wide(N / 'look.png'); f = spec['face']; (cx, cy), (rx, ry) = f['center'], f['radius']
# 新しい姿を、下絵に合わせる（変えていない顔・腕おおい・トップスで）
still = key(clean)[..., 3] > 250; still &= ((np.abs(ys - 430) < 34) & (np.abs(xs - cx) > 120)) | ((np.abs(xs - cx) < 70) & (ys > 470) & (ys < 640)) | ((np.abs(xs - cx) < 60) & (ys > cy) & (ys < cy + 70))
LK = fit(look, clean, still, 'look.png')
def piece(name, n=5):
    im = wide(N / name); return key(fit(im, LK, shrink(key(im)[..., 3] > 200, n), name, cv2.MOTION_TRANSLATION))
def on_look(p, n=5):
    """形は切り分けの絵、色は新しい姿の絵から取る。切り分けで描き変わった所は、そのまま使う"""
    o = p.copy(); inner = shrink(p[..., 3] > 250, n); near = np.abs(p[..., :3].astype(int) - LK.astype(int)).max(axis=2) < 40; m = inner & near; o[m, :3] = LK[m]; return o
take = lambda n: np.array(Image.open(U / f'under_{n}.png').convert('RGBA'))
body = take('body'); front = take('hairFront')
if (N / 'hair_acc.json').exists():
    # 髪飾りを、手前の毛束ごと、新しい姿の絵から切り出す（切り分けの絵は、毛束が途中で切れていた）。範囲は hair_acc.json（1536 の絵の座標）。髪と続く所は、縁をぼかしてつなぐ
    zone_ = np.zeros((H, W), np.uint8); cv2.fillPoly(zone_, [np.array(json.loads((N / 'hair_acc.json').read_text())['zone'], np.float32).round().astype(np.int32)], 255)
    acc = key(LK); soft = cv2.GaussianBlur(zone_.astype(np.float32), (0, 0), 1.0) / 255; acc[..., 3] = (acc[..., 3] * np.clip(soft * 2 - 0.5, 0, 1)).round().astype(np.uint8)
    n_, lab_, st_, _ = cv2.connectedComponentsWithStats((acc[..., 3] > 0).astype(np.uint8), connectivity=8); acc[lab_ != 1 + int(st_[1:, 4].argmax())] = 0
else: acc = on_look(piece('hair_acc.png'))
skirt = on_look(piece('skirt.png', 9))
# 帯の上の線に残る、灰紫の色むら（背景の緑を引いた名残）を、いちばん近い帯の色にそろえる
dull = (ys < 680) & (np.abs(xs - 766) < 104) & (skirt[..., 3] > 0) & (skirt[..., 2].astype(int) > skirt[..., 0].astype(int) - 45); good_ = (skirt[..., 3] > 250) & ~dull
_, near_ = cv2.distanceTransformWithLabels((~good_).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); tab = np.zeros((near_.max() + 1, 3), np.uint8); tab[near_[good_]] = skirt[good_][:, :3]; skirt[dull, :3] = tab[near_[dull]]
if (N / 'neck.png').exists():
    nk = on_look(piece('neck.png', 3)); a = nk[..., 3:].astype(np.float32) / 255
    body = np.dstack([(body[..., :3] * (1 - a) + nk[..., :3] * a), np.maximum(body[..., 3:], nk[..., 3:])]).round().astype(np.uint8)
low = ys > 652                                                   # 胴の下の端（帯の裏）: 新しいスカートの内側だけに残し、色も新しい帯にする
keep_ = np.zeros((H, W), bool); tone = np.median(body[640:650, 730:800, :3].reshape(-1, 3), axis=0).round()
for y in range(653, 690):                                        # 帯の左右の端の内側だけ。帯より上に見える所は、おなかの肌で続ける
    x = np.flatnonzero((skirt[y, :, 3] > 250) & (np.abs(xs[0] - 766) < 104))   # 両脇のリボンは数えない
    if len(x): keep_[y, x[0] + 3:x[-1] - 2] = True
skin_ = low & keep_ & (skirt[..., 3] < 250); belt_ = low & keep_ & ~skin_; body[low] = 0
body[skin_] = (*tone, 255); body[belt_] = skirt[belt_]
# 脚: 下絵の脚に合わせる（靴で）。輪郭は、新しい絵のもの
raw = np.array(Image.open(N / 'legs.png').convert('RGB')); assert raw.shape == (1536, 1024, 3), raw.shape
LG = np.zeros((H, W, 3), np.uint8); LG[:] = GREEN; LG[:, 256:1280] = raw; base = np.zeros((H, W, 3), np.uint8); base[:] = GREEN; base[:, 256:1280] = np.array(Image.open(N / 'clean_legs.png').convert('RGB'))
legs = key(fit(LG, base, (key(base)[..., 3] > 250) & (ys > 1060), 'legs.png'))
legs_l, legs_r = legs.copy(), legs.copy(); legs_l[:, 766:] = 0; legs_r[:, :766] = 0
for k, v in {'bodyB': body, 'hairFront': front, 'hairAcc': acc, 'skirt': skirt, 'legL': legs_l, 'legR': legs_r}.items():
    save(v, f'{k}.webp'); q = np.argwhere(v[..., 3] > 128); print(k, 'x', q[:, 1].min(), q[:, 1].max(), 'y', q[:, 0].min(), q[:, 0].max())
