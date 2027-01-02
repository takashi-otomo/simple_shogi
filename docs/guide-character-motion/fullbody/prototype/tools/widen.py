"""絵の左右に余白を足したときに、avatar.json の座標をずらす（腕を真横に広げた姿は、元の幅に入らないため）。
使い方: python3 tools/widen.py <元の avatar.json> <出力> <左に足す幅 dx> <新しい幅>
cut（切り分けの数値）は写さない。広げた姿の切り分けは、出力の側に書く（tools/spread.py が読む）"""
import json, sys
from pathlib import Path
av = json.loads(Path(sys.argv[1]).read_text()); dx, W = int(sys.argv[3]), int(sys.argv[4])
pt = lambda p: [p[0] + dx, p[1]]; box = lambda b: [b[0] + dx, b[1], b[2] + dx, b[3]]
av['size'] = [W, av['size'][1]]; av.pop('cut', None)
for b in av['bones']:
    for k in ('a', 'b', 'pivot'):
        if k in b: b[k] = pt(b[k])
    if 'seed' in b: b['seed'] = [pt(p) for p in b['seed']]
s = av.get('sway')
if s: s['tips'] = {k: pt(v) for k, v in s['tips'].items()}; s['origin'] = pt(s['origin'])
f = av['face']; f['crop'] = box(f['crop']); f['center'] = pt(f['center']); f['rect'] = [f['rect'][0] + dx, *f['rect'][1:]]; f['eyes'] = [box(e) for e in f['eyes']]
if 'painted' in f and 'mouth' in f['painted']: f['painted']['mouth']['box'] = box(f['painted']['mouth']['box'])
if 'mouth' in f: f['mouth']['x'] += dx
for o in av.get('soft', []):
    if 'chain' in o: o['chain'] = [pt(p) for p in o['chain']]
    if 'anchor' in o: o['anchor'] = pt(o['anchor'])
    if 'box' in o: o['box'] = box(o['box'])
av['views'] = {k: [v[0] + dx, *v[1:]] for k, v in av['views'].items()}
Path(sys.argv[2]).write_text(json.dumps(av, ensure_ascii=False) + '\n')
