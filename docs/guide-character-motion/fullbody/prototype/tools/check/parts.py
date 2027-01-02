"""パーツの絵の、静的な検査。画面を動かさずに、絵のファイルと数値（avatar の JSON）だけを見る。
使い方: python parts.py <avatar の JSON> <parts のフォルダー> [--out 結果の.json]
  結果は JSON（run.mjs の --with で、報告に足せる形）。--out が無ければ標準出力に出す。合否の表は標準エラーに出す。不合格が 1 つでもあれば、終了コード 1
検査の項目と基準: tools/check/README.md"""
import json, sys
from pathlib import Path
import numpy as np
import cv2
from PIL import Image
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from crumbs import CRUMB, bodies, crumbs

GREEN_OVER = 12        # g − max(r, b) が、これより大きい画素を「緑」と数える
GREEN_MAX = 0.01       # 輪郭の帯のうち、緑の割合の上限
BLACK_MAX = 0.05       # 輪郭のすぐ外の、透明な画素のうち、黒 (0,0,0) の割合の目安（判定には使わない）
BAND = 2               # 輪郭の帯の幅（画素）
SHOULDER_COVER = 0.97  # 着せ替えの胴が、元の胴の肩（腕の切り口の両側）を覆う割合の下限
BUST_IOU = 0.97        # 胸のパーツの、不透明な範囲の重なり（IoU）の下限
FACE_DIFF = 2.0        # 顔の範囲の、色の差の平均の上限（0〜255）
CRUMB_SEEN = 64         # かけらと数える濃さ（いちばん濃い所のα）。これ以下は、目に見えないので数えない
SOLID = 128            # 「不透明」と数えるα（これより大きい）
HAND_REST_MIN = 0.90   # 気をつけの手の長さ ÷ 開いた手の長さ の下限（短いと、指のない手袋のように見える。2027-01-01 に利用者が見つけた。直す前は 0.80）
HAND_REST_MAX = 1.15   # 同じく上限
WRIST_SPIKE_MAX = 3    # 素手の手首で、気をつけの手の切り口の列が、手の内側の列より上下に長い分の上限（画素。長いと、とげになって腕の外へ出る）
WRIST_STEP_MAX = 14    # 素手の手首で、気をつけの手の切り口のそばと、前腕の先の、色の差の上限（0〜255、いちばん差の大きい色の成分。大きいと、手首を横切る線に見える）
SLEEVE_CROSS = 0.5     # 上腕のパーツの、腕の切り口のそばが、肌でない（袖・フリル）割合。これより大きいと「袖が腕の切り口をまたぐ衣装」と数える
WRIST_EDGE_MAX = 2     # 素手の手首で、気をつけの手の切り口と、前腕の先の、上の縁・下の縁のずれの上限（画素。大きいと、手首の輪郭に段が見える）
BUST_SLEEVE_MAX = 60   # 袖のある衣装で、胸のパーツの外側の縁と、袖の、明るさの差の上限（0〜255。大きいと、袖の上に胸が乗って、鳩胸のように見える）

LOOSE = 400            # 前髪のパーツで、これより小さい離れたかたまりを、線の残りと数える（画素。前の髪飾りの輪郭の線が、頭の外と首の横に浮いていた。2027-01-02）


def waist_gap(body, skirt):
    """おなかと帯のあいだの、透けるすき間（縦の画素の数の最大）。体の真ん中の 120 列で、胴とスカートを重ねた絵の、上下を絵にはさまれた透明な所を数える"""
    a = np.maximum(body[..., 3], skirt[..., 3]) > SOLID; top = int(np.flatnonzero((skirt[..., 3] > SOLID).any(axis=1))[0]); mid = body.shape[1] // 2 - 2; worst = 0
    for x in range(mid - 60, mid + 60):
        col = a[top - 40:top + 90, x]; on = np.flatnonzero(col)
        if len(on): worst = max(worst, int((~col[on[0]:on[-1]]).sum()))
    return worst


def skinlike(im):
    r, g, b = (im[..., i].astype(np.int16) for i in range(3))
    return (im[..., 3] > 200) & (r > 180) & (g > 130) & (b > 100) & (r >= g) & (g >= b) & (r - b < 110) & (r - b > 22)   # r − b > 22: 桃色がかった白い布を、肌と数えない


def span(mask, x):
    rows = np.nonzero(mask[:, x])[0]
    return (int(rows.min()), int(rows.max())) if len(rows) else None


