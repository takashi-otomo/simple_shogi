// 使い方: node --test scripts/release/lib.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildNotes, forbiddenLines, mergedPulls, readNotes } from './lib.mjs'

test('マージのコミットから、PR の番号を 1 度ずつ取り出す', () => {
  const subjects = ['Merge pull request #12 from a/b', 'feat: x (#9)', 'Merge pull request #12 from a/b']
  assert.deepEqual(mergedPulls(subjects), [12])
})

test('PR の本文から、区分と文を読む', () => {
  const body = '## 概要\r\nあ\r\n\r\n## リリースノート\r\n<!-- - 修正: 例 -->\r\n- 新機能: 招待できる。\r\n- 軽微: 余白\r\n\r\n## 確認\r\n- 修正: 別の節\r\n'
  assert.deepEqual(readNotes(body), [
    { kind: '新機能', text: '招待できる' },
    { kind: '軽微', text: '余白' }
  ])
  assert.deepEqual(readNotes('## リリースノート\n- 載せない'), [{ kind: '載せない', text: '' }])
})

test('書いていないものと、文の抜けたものは null', () => {
  assert.equal(readNotes('## 概要\nあ'), null)
  assert.equal(readNotes('## リリースノート\n- 修正:'), null)
})

test('軽微な修正は 1 行にまとめ、載せないものは出さない', () => {
  const notes = [
    { kind: '軽微', text: '余白' },
    { kind: '新機能', text: '招待できる' },
    { kind: '載せない', text: '内緒' },
    { kind: '軽微', text: '誤字' }
  ]
  assert.equal(
    buildNotes('v1.1.0', '2027-01-01', notes),
    '# v1.1.0（2027-01-01）\n\n## 新しい機能\n\n- 招待できる\n\nそのほかの軽微な修正: 余白、誤字。\n'
  )
  assert.match(buildNotes('v1', 'd', []), /使う人に見える変更はありません/)
})

test('公開してはいけない語のある行を見つける', () => {
  assert.deepEqual(forbiddenLines('- よい\n- Secret の話', '# 説明\nsecret\n'), ['- Secret の話'])
  assert.throws(() => forbiddenLines('x', '# だけ\n'))
})
