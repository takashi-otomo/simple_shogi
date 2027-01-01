/* JS に移した式（rig/sway.js）が、元の NatuPy と同じ数値を出すかを確かめる。
   NatuPy に同梱のテスト（tests/test_model.py の test_matches_the_original_implementation）と同じ入力・同じ判定:
   1/120 秒ごとに 160 コマ進め、20 コマごとの 19 点のずれ（mm）を、正解（golden.json）と比べる。差が 1e-6 mm 未満なら合格。
   入力は、同梱の tests/motion.py の synthetic() と同じ式（正弦波の組み合わせ）を、ここに書き写したもの。
   使い方: node tools/sway_check.js [有効数字の桁数] */
const fs = require('fs'), path = require('path'), { SwayModel, SWAY_REST } = require('../rig/sway.js')
const dir = path.join(__dirname, '../third_party/natupy'), golden = JSON.parse(fs.readFileSync(path.join(dir, 'golden.json')))
const DT = 1 / 120, STEPS = 160, DIGITS = Number(process.argv[2]) || 0   // 桁を丸めた係数（見本に入れる形）でも合うかを見るときは、有効数字の桁数を渡す
function synthetic(t) {
  const s = (hz, phase = 0) => Math.sin(2 * Math.PI * hz * t + phase), ramp = Math.min(1, t / 0.3) ** 2
  const drive = [3 * s(1.4), 9 * s(2.8, 0.4), 4 * s(2.8, 1.1), 0.8 * s(2.8), 2.2 * s(1.4, 0.7), 0.7 * s(1.4, 2.0), 14 * s(2.8, 1.6), 19 * s(1.4, 2.2), 6 * s(1.4, 3.5)].map((x) => ramp * x)
  drive[1] -= 9.80665
  return [drive, ramp * 0.9 * s(1.4, 0.2)]
}
let fail = 0
for (const file of fs.readdirSync(path.join(dir, 'data')).sort()) {
  const c = JSON.parse(fs.readFileSync(path.join(dir, 'data', file)), DIGITS ? (k, v) => (typeof v === 'number' ? Number(v.toPrecision(DIGITS)) : v) : undefined), key = file.replace('.json', '')
  const m = new SwayModel(c, { adult: true }), rows = []
  for (let i = 0; i < STEPS; i++) { const out = m.step(DT, ...synthetic(i * DT)); if (i % 20 === 19) rows.push(out.map((x) => 1000 * x)) }
  let worst = 0, peak = 0; rows.forEach((r, i) => r.forEach((x, j) => { worst = Math.max(worst, Math.abs(x - golden[key][i][j])); peak = Math.max(peak, Math.abs(x)) }))
  // 立って止まっていれば動かない / 右は左の鏡写し
  const still = new SwayModel(c, { adult: true }); let rest = 0; for (let i = 0; i < 30; i++) rest = Math.max(...still.step(1 / 60, SWAY_REST).map(Math.abs))
  const L = new SwayModel(c, { adult: true }), R = new SwayModel(c, { adult: true, side: 'R' }); let mirror = 0
  for (let i = 0; i < 60; i++) { const [d, p] = synthetic(i * DT), a = L.step(DT, d, p), b = R.step(DT, [-d[0], d[1], d[2], d[3], -d[4], -d[5], d[6], -d[7], -d[8]], -p); a.forEach((x, j) => { mirror = Math.max(mirror, Math.abs(b[j] - (j % 3 ? x : -x))) }) }
  const ok = worst < 1e-6 && rest < 1e-9 && mirror < 1e-15
  if (!ok) fail++
  console.log(`${ok ? '合格' : '不合格'} ${key.padEnd(14)} 正解との差の最大 ${worst.toExponential(2)} mm（ずれの最大 ${peak.toFixed(2)} mm）  静止 ${rest.toExponential(1)}  鏡写し ${mirror.toExponential(1)}`)
}
process.exit(fail ? 1 : 0)
