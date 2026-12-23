// 探索プログラム（legal）とアプリで、指し手の一覧が同じかを突き合わせる。
// frontend/src に一時的に複製して動かす（手順は scripts/tsume-gen/README.md）。
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { createGameFrom } from './domain/game/game'
import { isInCheck } from './domain/shogi/rules'
import { tsumePosition } from './domain/tsume/tsume'
import { allMoves } from './test/tsume'

const list = (text: string) => (text === '' ? [] : text.split(','))

it('探索プログラムとアプリの指し手の一覧が同じ', () => {
  const rows = readFileSync('src/zz-legal.txt', 'utf8').trim().split('\n')
  const different: string[] = []
  let moves = 0
  for (const row of rows) {
    const [side, figure, names] = row.split('|')
    const [attackers, defenders, hand] = figure.split(';')
    const position = tsumePosition({
      id: '',
      level: 1,
      solution: [],
      attackers: list(attackers),
      defenders: list(defenders),
      hand: list(hand) as never
    })
    const gote = side === '-1'
    // 攻方は王手だけ、玉方は王手を逃れる手だけを比べる
    const codes = allMoves(createGameFrom({ ...position, turn: gote ? 'gote' : 'sente' }))
      .filter(({ game }) => gote || isInCheck(game.position.board, 'gote'))
      .map(({ code }) => code)
      .sort()
    moves += codes.length
    if (codes.join(' ') !== names) different.push(`${row}\n  アプリ: ${codes.join(' ')}`)
  }
  console.log(`局面 ${rows.length} 指し手 ${moves} 不一致 ${different.length}`)
  expect(rows.length).toBeGreaterThan(0)
  expect(different.slice(0, 5)).toEqual([])
}, 120_000)
