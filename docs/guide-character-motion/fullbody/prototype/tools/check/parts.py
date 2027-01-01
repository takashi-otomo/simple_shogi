"""パーツの絵の、静的な検査。画面を動かさずに、絵のファイルと数値（avatar の JSON）だけを見る。
使い方: python parts.py <avatar の JSON> <parts のフォルダー> [--out 結果の.json]
  結果は JSON（run.mjs の --with で、報告に足せる形）。--out が無ければ標準出力に出す。合否の表は標準エラーに出す。不合格が 1 つでもあれば、終了コード 1
検査の項目と基準: tools/check/README.md"""
import json, sys
from pathlib import Path
import numpy as np
import cv2
from PIL import Image

GREEN_OVER = 12        # g − max(r, b) が、これより大きい画素を「緑」と数える
GREEN_MAX = 0.01       # 輪郭の帯のうち、緑の割合の上限
BLACK_MAX = 0.05       # 輪郭のすぐ外の、透明な画素のうち、黒 (0,0,0) の割合の目安（判定には使わない）
BAND = 2               # 輪郭の帯の幅（画素）
SHOULDER_COVER = 0.97  # 着せ替えの胴が、元の胴の肩（腕の切り口の両側）を覆う割合の下限
BUST_IOU = 0.97        # 胸のパーツの、不透明な範囲の重なり（IoU）の下限
FACE_DIFF = 2.0        # 顔の範囲の、色の差の平均の上限（0〜255）
SOLID = 128            # 「不透明」と数えるα（これより大きい）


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
