import { describe, expect, it } from 'vitest'
import { hand, INITIAL_ROWS, makePosition, parseBoard, sq, squaresToCodes } from '../test/fixtures'
import { createGame } from '../domain/game/game'
import { positionKey } from '../domain/shogi/repetition'
import type { HandPieceType } from '../domain/shogi/types'
import { playingSession, resultOf } from '../test/sessions'
import {
  canUndo,
  createGameSession,
  gameSessionReducer,
  type GameSession,
  type GameSessionAction
} from './gameSession'

const select = (code: string): GameSessionAction => ({ type: 'SELECT_SQUARE', square: sq(code) })
const selectHand = (pieceType: HandPieceType): GameSessionAction => ({
  type: 'SELECT_HAND',
  pieceType
})
const choose = (promote: boolean): GameSessionAction => ({ type: 'CHOOSE_PROMOTION', promote })

function run(state: GameSession, ...actions: GameSessionAction[]): GameSession {
  return actions.reduce(gameSessionReducer, state)
}

/** from を選んで to を押す */
function move(state: GameSession, from: string, to: string): GameSession {
  return run(state, select(from), select(to))
}

function started(): GameSession {
  return run(createGameSession(), { type: 'START' })
}

const notations = (state: GameSession) => state.game.kifu.map((e) => e.notation)

/** ▲７六歩 △３四歩 まで */
function afterOpening(): GameSession {
  return move(move(started(), '77', '76'), '33', '34')
}

/** ▲２二角（成り選択待ち） */
function pendingBishop(): GameSession {
  return move(afterOpening(), '88', '22')
}

/** ▲２二角成 △同銀 まで */
function afterExchange(): GameSession {
  return move(run(pendingBishop(), choose(true)), '31', '22')
}

function expectNoSelection(state: GameSession) {
  expect(state.selection).toBeNull()
  expect(state.legalTargets).toEqual([])
}

describe('createGameSession', () => {
  it('idle・平手の初期局面・選択なし・棋譜なし', () => {
    expect(createGameSession()).toEqual({
      game: {
        status: 'idle',
        handicap: null,
        position: {
          board: parseBoard(INITIAL_ROWS),
          hands: { sente: hand(), gote: hand() },
          turn: 'sente'
        },
        inCheck: false,
        kifu: [],
        positionHistory: [positionKey(createGameSession().game.position)]
      },
      selection: null,
      legalTargets: [],
      pendingPromotion: null,
      notice: null,
      cpu: null,
      cpuMove: null,
      usedUndo: false,
      battle: { mood: 'neutral', cue: null, shown: [] },
      online: null
    })
  })
})

describe('START と対局外の操作', () => {
  it('START で idle から playing になる', () => {
    expect(started()).toEqual(createGameSession({ ...createGame(), status: 'playing' }))
  })

  it('playing 中の START は無視する', () => {
    const state = run(afterOpening(), select('27'))
    expect(run(state, { type: 'START' })).toEqual(state)
  })

  it('finished 後の START は無視する', () => {
    const state = run(started(), { type: 'RESIGN' })
    expect(run(state, { type: 'START' })).toEqual(state)
  })

  const ignored: GameSessionAction[] = [
    select('77'),
    selectHand('pawn'),
    { type: 'CLEAR_SELECTION' },
    choose(true),
    { type: 'RESIGN' }
  ]

  it.each(ignored)('idle 中の $type は内容を変えない', (action) => {
    expect(run(createGameSession(), action)).toEqual(createGameSession())
  })

  it.each(ignored)('finished 中の $type は内容を変えない', (action) => {
    const state = run(afterExchange(), { type: 'RESIGN' })
    expect(run(state, action)).toEqual(state)
  })
})

