"""基準の姿と、着せ替えの姿（横長）で、胴の幅を高さごとに比べる。腕の下（y=430 以降）だけ。使い方: chest_width.py <基準> <姿>"""
import sys
from PIL import Image
import numpy as np
def fg(p):
    a = np.array(Image.open(p).convert('RGB')).astype(int); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return (g - np.maximum(r, b)) < 60
A, B = fg(sys.argv[1]), fg(sys.argv[2])
def span(m, y):                       # 中心（x=768）から左右へ、人物が続く所まで
    row = m[y]; l = r = 768
    while l > 0 and row[l - 1]: l -= 1
    while r < len(row) - 1 and row[r + 1]: r += 1
    return l, r
for y in range(440, 600, 20):
    a, b = span(A, y), span(B, y); print(y, '基準', a, a[1] - a[0], ' 姿', b, b[1] - b[0], ' 差', (b[1] - b[0]) - (a[1] - a[0]))
