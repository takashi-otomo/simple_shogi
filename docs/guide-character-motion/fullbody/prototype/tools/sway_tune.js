// ジャンプ 1 回（踏み切り 2.0 m/s・空中は実際の重力・着地 0.12 秒）を入れて、柔らかさと減衰ごとに、
// 表面のずれの最大（mm）・着地のあとの揺り返しの回数（2 mm を超える山）・2 mm より小さくなるまでの時間を比べる
const fs = require('fs'), path = require('path'), V = process.argv[2], { SwayModel } = require(path.join(V, 'rig/sway.js'))
const G = 9.80665, DT = 1 / 120, AIR = 2 * 2.0 / G, LAND = 0.4 + AIR
const acc = (t) => (t < 0.1 ? 0 : t < 0.32 ? -1.2 * Math.sin(Math.PI * (t - 0.1) / 0.22) : t < 0.4 ? 2.0 / 0.08 : t < LAND ? -G : t < LAND + 0.12 ? 2.0 / 0.12 : 0)
for (const cond of (process.argv[3] ?? 'bra,bikini').split(',')) {
  const c = JSON.parse(fs.readFileSync(path.join(V, `third_party/natupy/data/635.07_${cond}.json`)))
  for (const [softness, damping] of [[1, 1], [1, 0.6], [1.25, 0.6], [1.25, 0.45], [1.4, 0.5], [1.5, 0.4], [2, 0.25]]) {
    const m = new SwayModel(c, { adult: true, softness, damping }); let peak = 0, swings = 0, quiet = 0, last = 0, dir = 0, rest = null
    for (let i = 0; i < 600; i++) {
      const t = i * DT, d = m.step(DT, [0, -(acc(t) + G), 0, 0, 0, 0, 0, 0, 0], 0)
      rest ??= Array.from(d)
      let p = 0, y = 0; for (let k = 0; k < 57; k += 3) { const q = Math.hypot(d[k] - rest[k], d[k + 1] - rest[k + 1], d[k + 2] - rest[k + 2]); if (q > p) { p = q; y = d[k + 1] - rest[k + 1] } }
      peak = Math.max(peak, p)
      if (t > LAND + 0.12) { const nd = Math.sign(y - last); if (dir && nd && nd !== dir && Math.abs(y) > 0.002) swings++; if (nd) dir = nd; if (p > 0.002) quiet = t - LAND - 0.12 }
      last = y
    }
    console.log(cond.padEnd(7), `柔らかさ ${softness.toFixed(2)}・減衰 ${damping.toFixed(2)}: 最大 ${(peak * 1000).toFixed(1)} mm、揺り返し ${swings} 回、収まるまで ${quiet.toFixed(2)} 秒`)
  }
}
