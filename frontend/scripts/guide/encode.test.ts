import { describe, expect, it } from 'vitest'
import { buildEncodeArgs, checkVideoSpec, type VideoProbe } from './encode'

describe('buildEncodeArgs', () => {
  it('切り出し位置を小数 3 桁にして FFmpeg の引数を作る', () => {
    expect(buildEncodeArgs({ input: 'in.webm', output: 'out.mp4', startSeconds: 0.8 })).toEqual([
      '-y',
      '-v',
      'error',
      '-ss',
      '0.800',
      '-i',
      'in.webm',
      '-an',
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '28',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      'out.mp4'
    ])
  })

  it('metadata があればチャプターを引き継ぐ引数にする', () => {
    const args = buildEncodeArgs({
      input: 'in.webm',
      output: 'out.mp4',
      startSeconds: 0.8,
      metadata: 'meta.txt'
    })
    expect(args.slice(3, 15)).toEqual([
      '-ss',
      '0.800',
      '-i',
      'in.webm',
      '-i',
      'meta.txt',
      '-map',
      '0:v',
      '-map_metadata',
      '1',
      '-map_chapters',
      '1'
    ])
    expect(args.slice(15)).toEqual(
      buildEncodeArgs({ input: 'a', output: 'out.mp4', startSeconds: 0 }).slice(7)
    )
  })

  it('小数 3 桁に丸める', () => {
    const args = buildEncodeArgs({ input: 'a', output: 'b', startSeconds: 1.23456 })
    expect(args[args.indexOf('-ss') + 1]).toBe('1.235')
  })
})

describe('checkVideoSpec', () => {
  const ok: VideoProbe = {
    width: 1280,
    height: 800,
    codec: 'h264',
    pixFmt: 'yuv420p',
    durationSeconds: 20,
    sizeBytes: 1_000_000,
    chapters: 2
  }

  it('基準を満たせば問題なし', () => {
    expect(checkVideoSpec(ok)).toEqual([])
  })

  it('境界値は合格', () => {
    expect(checkVideoSpec({ ...ok, durationSeconds: 3, sizeBytes: 2_000_000 })).toEqual([])
    expect(checkVideoSpec({ ...ok, durationSeconds: 40 })).toEqual([])
  })

  it.each([
    ['コーデック', { codec: 'vp9' }],
    ['pix_fmt', { pixFmt: 'yuv444p' }],
    ['幅', { width: 1440 }],
    ['高さ', { height: 900 }],
    ['短すぎる長さ', { durationSeconds: 2.9 }],
    ['長すぎる長さ', { durationSeconds: 40.1 }],
    ['大きすぎるファイル', { sizeBytes: 2_000_001 }]
  ])('%s が外れると 1 件の問題を返す', (_name, patch) => {
    expect(checkVideoSpec({ ...ok, ...patch })).toHaveLength(1)
  })

  it('チャプターの数が期待と違えば問題にする', () => {
    expect(checkVideoSpec(ok, { chapters: 2 })).toEqual([])
    expect(checkVideoSpec(ok, { chapters: 3 })).toHaveLength(1)
  })

  it('複数外れると複数返す', () => {
    expect(checkVideoSpec({ ...ok, codec: 'vp9', sizeBytes: 3_000_000 })).toHaveLength(2)
  })
})
