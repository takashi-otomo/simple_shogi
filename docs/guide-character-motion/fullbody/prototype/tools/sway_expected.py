"""元の NatuPy（Python）で、決まった入力に対する出力を作る。JS に移したもの（rig/sway.js）と突き合わせるため。
使い方: python3 -I tools/sway_expected.py <natupy のパッケージが入ったフォルダー> <出力の expected.json>
        node tools/sway_compare.js <出力の expected.json>
NatuPy（https://github.com/mino-minomushi/NatuPy の src/natupy）は、ここには置いていない。取得して、そのフォルダーを渡す"""
import json, math, sys
sys.path.insert(0, sys.argv[1])
from natupy import SwayModel
fps, n = 60, 300
drives = []
for i in range(n):
    t = i / fps
    ay = 6.0 * math.sin(2 * math.pi * 2.2 * t) * (1 if t < 3 else 0) + (14.0 if 3.2 < t < 3.3 else 0)   # 上下の弾みと、着地の衝撃
    ax = 1.5 * math.sin(2 * math.pi * 0.9 * t)
    wz, az = 0.8 * math.sin(2 * math.pi * 0.7 * t), 0.8 * 2 * math.pi * 0.7 * math.cos(2 * math.pi * 0.7 * t)   # 横への傾き
    wx, axx = 1.2 * math.sin(2 * math.pi * 0.5 * t), 1.2 * math.pi * math.cos(2 * math.pi * 0.5 * t)             # おじぎ
    wy = 0.5 * math.sin(2 * math.pi * 1.1 * t)
    drives.append([-ax, -9.80665 - ay, 0.3 * math.sin(3 * t), wx, wy, wz, axx, 0.0, az])
arms = [0.4 * math.sin(2 * math.pi * 1.0 * i / fps) for i in range(n)]
out = {'fps': fps, 'drives': drives, 'arms': arms, 'cases': []}
for vol, cond, side, soft, damp in [(300, 'bra', 'L', 1, 1), (300, 'bra', 'R', 1, 1), (300, 'bra', 'L', 1.5, 0.5)]:
    m = SwayModel(vol, cond, adult=True, side=side, softness=soft, damping=damp)
    frames = []
    for d, a in zip(drives, arms):
        r = m.step(1 / fps, d, a)
        frames.append([v for k in r for v in r[k]])
    out['cases'].append({'volume': vol, 'condition': cond, 'side': side, 'softness': soft, 'damping': damp, 'frames': frames, 'rest': m.rest})
json.dump(out, open(sys.argv[2], 'w'))
peak = max(abs(v) for f in out['cases'][0]['frames'] for v in f)
print('frames', n, 'peak displacement mm', round(peak * 1000, 2), 'N3 rest mm', [round(v * 1000, 1) for v in out['cases'][0]['rest']['N3']])
