// Codex 経由のデザイン依頼の道具（run-design-request.mjs）の、副作用のない部分のテスト。
// 実行: node --test scripts/codex/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildCodexArgs,
  summarizeExecLog,
  extractModels,
  diffHashes,
  checkRequest,
  planSnapshot,
  snapshotStep,
} from './lib.mjs'

const line = (o) => JSON.stringify(o)

test('読み取りの依頼では execute だけを、その実行に限って承認なしにする', () => {
  const args = buildCodexArgs({ id: 'CX-9', mode: 'read', model: 'gpt-6.2-sol', root: '/r' })
  assert.deepEqual(args.slice(0, 5), ['exec', '-m', 'gpt-6.2-sol', '-s', 'read-only'])
  assert.ok(args.includes('mcp_servers.pencil.tools.execute.approval_mode="approve"'))
  assert.ok(!args.some((a) => a.includes('tools.save')))
  assert.ok(args.includes('--json'))
  assert.equal(args[args.indexOf('-o') + 1], 'docs/design-handoffs/CX-9-result.md')
  assert.equal(args[args.indexOf('-C') + 1], '/r')
  assert.match(args.at(-1), /docs\/design-requests\/CX-9\.md/)
})

test('指示に起動元・記録の分担・結果状態を書く（Codex が起動元を知らず誤って報告するのを防ぐ）', () => {
  const prompt = buildCodexArgs({ id: 'CX-9', mode: 'read', model: 'm', root: '/r' }).at(-1)
  assert.match(prompt, /scripts\/codex\/run-design-request\.mjs/)
  assert.match(prompt, /モデル ID と使用量は呼び出し側が記録/)
  assert.match(prompt, /ready_for_implementation/)
  assert.match(prompt, /blocked/)
})

test('編集の依頼では execute と save を承認なしにする', () => {
  const args = buildCodexArgs({ id: 'CX-9', mode: 'edit', model: 'm', root: '/r' })
  assert.ok(args.includes('mcp_servers.pencil.tools.execute.approval_mode="approve"'))
  assert.ok(args.includes('mcp_servers.pencil.tools.save.approval_mode="approve"'))
})

