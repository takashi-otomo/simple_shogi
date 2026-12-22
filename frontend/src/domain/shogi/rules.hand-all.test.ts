import { describe, expect, it } from 'vitest'
import { hand, parseBoard, sq, squaresToCodes } from '../../test/fixtures'
import {
  applyBoardMove,
  applyDrop,
  getLegalDropTargets,
  getLegalMoveTargets,
  isCheckmate,
  isInCheck
} from './rules'
import type { Hand, HandPieceType, PieceType, Player, Position, Square } from './types'

/** すべての持ち駒になる駒種 */
const TYPES: HandPieceType[] = ['pawn', 'lance', 'knight', 'silver', 'gold', 'bishop', 'rook']

const NAMES: Record<HandPieceType, string> = {
  pawn: '歩',
  lance: '香',
  knight: '桂',
  silver: '銀',
  gold: '金',
  bishop: '角',
  rook: '飛'
}

const PLAYERS: { player: Player; label: string }[] = [
  { player: 'sente', label: '先手' },
  { player: 'gote', label: '後手' }
]

const ONE_EACH: Partial<Hand> = {
  pawn: 1,
  lance: 1,
  knight: 1,
  silver: 1,
  gold: 1,
  bishop: 1,
  rook: 1
}

const MANY: Partial<Hand> = {
  pawn: 3,
  lance: 2,
  knight: 2,
  silver: 2,
  gold: 2,
  bishop: 1,
  rook: 1
}

const ALL_SQUARES: Square[] = Array.from({ length: 81 }, (_, i) => ({
  row: Math.floor(i / 9),
  col: i % 9
}))

const other = (player: Player): Player => (player === 'sente' ? 'gote' : 'sente')

/** 先手視点のマスを、player 視点のマスに直す（後手は盤を 180 度回転する） */
function view(player: Player, notation: string): Square {
  const { row, col } = sq(notation)
  return player === 'sente' ? { row, col } : { row: 8 - row, col: 8 - col }
}

const viewCodes = (player: Player, notations: string[]): string[] =>
  squaresToCodes(notations.map((n) => view(player, n)))

/** [先手視点のマス, 手番側の駒か相手の駒か, 駒種, 成り] */
type Placement = [square: string, side: 'own' | 'opp', type: PieceType, promoted?: boolean]

/** player が手番の局面を、先手視点の配置から組み立てる */
function setup(
  player: Player,
  placements: Placement[],
  ownHand: Partial<Hand> = ONE_EACH,
  oppHand: Partial<Hand> = {}
): Position {
  const board = parseBoard(Array<string>(9).fill('・ ・ ・ ・ ・ ・ ・ ・ ・'))
  for (const [square, side, type, promoted = false] of placements) {
    const { row, col } = view(player, square)
    board[row][col] = { type, owner: side === 'own' ? player : other(player), promoted }
  }
  const hands = { sente: hand(), gote: hand() }
  hands[player] = hand(ownHand)
  hands[other(player)] = hand(oppHand)
  return { board, hands, turn: player }
}

const targets = (position: Position, type: HandPieceType): string[] =>
  squaresToCodes(getLegalDropTargets(position, type))

/** 手番側から見た段（1 = 敵陣の最奥） */
const rankFor = (player: Player, s: Square): number => (player === 'sente' ? s.row + 1 : 9 - s.row)

/** 行き所のない駒になる段数 */
const FORBIDDEN_RANKS: Record<HandPieceType, number> = {
  pawn: 1,
  lance: 1,
  knight: 2,
  silver: 0,
  gold: 0,
  bishop: 0,
  rook: 0
}

const KINGS: Placement[] = [
  ['５九', 'own', 'king'],
  ['５一', 'opp', 'king']
]

