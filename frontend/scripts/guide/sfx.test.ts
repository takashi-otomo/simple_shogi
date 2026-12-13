import { describe, expect, it } from 'vitest'
import { buildSfxArgs, SFX_KINDS, SFX_SAMPLE_RATE } from './sfx'

describe('buildSfxArgs', () => {
  it('SFX_KINDS は click と success', () => {
    expect([...SFX_KINDS]).toEqual(['click', 'success'])
  })

  it('click: 1800Hz の正弦波を指数で減衰させる 80ms の音を 48kHz モノラルの WAV にする', () => {
    const args = buildSfxArgs('click', 'out.wav')
    expect(args.slice(0, 5)).toEqual(['-y', '-v', 'error', '-f', 'lavfi'])
    const source = args[args.indexOf('-i') + 1]
    expect(source).toContain('aevalsrc=')
    expect(source).toContain('1800')
    expect(source).toContain('exp(')
    expect(source).toContain('d=0.08')
    expect(source).toContain(`s=${SFX_SAMPLE_RATE}`)
    expect(args.slice(-7)).toEqual(['-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', 'out.wav'])
  })

  it('success: 880Hz と 1320Hz の 2 音（各 120ms）で 0.24 秒', () => {
    const source = buildSfxArgs('success', 'o.wav')[
      buildSfxArgs('success', 'o.wav').indexOf('-i') + 1
    ]
    expect(source).toContain('880')
    expect(source).toContain('1320')
    expect(source).toContain('0.12')
    expect(source).toContain('d=0.24')
    // 式の中のカンマがフィルターの区切りと取り違えられないよう、式を引用符で囲む
    expect(source).toMatch(/aevalsrc='[^']+':/)
  })

  it('SFX_SAMPLE_RATE は 48000', () => {
    expect(SFX_SAMPLE_RATE).toBe(48000)
  })
})
