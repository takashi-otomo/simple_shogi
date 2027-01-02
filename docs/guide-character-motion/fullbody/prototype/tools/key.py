"""緑の背景を抜いて、透明な WebP にする（numpy なし、Pillow だけ）。
使い方: python3 tools/key.py <元の絵> <出力.webp> [基準の絵（位置合わせ用）]
基準の絵を渡すと、鼻とほおの明るさで ±6px のずれを測り、基準に合わせてから抜く"""
import sys
from PIL import Image, ImageChops, ImageStat

def key(im):
    r, g, b = im.convert('RGB').split()
    m = ImageChops.lighter(r, b)
    d = ImageChops.subtract(g, m)                      # 緑らしさ: g - max(r, b)
    alpha = d.point(lambda v: 255 - max(0, min(255, (v - 24) * 4)))
    g2 = ImageChops.darker(g, m)                       # 緑の照り返しを消す（人物に緑は使っていない前提）
    spill = d.point(lambda v: 255 if v > 6 else 0)
    g = Image.composite(g2, g, spill)
    return Image.merge('RGBA', (r, g, b, alpha))

def offset(im, ref, box):
    """box の中の明るさを比べて、ref に重なるずれ (dx, dy) を返す"""
    a = ref.convert('L').crop(box); best = None
    for dy in range(-6, 7):
        for dx in range(-6, 7):
            c = im.convert('L').crop((box[0] - dx, box[1] - dy, box[2] - dx, box[3] - dy))
            v = ImageStat.Stat(ImageChops.difference(a, c)).mean[0]
            if best is None or v < best[0]: best = (v, dx, dy)
    return best

if __name__ == '__main__':
    src, out = sys.argv[1], sys.argv[2]
    im = Image.open(src).convert('RGB')
    if len(sys.argv) > 4:
        ref = Image.open(sys.argv[3]).convert('RGB'); box = tuple(int(v) for v in sys.argv[4].split(','))
        if im.size != ref.size: print('大きさが違う', im.size, ref.size); im = im.resize(ref.size, Image.LANCZOS)
        v, dx, dy = offset(im, ref, box); print(f'ずれ ({dx}, {dy})  差 {v:.2f}')
        im = ImageChops.offset(im, dx, dy)
    k = key(im); k.save(out, lossless=False, quality=94, method=6)
    print(out, k.size)
