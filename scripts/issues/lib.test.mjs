import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { checkIssue, foreignRefs, isCharacterIssue } from './lib.mjs'

const options = { repo: 'me/app', today: '2027-01-10' }
const issue = ({
  head = ['作業', '進行中', 'Claude が、測る', '2027-01-02'],
  goal = '- [ ] **測る**。担当: Claude。確かめ方: 表に値がある\n- [x] **作る**。証拠: #1',
  rest = '',
  worker = '1a2b3c'
} = {}) =>
  `> **種類**: ${head[0]}\n> **状態**: ${head[1]}\n> **次の一手**: ${head[2]}\n> **最終確認**: ${head[3]}\n${worker && `> **作業番号**: ${worker}\n`}\n` +
  `## 目的\n\n速くする\n\n## 完了の定義\n\n${goal}\n\n## 利用者が決めること\n\nなし\n${rest}`
const check = (body, more) => checkIssue({ body }, { ...options, ...more })

test('型どおりなら直す所はなく、進み具合を数える', () => {
  const result = check(issue())
  assert.deepEqual(result.problems, [])
  assert.deepEqual([result.done, result.total, result.closable], [1, 2, false])
})

test('全部そろえば閉じられる', () => {
  assert.equal(check(issue({ goal: '- [x] **作る**。証拠: #1' })).closable, true)
})

test('担当・確かめ方・証拠がなければ知らせる', () => {
  const { problems } = check(issue({ goal: '- [ ] 測る\n- [x] 作る' }))
  assert.equal(problems.length, 3)
})

test('待ちと先送りは、理由がなければ知らせる', () => {
  assert.equal(check(issue({ head: ['作業', '待ち', 'x', '2027-01-02'] })).problems.length, 1)
  assert.equal(check(issue({ head: ['作業', '待ち（#3）', 'x', '2027-01-02'] })).problems.length, 0)
})

test('チェックボックスは完了の定義の外に置けない。コードの囲みの中は数えない', () => {
  assert.equal(check(issue({ rest: '\n## 記録\n\n- [ ] 残り\n' })).problems.length, 1)
  assert.equal(check(issue({ rest: '\n## 記録\n\n```\n- [ ] 例\n## 見出し\n```\n' })).problems.length, 0)
})

test('台帳は「残っていること」を使い、全部済んでも閉じない', () => {
  const body = issue({ head: ['台帳', '進行中', 'x', '2027-01-02'], goal: '- [x] a。証拠: #1' })
  const result = check(body.replace('## 完了の定義', '## 残っていること'))
  assert.deepEqual([result.problems, result.closable], [[], false])
})

test('見直しの期限は、先送りだけ長い', () => {
  const old = (state) => check(issue({ head: ['作業', state, 'x', '2026-12-20'] })).stale
  assert.deepEqual([old('進行中'), old('先送り（10 人）')], [true, false])
})

test('公開リポジトリでは、コメントも含めて、ほかのリポジトリへの参照を知らせる', () => {
  const args = { body: issue(), comments: ['https://github.com/me/secret/issues/1'] }
  assert.equal(checkIssue(args, options).problems.length, 1)
  assert.equal(checkIssue(args, { ...options, publicRepo: false }).problems.length, 0)
  assert.deepEqual(foreignRefs('me/app#1 me/secret#2 you/lib', 'me/app'), ['me/secret'])
})

test('人物の設計の Issue は対象外', () => {
  assert.equal(isCharacterIssue('アパートのストーリー: 乙部 すず（レベル 1）'), true)
  assert.equal(isCharacterIssue('ストーリーをクリアした人に、縛りモードを足す'), false)
})

test('ひな型は、日付のほかは型に合う', () => {
  const template = readFileSync(new URL('../../.github/ISSUE_TEMPLATE/task.md', import.meta.url), 'utf8')
  const body = template.replace(/^---[\s\S]*?---\n/, '').replaceAll('YYYY-MM-DD', '2027-01-02')
  assert.deepEqual(check(body).problems, [])
})

test('進行中なら、作業番号が要る。ほかの状態では、なくてもよい', () => {
  const count = (state, worker) =>
    check(issue({ head: ['作業', state, 'Claude が、測る', '2027-01-02'], worker })).problems.length
  assert.equal(count('進行中', ''), 1)
  assert.equal(count('進行中', 'なし'), 1)
  assert.equal(count('未着手', ''), 0)
  assert.equal(count('未着手', 'なし'), 0)
  assert.equal(count('待ち（返事）', '1a2b3c'), 0)
  assert.equal(count('待ち（返事）', 'https://example.com/1a2b3c'), 1)
})
