"""mesh-avatar-studio で作ったアバターを、1 つの HTML にまとめる。使い方: python3 build.py <mesh-avatar-studio のフォルダー> <プロジェクト名>"""
import base64, io, sys
from pathlib import Path
from PIL import Image
here = Path(__file__).parent; mas = Path(sys.argv[1]); name = sys.argv[2]; proj = mas / 'projects' / name
av = (mas / 'projects' / f'{name}-nosource.mavatar').read_bytes()
def thumb(p, box=None, size=300):
    im = Image.open(p).convert('RGBA')
    if box: im = im.crop(box)
    im.thumbnail((size, size)); b = io.BytesIO(); im.save(b, 'WEBP', quality=82); return 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
def hair():
    src = Image.open(proj / 'source.png').convert('RGBA'); m = Image.open(proj / 'built/hairmask.png').convert('L')
    out = Image.new('RGBA', src.size, (0, 0, 0, 0)); out.paste(src, (0, 0), m); tmp = here / '_hair.png'; out.crop((520, 90, 1150, 900)).save(tmp); d = thumb(tmp); tmp.unlink(); return d
B = proj / 'built'
parts = [
  {'name': '本体（base）', 'note': '髪・顔・体・腕・脚が 1 枚。網を張って曲げる', 'src': thumb(B / 'base.png')},
  {'name': 'スカートを抜いた本体（base_cloth）', 'note': '隠れていた所は、ぼかしで埋めてある', 'src': thumb(B / 'base_cloth.png', (380, 950, 1290, 1700))},
  {'name': 'スカート（cloth_skirt）', 'note': '腰から裾へ、振り子で揺れる', 'src': thumb(B / 'cloth_skirt.png')},
  {'name': '髪の範囲（hairmask）', 'note': '房ごとの揺れが効く所。リボンと首の飾りも入った', 'src': hair()},
]
for i, side in ((0, '画面左'), (1, '画面右')):
    for k, label, note in (('ball', '目玉', '白目と虹彩'), ('lash', 'まつげ', '上まぶた。下げてまばたきにする'), ('low', '下まぶた', 'ほとんど空'), ('crease', '二重の線', 'まぶたの上の線')):
        parts.append({'name': f'{label}（{side}）', 'note': note, 'src': thumb(B / f'eye{i}_{k}.png')})
import json
t = (here / 'page.html').read_text()
t = t.replace('/*AVATAR_BASE64*/', base64.b64encode(av).decode()).replace('/*PARTS*/[]', json.dumps(parts, ensure_ascii=False))
t = t.replace('/*STANDALONE*/', (mas / 'packages/element/dist/standalone.js').read_text().replace('</script', '<\\/script')).replace('/*SIZE*/', f'{len(av) / 1e6:.1f} MB')
(here / 'index.html').write_text(t); print('index.html', round(len(t) / 1e6, 2), 'MB')
