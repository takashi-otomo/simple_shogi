"""「動きの付け方」の検査が、動きを壊したときに不合格になるかを確かめる道具（検査の検査）。

見本（1 枚の HTML）の中の、動きの式を 1 か所ずつ書き換えた写しを、別のフォルダーに作る。
元の見本と、仕組み（rig.js）は書き換えない。作った写しを、手元のサーバーで配り、run.mjs を流して、当たる項目が不合格になることを見る。

使い方: python3 validate_face.py <見本の HTML> <出力先のフォルダー>
  → 出力先に mut-<名前>.html と list.tsv（名前・不合格になるはずの項目の見出し）ができる
"""
import sys
from pathlib import Path

MUTATIONS = [
    ('blink-fixed', 'まばたきの間隔が、ばらつく', 'this.blinkIn = Math.random() < 0.15 ? 0.12 : 0.7 + expo(3.2)', 'this.blinkIn = 3.3', 'まばたきを、決まった 3.3 秒おきにする'),
    ('blink-sym', 'まばたきは、速く閉じて', 'b < 0.07 ? b / 0.07 : b < 0.1 ? 1 : 1 - (b - 0.1) / 0.14', 'b < 0.12 ? b / 0.12 : 1 - (b - 0.12) / 0.12', '閉じると開くを、同じ時間にする'),
    ('eye-slow', '目が先に動き', 'const u = Math.min(1, E.t / 0.06)', 'const u = Math.min(1, E.t / 0.5)', '目が跳ぶ時間を 0.5 秒にする'),
    ('head-snap', '目が先に動き', 'lag(this.head[k], look[k] * 0.8, dt, 0.32)', 'lag(this.head[k], look[k] * 0.8, dt, 0.01)', '頭を、遅れなしで向ける'),
    ('angle', '目の向きが、見る先への角度と合う', 'ang = Math.atan2(dy, dx), far', 'ang = Math.atan2(dy, dx) * 0.9, far', '目の向きを、1 割ずらす'),
    ('breath-fast', '息の周期', 'this.bPer = 3.2 + Math.random() * 1.4', 'this.bPer = 1.5', '息を 1.5 秒周期にする'),
    ('idle-periodic', '立ち姿の頭の揺れ', 'p.headR += this.noise[1](t * 0.27) * 0.03 + talk * 0.02', 'p.headR += Math.sin(t * 6.2832 / 5) * 0.02 + talk * 0.02', '頭の揺れを、5 秒周期の正弦波にする'),
    ('hair-stiff', '垂れる髪が、頭より遅れて', 'sx: [new Spring(s.k ?? 70, s.c ?? 6), new Spring((s.k ?? 70) * 0.55, (s.c ?? 6) * 0.8)]', 'sx: [new Spring(9000, 190), new Spring(9000, 190)]', '髪のばねを、硬くして遅れをなくす'),
    ('lip-sym', '口は、速く開いて', "k === want ? 0.03 : this.shut && speaking ? 0.016 : 0.06)", "0.03)", '口を、開くのと同じ速さで閉じる'),
    ('hop-float', 'よろこぶ跳ねが、放物線', 'this.hopV -= this.gravity * dt }', 'this.hopV -= this.gravity * dt * (this.hop > 15 * this.U ? 0.4 : 1) }', '高い所で、落ち方を 4 割にする'),
    ('seri-low', 'せりから飛び出し', '{ jump: 1480 }', '{ jump: 900 }', '低くしか跳ばないようにする'),
    ('seri-stale', '飛び出す前に、前の姿', 'this.seriCut(); this.blank() }', 'this.seriCut() }', '出る瞬間に、前の絵を消さない'),
    ('seri-nocrouch', '飛び出しが、ジャンプの形', "[[0, { rootY: 95, bow: 0.5, pitch: 0.3, armLU: -6, armRU: 4, armLF: 4, armRF: 30 }], [0.3, { rootY: 115, bow: 0.55", "[[0, { rootY: 0, bow: 0, pitch: 0.3, armLU: -6, armRU: 4, armLF: 4, armRF: 30 }], [0.3, { rootY: 0, bow: 0", 'しゃがまずに跳ぶ'),
    ('seri-push', '飛び出すときの揺れ', 'push: 0.5,', 'push: 1.6,', 'ひざを伸ばす速さと、跳ぶ速さを足し合わせる'),
    ('seri-drag', '飛び出すときの揺れ', 'lift: 0.34, drag: 0.1', 'lift: 0.34, drag: 1', '台で上がる速さを、そのまま揺れに伝える'),
    ('seri-arm', '飛び出す間、画面の左の端', 'armLU: -3, armRU: 74', 'armLU: 74, armRU: 74', '左腕も高く広げる'),
    ('carry-over', '身ぶりの途中で次へ替えても', "for (const k of PARAMS) this.goal[k] = 0; for (const k in this.flag) this.flag[k] = 0 }", "}", '替えるときに、前の身ぶりの行き先を戻さない'),
    ('carry-wave', '身ぶりの途中で次へ替えても', "for (const k in this.flag) this.flag[k] = 0 }", "}", '振る手と笑顔の印だけ、戻さない'),
    ('carry-snap', '身ぶりを替えた瞬間に', "for (const k of PARAMS) this.goal[k] = 0; for (const k in this.flag)", "for (const k of PARAMS) { this.goal[k] = 0; this.sp[k].x = this.sp[k].v = 0 } for (const k in this.flag)", '替えるときに、姿勢を一瞬で基本の姿に戻す'),
    ('carry-idle', '身ぶりを替えた瞬間に', "this.track = this.pointAt = null; this.avert = 0;", "this.track = this.pointAt = null; this.avert = 0; this.t = 0; this.trunk.x.fill(0);", '替えるときに、待っている間の揺れも始めに戻す'),
    ('carry-land', '身ぶりの途中で次へ替えても', "if (S.step === 'lift') S.step = 'land'", "S.step = 'land'", '跳ねている途中で沈むと、着地で登場が終わったことにする'),
    ('smile-nohold', '笑顔は、すぐ出して', 'F.goal === FEEL.joy && F.apex < 0.5 ? FEEL.joy : null', 'null', '笑顔を、止めずに戻す'),
    ('mood-jump', '怒から喜へは、時間をかける', 'F.w = F.x < -0.25 && tx > 0.25 ? 3 : 14', 'F.w = 14', '怒から喜へも、すぐ変える'),
]

def main():
    src, out = Path(sys.argv[1]), Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
    html = src.read_text(); rows = []
    for name, title, old, new, what in MUTATIONS:
        n = html.count(old)
        if n != 1: print(f'書き換える所が {n} か所: {name}（{old[:40]}…）', file=sys.stderr); sys.exit(1)
        (out / f'mut-{name}.html').write_text(html.replace(old, new)); rows.append(f'{name}\t{title}\t{what}')
    (out / 'list.tsv').write_text('\n'.join(rows) + '\n'); print(f'{len(rows)} 個の写しを作った: {out}')

main()