describe('駒の選択', () => {
  it('手番の駒を選ぶと選択と移動先が入る', () => {
    const state = run(started(), select('77'))
    expect(state.selection).toEqual({ kind: 'square', square: sq('77') })
    expect(squaresToCodes(state.legalTargets)).toEqual(['76'])
  })

  it('飛車の移動先は味方の駒を含まない', () => {
    const state = run(started(), select('28'))
    expect(squaresToCodes(state.legalTargets)).toEqual(['18', '38', '48', '58', '68', '78'])
  })

  it('動けない駒も選択でき、移動先は空', () => {
    const state = run(started(), select('88'))
    expect(state.selection).toEqual({ kind: 'square', square: sq('88') })
    expect(state.legalTargets).toEqual([])
  })

  it('同じマスをもう一度押すと解除する', () => {
    expectNoSelection(run(started(), select('77'), select('77')))
  })

  it('別の自分の駒を押すと選び直す', () => {
    const state = run(started(), select('77'), select('39'))
    expect(state.selection).toEqual({ kind: 'square', square: sq('39') })
    expect(squaresToCodes(state.legalTargets)).toEqual(['38', '48'])
  })

  it.each([
    ['相手の駒', '33'],
    ['移動先でない空きマス', '55']
  ])('選択中に%sを押すと解除し、局面は変わらない', (_label, code) => {
    const state = run(started(), select('77'), select(code))
    expectNoSelection(state)
    expect(state.game.position).toEqual(started().game.position)
    expect(state.game.kifu).toEqual([])
  })

  it.each([
    ['相手の駒', '33'],
    ['空きマス', '55']
  ])('未選択で%sを押しても何も選ばない', (_label, code) => {
    expectNoSelection(run(started(), select(code)))
  })

  it('後手番では後手の駒を選べて、先手の駒は選べない', () => {
    const state = move(started(), '77', '76')
    expectNoSelection(run(state, select('76')))
    expect(squaresToCodes(run(state, select('33')).legalTargets)).toEqual(['34'])
  })

  it('CLEAR_SELECTION で選択と移動先を消す', () => {
    expectNoSelection(run(started(), select('77'), { type: 'CLEAR_SELECTION' }))
  })

  it('自玉が王手になる手は移動先に含めない', () => {
    const position = makePosition({
      rows: [
        '・ ・ ・ ・ v飛 ・ v王 ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ^金 ・ ・ ・ ・',
        '・ ・ ・ ・ ^王 ・ ・ ・ ・'
      ]
    })
    const state = run(playingSession(position), select('58'))
    expect(squaresToCodes(state.legalTargets)).toEqual(['57'])
  })
})

