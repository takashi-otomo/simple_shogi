"""足した検査の項目が、直す前の絵で不合格に、いまの絵で合格になるかを確かめる。
使い方: python validate_checks.py <parts.py のあるフォルダー> <いまの parts> <古い手で作った parts> <胸を描き直す前の parts> <avatar の JSON>"""
import sys, json
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, sys.argv[1])
import parts as C
now, old_hand, old_chest = (Path(p) for p in sys.argv[2:5]); av = json.loads(Path(sys.argv[5]).read_text())
im = lambda d, n: np.array(Image.open(d / f'{n}.webp'))
def row(title, before, after, ok_before, ok_after): print(f'{"合" if (not ok_before and ok_after) else "×"} {title}: 直す前 {before}（{"合格" if ok_before else "不合格"}）→ いま {after}（{"合格" if ok_after else "不合格"}）')
# 1. 気をつけの手の長さ
b = C.hand_metrics(im(old_hand, 'handRest'), im(old_hand, 'hand'), im(old_hand, 'fore')); a = C.hand_metrics(im(now, 'handRest'), im(now, 'hand'), im(now, 'foreB'))
f = lambda ms: '・'.join(f'{m["ratio"]:.2f}' for m in ms); okr = lambda ms: all(C.HAND_REST_MIN <= m['ratio'] <= C.HAND_REST_MAX for m in ms)
row('気をつけの手の長さ', f(b), f(a), okr(b), okr(a))
# 2・3. 素手の手首のとげと色の段: 直す前 = 元の人物の気をつけの手（切りそろえていない）を、おめかしの前腕につないだもの
b = C.hand_metrics(im(now, 'handRest'), im(now, 'apron_hand'), im(now, 'apron_fore')); a = C.hand_metrics(im(now, 'apron_handRest'), im(now, 'apron_hand'), im(now, 'apron_fore'))
print('  素手と数えたか: 直す前', [m['bare'] for m in b], 'いま', [m['bare'] for m in a])
f = lambda ms: '・'.join(f'{m["spike"]}px' for m in ms); ok = lambda ms: all(m['spike'] <= C.WRIST_SPIKE_MAX for m in ms); row('手首のとげ', f(b), f(a), ok(b), ok(a))
f = lambda ms: '・'.join(f'{m["step"]:.1f}' for m in ms); ok = lambda ms: all(m['step'] <= C.WRIST_STEP_MAX for m in ms); row('手首の色の段', f(b), f(a), ok(b), ok(a))
# 4・5. 袖と、胸の縁
arms = av['cut']['arms']
for k in ('upperB', 'pop_upper', 'goth_upper', 'apron_upper'):
    bust = {'upperB': 'bust'}.get(k, k.split('_')[0] + '_bust'); sm = C.sleeve_metrics(im(now, k), im(now, bust), arms)
    print(f'  袖が切り口をまたぐ割合 {k}:', '・'.join(f'{m["cross"]:.2f}' for m in sm), '／胸の縁と袖の明るさの差:', '・'.join('—' if m['contrast'] is None else f'{m["contrast"]:.0f}' for m in sm))
b = C.sleeve_metrics(im(old_chest, 'apron_upper'), im(old_chest, 'apron_bust'), arms); a = C.sleeve_metrics(im(now, 'apron_upper'), im(now, 'apron_bust'), arms)
f = lambda ms: '・'.join(f'{m["contrast"]:.0f}' for m in ms); ok = lambda ms: all(m['contrast'] <= C.BUST_SLEEVE_MAX for m in ms); row('胸の縁と袖の明るさの差（おめかし）', f(b), f(a), ok(b), ok(a))
