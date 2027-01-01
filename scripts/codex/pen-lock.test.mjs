import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { checkProductionEdit, nextId, releaseLock, status, takeLock } from './pen-lock.mjs'

const ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: 'test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
}
const git = (cwd, ...args) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8', stdio: 'pipe' }).trim()

function commit(cwd, file, text) {
  mkdirSync(join(cwd, file, '..'), { recursive: true })
  writeFileSync(join(cwd, file), text)
  git(cwd, 'add', '-A')
  git(cwd, 'commit', '-qm', `${file} を変える`)
}

/** GitHub の代わりの origin と、worktree 2 つ（feature/a・feature/b）を作る */
function setup(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'pen-lock-')))
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const origin = join(base, 'origin.git')
  const main = join(base, 'main')
  git(base, 'init', '-q', '--bare', '-b', 'develop', origin)
  git(base, 'init', '-q', '-b', 'develop', main)
  git(main, 'remote', 'add', 'origin', origin)
  commit(main, 'design/shogi.pen', 'v1')
  commit(main, 'docs/design-requests/CX-007.md', '依頼')
  git(main, 'push', '-q', 'origin', 'develop')
  const a = join(base, 'a')
  const b = join(base, 'b')
  git(main, 'worktree', 'add', '-q', '--no-track', a, '-b', 'feature/a', 'origin/develop')
  git(main, 'worktree', 'add', '-q', '--no-track', b, '-b', 'feature/b', 'origin/develop')
  return { main, a, b }
}

/** ブランチを develop に入れて送る（PR のマージの代わり） */
function merge({ main }, branch) {
  git(main, 'merge', '-q', '--no-ff', '-m', `Merge ${branch}`, branch)
  git(main, 'push', '-q', 'origin', 'develop')
}

test('札は全 worktree で 1 つだけ。持っている相手が分かる', (t) => {
  const r = setup(t)
  assert.equal(status(r.a), undefined)
  takeLock(r.a, 'CX-008 通知')
  assert.throws(() => takeLock(r.b, '別の作業'), /feature\/a.*CX-008 通知/s)
  assert.equal(status(r.b).branch, 'feature/a')
  assert.equal(status(r.main).worktree, r.a)
})

test('自分が持っている札は、もう一度取っても失敗しない', (t) => {
  const r = setup(t)
  const first = takeLock(r.a, '1 回目')
  assert.deepEqual(takeLock(r.a, '2 回目'), first)
})

test('develop・main と、ブランチのない状態では取れない', (t) => {
  const r = setup(t)
  assert.throws(() => takeLock(r.main, 'x'), /develop/)
  git(r.a, 'checkout', '-q', '--detach')
  assert.throws(() => takeLock(r.a, 'x'), /ブランチ/)
})

test('目的がなければ取れない', (t) => {
  const r = setup(t)
  assert.throws(() => takeLock(r.a, ' '), /目的/)
})

test('develop の最新の shogi.pen を取り込んでいないと、取れない', (t) => {
  const r = setup(t)
  commit(r.a, 'design/shogi.pen', 'v2')
  merge(r, 'feature/a')
  assert.throws(() => takeLock(r.b, 'x'), /取り込/)
  assert.equal(status(r.b), undefined)
  git(r.b, 'merge', '-q', 'origin/develop')
  takeLock(r.b, 'x')
})

test('shogi.pen 以外だけが進んだときは、取り込まなくてよい', (t) => {
  const r = setup(t)
  commit(r.a, 'README.md', 'x')
  merge(r, 'feature/a')
  takeLock(r.b, 'x')
})

test('本番を直せるのは、札を持っていて、最新を取り込んでいるときだけ', (t) => {
  const r = setup(t)
  assert.throws(() => checkProductionEdit(r.a), /順番札/)
  takeLock(r.b, 'x')
  assert.throws(() => checkProductionEdit(r.a), /feature\/b/)
  checkProductionEdit(r.b)
  commit(r.a, 'design/shogi.pen', 'v2')
  merge(r, 'feature/a')
  assert.throws(() => checkProductionEdit(r.b), /取り込/)
})

test('変更が develop に入るまで返せない。入ったら返せて、次の人が取れる', (t) => {
  const r = setup(t)
  takeLock(r.a, 'x')
  writeFileSync(join(r.a, 'design/shogi.pen'), 'v2')
  assert.throws(() => releaseLock(r.a), /コミット/)
  git(r.a, 'commit', '-qam', 'v2')
  assert.throws(() => releaseLock(r.a), /develop/)
  merge(r, 'feature/a')
  releaseLock(r.a)
  assert.equal(status(r.a), undefined)
  git(r.b, 'fetch', '-q', 'origin')
  git(r.b, 'merge', '-q', 'origin/develop')
  takeLock(r.b, 'y')
})

test('何も変えていなければ、そのまま返せる', (t) => {
  const r = setup(t)
  takeLock(r.a, 'x')
  releaseLock(r.a)
  assert.equal(status(r.a), undefined)
})

test('人の札は返せない。持ち主のフォルダーがなくなったときだけ、--stale で片付けられる', (t) => {
  const r = setup(t)
  takeLock(r.a, 'x')
  assert.throws(() => releaseLock(r.b), /feature\/a/)
  assert.throws(() => releaseLock(r.b, { stale: true }), /まだある/)
  git(r.main, 'worktree', 'remove', r.a)
  releaseLock(r.b, { stale: true })
  assert.equal(status(r.b), undefined)
})

test('依頼番号は、ほかの worktree の未コミットの依頼書と、予約済みの番号を避ける', (t) => {
  const r = setup(t)
  assert.equal(nextId(r.a), 'CX-008')
  assert.equal(nextId(r.b), 'CX-009')
  writeFileSync(join(r.b, 'docs/design-requests/CX-012-r2.md'), '書きかけ')
  assert.equal(nextId(r.a), 'CX-013')
})

test('依頼番号は、手元にないブランチの依頼書も避ける', (t) => {
  const r = setup(t)
  commit(r.b, 'docs/design-requests/CX-020.md', 'x')
  git(r.b, 'push', '-q', 'origin', 'feature/b')
  git(r.main, 'worktree', 'remove', r.b)
  git(r.main, 'branch', '-qD', 'feature/b')
  assert.equal(nextId(r.a), 'CX-021')
})

test('札と予約は、リポジトリのファイルとして現れない', (t) => {
  const r = setup(t)
  takeLock(r.a, 'x')
  nextId(r.a)
  assert.equal(git(r.a, 'status', '--porcelain'), '')
  assert.ok(existsSync(join(r.main, '.git/shogi-pen/lock.json')))
})
