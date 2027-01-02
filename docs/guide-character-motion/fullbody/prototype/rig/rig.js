/* 全身のアバターを動かす仕組み（見本）。絵 1 枚に網を張り、骨で曲げ、目と口だけを重ねる。ライブラリは使わない。
   人物ごとの数値（骨・顔・揺れる所・画角）は AVATAR（avatar.json）に置く。この仕組みは人物を知らない */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const RAD = Math.PI / 180
/** 一次遅れ: tau 秒で、目標までの 63% を進む */
const lag = (now, goal, dt, tau) => now + (goal - now) * (1 - Math.exp(-dt / tau))
/** 指数分布 */
const expo = (mean) => -Math.log(1 - Math.random()) * mean
/** 1 次元のパーリンノイズ（-1〜1 ほど） */
const makeNoise = () => {
  const g = Array.from({ length: 256 }, () => Math.random() * 2 - 1)
  return (x) => {
    const i = Math.floor(x), f = x - i, u = f * f * f * (f * (f * 6 - 15) + 10)
    return lerp(g[i & 255] * f, g[(i + 1) & 255] * (f - 1), u) * 2
  }
}
/** ばね（行き過ぎて戻る・遅れて付いてくる動き） */
class Spring {
  constructor(k, c, x = 0) { this.k = k; this.c = c; this.x = x; this.v = 0 }
  step(goal, dt) {
    for (let n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; n--;) {
      this.v += (this.k * (goal - this.x) - this.c * this.v) * h
      this.x += this.v * h
    }
    return this.x
  }
}

/* ---- 2 次元のアフィン変換 [a,b,c,d,e,f]: x' = a x + c y + e, y' = b x + d y + f ---- */
const mul = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]]
const apply = (M, [x, y]) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]]
const move = (x, y) => [1, 0, 0, 1, x, y]
/** 点 p を軸に回す */
const spin = ([px, py], a) => { const s = Math.sin(a), k = Math.cos(a); return [k, s, -s, k, px - k * px + s * py, py - s * px - k * py] }

/* ---- 読みがなを、口の形と長さの並びにする（イトハと同じ決まり） ---- */
const ROWS = { a: 'あかさたなはまやらわがざだばぱぁゃ', i: 'いきしちにひみりぎじぢびぴぃ', u: 'うくすつぬふむゆるぐずづぶぷぅゅ', e: 'えけせてねへめれげぜでべぺぇ', o: 'おこそとのほもよろをごぞどぼぽぉょ' }
const LIPS_SHUT = 'まみむめもばびぶべぼぱぴぷぺぽ'
const vowel = (c) => Object.keys(ROWS).find((v) => ROWS[v].includes(c))
function visemes(yomi) {
  const out = []
  for (const c of yomi) {
    const before = out.at(-1)?.[0]
    if ('、。！？'.includes(c)) out.push(['n', c === '、' ? 0.22 : 0.42, c])
    else if (c === 'ー' || (c === 'う' && before === 'o') || (c === 'い' && before === 'e')) out.push([before ?? 'n', 0.11, c])
    else if ('んっ'.includes(c)) out.push(['n', 0.09, c])
    else if (vowel(c)) {
      if ('ゃゅょぁぃぅぇぉ'.includes(c) && out.length) out.pop()
      if (LIPS_SHUT.includes(c)) out.push(['n', 0.06, c, true])
      out.push([vowel(c), LIPS_SHUT.includes(c) ? 0.085 : 0.115, c])
    }
  }
  return out
}
/* 口の形。口の幅の半分を 1 とした数: w=幅の半分, h=開き, s=上の線のたわみ（+ は下）, c=口の端の高さ */
const LIP = {
  a: { w: 0.95, h: 1.25, s: -0.05, c: 0 }, i: { w: 1.1, h: 0.4, s: 0.12, c: 0.05 }, u: { w: 0.45, h: 0.6, s: -0.15, c: 0.2 },
  e: { w: 0.9, h: 0.75, s: 0, c: 0.05 }, o: { w: 0.6, h: 1.0, s: -0.25, c: 0.2 }, n: { w: 0.8, h: 0, s: 0.12, c: 0.1 },
  rest: { w: 1, h: 0, s: 0.36, c: 0 }, joy: { w: 1.08, h: 0.95, s: 0.1, c: -0.08 }
}

/* ---- 動かす値。角度は「外へ上げる向き」を正にし、左右で同じ数を使えるようにする ---- */
const ANGLES = ['rootR', 'spineR', 'chestR', 'neckR', 'headR', 'armLU', 'armLF', 'handL', 'armRU', 'armRF', 'handR']
const PARAMS = [...ANGLES, 'rootX', 'rootY', 'yaw', 'pitch', 'bow']
/** 肩甲上腕リズム: 腕を体の横へ上げるとき、はじめの 30 度ほどは肩は動かず、そこから先は肩（鎖骨と肩甲骨）が連動して上がる。
    正面から見える「肩の山の上がり」は小さいので、水平までは腕の角度の 0.12 倍、水平より上は 0.2 倍（VMagicMirror の肩の補正と同じ率）にした。
    abd は、体の縦の線から測った腕の角度（度） */
const girdle = (abd) => (clamp(abd - 30, 0, 60) * 0.12 + clamp(abd - 90, 0, 60) * 0.2) * RAD
const STIFF = { armLU: [110, 12.5], armLF: [120, 12], handL: [150, 12], armRU: [110, 12.5], armRF: [120, 12], handR: [150, 12], rootX: [90, 14], rootY: [240, 17], yaw: [55, 10.7], pitch: [55, 10.7], bow: [70, 14] }   // 頭は、少し行き過ぎて戻る（減衰比 0.72）

/* ---- 待っている間の全身の動き。式と数値は mesh-avatar-studio（MIT License, Copyright (c) 2026 Yuki Shindo, https://github.com/shinshin86/mesh-avatar-studio）の
        packages/runtime/src/engine/{motion,legs,arms}.js から。絵の大きさに合わせる数値（shift・tilt）は avatar.json の stance に置く ---- */
/** 体重移動: 5 秒で 1 往復。0.9 秒かけて片足へ乗せ替え（5 次の S 字）、1.6 秒とどまる。−0.7（画面の左の足）〜 0.7（右の足） */
const weightTransfer = (t) => { const D = 0.9, ph = (t + D / 2) % 5, from = ph < 2.5 ? -0.7 : 0.7, u = (ph % 2.5) / D; return u >= 1 ? -from : from - 2 * from * u * u * u * (10 + u * (-15 + 6 * u)) }
const BOW_ANGLE = 40 * RAD, BOW_NEAR = 0.14   // おじぎ（bow = 1）で上半身を倒す角度と、手前に来た頭が大きく見える割合（sin θ に掛ける。40 度で 9%）
const TRUNK = [24 * 24, 2 * 0.9 * 24]          // 腰 → 胸 → 頭と、順に遅れて付いてくるばね（胸で約 0.15 秒、頭はさらに約 0.075 秒）
const ARM_SWING = 4 * RAD, ARM_INWARD = 0.4, ARM_BEND = 6 * RAD   // 下ろした腕が、待っている間に振れる上限（外へ 4 度・内へはその 4 割）と、ひじの曲げ

/* 身ぶり: [秒, {値}] の並び。角度は度。値はばねで追うので、少し行き過ぎて戻る。
   時間の取り方は、live2d-add-motion-sample-web-ui（MIT License, https://github.com/shinshin86/live2d-add-motion-sample-web-ui）の見本から読み取った型に合わせた:
   顔（目・笑顔）→ 頭 → 体・腕の順に 0.05〜0.1 秒ずつ遅らせ、戻りは逆の順にさらに 0.1 秒遅らせる。体は頭の 15〜45%。往復は 2〜4 割ずつ小さくする。
   うなずきは、半周期 0.3 秒台で 2 回（2 回目は 1 回目の 8 割、間は戻しきらない）。コードは写していない */
const GESTURES = {
  wave: [[0, { smile: 1, rootY: 5 }], [0.06, { headR: 5 }], [0.12, { rootY: 0, armRU: 62, armRF: 88, waving: 1 }], [1.95, { waving: 0 }], [2.05, { armRU: 0, armRF: 0, handR: 0 }], [2.15, { headR: 0 }], [2.45, { smile: 0 }]],
  showR: [[0, { yaw: 0.5, rootY: 4 }], [0.06, { headR: 3 }], [0.12, { rootY: 0, armRU: 38, armRF: 22, handR: 12 }], [1.8, { armRU: 0, armRF: 0, handR: 0 }], [1.9, { headR: 0 }], [2.0, { yaw: 0 }]],
  showL: [[0, { yaw: -0.5, rootY: 4 }], [0.06, { headR: -3 }], [0.12, { rootY: 0, armLU: 38, armLF: 22, handL: 12 }], [1.8, { armLU: 0, armLF: 0, handL: 0 }], [1.9, { headR: 0 }], [2.0, { yaw: 0 }]],
  nod: [[0, { pitch: 1 }], [0.33, { pitch: 0.2 }], [0.62, { pitch: 0.8 }], [1.0, { pitch: 0 }]],
  // よろこぶ: 小さく 2 回はねる（高さ 約 6 cm と 3 cm、空中は 0.22 秒と 0.16 秒）
  joy: [[0, { smile: 1 }], [0.05, { rootY: 14 }], [0.18, { rootY: 0, jump: 818, armLU: 52, armRU: 52, armLF: 38, armRF: 38, pitch: -0.25 }], [0.46, { rootY: 8 }], [0.56, { rootY: 0, jump: 597 }], [1.15, { armLU: 0, armRU: 0, armLF: 0, armRF: 0 }], [1.25, { pitch: 0 }], [1.8, { smile: 0 }]],
  // ジャンプ: しゃがんでためる（0.22 秒）→ 踏み切る（ひじを曲げて両手を上げ、見上げる）→ 頂点を過ぎたら腕を下ろす → 着地で沈む → 立つ。空中は約 0.40 秒、高さは約 20 cm（140px）。実際の重力で落ちる
  jump: [[0, { rootY: 26, bow: 0.22, armLU: -6, armRU: -6, armLF: 16, armRF: 16 }], [0.22, { rootY: 0, bow: 0, jump: 1446, armLU: 44, armRU: 44, armLF: 72, armRF: 72, pitch: -0.3, smile: 1 }], [0.44, { armLU: 14, armRU: 14, armLF: 8, armRF: 8, pitch: 0 }], [0.62, { rootY: 14, bow: 0.12, armLU: 0, armRU: 0, armLF: 0, armRF: 0 }], [0.86, { rootY: 0, bow: 0 }], [1.4, { smile: 0 }]],
  // ばんざい: 両腕を上げる。脇の下の絵がまだないので、水平より少し上まで
  cheer: [[0, { smile: 1, rootY: 6 }], [0.06, { pitch: -0.25 }], [0.12, { rootY: 0, jump: 454, armLU: 92, armRU: 92, armLF: 14, armRF: 14 }], [1.35, { armLU: 0, armRU: 0, armLF: 0, armRF: 0 }], [1.45, { pitch: 0 }], [1.9, { smile: 0 }]],
  // びっくり: 0.15 秒で大きくのけぞり、0.35 秒で少し戻して止まる。ひじを曲げて、両手が胸の横まで上がる
  surprise: [[0, { pitch: -0.6, jump: 403 }], [0.05, { armLU: 12, armRU: 12, armLF: 82, armRF: 82 }], [0.35, { pitch: -0.4 }], [1.05, { armLU: 0, armRU: 0, armLF: 0, armRF: 0 }], [1.15, { pitch: 0 }]],
  // 首を振る（いいえ）: 半周期 0.4 秒。2 割ずつ小さくして止める。体は、頭の 2 割だけ逆へ
  shake: [[0, { yaw: 0.85, chestR: -1.2 }], [0.4, { yaw: -0.7, chestR: 1 }], [0.8, { yaw: 0.55, chestR: -0.8 }], [1.2, { yaw: -0.35, chestR: 0.5 }], [1.6, { yaw: 0, chestR: 0 }]],
  // 首をかしげる: 目線 → 頭 → 体の順。戻りは逆
  tilt: [[0, { yaw: 0.25 }], [0.06, { headR: 14 }], [0.14, { chestR: -2, armRU: 5, armRF: 8 }], [1.3, { chestR: 0, armRU: 0, armRF: 0 }], [1.4, { headR: 0 }], [1.5, { yaw: 0 }]]
}

/* せり（舞台の床から飛び出す登場）。長さは、高さ 1536 の絵の px。
   飛び出す: しゃがんだまま、床の下（depth）から台で床まで上がり（lift 秒）、台が止まった勢いでさらに沈み、床を蹴って跳ぶ。跳んでからは、身ぶりの「ジャンプ」と同じ（実際の重力）。
   床を離れる瞬間、ひざを伸ばす速さは、跳ぶ速さに置き換わる（push は、残す割合）。足し合わせると、体が 2 倍の速さで打ち出され、揺れが大きくなりすぎる。
   台で動いた分（ride）は、髪と胸の揺れに drag の割合だけ伝える。人が跳んだ分（hop）は、そのまま伝える。全部を伝えると、ふつうのジャンプの何倍もの速さになり、体の揺れが張り付いて見える。
   沈む: ひざを曲げてから、台で下がる。枠の中（バストアップ）では bust だけ下がる */