describe('指し手の進行', () => {
  it('移動すると局面・手番・棋譜が更新され、選択が消える', () => {
    const state = move(started(), '77', '76')
    expect(state.game.position.board[5][2]).toEqual({
      type: 'pawn',
      owner: 'sente',
      promoted: false
    })
    expect(state.game.position.board[6][2]).toBeNull()
    expect(state.game.position.turn).toBe('gote')
    expectNoSelection(state)
    expect(state.pendingPromotion).toBeNull()
    expect(state.game.inCheck).toBe(false)
    expect(state.game.kifu).toEqual([
      {
        move: {
          kind: 'move',
          player: 'sente',
          from: sq('77'),
          to: sq('76'),
          piece: { type: 'pawn', owner: 'sente', promoted: false },
          promote: false,
          captured: null
        },
        notation: '▲７六歩',
        forcedPromotion: false,
        check: false
      }
    ])
  })

  it('成れる手は成り選択待ちになり、局面と棋譜はまだ変わらない', () => {
    const state = pendingBishop()
    expect(state.pendingPromotion).toEqual({ from: sq('88'), to: sq('22') })
    expect(state.selection).toEqual({ kind: 'square', square: sq('88') })
    expect(state.game.position).toEqual(afterOpening().game.position)
    expect(notations(state)).toEqual(['▲７六歩', '△３四歩'])
  })

  const ignoredWhilePending: GameSessionAction[] = [
    select('22'),
    select('77'),
    select('27'),
    select('88'),
    { type: 'CLEAR_SELECTION' }
  ]

  it.each(ignoredWhilePending)('成り選択待ち中の $type $square は無視する', (action) => {
    const state = pendingBishop()
    expect(run(state, action)).toEqual(state)
  })

  it('成り選択待ちでない CHOOSE_PROMOTION は無視する', () => {
    const state = run(started(), select('77'))
    expect(run(state, choose(true))).toEqual(state)
  })

  it('▲７六歩 △３四歩 ▲２二角成 △同銀 の棋譜と持ち駒', () => {
    const state = afterExchange()
    expect(notations(state)).toEqual(['▲７六歩', '△３四歩', '▲２二角成', '△同銀'])
    expect(state.game.position.hands).toEqual({
      sente: hand({ bishop: 1 }),
      gote: hand({ bishop: 1 })
    })
    expect(state.game.position.board[1][7]).toEqual({
      type: 'silver',
      owner: 'gote',
      promoted: false
    })
    expect(state.game.position.turn).toBe('sente')
    expect(state.pendingPromotion).toBeNull()
    expectNoSelection(state)
  })

  it('CHOOSE_PROMOTION true で駒が成る', () => {
    const state = run(pendingBishop(), choose(true))
    expect(state.game.position.board[1][7]).toEqual({
      type: 'bishop',
      owner: 'sente',
      promoted: true
    })
    expect(state.game.position.turn).toBe('gote')
    expect(state.pendingPromotion).toBeNull()
    expectNoSelection(state)
    expect(state.game.kifu[2].forcedPromotion).toBe(false)
    expect(state.notice).toBeNull()
  })

  it('CHOOSE_PROMOTION false で「不成」になる', () => {
    const state = run(pendingBishop(), choose(false))
    expect(state.game.position.board[1][7]).toEqual({
      type: 'bishop',
      owner: 'sente',
      promoted: false
    })
    expect(notations(state)).toEqual(['▲７六歩', '△３四歩', '▲２二角不成'])
    expect(state.game.position.hands.sente).toEqual(hand({ bishop: 1 }))
    expect(state.game.position.turn).toBe('gote')
    expect(state.pendingPromotion).toBeNull()
  })

  it('成り選択待ち中の SELECT_HAND は無視する', () => {
    const position = makePosition({
      rows: [
        '・ ・ ・ ・ v王 ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '^銀 ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ^王 ・ ・ ・ ・'
      ],
      senteHand: { gold: 1 }
    })
    const state = move(playingSession(position), '94', '93')
    expect(state.pendingPromotion).not.toBeNull()
    expect(run(state, selectHand('gold'))).toEqual(state)
  })

  it('引数の state を書き換えない', () => {
    const state = run(pendingBishop())
    const snapshot = structuredClone(state)
    run(state, choose(true))
    expect(state).toEqual(snapshot)
  })
})

describe('強制成り', () => {
  const pawnPosition = () =>
    makePosition({
      rows: [
        '・ ・ ・ ・ ・ ・ v王 ・ ・',
        '^歩 ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ v歩',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ^王 ・ ・ ・ ・'
      ]
    })

  const forced = () => move(playingSession(pawnPosition()), '92', '91')

  it('歩が最奥段に進むと選択なしで成り、notice と棋譜に残る', () => {
    const state = forced()
    expect(state.pendingPromotion).toBeNull()
    expect(state.game.position.board[0][0]).toEqual({
      type: 'pawn',
      owner: 'sente',
      promoted: true
    })
    expect(state.game.position.turn).toBe('gote')
    expect(notations(state)).toEqual(['▲９一歩成'])
    expect(state.game.kifu[0].forcedPromotion).toBe(true)
    expect(state.notice).toEqual({
      kind: 'forcedPromotion',
      owner: 'sente',
      pieceType: 'pawn',
      notation: '▲９一歩成'
    })
  })

  it('駒を選んだだけでは notice は消えない', () => {
    expect(run(forced(), select('31')).notice).toEqual(forced().notice)
  })

  it('次の通常の手で notice が null に戻る', () => {
    const state = move(forced(), '31', '32')
    expect(state.notice).toBeNull()
    expect(state.game.kifu[1].forcedPromotion).toBe(false)
    expect(state.game.kifu[0].forcedPromotion).toBe(true)
  })

  it('DISMISS_NOTICE は notice だけを消す', () => {
    const state = forced()
    expect(run(state, { type: 'DISMISS_NOTICE' })).toEqual({ ...state, notice: null })
  })

  it.each<GameSessionAction>([{ type: 'RESIGN' }, { type: 'RESET' }])(
    '$type で notice が null になる',
    (action) => {
      expect(run(forced(), action).notice).toBeNull()
    }
  )

  it.each([
    ['香', '17', '19', '△１九香成', 'lance'],
    ['桂', '36', '28', '△２八桂成', 'knight']
  ] as const)('後手の%sも強制的に成る', (char, from, to, notation, pieceType) => {
    const rows = [
      '・ ・ ・ ・ v王 ・ ・ ・ ・',
      '・ ・ ・ ・ ・ ・ ・ ・ ・',
      '・ ・ ・ ・ ・ ・ ・ ・ ・',
      '・ ・ ・ ・ ・ ・ ・ ・ ・',
      '・ ・ ・ ・ ・ ・ ・ ・ ・',
      char === '桂' ? '・ ・ ・ ・ ・ ・ v桂 ・ ・' : '・ ・ ・ ・ ・ ・ ・ ・ ・',
      char === '香' ? '・ ・ ・ ・ ・ ・ ・ ・ v香' : '・ ・ ・ ・ ・ ・ ・ ・ ・',
      '・ ・ ・ ・ ・ ・ ・ ・ ・',
      '・ ・ ・ ・ ^王 ・ ・ ・ ・'
    ]
    const state = move(playingSession(makePosition({ rows, turn: 'gote' })), from, to)
    expect(state.pendingPromotion).toBeNull()
    expect(notations(state)).toEqual([notation])
    expect(state.game.kifu[0].forcedPromotion).toBe(true)
    expect(state.notice).toEqual({ kind: 'forcedPromotion', owner: 'gote', pieceType, notation })
  })
})

