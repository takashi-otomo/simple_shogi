import { describe, expect, it } from 'vitest'
import {
  buildMarkerDetectArgs,
  MARKER_HIDE_SCRIPT,
  MARKER_SHOW_SCRIPT,
  parseMarkerFrames,
  startSecondsFor
} from './calibration'

const frame = (n: number, ptsTime: number, u: number, v: number) =>
  `frame:${n}    pts:${n * 40}     pts_time:${ptsTime}\n` +
  `lavfi.signalstats.YMIN=16\nlavfi.signalstats.UAVG=${u}\nlavfi.signalstats.VAVG=${v}\n`

describe('parseMarkerFrames', () => {
  it('マゼンタ（U・V が大きい）が最初に写ったフレームの時刻をミリ秒で返す', () => {
    const out =
      frame(0, 0, 128, 128) +
      frame(1, 0.04, 128, 128) +
      frame(2, 0.08, 212, 234) +
      frame(3, 0.12, 212, 234)
    expect(parseMarkerFrames(out)).toBe(80)
  })

  it('マゼンタが写らなければ null', () => {
    expect(parseMarkerFrames(frame(0, 0, 128, 128) + frame(1, 0.04, 100, 140))).toBeNull()
  })

  it('白や黒の背景はマゼンタとみなさない', () => {
    expect(parseMarkerFrames(frame(0, 0, 128, 128) + frame(1, 1.5, 120, 120))).toBeNull()
  })

  it('空の出力は null', () => {
    expect(parseMarkerFrames('')).toBeNull()
  })
})

describe('buildMarkerDetectArgs', () => {
  it('左上の小さな範囲を切り出して signalstats の値を標準出力へ出す', () => {
    const args = buildMarkerDetectArgs('in.webm')
    expect(args).toContain('in.webm')
    const vf = args[args.indexOf('-vf') + 1]
    expect(vf).toMatch(/^crop=\d+:\d+:\d+:\d+,signalstats,metadata=print:file=-$/)
    expect(args.slice(-3)).toEqual(['-f', 'null', '-'])
  })
})

describe('startSecondsFor', () => {
  it('切り出しの開始は readyMs + (detectedMs - markMs)', () => {
    expect(startSecondsFor({ readyMs: 1500, markMs: 1000, detectedMs: 1120 })).toEqual({
      offsetMs: 120,
      startSeconds: 1.62
    })
  })

  it('見つからなければずれ 0', () => {
    expect(startSecondsFor({ readyMs: 1500, markMs: 1000, detectedMs: null })).toEqual({
      offsetMs: 0,
      startSeconds: 1.5
    })
  })

  it('開始が負になるなら 0 に丸める', () => {
    expect(startSecondsFor({ readyMs: 100, markMs: 1000, detectedMs: 100 }).startSeconds).toBe(0)
  })
})

describe('マーカーのスクリプト', () => {
  it('表示: 24×24px の #FF00FF を左上に最前面で出し、2 回の rAF を待つ', () => {
    expect(MARKER_SHOW_SCRIPT).toContain('position:fixed')
    expect(MARKER_SHOW_SCRIPT).toContain('left:0')
    expect(MARKER_SHOW_SCRIPT).toContain('top:0')
    expect(MARKER_SHOW_SCRIPT).toContain('width:24px')
    expect(MARKER_SHOW_SCRIPT).toContain('height:24px')
    expect(MARKER_SHOW_SCRIPT).toContain('#FF00FF')
    expect(MARKER_SHOW_SCRIPT).toContain('z-index:2147483647')
    expect(MARKER_SHOW_SCRIPT.match(/requestAnimationFrame/g)).toHaveLength(2)
    // ページ内の時計は page.clock で固定されているので、時刻は返さない（Node 側で取る）
    expect(MARKER_SHOW_SCRIPT).not.toContain('performance')
    expect(MARKER_HIDE_SCRIPT).not.toContain('performance')
  })

  it('消去: 四角を消してから 2 回の rAF を待つ', () => {
    expect(MARKER_HIDE_SCRIPT).toContain('.remove()')
    expect(MARKER_HIDE_SCRIPT.match(/requestAnimationFrame/g)).toHaveLength(2)
  })
})