const SERI = { depth: 1480, bust: 360, lift: 0.34, drag: 0.1, push: 0.5, sinkBust: 0.13, sinkStand: 0.26, peek: 0.24 }
const SERI_LEAP = [[0, { rootY: 95, bow: 0.5, pitch: 0.3, armLU: -6, armRU: 4, armLF: 4, armRF: 30 }], [0.3, { rootY: 115, bow: 0.55, pitch: 0 }], [0.41, { rootY: -14, bow: 0, smile: 1, pitch: -0.3, armLU: -3, armRU: 74, armLF: 0, armRF: 52 }], [0.48, { jump: 1480 }], [0.62, { rootY: 0 }], [0.74, { pitch: 0, armRU: 40, armRF: 24 }], [0.9, { rootY: 110, bow: 0.4, armLU: 0, armRU: 16, armRF: 10 }], [1.06, { rootY: 0, bow: 0 }], [1.16, { armRU: 0, armRF: 0 }], [1.4, { smile: 0 }]]

/** パーツ 1 枚の不透明な所に網を張り、頂点ごとに「どの骨に、どれだけ付いていくか」を決める。
    骨までの距離は、絵の中だけを通って測る（腕と胴のすき間を飛び越えない）。part.bones があれば、その骨だけを使う */
function buildMesh(av, { box: [boxX, boxY, boxW, boxH], alpha }, part = {}, host = null) {
  const [W, H] = av.size, c = av.cell, cols = Math.ceil(W / c), rows = Math.ceil(H / c), nx = cols + 1, ny = rows + 1
  const any = new Uint8Array(cols * rows), solid = new Uint8Array(cols * rows)
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    let n = 0, m = 0
    for (let y = j * c, y1 = Math.min(H, y + c); y < y1; y++) for (let x = i * c, x1 = Math.min(W, x + c); x < x1; x++) { const a = x < boxX || y < boxY || x >= boxX + boxW || y >= boxY + boxH ? 0 : alpha[(y - boxY) * boxW + x - boxX]; if (a > 8) m = 1; if (a > 128) n++ }
    any[j * cols + i] = m; solid[j * cols + i] = n >= c * c * 0.3 ? 1 : 0
  }
  const cellsOf = (n) => { const i = n % nx, j = (n / nx) | 0, out = []; for (const [di, dj] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < cols && b < rows) out.push(b * cols + a) } return out }
  const corners = (q) => { const i = q % cols, j = (q / cols) | 0, a = j * nx + i; return [a, a + 1, a + nx, a + nx + 1] }
  const isSolid = new Uint8Array(nx * ny), used = new Uint8Array(nx * ny)
  for (let q = 0; q < cols * rows; q++) if (any[q]) for (const n of corners(q)) { used[n] = 1; if (solid[q]) isSolid[n] = 1 }
  const xy = (n) => [(n % nx) * c, ((n / nx) | 0) * c]

  /** 種の頂点からの、絵の中を通った距離 */
  const geodesic = (seeds) => {
    const d = new Float64Array(nx * ny).fill(Infinity), heap = []   // 32 ビットにすると、丸めの差で同じ頂点を何度も積み直して終わらなくなる
    const push = (n, v) => { d[n] = v; let i = heap.push([v, n]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break;[heap[p], heap[i]] = [heap[i], heap[p]]; i = p } }
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let i = 0; ;) { let m = i; const l = 2 * i + 1, r = l + 1; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break;[heap[m], heap[i]] = [heap[i], heap[m]]; i = m } } return top }
    for (const n of seeds) push(n, 0)
    while (heap.length) {
      const [v, n] = pop(); if (v > d[n]) continue
      for (const q of cellsOf(n)) if (solid[q]) for (const m of corners(q)) if (m !== n) { const w = v + (m - n === 1 || n - m === 1 || m - n === nx || n - m === nx ? c : c * 1.4142); if (w < d[m]) push(m, w) }
    }
    return d
  }
  const segDist = ([px, py], [ax, ay], [bx, by]) => { const vx = bx - ax, vy = by - ay, t = clamp(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1), 0, 1); return [Math.hypot(px - ax - vx * t, py - ay - vy * t), t] }
  const lineDist = (p, pts) => { let best = Infinity; for (let k = 1; k < pts.length; k++) best = Math.min(best, segDist(p, pts[k - 1], pts[k])[0]); return best }
  const allow = av.bones.map((b) => !part.bones || part.bones.includes(b.id))
  const solidNodes = []; for (let n = 0; n < nx * ny; n++) if (isSolid[n]) solidNodes.push(n)

  // 骨ごとの種: 骨の線（seed があればその折れ線。袖の縫い目など）のそばから、太さ r の中だけを絵づたいに広げる
  const B = av.bones.length, dist = av.bones.map((b, i) => {
    if (!allow[i]) return null
    const line = b.seed ?? [b.a, b.b]
    let start = solidNodes.filter((n) => lineDist(xy(n), line) <= c)
    if (!start.length) { let best = -1, bd = c * 3; for (const n of solidNodes) { const v = lineDist(xy(n), line); if (v < bd) { bd = v; best = n } } start = best < 0 ? [] : [best] }
    const seen = new Set(start), stack = [...start]
    while (stack.length) { const n = stack.pop(); for (const q of cellsOf(n)) if (solid[q]) for (const m of corners(q)) if (!seen.has(m) && lineDist(xy(m), line) <= b.r) { seen.add(m); stack.push(m) } }
    return geodesic(seen)
  })
  // 重み: 近い骨ほど大きく。境目は blend の幅でなめらかにつなぐ
  const bi = new Uint8Array(nx * ny * 4), bw = new Float32Array(nx * ny * 4), has = new Uint8Array(nx * ny)
  for (const n of solidNodes) {
    const list = []
    for (let b = 0; b < B; b++) if (dist[b] && dist[b][n] < Infinity) list.push([Math.exp(-dist[b][n] / (av.bones[b].blend ?? av.blend)), b])
    list.sort((p, q) => q[0] - p[0]); list.length = Math.min(4, list.length)
    while (list.length > 1 && list.at(-1)[0] < list[0][0] * 0.03) list.pop()   // ごく小さい重みは捨てる（遠い骨に、わずかに引かれ続けるのを止める）
    const sum = list.reduce((s, v) => s + v[0], 0); if (!sum) continue
    list.forEach(([w, b], k) => { bi[n * 4 + k] = b; bw[n * 4 + k] = w / sum }); has[n] = 1
  }
  // 手直し（pin）: 指定した範囲を、決めた骨に付ける。1 枚の絵で、重なった物（肩に掛かる髪など）が別の骨に引かれるのを止める
  for (const pin of av.pins ?? []) {
    const b = av.bones.findIndex((o) => o.id === pin.bone), [x0, y0, x1, y1] = pin.box, f = pin.feather ?? 6
    if (!allow[b] || (pin.part && pin.part !== part.id)) continue
    for (let n = 0; n < nx * ny; n++) {
      if (!has[n]) continue
      const [x, y] = xy(n), m = smooth(x0 - f, x0 + f, x) * (1 - smooth(x1 - f, x1 + f, x)) * smooth(y0 - f, y0 + f, y) * (1 - smooth(y1 - f, y1 + f, y))
      if (m < 0.01) continue
      let slot = -1, low = 0
      for (let k = 0; k < 4; k++) { bw[n * 4 + k] *= 1 - m; if (bi[n * 4 + k] === b && bw[n * 4 + k] > 0) slot = k; if (bw[n * 4 + k] < bw[n * 4 + low]) low = k }
      if (slot < 0) { slot = low; bw[n * 4 + slot] = 0; bi[n * 4 + slot] = b }
      bw[n * 4 + slot] += m
      // 大きい順に並べ直す（描く順番は、いちばん重い骨で決めるため）
      const o = [0, 1, 2, 3].map((k) => [bw[n * 4 + k], bi[n * 4 + k]]).sort((p, q) => q[0] - p[0]), sum = o.reduce((s, v) => s + v[0], 0)
      o.forEach(([w, i], k) => { bw[n * 4 + k] = w / sum; bi[n * 4 + k] = i })
    }
  }
  // 付いて動くパーツ（follow。髪飾り・髪・胸・スカートなど）: 付く先のパーツの網と同じ重みを、同じ場所から写す。
  // 頭に付く物は頭と、体に付く物は体と、ひとつの網のように動く。付く先の絵の外は、いちばん近い所の重みを使う
  let hb = null, hw = null
  if (host) {
    hb = host.bi.slice(); hw = host.bw.slice(); const hh = host.has.slice()
    for (let queue = [...hh.keys()].filter((n) => hh[n]), next; queue.length; queue = next) {
      next = []
      for (const n of queue) { const i = n % nx, j = (n / nx) | 0; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= ny) continue; const m = b * nx + a; if (hh[m]) continue; for (let k = 0; k < 4; k++) { hb[m * 4 + k] = hb[n * 4 + k]; hw[m * 4 + k] = hw[n * 4 + k] } hh[m] = 1; next.push(m) } }
    }
    if (!part.joint) for (let n = 0; n < nx * ny; n++) if (used[n]) { for (let k = 0; k < 4; k++) { bi[n * 4 + k] = hb[n * 4 + k]; bw[n * 4 + k] = hw[n * 4 + k] } has[n] = 1 }   // ふちの頂点も、付く先と同じ重みにする
  }
  // ふちの頂点は、となりの中身の頂点と同じ動きにする
  for (let queue = solidNodes.filter((n) => has[n]), next; queue.length; queue = next) {
    next = []
    for (const n of queue) for (const q of cellsOf(n)) if (any[q]) for (const m of corners(q)) if (!has[m]) { for (let k = 0; k < 4; k++) { bi[m * 4 + k] = bi[n * 4 + k]; bw[m * 4 + k] = bw[n * 4 + k] } has[m] = 1; next.push(m) }
  }
  // つなぎ目（joint。三つ編みのつけ根など）: 上の端は、つながる先（頭の髪）とまったく同じ重みにし、下へ行くほど、自分の骨の重みに替えていく。
  // 1 つの髪を 2 つのパーツに切り分けてあっても、切り口で段にならない（切り口の上下が、同じ動きになる）
  if (host && part.joint) {
    const [y0, y1] = part.joint.y
    for (let n = 0; n < nx * ny; n++) {
      if (!used[n]) continue
      const t = 1 - smooth(y0, y1, xy(n)[1]); if (t <= 0) continue
      const own = has[n] ? 1 - t : 0, mix = new Map()
      for (let k = 0; k < 4; k++) { if (own && bw[n * 4 + k] > 0) mix.set(bi[n * 4 + k], (mix.get(bi[n * 4 + k]) ?? 0) + bw[n * 4 + k] * own); if (hw[n * 4 + k] > 0) mix.set(hb[n * 4 + k], (mix.get(hb[n * 4 + k]) ?? 0) + hw[n * 4 + k] * (1 - own)) }
      const o = [...mix].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = o.reduce((a, v) => a + v[1], 0) || 1
      for (let k = 0; k < 4; k++) { bi[n * 4 + k] = o[k]?.[0] ?? 0; bw[n * 4 + k] = (o[k]?.[1] ?? 0) / sum }
      has[n] = 1
    }
  }
  // 使う頂点だけを詰める
  const id = new Int32Array(nx * ny).fill(-1), nodes = []; for (let n = 0; n < nx * ny; n++) if (used[n]) { id[n] = nodes.length; nodes.push(n) }
  const N = nodes.length, rest = new Float32Array(N * 2), I = new Uint8Array(N * 4), Wt = new Float32Array(N * 4), col = new Float32Array(N * 3)
  const hue = (b) => { const h = (b * 0.618) % 1, f = (k) => { const t = (h * 6 + k) % 6; return 1 - clamp(Math.min(t, 4 - t), 0, 1) * 0.75 }; return [f(5), f(3), f(1)] }
  nodes.forEach((n, v) => {
    const [x, y] = xy(n); rest[v * 2] = Math.min(W, x); rest[v * 2 + 1] = Math.min(H, y)
    if (!has[n]) bw[n * 4] = 1
    for (let k = 0; k < 4; k++) { I[v * 4 + k] = bi[n * 4 + k]; Wt[v * 4 + k] = bw[n * 4 + k]; const h = hue(bi[n * 4 + k]); for (let j = 0; j < 3; j++) col[v * 3 + j] += h[j] * bw[n * 4 + k] }
  })
  const weightOf = (v, names) => { let s = 0; for (let k = 0; k < 4; k++) if (names.includes(av.bones[I[v * 4 + k]].id)) s += Wt[v * 4 + k]; return s }
  // 三角形。奥の骨から順に描く（腕は胴の手前）
  // すき間をまたぐふちのマス（角どうしが、まったく別の骨に付いている）は描かない。腕を上げたときに、裾との間で細く引きのばされるため
  const apart = (u, v) => { let same = 0; for (let k = 0; k < 4; k++) for (let j = 0; j < 4; j++) if (I[u * 4 + k] === I[v * 4 + j]) same += Math.min(Wt[u * 4 + k], Wt[v * 4 + j]); return same < 0.15 }
  const cells = []; for (let q = 0; q < cols * rows; q++) if (any[q]) {
    const k = corners(q).map((n) => id[n])
    if (!solid[q] && (apart(k[0], k[3]) || apart(k[1], k[2]) || apart(k[0], k[1]) || apart(k[2], k[3]))) continue
    cells.push([part.z ?? Math.max(...k.map((v) => av.bones[I[v * 4]].z ?? 0)), k])   // パーツに z があれば、骨の z より優先（胸を腕の手前に、など）
  }
  // 揺れる所（髪・裾など）: 骨で曲げたあとに、遅れて付いてくる分を足す
  const soft = (av.soft ?? []).map((s) => {
    if (s.part && s.part !== part.id && s.part !== part.follow && s.part !== part.joint?.part) return []   // 別のパーツにした物（スカートなど）は、そのパーツと、それに付いて動くパーツ（髪の上の髪飾りなど）、つなぎ目でつながるパーツだけを揺らす
    const list = []; let len = 0; const L = [0]; if (s.chain) for (let k = 1; k < s.chain.length; k++) L.push((len += Math.hypot(s.chain[k][0] - s.chain[k - 1][0], s.chain[k][1] - s.chain[k - 1][1])))
    for (let v = 0; v < N; v++) {
      const p = [rest[v * 2], rest[v * 2 + 1]]; let w = 0, t = 0
      if (s.chain) { let best = Infinity; for (let k = 1; k < s.chain.length; k++) { const [d, u] = segDist(p, s.chain[k - 1], s.chain[k]); if (d < best) { best = d; t = (L[k - 1] + (L[k] - L[k - 1]) * u) / len } } w = 1 - smooth(s.r * 0.55, s.r, best) }
      else { const [x0, y0, x1, y1] = s.box, f = s.feather ?? 12; w = smooth(x0 - f, x0 + f, p[0]) * (1 - smooth(x1 - f, x1 + f, p[0])) * smooth(y0 - f, y0 + f, p[1]) * (1 - smooth(y1, y1 + f, p[1])); t = clamp((p[1] - y0) / (y1 - y0), 0, 1) }
      if (s.on) w *= weightOf(v, s.on)
      if (w > 0.01) list.push(v, w, t)
    }
    return list
  })
  // 胸から先の骨（首・頭・肩・腕）に付いている割合。息やおじぎで、胸と一緒に動かすため
  const below = (b) => { for (let k = av.bones.find((o) => o.id === b.parent); k; k = av.bones.find((o) => o.id === k.parent)) if (k.id === 'chest') return true; return false }
  const limbs = av.bones.filter(below).map((b) => b.id), headW = new Float32Array(N), limbW = new Float32Array(N)
  const under = (b, top) => { for (let k = b; k; k = av.bones.find((o) => o.id === k.parent)) if (k.id === top) return true; return false }
  const heads = av.bones.filter((b) => under(b, 'head')).map((b) => b.id)   // 頭と、頭から下がる物（三つ編みなど）
  for (let v = 0; v < N; v++) { headW[v] = weightOf(v, heads); limbW[v] = weightOf(v, limbs) }
  return { N, rest, I, Wt, col, cells, soft, headW, limbW, grid: { bi, bw, has } }
}

