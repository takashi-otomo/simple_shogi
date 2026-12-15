import { describe, expect, it } from 'vitest'
import { adjustProblems } from './adjust'

describe('adjustProblems', () => {
  it('正しい調整なら問題なし', () => {
    expect(adjustProblems({ badge: 'bottom-right', pad: { top: -5, bottom: 24 } })).toEqual([])
  })

  it('何も書いていない調整は問題にする', () => {
    expect(adjustProblems({})).toEqual(['adjust に badge も pad もありません'])
    expect(adjustProblems({ pad: {} })).toEqual(['adjust.pad に辺がありません'])
  })

  it('丸数字の位置の名前が違えば、使える名前を添える', () => {
    expect(adjustProblems({ badge: 'upper-left' as never })).toEqual([
      "adjust.badge 'upper-left' は使えません（top-left, top-right, bottom-left, bottom-right, top, bottom, left, right）"
    ])
  })

  it('余白は -5〜24 の整数', () => {
    expect(adjustProblems({ pad: { left: 25, right: -6, top: 1.5 } })).toEqual([
      'adjust.pad.left は -5〜24 の整数にしてください（25）',
      'adjust.pad.right は -5〜24 の整数にしてください（-6）',
      'adjust.pad.top は -5〜24 の整数にしてください（1.5）'
    ])
  })
})
