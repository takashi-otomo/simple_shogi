/* JS に移した式（rig/sway.js）を、元の NatuPy（Python）を実際に動かして作った出力と比べる。
   tools/sway_check.js は NatuPy に同梱の正解の数値との突き合わせで、こちらは別の入力（上下の弾み・着地の衝撃・横への傾き・おじぎ・腕の振り）と、
   右側・硬さと減衰を変えた場合を見る。
   使い方: node tools/sway_compare.js <元の NatuPy で作った expected.json>
   expected.json は {fps, drives, arms, cases:[{volume, condition, side, softness, damping, frames}]}（frames は 19 点 × xyz、単位 m） */
const fs = require('fs'), path = require('path'), { SwayModel } = require('../rig/sway.js')
const exp = JSON.parse(fs.readFileSync(process.argv[2])), dt = 1 / exp.fps
let fail = 0
for (const c of exp.cases) {
  const file = path.join(__dirname, '../third_party/natupy/data', `${c.volume}_${c.condition}.json`)
  const m = new SwayModel(JSON.parse(fs.readFileSync(file)), { adult: true, side: c.side, softness: c.softness, damping: c.damping })
  let worst = 0, at = -1, peak = 0
  exp.drives.forEach((d, i) => { const out = m.step(dt, d, exp.arms[i]); out.forEach((x, j) => { const e = Math.abs(x - c.frames[i][j]) * 1000; if (e > worst) { worst = e; at = i } peak = Math.max(peak, Math.abs(x) * 1000) }) })
  const ok = worst < 1e-6; if (!ok) fail++
  console.log(`${ok ? '合格' : '不合格'} ${c.volume}_${c.condition} 側 ${c.side} 硬さ÷${c.softness} 減衰×${c.damping}: 差の最大 ${worst.toExponential(2)} mm（${at} コマ目）、ずれの最大 ${peak.toFixed(2)} mm、${exp.drives.length} コマ`)
}
process.exit(fail ? 1 : 0)