describe.each(PLAYERS)('全駒種を持っているときの駒打ち（$label）', ({ player }) => {
  const position = setup(player, KINGS)

  // 81 マスから両王を除いた 79 マス。禁止段の空きは一段目 8 マス、二段目 9 マス
  it.each<[string, HandPieceType, number]>([
    ['歩', 'pawn', 71],
    ['香', 'lance', 71],
    ['桂', 'knight', 62],
    ['銀', 'silver', 79],
    ['金', 'gold', 79],
    ['角', 'bishop', 79],
    ['飛', 'rook', 79]
  ])('%sは打てるマスが過不足なく返る（%s: %i マス）', (_name, type, count) => {
    const expected = ALL_SQUARES.filter(
      (s) => !position.board[s.row][s.col] && rankFor(player, s) > FORBIDDEN_RANKS[type]
    )
    const actual = getLegalDropTargets(position, type)

    expect(actual).toHaveLength(count)
    expect(squaresToCodes(actual)).toEqual(squaresToCodes(expected))
    expect(actual.filter((s) => rankFor(player, s) <= FORBIDDEN_RANKS[type])).toEqual([])
    expect(actual.filter((s) => position.board[s.row][s.col])).toEqual([])
  })

  it('相手の王の頭への歩打ちは、王が取れるので打ち歩詰めではない', () => {
    expect(targets(position, 'pawn')).toContain(viewCodes(player, ['５二'])[0])

    const next = applyDrop(position, 'pawn', view(player, '５二')).position
    expect(isInCheck(next.board, next.turn)).toBe(true)
    expect(getLegalMoveTargets(next, view(player, '５一'))).toContainEqual(view(player, '５二'))
    expect(isCheckmate(next)).toBe(false)
  })
})

describe.each(PLAYERS)('持っていない駒は打てない（$label）', ({ player }) => {
  it.each(TYPES)('%s: 枚数 0 なら、他の駒種をすべて持っていても []', (type) => {
    const position = setup(player, KINGS, { ...ONE_EACH, [type]: 0 })
    expect(getLegalDropTargets(position, type)).toEqual([])
  })

  it.each(TYPES)('%s: 相手だけが持っている駒種は []', (type) => {
    const position = setup(player, KINGS, {}, ONE_EACH)
    expect(getLegalDropTargets(position, type)).toEqual([])
  })
})

describe.each(PLAYERS)('全駒種の applyDrop（$label）', ({ player }) => {
  describe.each(TYPES)('%s', (type) => {
    it.each([1, 2])('%i 枚持って打つと 1 枚減り、成っていない駒が置かれる', (count) => {
      const position = setup(player, KINGS, { ...ONE_EACH, [type]: count })
      const before = structuredClone(position)
      const to = view(player, '５五')
      const { position: next, move } = applyDrop(position, type, to)

      expect(next.hands[player]).toEqual({ ...before.hands[player], [type]: count - 1 })
      expect(next.hands[other(player)]).toEqual(before.hands[other(player)])
      expect(next.board[to.row][to.col]).toEqual({ type, owner: player, promoted: false })
      expect(next.board.flat().filter(Boolean)).toHaveLength(3)
      expect(next.turn).toBe(other(player))
      expect(move).toEqual({ kind: 'drop', player, pieceType: type, to })
      expect(position).toEqual(before)
    })
  })

  it('成れる段（敵陣）に打っても成らない', () => {
    for (const type of TYPES) {
      const to = view(player, '１三')
      const { position: next } = applyDrop(setup(player, KINGS), type, to)
      expect(next.board[to.row][to.col]?.promoted, NAMES[type]).toBe(false)
    }
  })
})

