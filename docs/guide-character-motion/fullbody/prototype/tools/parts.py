"""1 枚の絵を、関節ごとのパーツに分ける（描き直さない。見えている所は元の絵をそのまま切り出す）。
使い方: python3 tools/parts.py <透明の元絵> <avatar.json> <出力フォルダー>
avatar.json の "cut" を読む:
  arms: [{seam  : 胴との境目の線（上から下へ。絵の外から外まで）
          seed  : 腕の中の 1 点
          side  : 腕のある側（-1=画面の左, 1=右）
          keep  : 境目をまたいで腕に重なっている、胴の側の物（髪・リボンなど）の多角形
          joints: 関節（体に近い順。ひじ→手首）。at=関節の上の 1 点, dir=先へ向かう向き}]
  lap  : 肩ののりしろの幅（px）。腕を、胴の下へこの幅だけ伸ばす。lapTo より下（脇の下）には付けない
出力: upper.webp（袖と上腕）・fore.webp（前腕）・hand.webp（手）・body.webp（それ以外）・check.jpg（確認用）・joints.json（測った関節の中心と太さ）
のりしろ:
  肩   … 袖を、胴の下へ袖の色で伸ばす
  関節 … 体に近い側のパーツの端に、関節を中心にした半円を足す（先の側のパーツの下に隠れる）。曲げると、外側のすき間をこの半円が埋める
  どちらも、となりの色で塗っただけの仮のもの。画像生成で描き足した絵が届いたら、そこだけ差し替える。"""
import json, math, sys
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw

src, spec, out = Path(sys.argv[1]), json.loads(Path(sys.argv[2]).read_text()), Path(sys.argv[3])
cut = spec['cut']; im = Image.open(src).convert('RGBA'); W, H = im.size; px = im.load()
solid = bytearray(W * H)
for y in range(H):
    for x in range(W):
        if px[x, y][3] > 24: solid[y * W + x] = 1
