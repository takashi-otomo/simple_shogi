"""文書の図（待っている間の全身の動き）を SVG で作る。PNG は、ブラウザーで SVG を開いて写す。
使い方: python3 figure.py <出力の .svg>"""
import math, sys

W, H = 1280, 720
INK, SUB, LINE, ACC, BLUE, BG, CARD = '#2b2530', '#6d6472', '#d9cfc0', '#d9557a', '#3b7bbf', '#f5f1ea', '#fffdf9'
out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" font-family="Hiragino Sans, Noto Sans JP, sans-serif">',
       f'<rect width="{W}" height="{H}" fill="{BG}"/>']
text = lambda x, y, s, size=15, fill=INK, anchor='start', weight=400: out.append(f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}" text-anchor="{anchor}" font-weight="{weight}">{s}</text>')
card = lambda x, y, w, h: out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="{CARD}" stroke="{LINE}"/>')

def weight(t):   # rig.js の weightTransfer と同じ
    D = 0.9; ph = (t + D / 2) % 5; start = -0.7 if ph < 2.5 else 0.7; u = (ph % 2.5) / D
    return -start if u >= 1 else start - 2 * start * u ** 3 * (10 + u * (-15 + 6 * u))
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0, min(1, (x - a) / (b - a))))
breath = lambda x: sm(0, 0.4, x) if x < 0.4 else 1 - sm(0.4, 0.88, x) if x < 0.88 else 0

def body(cx, top, ws, label):
    """棒の人。ws は体重移動（−1〜1）。数値は、見やすいように 3 倍に強めてある"""
    k = 3; shift = 14 * ws * k * 0.7; tilt = -0.04 * ws * k; chest = 0.04 * 0.3 * ws * k
    rot = lambda px, py, ox, oy, a: (ox + (px - ox) * math.cos(a) - (py - oy) * math.sin(a), oy + (px - ox) * math.sin(a) + (py - oy) * math.cos(a))
    pel = (cx + shift, top + 250)
    hipL, hipR = rot(pel[0] - 34, pel[1], *pel, tilt), rot(pel[0] + 34, pel[1], *pel, tilt)
    sp = rot(pel[0], pel[1] - 90, *pel, tilt); ch = (sp[0] + (cx + shift * 1.12 - sp[0]) * 0.8, top + 110)
    shL, shR = rot(ch[0] - 52, ch[1], *ch, chest), rot(ch[0] + 52, ch[1], *ch, chest)
    head = (ch[0], ch[1] - 62); footL, footR = (cx - 28, top + 470), (cx + 28, top + 470)
    seg = lambda a, b, c=INK, w=7: out.append(f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" stroke="{c}" stroke-width="{w}" stroke-linecap="round"/>')
    out.append(f'<line x1="{cx - 90}" y1="{top + 476}" x2="{cx + 90}" y2="{top + 476}" stroke="{LINE}" stroke-width="3"/>')
    out.append(f'<line x1="{cx}" y1="{top + 20}" x2="{cx}" y2="{top + 476}" stroke="{LINE}" stroke-dasharray="4 6"/>')
    seg(hipL, footL); seg(hipR, footR); seg(pel, sp); seg(sp, ch); seg(ch, (head[0], head[1] + 30))
    seg(hipL, hipR, ACC, 9); seg(shL, shR, BLUE, 9)
    for s, sign in ((shL, -1), (shR, 1)):   # 腕は、重力でぶら下がる向きへ（傾きの 65% を打ち消す）
        a = 0.29 * sign * -1 + chest * 0.35; el = (s[0] - math.sin(a) * 70 * -1 * -1, s[1] + math.cos(a) * 70); el = (s[0] + math.sin(-a) * 70, s[1] + math.cos(a) * 70)
        hand = (el[0] + math.sin(-a * 1.3) * 66, el[1] + math.cos(a * 1.3) * 66); seg(s, el, INK, 6); seg(el, hand, INK, 6)
        for q in (s, el, hand): out.append(f'<circle cx="{q[0]:.1f}" cy="{q[1]:.1f}" r="6" fill="{CARD}" stroke="{INK}" stroke-width="2.5"/>')
    out.append(f'<circle cx="{head[0]:.1f}" cy="{head[1]:.1f}" r="32" fill="{CARD}" stroke="{INK}" stroke-width="6"/>')
    for q in (pel, sp, ch, hipL, hipR, footL, footR): out.append(f'<circle cx="{q[0]:.1f}" cy="{q[1]:.1f}" r="6" fill="{CARD}" stroke="{INK}" stroke-width="2.5"/>')
    text(cx, top + 504, label, 15, SUB, 'middle')

text(40, 50, '待っている間の全身の動き', 26, INK, 'start', 700)
text(40, 78, '式と数値は mesh-avatar-studio（MIT）から。下の棒の人は、動きを 3 倍に強めて描いてある', 14, SUB)
card(40, 100, 560, 590)
body(190, 104, -1, '左の足に乗せる'); body(450, 104, 1, '右の足に乗せる')
for y, c, s in ((648, ACC, '腰: 支える足の側へ寄り、浮いた側が下がる'), (672, BLUE, '肩: 腰の傾きの 3 割だけ、逆へ傾く。頭はまっすぐ')):
    out.append(f'<line x1="70" y1="{y - 5}" x2="104" y2="{y - 5}" stroke="{c}" stroke-width="9" stroke-linecap="round"/>'); text(116, y, s, 14)

def plot(x0, y0, w, h, fn, T, lo, hi, title, notes):
    card(x0, y0, w, h); text(x0 + 20, y0 + 32, title, 17, INK, 'start', 700)
    px, py, pw, ph = x0 + 56, y0 + 56, w - 84, h - 112
    Y = lambda v: py + ph - (v - lo) / (hi - lo) * ph
    out.append(f'<line x1="{px}" y1="{Y(0):.1f}" x2="{px + pw}" y2="{Y(0):.1f}" stroke="{LINE}"/>')
    for s in range(int(T) + 1):
        x = px + pw * s / T; out.append(f'<line x1="{x:.1f}" y1="{py}" x2="{x:.1f}" y2="{py + ph}" stroke="{LINE}" stroke-dasharray="2 5"/>'); text(x, py + ph + 18, f'{s}', 12, SUB, 'middle')
    text(px + pw + 14, py + ph + 18, '秒', 12, SUB)
    pts = ' '.join(f'{px + pw * i / 400:.1f},{Y(fn(T * i / 400)):.1f}' for i in range(401))
    out.append(f'<polyline points="{pts}" fill="none" stroke="{ACC}" stroke-width="3.5" stroke-linejoin="round"/>')
    for (t, v, s, dy) in notes: text(px + pw * t / T, Y(v) + dy, s, 13, INK, 'middle')
    return px, pw, Y

plot(630, 100, 610, 285, weight, 10, -1, 1, '体重移動（−0.7 = 左の足、0.7 = 右の足）', [(0.45, 0, '0.9 秒で乗せ替え', 42), (1.7, 0.7, '1.6 秒とどまる', -12), (4.2, -0.7, '1.6 秒とどまる', 24), (7.2, 0.7, '5 秒で 1 往復', -12)])
plot(630, 405, 610, 285, lambda t: breath((t % 3.9) / 3.9), 10, -0.15, 1.25, '息（周期は 3.2〜4.6 秒でゆらぐ。図は 3.9 秒）', [(0.78, 1.0, '吸う（4 割）', -12), (3.25, 0.62, 'ゆっくり吐く', 0), (3.67, 0.2, '止まる', 0)])
out.append('</svg>')
open(sys.argv[1], 'w').write('\n'.join(out))