/** 顔の向きで、絵の上の点 (x, y) が動く割合（横・縦。顔の半径が 1）。イトハ（frontend/src/guide/itoha/mesh.ts）の式を、顔の大きさの比に直したもの:
    中央ほど大きくずらし（13・8px ÷ 顔の半径 150・135）、頭の全体を少し送り（4px）、向いた側の奥を詰める（横の距離の 2 乗 ÷ 9000）。1 枚の面ごと曲げるので、パーツごとの差は付けない。
    詰める項は、頭の幅の少し外で止める（イトハは、頭より外に絵がない。長い髪の先が、逆へ振れないように） */
function faceTurn(f, x, y) {
  const [cx, cy] = f.center, [rx, ry] = f.radius, fx = (x - cx) / rx, fy = (y - cy) / ry, dome = Math.exp(-(fx * fx + fy * fy) * 1.1)
  return [13 / 150 * dome + 4 / 150 - 150 / 9000 * Math.min(fx * fx, 1.6), 8 / 135 * dome]
}
/** 骨 id が、骨 top か、その先にあるか */
const underBone = (bones, id, top) => { for (let b = bones.find((o) => o.id === id), n = 0; b && n < 40; b = bones[b.parent], n++) if (b.id === top) return true; return false }
/** 気持ちの平面（快さ・興奮。どちらも -1〜1）での、表情の置き場所（感情円環モデル）。まん中が、ふつうの顔 */
const FEEL = { joy: [0.8, 0.5], fun: [0.7, -0.5], angry: [-0.7, 0.65], sad: [-0.75, -0.5] }

/** パーツごとの網を 1 つにまとめる。描く順番は、骨の z（奥から）→ パーツの並び順 */
function assemble(av, layers) {
  const hostOf = (L) => L.follow ?? L.joint?.part
  const ms = layers.map((L) => (hostOf(L) ? null : buildMesh(av, L, L)))   // 先に、付く先になるパーツ。次に、付いて動くパーツと、つなぎ目でつながるパーツ
  layers.forEach((L, n) => { if (hostOf(L)) ms[n] = buildMesh(av, L, L, ms[layers.findIndex((o) => o.id === hostOf(L) && !hostOf(o))]?.grid) })
  const N = ms.reduce((s, m) => s + m.N, 0)
  const all = { N, rest: new Float32Array(N * 2), I: new Uint8Array(N * 4), Wt: new Float32Array(N * 4), col: new Float32Array(N * 3), headW: new Float32Array(N), limbW: new Float32Array(N), shift: new Float32Array(N * 2), layer: new Uint8Array(N), iris: new Float32Array(N), turnCol: new Float32Array(N * 3) }
  // 顔の向きの効き方は、パーツごとに変える（奥行き）。付いて動くパーツは、付く先と同じ
  const faceLayer = layers.findIndex((L) => L.id === av.face?.part)   // 目玉を寄せるのは、顔を描くパーツだけ（前髪や髪飾りは寄せない）
  const cells = [], lists = (av.soft ?? []).map(() => [])
  let at = 0
  ms.forEach((m, n) => {
    for (const k of ['rest', 'I', 'Wt', 'col', 'headW', 'limbW']) all[k].set(m[k], at * (all[k].length / N))
    for (let v = 0; v < m.N; v++) { all.shift[(at + v) * 2] = layers[n].shift[0]; all.shift[(at + v) * 2 + 1] = layers[n].shift[1]; all.layer[at + v] = n; all.iris[at + v] = faceLayer < 0 || n === faceLayer ? m.headW[v] : 0 }
    for (const [z, k] of m.cells) cells.push([z, n, k.map((v) => v + at)])
    m.soft.forEach((list, i) => { for (let k = 0; k < list.length; k += 3) lists[i].push(list[k] + at, list[k + 1], list[k + 2]) })
    at += m.N
  })
  cells.sort((p, q) => p[0] - q[0] || p[1] - q[1])
  const tri = [], line = []
  for (const [, , [a, b, d, e]] of cells) { tri.push(a, b, d, b, e, d); line.push(a, b, a, d, b, d, b, e, d, e) }
  const soft = (av.soft ?? []).map((s, i) => ({ ...s, list: new Float32Array(lists[i]), sx: [new Spring(s.k ?? 70, s.c ?? 6), new Spring((s.k ?? 70) * 0.55, (s.c ?? 6) * 0.8)], sy: new Spring(120, 9), ready: false }))
  // 差し替えるパーツ（show が 'rest' か 'open'。気をつけの手と、開いた手など）: 頂点・どちらのときに描くか・左右
  const swap = []; for (let v = 0; v < N; v++) { const s = layers[all.layer[v]].show; if (s) swap.push(v, s === 'rest' ? 1 : 2, /R(\.|$)/.test(av.bones[all.I[v * 4]].id) ? 1 : 0) }
  return { ...all, tri: new Uint16Array(tri), line: new Uint16Array(line), soft, swap: new Int32Array(swap), sway: swayWeights(av, all, layers) }
}

/** 胸のやわらかい部分（NatuPy）: 頂点ごとに、表面の 19 点のどれに、どれだけ付いていくかを決める。
    式は NatuPy の examples/character.py の vertex_weights と同じ。ただし、絵には奥行きがないので、距離は正面から見た 2 次元で測る */
/** 胸の揺れの係数。SWAY_DATA は、名前（例 "635.07_bra"）ごとの表。支えの条件（なし・ビキニ・ブラ・スポブラ）は、衣装ごとに sway.data で選ぶ */
const swayRead = new Map()
function swayData(s, name = s?.data) {
  const D = typeof SWAY_DATA === 'undefined' ? null : SWAY_DATA; if (!D || !s) return null
  if (D.readout) return D
  if (typeof D[name] !== 'string') return D[name] ?? null
  if (!swayRead.has(name)) swayRead.set(name, JSON.parse(D[name]))   // 文字列で入れてある係数は、使うときに 1 回だけ読む
  return swayRead.get(name)
}
function swayWeights(av, mesh, layers) {
  const s = av.sway, data = swayData(s, s?.drawn ?? s?.data)
  if (!s || !data || typeof SwayModel === 'undefined') return null
  const pts = SWAY_POINTS.map((k) => data.readout.points[k].rest), n3 = pts[SWAY_POINTS.indexOf('N3')], spread = 0.022, reach = 0.05
  const on = av.bones.map((b) => s.on.includes(b.id)), part = layers.findIndex((L) => L.id === (s.part ?? 'body'))
  return ['L', 'R'].map((side) => {
    const tip = s.tips[side], sign = side === 'L' ? 1 : -1, ids = [], ws = []
    for (let v = 0; v < mesh.N; v++) {
      if (layers.length > 1 && mesh.layer[v] !== part) continue
      let body = 0; for (let k = 0; k < 4; k++) if (on[mesh.I[v * 4 + k]]) body += mesh.Wt[v * 4 + k]
      if (body < 0.01) continue
      // 絵の座標 → 胸郭の座標（x は体の左＝画面の右、y は上）。右側は、左側の鏡写しで測る
      const x = sign * (mesh.rest[v * 2] - tip[0]) / s.scale + n3[0], y = -(mesh.rest[v * 2 + 1] - tip[1]) / s.scale + n3[1]
      const d = pts.map((q) => Math.hypot(x - q[0], y - q[1])), q = Math.max(0, 1 - Math.min(...d) / reach), fade = q * q * (3 - 2 * q) * body
      if (fade < 1e-3) continue
      const w = d.map((r) => Math.exp(-0.5 * (r / spread) ** 2)), sum = w.reduce((a, b) => a + b, 0) || 1
      ids.push(v); for (const r of w) ws.push(fade * r / sum)
    }
    return { side, ids: new Uint32Array(ids), w: new Float32Array(ws) }
  })
}

const VERT = `attribute vec2 p, r, s; attribute vec3 k; uniform vec4 view, face; uniform vec2 tsize; varying vec2 uv, fv; varying vec3 col;
void main(){ uv = (r+s)/tsize; fv = (r-face.xy)/face.zw; col = k; vec2 n = (p-view.xy)/view.zw; gl_Position = vec4(n.x*2.0-1.0, 1.0-n.y*2.0, 0.0, 1.0); }`
const FRAG = `precision mediump float; varying vec2 uv, fv; varying vec3 col; uniform sampler2D tex, over; uniform float mode;
void main(){
  vec4 c = texture2D(tex, uv);
  if (fv.x > 0.0 && fv.x < 1.0 && fv.y > 0.0 && fv.y < 1.0) { vec4 o = texture2D(over, fv); c = vec4(o.rgb*c.a + c.rgb*(1.0-o.a), c.a); }
  if (mode > 1.5) c = vec4(mix(c.rgb, col*c.a, 0.7), c.a);
  else if (mode > 0.5) c = vec4(0.08, 0.32, 0.62, 0.62);
  gl_FragColor = c;
}`

/** 着せ替え: av.wardrobe の選び方（{ hair, acc, outfit }）から、その組み合わせの数値を作る。
    パーツ・骨・揺れの "set"（"hair/pop" のように、枠/名前。配列なら、どれかに当たれば使う）で、使うものを選ぶ。
    "@front"（その髪型の前髪）・"@body"（その衣装の胴）・"@bust"（その衣装の胸）は、選んだものの id に読み替える */
