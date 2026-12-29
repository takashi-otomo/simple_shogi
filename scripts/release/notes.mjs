/**
 * リリースノートの下書きを docs/releases/ に作る。リリースブランチで動かす。
 * 使い方: node scripts/release/notes.mjs v1.1.0 --words <公開してはいけない語の一覧>
 * 一覧はこのリポジトリに置かない
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { buildNotes, forbiddenLines, mergedPulls, readNotes } from './lib.mjs'

const [version, flag, wordsFile] = process.argv.slice(2)
if (!/^v\d+\.\d+\.\d+$/.test(version ?? '') || flag !== '--words' || !wordsFile) {
  console.error('使い方: node scripts/release/notes.mjs v1.1.0 --words <ファイル>')
  process.exit(1)
}
const run = (command, ...args) => execFileSync(command, args, { encoding: 'utf8' })

const subjects = run('git', 'log', '--merges', '--reverse', '--format=%s', 'origin/main..HEAD')
const missing = []
const notes = []
for (const number of mergedPulls(subjects.split('\n'))) {
  const { title, body } = JSON.parse(run('gh', 'pr', 'view', String(number), '--json', 'title,body'))
  const read = readNotes(body)
  if (read) notes.push(...read)
  else missing.push(`#${number} ${title}`)
}
if (missing.length > 0) {
  console.error(`「リリースノート」の欄がない PR がある。書き足してから、もう一度動かす\n${missing.join('\n')}`)
  process.exit(1)
}

const date = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' })
const text = buildNotes(version, date, notes)
const found = forbiddenLines(text, readFileSync(wordsFile, 'utf8'))
if (found.length > 0) {
  console.error(`公開してはいけない語がある。PR の欄を直してから、もう一度動かす\n${found.join('\n')}`)
  process.exit(1)
}
const file = `docs/releases/${version}.md`
if (existsSync(file)) {
  console.error(`${file} はもうある。作り直すなら、中身を見てから消す`)
  process.exit(1)
}
mkdirSync('docs/releases', { recursive: true })
writeFileSync(file, text)
console.log(`${file} を作った。読み直してからコミットする\n\n${text}`)
