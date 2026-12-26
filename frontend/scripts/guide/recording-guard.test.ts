import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  createRecordingGuard,
  formatAlert,
  maxConcurrency,
  RECORDING_LIMITS,
  type RecordingGuardOptions
} from './recording-guard'

const path = () => join(mkdtempSync(join(tmpdir(), 'guard-')), 'failures.json')
const guardOf = (options: Partial<RecordingGuardOptions> = {}) =>
  createRecordingGuard({ historyPath: path(), screenHash: () => 'same', ...options })
const fail = (message = 'だめ') => Promise.reject(new Error(message))

describe('RECORDING_LIMITS', () => {
  it('続けて 2 本の失敗で中止、同じ動画は 3 回まで、1 本 15 分まで', () => {
    expect(RECORDING_LIMITS).toEqual({ consecutive: 2, perVideo: 3, minutesPerVideo: 15 })
  })
})

describe('createRecordingGuard', () => {
  it('成功すれば結果をそのまま返し、中止しない', async () => {
    const guard = guardOf()
    await expect(guard.run('a', async () => 7)).resolves.toBe(7)
    expect(guard.alert()).toBeNull()
  })

  it('続けて 2 本失敗すると中止し、残りは始めずに失敗にする', async () => {
    const guard = guardOf()
    await expect(guard.run('a', () => fail())).rejects.toThrow('だめ')
    expect(guard.alert()).toBeNull()
    await expect(guard.run('b', () => fail())).rejects.toThrow('だめ')
    expect(guard.alert()).toContain('2 本続けて失敗')
    let started = false
    await expect(
      guard.run('c', async () => {
        started = true
      })
    ).rejects.toThrow('中止')
    expect(started).toBe(false)
  })

  it('間に成功があれば、続けての失敗には数えない', async () => {
    const guard = guardOf()
    await guard.run('a', () => fail()).catch(() => {})
    await guard.run('b', async () => {})
    await guard.run('c', () => fail()).catch(() => {})
    expect(guard.alert()).toBeNull()
  })

  it('1 本が時間の上限を超えたら、固まったとみなしてすぐ中止する', async () => {
    const guard = guardOf({ limitMs: 20 })
    await expect(guard.run('a', () => new Promise(() => {}))).rejects.toThrow('時間の上限')
    expect(guard.alert()).toContain('a')
  })

  it('録画中に画面のコードが変わったら、失敗にして中止する', async () => {
    let hash = 'before'
    const guard = guardOf({ screenHash: () => hash })
    await expect(
      guard.run('a', async (check) => {
        hash = 'after'
        check()
      })
    ).rejects.toThrow('画面のコード')
    expect(guard.alert()).toContain('画面のコード')
  })

  it('同じ動画が、実行をまたいで 3 回失敗したら、始めずに止める', async () => {
    const historyPath = path()
    for (let i = 0; i < 3; i++) {
      await guardOf({ historyPath })
        .run('a', () => fail())
        .catch(() => {})
    }
    const guard = guardOf({ historyPath })
    let started = false
    await expect(
      guard.run('a', async () => {
        started = true
      })
    ).rejects.toThrow('3 回失敗')
    expect(started).toBe(false)
    expect(guard.alert()).toContain('--reset-failures')
  })

  it('成功すると、その動画の失敗の回数は消える。ほかの動画の分は残る', async () => {
    const historyPath = path()
    writeFileSync(historyPath, JSON.stringify({ a: 2, b: 1 }))
    await guardOf({ historyPath }).run('a', async () => {})
    expect(JSON.parse(readFileSync(historyPath, 'utf8'))).toEqual({ b: 1 })
  })

  it('reset で、指定した動画の失敗の回数を消す', async () => {
    const historyPath = path()
    writeFileSync(historyPath, JSON.stringify({ a: 3, b: 3 }))
    const guard = guardOf({ historyPath })
    guard.reset(['a'])
    await expect(guard.run('a', async () => 1)).resolves.toBe(1)
    expect(JSON.parse(readFileSync(historyPath, 'utf8'))).toEqual({ b: 3 })
  })
})

describe('formatAlert', () => {
  it('目立つ見出しと、すること（原因を直すまでやり直さない）を書く', () => {
    const text = formatAlert('理由', false)
    expect(text).toContain('アラート')
    expect(text).toContain('理由')
    expect(text).toContain('やり直さないでください')
    expect(text).not.toContain('::error')
  })

  it('GitHub Actions では、画面の上に出るエラーの注釈も付ける（改行は入れない）', () => {
    const line = formatAlert('1 行目\n2 行目', true)
      .split('\n')
      .find((l) => l.startsWith('::error'))
    expect(line).toContain('1 行目%0A2 行目')
  })
})

describe('maxConcurrency', () => {
  it('手元は 1 本ずつ、CI は 2 本まで', () => {
    expect(maxConcurrency(false)).toBe(1)
    expect(maxConcurrency(true)).toBe(2)
  })
})