describe.each(PLAYERS)('駒を取ると成る前の駒種で持ち駒になる（$labelが取る）', ({ player }) => {
  it.each<[string, HandPieceType, boolean]>([
    ['と', 'pawn', true],
    ['成香', 'lance', true],
    ['成桂', 'knight', true],
    ['成銀', 'silver', true],
    ['馬', 'bishop', true],
    ['龍', 'rook', true],
    ['金', 'gold', false],
    ['銀', 'silver', false],
    ['角', 'bishop', false],
    ['飛', 'rook', false]
  ])('%sを取る', (_name, type, promoted) => {
    const position = setup(
      player,
      [...KINGS, ['２八', 'own', 'rook'], ['２三', 'opp', type, promoted]],
      ONE_EACH,
      MANY
    )
    const before = structuredClone(position)
    const to = view(player, '２三')
    expect(getLegalMoveTargets(position, view(player, '２八'))).toContainEqual(to)

    const { position: next, move } = applyBoardMove(position, view(player, '２八'), to, false)

    expect(next.hands[player]).toEqual({ ...before.hands[player], [type]: 2 })
    expect(next.hands[other(player)]).toEqual(before.hands[other(player)])
    expect(next.board[to.row][to.col]).toEqual({ type: 'rook', owner: player, promoted: false })
    expect(move.captured).toEqual({ type, owner: other(player), promoted })
    expect(position).toEqual(before)
  })
})

interface CheckCase {
  name: string
  placements: Placement[]
  /** 王手の筋の間にある空きマス（先手視点） */
  between: string[]
  /** 駒種ごとの制限で、between から除かれるマス */
  excluded?: Partial<Record<HandPieceType, string[]>>
}

const CHECK_CASES: CheckCase[] = [
  {
    name: '飛の縦の王手',
    placements: [
      ['５九', 'own', 'king'],
      ['５一', 'opp', 'rook'],
      ['１一', 'opp', 'king']
    ],
    between: ['５二', '５三', '５四', '５五', '５六', '５七', '５八'],
    excluded: { knight: ['５二'] }
  },
  {
    name: '一段目の飛の横の王手（歩・香・桂は合駒できない）',
    placements: [
      ['５一', 'own', 'king'],
      ['１一', 'opp', 'rook'],
      ['９九', 'opp', 'king']
    ],
    between: ['４一', '３一', '２一'],
    excluded: {
      pawn: ['４一', '３一', '２一'],
      lance: ['４一', '３一', '２一'],
      knight: ['４一', '３一', '２一']
    }
  },
  {
    name: '二段目の飛の横の王手（桂は合駒できない）',
    placements: [
      ['５二', 'own', 'king'],
      ['１二', 'opp', 'rook'],
      ['９九', 'opp', 'king']
    ],
    between: ['４二', '３二', '２二'],
    excluded: { knight: ['４二', '３二', '２二'] }
  },
  {
    name: '角の斜めの王手',
    placements: [
      ['９九', 'own', 'king'],
      ['１一', 'opp', 'bishop'],
      ['５一', 'opp', 'king']
    ],
    between: ['２二', '３三', '４四', '５五', '６六', '７七', '８八'],
    excluded: { knight: ['２二'] }
  },
  {
    name: '角の斜めの王手と二歩（３筋と７筋に自分の歩）',
    placements: [
      ['９九', 'own', 'king'],
      ['１一', 'opp', 'bishop'],
      ['５一', 'opp', 'king'],
      ['３六', 'own', 'pawn'],
      ['７四', 'own', 'pawn']
    ],
    between: ['２二', '３三', '４四', '５五', '６六', '７七', '８八'],
    excluded: { pawn: ['３三', '７七'], knight: ['２二'] }
  },
  {
    name: '飛の縦の王手と二歩（王の後ろに自分の歩）',
    placements: [
      ['５五', 'own', 'king'],
      ['５一', 'opp', 'rook'],
      ['１一', 'opp', 'king'],
      ['５七', 'own', 'pawn']
    ],
    between: ['５二', '５三', '５四'],
    excluded: { pawn: ['５二', '５三', '５四'], knight: ['５二'] }
  },
  {
    name: '飛の横の王手と二歩（と金は二歩に数えない）',
    placements: [
      ['５五', 'own', 'king'],
      ['１五', 'opp', 'rook'],
      ['５一', 'opp', 'king'],
      ['４七', 'own', 'pawn', true],
      ['２七', 'own', 'pawn']
    ],
    between: ['４五', '３五', '２五'],
    excluded: { pawn: ['２五'] }
  },
  {
    name: '香の王手',
    placements: [
      ['５九', 'own', 'king'],
      ['５三', 'opp', 'lance'],
      ['１一', 'opp', 'king']
    ],
    between: ['５四', '５五', '５六', '５七', '５八']
  },
  {
    name: '一段目の香の王手（合駒は二段目だけで桂は打てない）',
    placements: [
      ['５三', 'own', 'king'],
      ['５一', 'opp', 'lance'],
      ['１一', 'opp', 'king']
    ],
    between: ['５二'],
    excluded: { knight: ['５二'] }
  }
]

