import { describe, expect, it } from 'vitest'
import { createInitialPosition } from '../domain/shogi/board'
import { listLegalMoves } from '../domain/cpu/legalMoves'
import { makePosition } from '../test/fixtures'
import { playingSession } from '../test/sessions'
import { createGameSession, gameSessionReducer, canUndo, type GameSession } from './gameSession'
import type { GameSessionAction } from './gameSession'
import type { CpuOpponent } from '../domain/cpu/opponent'
import { availableStyles } from '../domain/cpu/style'
import { HANDICAPS } from '../domain/shogi/handicap'
import { DEFAULT_SETTINGS } from '../domain/settings/settings'
import { createCpuOpponent, decideHumanSide, isCpuTurn, playerNamesOf } from './cpuOpponent'
import { komorebiMember } from '../domain/cpu/stories/komorebi'
import { STORIES } from '../domain/cpu/story'

const cpu = (side: 'sente' | 'gote'): CpuOpponent => ({ side, level: 3, style: 'bougin' })
const run = (session: GameSession, ...actions: GameSessionAction[]) =>
  actions.reduce(gameSessionReducer, session)
const started = (side: 'sente' | 'gote') =>
  run(createGameSession(), { type: 'START', cpu: cpu(side) })

/** 手番側が、並べた手の最初の 1 手を CPU として指す */
const cpuMove = (session: GameSession): GameSessionAction => ({
  type: 'CPU_MOVE',
  game: session.game,
  command: listLegalMoves(session.game.position)[0],
  fallback: false
})
/** 人が歩を 1 つ進める（先手は７七、後手は３三） */
const humanMove = (session: GameSession): GameSession => {
  const col = session.game.position.turn === 'sente' ? 2 : 6
  const [from, to] = session.game.position.turn === 'sente' ? [6, 5] : [2, 3]
  return run(
    session,
    { type: 'SELECT_SQUARE', square: { row: from, col } },
    { type: 'SELECT_SQUARE', square: { row: to, col } }
  )
}

describe('decideHumanSide', () => {
  it('先手・後手を選んだら、そのまま', () => {
    expect(decideHumanSide('sente', () => 0.9)).toBe('sente')
    expect(decideHumanSide('gote', () => 0)).toBe('gote')
  })

  it('振り駒は 2 分の 1 で決まる', () => {
    expect(decideHumanSide('random', () => 0)).toBe('sente')
    expect(decideHumanSide('random', () => 0.499)).toBe('sente')
    expect(decideHumanSide('random', () => 0.5)).toBe('gote')
  })
})

describe('createCpuOpponent', () => {
  const choice = DEFAULT_SETTINGS.cpu

  it('人の手番の反対側が CPU になり、選んだ人物の本来のレベルとクセで指す', () => {
    const fixed = { ...choice, character: 'yagura', side: 'sente' } as const
    expect(createCpuOpponent(STORIES.komorebi, fixed, () => 0)).toEqual({
      side: 'gote',
      level: 18,
      character: komorebiMember('yagura'),
      style: 'yagura'
    })
  })

  it('おまかせなら、来た人物の本来のレベルになる', () => {
    const drawn = [0, 0.25, 0.999].map((value) =>
      createCpuOpponent(STORIES.komorebi, { ...choice, character: 'random' }, () => value)
    )
    expect(drawn.map(({ character, level }) => [character?.id, level])).toEqual([
      ['fuuta', 1],
      ['ginta', 4],
      ['chiyo', 20]
    ])
  })

  it('対 CPU 戦の駒落ちでも、その人のレベルで、使える戦法だけを指す', () => {
    for (const { id, level, style } of STORIES.komorebi.members) {
      for (const handicap of [null, ...HANDICAPS]) {
        for (const handicapSide of ['cpu', 'human'] as const) {
          const settings = { ...choice, character: id, side: 'sente', handicapSide } as const
          const cpu = createCpuOpponent(STORIES.komorebi, settings, () => 0, handicap)
          const usable = availableStyles(handicap, cpu.side)
          expect(cpu.level).toBe(level)
          expect(cpu.style === null || usable.includes(cpu.style)).toBe(true)
          if (style && usable.includes(style)) expect(cpu.style).toBe(style)
        }
      }
    }
  })
})

describe('playerNamesOf', () => {
  it('CPU の側には、戦法とレベルの入った名前が付く', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      players: { sente: 'A', gote: 'B' },
      cpu: { ...DEFAULT_SETTINGS.cpu, humanName: '山田' }
    }
    expect(playerNamesOf(settings, null)).toEqual({ sente: 'A', gote: 'B' })
    expect(playerNamesOf(settings, cpu('sente'))).toEqual({
      sente: 'CPU（棒銀・レベル 3）',
      gote: '山田'
    })
  })
})

describe('振り駒の通知', () => {
  const begin = (furigoma: boolean) =>
    run(createGameSession(), { type: 'START', cpu: cpu('sente'), furigoma })

  it('振り駒のときだけ知らせ、CPU が初手を指した後も残す', () => {
    expect(begin(false).notice).toBeNull()
    const notice = { kind: 'furigoma', humanSide: 'gote' }
    const session = begin(true)
    expect(session.notice).toEqual(notice)
    expect(run(session, cpuMove(session)).notice).toEqual(notice)
  })
})

