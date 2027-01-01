#!/usr/bin/env node
/* 既存の tools/sway_check.js（JS に移した胸の揺れの式が、NatuPy の正解の数値と合うか。係数 36 件）を流し、結果を run.mjs の --with で足せる形の JSON にする。
   使い方: node tools/check/natupy.mjs [--out 結果の.json]   不合格が 1 つでもあれば、終了コード 1 */
import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { dirname, resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const V = resolve(dirname(fileURLToPath(import.meta.url)), '../..'), i = process.argv.indexOf('--out'), out = i < 0 ? null : process.argv[i + 1]
const r = spawnSync(process.execPath, [join(V, 'tools/sway_check.js')], { cwd: V, encoding: 'utf8' })
const lines = (r.stdout ?? '').split('\n').filter((l) => /^(合格|不合格) /.test(l)), fails = lines.filter((l) => l.startsWith('不合格'))
const rows = lines.map((l) => { const m = /^(\S+)\s+(\S+)\s+正解との差の最大\s+(\S+)\s+mm（ずれの最大\s+(\S+)\s+mm）\s+静止\s+(\S+)\s+鏡写し\s+(\S+)/.exec(l); return m ? [m[2], `${m[3]} mm`, `${m[4]} mm`, m[5], m[6], m[1]] : [l, '', '', '', '', ''] })
const ok = r.status === 0 && lines.length > 0 && !fails.length
const result = {
  name: 'sway_check.js', title: '胸の揺れの式と、NatuPy の正解の数値との突き合わせ（tools/sway_check.js）', ok,
  checks: [{ group: '胸の揺れの式', title: 'JS に移した式が、NatuPy の正解の数値と合う', value: lines.length ? `${lines.length} 件のうち、合格 ${lines.length - fails.length}・不合格 ${fails.length}${fails.length ? `（${fails.map((l) => l.split(/\s+/)[1]).join('・')}）` : ''}` : `動かない: ${(r.stderr || r.error?.message || '').split('\n')[0]}`, criterion: '全件で、正解との差が 1e-6 mm 未満。立って止まっていれば動かない。右は左の鏡写し', ok }],
  tables: [{ title: '係数ごとの結果', head: ['係数（体積_支え）', '正解との差の最大', 'ずれの最大', '静止', '鏡写し', '判定'], rows }]
}
if (out) writeFileSync(out, JSON.stringify(result, null, 1)); else console.log(JSON.stringify(result, null, 1))
console.error(`${ok ? '合格  ' : '不合格'} ${result.checks[0].title}: ${result.checks[0].value}`)
process.exit(ok ? 0 : 1)