test('Pencil の接続先を、その実行に限ってデスクトップ版の Pen.app にする', () => {
  const args = buildCodexArgs({ id: 'CX-9', mode: 'read', model: 'm', root: '/r' })
  assert.ok(args.some((a) => /^mcp_servers\.pencil\.command="\/Applications\/Pen\.app\//.test(a)))
  assert.ok(args.includes('mcp_servers.pencil.args=["--app","desktop","--agent","codexCLI"]'))
})

test('全権限やサンドボックスを外すオプションは決して付けない', () => {
  for (const mode of ['read', 'edit']) {
    const args = buildCodexArgs({ id: 'CX-9', mode, model: 'm', root: '/r' })
    assert.ok(!args.some((a) => /dangerously|full-auto|danger-full-access|approve-for-me/.test(a)))
  }
})

test('知らないモードやモデルの未指定は拒む', () => {
  assert.throws(() => buildCodexArgs({ id: 'CX-9', mode: 'write', model: 'm', root: '/r' }))
  assert.throws(() => buildCodexArgs({ id: 'CX-9', mode: 'read', model: '', root: '/r' }))
})

test('JSON の出力から thread_id・使用量・Pencil の呼び出し・エラーをまとめる', () => {
  const text = [
    line({ type: 'thread.started', thread_id: 't-1' }),
    line({ type: 'turn.started' }),
    line({ type: 'item.completed', item: { type: 'command_execution', command: 'cat a', exit_code: 0 } }),
    line({ type: 'item.completed', item: { type: 'mcp_tool_call', server: 'pencil', tool: 'get_app_state', status: 'completed', arguments: {} } }),
    line({ type: 'item.completed', item: { type: 'mcp_tool_call', server: 'pencil', tool: 'execute', status: 'completed', arguments: { uri: 'file:///x/a.pen', description: 'Read' } } }),
    line({ type: 'item.completed', item: { type: 'mcp_tool_call', server: 'pencil', tool: 'save', status: 'failed', arguments: { uri: 'file:///x/a.pen' }, error: { message: 'cancelled' } } }),
    line({ type: 'turn.completed', usage: { input_tokens: 10, cached_input_tokens: 4, output_tokens: 2 } }),
    '',
  ].join('\n')
  const s = summarizeExecLog(text)
  assert.equal(s.threadId, 't-1')
  assert.equal(s.completed, true)
  assert.deepEqual(s.usage, { input_tokens: 10, cached_input_tokens: 4, output_tokens: 2 })
  assert.equal(s.commands.length, 1)
  assert.deepEqual(
    s.mcpCalls.map((c) => [c.tool, c.status, c.uri]),
    [
      ['get_app_state', 'completed', undefined],
      ['execute', 'completed', 'file:///x/a.pen'],
      ['save', 'failed', 'file:///x/a.pen'],
    ],
  )
  assert.equal(s.mcpCalls[2].error, 'cancelled')
  assert.deepEqual(s.touchedUris, ['file:///x/a.pen'])
})

test('ターンが失敗したときは completed が false でエラーを拾う', () => {
  const text = [
    line({ type: 'thread.started', thread_id: 't-2' }),
    line({ type: 'turn.failed', error: { message: 'model_not_found' } }),
  ].join('\n')
  const s = summarizeExecLog(text)
  assert.equal(s.completed, false)
  assert.deepEqual(s.errors, ['model_not_found'])
})

test('壊れた行は無視して続ける', () => {
  const s = summarizeExecLog('not json\n' + line({ type: 'thread.started', thread_id: 't-3' }))
  assert.equal(s.threadId, 't-3')
})

test('セッションの記録からモデル ID だけを数えて取り出す（ほかの項目は返さない）', () => {
  const text = [
    line({ type: 'session_meta', payload: { creator_account_id: 'secret', model_provider: 'openai' } }),
    line({ type: 'turn_context', payload: { model: 'gpt-6.2-sol' } }),
    line({ type: 'response_item', payload: { model: 'gpt-6.2-sol' } }),
  ].join('\n')
  assert.deepEqual(extractModels(text), { 'gpt-6.2-sol': 2 })
  assert.ok(!JSON.stringify(extractModels(text)).includes('secret'))
})

test('前後のハッシュを比べ、変わった・増えた・消えたファイルを返す', () => {
  const before = { 'a.pen': '1', 'b.pen': '2', 'c.pen': '3' }
  const after = { 'a.pen': '1', 'b.pen': '9', 'd.pen': '4' }
  assert.deepEqual(diffHashes(before, after), { changed: ['b.pen'], added: ['d.pen'], removed: ['c.pen'] })
})

test('依頼書の必須項目と、編集の依頼の対象を確かめる', () => {
  const ok = [
    '# デザイン依頼 CX-9',
    '- 種別：接続検証（編集・保存）',
    '- モデル：`gpt-6.2-sol`',
    '- 目的：x',
    '- 対象：`file:///x/design/codex-trial.pen`',
    '- 基準版：x',
    '- 編集可能：x',
    '- 編集不可：x',
    '- 完了条件：x',
  ].join('\n')
  assert.deepEqual(checkRequest(ok, { id: 'CX-9', mode: 'edit', model: 'gpt-6.2-sol' }), [])

  const problems = checkRequest(ok.replace('- 完了条件：x', ''), { id: 'CX-8', mode: 'edit', model: 'other' })
  assert.ok(problems.some((p) => p.includes('完了条件')))
  assert.ok(problems.some((p) => p.includes('CX-8')))
  assert.ok(problems.some((p) => p.includes('other')))

  const prod = ok.replace('design/codex-trial.pen', 'design/shogi.pen')
  assert.ok(checkRequest(prod, { id: 'CX-9', mode: 'edit', model: 'gpt-6.2-sol' }).some((p) => p.includes('shogi.pen')))
  // 読み取りの依頼なら本番の shogi.pen を対象にしてよい
  assert.deepEqual(checkRequest(prod, { id: 'CX-9', mode: 'read', model: 'gpt-6.2-sol' }), [])
  // 本番の編集は、明示の指定があるときだけ通す
  assert.deepEqual(
    checkRequest(prod, { id: 'CX-9', mode: 'edit', model: 'gpt-6.2-sol', allowProduction: true }),
    [],
  )
})

test('本番を直す前のスナップショット: 直前と中身が同じなら作らずに使い回す', () => {
  const existing = [
    { path: 'design/snapshots/shogi-2026-12-19-CX-006-before.pen', hash: 'aaa' },
    { path: 'design/snapshots/shogi-2026-12-20-CX-007-before.pen', hash: 'bbb' },
  ]
  assert.deepEqual(planSnapshot({ existing, currentHash: 'bbb', id: 'CX-008', date: '2026-12-21' }), {
    action: 'reuse',
    path: 'design/snapshots/shogi-2026-12-20-CX-007-before.pen',
  })
  // 古いものと同じでも、直前と違えば新しく作る（戻した変更も記録に残す）
  assert.deepEqual(planSnapshot({ existing, currentHash: 'aaa', id: 'CX-008', date: '2026-12-21' }), {
    action: 'copy',
    path: 'design/snapshots/shogi-2026-12-21-CX-008-before.pen',
  })
  assert.deepEqual(planSnapshot({ existing: [], currentHash: 'ccc', id: 'CX-006', date: '2026-12-19' }), {
    action: 'copy',
    path: 'design/snapshots/shogi-2026-12-19-CX-006-before.pen',
  })
})

test('この依頼のスナップショットがもうあり、中身も同じなら、名前の順で最後でなくても使う', () => {
  const path = 'design/snapshots/shogi-2026-12-19-CX-006-before.pen'
  const existing = [
    { path, hash: 'aaa' },
    { path: 'design/snapshots/shogi-2026-12-19-layout-before.pen', hash: 'bbb' },
  ]
  assert.deepEqual(planSnapshot({ existing, currentHash: 'aaa', id: 'CX-006', date: '2026-12-19' }), { action: 'reuse', path })
})

test('スナップショットの名前がもうあれば上書きせずに止める', () => {
  const existing = [{ path: 'design/snapshots/shogi-2026-12-19-CX-006-before.pen', hash: 'aaa' }]
  assert.throws(() => planSnapshot({ existing, currentHash: 'zzz', id: 'CX-006', date: '2026-12-19' }), /上書き/)
})

test('--snapshot-only なら、スナップショットを作ったところで止まり、コミットを促す', () => {
  const r = snapshotStep({ snapshotOnly: true, path: 'design/snapshots/a.pen', committed: false })
  assert.equal(r.action, 'stop')
  assert.match(r.message, /git add design\/snapshots\/a\.pen/)
})

test('本番を直す実行で、スナップショットが未コミットなら Codex を呼ばずに止める', () => {
  const r = snapshotStep({ snapshotOnly: false, path: 'design/snapshots/a.pen', committed: false })
  assert.equal(r.action, 'refuse')
  assert.match(r.message, /--snapshot-only/)
})

test('スナップショットがコミット済みなら、そのまま実行する', () => {
  assert.deepEqual(snapshotStep({ snapshotOnly: false, path: 'design/snapshots/a.pen', committed: true }), {
    action: 'run'
  })
})
