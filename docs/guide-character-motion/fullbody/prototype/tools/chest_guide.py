"""NatuPy の係数から、立っているときの胸の形（正面から見た輪郭と先端）を、絵の上の px に直す。

使い方: python3 -I tools/chest_guide.py <係数.json> <元絵> <出力の絵> <正中線 x> <原点 y> <1 m が何 px か>
出力: 目安の線を重ねた絵と、寸法（標準出力に JSON）
"""
import json, sys
from PIL import Image, ImageDraw

coef, src, out, cx, oy, S = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4]), float(sys.argv[5]), float(sys.argv[6])
pts = {k: v['rest'] for k, v in json.load(open(coef))['readout']['points'].items()}  # m。x: 正中から外へ、y: 上へ、z: 前へ


def hull(P):
    P = sorted(set(P))
    def half(seq):
        h = []
        for p in seq:
            while len(h) >= 2 and (h[-1][0] - h[-2][0]) * (p[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (p[0] - h[-2][0]) <= 0:
                h.pop()
            h.append(p)
        return h
    lo, up = half(P), half(reversed(P))
    return lo[:-1] + up[:-1]


front = hull([(p[0], p[1]) for p in pts.values()])
tip = pts['N3']
xs = [p[0] for p in pts.values()]; ys = [p[1] for p in pts.values()]; zs = [p[2] for p in pts.values()]
im = Image.open(src).convert('RGB'); d = ImageDraw.Draw(im)
info = {'scale_px_per_m': S, 'midline_x': cx, 'origin_y': oy, 'sides': {}}
for name, sg in (('L', 1), ('R', -1)):  # L: 人物の左（画面の右）
    poly = [(cx + sg * x * S, oy - y * S) for x, y in front]
    d.line(poly + [poly[0]], fill=(255, 0, 255), width=2)
    tx, ty = cx + sg * tip[0] * S, oy - tip[1] * S
    d.line([(tx - 7, ty), (tx + 7, ty)], fill=(0, 90, 255), width=2); d.line([(tx, ty - 7), (tx, ty + 7)], fill=(0, 90, 255), width=2)
    info['sides'][name] = {'tip': [round(tx), round(ty)], 'inner_x': round(cx + sg * min(xs) * S), 'outer_x': round(cx + sg * max(xs) * S)}
info.update(top_y=round(oy - max(ys) * S), bottom_y=round(oy - min(ys) * S), width_mm=round((max(xs) - min(xs)) * 1000, 1), height_mm=round((max(ys) - min(ys)) * 1000, 1),
            forward_mm=round(max(zs) * 1000, 1), width_px=round((max(xs) - min(xs)) * S), height_px=round((max(ys) - min(ys)) * S), forward_px=round(max(zs) * S),
            outer_to_outer_px=round(2 * max(xs) * S), tip_to_tip_px=round(2 * tip[0] * S))
im.save(out); print(json.dumps(info, ensure_ascii=False))
