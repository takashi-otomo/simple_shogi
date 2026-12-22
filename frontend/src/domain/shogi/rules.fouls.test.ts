import { describe, expect, it } from 'vitest'
import { makePosition, parseBoard, sq, squaresToCodes } from '../../test/fixtures'
import {
  createGameSession,
  gameSessionReducer,
  type GameSession,
  type GameSessionAction
} from '../../application/gameSession'
import { playingSession, resultOf } from '../../test/sessions'
import { getPseudoMoveTargets } from './movement'
import { mustPromote } from './promotion'
import {
  applyBoardMove,
  applyDrop,
  getLegalDropTargets,
  getLegalMoveTargets,
  isCheckmate,
  isInCheck
} from './rules'
import type { HandPieceType, PieceType, Player, Position, Square } from './types'

/*
 * 局面はすべて「指す側が下」の向き（先手視点の符号）で書き、後手のテストでは
 * 盤を 180 度回転して持ち主を入れ替える。駒の動きは左右対称なので、同じ期待値が使える。
 */

const PLAYERS: Player[] = ['sente', 'gote']
const NAMES: Record<Player, string> = { sente: '先手', gote: '後手' }
const FILES = [9, 8, 7, 6, 5, 4, 3, 2, 1]

const ALL_SQUARES: Square[] = Array.from({ length: 81 }, (_, i) => ({
  row: Math.floor(i / 9),
  col: i % 9
}))

const other = (p: Player): Player => (p === 'sente' ? 'gote' : 'sente')

/** 自分視点の符号を、実際の盤のマスにする */
function at(player: Player, code: string): Square {
  const s = sq(code)
  return player === 'sente' ? s : { row: 8 - s.row, col: 8 - s.col }
}

/** 自分視点の符号の一覧を、実際の盤の符号の昇順一覧にする */
function codesFor(player: Player, codes: string[]): string[] {
  return squaresToCodes(codes.map((c) => at(player, c)))
}

/** [自分視点の符号, 自分の駒か, 駒種, 成りか] */
type Placement = [code: string, mine: boolean, type: PieceType, promoted?: boolean]

type HandSpec = Partial<Record<HandPieceType, number>>

/** player が指す番の局面を作る */
function build(
  player: Player,
  placements: Placement[],
  myHand: HandSpec = {},
  yourHand: HandSpec = {}
): Position {
  const board = parseBoard(Array<string>(9).fill('・ ・ ・ ・ ・ ・ ・ ・ ・'))
  for (const [code, mine, type, promoted = false] of placements) {
    const { row, col } = at(player, code)
    board[row][col] = { type, owner: mine ? player : other(player), promoted }
  }
  const position = makePosition({
    rows: Array<string>(9).fill('・ ・ ・ ・ ・ ・ ・ ・ ・'),
    turn: player,
    senteHand: player === 'sente' ? myHand : yourHand,
    goteHand: player === 'gote' ? myHand : yourHand
  })
  return { ...position, board }
}

const KINGS: Placement[] = [
  ['59', true, 'king'],
  ['51', false, 'king']
]

const playing = playingSession

const run = (state: GameSession, ...actions: GameSessionAction[]): GameSession =>
  actions.reduce(gameSessionReducer, state)

const press = (square: Square): GameSessionAction => ({ type: 'SELECT_SQUARE', square })
const pick = (pieceType: HandPieceType): GameSessionAction => ({ type: 'SELECT_HAND', pieceType })

const tryMove = (state: GameSession, from: Square, to: Square): GameSession =>
  run(state, press(from), press(to))

const tryDrop = (state: GameSession, type: HandPieceType, to: Square): GameSession =>
  run(state, pick(type), press(to))

/** 局面も棋譜も進んでいないこと */
function expectNotPlayed(after: GameSession, before: GameSession) {
  expect(after.game.position).toEqual(before.game.position)
  expect(after.game.kifu).toEqual(before.game.kifu)
  expect(after.pendingPromotion).toBeNull()
}

const dropCodes = (position: Position, type: HandPieceType) =>
  squaresToCodes(getLegalDropTargets(position, type))

