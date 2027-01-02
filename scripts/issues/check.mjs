#!/usr/bin/env node
// Issue が docs/issues.md の型に合っているかを調べ、進み具合を一覧にする。読むだけで、何も書き換えない。
// 使い方: node scripts/issues/check.mjs [番号…] [--repo owner/name] [--file 下書き.md]
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { checkIssue, isCharacterIssue } from './lib.mjs'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { repo: { type: 'string' }, file: { type: 'string', multiple: true } }
})
const gh = (...args) => JSON.parse(execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 1 << 28 }))

const info = gh('repo', 'view', ...(values.repo ? [values.repo] : []), '--json', 'nameWithOwner,visibility')
const repo = info.nameWithOwner
const options = {
  repo,
  publicRepo: info.visibility === 'PUBLIC',
  today: new Date().toLocaleDateString('sv-SE')
}

const fields = 'number,title,body,comments'
const issues = values.file
  ? values.file.map((path) => ({ number: path, title: '', body: readFileSync(path, 'utf8'), comments: [] }))
  : positionals.length
    ? positionals.map((n) => gh('issue', 'view', n, '--repo', repo, '--json', fields))
    : gh('issue', 'list', '--repo', repo, '--state', 'open', '--limit', '1000', '--json', fields)

const targets = issues.filter((issue) => positionals.length || !isCharacterIssue(issue.title))
let bad = 0
for (const issue of targets) {
  const comments = issue.comments.map((comment) => comment.body)
  const result = checkIssue({ body: issue.body, comments }, options)
  console.log(`\n#${issue.number} ${issue.title}`)
  console.log(`  ${result.done}/${result.total}  ${result.kind ?? '種類なし'}  ${result.state ?? '状態なし'}  作業番号 ${result.worker ?? 'なし'}`)
  if (result.next) console.log(`  次: ${result.next}`)
  if (result.closable) console.log('  閉じられる: 完了の定義がそろっている')
  if (result.stale) console.log('  見直し: 最終確認から日がたっている')
  for (const problem of result.problems) console.log(`  直す所: ${problem}`)
  if (result.problems.length) bad += 1
}
console.log(
  `\n${repo}: 調べた Issue ${targets.length} 件、直す所がある Issue ${bad} 件、対象外（人物の設計）${issues.length - targets.length} 件`
)
process.exitCode = bad ? 1 : 0