def hand_metrics(rest, open_, fore, cover=None):
    """気をつけの手（rest）・開いた手（open_）・前腕（fore）の絵から、左右それぞれ、長さの比・素手か・切り口のとげ・色の段を測る"""
    H, W = rest.shape[:2]; xs = np.mgrid[:H, :W][1]; out = []
    for left in (True, False):
        side = (xs < W // 2) if left else (xs >= W // 2); inward = -1 if left else 1          # inward: 手首から指先へ向かう向き
        R = (rest[..., 3] > SOLID) & side; O = (open_[..., 3] > SOLID) & side; F = (fore[..., 3] > SOLID) & side
        rc, oc, fc = (np.nonzero(m.any(axis=0))[0] for m in (R, O, F))
        if not len(rc) or not len(oc) or not len(fc): out.append(None); continue
        ex = int(rc.max() if left else rc.min()); m = dict(side='左' if left else '右', rest=int(rc.max() - rc.min() + 1), open=int(oc.max() - oc.min() + 1))
        m['ratio'] = m['rest'] / m['open']
        near = [ex - inward * d for d in range(1, 11)]; on = F[:, near]                                  # 手の切り口の先の、前腕の 10 列
        fskin = skinlike(fore)[:, near][on].mean() if on.any() else 0.0
        covered = cover is not None and on.any() and (cover[:, near] & on).sum() / on.sum() > 0.3        # ほかのパーツ（腕おおいなど）が、そこを覆っている
        m['bare'] = bool(fskin >= 0.8 and not covered); fcols = [ex - inward * d for d in range(2, 6)]
        inner = span(R, ex + inward * 9)
        if inner is None: out.append(m); continue
        edge = [span(R, ex + inward * d) for d in range(3)]
        m['spike'] = max((e[1] - e[0]) for e in edge if e) - (inner[1] - inner[0])
        he, fe_ = span(R, ex), span(F, ex - inward * 3)
        if he and fe_: m['edge'] = max(abs(he[0] - fe_[0]), abs(he[1] - fe_[1]))
        rows = slice(inner[0] + 3, inner[1] - 2); rp = np.concatenate([rest[rows, ex + inward * d][R[rows, ex + inward * d]] for d in range(4)])
        fs = skinlike(fore) & F; fp = np.concatenate([fore[fs[:, x], x] for x in fcols]) if any(fs[:, x].any() for x in fcols) else np.zeros((0, 4), np.uint8)
        m['step'] = float(np.abs(rp[:, :3].astype(np.float32).mean(axis=0) - fp[:, :3].astype(np.float32).mean(axis=0)).max()) if len(rp) and len(fp) else None
        out.append(m)
    return out


def sleeve_metrics(upper, bust, arms):
    """上腕（upper）と胸（bust）の絵から、左右それぞれ、袖が腕の切り口をまたぐ割合と、胸の外側の縁と袖の明るさの差を測る"""
    H, W = upper.shape[:2]; ys, xs = np.mgrid[:H, :W]; out = []
    lum = lambda px: float(np.median(px[:, :3].astype(np.float32).mean(axis=1))) if len(px) else None   # 明るさの中央値（フリルの白や、線の黒に引かれない）
    for a in arms:
        cx, sy, s = a['cutX'], a['seed'][1], a['side']
        band = (upper[..., 3] > SOLID) & ((xs - cx) * s >= 2) & ((xs - cx) * s <= 16) & (ys > sy - 70) & (ys < sy + 25)   # 腕の側の、切り口から 2〜16px・腋より上
        cloth = band & ~skinlike(upper); m = dict(side='左' if s < 0 else '右', cross=float(cloth.sum() / max(1, band.sum())))
        B = (bust[..., 3] > SOLID) & ((xs < W // 2) if s < 0 else (xs >= W // 2)); edge = np.zeros_like(B)
        for y in np.nonzero(B.any(axis=1))[0]:
            c = np.nonzero(B[y])[0]; c = c[:8] if s < 0 else c[-8:]; edge[y, c] = True                                   # 行ごとに、外側の 8 画素
        by = np.nonzero(B.any(axis=1))[0]; d0, d1 = (int(by.min()) - sy, int(by.max()) - sy) if len(by) else (0, 0)       # 胸の高さ（肩からの距離）
        # 腕を下ろすと、肩から d だけ離れた上腕が、肩から d だけ下（胸の高さ）に来る。胴の側を向くのは、広げた姿での腕の下半分
        beside = (upper[..., 3] > SOLID) & ((xs - cx) * s >= max(20, d0)) & ((xs - cx) * s <= d1) & (ys >= sy) & ~skinlike(upper)
        lb, ls = lum(bust[edge]), lum(upper[beside])
        m['contrast'] = abs(lb - ls) if lb is not None and ls is not None else None
        out.append(m)
    return out


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    out = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else None
    if out in args: args.remove(out)
    if len(args) != 2: sys.exit(__doc__)
    av, folder = json.loads(Path(args[0]).read_text()), Path(args[1])
    W, H = av['size']
    checks, tables = [], []
    add = lambda title, value, criterion, ok, note='', look='': checks.append(dict(group='絵（静的）', look=look, title=title, value=value, criterion=criterion, ok=ok, note=note))
    kernel = np.ones((2 * BAND + 1, 2 * BAND + 1), np.uint8)

    # 1. 数値が指す絵が、すべてあり、大きさが合っている
    parts = av.get('parts', [])
    painted = av.get('face', {}).get('painted', {})
    faces = sorted(set(painted.get('eyes', {}).values()) | set(painted.get('mouth', {}).get('use', {}).values()))
    names = list(dict.fromkeys(p['img'] for p in parts))
    images, missing, wrong, empty = {}, [], [], []
    for k in names + [f for f in faces if f not in names]:
        f = folder / f'{k}.webp'
        if not f.exists():
            (missing if k in names else []).append(k); continue
        im = Image.open(f)
        if im.size != (W, H) or im.mode != 'RGBA': wrong.append(f'{k}（{im.size[0]}×{im.size[1]} {im.mode}）'); continue
        images[k] = np.array(im)
        if k in names and not (images[k][..., 3] > SOLID).any(): empty.append(k)
    no_face = [f for f in faces if not (folder / f'{f}.webp').exists()]
    bad = [f'無い: {"・".join(missing)}'] * bool(missing) + [f'大きさか形式が違う: {"・".join(wrong)}'] * bool(wrong) + [f'中身が空: {"・".join(empty)}'] * bool(empty)
    add('数値が指すパーツの絵が、すべてある', ' / '.join(bad) if bad else f'パーツ {len(names)} 枚・表情の差分 {len(faces) - len(no_face)} 枚', f'全部あり、{W}×{H} の RGBA で、不透明な画素がある', not bad,
        f'表情の差分が無い: {"・".join(no_face)}（無ければ、線で描いた口と閉じた目を使う）' if no_face else '')

    # 2. 縁の緑の残り / 3. 透明な所の色（パーツごと）
    rows, worst_g, worst_b = [], ('', 0.0), ('', 0.0)
    for k in names:
        if k not in images: continue
        a = images[k]; al = a[..., 3]; clear = al == 0; shown = ~clear
        band = shown & (cv2.dilate(clear.astype(np.uint8), kernel) > 0)          # 透明な画素から BAND 画素以内の、透明でない画素
        halo = clear & (cv2.dilate(shown.astype(np.uint8), kernel) > 0)          # 透明でない画素から BAND 画素以内の、完全に透明な画素
        r, g, b = (a[..., i].astype(np.int16) for i in range(3))
        green = float(((g - np.maximum(r, b) > GREEN_OVER) & band).sum() / max(1, band.sum()))
        black = float(((r == 0) & (g == 0) & (b == 0) & halo).sum() / max(1, halo.sum()))
        if green > worst_g[1] or not worst_g[0]: worst_g = (k, green) if green >= worst_g[1] else worst_g
        if black > worst_b[1] or not worst_b[0]: worst_b = (k, black) if black >= worst_b[1] else worst_b
        rows.append([k, int(band.sum()), f'{green * 100:.2f}%', '合格' if green < GREEN_MAX else '不合格', int(halo.sum()), f'{black * 100:.2f}%', '参考' if black < BLACK_MAX else '参考（多い）'])
    over_g = [r[0] for r in rows if r[3] == '不合格']; over_b = [r[0] for r in rows if r[6] != '参考']
    add('縁の緑の残り（輪郭の帯のうち、緑の画素の割合）', f'最大 {worst_g[1] * 100:.2f}%（{worst_g[0]}）' + (f'。不合格 {len(over_g)} 枚: {"・".join(over_g)}' if over_g else f'。{len(rows)} 枚とも基準内'),
        f'どのパーツも {GREEN_MAX * 100:.0f}% 未満（帯 = 透明な画素から {BAND} 画素以内の、透明でない画素。緑 = g − max(r, b) > {GREEN_OVER}）', not over_g)
    left = {k: crumbs(images[k][..., 3], CRUMB_SEEN)[1] for k in bodies(av) if k in images}
    add('胴に、離れたかけらが残っていない（腕を上げると、脇の横の空中に浮く）', '・'.join(f'{k} {n} 個' for k, n in left.items()), f'どの胴も 0 個（{CRUMB} 画素より小さい、離れたかたまり）', not any(left.values()))
    # 髪飾りや服を替えたときに、目で見つかった不具合（2027-01-02）
    fronts = [k for k in dict.fromkeys(h.get('front', 'hairFront') for h in av.get('wardrobe', {}).get('hair', {}).values()) if k in images]
    if fronts:
        loose = {}
        for k in fronts:
            al = images[k][..., 3]; n, lab, stat, _ = cv2.connectedComponentsWithStats((al > 0).astype(np.uint8), connectivity=8); peak = np.zeros(n); np.maximum.at(peak, lab.ravel(), al.ravel())
            loose[k] = int(((stat[1:, 4] < LOOSE) & (peak[1:] > CRUMB_SEEN)).sum())
        add('前髪に、離れた細い線が残っていない（髪飾りを替えると、頭の外や首の横に浮いて見える）', '・'.join(f'{k} {n} 個' for k, n in loose.items()), f'どの髪も 0 個（{LOOSE} 画素より小さい、離れたかたまり）', not any(loose.values()))
    img_of = {p['id']: p['img'] for p in parts}
    for key, o in av.get('wardrobe', {}).get('outfit', {}).items():
        bk, sk = img_of.get(o.get('body', 'body')), img_of.get('skirt' if key == 'base' else f'{key}_skirt')
        if bk in images and sk in images:
            gap = waist_gap(images[bk], images[sk]); add('おなかと帯のあいだに、透けるすき間がない', f'{gap}px（{bk}.webp と {sk}.webp）', '0px（体の真ん中の 120 列で、絵にはさまれた透明な所）', gap == 0, look=key)
    add('透明な所の色（輪郭のすぐ外の、透明な画素のうち、黒の割合）', f'最大 {worst_b[1] * 100:.2f}%（{worst_b[0]}）' + (f'。{BLACK_MAX * 100:.0f}% 以上 {len(over_b)} 枚: {"・".join(over_b)}' if over_b else f'。{len(rows)} 枚とも {BLACK_MAX * 100:.0f}% 未満'),
        f'判定しない（参考。輪郭から {BAND} 画素以内の、完全に透明な画素の RGB が (0,0,0) の割合）', None,
        note='描くときは、絵を読み込む段で色に濃さを掛けている（UNPACK_PREMULTIPLY_ALPHA_WEBGL）ので、透明な画素の色は画面に出ない。WebP の保存（色を保つ設定なし）は、全部が透明な 8 画素のかたまりを黒にそろえるので、まっすぐな切り口（スカートの下の胴と脚）で黒が増える。値が大きく増えたら、切り口の形が変わった合図として見る')
    tables.append(dict(title='パーツごとの、縁の緑と、透明な所の黒', head=['パーツの絵', '帯の画素', '緑の割合', '判定', '外側の透明な画素', '黒の割合', '判定'], rows=rows))

    # 4. 胸の大きさ / 5. 顔（衣装ごとに、元の姿と比べる）
    outfits = av.get('wardrobe', {}).get('outfit', {})
    img_of = {p['id']: p['img'] for p in parts}
    base_key = 'base' if 'base' in outfits else next(iter(outfits), None)
    if base_key is None or len(outfits) < 2:
        add('胸の大きさと顔を、衣装で変えていない', '比べる衣装がない（wardrobe.outfit が 1 つ以下）', '—', None)
    else:
        label = lambda k: f'{outfits[k].get("label", k)}（{k}）'
        base_bust, base_body = img_of.get(outfits[base_key].get('bust', 'bust')), img_of.get(outfits[base_key].get('body', 'body'))
        rect = av.get('face', {}).get('rect')
        for k, o in outfits.items():
            if k == base_key: continue
            bust, body = img_of.get(o.get('bust', 'bust')), img_of.get(o.get('body', 'body'))
            # 胸: 不透明な範囲の重なり
            if bust in images and base_bust in images:
                m0, m1 = images[base_bust][..., 3] > SOLID, images[bust][..., 3] > SOLID
                iou = float((m0 & m1).sum() / max(1, (m0 | m1).sum()))
                add('胸の大きさを変えていない（不透明な範囲の重なり）', f'IoU {iou:.4f}（{bust}.webp と {base_bust}.webp。画素 {int(m1.sum())} と {int(m0.sum())}）', f'IoU {BUST_IOU} 以上', iou >= BUST_IOU, look=label(k))
            else:
                add('胸の大きさを変えていない（不透明な範囲の重なり）', f'比べる絵がない（{bust}・{base_bust}）', f'IoU {BUST_IOU} 以上', False, look=label(k))
            # 肩: 元の胴は、腕の切り口の外側まで、丸く閉じている。着せ替えの胴が、そこを覆っているか（切り口でまっすぐ切ると、立ち姿で、肩に段と透けが出る。2027-01-01 に目の検査で見つかった）
            arms = av.get('cut', {}).get('arms')
            if body in images and base_body in images and arms:
                ys_, xs_ = np.mgrid[:images[body].shape[0], :images[body].shape[1]]; b0 = images[base_body][..., 3] > SOLID; b1 = images[body][..., 3] > 24; res = []
                for a_ in arms:
                    cx_ = a_['cutX']; reg = b0 & (np.abs(xs_ - cx_) <= 30) & (ys_ > a_['seed'][1] - 70) & (ys_ < a_['seed'][1] + 25)   # 腋より下は入れない（胴の脇は、衣装ごとに幅が違ってよい）
                    res.append(float((reg & b1).sum() / max(1, reg.sum())))
                add('肩が丸く閉じている（元の胴の肩を、着せ替えの胴が覆う割合）', '・'.join(f'{v:.3f}' for v in res) + f'（{body}.webp と {base_body}.webp。腕の切り口の左右 30px・腋より上）', f'どちらの肩も {SHOULDER_COVER} 以上', min(res) >= SHOULDER_COVER, look=label(k))
            # 顔: 顔の範囲の、色の差の平均（透明な所は 0 として、α を掛けた色で比べる）
            if body in images and base_body in images and rect:
                x, y, w, h = (int(v) for v in rect)
                pre = lambda a: a[y:y + h, x:x + w, :3].astype(np.float32) * (a[y:y + h, x:x + w, 3:4].astype(np.float32) / 255)
                d = np.abs(pre(images[body]) - pre(images[base_body]))
                add('顔を変えていない（顔の範囲の、色の差の平均）', f'{float(d.mean()):.3f}（最大 {float(d.max()):.0f}。{body}.webp と {base_body}.webp、範囲 {x},{y} {w}×{h}）', f'{FACE_DIFF:g} 以下（0〜255）', float(d.mean()) <= FACE_DIFF, look=label(k))
            else:
                add('顔を変えていない（顔の範囲の、色の差の平均）', f'比べる絵か、顔の範囲（face.rect）がない（{body}・{base_body}）', f'{FACE_DIFF:g} 以下', False, look=label(k))

    # 6. 気をつけの手・素手の手首・袖と腕の切り口・胸の縁と袖（衣装ごと。2027-01-01 に、利用者と目の検査が見つけたもの）
    arms = av.get('cut', {}).get('arms')
    for k, o in outfits.items():
        pre = '' if k == base_key else f'{k}_'; lab = f'{o.get("label", k)}（{k}）'
        g = lambda name: images.get(img_of.get(pre + name))
        rest, open_, fore, upper, bust = g('handRest'), g('hand'), g('fore'), g('upper'), images.get(img_of.get(o.get('bust', 'bust')))
        if rest is None or open_ is None or fore is None:
            add('気をつけの手の長さ（開いた手と比べる）', f'比べる絵がない（{pre}handRest・{pre}hand・{pre}fore）', f'{HAND_REST_MIN}〜{HAND_REST_MAX}', None, look=lab)
        else:
            own = {pre + n for n in ('handRest', 'hand', 'fore', 'wrist', 'wristRest', 'upper')} | {o.get('body', 'body'), o.get('bust', 'bust')}
            tag = f'outfit/{k}'; cover = np.zeros(rest.shape[:2], bool)
            for p_ in parts:
                s_ = p_.get('set'); s_ = s_ if isinstance(s_, list) else [s_]
                if tag in s_ and p_['id'] not in own and p_['img'] in images: cover |= images[p_['img']][..., 3] > SOLID
            hm = [m for m in hand_metrics(rest, open_, fore, cover) if m]
            add('気をつけの手の長さ（開いた手と比べる）', '・'.join(f'{m["side"]} {m["ratio"]:.2f}（{m["rest"]}px ÷ {m["open"]}px）' for m in hm), f'どちらの手も {HAND_REST_MIN}〜{HAND_REST_MAX}',
                bool(hm) and all(HAND_REST_MIN <= m['ratio'] <= HAND_REST_MAX for m in hm), look=lab)
            bare = [m for m in hm if m.get('bare') and 'spike' in m]
            if not bare:
                add('素手の手首の、切り口のとげと色の段', '手首が、腕おおい・手袋などで覆われている（前腕の先が肌の色でない）ので、測らない', '—', None, look=lab)
            else:
                add('素手の手首の、切り口のとげ（切り口の列が、手の内側より上下に長い分）', '・'.join(f'{m["side"]} {m["spike"]}px' for m in bare), f'どちらも {WRIST_SPIKE_MAX}px 以下', all(m['spike'] <= WRIST_SPIKE_MAX for m in bare), look=lab)
                ed = [m for m in bare if 'edge' in m]
                add('素手の手首の、縁の段（気をつけの手の切り口と、前腕の先の、上下の縁のずれ）', '・'.join(f'{m["side"]} {m["edge"]}px' for m in ed) or '測れない', f'どちらも {WRIST_EDGE_MAX}px 以下', bool(ed) and all(m['edge'] <= WRIST_EDGE_MAX for m in ed), look=lab)
                st = [m for m in bare if m.get('step') is not None]
                add('素手の手首の、色の段（気をつけの手の切り口のそばと、前腕の先の、色の差）', '・'.join(f'{m["side"]} {m["step"]:.1f}' for m in st) or '測れない', f'どちらも {WRIST_STEP_MAX} 以下（0〜255）',
                    bool(st) and all(m['step'] <= WRIST_STEP_MAX for m in st), look=lab)
        if upper is not None and bust is not None and arms:
            sm = sleeve_metrics(upper, bust, arms); crossing = [m for m in sm if m['cross'] > SLEEVE_CROSS]
            value = '・'.join(f'{m["side"]} {m["cross"]:.2f}' for m in sm)
            if not crossing:
                add('袖が、腕の切り口をまたいでいない（上腕の、切り口のそばが、肌でない割合）', value, f'どちらも {SLEEVE_CROSS} 以下（肩を出した衣装）', True, look=lab)
            else:
                has = bool(o.get('shoulderRest'))
                add('袖が、腕の切り口をまたいでいない（上腕の、切り口のそばが、肌でない割合）', value + ('。立ち姿の肩の絵（shoulderRest）がある' if has else '。**立ち姿の肩の絵がない**'),
                    f'どちらも {SLEEVE_CROSS} 以下。またぐ衣装は、立ち姿の肩の絵（wardrobe.outfit.<id>.shoulderRest）が要る', has, look=lab,
                    note='袖やフリルが腕の切り口をまたぐと、腕を下ろしたとき、腕の側の袖だけが回って下がり、胴の側に残った分が、肩の角と腋の破片になる（経緯の 41）。仕組みは、まだ立ち姿の肩の絵に対応していない')
                cs = [m for m in crossing if m.get('contrast') is not None]
                add('袖のある衣装で、胸の外側の縁と、袖の、明るさの差', '・'.join(f'{m["side"]} {m["contrast"]:.0f}' for m in cs) or '測れない', f'どちらも {BUST_SLEEVE_MAX} 以下（0〜255）',
                    bool(cs) and all(m['contrast'] <= BUST_SLEEVE_MAX for m in cs), look=lab, note='胸は、下ろした腕の手前に描く。縁が袖と大きく違う色だと、袖の上に胸が乗って見える（経緯の 42）')

    fails = [c for c in checks if c['ok'] is False]
    result = dict(name='parts.py', title='絵の静的な検査（parts.py）', avatar=str(args[0]), parts=str(folder), ok=not fails, checks=checks, tables=tables)
    text = json.dumps(result, ensure_ascii=False, indent=1)
    if out: Path(out).write_text(text)
    else: print(text)
    for c in checks:
        print(f'{"合格  " if c["ok"] is True else "不合格" if c["ok"] is False else "参考  "} {("[" + c["look"] + "] ") if c["look"] else ""}{c["title"]}: {c["value"]}', file=sys.stderr)
    print(f'絵の静的な検査: {"不合格" if fails else "合格"}（不合格 {len(fails)} / {len(checks)} 項目）', file=sys.stderr)
    sys.exit(1 if fails else 0)


if __name__ == '__main__':
    main()