const moveCodes = (position: Position, from: Square) =>
  squaresToCodes(getLegalMoveTargets(position, from))

describe.each(PLAYERS)('反則: 二歩（%s）', (player) => {
  it.each(FILES)(`${NAMES[player]}は自分の歩がある %i 筋に歩を打てない`, (file) => {
    const position = build(player, [...KINGS, [`${file}7`, true, 'pawn']], { pawn: 1, lance: 1 })
    const pawnTargets = dropCodes(position, 'pawn')
    const fileCode = at(player, `${file}7`).col

    expect(getLegalDropTargets(position, 'pawn').filter((s) => s.col === fileCode)).toEqual([])
    // 他の 8 筋には打てる
    expect(new Set(getLegalDropTargets(position, 'pawn').map((s) => s.col)).size).toBe(8)
    expect(pawnTargets.length).toBeGreaterThan(0)
    // 香はその筋にも打てる
    expect(dropCodes(position, 'lance')).toContain(codesFor(player, [`${file}6`])[0])

    const state = playing(position)
    expectNotPlayed(tryDrop(state, 'pawn', at(player, `${file}4`)), state)
  })

  it.each(FILES)('%i 筋の「と」は二歩に数えない', (file) => {
    const position = build(player, [...KINGS, [`${file}3`, true, 'pawn', true]], { pawn: 1 })
    expect(dropCodes(position, 'pawn')).toContain(codesFor(player, [`${file}6`])[0])
  })

  it.each(FILES)('%i 筋の相手の歩は二歩に数えない', (file) => {
    const position = build(player, [...KINGS, [`${file}3`, false, 'pawn']], { pawn: 1 })
    expect(dropCodes(position, 'pawn')).toContain(codesFor(player, [`${file}6`])[0])
  })

  it.each(FILES)('%i 筋の歩が取られていなくなれば、その筋に打てる', (file) => {
    const goldFile = file === 1 ? 2 : file - 1
    const before = build(
      player,
      [...KINGS, [`${file}7`, true, 'pawn'], [`${goldFile}7`, false, 'gold']],
      { pawn: 1 }
    )
    const target = codesFor(player, [`${file}5`])[0]
    expect(dropCodes(before, 'pawn')).not.toContain(target)

    const opponentTurn: Position = { ...before, turn: other(player) }
    const captured = applyBoardMove(
      opponentTurn,
      at(player, `${goldFile}7`),
      at(player, `${file}7`),
      false
    ).position
    expect(captured.turn).toBe(player)
    expect(dropCodes(captured, 'pawn')).toContain(target)
  })
})