total = sum(solid)
median = lambda cs: tuple(sorted(c[i] for c in cs)[len(cs) // 2] for i in range(3)) + (255,)

def seam_x(seam, y):
    """切る線の、高さ y での x"""
    for (x0, y0), (x1, y1) in zip(seam, seam[1:]):
        if y0 <= y <= y1: return x0 + (x1 - x0) * (y - y0) / ((y1 - y0) or 1)
    return None

# ---- 1. 腕を胴から外す: 境目の線で切り、手からつながっている所を腕とする ----
arm = bytearray(W * H)   # 0=胴, 1..=腕の番号
keeps = Image.new('L', (W, H), 0)
for a in cut['arms']:
    for poly in a.get('keep', []): ImageDraw.Draw(keeps).polygon([tuple(p) for p in poly], fill=255)
kl = keeps.load()
for n, a in enumerate(cut['arms'], 1):
    wall = Image.new('L', (W, H), 0); d = ImageDraw.Draw(wall)
    d.line([tuple(p) for p in a['seam']], fill=255, width=3)
    for poly in a.get('keep', []): d.polygon([tuple(p) for p in poly], fill=255)
    wl = wall.load(); sx, sy = a['seed']; assert solid[sy * W + sx], f'seed {a["seed"]} が絵の外'
    q = deque([(sx, sy)]); arm[sy * W + sx] = n; count = 1
    while q:
        x, y = q.popleft()
        for u, v in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= u < W and 0 <= v < H and solid[v * W + u] and not arm[v * W + u] and not wl[u, v]:
                arm[v * W + u] = n; count += 1; q.append((u, v))
    assert count < total * 0.2, f'腕 {n} が胴までつながった（{count}px）。切る線が、絵の外から外まで届いていない'
    for y in range(H):
        s = seam_x(a['seam'], y)
        if s is None: continue
        # 切る線の上の画素は、線より外側（腕の側）で、腕に接しているものだけを腕にする
        for x in range(max(0, int(s) - 3), min(W, int(s) + 4)):
            if wl[x, y] and not kl[x, y] and solid[y * W + x] and not arm[y * W + x] and (x - s) * a['side'] > 0 and any(0 <= x + i < W and arm[y * W + x + i] == n for i in (-2, -1, 1, 2)): arm[y * W + x] = n; count += 1
        # 重なっていた物（髪・リボン）の多角形の中でも、袖の色（明るくて、色味のない画素）は腕にする
        for x in range(W):
            if kl[x, y] and solid[y * W + x] and not arm[y * W + x] and (x - s) * a['side'] > 0:
                r, g, b, _ = px[x, y]
                if min(r, g, b) > 170 and max(r, g, b) - min(r, g, b) < 26: arm[y * W + x] = n; count += 1
    top = a['seam'][0][1]   # 肩ののりしろに塗る色: 境目から少し外の、袖の色の中央値（袖口より下の肌は入れない）
    a['tone'] = median([px[x, y][:3] for y in range(top + 20, top + 125) for d in range(5, 15)
                        for x in [int(seam_x(a['seam'], y) + a['side'] * d)] if arm[y * W + x] == n and min(px[x, y][:3]) > 170])
    print(f'腕 {n}: {count}px、肩ののりしろの色 {a["tone"][:3]}')

# ---- 2. 腕を関節で分ける: 関節を通る線より先かどうかで、上腕・前腕・手に分ける ----
NAMES = ['upper', 'fore', 'hand']
seg = bytearray(W * H)   # 腕の画素の、関節を越えた数（0=上腕, 1=前腕, 2=手）
layers = {k: Image.new('RGBA', (W, H), (0, 0, 0, 0)) for k in NAMES}; body = im.copy(); bp = body.load(); lp = {k: v.load() for k, v in layers.items()}
for y in range(H):
    for x in range(W):
        n = arm[y * W + x]
        if not n: continue
        k = sum(1 for j in cut['arms'][n - 1].get('joints', []) if (x - j['at'][0]) * j['dir'][0] + (y - j['at'][1]) * j['dir'][1] > 0)
        seg[y * W + x] = k; lp[NAMES[k]][x, y] = px[x, y]; bp[x, y] = (0, 0, 0, 0)

# ---- 3. 肩ののりしろ: 袖を、胴の下（境目の内側と、重なっていた物の下）へ広げる ----
ap = lp['upper']; filled = bytearray(1 if v else 0 for v in arm); lap = cut.get('lap', 10); edge = []; owner = {}
for y in range(1, H - 1):
    for x in range(1, W - 1):
        i = y * W + x
        if filled[i] and px[x, y][3] > 200 and not seg[i] and (not filled[i - 1] or not filled[i + 1] or not filled[i - W] or not filled[i + W]): edge.append((x, y))
grown = 0
for _ in range(lap):
    new = {}
    for x, y in edge:
        for u, v in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if not (0 < u < W - 1 and 0 < v < H - 1) or filled[v * W + u] or not solid[v * W + u] or (u, v) in new: continue
            if px[u, v][3] < 250: continue   # 胴のふち（半透明）の下には塗らない。透けて見えるため
            if v > cut.get('lapTo', H) and not kl[u, v]: continue   # 脇の下は開くので、のりしろを付けない（重なっていた物の下は付ける）
            near = max((arm[(v + j) * W + u + i] for i in (-1, 0, 1) for j in (-1, 0, 1)), default=0) or owner.get((x, y), 0)
            if near: new[(u, v)] = cut['arms'][near - 1]['tone']; owner[(u, v)] = near
    for (u, v), c in new.items(): ap[u, v] = c; filled[v * W + u] = 1
    edge = list(new); grown += len(new)
print(f'肩ののりしろ: {grown}px（幅 {lap}px、仮の塗り）')

# ---- 4. 関節ののりしろ: 体に近い側のパーツの端に、関節を中心にした半円を足す ----
found = []
for n, a in enumerate(cut['arms'], 1):
    for k, j in enumerate(a.get('joints', [])):
        (ax, ay), (dx, dy) = j['at'], j['dir']; L = math.hypot(dx, dy); dx, dy = dx / L, dy / L; ex, ey = -dy, dx
        inside = lambda s, t: 0 <= int(round(ax + ex * s * t)) < W and 0 <= int(round(ay + ey * s * t)) < H and arm[int(round(ay + ey * s * t)) * W + int(round(ax + ex * s * t))] == n
        reach = lambda s: next(t for t in range(1, 200) if not inside(s, t))
        t1, t0 = reach(1), reach(-1); cx, cy = ax + ex * (t1 - t0) / 2, ay + ey * (t1 - t0) / 2; r = (t1 + t0) / 2 - 2.5   # 腕の太さの真ん中と、半径（先のパーツからはみ出さない大きさ）
        near = [(x, y) for y in range(int(cy - r - 12), int(cy + r + 13)) for x in range(int(cx - r - 12), int(cx + r + 13))
                if 0 <= x < W and 0 <= y < H and arm[y * W + x] == n and seg[y * W + x] == k and -10 <= (x - cx) * dx + (y - cy) * dy <= 0]
        tone = median([px[x, y][:3] for x, y in near if abs((x - cx) * ex + (y - cy) * ey) < r * 0.75 and min(px[x, y][:3]) > 150] or [(240, 220, 210)])
        dark = [px[x, y][:3] for x, y in near if px[x, y][3] > 200 and max(px[x, y][:3]) < 150]; ink = median(dark) if dark else (90, 60, 55, 255)
        p = lp[NAMES[k]]; added = 0
        for y in range(int(cy - r - 2), int(cy + r + 3)):
            for x in range(int(cx - r - 2), int(cx + r + 3)):
                if not (0 <= x < W and 0 <= y < H) or p[x, y][3] > 0: continue
                along, dist = (x - cx) * dx + (y - cy) * dy, math.hypot(x - cx, y - cy)
                if along <= -1.5 or dist > r + 0.5: continue
                c = ink if dist > r - 1.8 else tone; alpha = 255 if dist < r - 0.5 else int(255 * (r + 0.5 - dist))   # ふちは、線の色でなぞる（曲げたときの、ひじの外側の輪郭になる）
                p[x, y] = c[:3] + (alpha,); added += 1
        found.append({'arm': n, 'joint': k, 'center': [round(cx, 1), round(cy, 1)], 'r': round(r, 1)})
        print(f'腕 {n} の関節 {k}: 中心 ({cx:.1f}, {cy:.1f})、半径 {r:.1f}、塗り {tone[:3]}、線 {ink[:3]}、のりしろ {added}px')

out.mkdir(parents=True, exist_ok=True)
for k, v in layers.items(): v.save(out / f'{k}.webp', quality=92, method=6)
body.save(out / 'body.webp', quality=92, method=6); (out / 'arms.webp').unlink(missing_ok=True)
(out / 'joints.json').write_text(json.dumps(found, ensure_ascii=False, indent=1))

# ---- 5. 確認: パーツを少し離して並べた絵と、重ねて元の絵と比べた絵 ----
x0, y0, x1, y1 = cut.get('check', [0, 0, W, H]); k = 2
order = [layers['upper'], body, layers['fore'], layers['hand']]   # 描く順（奥から）
both = Image.new('RGBA', (W, H), (0, 0, 0, 0))
for v in order: both = Image.alpha_composite(both, v)
diff = Image.new('RGBA', (W, H), (0, 0, 0, 0)); dp, cp = diff.load(), both.load(); bad = 0
for y in range(H):
    for x in range(W):
        a, b = cp[x, y], px[x, y]
        if abs(a[3] - b[3]) > 8 or (b[3] > 8 and max(abs(a[i] - b[i]) for i in range(3)) > 8): dp[x, y] = (255, 0, 0, 255); bad += 1
apart = Image.new('RGBA', (W, H), (0, 0, 0, 0))
for v, sy in zip([layers['upper'], layers['fore'], layers['hand']], [0, 26, 52]):
    t = Image.new('RGBA', (W, H), (0, 0, 0, 0)); t.paste(v, (0, sy)); apart = Image.alpha_composite(apart, t)
sheet = Image.new('RGB', ((x1 - x0) * 3 * k, (y1 - y0) * k), (150, 150, 160))
for n, layer in enumerate((apart, body, Image.alpha_composite(both, diff))):
    c = layer.crop((x0, y0, x1, y1)).resize(((x1 - x0) * k, (y1 - y0) * k), Image.LANCZOS)
    sheet.paste(c, ((x1 - x0) * k * n, 0), c)
sheet.save(out / 'check.jpg', quality=88)
print(f'重ねた絵と元の絵の違い: {bad}px（0 なら、描き直しなしで元どおりに重なる）')
