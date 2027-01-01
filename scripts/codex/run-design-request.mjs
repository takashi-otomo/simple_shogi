#!/usr/bin/env node
// Codex にデザイン依頼を 1 件渡し、ログと要約を残す。
// 使い方: node scripts/codex/run-design-request.mjs <依頼ID> --mode read|edit [--model <ID>] [--allow-production [--snapshot-only]] [--dry-run]
// 本番の shogi.pen を直すとき（--allow-production）は、順番札（pen-lock.mjs）が要る
// 手順: docs/codex-design-integration/procedure.md
import { spawn, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildCodexArgs, summarizeExecLog, extractModels, diffHashes, checkRequest, planSnapshot, snapshotStep } from './lib.mjs'
import { checkProductionEdit } from './pen-lock.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DEFAULT_MODEL = 'gpt-6.2-sol'
const LOG_DIR = join(ROOT, 'docs/codex-design-integration/records/logs')

function parseArgs(argv) {
  const o = { id: undefined, mode: undefined, model: DEFAULT_MODEL, allowProduction: false, snapshotOnly: false, dryRun: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--mode') o.mode = argv[++i]
    else if (a === '--model') o.model = argv[++i]
    else if (a === '--allow-production') o.allowProduction = true
    else if (a === '--dry-run') o.dryRun = true
    else if (a === '--snapshot-only') o.snapshotOnly = true
    else if (!o.id) o.id = a
    else throw new Error(`知らない引数: ${a}`)
  }
  if (!o.id || !/^[A-Z]+-\d+(-r\d+)?$/.test(o.id)) throw new Error('依頼ID（例: CX-003、修正は CX-003-r2）を渡す')
  if (!o.mode) throw new Error('--mode read か --mode edit を渡す')
  if (o.snapshotOnly && !(o.mode === 'edit' && o.allowProduction)) throw new Error('--snapshot-only は --mode edit --allow-production と一緒に使う')
  return o
}

function penHashes() {
  const dir = join(ROOT, 'design')
  const out = {}
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.pen')) continue
    out[`design/${f}`] = createHash('sha256').update(readFileSync(join(dir, f))).digest('hex')
  }
  return out
}

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

/** 本番の shogi.pen を直す前に、design/snapshots/ に複製を残す（記事の素材。直前と同じなら使い回す）。 */
function takeSnapshot(id) {
  const dir = join(ROOT, 'design/snapshots')
  mkdirSync(dir, { recursive: true })
  const existing = readdirSync(dir)
    .filter((f) => /^shogi-\d{4}-\d{2}-\d{2}-.+-before\.pen$/.test(f))
    .sort()
    .map((f) => ({ path: `design/snapshots/${f}`, hash: sha256(join(dir, f)) }))
  const currentHash = sha256(join(ROOT, 'design/shogi.pen'))
  const plan = planSnapshot({ existing, currentHash, id, date: today() })
  if (plan.action === 'copy') copyFileSync(join(ROOT, 'design/shogi.pen'), join(ROOT, plan.path))
  return { ...plan, hash: currentHash }
}

/** ファイルがコミット済みで、作業ツリーとの差もないか（git は読むだけ） */
function isCommitted(path) {
  try {
    execFileSync('git', ['ls-files', '--error-unmatch', path], { cwd: ROOT, stdio: 'ignore' })
    return execFileSync('git', ['status', '--porcelain', '--', path], { cwd: ROOT, encoding: 'utf8' }).trim() === ''
  } catch {
    return false
  }
}

function findSessionFile(threadId) {
  const base = join(homedir(), '.codex/sessions')
  const stack = [base]
  while (stack.length) {
    const d = stack.pop()
    if (!existsSync(d)) continue
    for (const f of readdirSync(d)) {
      const p = join(d, f)
      if (statSync(p).isDirectory()) stack.push(p)
      else if (f.includes(threadId) && f.endsWith('.jsonl')) return p
    }
  }
  return undefined
}