describe('CPU との対局', () => {
  it('人が先手なら人の番、後手なら CPU の番から始まる', () => {
    expect(isCpuTurn(started('gote'))).toBe(false)
    expect(isCpuTurn(started('sente'))).toBe(true)
  })

  it('人どうしの対局に CPU の番はない', () => {
    expect(isCpuTurn(run(createGameSession(), { type: 'START' }))).toBe(false)
  })

  it('CPU の番の間は、盤も持ち駒も選べない', () => {
    const board = started('sente')
    expect(run(board, { type: 'SELECT_SQUARE', square: { row: 6, col: 2 } })).toBe(board)

    const position = makePosition({
      rows: [
        '・ ・ ・ ・ v王 ・ ・ ・ ・',
        ...Array.from({ length: 7 }, () => '・ ・ ・ ・ ・ ・ ・ ・ ・'),
        '・ ・ ・ ・ ^王 ・ ・ ・ ・'
      ],
      senteHand: { gold: 1 }
    })
    const hand = { ...playingSession(position), cpu: cpu('sente') }
    expect(run(hand, { type: 'SELECT_HAND', pieceType: 'gold' })).toBe(hand)
  })

  it('CPU の手を指すと人の番になり、CPU の設定は残る', () => {
    const before = started('sente')
    const after = run(before, cpuMove(before))
    expect(after.game.kifu).toHaveLength(1)
    expect(after.cpu).toEqual(cpu('sente'))
    expect(isCpuTurn(after)).toBe(false)
  })

  describe('遅れて届いた CPU の手は指さない', () => {
    const thinking = humanMove(started('gote'))
    const late = cpuMove(thinking)

    it.each<[string, GameSessionAction]>([
      ['投了', { type: 'RESIGN' }],
      ['はじめから', { type: 'RESET' }],
      ['待った', { type: 'UNDO' }],
      ['時間切れ', { type: 'TIMEOUT', loser: 'gote' }],
      ['CPU がすでに指した', late]
    ])('%s の後', (_, action) => {
      const after = run(thinking, action)
      expect(after).not.toBe(thinking)
      expect(run(after, late)).toBe(after)
    })
  })

  it('CPU が考えている間に投了しても、負けるのは人', () => {
    const session = run(humanMove(started('gote')), { type: 'RESIGN' })
    expect(session.game).toMatchObject({ result: { winner: 'gote', endReason: 'resign' } })
  })

  it('簡単な読みで代わりに指したときは知らせる', () => {
    const before = started('sente')
    const action = { ...cpuMove(before), fallback: true } as GameSessionAction
    expect(run(before, action).notice).toEqual({ kind: 'cpuFallback' })
  })

  describe('待った', () => {
    it('自分の番なら、CPU の手と自分の手の 2 手を戻す', () => {
      const mine = humanMove(started('gote'))
      const back = run(run(mine, cpuMove(mine)), { type: 'UNDO' })
      expect(back.game.position).toEqual(createInitialPosition())
      expect(back.cpu).toEqual(cpu('gote'))
    })

    it('CPU が考えている間は、自分の手だけを戻す', () => {
      const back = run(humanMove(started('gote')), { type: 'UNDO' })
      expect(back.game.kifu).toHaveLength(0)
      expect(isCpuTurn(back)).toBe(false)
    })

    it('人が後手のとき、CPU の初手だけなら戻せない', () => {
      const first = started('sente')
      const session = run(first, cpuMove(first))
      expect(canUndo(session)).toBe(false)
      expect(run(session, { type: 'UNDO' })).toBe(session)

      const mine = humanMove(session)
      const next = run(mine, cpuMove(mine))
      expect(canUndo(next)).toBe(true)
      expect(run(next, { type: 'UNDO' }).game.kifu).toHaveLength(1)
    })

    it('ストーリーでは、CPU が考えている間も自分の番も使えない', () => {
      const waiting = humanMove(
        run(createGameSession(), { type: 'START', cpu: { ...cpu('gote'), inStory: true } })
      )
      for (const session of [waiting, run(waiting, cpuMove(waiting))]) {
        expect(canUndo(session)).toBe(false)
        expect(run(session, { type: 'UNDO' })).toBe(session)
      }
    })
  })

  it('はじめからやり直すと、CPU の設定は消える', () => {
    expect(run(started('gote'), { type: 'RESET' }).cpu).toBeNull()
  })
})

describe('CPU が最後に指した手', () => {
  it('CPU の手だけを残し、駒の選択では消えず、人の手・待った・投了・はじめからで消える', () => {
    const start = run(createGameSession(), {
      type: 'START',
      cpu: { side: 'gote', level: 1, style: null }
    })
    expect(start.cpuMove).toBeNull()
    const waiting = humanMove(start)
    expect(waiting.cpuMove).toBeNull()
    const command = listLegalMoves(waiting.game.position)[0]
    const moved = run(waiting, { type: 'CPU_MOVE', game: waiting.game, command, fallback: false })
    expect(moved.cpuMove).toBe(moved.game.kifu.at(-1)?.move)
    expect(moved.cpuMove).toMatchObject({ player: 'gote', to: command.to })
    const selected = run(moved, { type: 'SELECT_SQUARE', square: { row: 6, col: 4 } })
    expect(selected.selection).not.toBeNull()
    expect(selected.cpuMove).toBe(moved.cpuMove)
    for (const type of ['UNDO', 'RESIGN', 'RESET'] as const) {
      expect(run(moved, { type }).cpuMove).toBeNull()
    }
  })
})
