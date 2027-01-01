#!/usr/bin/env node
// design/shogi.pen の順番札。直せる作業を、全 worktree を通して同時に 1 つだけにする。
// 札と依頼番号の予約は、全 worktree で共有する .git の中（shogi-pen/）に置く。この PC の中だけで効く。
// 使い方:
//   node scripts/codex/pen-lock.mjs status
//   node scripts/codex/pen-lock.mjs take "<目的>"
//   node scripts/codex/pen-lock.mjs release [--stale]
//   node scripts/codex/pen-lock.mjs next-id
// 手順: docs/codex-design-integration/procedure.md
import { execFileSync } from 'node:child_process'
import { existsSync, linkSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PEN = 'design/shogi.pen'
const BASE = 'origin/develop'
const REQUESTS = 'docs/design-requests'

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim()

function succeeds(cwd, ...args) {
  try {
    git(cwd, ...args)
    return true
  } catch {
    return false
  }
}

const stateDir = (cwd) => join(git(cwd, 'rev-parse', '--path-format=absolute', '--git-common-dir'), 'shogi-pen')
const lockPath = (cwd) => join(stateDir(cwd), 'lock.json')
const penAt = (cwd, rev) => git(cwd, 'rev-parse', `${rev}:${PEN}`)

function fetchOrigin(cwd) {
  try {
    git(cwd, 'fetch', '-q', 'origin')
  } catch (e) {
    throw new Error(`origin から最新を取れなかったので止めた: ${String(e.stderr ?? e.message).trim()}`, { cause: e })
  }
}

function currentBranch(cwd) {
  const branch = git(cwd, 'branch', '--show-current')
  if (!branch) throw new Error('作業用のブランチがない（detached HEAD）。worktree でブランチを作ってから行う')
  return branch
}

const describe = (l) => `${l.branch}「${l.purpose}」（${l.worktree}、${l.takenAt} から）`

/** いまの札。だれも持っていなければ undefined */
export function status(cwd) {
  const path = lockPath(cwd)
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : undefined
}

/** ブランチの分かれ目の shogi.pen が、develop の最新と同じか。違えば、直すと衝突する */
function assertFresh(cwd) {
  const base = git(cwd, 'merge-base', 'HEAD', BASE)
  if (penAt(cwd, base) !== penAt(cwd, BASE)) {
    throw new Error(`develop の最新の ${PEN} を取り込んでいない。git merge ${BASE} で取り込んでから、もう一度行う`)
  }
}

/** 札を取る。ほかのブランチが持っていれば、相手を示して失敗する */
export function takeLock(cwd, purpose) {
  const branch = currentBranch(cwd)
  if (branch === 'develop' || branch === 'main') throw new Error(`${branch} では取れない。作業用の worktree で行う`)
  if (!purpose?.trim()) throw new Error('目的を書く（例: take "CX-098 通知の一覧"）')
  const held = status(cwd)
  if (held?.branch === branch) return held
  if (held) throw new Error(heldMessage(held))
  fetchOrigin(cwd)
  assertFresh(cwd)

  const lock = { branch, worktree: git(cwd, 'rev-parse', '--show-toplevel'), purpose: purpose.trim(), takenAt: new Date().toISOString() }
  mkdirSync(stateDir(cwd), { recursive: true })
  // 書き終えたファイルを link で置く。同時に取ろうとしても 1 つだけが成功し、書きかけも見えない
  const draft = join(stateDir(cwd), `lock-${process.pid}.tmp`)
  writeFileSync(draft, JSON.stringify(lock, null, 2) + '\n')
  try {
    linkSync(draft, lockPath(cwd))
  } catch (e) {
    if (e.code !== 'EEXIST') throw e
    const winner = status(cwd)
    throw new Error(winner ? heldMessage(winner) : '順番札がちょうど動いた。もう一度行う', { cause: e })
  } finally {
    rmSync(draft, { force: true })
  }
  return lock
}

const heldMessage = (l) =>
  `${PEN} の順番札は、ほかの作業が持っている: ${describe(l)}\n` +
  '返されるまで shogi.pen を直さない。依頼書や、画面に関わらない実装を先に進める'

/** 本番の shogi.pen を直してよいかを確かめる。だめなら理由を示して失敗する */
export function checkProductionEdit(cwd) {
  const branch = currentBranch(cwd)
  const held = status(cwd)
  if (!held) throw new Error(`${PEN} の順番札を取っていない。node scripts/codex/pen-lock.mjs take "<目的>" で取る`)
  if (held.branch !== branch) throw new Error(heldMessage(held))
  fetchOrigin(cwd)
  assertFresh(cwd)
}

/** 札を返す。shogi.pen の変更が develop に入っていないうちは返せない */
export function releaseLock(cwd, { stale = false } = {}) {
  const held = status(cwd)
  if (!held) return undefined
  if (stale) {
    if (existsSync(held.worktree)) throw new Error(`持ち主のフォルダーがまだあるので片付けない: ${describe(held)}`)
  } else {
    const branch = currentBranch(cwd)
    if (held.branch !== branch) throw new Error(`自分の札ではない: ${describe(held)}`)
    if (git(cwd, 'status', '--porcelain', '--', PEN)) throw new Error(`${PEN} にコミットしていない変更がある`)
    fetchOrigin(cwd)
    const merged = succeeds(cwd, 'merge-base', '--is-ancestor', 'HEAD', BASE)
    const unchanged = [BASE, git(cwd, 'merge-base', 'HEAD', BASE)].some((rev) => penAt(cwd, rev) === penAt(cwd, 'HEAD'))
    if (!merged && !unchanged) {
      throw new Error(`${PEN} の変更がまだ develop に入っていない。PR をマージしてから返す（やめるときは、変更を取り消すコミットをしてから返す）`)
    }
  }
  rmSync(lockPath(cwd))
  return held
}

/** 使われていない次の依頼番号を予約して返す */
export function nextId(cwd) {
  fetchOrigin(cwd)
  const refs = git(cwd, 'for-each-ref', '--format=%(refname)', 'refs/heads', 'refs/remotes').split('\n')
  const committed = refs.map((ref) => git(cwd, 'ls-tree', '--name-only', ref, `${REQUESTS}/`))
  const working = git(cwd, 'worktree', 'list', '--porcelain')
    .split('\n')
    .filter((l) => l.startsWith('worktree '))
    .map((l) => join(l.slice('worktree '.length), REQUESTS))
    .filter((dir) => existsSync(dir))
    .flatMap((dir) => readdirSync(dir))
  const ids = join(stateDir(cwd), 'ids')
  mkdirSync(ids, { recursive: true })
  const text = [...committed, ...working, ...readdirSync(ids)].join('\n')
  let n = Math.max(0, ...[...text.matchAll(/CX-(\d+)/g)].map((m) => Number(m[1])))
  for (;;) {
    n += 1
    const id = `CX-${String(n).padStart(3, '0')}`
    try {
      writeFileSync(join(ids, id), '', { flag: 'wx' })
      return id
    } catch (e) {
      if (e.code !== 'EEXIST') throw e
    }
  }
}

function main([command, ...rest]) {
  const cwd = process.cwd()
  if (command === 'status') {
    const held = status(cwd)
    console.log(held ? `使用中: ${describe(held)}` : '空いている')
  } else if (command === 'take') {
    console.log(`順番札を取った: ${describe(takeLock(cwd, rest.join(' ')))}`)
  } else if (command === 'release' && rest.every((a) => a === '--stale')) {
    const held = releaseLock(cwd, { stale: rest.includes('--stale') })
    console.log(held ? `順番札を返した: ${describe(held)}` : '順番札は、だれも持っていない')
  } else if (command === 'next-id') {
    console.log(nextId(cwd))
  } else {
    throw new Error('使い方: pen-lock.mjs status | take "<目的>" | release [--stale] | next-id')
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2))
  } catch (e) {
    console.error(e.message)
    process.exitCode = 1
  }
}