describe('駒打ち', () => {
  const dropPosition = () =>
    makePosition({
      rows: [
        '・ ・ ・ ・ v王 ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ^歩 ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ^王 ・ ・ ・ ・'
      ],
      senteHand: { pawn: 2, gold: 1 },
      goteHand: { silver: 1 }
    })

  const dropping = () => playingSession(dropPosition())

  it('持ち駒を選ぶと打てるマスが入る（二歩・行き所のないマスを除く）', () => {
    const state = run(dropping(), selectHand('pawn'))
    expect(state.selection).toEqual({ kind: 'hand', pieceType: 'pawn' })
    const codes = squaresToCodes(state.legalTargets)
    expect(codes).toContain('55')
    expect(codes).not.toContain('75') // 二歩
    expect(codes).not.toContain('51') // 駒がある
    expect(codes).not.toContain('11') // 行き所がない
    // 二〜九段の 8 筋 × 8 段から、玉のいる５九を除く
    expect(codes).toHaveLength(63)
  })

  it('打つと局面・持ち駒・手番が更新され、棋譜に「打」で残る', () => {
    const state = run(dropping(), selectHand('pawn'), select('55'))
    expect(state.game.position.board[4][4]).toEqual({
      type: 'pawn',
      owner: 'sente',
      promoted: false
    })
    expect(state.game.position.hands.sente).toEqual(hand({ pawn: 1, gold: 1 }))
    expect(state.game.position.turn).toBe('gote')
    expectNoSelection(state)
    expect(state.pendingPromotion).toBeNull()
    expect(state.game.kifu).toEqual([
      {
        move: { kind: 'drop', player: 'sente', to: sq('55'), pieceType: 'pawn' },
        notation: '▲５五歩打',
        forcedPromotion: false,
        check: false
      }
    ])
  })

  it('同じ持ち駒をもう一度選ぶと解除する', () => {
    expectNoSelection(run(dropping(), selectHand('pawn'), selectHand('pawn')))
  })

  it('別の持ち駒を選ぶと選び直す', () => {
    const state = run(dropping(), selectHand('pawn'), selectHand('gold'))
    expect(state.selection).toEqual({ kind: 'hand', pieceType: 'gold' })
    expect(squaresToCodes(state.legalTargets)).toContain('11')
  })

  it('盤上の駒の選択から持ち駒の選択へ切り替えられる', () => {
    const state = run(dropping(), select('59'), selectHand('gold'))
    expect(state.selection).toEqual({ kind: 'hand', pieceType: 'gold' })
  })

  it('持ち駒の選択中に自分の盤上の駒を押すと選び直す', () => {
    const state = run(dropping(), selectHand('gold'), select('77'))
    expect(state.selection).toEqual({ kind: 'square', square: sq('77') })
    expect(squaresToCodes(state.legalTargets)).toEqual(['76'])
  })

  it('打てないマスを押すと選択を解除し、打たない', () => {
    const state = run(dropping(), selectHand('pawn'), select('75'))
    expectNoSelection(state)
    expect(state.game.position).toEqual(dropPosition())
    expect(state.game.kifu).toEqual([])
  })

  it('CLEAR_SELECTION で持ち駒の選択を解除する', () => {
    expectNoSelection(run(dropping(), selectHand('pawn'), { type: 'CLEAR_SELECTION' }))
  })

  it.each<HandPieceType>(['rook', 'silver'])(
    '持っていない駒（%s）の SELECT_HAND は無視する',
    (pieceType) => {
      const state = run(dropping(), select('77'))
      expect(run(state, selectHand(pieceType))).toEqual(state)
    }
  )

  it('交換した角を打てる', () => {
    const state = run(afterExchange(), selectHand('bishop'), select('55'))
    expect(notations(state).at(-1)).toBe('▲５五角打')
    expect(state.game.position.hands.sente).toEqual(hand())
  })
})