describe.each(PLAYERS)('反則: 打ち歩詰め（%s）', (player) => {
  /*
   * 相手の王 １一、相手の香 ２一、自分の金 １三。１二歩打は詰み
   * （１二の歩は金が支え、２二にも金が利く）。
   */
  const corner = (
    opts: { lance21?: boolean; support?: Placement; extra?: Placement[] } = {}
  ): Position => {
    const { lance21 = true, support = ['13', true, 'gold'] as Placement, extra = [] } = opts
    const lance: Placement[] = lance21 ? [['21', false, 'lance']] : []
    return build(
      player,
      [['59', true, 'king'], ['11', false, 'king'], ...lance, support, ...extra],
      { pawn: 1, gold: 1, silver: 1, lance: 1, rook: 1 }
    )
  }
  const mateSquare = at(player, '12')
  const mateCode = codesFor(player, ['12'])[0]

  it('詰みになる歩打ちは打てず、指そうとしても局面は変わらない', () => {
    const position = corner()
    expect(dropCodes(position, 'pawn')).not.toContain(mateCode)
    // 前提: もし打てたら詰んでいる
    expect(isCheckmate(applyDrop(position, 'pawn', mateSquare).position)).toBe(true)

    const state = playing(position)
    expectNotPlayed(tryDrop(state, 'pawn', mateSquare), state)
  })

  it.each<[string, Position]>([
    ['王が逃げられる', corner({ lance21: false })],
    ['王が歩を取れる', corner({ support: ['14', true, 'knight'] })],
    ['王以外の駒が歩を取れる', corner({ extra: [['22', false, 'gold']] })]
  ])('%sなら同じ歩打ちができる', (_name, position) => {
    expect(dropCodes(position, 'pawn')).toContain(mateCode)

    const state = tryDrop(playing(position), 'pawn', mateSquare)
    expect(state.game.kifu).toHaveLength(1)
    expect(state.game.inCheck).toBe(true)
    expect(state.game.status).toBe('playing')
  })

  it('歩を取れる駒がピンされていて取れないなら打ち歩詰め', () => {
    const position = corner({
      extra: [
        ['22', false, 'gold'],
        ['55', true, 'bishop']
      ]
    })
    expect(dropCodes(position, 'pawn')).not.toContain(mateCode)
  })

  it.each<HandPieceType>(['gold', 'silver', 'lance', 'rook'])(
    '歩以外の駒（%s）を打って詰ますのは反則ではない',
    (type) => {
      const state = tryDrop(playing(corner()), type, mateSquare)
      expect(state.game.status).toBe('finished')
      expect(resultOf(state).endReason).toBe('checkmate')
      expect(resultOf(state).winner).toBe(player)
    }
  )

  it('盤上の歩を突いて詰ますのは反則ではない', () => {
    const position = build(player, [
      ['59', true, 'king'],
      ['11', false, 'king'],
      ['21', false, 'lance'],
      ['23', true, 'gold'],
      ['13', true, 'pawn']
    ])
    const state = run(tryMove(playing(position), at(player, '13'), mateSquare), {
      type: 'CHOOSE_PROMOTION',
      promote: false
    })
    expect(state.game.kifu).toHaveLength(1)
    expect(state.game.status).toBe('finished')
    expect(resultOf(state).endReason).toBe('checkmate')
    expect(resultOf(state).winner).toBe(player)
  })
})

describe.each(PLAYERS)('反則: 行き所のない駒（%s）', (player) => {
  it.each<[string, HandPieceType, number[]]>([
    ['歩', 'pawn', [1]],
    ['香', 'lance', [1]],
    ['桂', 'knight', [1, 2]]
  ])('%sは行き所のない段に打てない', (_name, type, ranks) => {
    const position = build(player, KINGS, { [type]: 1 })
    const state = playing(position)
    const targets = dropCodes(position, type)

    for (let rank = 1; rank <= 9; rank++) {
      for (const file of FILES) {
        const code = `${file}${rank}`
        const square = at(player, code)
        if (position.board[square.row][square.col]) continue
        const real = codesFor(player, [code])[0]
        if (ranks.includes(rank)) {
          expect(targets).not.toContain(real)
          expectNotPlayed(tryDrop(state, type, square), state)
        } else {
          expect(targets).toContain(real)
        }
      }
    }
  })

  it.each<[string, 'pawn' | 'lance' | 'knight', string, string]>([
    ['歩が最奥段へ', 'pawn', '92', '91'],
    ['香が最奥段へ（隣の段から）', 'lance', '92', '91'],
    ['香が最奥段へ（遠くから）', 'lance', '97', '91'],
    ['桂が最奥段へ', 'knight', '93', '81'],
    ['桂が奥から 2 段目へ', 'knight', '94', '82']
  ])('%s動くと強制的に成る', (_name, type, from, to) => {
    const position = build(player, [...KINGS, [from, true, type]])
    const piece = position.board[at(player, from).row][at(player, from).col]!
    expect(mustPromote(piece, at(player, to))).toBe(true)

    const state = tryMove(playing(position), at(player, from), at(player, to))
    expect(state.pendingPromotion).toBeNull()
    expect(state.game.position.board[at(player, to).row][at(player, to).col]).toEqual({
      type,
      owner: player,
      promoted: true
    })
    expect(state.game.kifu[0].forcedPromotion).toBe(true)
    expect(state.notice).toMatchObject({
      kind: 'forcedPromotion',
      owner: player,
      pieceType: type
    })
  })

  it.each<[string, PieceType, string, string]>([
    ['歩が三段目へ', 'pawn', '94', '93'],
    ['香が三段目へ', 'lance', '95', '93'],
    ['香が二段目へ', 'lance', '95', '92'],
    ['桂が三段目へ', 'knight', '95', '83']
  ])('%sの移動は強制ではなく、成りの選択になる', (_name, type, from, to) => {
    const position = build(player, [...KINGS, [from, true, type]])
    const piece = position.board[at(player, from).row][at(player, from).col]!
    expect(mustPromote(piece, at(player, to))).toBe(false)

    const state = tryMove(playing(position), at(player, from), at(player, to))
    expect(state.pendingPromotion).toEqual({ from: at(player, from), to: at(player, to) })
    expect(state.notice).toBeNull()
    expect(state.game.kifu).toEqual([])
  })
})

