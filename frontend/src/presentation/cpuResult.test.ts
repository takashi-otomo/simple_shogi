import { describe, expect, it } from 'vitest'
import type { CpuOpponent } from '../domain/cpu/opponent'
import type { GameRecord } from '../domain/record/types'
import { playingGame } from '../test/sessions'
import { createInitialPosition } from '../domain/shogi/board'
import { noticeMessage } from './notices'
import { resultLabel } from './resultLabel'
import { turnIndicator } from './turnIndicator'

const cpu: CpuOpponent = { side: 'gote', level: 3, style: 'bougin' }

describe('CPU との対局の文言', () => {
  it.each([
    ['sente', 'あなたの勝ち（投了）'],
    ['gote', 'CPU の勝ち（投了）']
  ] as const)('勝者が %s なら「%s」', (winner, label) => {
    expect(resultLabel({ winner, endReason: 'resign', cpu } as GameRecord)).toBe(label)
  })

  it('CPU の番は「CPU が考えています」、自分の番は手番を示す', () => {
    const game = playingGame(createInitialPosition())
    expect(turnIndicator(game, { ...cpu, side: 'sente' }).label).toBe('CPU が考えています')
    expect(turnIndicator(game, cpu).label).toBe('先手の番です')
  })

  it('振り駒の結果と、どちらから指すかを知らせる', () => {
    expect(noticeMessage({ kind: 'furigoma', humanSide: 'gote' }).body).toBe(
      'あなたは後手です。CPU から指します。'
    )
    expect(noticeMessage({ kind: 'furigoma', humanSide: 'sente' }).body).toBe(
      'あなたは先手です。あなたから指します。'
    )
  })
})
