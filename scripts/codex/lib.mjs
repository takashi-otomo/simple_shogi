// Codex 経由のデザイン依頼の道具の、副作用のない部分。
// 手順: docs/codex-design-integration/procedure.md

const REQUIRED_FIELDS = ['種別', 'モデル', '目的', '対象', '基準版', '編集可能', '編集不可', '完了条件']
const PRODUCTION_PEN = 'design/shogi.pen'

/** Claude と同じ Pen.app（デスクトップ版）につなぐ。Codex の設定は、VS Code の拡張機能に書き換えられることがある */
const PENCIL_SERVER =
  '/Applications/Pen.app/Contents/Resources/app.asar.unpacked/out/mcp-server-darwin-arm64'
const PENCIL_OVERRIDES = [
  '-c',
  `mcp_servers.pencil.command="${PENCIL_SERVER}"`,
  '-c',
  'mcp_servers.pencil.args=["--app","desktop","--agent","codexCLI"]',
]

/** codex exec に渡す引数。承認なしにするのはその実行の Pencil のツールだけ（設定ファイルは変えない）。 */
export function buildCodexArgs({ id, mode, model, root }) {
  if (mode !== 'read' && mode !== 'edit') throw new Error(`mode は read か edit: ${mode}`)
  if (!model) throw new Error('モデルを明示する（未指定の既定モデルは使わない）')
  const tools = mode === 'edit' ? ['execute', 'save'] : ['execute']
  const overrides = tools.flatMap((t) => ['-c', `mcp_servers.pencil.tools.${t}.approval_mode="approve"`])
  const prompt =
    `docs/claude-codex-design-workflow.md と docs/design-requests/${id}.md を読み、依頼書の範囲だけを実施してください。` +
    '依頼書の「編集可能」以外のファイルや .pen 文書・要素は変更しないでください。' +
    'Pencil の execute と save には依頼書の対象 URI を必ず明示してください。' +
    '結果報告は日本語で、最初の行に結果状態（ready_for_implementation／review_complete／needs_revision／blocked のどれか）を書き、' +
    'そのあと依頼書の完了条件を見出しにして書いてください。' +
    'このセッションは Claude が scripts/codex/run-design-request.mjs から起動したものです。' +
    'モデル ID と使用量は呼び出し側が記録するので、確認できなくても問題として書かなくてよいです。'
  return [
    'exec',
    '-m',
    model,
    '-s',
    'read-only',
    ...PENCIL_OVERRIDES,
    ...overrides,
    '-C',
    root,
    '--json',
    '-o',
    `docs/design-handoffs/${id}-result.md`,
    prompt,
  ]
}

function parseLines(text) {
  const out = []
  for (const raw of text.split('\n')) {
    if (!raw.trim()) continue
    try {
      out.push(JSON.parse(raw))
    } catch {
      // 壊れた行は無視する
    }
  }
  return out
}

/** codex exec --json の出力をまとめる。 */
export function summarizeExecLog(text) {
  const s = { threadId: undefined, completed: false, usage: undefined, commands: [], mcpCalls: [], errors: [], touchedUris: [] }
  for (const e of parseLines(text)) {
    if (e.type === 'thread.started') s.threadId = e.thread_id
    if (e.type === 'turn.completed') {
      s.completed = true
      s.usage = e.usage
    }
    if (e.type === 'turn.failed') s.errors.push(e.error?.message ?? String(e.error))
    if (e.type !== 'item.completed' || !e.item) continue
    const it = e.item
    if (it.type === 'command_execution') s.commands.push({ command: it.command, exitCode: it.exit_code })
    if (it.type === 'mcp_tool_call') {
      const call = { server: it.server, tool: it.tool, status: it.status, uri: it.arguments?.uri, description: it.arguments?.description }
      if (it.status === 'failed') call.error = it.error?.message ?? JSON.stringify(it.error)
      s.mcpCalls.push(call)
      if (call.uri && !s.touchedUris.includes(call.uri)) s.touchedUris.push(call.uri)
    }
  }
  return s
}

/** セッションの記録（~/.codex/sessions）から、モデル ID の出現回数だけを返す。ほかの項目は返さない。 */
export function extractModels(text) {
  const counts = {}
  for (const e of parseLines(text)) {
    const m = e?.payload?.model
    if (typeof m === 'string') counts[m] = (counts[m] ?? 0) + 1
  }
  return counts
}

/** ファイル名→ハッシュの前後を比べる。 */
export function diffHashes(before, after) {
  const changed = Object.keys(after).filter((k) => k in before && before[k] !== after[k]).sort()
  const added = Object.keys(after).filter((k) => !(k in before)).sort()
  const removed = Object.keys(before).filter((k) => !(k in after)).sort()
  return { changed, added, removed }
}

/** 依頼書を実行前に確かめる。問題の一覧（空なら実行してよい）。 */
export function checkRequest(text, { id, mode, model, allowProduction = false }) {
  const problems = []
  if (!new RegExp(`^# デザイン依頼 ${id}\\s*$`, 'm').test(text)) problems.push(`見出しが「# デザイン依頼 ${id}」になっていない`)
  for (const f of REQUIRED_FIELDS) {
    if (!new RegExp(`^- ${f}[：:]`, 'm').test(text)) problems.push(`必須項目「${f}」がない`)
  }
  const modelLine = text.match(/^- モデル[：:](.*)$/m)?.[1] ?? ''
  if (!modelLine.includes(model)) problems.push(`依頼書のモデルに、実行に使うモデル ${model} が書かれていない`)
  const target = text.match(/^- 対象[：:](.*)$/m)?.[1] ?? ''
  if (mode === 'edit' && target.includes(PRODUCTION_PEN) && !allowProduction) {
    problems.push(`編集の依頼の対象に本番の ${PRODUCTION_PEN} がある（本番を直すときは --allow-production を付ける）`)
  }
  return problems
}

/**
 * 本番の .pen を直す前のスナップショットの決め方。
 * existing は古い順（名前の日付順）。直前のスナップショットと中身が同じなら使い回し、違えば新しく作る。
 */
export function planSnapshot({ existing, currentHash, id, date }) {
  const path = `design/snapshots/shogi-${date}-${id}-before.pen`
  const last = existing.at(-1)
  if (last && last.hash === currentHash) return { action: 'reuse', path: last.path }
  // この依頼の控えが、名前の順で最後になるとは限らない（例: 後に「layout」がある）
  if (existing.some((e) => e.path === path && e.hash === currentHash)) return { action: 'reuse', path }
  if (existing.some((e) => e.path === path)) throw new Error(`スナップショットがもうある（上書きしない）: ${path}`)
  return { action: 'copy', path }
}

/**
 * 本番を直す前のスナップショットの段取りを決める。
 * 決まりは「変更前のスナップショットをコミットしてから本番を直す」。Codex は git を操作しないので、
 * 未コミットのまま呼ぶと Codex が編集前に止まる（CX-007 の 1 回目）。先に Claude がコミットする。
 * - snapshotOnly: スナップショットを作ったら止まり、コミットを促す
 * - 未コミット: Codex を呼ばずに止める
 * - コミット済み: そのまま実行する
 */
export function snapshotStep({ snapshotOnly, path, committed }) {
  const commit = `git add ${path} && git commit（そのあと --snapshot-only を外して実行する）`
  if (snapshotOnly) return { action: 'stop', message: `スナップショットを作った: ${path}。次に ${commit}` }
  if (!committed) {
    return {
      action: 'refuse',
      message: `スナップショット ${path} が未コミットなので止めた。先に --snapshot-only で作り、${commit}`
    }
  }
  return { action: 'run' }
}