describe.each(PLAYERS)('反則: 王手放置（%s）', (player) => {
  const mine: Placement[] = [
    ['59', true, 'king'],
    ['49', true, 'gold'],
    ['28', true, 'rook'],
    ['88', true, 'bishop'],
    ['69', true, 'gold'],
    ['39', true, 'silver'],
    ['89', true, 'knight'],
    ['97', true, 'pawn']
  ]
  const hand: HandSpec = { gold: 1, silver: 1, knight: 1, lance: 1, pawn: 1 }

  it.each<[string, Placement[]]>([
    ['飛の王手', [['51', false, 'rook']]],
    ['香の王手', [['53', false, 'lance']]],
    ['角の王手', [['15', false, 'bishop']]],
    ['馬の王手', [['95', false, 'bishop', true]]],
    ['龍の王手', [['57', false, 'rook', true]]],
    ['桂の王手', [['47', false, 'knight']]],
    ['隣接する金の王手', [['58', false, 'gold']]],
    [
      '両王手',
      [
        ['51', false, 'rook'],
        ['15', false, 'bishop']
      ]
    ]
  ])('%s: 合法手はすべて王手を解除し、それ以外は指せない', (_name, attackers) => {
    const position = build(player, [['91', false, 'king'], ...mine, ...attackers], hand)
    expect(isInCheck(position.board, player)).toBe(true)
    const state = playing(position)
    let legalCount = 0

    for (const from of ALL_SQUARES) {
      if (position.board[from.row][from.col]?.owner !== player) continue
      const legal = getLegalMoveTargets(position, from)
      const legalSet = new Set(squaresToCodes(legal))
      for (const to of getPseudoMoveTargets(position.board, from)) {
        const next = applyBoardMove(position, from, to, false).position
        const stillInCheck = isInCheck(next.board, player)
        // 合法手 ⇔ 指した後に王手されていない
        expect(legalSet.has(squaresToCodes([to])[0])).toBe(!stillInCheck)
        if (stillInCheck) expectNotPlayed(tryMove(state, from, to), state)
        else legalCount++
      }
    }

    for (const type of Object.keys(hand) as HandPieceType[]) {
      const legal = new Set(dropCodes(position, type))
      for (const to of ALL_SQUARES) {
        if (position.board[to.row][to.col]) continue
        if (legal.has(squaresToCodes([to])[0])) {
          expect(isInCheck(applyDrop(position, type, to).position.board, player)).toBe(false)
          legalCount++
        } else {
          expectNotPlayed(tryDrop(state, type, to), state)
        }
      }
    }

    expect(legalCount).toBeGreaterThan(0)
  })
})