/** ▲３三角打（後手玉に王手） */
function checking(): GameSession {
  return run(afterExchange(), selectHand('bishop'), select('33'))
}

/** 金を打てば後手玉が詰む局面 */
function mateInOne(): GameSession {
  return playingSession(
    makePosition({
      rows: [
        '・ ・ ・ ・ v王 ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ^歩 ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ^王 ・ ・ ・ ・'
      ],
      senteHand: { gold: 1 }
    })
  )
}

const mated = () => run(mateInOne(), selectHand('gold'), select('52'))

describe('王手と詰み', () => {
  it('王手をかけると inCheck が立ち、対局は続く', () => {
    const state = checking()
    expect(notations(state).at(-1)).toBe('▲３三角打')
    expect(state.game.inCheck).toBe(true)
    expect(state.game.status).toBe('playing')
    expect(resultOf(state).winner).toBeNull()
    expect(resultOf(state).endReason).toBeNull()
  })

  it('王手を解除すると inCheck が下りる', () => {
    const state = move(checking(), '21', '33')
    expect(notations(state).at(-1)).toBe('△同桂')
    expect(state.game.inCheck).toBe(false)
  })

  it('詰ませると finished になり、指した側が勝つ', () => {
    const state = mated()
    expect(notations(state)).toEqual(['▲５二金打'])
    expect(state.game.status).toBe('finished')
    expect(resultOf(state).winner).toBe('sente')
    expect(resultOf(state).endReason).toBe('checkmate')
    expect(state.game.inCheck).toBe(true)
    expectNoSelection(state)
    expect(state.pendingPromotion).toBeNull()
  })

  it('後手が詰ませれば後手の勝ち', () => {
    const position = makePosition({
      rows: [
        '・ ・ ・ ・ v王 ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ v歩 ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ^王 ・ ・ ・ ・'
      ],
      goteHand: { gold: 1 },
      turn: 'gote'
    })
    const state = run(playingSession(position), selectHand('gold'), select('58'))
    expect(state.game.status).toBe('finished')
    expect(resultOf(state).winner).toBe('gote')
    expect(resultOf(state).endReason).toBe('checkmate')
  })
})

describe('RESIGN と RESET', () => {
  it.each([
    ['先手番', started, 'gote'],
    ['後手番', () => move(started(), '77', '76'), 'sente']
  ] as const)('%sで投了すると手番の相手が勝つ', (_label, make, winner) => {
    const state = run(make(), { type: 'RESIGN' })
    expect(state.game.status).toBe('finished')
    expect(resultOf(state).winner).toBe(winner)
    expect(resultOf(state).endReason).toBe('resign')
  })

  it('投了は選択を消し、局面と棋譜は残す', () => {
    const before = run(afterOpening(), select('88'))
    const state = run(before, { type: 'RESIGN' })
    expectNoSelection(state)
    expect(state.game.position).toEqual(before.game.position)
    expect(state.game.kifu).toEqual(before.game.kifu)
  })

  it('成り選択待ちでも投了でき、成り待ちが消える', () => {
    const state = run(pendingBishop(), { type: 'RESIGN' })
    expect(state.game.status).toBe('finished')
    expect(resultOf(state).winner).toBe('gote')
    expect(state.pendingPromotion).toBeNull()
    expectNoSelection(state)
  })

  it.each([
    ['idle', createGameSession],
    ['playing', afterExchange],
    ['成り選択待ち', pendingBishop],
    ['finished', mated]
  ] as const)('%s から RESET すると初期状態に戻る', (_label, make) => {
    expect(run(make(), { type: 'RESET' })).toEqual(createGameSession())
  })
})