const dressed = new Map()
function dress(av, sel) {
  const W = av.wardrobe; if (!W) return av
  const key = Object.keys(W).map((s) => sel[s]).join('|')
  if (!dressed.has(av)) dressed.set(av, new Map())
  const memo = dressed.get(av); if (memo.has(key)) return memo.get(key)
  const on = (x) => !x.set || [].concat(x.set).some((s) => { const [slot, name] = s.split('/'); return sel[slot] === name })
  const hair = W.hair?.[sel.hair] ?? {}, outfit = W.outfit?.[sel.outfit] ?? {}
  const alias = { '@front': hair.front, '@body': outfit.body ?? 'body', '@bust': outfit.bust ?? 'bust' }, to = (v) => alias[v] ?? v
  const out = {
    ...av, wardrobe: undefined, bones: av.bones.filter(on),
    parts: av.parts.filter(on).map((q) => ({ ...q, follow: q.follow && to(q.follow), ...(q.joint ? { joint: { ...q.joint, part: to(q.joint.part) } } : {}), ...(q.tintAll ? { tintBase: hair.color } : {}) })),
    soft: (av.soft ?? []).filter(on).map((s) => ({ ...s, part: s.part && to(s.part) })),
    face: { ...av.face, part: to(av.face.part) }, sway: av.sway && { ...av.sway, ...(outfit.sway ?? {}), part: to(av.sway.part) },
    tints: av.tints && { ...av.tints, hair: { ...av.tints.hair, natural: hair.color ?? null } }
  }
  memo.set(key, out); return out
}

const actors = new Set()
let last = 0
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now
  for (const a of actors) if (a.visible && a.mesh) a.tick(dt)
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)

