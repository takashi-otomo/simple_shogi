"""絵・数値・仕組みを 1 つのファイル（index.html）にまとめる。
使い方: python3 build.py [placeholder|<art の下のフォルダー名>]
  placeholder: 仮の絵（placeholder/*.svg と rig/avatar.placeholder.json）
  それ以外   : art/<名前>/parts/{base,closed,smile}.webp と rig/avatar.<名前>.json"""
import base64, json, sys
from pathlib import Path

here = Path(__file__).parent
name = sys.argv[1] if len(sys.argv) > 1 else 'placeholder'
MIME = {'.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png'}
url = lambda f: f'data:{MIME[f.suffix]};base64,' + base64.b64encode(f.read_bytes()).decode()

if name == 'placeholder':
    files = {k: here / 'placeholder' / f'{k}.svg' for k in ('base', 'closed', 'smile')}
    note = '絵は、仕組みを試すための仮のもの（図形で描いた人物）です。元絵が決まったら、絵と数値（avatar.json）だけを差し替えます。'
else:
    parts = here / 'art' / name / 'parts'
    layers = [p['img'] for p in json.loads((here / 'rig' / f'avatar.{name}.json').read_text()).get('parts', [])]   # パーツに分けてあれば、元の絵は入れない
    painted = json.loads((here / 'rig' / f'avatar.{name}.json').read_text())['face'].get('painted', {})   # 描いた差分（目と口）。絵のあるものだけ入れる
    extra = sorted(set(painted.get('eyes', {}).values()) | set(painted.get('mouth', {}).get('use', {}).values()))
    files = {k: parts / f'{k}.webp' for k in (layers or ['base']) + ['closed', 'smile'] + extra if (parts / f'{k}.webp').exists()}
    note = (here / 'art' / name / 'note.txt').read_text().strip() if (here / 'art' / name / 'note.txt').exists() else ''
avatar = json.loads((here / 'rig' / f'avatar.{name}.json').read_text())
page = (here / 'rig' / 'page.html').read_text()
page = page.replace('/*AVATAR*/null', json.dumps(avatar, ensure_ascii=False))
page = page.replace('/*IMAGES*/null', json.dumps({k: url(f) for k, f in files.items()}))
page = page.replace("/*NOTE*/''", json.dumps(note, ensure_ascii=False))
sway = avatar.get('sway')   # 胸の揺れ（NatuPy）を使う人物だけ、式と係数を入れる
page = page.replace('/*SWAY*/', (here / 'rig' / 'sway.js').read_text() if sway else '')
# 係数は、名前ごとの表にして入れる。衣装ごとに支えの条件（sway.data）が違えば、その分も入れる
names = sorted({sway['data'], *sway.get('choices', []), *[o['sway']['data'] for o in avatar.get('wardrobe', {}).get('outfit', {}).values() if o.get('sway', {}).get('data')],
                *[f'{v}_{c}' for v in sway.get('volumes', []) for c in sway.get('conditions', [])]}) if sway else []
def packed(n):
    """係数を、有効数字 7 桁に丸めて詰め、文字列として入れる（36 件で 10 MB → 5.6 MB。使うものだけを、画面の側で読む）。
    丸めによる差は、同梱の正解の数値に対して最大 0.00007 mm（node tools/sway_check.js 7）。丸めない係数では、全件が合う"""
    def sig(o):
        if isinstance(o, float): return float('%.7g' % o)
        if isinstance(o, list): return [sig(v) for v in o]
        if isinstance(o, dict): return {k: sig(v) for k, v in o.items()}
        return o
    return json.dumps(json.dumps(sig(json.loads((here / 'third_party' / 'natupy' / 'data' / f'{n}.json').read_text())), separators=(',', ':')))
page = page.replace('/*SWAY_DATA*/null', '{' + ','.join(json.dumps(n) + ':' + packed(n) for n in names) + '}' if sway else 'null')
page = page.replace('/*RIG*/', (here / 'rig' / 'rig.js').read_text())
out = here / ('index.html' if name == 'placeholder' else f'index-{name}.html')
out.write_text(page)
print(out.name, f'{out.stat().st_size / 1024:.0f} KB')
