import { describe, expect, it } from 'vitest'
import {
  RECORDER_VERSION,
  canSkipRecording,
  videoInputFingerprint,
  type Manifest
} from './video-manifest'

describe('videoInputFingerprint（動画の入力の指紋）', () => {
  it('画面の指紋か動画の定義のどちらかが変われば変わる', () => {
    const base = videoInputFingerprint('app', 'def')
    expect(videoInputFingerprint('app', 'def')).toBe(base)
    expect(videoInputFingerprint('app2', 'def')).not.toBe(base)
    expect(videoInputFingerprint('app', 'def2')).not.toBe(base)
    expect(base).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('canSkipRecording（録画せずに済むか）', () => {
  const previous: Manifest = {
    version: RECORDER_VERSION,
    definitionHash: 'def',
    inputFingerprint: 'fp',
    keyframes: 2,
    durationSeconds: 10,
    offsetMs: 0,
    timeline: { chapters: [], steps: [] }
  }

  const base = {
    kind: 'operation' as const,
    previous,
    nextDefinition: 'def',
    nextInput: 'fp',
    videoExists: true,
    all: false
  }

  it('指紋が同じで動画もあれば録画しない', () => {
    expect(canSkipRecording(base)).toBe(true)
  })

  it.each([
    ['前回のマニフェストが無い', { previous: null }],
    [
      '前回の指紋が無い（古いマニフェスト）',
      { previous: { ...previous, inputFingerprint: undefined } }
    ],
    ['指紋が変わった', { nextInput: 'fp2' }],
    ['動画ファイルが無い', { videoExists: false }],
    ['--all', { all: true }]
  ])('%s なら録画する', (_, change) => {
    expect(canSkipRecording({ ...base, ...change })).toBe(false)
  })

  describe('戦法の動画（#150）', () => {
    const tactic = { ...base, kind: 'tactic' as const }

    it('画面が変わっても、定義（指し手・本文・読み上げの設定）が同じなら録画しない', () => {
      expect(canSkipRecording({ ...tactic, nextInput: 'fp2' })).toBe(true)
    })

    it.each([
      ['前回のマニフェストが無い', { previous: null }],
      ['定義が変わった', { nextDefinition: 'def2' }],
      ['動画ファイルが無い', { videoExists: false }],
      ['--all', { all: true }]
    ])('%s なら録画する', (_, change) => {
      expect(canSkipRecording({ ...tactic, ...change })).toBe(false)
    })
  })
})