describe.each(PLAYERS)('反則: 自殺手（%s）', (player) => {
  const king: Placement = ['55', true, 'king']
  const enemyKing: Placement = ['91', false, 'king']
  const target = at(player, '44')

  it('前提: 相手の駒の利きがなければ王は ４四へ動ける', () => {
    const position = build(player, [king, enemyKing])
    expect(moveCodes(position, at(player, '55'))).toContain(codesFor(player, ['44'])[0])
  })

  it.each<[string, Placement[]]>([
    ['歩', [enemyKing, ['43', false, 'pawn']]],
    ['香', [enemyKing, ['41', false, 'lance']]],
    ['桂', [enemyKing, ['52', false, 'knight']]],
    ['銀', [enemyKing, ['43', false, 'silver']]],
    ['金', [enemyKing, ['43', false, 'gold']]],
    ['角', [enemyKing, ['26', false, 'bishop']]],
    ['飛', [enemyKing, ['41', false, 'rook']]],
    ['と', [enemyKing, ['43', false, 'pawn', true]]],
    ['成香', [enemyKing, ['43', false, 'lance', true]]],
    ['成桂', [enemyKing, ['43', false, 'knight', true]]],
    ['成銀', [enemyKing, ['43', false, 'silver', true]]],
    ['馬', [enemyKing, ['43', false, 'bishop', true]]],
    ['龍', [enemyKing, ['33', false, 'rook', true]]],
    ['王', [['43', false, 'king']]]
  ])('相手の%sの利きがあるマスへ王は動けない', (_name, enemies) => {
    const position = build(player, [king, ...enemies])
    expect(isInCheck(position.board, player)).toBe(false)
    expect(moveCodes(position, at(player, '55'))).not.toContain(codesFor(player, ['44'])[0])

    const state = playing(position)
    expectNotPlayed(tryMove(state, at(player, '55'), target), state)
  })

  it.each<[string, Placement, Placement, string[]]>([
    ['香', ['51', false, 'lance'], ['57', true, 'gold'], ['56', '58']],
    ['角', ['15', false, 'bishop'], ['37', true, 'gold'], ['26']],
    ['飛', ['19', false, 'rook'], ['39', true, 'gold'], ['29', '49']],
    ['馬', ['95', false, 'bishop', true], ['77', true, 'silver'], ['68', '86']],
    ['龍', ['51', false, 'rook', true], ['57', true, 'silver'], ['56']]
  ])('%sでピンされた駒はピンの線から外れられない', (_name, pinner, pinned, expected) => {
    const [from] = pinned
    const position = build(player, [['59', true, 'king'], enemyKing, pinner, pinned])
    expect(moveCodes(position, at(player, from))).toEqual(codesFor(player, expected))

    // 前提: ピンする駒がなければ線の外にも動ける
    const free = build(player, [['59', true, 'king'], enemyKing, pinned])
    const freeTargets = getLegalMoveTargets(free, at(player, from))
    expect(freeTargets.length).toBeGreaterThan(expected.length)

    const state = playing(position)
    const allowed = codesFor(player, expected)
    for (const to of freeTargets) {
      if (allowed.includes(squaresToCodes([to])[0])) continue
      expectNotPlayed(tryMove(state, at(player, from), to), state)
    }
  })
})

const GOLD_TARGETS = ['54', '44', '64', '45', '65', '56']
const BISHOP_TARGETS = [
  ...['44', '33', '22', '11'],
  ...['64', '73', '82', '91'],
  ...['46', '37', '28', '19'],
  ...['66', '77', '88', '99']
]
const ROOK_TARGETS = [
  ...['54', '53', '52', '51'],
  ...['56', '57', '58', '59'],
  ...['45', '35', '25', '15'],
  ...['65', '75', '85', '95']
]

/** ５五に置いた駒が動けるマス */
const MOVEMENTS: [string, PieceType, boolean, string[]][] = [
  ['歩', 'pawn', false, ['54']],
  ['香', 'lance', false, ['54', '53', '52', '51']],
  ['桂', 'knight', false, ['43', '63']],
  ['銀', 'silver', false, ['54', '44', '64', '46', '66']],
  ['金', 'gold', false, GOLD_TARGETS],
  ['角', 'bishop', false, BISHOP_TARGETS],
  ['飛', 'rook', false, ROOK_TARGETS],
  ['王', 'king', false, [...GOLD_TARGETS, '46', '66']],
  ['と', 'pawn', true, GOLD_TARGETS],
  ['成香', 'lance', true, GOLD_TARGETS],
  ['成桂', 'knight', true, GOLD_TARGETS],
  ['成銀', 'silver', true, GOLD_TARGETS],
  ['馬', 'bishop', true, [...BISHOP_TARGETS, '54', '56', '45', '65']],
  ['龍', 'rook', true, [...ROOK_TARGETS, '44', '64', '46', '66']]
]