/** 絵を読み、網と目・口の部品を用意する。人物ごとに 1 回だけ */
const assets = new Map(), pics = new Map()
const pic = (src) => { if (!pics.has(src)) pics.set(src, (async () => { const i = new Image(); i.src = src; await i.decode(); return i })()); return pics.get(src) }
function loadAvatar(av, urls) {
  if (!assets.has(av)) assets.set(av, (async () => {
    const img = {}, P0 = av.face.painted ?? {}
    const want = new Set([...(av.parts ?? [{ img: 'base' }]).map((q) => q.img), 'closed', 'smile', ...Object.values(P0.eyes ?? {}), ...Object.values(P0.mouth?.use ?? {})])   // この組み合わせで使う絵だけ
    await Promise.all(Object.entries(urls).filter(([k]) => want.has(k)).map(async ([k, src]) => { img[k] = await pic(src) }))
    const [W, H] = av.size
    // 余白を切って書き出した絵（crops: 名前 → 元の絵の中での左上）も、切っていない絵も、元の絵の座標で描く。
    // 全面の作業用の絵をパーツの数だけ持つと、スマホではメモリーが足りなくなるので、要る範囲だけを作る
    const draw = (g, k, x, y) => { const at = av.crops?.[k]; at ? g.drawImage(img[k], at[0] - x, at[1] - y) : g.drawImage(img[k], -x, -y, W, H) }
    const paint = (k, [x, y, w, h]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', { willReadFrequently: true }), k, x, y); return c }
    const areaOf = (k) => { const at = av.crops?.[k]; return at ? [...at, img[k].naturalWidth, img[k].naturalHeight] : [0, 0, W, H] }
    // パーツ（parts がなければ、元の絵 1 枚）を読み、絵のある範囲だけを 1 枚の絵に詰める。網はパーツごとに張る
    const layers = (av.parts ?? [{ id: 'base', img: 'base' }]).map((p) => {
      const [X, Y, w, h] = areaOf(p.img), whole = paint(p.img, [X, Y, w, h]), d = whole.getContext('2d').getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = 0, y1 = 0
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
      const bw = x1 + 1 - x0, bh = y1 + 1 - y0, alpha = new Uint8Array(bw * bh), box = [X + x0, Y + y0, bw, bh]
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) alpha[y * bw + x] = d[((y + y0) * w + x + x0) * 4 + 3]
      const cv = paint(p.img, box); whole.width = whole.height = 0   // Safari は、手放した canvas をすぐには片付けない
      return { ...p, cv, alpha, box }
    })
    const pad = 8; let ax = pad, ay = pad, row = 0, wide = 0
    for (const L of layers) { const [x, y, w, h] = L.box; if (ax + w + pad > 2048) { ax = pad; ay += row + pad; row = 0 } L.at = [ax, ay]; L.shift = [ax - x, ay - y]; ax += w + pad; row = Math.max(row, h); wide = Math.max(wide, ax) }
    const pot = (n) => 2 ** Math.ceil(Math.log2(n)), tex = document.createElement('canvas'); tex.width = pot(wide); tex.height = pot(ay + row + pad)   // 縮めてもちらつかないよう、2 のべき乗の大きさにして縮小用の絵を作らせる
    const base = document.createElement('canvas'); base.width = W; base.height = H
    for (const L of layers) { const [x, y, w, h] = L.box; tex.getContext('2d').drawImage(L.cv, L.at[0], L.at[1]); base.getContext('2d').drawImage(L.cv, x, y); L.cv.width = L.cv.height = 0 }
    const data = base.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data
    // 目の差し替え: 閉じた目の絵から、目の周りだけを、ふちをぼかして切り出す
    const f = av.face.feather ?? 6
    const patch = (k, [x0, y0, x1, y1]) => {
      const w = x1 - x0, h = y1 - y0, make = (fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d')); return c }
      // ふちをぼかした四角。影だけをキャンバスに落とす（四角そのものは外に置く）
      const mask = make((g) => { g.shadowColor = '#000'; g.shadowBlur = f; g.shadowOffsetX = 1000; g.fillRect(f * 1.5 - 1000, f * 1.5, w - f * 3, h - f * 3) })
      return make((g) => { img[k] ? draw(g, k, x0, y0) : g.drawImage(base, -x0, -y0); g.globalCompositeOperation = 'destination-in'; g.drawImage(mask, 0, 0) })
    }
    const smiling = img.smile ? 'smile' : 'closed'
    const eyes = { closed: av.face.eyes.map((e) => patch('closed', e)), smile: av.face.eyes.map((e) => patch(smiling, e)) }
    // 描いた差分（face.painted）: 目と口を、表情ごとの絵から切り出す。無い絵は飛ばす（そのときは、上の閉じた目と、線で描く口を使う）
    const P = av.face.painted ?? {}, eyesP = {}, mouthP = {}
    for (const [state, k] of Object.entries(P.eyes ?? {})) if (img[k]) eyesP[state] = av.face.eyes.map((e) => patch(k, e))
    for (const [state, k] of Object.entries(P.mouth?.use ?? {})) if (img[k]) mouthP[state] = patch(k, P.mouth.box)
    // 口の周りの肌の色は、絵から拾う
    const m = av.face.mouth, px = (x, y) => { const o = ((y | 0) * W + (x | 0)) * 4; return [data[o], data[o + 1], data[o + 2]] }
    const pts = [px(m.x - m.cover[0] * 1.15, m.y), px(m.x + m.cover[0] * 1.15, m.y), px(m.x, m.y + m.cover[1] * 1.25)]
    const skin = [0, 1, 2].map((k) => Math.round(pts.reduce((s, p) => s + p[k], 0) / pts.length))
    // 色を替えられるパーツ（tint。髪など）: まとめた絵の中での場所を覚えておく。tintBox は、そのパーツの中で色を替える範囲（元の絵の座標）
    const tints = layers.filter((L) => L.tint).map((L) => { const [x, y, w, h] = L.box, b = L.tintBox; return b ? { group: L.tint, strict: true, base: L.tintBase, at: [b[0] + L.shift[0], b[1] + L.shift[1], b[2] - b[0], b[3] - b[1]] } : { group: L.tint, all: !!L.tintAll, base: L.tintBase, at: [L.at[0], L.at[1], w, h] } })
    return { base, tex, tints, eyes, eyesP, mouthP, skinRGB: skin, mesh: assemble(av, layers) }
  })())
  return assets.get(av)
}

class Avatar {
  constructor(canvas, av, urls, { view = 'bust' } = {}) {
    Object.assign(this, { canvas, av, t: Math.random() * 9, visible: false, still: false, debug: 0, viewName: view })
    this.noise = [makeNoise(), makeNoise(), makeNoise(), makeNoise()]
    this.goal = Object.fromEntries(PARAMS.map((k) => [k, 0])); this.sp = Object.fromEntries(PARAMS.map((k) => [k, new Spring(...(STIFF[k] ?? [170, 17]))]))
    this.flag = { smile: 0, waving: 0 }; this.smile = 0; this.wave = 0; this.hop = 0; this.hopV = 0; this.ride = 0; this.track = null; this.seri = null
    this.ws = new Spring(14, 2 * Math.sqrt(14) * 0.9); this.wsLast = 0; this.trunk = { x: [0, 0, 0], v: [0, 0, 0] }; this.bob = new Spring(...TRUNK); this.armF = new Spring(100, 18)
    this.bPh = Math.random(); this.bPer = 3.8; this.bLag = 0; this.swayOn = true; this.swayPeak = 0
    this.blinkIn = expo(2.5) + 0.8; this.blinkT = -1; this.lid = 0
    this.target = null; this.pointAt = null; this.face = { x: 0, y: 0 }; this.eye = { x: 0, y: 0, t: -1, from: [0, 0] }; this.head = [0, 0]; this.glance = { x: 0, y: 0, left: 1 }; this.avert = 0; this.near = 0; this.fix = [0, 0]; this.fixT = 1; this.hairSp = new Spring(60, 5.5); this.hairTurn = 0
    this.queue = []; this.sound = 'n'; this.left = 0; this.lip = { ...LIP.rest }
    this.mood = null; this.moodLv = { angry: 0, sad: 0, fun: 0 }; this.mw = {}   // 表情（喜は smile と同じ）と、描いた口ごとの濃さ
    this.feel = { x: 0, y: 0, vx: 0, vy: 0, goal: null, w: 14, apex: 0, clock: 0, late: [[0, 0]], lateJoy: 0 }; this.feelAt = null
    this.view = null; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', av.name)
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting }); this.io.observe(canvas); actors.add(this)
    this.urls = urls; this.tintNow = {}; this.wear(av)
  }
  /** 着せ替え: 別の数値（パーツ・骨・揺れ。dress で作る）に替え、絵と網を作り直す。表情・画角・身ぶり・髪の色は引き継ぐ */
  wear(av) {
    const job = (this.ready = loadAvatar(av, this.urls).then((a) => {
      if (this.ready !== job) return   // 先に、次の着せ替えが始まった
      this.mesh = null; this.av = av; this.skeleton(av); Object.assign(this, a); this.patch0 = { eyes: a.eyes, eyesP: a.eyesP, mouthP: a.mouthP }
      this.out = new Float32Array(this.mesh.N * 2); this.tinted = null; this.models = null; this.shapes = null; this.leanDy = null; this.initGL()
      for (const g of Object.keys(av.tints ?? {})) this.setTint(g, this.tintNow[g] ?? null)
      this.tick(0)
    }))
    return job
  }
  skeleton(av) {
    this.bones = av.bones.map((b, i) => ({ ...b, i, parent: av.bones.findIndex((p) => p.id === b.parent), foot: av.bones.findIndex((p) => p.id === b.aim) }))
    // 立ち姿での、腕の開き（体の縦の線からの角度）。肩の連動は、ここからの合計の角度で決める
    // 元の姿（pose）: 絵を、腕や脚を広げた姿（ウィトルウィウス的人体図の形）で描いたときに、立ち姿へ戻す分。角度は度、移動は絵の px。身ぶりの数値は、立ち姿からの差のまま使える
    this.pose = av.pose ?? {}; this.open = { L: false, R: false }   // open: 手を開いているか（腕を上げたら開く）
    this.abd = Object.fromEntries(['L', 'R'].map((s) => { const u = av.bones.find((b) => b.id === `arm${s}.upper`), o = u?.pivot ?? u?.a; return [s, u ? Math.atan2(Math.abs(u.b[0] - o[0]), u.b[1] - o[1]) / RAD + (this.pose[`arm${s}U`] ?? 0) : 0] }))
    this.M = this.bones.map(() => move(0, 0)); this.U = av.size[1] / 1536   // 長さの数値は、高さ 1536 の絵を基準に決めてある
    this.gravity = 9.80665 * (av.meter ?? av.sway?.scale ?? 700 * this.U)   // 重力（px/s²）。1 m が何 px か（meter）が無ければ、胸の揺れの縮尺を使う
  }
  destroy() { actors.delete(this); this.io.disconnect(); this.gl?.getExtension('WEBGL_lose_context')?.loseContext() }
  initGL() {
    this.face2d = document.createElement('canvas'); this.face2d.width = this.face2d.height = 256; this.ctx = this.face2d.getContext('2d')
    const gl = (this.gl = this.canvas.getContext('webgl', { premultipliedAlpha: true, antialias: true })), m = this.mesh
    if (!gl) { this.flat = this.canvas.getContext('2d'); return }   // 使えない端末では、止まった絵を出す
    const prog = gl.createProgram()
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
      gl.attachShader(prog, s)
    }
    gl.linkProgram(prog); gl.useProgram(prog)
    const attr = (name, data, size, usage = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage); const l = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); return b }
    // 顔の描き直し（目と口）は、顔のあるパーツ（face.part）だけに掛ける。ほかのパーツ（髪など）は、絵の引き方を変えずに、顔の範囲の外へ逃がす
    const fp = this.av.parts?.findIndex((q) => q.id === this.av.face.part) ?? -1, rest = m.rest.slice(), shift = m.shift.slice()
    if (fp >= 0) for (let v = 0; v < m.N; v++) if (m.layer[v] !== fp) { rest[v * 2] -= 8192; shift[v * 2] += 8192 }
    const f0 = this.av.face, lerp3 = (a, b, t) => a.map((c, i) => c + (b[i] - c) * t)
    for (let v = 0; v < m.N; v++) {   // 顔の向きが効く範囲の色（仕組みを見る用）
      const t = faceTurn(f0, m.rest[v * 2], m.rest[v * 2 + 1])[0] * m.headW[v] / (17 / 150), grey = [0.5, 0.5, 0.52]
      m.turnCol.set(t >= 0 ? (t < 0.3 ? lerp3(grey, [1, 0.86, 0.1], t / 0.3) : lerp3([1, 0.86, 0.1], [1, 0.12, 0.1], Math.min(1, (t - 0.3) / 0.7))) : lerp3(grey, [0.1, 0.42, 1], Math.min(1, -t / 0.3)), v * 3)
    }
    attr('r', rest, 2); attr('s', shift, 2); this.kTurn = attr('k', m.turnCol, 3); this.kBone = attr('k', m.col, 3); this.kLoc = gl.getAttribLocation(prog, 'k'); this.kNow = this.kBone; this.pos = attr('p', this.out, 2, gl.DYNAMIC_DRAW)
    this.tris = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.tris); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.tri, gl.STATIC_DRAW)
    this.lines = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.lines); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.line, gl.STATIC_DRAW)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    const texture = (unit, src) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t }
    this.tex0 = texture(0, this.tex); texture(1, this.face2d)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    this.u = new Proxy({}, { get: (c, k) => (c[k] ??= gl.getUniformLocation(prog, k)) })
    gl.uniform1i(this.u.tex, 0); gl.uniform1i(this.u.over, 1); gl.uniform2f(this.u.tsize, this.tex.width, this.tex.height); gl.uniform4f(this.u.face, ...this.av.face.rect)
  }

  /* ---- 外から使う命令 ---- */
  /** 身ぶり。名前は GESTURES の鍵 */
  act(name) { if (this.still || this.seri) return; this.rest(); this.track = { steps: [...GESTURES[name]], t: 0 }; if (name === 'tilt') this.avert = 1.3 }
  /** いまの身ぶりをやめ、行き先を基本の姿に戻す。身ぶりは終わりの合図（振るのをやめる・笑顔を戻す）を並びの後ろに持つので、途中で替えると、それが届かずに残る。
      いまの姿勢と速さには触れない（ばねが、そこからなめらかに戻す）。息・体重移動・ゆらぎ・まばたき・髪も、そのまま続ける */
  rest() { this.track = this.pointAt = null; this.avert = 0; for (const k of PARAMS) this.goal[k] = 0; for (const k in this.flag) this.flag[k] = 0 }
  /** 手で指す先（DOM の要素か {x, y}）。null でやめる。近い側の腕を、肩から相手へまっすぐ向ける */
  point(target) { if (target && !this.pointAt) this.rest(); this.pointAt = target; if (!target) for (const k of ['armLU', 'armRU', 'armLF', 'armRF', 'handL', 'handR']) this.goal[k] = 0 }
  /** 見る先。DOM の要素か {x, y}（画面の座標）。null で正面 */
  look(target) { this.target = target }
  /** 読みがなに合わせて口を動かす。かかる秒数を返す */
  speak(yomi, rate = 1) { this.queue = visemes(yomi).map(([s, d, ...more]) => [s, d * rate, ...more]); this.left = 0; return this.queue.reduce((s, v) => s + v[1], 0) }
  hush() { this.queue = []; this.left = 0; this.sound = 'n' }
  /** 画角: bust（バストアップ）・half（上半身）・full（全身）など、avatar.json の views の鍵 */
  setView(name, now = false) { this.viewName = name; if (now) this.view = null }
  /** せりから出る: いまの姿が床の下へ沈み、画角を替えてから出てくる。'bust' は枠の中で顔を出し、ほか（全身）は飛び出して着地する。
      fresh なら、沈まずに出る所から始める。出終えたら（着地して立ったら）解決する。途中で別の出入りが始まったら、解決しない */
  enter(view, { fresh = false } = {}) { return new Promise((done) => { this.startSeri(view, done); if (fresh) { this.seriCut(); this.blank() } }) }
  /** 次に描くまで、何も見せない。前の画角で描いた絵が、替えたあとの範囲に 1 コマ残るのを防ぐ */
  blank() { const gl = this.gl; if (gl) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT) } else this.flat?.clearRect(0, 0, this.canvas.width, this.canvas.height) }
  /** せりへ沈み、そのまま出てこない（交代で消えるとき） */
  leave() { this.startSeri(null) }
  startSeri(view, done) {
    const full = this.viewName !== 'bust'; this.rest()
    if (full) this.track = { steps: [[0, { rootY: 30, bow: 0.2 }]], t: 0 }
    this.seri = { view, done, t: 0, step: 'sink', from: this.ride, depth: (full ? SERI.depth : SERI.bust) * this.U, sec: full ? SERI.sinkStand : SERI.sinkBust }
  }
  /** 床の下にいる間に、画角を替える。体が瞬間に移るので、揺れの計算は、止まった状態から始め直す */
  seriCut() {
    const S = this.seri, full = S.view !== 'bust'
    S.depth = (full ? SERI.depth : SERI.bust) * this.U; S.t = 0; S.step = full ? 'lift' : 'peek'; this.ride = -S.depth; this.hop = this.hopV = 0
    this.viewName = S.view; this.view = this.viewGoal(); this.onView?.(S.view)
    this.goal.rootY = this.goal.bow = 0
    if (full) { this.track = { steps: [...SERI_LEAP], t: 0 }; for (const [k, v] of Object.entries(SERI_LEAP[0][1])) { const x = ANGLES.includes(k) ? v * RAD : k === 'rootY' ? v * this.U : v; this.goal[k] = x; if (this.sp[k]) { this.sp[k].x = x; this.sp[k].v = 0 } } }
    this.kin = null; for (const s of this.mesh.soft) s.ready = false
  }
  stepSeri(dt) {
    const S = this.seri, end = () => { this.seri = null; S.done?.() }; S.t += dt
    if (this.hop > 0 || this.hopV > 0) { this.fall(dt); if (this.hop <= 0) { this.land(); if (S.step === 'lift') S.step = 'land' } }   // 跳ねている途中で沈み始めたときの着地は、登場の着地ではない
    if (S.step === 'sink') { const u = Math.min(1, S.t / S.sec); this.ride = S.from - (S.depth + S.from) * u * u; if (u === 1) { if (S.view) this.seriCut(); else S.step = 'gone' } }
    else if (S.step === 'peek') { const u = Math.min(1, S.t / SERI.peek) - 1; this.ride = -S.depth * -(1.9 * u * u * u + 0.9 * u * u); if (u === 0) { this.ride = 0; end() } }   // 少し行き過ぎて戻る
    else if (S.step === 'lift') { const u = Math.min(1, S.t / SERI.lift) - 1; this.ride = -S.depth * u * u; if (u === 0) this.ride = 0 }   // 床でぴたりと止まる
    else if (S.step === 'land' && !this.track) end()
  }
  /** 重力だけで動く 1 コマ。半コマ分の落ちも入れて、画面の更新の速さ（毎秒 60 コマ・120 コマ）で高さが変わらないようにする */
  fall(dt) { this.hop += this.hopV * dt - this.gravity * dt * dt / 2; this.hopV -= this.gravity * dt }
  /** 着地の勢いの一部は、しゃがむ動き（rootY のばね）へ */
  land() { this.hop = 0; this.sp.rootY.v += Math.min(340 * this.U, -this.hopV * 0.3); this.hopV = 0 }
  setSmile(v) { this.flag.smile = v ? 1 : 0 }
  /** 表情: 'joy'（喜）・'angry'（怒）・'sad'（哀）・'fun'（楽）。null で元の顔 */
  setMood(name) { this.mood = name || null }
  /** 気持ちを、快さと興奮の 2 つの数（-1〜1）で決める。null で、表情のボタン（setMood）に戻す */
  setFeeling(v, a) { this.feelAt = v == null ? null : [clamp(v, -1, 1), clamp(a, -1, 1)] }
  /** 気持ちの点を動かし、表情の割合を決める。
      感情円環モデル: 喜・怒・哀・楽を、快さと興奮の平面に置く／ソフトマックス関数: 割合は、ふつうの顔も入れて合計 1（重ねても崩れない）／
      臨界減衰: 点は、行き過ぎないばねで動く／感情慣性: 不快から快へは、約 1 秒かける／アペックス: 笑顔は、いちばん濃い所で 0.5 秒止めてから戻す／指数減衰: 笑顔は、約 2 秒かけて消す */
  stepFeeling(dt, want) {
    const F = this.feel
    const goal = want ?? (F.goal === FEEL.joy && F.apex < 0.5 ? FEEL.joy : null), [tx, ty] = goal ?? [0, 0]
    if (goal !== F.goal) F.w = F.x < -0.25 && tx > 0.25 ? 3 : 14
    F.goal = goal
    if (!goal && F.x > 0 && this.smile + (this.moodLv.fun ?? 0) > 0.03) { const e = 1 - Math.exp(-dt / 1.05); F.x -= F.x * e; F.y -= F.y * e; F.vx = F.vy = 0 }
    else for (let n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; n > 0; n--) { F.vx += (F.w * F.w * (tx - F.x) - 2 * F.w * F.vx) * h; F.x += F.vx * h; F.vy += (F.w * F.w * (ty - F.y) - 2 * F.w * F.vy) * h; F.y += F.vy * h }
    const sc = (c) => Math.exp(-((F.x - c[0]) ** 2 + (F.y - c[1]) ** 2) / 0.18), e = { rest: sc([0, 0]) }
    let sum = e.rest; for (const k in FEEL) sum += e[k] = sc(FEEL[k])
    this.smile = e.joy / sum; for (const k in this.moodLv) this.moodLv[k] = e[k] / sum
    F.apex = this.smile > 0.9 ? F.apex + dt : goal === FEEL.joy ? F.apex : 0
  }
  setStill(v) { this.still = v; if (v) { this.hush(); this.track = null; this.pointAt = null; for (const k of PARAMS) { this.goal[k] = 0; this.sp[k].x = this.sp[k].v = 0 } this.flag = { smile: 0, waving: 0 }; this.smile = this.wave = this.hop = this.hopV = this.ride = this.lid = 0; this.seri = null; this.lip = { ...LIP.rest }; this.view = null; this.kin = null; this.tick(0) } }
  /** 0=絵, 1=網を重ねる, 2=骨ごとに色を付ける */
  setDebug(mode) { this.debug = mode }

  /** 画面の点を、絵の座標にする */
  toImage(x, y) { const r = this.canvas.getBoundingClientRect(), v = this.view; return [v[0] + (x - r.left) / r.width * v[2], v[1] + (y - r.top) / r.height * v[3]] }
  center(target) { const o = target.getBoundingClientRect?.(); return o ? [o.left + o.width / 2, o.top + o.height / 2] : [target.x, target.y] }

  tick(dt) {
    const av = this.av, still = this.still
    this.resize(); this.t += dt
    // 画角: 決めた範囲を、キャンバスの縦横の比に合わせて広げる。全身は足もと、バストアップは頭の上をそろえる
    { const goal = this.viewGoal(); this.view = this.view && !still ? this.view.map((v, k) => lag(v, goal[k], dt, 0.16)) : goal }
    if (!still) this.animate(dt)
    this.onLift?.((this.hop + this.ride) / this.U)   // 床からの高さ（床の下なら負）。足もとの影などに使う
    this.solve(); this.skin(dt); this.draw()
  }
  viewGoal() {
    const [x, y, w, h, anchor = 'top'] = this.av.views[this.viewName], A = this.canvas.width / this.canvas.height || 1
    const W2 = Math.max(w, h * A), H2 = W2 / A
    return [x - (W2 - w) / 2, anchor === 'bottom' ? y + h - H2 : anchor === 'center' ? y - (H2 - h) / 2 : y, W2, H2]
  }

  animate(dt) {
    const g = this.goal, f = this.flag
    // 身ぶりの進行
    if (this.track) {
      const tr = this.track; tr.t += dt
      while (tr.steps.length && tr.steps[0][0] <= tr.t) for (const [k, v] of Object.entries(tr.steps.shift()[1])) {
        if (k === 'jump') { this.hopV = v * this.U; if (this.seri) this.sp.rootY.v *= SERI.push } else if (k in f) f[k] = v; else g[k] = ANGLES.includes(k) ? v * RAD : k === 'rootX' || k === 'rootY' ? v * this.U : v
      }
      if (!tr.steps.length) this.track = null
    }
    // 指す: 肩から相手への角度（逆正接）に、腕をまっすぐ向ける
    if (this.pointAt && this.view) {
      const [tx, ty] = this.toImage(...this.center(this.pointAt)), side = tx < this.av.size[0] / 2 ? 'L' : 'R', other = side === 'L' ? 'R' : 'L'
      const up = this.bones.find((b) => b.id === `arm${side}.upper`), o = up.pivot ?? up.a, s = apply(this.M[up.parent], o), rest = Math.atan2(up.b[0] - o[0], up.b[1] - o[1])   // 真下から測った角度。肩の関節から測る
      const want = Math.atan2(tx - s[0], ty - s[1]), raise = clamp((side === 'L' ? rest - want : want - rest) - (this.pose[`arm${side}U`] ?? 0) * RAD, -0.15, 2.5)
      g[`arm${side}U`] = raise; g[`arm${side}F`] = 0.06; g[`hand${side}`] = 0; g[`arm${other}U`] = g[`arm${other}F`] = g[`hand${other}`] = 0
    }
    // 見る向き（イトハと同じ）: 逆正接で見る先を決め、目が先に動き、頭は一次遅れ（0.32 秒、目標の 8 割）で追う。うなずく・首を振るなどの身ぶりの分は、ばねで別に足す
    let look, near = 0
    const eyeOn = this.target ?? this.pointAt
    if (eyeOn) {
      const r = this.canvas.getBoundingClientRect(), [tx, ty] = this.center(eyeOn), fc = this.av.face.center
      const cx = r.left + (fc[0] - this.view[0]) / this.view[2] * r.width, cy = r.top + (fc[1] - this.view[1]) / this.view[3] * r.height
      const dx = tx - cx, dy = ty - cy, ang = Math.atan2(dy, dx), far = Math.min(1, Math.hypot(dx, dy) / (r.width * 0.8))
      look = [Math.cos(ang) * far, Math.sin(ang) * far]; near = 1 - far
    } else if (this.avert > 0) look = [0.6, -0.7]   // 視線回避: 考えている間だけ、斜め上を見る
    else {   // 何もないときも、ときどき目を小さく動かす
      if ((this.glance.left -= dt) <= 0) { const ahead = Math.random() < 0.6; this.glance = { x: ahead ? 0 : (Math.random() - 0.5) * 0.7, y: ahead ? 0 : (Math.random() - 0.5) * 0.3, left: 0.7 + expo(1.8) } }
      look = [this.glance.x, this.glance.y]
    }
    this.avert = Math.max(0, this.avert - dt); this.near = lag(this.near, near, dt, 0.12)
    const E = this.eye, jump = Math.hypot(look[0] - E.x, look[1] - E.y)
    if (E.t >= 0) {   // サッケード: 0.06 秒で跳ぶ
      E.t += dt; const u = Math.min(1, E.t / 0.06), s = u * u * (3 - 2 * u); E.x = E.from[0] + (look[0] - E.from[0]) * s; E.y = E.from[1] + (look[1] - E.from[1]) * s; if (u >= 1) E.t = -1
    } else if (jump > 0.12) { E.t = 0; E.from = [E.x, E.y]; if (jump > 0.7 && this.blinkT < 0) this.blinkT = 0 }   // 離れた所へは、跳ぶ。大きく見る先を変えるときは、まばたきをはさむ
    else { E.x = look[0]; E.y = look[1] }   // 滑動性追従: 動いている物は、同じ速さで追う
    if ((this.fixT -= dt) <= 0) { const a = Math.random() * 6.283; this.fix = [Math.cos(a), Math.sin(a) * 0.6]; this.fixT = 0.7 + Math.random() * 0.6 }   // 固視微動: 約 1 秒ごとに、瞳の幅の 1 割だけ跳ねる
    for (const k of [0, 1]) this.head[k] = lag(this.head[k], look[k] * 0.8, dt, 0.32)
    const fx = this.face.x; this.face.x = clamp(this.head[0] + this.sp.yaw.step(clamp(g.yaw, -1, 1), dt), -1.2, 1.2); this.face.y = clamp(this.head[1] + this.sp.pitch.step(clamp(g.pitch, -1, 1), dt), -1.2, 1.2)
    // まばたき: 間隔は指数分布。閉じるのは速く、開くのはゆっくり
    if (this.blinkT >= 0) { this.blinkT += dt; if (this.blinkT > 0.24) { this.blinkT = -1; this.blinkIn = Math.random() < 0.15 ? 0.12 : 0.7 + expo(3.2) } }
    else if ((this.blinkIn -= dt) <= 0) this.blinkT = 0
    const b = this.blinkT; this.lid = b < 0 ? 0 : b < 0.07 ? b / 0.07 : b < 0.1 ? 1 : 1 - (b - 0.1) / 0.14
    this.wave = lag(this.wave, f.waving, dt, 0.12)
    this.stepFeeling(dt, f.smile ? FEEL.joy : this.feelAt ?? (this.mood ? FEEL[this.mood] ?? null : null))
    // 口: 速く開いて、ゆっくり閉じる
    this.left -= dt
    while (this.left <= 0 && this.queue.length) { const [s, d, c, shut] = this.queue.shift(); this.sound = s; this.shut = shut; this.onSound?.(c, s); this.left += d }
    if (this.left <= 0 && !this.queue.length) this.sound = 'n'
    const speaking = this.queue.length > 0 || this.left > 0
    const S = LIP[speaking ? this.sound : this.smile > 0.5 ? 'joy' : 'rest'], tau = S.h > this.lip.h ? 0.028 : this.shut && speaking ? 0.014 : 0.06
    for (const k in this.lip) this.lip[k] = lag(this.lip[k], S[k], dt, tau)
    // 描いた口: 話している間は音ごとの形、そうでなければ表情の口。1 つだけを濃くし、ほかは薄くしていく
    const MP = this.mouthP ?? {}, pick = (...ks) => ks.find((k) => MP[k]) ?? null
    const top = Object.keys(this.moodLv).find((k) => this.moodLv[k] > 0.5)
    const want = speaking ? { a: this.smile > 0.5 ? pick('joy', 'a', 'e') : pick('a', 'e'), i: pick('i', 'e'), u: pick('u', 'o'), e: pick('e', 'i', 'a'), o: pick('o', 'u'), n: null }[this.sound] ?? null
      : this.smile > 0.5 ? pick('joy', 'a') : top ? pick(top) : null
    for (const k in MP) this.mw[k] = lag(this.mw[k] ?? 0, k === want ? 1 : 0, dt, k === want ? 0.03 : this.shut && speaking ? 0.016 : 0.06)
    { const F = this.feel; F.clock += dt; F.late.push([F.clock, this.mw.joy ?? 0]); while (F.late.length > 1 && F.late[1][0] <= F.clock - 0.1) F.late.shift(); F.lateJoy = F.late[0][1] }   // 0.1 秒前の、笑った口の濃さ（左右非対称に使う）
    // 跳ねるのは放物線。着地で少し沈む
    // 跳ぶ: 空中は、実際の重力で落ちる（胸の揺れの式に入る加速度が、実際と同じになる）。着地の勢いの一部は、しゃがむ動き（rootY のばね）へ
    if (this.seri) this.stepSeri(dt)
    else if (this.hop > 0 || this.hopV > 0) { this.fall(dt); if (this.hop <= 0) this.land() }
    // 待っている間。話している間は頭が小さく動く
    const t = this.t, talk = speaking ? this.noise[2](t * 1.9) : 0, st = this.av.stance, bv = this.breathe(dt)
    const p = (this.p = {}); for (const k of PARAMS) if (k !== 'yaw' && k !== 'pitch') p[k] = this.sp[k].step(g[k], dt)
    // 体重移動: 腰が支える足の側へ寄り、浮いた側が下がる。肩は、その 3 割だけ逆へ傾き、頭はまっすぐを保つ。乗せ替えの間だけ、腰が少し沈む
    if (st && dt > 0) {
      const ws = this.ws.step(weightTransfer(t), dt), T = this.trunk, keep = 1 - (st.spine ?? 0.7)
      for (let n = Math.ceil(dt * 240), h = dt / n; n--;) for (let i = 0; i < 3; i++) { T.v[i] += (TRUNK[0] * ((i ? T.x[i - 1] : ws) - T.x[i]) - TRUNK[1] * T.v[i]) * h; T.x[i] += T.v[i] * h }
      p.rootY += this.bob.step((st.bob ?? 2) * Math.min(1, Math.abs(ws - this.wsLast) / dt / 1.5), dt); this.wsLast = ws
      p.rootX += st.shift * ws; p.rootR += -st.tilt * ws
      const up = st.tilt * (keep * T.x[1] + ws), hd = -st.tilt * keep * T.x[2]
      p.spineR += up * 0.6; p.chestR += up * 0.4; p.neckR += hd * 0.5; p.headR += hd * 0.5
    }
    // 立ち姿のゆらぎ（パーリンノイズ）。足を地面に置いているときは、3.5 割に抑える
    const calm = st ? 0.35 : 1
    p.rootX += this.noise[0](t * 0.1) * 4.5 * this.U * calm; p.spineR += this.noise[3](t * 0.09) * 0.021 * calm
    p.headR += this.noise[1](t * 0.27) * 0.03 + talk * 0.02 + this.face.x * 0.03
    // 腕: 体が傾いても、重力でぶら下がる向きへ、ばねで遅れて戻る（傾きの 65% を打ち消す）。息でも、ごくわずかに動く
    const lean = p.rootR + p.spineR + p.chestR, hang = this.armF.step(-lean * 0.65, dt), puff = (bv - 0.5) * 0.06 * ARM_SWING
    p.armLU += clamp(hang, -ARM_SWING * ARM_INWARD, ARM_SWING) + puff; p.armRU += clamp(-hang, -ARM_SWING * ARM_INWARD, ARM_SWING) + puff
    p.armLF -= bv * 0.025 * ARM_BEND; p.armRF -= bv * 0.025 * ARM_BEND
    // 息: 胸の上下（skin で使う）。肩は、腕の角度に連動して上がり、息にも少し遅れて付いてくる
    p.breath = (bv - 0.45) * 2; this.bLag = lag(this.bLag, bv, dt, 0.3)
    const shrug = (this.bLag - 0.45) * 0.014
    p.shL = girdle(p.armLU / RAD + this.abd.L) + shrug; p.shR = girdle(p.armRU / RAD + this.abd.R) + shrug
    // 手: 腕を 16 度より上げたら開いた手に、9 度より下ろしたら気をつけの手に（境目で、ぱたぱた切り替わらないように幅を持たせる）
    for (const s of ['L', 'R']) { const a = (p[`arm${s}U`] + 0.6 * Math.max(0, p[`arm${s}F`])) / RAD; this.open[s] = this.open[s] ? a > 9 : a > 16 }
    p.yaw = this.face.x; p.pitch = this.face.y + talk * 0.12 - bv * 0.05
    // 目玉（瞳を寄せる量。絵の画素）: 目の向きから、頭が向いた分の半分を引く（前庭動眼反射: 頭が回ると、目は逆へ回って、見る先に残る）。
    // 近い物ほど、左右の瞳を内へ寄せる（輻輳）。目を閉じる間は、瞳を上へ逃がす（ベル現象）。にっこりの目（＾＾）では寄せない
    const ey = this.av.face.eyes?.[0], ew = ey ? ey[2] - ey[0] : 0, eh = ey ? ey[3] - ey[1] : 0, iw = ew * (this.av.face.iris ?? 0.5), seen = (1 - this.lid) * (1 - this.smile)
    p.gaze = [(clamp(this.eye.x - this.face.x * 0.5, -1, 1) * ew * 0.09 + this.fix[0] * iw * 0.1) * seen, (clamp(this.eye.y - this.face.y * 0.5, -1, 1) * eh * 0.05 + this.fix[1] * iw * 0.1) * seen - this.lid * (1 - this.smile) * eh * 0.06, this.near * ew * 0.04 * seen]
    // 手を振る: 前腕と手を、少しずらして振る（手が遅れて付いてくる）
    p.armRF += this.wave * Math.sin(t * 16) * 0.26; p.handR += this.wave * Math.sin(t * 16 - 0.9) * 0.4
    // おじぎ: 正面からは、上半身が縮み、頭が下がり、顔が下を向いて見える
    p.pitch += p.bow * 1.1; p.hop = this.hop + this.ride
    // 高く跳んだら、ひざを曲げて足を引き上げる（左右で差を付ける）。小さく跳ねるだけのときは、曲げない
    const tuck = smooth(50, 140, this.hop / this.U) * this.U; p.footLY = -125 * tuck; p.footRY = -55 * tuck; p.footLR = 0.34 * tuck / this.U; p.footRR = 0.18 * tuck / this.U
    this.headV = (this.face.x - fx) / (dt || 1)
    // 毛先は、頭の回る速さに遅れて付いてくる（イトハと同じばね。大きさは、顔の大きさの比）
    this.hairTurn = this.hairSp.step(-this.headV * 2.2 * (this.av.face.radius[0] / 150) * (this.av.face.turn?.yaw ?? 1), dt)
  }

  /** 息（0〜1）: 周期の 4 割で吸い、ゆっくり吐き、底で少し止まる。周期は 3.2〜4.6 秒でゆらぐ */
  breathe(dt) {
    this.bPh += dt / this.bPer; if (this.bPh >= 1) { this.bPh -= 1; this.bPer = 3.2 + Math.random() * 1.4 }
    const x = this.bPh; return x < 0.4 ? smooth(0, 0.4, x) : x < 0.88 ? 1 - smooth(0.4, 0.88, x) : 0
  }

  /** 骨ごとの変換を、親から順に決める */
  solve() {
    const p = this.still || !this.p ? null : this.p, q = this.pose, val = (list, unit = 1) => (list ? list.reduce((s, [k, m]) => s + ((p ? p[k] ?? 0 : 0) + (q[k] ?? 0) * unit) * m, 0) : 0)
    for (const b of this.bones) {
      if (b.foot >= 0) continue
      const local = mul(move(val(b.tx), val(b.ty)), spin(b.pivot ?? b.a, val(b.rot, RAD)))
      this.M[b.i] = b.parent >= 0 ? mul(this.M[b.parent], local) : local
    }
    // 脚: 足は地面に置いたまま、腰の位置に合わせて向きと長さを変える
    for (const b of this.bones) {
      if (b.foot < 0) continue
      const hip = apply(this.M[b.parent], b.a), foot = apply(this.M[b.foot], b.b)
      const a0 = Math.atan2(b.b[1] - b.a[1], b.b[0] - b.a[0]), l0 = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]), a1 = Math.atan2(foot[1] - hip[1], foot[0] - hip[0]), l1 = Math.hypot(foot[0] - hip[0], foot[1] - hip[1])
      const s = l1 / l0, c0 = Math.cos(-a0), s0 = Math.sin(-a0), c1 = Math.cos(a1), s1 = Math.sin(a1)
      // 軸にそろえる → 軸の向きだけ伸び縮み → 新しい向きへ
      this.M[b.i] = mul(move(hip[0], hip[1]), mul([c1, s1, -s1, c1, 0, 0], mul([s, 0, 0, 1, 0, 0], mul([c0, s0, -s0, c0, 0, 0], move(-b.a[0], -b.a[1])))))
    }
  }

  /** 頂点を動かす: 顔の向き → 骨 → 揺れる所 */
  skin(dt) {
    const { rest, I, Wt, N, headW, limbW, soft, iris } = this.mesh, out = this.out, M = this.M, f = this.av.face, p = this.still ? null : this.p, gy = f.turn?.yaw ?? 1, gp = f.turn?.pitch ?? 1
    const yaw = p?.yaw ?? 0, pitch = p?.pitch ?? 0, [cx, cy] = f.center, [rx, ry] = f.radius, gz = p?.gaze, eyes = gz && (gz[0] || gz[1] || gz[2]) ? (f.eyes ?? []).map((e) => [(e[0] + e[2]) / 2, (e[1] + e[3]) / 2, (e[2] - e[0]) * 0.3, (e[3] - e[1]) * 0.32, (e[0] + e[2]) / 2 < cx ? 1 : -1]) : null, bow = p?.bow ?? 0, chest = this.bones.find((b) => b.id === 'chest')
    for (let v = 0; v < N; v++) {
      let x = rest[v * 2], y = rest[v * 2 + 1]
      const x0 = x, y0 = y
      if (headW[v] > 0.01 && (yaw || pitch)) {   // 顔の向き: 中央ほど大きくずらし、面ごと曲げる。向いた側の奥は詰まる
        const [tx, ty] = faceTurn(f, x, y), h = headW[v]
        x += yaw * rx * gy * tx * h; y += pitch * ry * gp * ty * h
      }
      if (eyes && iris[v] > 0.01) for (const e of eyes) {   // 目玉: 目のまん中ほど大きく寄せる（京子さんと同じ）
        const ex = (x0 - e[0]) / e[2], ey = (y0 - e[1]) / e[3], b = Math.exp(-(ex * ex + ey * ey)) * iris[v]
        if (b > 0.01) { x += (gz[0] + e[4] * gz[2]) * b; y += gz[1] * b }
      }
      let px = 0, py = 0
      for (let k = 0; k < 4; k++) { const w = Wt[v * 4 + k]; if (!w) break; const m = M[I[v * 4 + k]]; px += w * (m[0] * x + m[2] * y + m[4]); py += w * (m[1] * x + m[3] * y + m[5]) }
      out[v * 2] = px; out[v * 2 + 1] = py
    }
    if (p && chest) {   // 息: 胸から上を持ち上げ・下げる（骨の重みに沿って）。腕は、手の先まで胸と一緒に動かす
      const U = this.U, breath = -p.breath * 2.2 * U
      for (let v = 0; v < N; v++) { const y = rest[v * 2 + 1], u0 = 1 - smooth(chest.a[1] - 40 * U, chest.a[1] + 90 * U, y), up = u0 + (1 - u0) * limbW[v]; if (up > 0) out[v * 2 + 1] += breath * up }
      let lift = breath
      if (Math.abs(bow) > 0.002) lift += this.lean(bow)
      if (this.mesh.sway) { this.swing(dt, M[chest.i], lift, bow); this.reshape(M[chest.i]) }
    }
    // 揺れる所: 付け根の動きを、ばねが遅れて追う。先ほど大きく動く
    for (const s of soft) {
      const a = apply(M[this.bones.findIndex((b) => b.id === s.bone)], s.anchor); if (p) a[1] += this.ride * (1 - SERI.drag)   // 台で動いた分は、ほとんど伝えない
      if (!p || !s.ready) { for (const k of s.sx) { k.x = a[0]; k.v = 0 } s.sy.x = a[1]; s.sy.v = 0; s.ready = !!p; continue }
      const g = s.gain ?? 1, max = s.max ?? 30, ht = (s.onHead ??= underBone(this.bones, s.bone, 'head')) ? this.hairTurn : 0, d1 = clamp((s.sx[0].step(a[0], dt) - a[0]) * g + ht, -max, max), d2 = clamp((s.sx[1].step(a[0], dt) - a[0]) * g * 1.5 + ht * 1.5, -max * 1.5, max * 1.5), dy = clamp((s.sy.step(a[1], dt) - a[1]) * (s.gainY ?? 0.5), -max, max)
      const L = s.list
      for (let k = 0; k < L.length; k += 3) { const v = L[k], w = L[k + 1], t = L[k + 2]; out[v * 2] += w * (d1 * t + (d2 - d1) * t * t); out[v * 2 + 1] += w * dy * t }
    }
    // 差し替えるパーツのうち、いま描かないほうは、画面の外へ出す
    const sw = this.mesh.swap
    for (let k = 0; k < sw.length; k += 3) if ((sw[k + 1] === 1) === (!!p && this.open[sw[k + 2] ? 'R' : 'L'])) { out[sw[k] * 2] = out[sw[k] * 2 + 1] = 1e7 }
  }

  /** おじぎ: 腰を軸に、上半身を手前へ倒す。正面から見ると、
        胴は、倒した分だけ縦に縮む（高さ d の所が d × (1 − cos θ) だけ下がる）
        頭は、球に近いので縮めず、首の付け根と一緒に下がり、首を曲げた分だけさらに下がる。手前に来るので、少し大きく見える
        腕と三つ編みは、重さでまっすぐ下がるので、縮めずに、肩・頭と同じだけ下げる
      胸を一律に下へずらしていた前の作りは、胴が縮まず、沈むように見えた。戻り値は、胸の揺れの原点が下がった量 */
  lean(bow) {
    const { rest, N, headW, limbW, soft } = this.mesh, out = this.out, U = this.U, f = this.av.face, id = (k) => this.bones.find((b) => b.id === k)
    const hips = id('hips'), neck = id('neck'), chest = id('chest'), th = bow * BOW_ANGLE, k = 1 - Math.cos(th), near = Math.sin(th) * BOW_NEAR
    const yh = hips ? (hips.a[1] + hips.b[1]) / 2 : chest.a[1] + 200 * U, yn = neck ? (neck.pivot ?? neck.a)[1] : chest.b[1], ys = chest.b[1], yc = f.center[1], dH = yh - yc
    const cx = hips ? apply(this.M[hips.i], [f.center[0], yh])[0] : f.center[0]
    const hinge = (y) => 1 - smooth(yh - 120 * U, yh + 30 * U, y), trunk = (y) => hinge(y) * (yh - y) * k
    const dyArm = (yh - ys) * k, sArm = 1 + near * (yh - ys) / dH, dyHead = (yh - yn) * k + Math.sin(th) * 20 * U, sHead = 1 + near
    const moved = (this.leanDy ??= new Float32Array(N))
    for (let v = 0; v < N; v++) {
      const y = rest[v * 2 + 1], wh = headW[v], wl = Math.max(0, limbW[v] - wh), wt = 1 - wh - wl, h = hinge(y)
      const dy = wt * trunk(y) + wl * dyArm + wh * (dyHead + (y - yc) * near * 0.5), s = wt * (1 + near * h * clamp((yh - y) / dH, 0, 1.2)) + wl * sArm + wh * sHead
      moved[v] = dy; out[v * 2 + 1] += dy; out[v * 2] = cx + (out[v * 2] - cx) * s
    }
    // 頭から下がる髪（三つ編みなど）は、胴の網に重なっていても、頭と同じだけ下げる
    for (const s of soft) if (s.bone === 'head') { const L = s.list; for (let i = 0; i < L.length; i += 3) { const v = L[i], d = (dyHead - moved[v]) * L[i + 1]; out[v * 2 + 1] += d; moved[v] += d } }
    const o = this.av.sway?.origin
    return o ? trunk(o[1]) : 0
  }

  /** 胸のやわらかい部分の揺れ（NatuPy）。胸の骨の動きから、胸郭の座標での「重力 − 加速度・回る速さ・その変化」を作って渡し、
      返ってきた 19 点のずれを、頂点に配る。絵は正面なので、奥行きの向きのずれは、おじぎで前に傾いたときだけ下向きに見える */
  swing(dt, Mc, lift, bow) {
    const s = this.av.sway, S = s.scale, o = apply(Mc, s.origin), P = [o[0] / S, -(o[1] + lift + this.ride * (1 - SERI.drag)) / S], phi = -Math.atan2(Mc[1], Mc[0]), beta = bow * (s.bow ?? BOW_ANGLE)
    const K = this.kin
    if (!K || !(dt > 0) || !this.swayOn) {   // 始まり・止めている間は、立って止まった状態から
      this.kin = { P, phi, beta, v: [0, this.hopV / S], a: [0, this.hopV ? -SWAY_G : 0], w: [0, 0, 0], dw: [0, 0, 0] }   // せりから打ち出された所なら、その速さで、宙にある
      this.models ??= this.mesh.sway.map((m) => new SwayModel(swayData(s), { adult: s.adult, side: m.side, softness: s.softness ?? 1, damping: s.damping ?? 1 }))
      for (const m of this.models) m.reset(); this.swayPeak = 0
      return
    }
    // 位置と角度の差から、速さと加速度を求める。コマの間隔のむらで跳ねないよう、一次遅れ（0.035 秒）を 2 回かける
    const e = 1 - Math.exp(-dt / 0.035), cp = Math.cos(phi), sp = Math.sin(phi), cb = Math.cos(beta), sb = Math.sin(beta)
    const v = K.v.map((x, i) => x + ((P[i] - K.P[i]) / dt - x) * e), a = K.a.map((x, i) => clamp(x + ((v[i] - K.v[i]) / dt - x) * e, -30, 30))
    const pd = (phi - K.phi) / dt, bd = (beta - K.beta) / dt, w = [bd, pd * sb, pd * cb].map((x, i) => K.w[i] + (x - K.w[i]) * e), dw = K.dw.map((x, i) => clamp(x + ((w[i] - K.w[i]) / dt - x) * e, -200, 200))
    this.kin = { P, phi, beta, v, a, w, dw }
    // 体の軸（左・上・前）を、世界の座標（x=画面の右, y=上, z=手前）で表す
    const left = [cp, sp, 0], up = [-sp * cb, cp * cb, sb], fwd = [sp * sb, -cp * sb, cb], world = [-a[0], -a[1] - SWAY_G, 0], dot = (u) => u[0] * world[0] + u[1] * world[1] + u[2] * world[2]
    const drive = [dot(left), dot(up), dot(fwd), ...w, ...dw], out = this.out, gain = (s.gain ?? 1) * S
    let peak = 0
    this.mesh.sway.forEach((m, n) => {
      const d = this.models[n].step(dt, drive, 0)
      for (let k = 0; k < 57; k += 3) peak = Math.max(peak, Math.hypot(d[k], d[k + 1], d[k + 2]))
      for (let i = 0; i < m.ids.length; i++) {
        let x = 0, y = 0, z = 0
        for (let k = 0; k < 19; k++) { const q = m.w[i * 19 + k]; if (q > 1e-4) { x += q * d[k * 3]; y += q * d[k * 3 + 1]; z += q * d[k * 3 + 2] } }
        const vtx = m.ids[i]
        out[vtx * 2] += (x * left[0] + y * up[0] + z * fwd[0]) * gain; out[vtx * 2 + 1] -= (x * left[1] + y * up[1] + z * fwd[1]) * gain
      }
    })
    this.swayPeak = Math.max(peak, this.swayPeak * Math.exp(-dt / 1.5))
  }
  /** 色を替える（髪など）: group のパーツを、rgb の色に寄せる。rgb が無ければ、その髪型の元の色（tints[group].natural）に戻す。陰と線は、元の明るさの比のまま残る。
      金色の元絵のパーツ（頭の下地・眉・三つ編みなど）は、金色の系統の画素だけを替える。着せ替えの髪（tintAll）は、全部の画素を替える */
  setTint(group, rgb) {
    this.tintNow[group] = rgb ?? null
    const gl = this.gl; if (!gl || !this.tex) return
    const spec = this.av.tints?.[group] ?? {}, gold = spec.base ?? [250, 228, 182], to = rgb ?? spec.natural ?? null
    const ratio = (base) => (to ? to.map((c, i) => c / base[i]) : [1, 1, 1]), same = (k) => k.every((v) => Math.abs(v - 1) < 0.01)
    const flat = (r, g, b) => (r + g + b) / (gold[0] + gold[1] + gold[2])   // 元の金色に対する明るさ
    const golden = (r, g, b, strict) => (strict ? r - b >= 58 && g - b >= 30 : (r - b >= 52 && g - b >= 26) || (r < 190 && g >= b))   // 肌・桃色のリボン・白い所は替えない
    const cv = (this.tinted ??= Object.assign(document.createElement('canvas'), { width: this.tex.width, height: this.tex.height }))
    const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(this.tex, 0, 0)
    for (const T of this.tints ?? []) {
      if (T.group !== group) continue
      const k = ratio(T.base ?? gold); if (same(k)) continue
      const im = ctx.getImageData(...T.at), d = im.data
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2]; if (!d[i + 3] || (!T.all && !golden(r, g, b, T.strict))) continue
        if (T.strict) { const l = flat(r, g, b); d[i] = Math.min(255, to[0] * l); d[i + 1] = Math.min(255, to[1] * l); d[i + 2] = Math.min(255, to[2] * l); continue }   // 頭の下地と眉: 明るさだけを残して塗り替える
        d[i] = Math.min(255, r * k[0]); d[i + 1] = Math.min(255, g * k[1]); d[i + 2] = Math.min(255, b * k[2])
      }
      ctx.putImageData(im, T.at[0], T.at[1])
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D)
    // 目と口の差分の絵にも、元絵の髪（金色）と眉が入っている。同じ色に寄せる
    const kf = ratio(gold), P = this.patch0; if (!P) return
    const dye = (c) => {
      if (!c || same(kf)) return c
      const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const g2 = o.getContext('2d', { willReadFrequently: true }); g2.drawImage(c, 0, 0)
      const im = g2.getImageData(0, 0, o.width, o.height), d = im.data
      for (let i = 0; i < d.length; i += 4) { if (d[i + 3] && golden(d[i], d[i + 1], d[i + 2], true)) { const l = flat(d[i], d[i + 1], d[i + 2]); d[i] = Math.min(255, to[0] * l); d[i + 1] = Math.min(255, to[1] * l); d[i + 2] = Math.min(255, to[2] * l) } }
      g2.putImageData(im, 0, 0); return o
    }
    const each = (o, f) => Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, f(v)]))
    this.eyes = each(P.eyes, (l) => l.map(dye)); this.eyesP = each(P.eyesP, (l) => l.map(dye)); this.mouthP = each(P.mouthP, dye)
  }
  /** 胸の揺れの入り切り */
  setSway(v) { this.swayOn = !!v }
  /** 胸の揺れの調整（柔らかさ 1〜2・減衰 1〜0.25）。式を作り直して、立って止まった状態から始める。支えの条件（data）を替えるときは、wear() で網から作り直す */
  tuneSway(t) { if (!this.av.sway) return; Object.assign(this.av.sway, t); this.models = null; this.shapes = null; this.kin = null }
  /** 体積を替えたときの、立っているときの形の差。NatuPy の 19 点の「立っているときの位置」を、絵を描いたときの体積（sway.drawn）と比べ、
      その差を、揺れと同じ重みで頂点に配る。絵は正面なので、横と縦の差だけが見える（体積の差の多くは、前への出で、正面からは見えない）。陰影は描き直さない */
  reshape(Mc) {
    const s = this.av.sway
    if (!this.shapes) {
      const now = swayData(s), drawn = swayData(s, s.drawn ?? s.data)
      this.shapes = this.mesh.sway.map((m) => {
        if (!now || !drawn || now === drawn) return null
        const sign = m.side === 'L' ? 1 : -1, o = new Float32Array(m.ids.length * 2), d = SWAY_POINTS.map((k) => { const a = now.readout.points[k].rest, b = drawn.readout.points[k].rest; return [sign * (a[0] - b[0]), a[1] - b[1]] })
        for (let i = 0; i < m.ids.length; i++) for (let k = 0; k < 19; k++) { const q = m.w[i * 19 + k]; if (q > 1e-4) { o[i * 2] += q * d[k][0]; o[i * 2 + 1] += q * d[k][1] } }
        return o
      })
    }
    const S = s.scale, phi = -Math.atan2(Mc[1], Mc[0]), cp = Math.cos(phi), sp = Math.sin(phi), out = this.out
    this.mesh.sway.forEach((m, n) => {
      const o = this.shapes[n]; if (!o) return
      for (let i = 0; i < m.ids.length; i++) { const v = m.ids[i], x = o[i * 2], y = o[i * 2 + 1]; out[v * 2] += (x * cp - y * sp) * S; out[v * 2 + 1] -= (x * sp + y * cp) * S }
    })
  }

  /** 目と口を描き入れる（顔の範囲だけの小さな絵） */
  compose() {
    const { ctx, av } = this, F = av.face.rect, kx = 256 / F[2], ky = 256 / F[3], m = av.face.mouth
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, 256, 256); ctx.setTransform(kx, 0, 0, ky, -F[0] * kx, -F[1] * ky)
    const lid = this.smile > 0.5 ? 0 : Math.max(this.lid, smooth(0.55, 0.9, this.p?.bow ?? 0))   // 深いおじぎでは、目を伏せる
    const EP = this.eyesP ?? {}, MP = this.mouthP ?? {}, put = (set, i, e, a) => { if (set && a > 0.02) { ctx.globalAlpha = Math.min(1, a); ctx.drawImage(set[i], e[0], e[1]) } }
    av.face.eyes.forEach((e, i) => {
      for (const k in this.moodLv) put(EP[k], i, e, smooth(0, 0.8, this.moodLv[k]))            // 怒・哀・楽の目
      if (EP.half && EP.closed) { put(EP.half, i, e, smooth(0, 0.35, lid)); put(EP.closed, i, e, smooth(0.4, 0.8, lid)) }   // まばたき: 半目をはさんで閉じる
      else put(EP.closed ?? this.eyes.closed, i, e, smooth(0, 0.7, lid))
      put(EP.joy ?? this.eyes.smile, i, e, smooth(0, 0.8, this.smile))                              // 喜の目（＾＾）
    })
    ctx.globalAlpha = 1
    if (Object.keys(MP).length) {
      // 描いた口を、元の口の上に重ねる（薄い順に。いちばん濃いものが上）
      const B = av.face.painted.mouth.box
      for (const k of Object.keys(MP).sort((p, q) => (this.mw[p] ?? 0) - (this.mw[q] ?? 0))) {
        const a = this.mw[k] ?? 0; if (a <= 0.02) continue
        const aL = smooth(0, 0.85, a), aR = k === 'joy' ? smooth(0, 0.85, Math.min(a, this.feel.lateJoy)) : aL
        if (aL - aR > 0.02) {   // 左右非対称: 笑い始めは、片方の口の端が 0.1 秒早く上がる
          const im = MP[k], T = this.halfC ??= document.createElement('canvas'); T.width = im.width; T.height = im.height
          const c = T.getContext('2d'), gr = c.createLinearGradient(im.width * 0.3, 0, im.width * 0.7, 0); gr.addColorStop(0, `rgba(0,0,0,${aL})`); gr.addColorStop(1, `rgba(0,0,0,${aR})`)
          c.drawImage(im, 0, 0); c.globalCompositeOperation = 'destination-in'; c.fillStyle = gr; c.fillRect(0, 0, im.width, im.height)
          ctx.globalAlpha = 1; ctx.drawImage(T, B[0], B[1])
        } else { ctx.globalAlpha = aL; ctx.drawImage(MP[k], B[0], B[1]) }
      }
      ctx.globalAlpha = 1
      return
    }
    // 元の口を肌の色で隠し、線で描いた口を置く
    const g = ctx.createRadialGradient(0, 0, 0.55, 0, 0, 1), rgb = this.skinRGB.join(',')
    g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(1, `rgba(${rgb},0)`)
    ctx.save(); ctx.translate(m.x, m.y); ctx.scale(m.cover[0], m.cover[1]); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1, 0, 7); ctx.fill(); ctx.restore()
    const { w, h, s, c } = this.lip, u = m.w, X = m.x, Y = m.y, Wd = w * u, low = (c + (4 / 3) * (s + h)) * u
    ctx.strokeStyle = m.ink; ctx.lineWidth = m.line; ctx.lineCap = ctx.lineJoin = 'round'
    ctx.beginPath(); ctx.moveTo(X - Wd, Y + c * u); ctx.quadraticCurveTo(X, Y + (c + 2 * s) * u, X + Wd, Y + c * u)
    if (h > 0.03) { ctx.bezierCurveTo(X + Wd, Y + low, X - Wd, Y + low, X - Wd, Y + c * u); ctx.closePath(); ctx.fillStyle = m.fill; ctx.fill() }
    ctx.stroke()
  }

  resize() {
    const k = Math.min(2, devicePixelRatio || 1), w = Math.round(this.canvas.clientWidth * k), h = Math.round(this.canvas.clientHeight * k)
    if (w && h && (this.canvas.width !== w || this.canvas.height !== h)) { this.canvas.width = w; this.canvas.height = h }   // 幅と高さの両方を見る（初期値 300×150 に注意）
  }
  draw() {
    if (!this.mesh || !this.canvas.width) return
    this.compose()
    const gl = this.gl, v = this.view
    if (!gl) { const c = this.flat, k = this.canvas.width / v[2]; c.setTransform(k, 0, 0, k, -v[0] * k, -v[1] * k); c.clearRect(v[0], v[1], v[2], v[3]); c.drawImage(this.base, 0, 0); return }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
    gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.face2d); gl.generateMipmap(gl.TEXTURE_2D)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pos); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.out)
    gl.uniform4f(this.u.view, ...v)
    const kWant = this.debug === 3 ? this.kTurn : this.kBone   // 色の出どころ: 骨ごとの色か、顔の向きが効く範囲か
    if (kWant !== this.kNow) { gl.bindBuffer(gl.ARRAY_BUFFER, kWant); gl.vertexAttribPointer(this.kLoc, 3, gl.FLOAT, false, 0, 0); this.kNow = kWant }
    gl.uniform1f(this.u.mode, this.debug >= 2 ? 2 : 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.tris); gl.drawElements(gl.TRIANGLES, this.mesh.tri.length, gl.UNSIGNED_SHORT, 0)
    if (this.debug === 1) { gl.uniform1f(this.u.mode, 1); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.lines); gl.drawElements(gl.LINES, this.mesh.line.length, gl.UNSIGNED_SHORT, 0) }
  }
}