describe.each(PLAYERS)('王手中は合駒になるマスにだけ打てる（$label）', ({ player }) => {
  describe.each(CHECK_CASES)('$name', ({ placements, between, excluded = {} }) => {
    const position = setup(player, placements)

    it('王手がかかっていて、詰みではない', () => {
      expect(isInCheck(position.board, player)).toBe(true)
      expect(isCheckmate(position)).toBe(false)
    })

    it.each(TYPES)('%s', (type) => {
      const expected = between.filter((s) => !excluded[type]?.includes(s))
      expect(targets(position, type)).toEqual(viewCodes(player, expected))
    })
  })
})

interface UnblockableCase {
  name: string
  placements: Placement[]
  mate: boolean
}

const UNBLOCKABLE_CASES: UnblockableCase[] = [
  {
    name: '頭金（歩が支えている）',
    placements: [
      ['５九', 'own', 'king'],
      ['５八', 'opp', 'gold'],
      ['５七', 'opp', 'pawn'],
      ['１一', 'opp', 'king']
    ],
    mate: true
  },
  {
    name: '隅の王に龍が隣接（香が支えている）',
    placements: [
      ['９九', 'own', 'king'],
      ['８八', 'opp', 'rook', true],
      ['８一', 'opp', 'lance'],
      ['１一', 'opp', 'king']
    ],
    mate: true
  },
  {
    name: '支えのない頭金（王で取れる）',
    placements: [
      ['５九', 'own', 'king'],
      ['５八', 'opp', 'gold'],
      ['１一', 'opp', 'king']
    ],
    mate: false
  },
  {
    name: '桂の王手（王は逃げられる）',
    placements: [
      ['５九', 'own', 'king'],
      ['４七', 'opp', 'knight'],
      ['１一', 'opp', 'king']
    ],
    mate: false
  },
  {
    name: '飛と角の両王手（王は逃げられる）',
    placements: [
      ['５九', 'own', 'king'],
      ['５一', 'opp', 'rook'],
      ['１五', 'opp', 'bishop'],
      ['１一', 'opp', 'king']
    ],
    mate: false
  }
]

describe.each(PLAYERS)('合駒できない王手では何も打てない（$label）', ({ player }) => {
  describe.each(UNBLOCKABLE_CASES)('$name', ({ placements, mate }) => {
    const position = setup(player, placements, MANY)

    it('全駒種で打てるマスがない', () => {
      expect(isInCheck(position.board, player)).toBe(true)
      for (const type of TYPES) {
        expect(getLegalDropTargets(position, type), NAMES[type]).toEqual([])
      }
    })

    it(mate ? '詰みになる' : '詰みではない', () => {
      expect(isCheckmate(position)).toBe(mate)
    })
  })
})

describe.each(PLAYERS)('複数枚持っていても打てるマスは変わらない（$label）', ({ player }) => {
  const cases: { name: string; placements: Placement[] }[] = [
    { name: '両王だけの局面', placements: KINGS },
    ...CHECK_CASES
  ]

  it.each(cases)('$name', ({ placements }) => {
    for (const type of TYPES) {
      expect(targets(setup(player, placements, MANY), type), NAMES[type]).toEqual(
        targets(setup(player, placements, ONE_EACH), type)
      )
    }
  })
})