describe.each(PLAYERS)('反則: 駒の動き（%s）', (player) => {
  const from = at(player, '55')
  /** 調べる駒の利きと重ならない位置に両者の王を置く */
  const alone = (type: PieceType, promoted: boolean, extra: Placement[] = []) =>
    build(player, [
      ...(type === 'king' ? [] : ([['96', true, 'king']] as Placement[])),
      ['14', false, 'king'],
      ['55', true, type, promoted],
      ...extra
    ])

  it.each(MOVEMENTS)('%sは決められたマスにだけ動ける', (_name, type, promoted, expected) => {
    const position = alone(type, promoted)
    expect(moveCodes(position, from)).toEqual(codesFor(player, expected))

    const state = playing(position)
    const allowed = new Set(codesFor(player, expected))
    for (const to of ALL_SQUARES) {
      if (allowed.has(squaresToCodes([to])[0])) continue
      expectNotPlayed(tryMove(state, from, to), state)
    }
  })

  it.each(MOVEMENTS)('%sは自分の駒があるマスへ動けない', (_name, type, promoted, expected) => {
    const blockers: Placement[] = expected.map((code) => [code, true, 'gold'])
    const position = alone(type, promoted, blockers)
    expect(moveCodes(position, from)).toEqual([])

    const state = playing(position)
    for (const code of expected) expectNotPlayed(tryMove(state, from, at(player, code)), state)
  })

  /** [名前, 駒種, 成り, 間に置くマス, その先にあって届かなくなるマス] */
  it.each<[string, PieceType, boolean, string, string[]]>([
    ['香（前）', 'lance', false, '53', ['52', '51']],
    ['飛（前）', 'rook', false, '53', ['52', '51']],
    ['飛（後ろ）', 'rook', false, '57', ['58', '59']],
    ['飛（右）', 'rook', false, '35', ['25', '15']],
    ['飛（左）', 'rook', false, '75', ['85', '95']],
    ['角（右前）', 'bishop', false, '33', ['22', '11']],
    ['角（左前）', 'bishop', false, '73', ['82', '91']],
    ['角（右後ろ）', 'bishop', false, '37', ['28', '19']],
    ['角（左後ろ）', 'bishop', false, '77', ['88', '99']],
    ['龍', 'rook', true, '53', ['52', '51']],
    ['馬', 'bishop', true, '33', ['22', '11']]
  ])('飛び駒は駒を飛び越えられない: %s', (_name, type, promoted, blocker, beyond) => {
    for (const mine of [true, false]) {
      const position = alone(type, promoted, [[blocker, mine, 'gold']])
      const targets = moveCodes(position, from)
      const blockerCode = codesFor(player, [blocker])[0]
      // 相手の駒は取れる。自分の駒のマスへは行けない
      expect(targets.includes(blockerCode)).toBe(!mine)

      const state = playing(position)
      for (const code of beyond) {
        expect(targets).not.toContain(codesFor(player, [code])[0])
        expectNotPlayed(tryMove(state, from, at(player, code)), state)
      }
    }
  })
})

describe('反則: 二手指し・相手の駒を動かす', () => {
  const started = (): GameSession => run(createGameSession(), { type: 'START' })

  it.each<[Player, () => GameSession, string, string]>([
    ['sente', started, '33', '34'],
    ['gote', () => tryMove(started(), sq('77'), sq('76')), '27', '26']
  ])('%s の番では相手の駒を選べず、動かせない', (_player, make, from, to) => {
    const state = make()
    const selected = run(state, press(sq(from)))
    expect(selected.selection).toBeNull()
    expect(selected.legalTargets).toEqual([])
    expectNotPlayed(run(selected, press(sq(to))), state)
  })

  it('指すたびに手番が交代し、同じ側が続けて指せない', () => {
    let state = started()
    const moves: [string, string, string][] = [
      ['77', '76', '75'],
      ['33', '34', '35'],
      ['27', '26', '25'],
      ['83', '84', '85']
    ]
    moves.forEach(([from, to, again], i) => {
      state = tryMove(state, sq(from), sq(to))
      expect(state.game.kifu).toHaveLength(i + 1)
      expect(state.game.position.turn).toBe(i % 2 === 0 ? 'gote' : 'sente')
      expectNotPlayed(tryMove(state, sq(to), sq(again)), state)
    })
  })

  describe.each(PLAYERS)('相手の持ち駒（%s の番）', (player) => {
    it('相手だけが持っている駒は SELECT_HAND できず、打てない', () => {
      const state = playing(build(player, KINGS, { pawn: 1 }, { gold: 1, rook: 1 }))
      for (const type of ['gold', 'rook'] as const) {
        const selected = run(state, pick(type))
        expect(selected.selection).toBeNull()
        expect(selected.legalTargets).toEqual([])
        expectNotPlayed(run(selected, press(at(player, '55'))), state)
      }
    })

    it('打った後は手番が交代し、続けて打てない', () => {
      const state = tryDrop(playing(build(player, KINGS, { gold: 2 })), 'gold', at(player, '55'))
      expect(state.game.position.turn).toBe(other(player))
      expectNotPlayed(tryDrop(state, 'gold', at(player, '45')), state)
    })
  })
})