function today() {
  const d = new Date()
  const z = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`
}

function run(cmd, args, stdoutPath, stderrPath) {
  return new Promise((res) => {
    const child = spawn(cmd, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] })
    const out = []
    const err = []
    child.stdout.on('data', (b) => out.push(b))
    child.stderr.on('data', (b) => err.push(b))
    child.on('close', (code) => {
      writeFileSync(stdoutPath, Buffer.concat(out))
      writeFileSync(stderrPath, Buffer.concat(err))
      res(code)
    })
  })
}

async function main() {
  const opt = parseArgs(process.argv.slice(2))
  const requestPath = join(ROOT, `docs/design-requests/${opt.id}.md`)
  const resultPath = join(ROOT, `docs/design-handoffs/${opt.id}-result.md`)
  if (!existsSync(requestPath)) throw new Error(`依頼書がない: ${requestPath}`)
  if (existsSync(resultPath)) throw new Error(`結果報告がもうある（上書きしない。修正は ${opt.id}-r2 などの新しい ID で）: ${resultPath}`)
  const problems = checkRequest(readFileSync(requestPath, 'utf8'), opt)
  if (problems.length) throw new Error('依頼書の問題:\n- ' + problems.join('\n- '))

  const args = buildCodexArgs({ id: opt.id, mode: opt.mode, model: opt.model, root: ROOT })
  const version = execFileSync('codex', ['--version'], { encoding: 'utf8' }).trim()
  console.log(`Codex: ${version}`)
  console.log(`実行: codex ${args.map((a) => (/\s/.test(a) ? JSON.stringify(a) : a)).join(' ')}`)
  if (opt.dryRun) return
  if (opt.mode === 'edit' && opt.allowProduction) checkProductionEdit(ROOT)

  mkdirSync(LOG_DIR, { recursive: true })
  mkdirSync(dirname(resultPath), { recursive: true })
  const stem = join(LOG_DIR, `${today()}-${opt.id.toLowerCase()}`)
  const snapshot = opt.mode === 'edit' && opt.allowProduction ? takeSnapshot(opt.id) : undefined
  if (snapshot) {
    console.log(`スナップショット: ${snapshot.path}（${snapshot.action === 'copy' ? '新しく作った' : '直前と同じなので使い回した'}）`)
    const step = snapshotStep({ snapshotOnly: opt.snapshotOnly, path: snapshot.path, committed: isCommitted(snapshot.path) })
    if (step.action === 'stop') return console.log(step.message)
    if (step.action === 'refuse') {
      console.error(step.message)
      process.exitCode = 2
      return
    }
  }
  const before = penHashes()
  const started = Date.now()
  const code = await run('codex', args, `${stem}-exec.jsonl`, `${stem}-stderr.log`)
  const seconds = Math.round((Date.now() - started) / 1000)
  const after = penHashes()

  const s = summarizeExecLog(readFileSync(`${stem}-exec.jsonl`, 'utf8'))
  const session = s.threadId ? findSessionFile(s.threadId) : undefined
  const models = session ? extractModels(readFileSync(session, 'utf8')) : {}
  const diff = diffHashes(before, after)
  const productionChanged = diff.changed.includes('design/shogi.pen')

  const lines = [
    `# ${opt.id} の実行の要約（自動生成）`,
    '',
    `- 日時: ${new Date(started).toISOString()}`,
    `- Codex: ${version}`,
    `- モード: ${opt.mode}（その実行だけ承認なし: ${opt.mode === 'edit' ? 'execute・save' : 'execute'}）`,
    `- 指定モデル: ${opt.model}`,
    `- 実際のモデル（セッションの記録）: ${Object.keys(models).length ? Object.entries(models).map(([m, n]) => `${m}（${n} 回）`).join('、') : '取れなかった'}`,
    `- 終了コード: ${code}、ターン: ${s.completed ? '完了' : '未完了'}、所要: ${seconds} 秒`,
    `- 使用量: ${s.usage ? JSON.stringify(s.usage) : '未取得'}（費用は未取得）`,
    `- thread_id: ${s.threadId ?? '不明'}`,
    `- ログ: ${stem.replace(ROOT + '/', '')}-exec.jsonl / -stderr.log`,
    `- 結果報告: docs/design-handoffs/${opt.id}-result.md（${existsSync(resultPath) ? 'あり' : 'なし'}）`,
    `- 変更前のスナップショット: ${snapshot ? `${snapshot.path}（SHA-256 ${snapshot.hash}、${snapshot.action === 'copy' ? '新しく作った' : '直前と同じなので使い回した'}）` : 'なし（本番を直す依頼ではない）'}`,
    '',
    '## Pencil の呼び出し',
    '',
    '| ツール | 状態 | URI | 説明 |',
    '| --- | --- | --- | --- |',
    ...s.mcpCalls.map((c) => `| ${c.tool} | ${c.status}${c.error ? `（${c.error}）` : ''} | ${c.uri ?? '—'} | ${c.description ?? ''} |`),
    '',
    '## .pen ファイルの変化（ハッシュの前後比較）',
    '',
    `- 変わった: ${diff.changed.join('、') || 'なし'}`,
    `- 増えた: ${diff.added.join('、') || 'なし'}`,
    `- 消えた: ${diff.removed.join('、') || 'なし'}`,
    '',
    '保存していない変更はファイルに出ない。Pen.app の中の状態は Claude が Pencil で読み直して確かめる。',
    ...(s.errors.length ? ['', '## エラー', '', ...s.errors.map((e) => `- ${e}`)] : []),
  ]
  writeFileSync(`${stem}-summary.md`, lines.join('\n') + '\n')
  console.log(lines.join('\n'))

  if (productionChanged && !opt.allowProduction) {
    console.error('警告: 本番の design/shogi.pen のファイルが変わった（--allow-production なし）。すぐに確かめる。')
    process.exitCode = 3
  } else if (code !== 0 || !s.completed) {
    process.exitCode = code || 1
  }
}

main().catch((e) => {
  console.error(e.message)
  process.exitCode = 2
})
