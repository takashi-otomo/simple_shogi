"""測るための絵を作る: 範囲を切り出して拡大し、10px ごとの目盛りを重ねる。
使い方: python3 tools/ruler.py <絵> <出力> x0,y0,x1,y1 [倍率]"""
import sys
from PIL import Image, ImageDraw
im = Image.open(sys.argv[1]).convert('RGB'); x0, y0, x1, y1 = (int(v) for v in sys.argv[3].split(',')); k = int(sys.argv[4]) if len(sys.argv) > 4 else 4
c = im.crop((x0, y0, x1, y1)).resize(((x1 - x0) * k, (y1 - y0) * k), Image.LANCZOS); d = ImageDraw.Draw(c, 'RGBA')
step = 10 if k >= 3 else 50
for x in range((x0 // step + 1) * step, x1, step):
    big = x % (step * 5) == 0; d.line([((x - x0) * k, 0), ((x - x0) * k, c.size[1])], fill=(0, 0, 255, 150 if big else 50), width=1)
    if big: d.text(((x - x0) * k + 2, 2), str(x), fill=(0, 0, 200, 255))
for y in range((y0 // step + 1) * step, y1, step):
    big = y % (step * 5) == 0; d.line([(0, (y - y0) * k), (c.size[0], (y - y0) * k)], fill=(255, 0, 0, 150 if big else 50), width=1)
    if big: d.text((2, (y - y0) * k + 2), str(y), fill=(200, 0, 0, 255))
c.save(sys.argv[2], quality=90); print(c.size)