/** [from, to] の手順を順に指す。毎手 positionHistory の件数も確かめる */
function playMoves(state: GameSession, moves: [string, string][]): GameSession {
  return moves.reduce((current, [from, to]) => {
    const next = move(current, from, to)
    expect(next.game.kifu).toHaveLength(current.game.kifu.length + 1)
    expect(next.game.positionHistory).toHaveLength(next.game.kifu.length + 1)
    expect(next.game.positionHistory.at(-1)).toBe(positionKey(next.game.position))
    return next
  }, state)
}

const times = <T>(n: number, items: T[]): T[] => Array.from({ length: n }, () => items).flat()

/** 飛を往復させる 4 手。指し終わると開始局面に戻る */
const ROOK_CYCLE: [string, string][] = [
  ['28', '48'],
  ['82', '62'],
  ['48', '28'],
  ['62', '82']
]

describe('千日手', () => {
  const drawn = () => playMoves(started(), times(3, ROOK_CYCLE))

  it('指した手には王手かどうかを記録する', () => {
    expect(afterOpening().game.kifu.map((e) => e.check)).toEqual([false, false])
    expect(checking().game.kifu.at(-1)?.check).toBe(true)
  })

  it('同一局面が 3 回目までは終局しない', () => {
    const state = playMoves(started(), times(3, ROOK_CYCLE).slice(0, -1))
    expect(state.game.status).toBe('playing')
    expect(resultOf(state).endReason).toBeNull()
  })

  it('開始局面が 4 回目に現れると引き分けで終局する', () => {
    const state = drawn()
    expect(state.game.kifu).toHaveLength(12)
    expect(state.game.status).toBe('finished')
    expect(resultOf(state).winner).toBeNull()
    expect(resultOf(state).endReason).toBe('repetition')
    expectNoSelection(state)
  })

  it.each<GameSessionAction>([
    select('28'),
    selectHand('pawn'),
    { type: 'RESIGN' },
    { type: 'CLEAR_SELECTION' },
    { type: 'START' }
  ])('千日手で終局した後の $type は内容を変えない', (action) => {
    const state = drawn()
    expect(run(state, action)).toEqual(state)
  })

  it('RESET で局面の履歴も開始局面の 1 件に戻る', () => {
    const state = run(drawn(), { type: 'RESET' })
    expect(state).toEqual(createGameSession())
    expect(state.game.positionHistory).toHaveLength(1)
  })

  it('詰みになる手は千日手より優先する', () => {
    // 詰みの局面がすでに 3 回現れていたことにする
    const key = positionKey(mated().game.position)
    const before = createGameSession({ ...mateInOne().game, positionHistory: [key, key, key] })
    const state = run(before, selectHand('gold'), select('52'))
    expect(resultOf(state).endReason).toBe('checkmate')
    expect(resultOf(state).winner).toBe('sente')
  })
})

