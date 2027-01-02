"""胴の絵に残った、離れた小さなかけら（切り分けの残り）を消す。腕を上げると、脇の横の空中に浮いて見えるため。
使い方: python crumbs.py <avatar の JSON> <parts のフォルダー>"""
import json, sys
from pathlib import Path
import numpy as np
import cv2
from PIL import Image

CRUMB = 200   # これより小さい、離れたかたまりを、かけらと数える（画素）


def bodies(av):
    """胴として使う絵の名前（元の姿と、着せ替えの胴）"""
    ids = {'body', *(o.get('body', 'body') for o in av.get('wardrobe', {}).get('outfit', {}).values())}
    return sorted({p['img'] for p in av['parts'] if p['id'] in ids})


def crumbs(alpha, least=0):
    """かけらの範囲。least より濃い所が 1 つもないものは数えない"""
    n, label, stat, _ = cv2.connectedComponentsWithStats((alpha > 0).astype(np.uint8), connectivity=8)
    peak = np.zeros(n); np.maximum.at(peak, label.ravel(), alpha.ravel())
    small = (stat[:, 4] < CRUMB) & (peak > least); small[0] = False
    return small[label], int(small.sum())


if __name__ == '__main__':
    av, folder = json.loads(Path(sys.argv[1]).read_text()), Path(sys.argv[2])
    for name in bodies(av):
        f = folder / f'{name}.webp'; a = np.array(Image.open(f).convert('RGBA')); mask, n = crumbs(a[..., 3])
        if n: a[mask, 3] = 0; Image.fromarray(a).save(f, quality=95, method=6, exact=True)
        print(f'{name}: かけら {n} 個を消した')
