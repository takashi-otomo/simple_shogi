import { describe, expect, it } from 'vitest'
import { createGame, resign, startGame, type Game } from '../domain/game/game'
import { turnIndicator } from './turnIndicator'

const started = () => startGame(createGame())
/** kifu の中身は表示に使わないので、手数だけを合わせる */
const plies = (count: number) => Array<Game['kifu'][number]>(count)

describe('turnIndicator', () => {
  it('idle', () => {
    expect(turnIndicator(createGame())).toEqual({
      state: 'idle',
      label: '対局前です',
      detail: null
    })
  })

  it('playing・王手なしは手番と次の手数', () => {
    expect(turnIndicator(started())).toEqual({
      state: 'turn',
      label: '先手の番です',
      detail: '1手目'
    })
    const position = { ...started().position, turn: 'gote' as const }
    expect(turnIndicator({ ...started(), position, kifu: plies(1) })).toEqual({
      state: 'turn',
      label: '後手の番です',
      detail: '2手目'
    })
  })

  it('playing・王手', () => {
    expect(turnIndicator({ ...started(), inCheck: true, kifu: plies(5) })).toEqual({
      state: 'check',
      label: '王手されています',
      detail: '6手目'
    })
  })

  it.each([
    [{ winner: 'sente', endReason: 'checkmate' }, '先手の勝ちで終わりました'],
    [{ winner: 'gote', endReason: 'perpetualCheck' }, '後手の勝ちで終わりました'],
    [{ winner: 'gote', endReason: 'timeout' }, '後手の勝ちで終わりました'],
    [{ winner: null, endReason: 'repetition' }, '千日手で引き分けになりました'],
    [{ winner: null, endReason: 'moveLimit' }, '手数の上限で引き分けになりました'],
    [{ winner: null, endReason: 'stopped' }, '運営が対局を終了しました']
  ] as const)('終局 %j', (result, label) => {
    const game: Game = { ...createGame(), status: 'finished', result }
    expect(turnIndicator(game)).toEqual({ state: 'finished', label, detail: null })
  })

  it('投了で終局', () => {
    expect(turnIndicator(resign(started()))).toEqual({
      state: 'finished',
      label: '後手の勝ちで終わりました',
      detail: null
    })
  })
})