describe('連続王手の千日手', () => {
  const sentePosition = (turn: 'sente' | 'gote', rook: '45' | '55') =>
    makePosition({
      rows: [
        '・ ・ ・ ・ v王 ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        rook === '45' ? '・ ・ ・ ・ ・ ^飛 ・ ・ ・' : '・ ・ ・ ・ ^飛 ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '^王 ・ ・ ・ ・ ・ ・ ・ ・'
      ],
      turn
    })

  /** 先手が王手をかけ続ける 4 手 */
  const SENTE_CHECKS: [string, string][] = [
    ['45', '55'],
    ['51', '41'],
    ['55', '45'],
    ['41', '51']
  ]

  it('王手をかけ続けた先手の反則負けになる', () => {
    const start = playingSession(sentePosition('sente', '45'))
    const before = playMoves(start, times(3, SENTE_CHECKS).slice(0, -1))
    expect(before.game.status).toBe('playing')

    const state = playMoves(before, [['41', '51']])
    expect(state.game.status).toBe('finished')
    expect(resultOf(state).winner).toBe('gote')
    expect(resultOf(state).endReason).toBe('perpetualCheck')
  })

  it('逃げる側の手番の局面が繰り返されても、王手をかけた側が負ける', () => {
    const start = playingSession(sentePosition('gote', '55'))
    const cycle: [string, string][] = [...SENTE_CHECKS.slice(1), SENTE_CHECKS[0]]
    const state = playMoves(start, times(3, cycle))
    expect(resultOf(state).endReason).toBe('perpetualCheck')
    expect(resultOf(state).winner).toBe('gote')
  })

  it('王手をかけ続けた後手の反則負けになる', () => {
    const start = playingSession(
      makePosition({
        rows: [
          '・ ・ ・ ・ ・ ・ ・ ・ v王',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ v飛 ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ^王 ・ ・ ・ ・'
        ],
        turn: 'gote'
      })
    )
    const state = playMoves(
      start,
      times(3, [
        ['65', '55'],
        ['59', '69'],
        ['55', '65'],
        ['69', '59']
      ] as [string, string][])
    )
    expect(state.game.status).toBe('finished')
    expect(resultOf(state).winner).toBe('sente')
    expect(resultOf(state).endReason).toBe('perpetualCheck')
  })
})

const undo: GameSessionAction = { type: 'UNDO' }

describe('待った（UNDO）', () => {
  it('待ったを使ったことは、その後に指しても覚えていて、次の対局では消える', () => {
    const undone = run(move(started(), '77', '76'), undo)
    expect(move(started(), '77', '76').usedUndo).toBe(false)
    expect(move(undone, '77', '76').usedUndo).toBe(true)
    expect(run(undone, { type: 'RESIGN' }).usedUndo).toBe(true)
    expect(run(undone, { type: 'RESET' }, { type: 'START' }).usedUndo).toBe(false)
  })

  it('1 手指して待ったすると、対局開始直後の状態に戻る', () => {
    const state = run(move(started(), '77', '76'), undo)
    expect(state).toEqual({ ...started(), usedUndo: true })
    expect(state.game.position.turn).toBe('sente')
    expect(state.game.kifu).toEqual([])
    expect(state.game.positionHistory).toHaveLength(1)
  })

  it('選択中の駒があれば選択も消える', () => {
    const state = run(move(started(), '77', '76'), select('33'), undo)
    expect(state).toEqual({ ...started(), usedUndo: true })
  })

  it('駒を取った手を戻すと、取った駒が盤に戻り持ち駒から消える', () => {
    const state = run(pendingBishop(), choose(true), undo)
    expect(state).toEqual({ ...afterOpening(), usedUndo: true })
    expect(state.game.position.board[7][1]).toEqual({
      type: 'bishop',
      owner: 'sente',
      promoted: false
    })
    expect(state.game.position.board[1][7]).toEqual({
      type: 'bishop',
      owner: 'gote',
      promoted: false
    })
    expect(state.game.position.hands.sente).toEqual(hand())
  })

  it('不成の手を戻せる', () => {
    expect(run(pendingBishop(), choose(false), undo)).toEqual({ ...afterOpening(), usedUndo: true })
  })

  it('成り駒を取った手を戻すと、成り駒のまま盤に戻る', () => {
    const before = run(pendingBishop(), choose(true))
    const state = run(move(before, '31', '22'), undo)
    expect(state).toEqual({ ...before, usedUndo: true })
    expect(state.game.position.board[1][7]).toEqual({
      type: 'bishop',
      owner: 'sente',
      promoted: true
    })
    expect(state.game.position.hands.gote).toEqual(hand())
  })

  it('強制成りの手を戻すと不成の歩に戻り、notice も消える', () => {
    const start = playingSession(
      makePosition({
        rows: [
          '・ ・ ・ ・ ・ ・ v王 ・ ・',
          '^歩 ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ^王 ・ ・ ・ ・'
        ]
      })
    )
    const forced = move(start, '92', '91')
    expect(forced.notice).not.toBeNull()
    expect(run(forced, undo)).toEqual({ ...start, usedUndo: true })
  })

  it('駒打ちを戻すと持ち駒に戻る', () => {
    const state = run(afterExchange(), selectHand('bishop'), select('55'), undo)
    expect(state).toEqual({ ...afterExchange(), usedUndo: true })
    expect(state.game.position.board[4][4]).toBeNull()
    expect(state.game.position.hands.sente).toEqual(hand({ bishop: 1 }))
  })

  it('王手をかけた手を戻すと inCheck が下りる', () => {
    const state = run(checking(), undo)
    expect(state.game.inCheck).toBe(false)
    expect(state).toEqual({ ...afterExchange(), usedUndo: true })
  })

  it('王手を解除した手を戻すと inCheck が立つ', () => {
    const state = run(move(checking(), '21', '33'), undo)
    expect(state.game.inCheck).toBe(true)
    expect(state).toEqual({ ...checking(), usedUndo: true })
  })

  it('2 回続けて待ったすると 2 手前の状態になる', () => {
    expect(run(afterExchange(), undo, undo)).toEqual({ ...afterOpening(), usedUndo: true })
  })

  it('待ったの後に別の手を指せる', () => {
    const state = move(run(afterOpening(), undo), '83', '84')
    expect(notations(state)).toEqual(['▲７六歩', '△８四歩'])
    expect(state.game.positionHistory).toHaveLength(3)
    expect(state.game.positionHistory.at(-1)).toBe(positionKey(state.game.position))
  })

  it('待ったで取り消した局面は千日手の回数に数えない', () => {
    const almost = playMoves(started(), times(3, ROOK_CYCLE).slice(0, -1))
    const replayed = playMoves(run(almost, undo), [['48', '28']])
    expect(replayed.game.status).toBe('playing')
    const state = playMoves(replayed, [['62', '82']])
    expect(resultOf(state).endReason).toBe('repetition')
    expect(state.game.kifu).toHaveLength(12)
  })

  it('引数の state を書き換えない', () => {
    const state = afterExchange()
    const snapshot = structuredClone(state)
    run(state, undo)
    expect(state).toEqual(snapshot)
  })

  it.each([
    ['対局前', createGameSession],
    ['0 手', started],
    ['成り確認待ち', pendingBishop],
    ['投了後', () => run(afterOpening(), { type: 'RESIGN' })],
    ['詰みで終局後', mated],
    ['千日手で終局後', () => playMoves(started(), times(3, ROOK_CYCLE))]
  ] as const)('%sは何も変えず、canUndo は false', (_label, make) => {
    const state = make()
    expect(run(state, undo)).toBe(state)
    expect(canUndo(state)).toBe(false)
  })

  it('対局中で 1 手以上指していれば canUndo は true', () => {
    expect(canUndo(move(started(), '77', '76'))).toBe(true)
    expect(canUndo(run(afterOpening(), select('27')))).toBe(true)
  })
})

