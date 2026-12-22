import { describe, expect, it } from 'vitest'
import {
  formatByoyomi,
  formatClock,
  formatDuration,
  formatSolvedTime,
  formatMainTime,
  formatMinutes,
  formatRecordDate
} from './format'

describe('formatClock', () => {
  it.each([
    [0, '0:00'],
    [5, '0:05'],
    [59, '0:59'],
    [60, '1:00'],
    [272, '4:32'],
    [600, '10:00'],
    [3599, '59:59'],
    [3600, '1:00:00'],
    [3661, '1:01:01'],
    [36000, '10:00:00']
  ])('%i秒 → %s', (seconds, expected) => {
    expect(formatClock(seconds)).toBe(expected)
  })
})

describe('formatSolvedTime', () => {
  it.each([
    [0, '0:00.0'],
    [3450, '0:03.4'],
    [59_999, '0:59.9'],
    [72_300, '1:12.3']
  ])('%i ミリ秒は %s', (ms, expected) => {
    expect(formatSolvedTime(ms)).toBe(expected)
  })
})

describe('formatDuration', () => {
  it.each([
    [0, '0分0秒'],
    [59, '0分59秒'],
    [60, '1分0秒'],
    [382, '6分22秒'],
    [2385, '39分45秒'],
    [3599, '59分59秒'],
    [3600, '1時間0分'],
    [3725, '1時間2分'],
    [7320, '2時間2分']
  ])('%i秒 → %s', (seconds, expected) => {
    expect(formatDuration(seconds)).toBe(expected)
  })
})

describe('formatMinutes', () => {
  it.each([
    [0, '0分'],
    [29, '0分'],
    [30, '1分'],
    [89, '1分'],
    [90, '2分'],
    [1080, '18分']
  ])('%i秒 → %s', (seconds, expected) => {
    expect(formatMinutes(seconds)).toBe(expected)
  })
})

describe('formatRecordDate', () => {
  // ローカル時刻から ISO 文字列を作り、実行環境のタイムゾーンに依存しないようにする
  it('ローカル時刻の月日と時分を表示する', () => {
    const iso = new Date(2026, 11, 10, 21, 48).toISOString()
    expect(formatRecordDate(iso)).toBe('12月10日 21:48')
  })

  it('時分はゼロ埋め2桁、月日はゼロ埋めしない', () => {
    const iso = new Date(2026, 0, 5, 9, 7).toISOString()
    expect(formatRecordDate(iso)).toBe('1月5日 09:07')
  })

  it('0時0分は 00:00 と表示する', () => {
    const iso = new Date(2026, 2, 1, 0, 0).toISOString()
    expect(formatRecordDate(iso)).toBe('3月1日 00:00')
  })
})

describe('持ち時間と秒読みの設定', () => {
  it.each([
    [0, 'なし'],
    [300, '5分'],
    [1800, '30分'],
    [3600, '1時間']
  ])('持ち時間 %i 秒は %s', (s, text) => expect(formatMainTime(s)).toBe(text))

  it.each([
    [0, 'なし'],
    [10, '10秒'],
    [60, '60秒']
  ])('秒読み %i 秒は %s', (s, text) => expect(formatByoyomi(s)).toBe(text))
})