/** 盤の四隅と四辺の中央。180 度回転しても同じ集合なので、後手も盤の同じ 8 マスを調べる */
const EDGE_SQUARES = ['11', '91', '19', '99', '51', '59', '15', '95']

const ALL_PIECES = MOVEMENTS.map(([name, type, promoted]) => ({ name, type, promoted }))

/** すべて盤内で、重複がないこと */
function expectInsideAndUnique(squares: readonly Square[]) {
  for (const { row, col } of squares) {
    expect(Number.isInteger(row) && row >= 0 && row <= 8, `row=${row}`).toBe(true)
    expect(Number.isInteger(col) && col >= 0 && col <= 8, `col=${col}`).toBe(true)
  }
  expect(new Set(squares.map((s) => `${s.row},${s.col}`)).size).toBe(squares.length)
}

describe.each(PLAYERS)('盤の外に出ない: 駒の移動（%s）', (player) => {
  describe.each(ALL_PIECES)('$name', ({ type, promoted }) => {
    it.each(EDGE_SQUARES)('%s に置いても移動先は盤内で重複がない', (code) => {
      // 調べる駒と同じマスに王を置かないようにする
      const kingCode = (candidates: string[]) => candidates.find((c) => c !== code)!
      const placements: Placement[] = [
        ...(type === 'king' ? [] : ([[kingCode(['58', '48']), true, 'king']] as Placement[])),
        [kingCode(['52', '42']), false, 'king'],
        [code, true, type, promoted]
      ]
      const position = build(player, placements)
      const square = at(player, code)

      expectInsideAndUnique(getPseudoMoveTargets(position.board, square))
      expectInsideAndUnique(getLegalMoveTargets(position, square))
    })
  })

  it.each<[string, string[]]>([
    ['95', ['83']],
    ['15', ['23']],
    ['99', ['87']],
    ['19', ['27']],
    ['59', ['47', '67']]
  ])('桂は %s から盤の内側にだけ跳ねる', (code, expected) => {
    const position = build(player, [
      ['58', true, 'king'],
      ['52', false, 'king'],
      [code, true, 'knight']
    ])
    const from = at(player, code)
    const want = codesFor(player, expected)
    expect(squaresToCodes(getPseudoMoveTargets(position.board, from))).toEqual(want)
    expect(moveCodes(position, from)).toEqual(want)
  })
})

describe.each(PLAYERS)('盤の外に出ない: 駒打ち（%s）', (player) => {
  const types: HandPieceType[] = ['rook', 'bishop', 'gold', 'silver', 'knight', 'lance', 'pawn']

  it.each(types)('%s の打ち先はすべて盤内の空きマス', (type) => {
    const position = build(
      player,
      [
        ...KINGS,
        ['11', false, 'lance'],
        ['99', true, 'lance'],
        ['15', true, 'gold'],
        ['95', false, 'gold']
      ],
      { [type]: 1 }
    )
    const targets = getLegalDropTargets(position, type)
    expect(targets.length).toBeGreaterThan(0)
    expectInsideAndUnique(targets)
    for (const { row, col } of targets) expect(position.board[row][col]).toBeNull()
  })
})
