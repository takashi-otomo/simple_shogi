"""元の人物のパーツ・骨・揺れに、着せ替えの枠（set）を付け、着せ替えの姿の切り方（cut.looks）を、rig/outfits/<id>.json から書く（何度動かしてもよい）。
使い方: python3 tools/wardrobe_base.py rig/avatar.base1t.json"""
import json, sys
from pathlib import Path
p = Path(sys.argv[1]); av = json.loads(p.read_text())
SETS = {'hair/base': ['hairFront', 'hairBack', 'braid', 'braidL', 'braidR', 'hairF', 'hairB'], 'acc/base': ['hairAcc'],
        'outfit/base': ['legL', 'legR', 'body', 'upper', 'bust', 'skirt', 'fore', 'hand', 'wrist', 'armcover', 'charm']}
for key in ('parts', 'bones', 'soft'):
    for x in av[key]:
        for s, ids in SETS.items():
            if x['id'] in ids and not (key == 'bones' and s != 'hair/base'): x['set'] = s
for x in av['parts']:
    if x['id'] in ('handRest', 'wristRest') and 'set' not in x: x['set'] = ['outfit/base']
    if x['id'] == 'hairAcc': x['follow'] = '@front'
    if x['id'] in ('bust', 'skirt'): x['follow'] = '@body'
av['face']['part'] = '@body'; av['sway']['part'] = '@bust'
av['face']['turn'] = {'yaw': 2.2, 'pitch': 2.2}   # 顔の向きの大きさ（イトハの式に掛ける倍率）。顔の中心で、横 約 15px・縦 約 8px。瞳は、さらに約 5px 寄る
for x in av['parts']: x.pop('turn', None); x.pop('slide', None)   # 1 枚の面として曲げる（イトハと同じ）。パーツごとの差は付けない
av['sway'].update({'softness': 1.25, 'damping': 0.6, 'choices': ['635.07_none', '635.07_bikini', '635.07_bra', '635.07_sports'],
                   'volume': '635.07', 'volumes': ['100', '200', '300', '400', '534.21', '635.07', '743.54', '859.93', '984.55'], 'conditions': ['none', 'bikini', 'bra', 'sports']})   # 弾みを強める（利用者の注文）。支えの条件は、画面で 4 つから選べる
W = av.setdefault('wardrobe', {'hair': {}, 'acc': {}, 'outfit': {}})
W['hair']['base'] = {'label': 'ひだまり', 'note': '金の三つ編み', 'front': 'hairFront', 'color': None}; W['acc']['base'] = {'label': 'ひだまり', 'note': '髪に留めた駒と小さな翼の髪飾り'}; W['acc']['none'] = {'label': 'なし', 'note': '髪飾りなし'}
W['outfit']['base'] = {'label': 'ひだまり', 'note': '黄色のトップスと、段のフリルのスカート、両脇のリボンと駒の下げ物', 'body': 'body', 'bust': 'bust', 'sway': {'data': '635.07_bikini'}}   # 薄いチューブトップ: 支えは、NatuPy の「ビキニ」の条件
av['looks'] = {'base': {'name': 'ひだまり', 'note': '金の三つ編みと、黄色の衣装（元の姿）'}, **{k: v for k, v in av.get('looks', {}).items() if k != 'base'}}
av['tints']['hair']['colors'] = {'金': [250, 228, 182], **{k: v for k, v in av['tints']['hair']['colors'].items() if k != '金'}}
looks = {}   # 着せ替えの姿の切り方: rig/outfits/<id>.json（衣装ごとの仕様）から読む
for f in sorted((p.parent / 'outfits').glob('*.json')):
    s = json.loads(f.read_text()); looks[s['id']] = {'name': s['name'], 'about': s['about'], **s['cut']}
av['cut']['looks'] = looks
for q in av['parts']:
    if q['id'] == 'braid': q['joint'] = {'part': 'hairFront', 'y': [314, 372]}   # 三つ編みのつけ根: 314 より上は横髪と同じ動き、372 より下は三つ編みの骨
p.write_text(json.dumps(av, ensure_ascii=False) + '\n'); print('ok', [(x['id'], x.get('set')) for x in av['soft']])
