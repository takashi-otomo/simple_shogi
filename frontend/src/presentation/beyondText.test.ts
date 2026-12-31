import { describe, expect, it } from 'vitest'
import { nextGameText, streakResultText } from './beyondText'

describe('連勝の文', () => {
  it('引き分けでは、連勝が変わらないことを伝える', () => {
    expect(streakResultText(1, 'draw')).toEqual(['1 連勝のままです', 'あと 2 勝です。'])
    expect(streakResultText(0, 'draw')).toEqual(['連勝は 0 のままです', 'あと 3 勝です。'])
    expect(nextGameText(1, 'draw')).toBe('もう一度挑む')
  })
})