describe('TIMEOUT（時間切れ）', () => {
  const playing = () => gameSessionReducer(createGameSession(), { type: 'START' })

  it('対局中なら、時間を使い切った側の負けで終局する', () => {
    const state = gameSessionReducer(playing(), { type: 'TIMEOUT', loser: 'sente' })
    expect(state.game.status).toBe('finished')
    expect(resultOf(state)).toEqual({ winner: 'gote', endReason: 'timeout' })
  })

  it('成りの確認中でも終局し、確認を閉じる', () => {
    const pending = pendingBishop()
    const state = gameSessionReducer(pending, { type: 'TIMEOUT', loser: 'sente' })
    expect(pending.pendingPromotion).not.toBeNull()
    expect(state.pendingPromotion).toBeNull()
    expect(resultOf(state).winner).toBe('gote')
  })

  it('後手番なら、後手の負けで終局する', () => {
    const state = run(move(playing(), '77', '76'), { type: 'TIMEOUT', loser: 'gote' })
    expect(resultOf(state)).toEqual({ winner: 'sente', endReason: 'timeout' })
  })

  it('手番でない側の時間切れは、何も変えない', () => {
    const state = run(playing(), select('77'))
    expect(gameSessionReducer(state, { type: 'TIMEOUT', loser: 'gote' })).toBe(state)
  })

  it.each(['idle', 'finished'] as const)('対局中でなければ何もしない（%s）', (status) => {
    const base =
      status === 'idle' ? createGameSession() : gameSessionReducer(playing(), { type: 'RESIGN' })
    expect(gameSessionReducer(base, { type: 'TIMEOUT', loser: 'sente' })).toBe(base)
  })
})
