import { describe, expect, it } from 'vitest'
import { makePosition, sq } from '../../test/fixtures'
import { formatMove } from './kifu'
import type { BoardMove, HandPieceType, Player, Position } from './types'

/**
 * 日本将棋連盟の「棋譜の表記方法」に基づく「右・左・上・引・寄・直」の付け方。
 * 連盟のページの図そのものは参照できなかったため、決まりから代表例を組んでいる。
 * 各テスト名に、どの決まりの例かを書いている。
 */

type Placed = [token: string, square: string]

/** 駒の配置から局面を作る。両玉は動きの邪魔にならない隅に置く（先手 ９九・後手 １一） */
function setup(
  placed: Placed[],
  turn: Player = 'sente',
  hands: Partial<Record<HandPieceType, number>> = {}
): Position {
  const cells: string[][] = Array.from({ length: 9 }, () => Array<string>(9).fill('・'))
  const hasKing = (token: string): boolean => placed.some(([t]) => t === token)
  const all: Placed[] = [
    ...(hasKing('^王') ? [] : ([['^王', '99']] as Placed[])),
    ...(hasKing('v王') ? [] : ([['v王', '11']] as Placed[])),
    ...placed
  ]
  for (const [token, square] of all) {
    const { row, col } = sq(square)
    cells[row][col] = token
  }
  return makePosition({
    rows: cells.map((r) => r.join(' ')),
    turn,
    senteHand: turn === 'sente' ? hands : {},
    goteHand: turn === 'gote' ? hands : {}
  })
}

/** from の駒を to へ動かす手（成るかどうか指定）の棋譜表記 */
function notate(
  position: Position,
  from: string,
  to: string,
  opts: { promote?: boolean; previousTo?: string } = {}
): string {
  const f = sq(from)
  const piece = position.board[f.row][f.col]
  if (!piece) throw new Error(`${from} に駒がありません`)
  const move: BoardMove = {
    kind: 'move',
    player: piece.owner,
    from: f,
    to: sq(to),
    piece,
    promote: opts.promote ?? false,
    captured: null
  }
  const previous = opts.previousTo
    ? ({ kind: 'drop', player: 'sente', to: sq(opts.previousTo), pieceType: 'pawn' } as const)
    : null
  return formatMove(move, previous, position)
}

describe('formatMove 右・左・直（先手の金・銀）', () => {
  it('金が左右から同じマスへ動けるとき、右・左を付ける（金 ４八・６八 → ５七）', () => {
    const p = setup([
      ['^金', '48'],
      ['^金', '68']
    ])
    expect(notate(p, '48', '57')).toBe('▲５七金右')
    expect(notate(p, '68', '57')).toBe('▲５七金左')
  })

  it('真っ直ぐ上がる金には直を付ける（金 ５八・４八 → ５七）', () => {
    const p = setup([
      ['^金', '58'],
      ['^金', '48']
    ])
    expect(notate(p, '58', '57')).toBe('▲５七金直')
    expect(notate(p, '48', '57')).toBe('▲５七金右')
  })

  it('金が 3 枚: 右・直・左（金 ４八・５八・６八 → ５七）', () => {
    const p = setup([
      ['^金', '48'],
      ['^金', '58'],
      ['^金', '68']
    ])
    expect(notate(p, '48', '57')).toBe('▲５七金右')
    expect(notate(p, '58', '57')).toBe('▲５七金直')
    expect(notate(p, '68', '57')).toBe('▲５七金左')
  })

  it('銀が左右から動けるとき: 右・左（銀 ４八・６八 → ５七）', () => {
    const p = setup([
      ['^銀', '48'],
      ['^銀', '68']
    ])
    expect(notate(p, '48', '57')).toBe('▲５七銀右')
    expect(notate(p, '68', '57')).toBe('▲５七銀左')
  })

  it('銀の直（銀 ５八・４八 → ５七）', () => {
    const p = setup([
      ['^銀', '58'],
      ['^銀', '48']
    ])
    expect(notate(p, '58', '57')).toBe('▲５七銀直')
    expect(notate(p, '48', '57')).toBe('▲５七銀右')
  })

  it('成り・不成の前に右・左を付ける（銀 ２四・４四 → ３三）', () => {
    const p = setup([
      ['^銀', '24'],
      ['^銀', '44']
    ])
    expect(notate(p, '24', '33', { promote: true })).toBe('▲３三銀右成')
    expect(notate(p, '44', '33', { promote: false })).toBe('▲３三銀左不成')
  })

  it('同じ場所への手には 同 の後ろに付く（金 ５八・４八 → ５七、直前も ５七）', () => {
    const p = setup([
      ['^金', '58'],
      ['^金', '48']
    ])
    expect(notate(p, '58', '57', { previousTo: '57' })).toBe('▲同金直')
  })
})

describe('formatMove 上・引・寄（動作で区別できるとき）', () => {
  it('金: 横へ動く手は寄、斜め前へ進む手は上（金 ４七・４八 → ５七）', () => {
    const p = setup([
      ['^金', '47'],
      ['^金', '48']
    ])
    expect(notate(p, '47', '57')).toBe('▲５七金寄')
    expect(notate(p, '48', '57')).toBe('▲５七金上')
  })

  it('金: 前へ進む手は上、後ろへ下がる手は引（金 ５八・５六 → ５七）', () => {
    const p = setup([
      ['^金', '58'],
      ['^金', '56']
    ])
    expect(notate(p, '58', '57')).toBe('▲５七金上')
    expect(notate(p, '56', '57')).toBe('▲５七金引')
  })

  it('銀: 前へ進む手は上、斜め後ろへ下がる手は引（銀 ４八・４六 → ５七）', () => {
    const p = setup([
      ['^銀', '48'],
      ['^銀', '46']
    ])
    expect(notate(p, '48', '57')).toBe('▲５七銀上')
    expect(notate(p, '46', '57')).toBe('▲５七銀引')
  })

  it('銀が 3 枚で、引ける銀は 1 枚だけ: 引。右にもう 1 枚いる銀は右上、左は左（銀 ４八・６八・４六 → ５七）', () => {
    const p = setup([
      ['^銀', '48'],
      ['^銀', '68'],
      ['^銀', '46']
    ])
    expect(notate(p, '46', '57')).toBe('▲５七銀引')
    expect(notate(p, '48', '57')).toBe('▲５七銀右上')
    expect(notate(p, '68', '57')).toBe('▲５七銀左')
  })
})

describe('formatMove 位置と動作の組み合わせ', () => {
  it('金が 3 枚: 右に上と寄がいるとき 上・右寄、左は左（金 ４七・６七・４八 → ５七）', () => {
    const p = setup([
      ['^金', '47'],
      ['^金', '67'],
      ['^金', '48']
    ])
    expect(notate(p, '48', '57')).toBe('▲５七金上')
    expect(notate(p, '47', '57')).toBe('▲５七金右寄')
    expect(notate(p, '67', '57')).toBe('▲５七金左')
  })

  it('金が両側から寄れるとき 右・左（金 ４七・６七 → ５七）', () => {
    const p = setup([
      ['^金', '47'],
      ['^金', '67']
    ])
    expect(notate(p, '47', '57')).toBe('▲５七金右')
    expect(notate(p, '67', '57')).toBe('▲５七金左')
  })

  it('金が 4 枚: 直・寄・右上・左（金 ４八・５八・６八・４七 → ５七）', () => {
    const p = setup([
      ['^金', '48'],
      ['^金', '58'],
      ['^金', '68'],
      ['^金', '47']
    ])
    expect(notate(p, '58', '57')).toBe('▲５七金直')
    expect(notate(p, '47', '57')).toBe('▲５七金寄')
    expect(notate(p, '48', '57')).toBe('▲５七金右上')
    expect(notate(p, '68', '57')).toBe('▲５七金左')
  })
})

describe('formatMove 桂・成駒（成銀・と金・成香・成桂）', () => {
  it('桂が左右から跳ねるとき: 右・左（桂 ４九・６九 → ５七）', () => {
    const p = setup([
      ['^桂', '49'],
      ['^桂', '69']
    ])
    expect(notate(p, '49', '57')).toBe('▲５七桂右')
    expect(notate(p, '69', '57')).toBe('▲５七桂左')
  })

  it('と金は金と同じ決まり: 右・左・直（と ４八・５八・６八 → ５七）', () => {
    const p = setup([
      ['^と', '48'],
      ['^と', '58'],
      ['^と', '68']
    ])
    expect(notate(p, '48', '57')).toBe('▲５七と右')
    expect(notate(p, '58', '57')).toBe('▲５七と直')
    expect(notate(p, '68', '57')).toBe('▲５七と左')
  })

  it('成銀どうしは右・左（全 ４八・６八 → ５七）', () => {
    const p = setup([
      ['^全', '48'],
      ['^全', '68']
    ])
    expect(notate(p, '48', '57')).toBe('▲５七成銀右')
    expect(notate(p, '68', '57')).toBe('▲５七成銀左')
  })

  it('成香・成桂も金と同じ決まり（杏 ５八・４八 → ５七、圭 ４七・６七 → ５七）', () => {
    const a = setup([
      ['^杏', '58'],
      ['^杏', '48']
    ])
    expect(notate(a, '58', '57')).toBe('▲５七成香直')
    expect(notate(a, '48', '57')).toBe('▲５七成香右')
    const b = setup([
      ['^圭', '47'],
      ['^圭', '67']
    ])
    expect(notate(b, '47', '57')).toBe('▲５七成桂右')
    expect(notate(b, '67', '57')).toBe('▲５七成桂左')
  })
})

describe('formatMove 飛・竜・角・馬', () => {
  it('飛が左右から同じマスへ動けるとき: 右・左（飛 １五・９五 → ５五）', () => {
    const p = setup([
      ['^飛', '15'],
      ['^飛', '95']
    ])
    expect(notate(p, '15', '55')).toBe('▲５五飛右')
    expect(notate(p, '95', '55')).toBe('▲５五飛左')
  })

  it('竜が左右から: 右・左（龍 １五・９五 → ５五）', () => {
    const p = setup([
      ['^龍', '15'],
      ['^龍', '95']
    ])
    expect(notate(p, '15', '55')).toBe('▲５五龍右')
    expect(notate(p, '95', '55')).toBe('▲５五龍左')
  })

  it('竜が同じ筋の上下から: 上・引（龍 ５八・５三 → ５五）', () => {
    const p = setup([
      ['^龍', '58'],
      ['^龍', '53']
    ])
    expect(notate(p, '58', '55')).toBe('▲５五龍上')
    expect(notate(p, '53', '55')).toBe('▲５五龍引')
  })

  it('竜が横と縦から: 動作で区別できるので 寄・上（龍 １五・５八 → ５五）', () => {
    const p = setup([
      ['^龍', '15'],
      ['^龍', '58']
    ])
    expect(notate(p, '15', '55')).toBe('▲５五龍寄')
    expect(notate(p, '58', '55')).toBe('▲５五龍上')
  })

  it('角が左右から: 右・左（角 ３七・７七 → ５五）', () => {
    const p = setup([
      ['^角', '37'],
      ['^角', '77']
    ])
    expect(notate(p, '37', '55')).toBe('▲５五角右')
    expect(notate(p, '77', '55')).toBe('▲５五角左')
  })

  it('馬が前後から: 動作で区別できるので 引・上（馬 ３三・７七 → ５五）', () => {
    const p = setup([
      ['^馬', '33'],
      ['^馬', '77']
    ])
    expect(notate(p, '33', '55')).toBe('▲５五馬引')
    expect(notate(p, '77', '55')).toBe('▲５五馬上')
  })

  it('馬が斜めと真っ直ぐから: 動作で区別できるので 引・上（馬 ３三・５六 → ５五）', () => {
    const p = setup([
      ['^馬', '33'],
      ['^馬', '56']
    ])
    expect(notate(p, '33', '55')).toBe('▲５五馬引')
    expect(notate(p, '56', '55')).toBe('▲５五馬上')
  })
})

describe('formatMove 後手の例（左右・前後が先手と逆になる）', () => {
  it('後手の金: 右は盤の右（筋の数が大きい側）。金 ６二・４二 → ５三', () => {
    const p = setup(
      [
        ['v金', '62'],
        ['v金', '42']
      ],
      'gote'
    )
    expect(notate(p, '62', '53')).toBe('△５三金右')
    expect(notate(p, '42', '53')).toBe('△５三金左')
  })

  it('後手の直と同（金 ５二・４二 → ５三）', () => {
    const p = setup(
      [
        ['v金', '52'],
        ['v金', '42']
      ],
      'gote'
    )
    expect(notate(p, '52', '53')).toBe('△５三金直')
    expect(notate(p, '42', '53', { previousTo: '53' })).toBe('△同金左')
    expect(notate(p, '52', '53', { previousTo: '53' })).toBe('△同金直')
  })

  it('後手の上・引（金 ５二・５四 → ５三）: 段の数が増える方向が前', () => {
    const p = setup(
      [
        ['v金', '52'],
        ['v金', '54']
      ],
      'gote'
    )
    expect(notate(p, '52', '53')).toBe('△５三金上')
    expect(notate(p, '54', '53')).toBe('△５三金引')
  })

  it('後手の寄（金 ６三・６二 → ５三）', () => {
    const p = setup(
      [
        ['v金', '63'],
        ['v金', '62']
      ],
      'gote'
    )
    expect(notate(p, '63', '53')).toBe('△５三金寄')
    expect(notate(p, '62', '53')).toBe('△５三金上')
  })

  it('後手の銀の成り（銀 ８六・６六 → ７七）', () => {
    const p = setup(
      [
        ['v銀', '86'],
        ['v銀', '66']
      ],
      'gote'
    )
    expect(notate(p, '86', '77', { promote: true })).toBe('△７七銀右成')
    expect(notate(p, '66', '77', { promote: true })).toBe('△７七銀左成')
  })

  it('後手の飛・角・竜・馬（左右は後手から見る）', () => {
    const r = setup(
      [
        ['v飛', '15'],
        ['v飛', '95']
      ],
      'gote'
    )
    expect(notate(r, '15', '55')).toBe('△５五飛左')
    expect(notate(r, '95', '55')).toBe('△５五飛右')
    const d = setup(
      [
        ['v龍', '52'],
        ['v龍', '57']
      ],
      'gote'
    )
    expect(notate(d, '52', '55')).toBe('△５五龍上')
    expect(notate(d, '57', '55')).toBe('△５五龍引')
    const b = setup(
      [
        ['v角', '73'],
        ['v角', '33']
      ],
      'gote'
    )
    expect(notate(b, '73', '55')).toBe('△５五角右')
    expect(notate(b, '33', '55')).toBe('△５五角左')
    const h = setup(
      [
        ['v馬', '73'],
        ['v馬', '54']
      ],
      'gote'
    )
    expect(notate(h, '73', '55')).toBe('△５五馬右')
    expect(notate(h, '54', '55')).toBe('△５五馬左')
  })
})

describe('formatMove 区別が要らない・付けないとき', () => {
  it('同じマスへ動ける同種の駒が 1 枚だけなら付けない', () => {
    const p = setup([['^金', '48']])
    expect(notate(p, '48', '57')).toBe('▲５七金')
  })

  it('同じマスへ動けない駒は数えない（金 ４八・７八 → ５七）', () => {
    const p = setup([
      ['^金', '48'],
      ['^金', '78']
    ])
    expect(notate(p, '48', '57')).toBe('▲５七金')
  })

  it('成銀と銀は別の駒として扱う（銀 ４八・全 ６八 → ５七）', () => {
    const p = setup([
      ['^銀', '48'],
      ['^全', '68']
    ])
    expect(notate(p, '48', '57')).toBe('▲５七銀')
    expect(notate(p, '68', '57')).toBe('▲５七成銀')
  })

  it('と金と歩は別の駒として扱う（と ４八・歩 ５八 → ５七）', () => {
    const p = setup([
      ['^と', '48'],
      ['^歩', '58']
    ])
    expect(notate(p, '48', '57')).toBe('▲５七と')
    expect(notate(p, '58', '57')).toBe('▲５七歩')
  })

  it('飛と竜は別の駒として扱う（飛 １五・龍 ９五 → ５五）', () => {
    const p = setup([
      ['^飛', '15'],
      ['^龍', '95']
    ])
    expect(notate(p, '15', '55')).toBe('▲５五飛')
    expect(notate(p, '95', '55')).toBe('▲５五龍')
  })

  it('自玉が王手になるため動けない駒は数えない（金 ６八が横から飛車に釘付け）', () => {
    // 先手玉 ９八、金 ６八・金 ４七、後手飛 １八。６八の金が動くと玉が飛車に取られる。
    // ただし ４八は空きで、飛車は ６八の金に当たっている
    const p = setup([
      ['^王', '98'],
      ['^金', '68'],
      ['^金', '47'],
      ['v飛', '18']
    ])
    expect(notate(p, '47', '57')).toBe('▲５七金')
  })

  it('before が無いときは付けない（今までどおり）', () => {
    const p = setup([
      ['^金', '48'],
      ['^金', '68']
    ])
    const f = sq('48')
    const move: BoardMove = {
      kind: 'move',
      player: 'sente',
      from: f,
      to: sq('57'),
      piece: p.board[f.row][f.col]!,
      promote: false,
      captured: null
    }
    expect(formatMove(move, null)).toBe('▲５七金')
  })

  it('駒打ちは今までどおり 打（盤上の駒も動けても、持ち駒があっても）', () => {
    const p = setup([['^金', '48']], 'sente', { gold: 1 })
    expect(
      formatMove({ kind: 'drop', player: 'sente', to: sq('57'), pieceType: 'gold' }, null, p)
    ).toBe('▲５七金打')
  })

  it('盤上の駒が動けて持ち駒もあるとき、盤上の駒の移動に 打 は付かない', () => {
    const p = setup([['^金', '48']], 'sente', { gold: 1 })
    expect(notate(p, '48', '57')).toBe('▲５七金')
  })
})

/** 日本将棋連盟「棋譜の表記方法」の例。先手の盤で書き、後手は盤を 180 度回して持ち主を入れ替えて確かめる */
interface Example {
  name: string
  token: string
  to: string
  /** [移動元, 期待する 右・左・直・上・引・寄 の部分] */
  pieces: [from: string, expected: string][]
}

const PIECE_NAMES: Record<string, string> = { 金: '金', 銀: '銀', と: 'と', 龍: '龍', 馬: '馬' }

const rotate = (square: string): string => `${10 - Number(square[0])}${10 - Number(square[1])}`
const SENTE_KINGS = ['59', '19', '29', '39']
const GOTE_KINGS = ['51', '91', '81', '71']

/** 王を、駒の置かれていないマスに置く */
function kingSquares(used: string[]): [string, string] {
  const free = (list: string[]): string => list.find((s) => !used.includes(s)) as string
  return [free(SENTE_KINGS), free(GOTE_KINGS)]
}

const EXAMPLES: Example[] = [
  // 上・寄・引
  {
    name: '金 上・寄 (1)',
    token: '金',
    to: '82',
    pieces: [
      ['93', '上'],
      ['72', '寄']
    ]
  },
  {
    name: '金 上・引',
    token: '金',
    to: '32',
    pieces: [
      ['43', '上'],
      ['31', '引']
    ]
  },
  {
    name: '金 上・寄 (2)',
    token: '金',
    to: '55',
    pieces: [
      ['56', '上'],
      ['45', '寄']
    ]
  },
  {
    name: '銀 上・引 (1)',
    token: '銀',
    to: '88',
    pieces: [
      ['89', '上'],
      ['77', '引']
    ]
  },
  {
    name: '銀 上・引 (2)',
    token: '銀',
    to: '38',
    pieces: [
      ['49', '上'],
      ['27', '引']
    ]
  },
  // 左右（2 枚）
  {
    name: '金 左・右 (1)',
    token: '金',
    to: '81',
    pieces: [
      ['92', '左'],
      ['72', '右']
    ]
  },
  {
    name: '金 左・右 (2)',
    token: '金',
    to: '22',
    pieces: [
      ['32', '左'],
      ['12', '右']
    ]
  },
  {
    name: '銀 左・右',
    token: '銀',
    to: '56',
    pieces: [
      ['65', '左'],
      ['45', '右']
    ]
  },
  {
    name: '金 左・直',
    token: '金',
    to: '78',
    pieces: [
      ['89', '左'],
      ['79', '直']
    ]
  },
  {
    name: '銀 直・右',
    token: '銀',
    to: '38',
    pieces: [
      ['39', '直'],
      ['29', '右']
    ]
  },
  // 3 枚以上
  {
    name: '金 左・直・右',
    token: '金',
    to: '52',
    pieces: [
      ['63', '左'],
      ['53', '直'],
      ['43', '右']
    ]
  },
  {
    name: 'と 右・直・左上・寄・引',
    token: 'と',
    to: '88',
    pieces: [
      ['79', '右'],
      ['89', '直'],
      ['99', '左上'],
      ['98', '寄'],
      ['87', '引']
    ]
  },
  {
    name: '銀 直・右・左上・左引',
    token: '銀',
    to: '28',
    pieces: [
      ['29', '直'],
      ['17', '右'],
      ['39', '左上'],
      ['37', '左引']
    ]
  },
  // 竜
  {
    name: '竜 Ａ 引・上',
    token: '龍',
    to: '82',
    pieces: [
      ['91', '引'],
      ['84', '上']
    ]
  },
  {
    name: '竜 Ｂ 寄・引',
    token: '龍',
    to: '43',
    pieces: [
      ['23', '寄'],
      ['52', '引']
    ]
  },
  {
    name: '竜 Ｃ 左・右 (横)',
    token: '龍',
    to: '35',
    pieces: [
      ['55', '左'],
      ['15', '右']
    ]
  },
  {
    name: '竜 Ｄ 左・右 (同じ筋)',
    token: '龍',
    to: '88',
    pieces: [
      ['99', '左'],
      ['89', '右']
    ]
  },
  {
    name: '竜 Ｅ 左・右 (上がる)',
    token: '龍',
    to: '17',
    pieces: [
      ['28', '左'],
      ['19', '右']
    ]
  },
  // 馬
  {
    name: '馬 Ａ 左・右',
    token: '馬',
    to: '82',
    pieces: [
      ['91', '左'],
      ['81', '右']
    ]
  },
  {
    name: '馬 Ｂ 寄・引',
    token: '馬',
    to: '85',
    pieces: [
      ['95', '寄'],
      ['63', '引']
    ]
  },
  {
    name: '馬 Ｃ 引・上',
    token: '馬',
    to: '12',
    pieces: [
      ['11', '引'],
      ['34', '上']
    ]
  },
  {
    name: '馬 Ｄ 左・右 (上がる)',
    token: '馬',
    to: '77',
    pieces: [
      ['99', '左'],
      ['59', '右']
    ]
  },
  {
    name: '馬 Ｅ 左・右 (引く)',
    token: '馬',
    to: '29',
    pieces: [
      ['47', '左'],
      ['18', '右']
    ]
  }
]

describe.each(EXAMPLES)('連盟: $name', ({ token, to, pieces }) => {
  const used = [to, ...pieces.map(([f]) => f)]
  const [senteKing, goteKing] = kingSquares(used)
  const name = PIECE_NAMES[token]
  const destination = (square: string): string =>
    `${'１２３４５６７８９'[Number(square[0]) - 1]}${'一二三四五六七八九'[Number(square[1]) - 1]}`

  it('先手', () => {
    const p = setup([
      ['^王', senteKing],
      ['v王', goteKing],
      ...pieces.map(([from]): Placed => [`^${token}`, from])
    ])
    for (const [from, expected] of pieces) {
      expect(notate(p, from, to)).toBe(`▲${destination(to)}${name}${expected}`)
    }
  })

  it('後手（盤を 180 度回す）', () => {
    const p = setup(
      [
        ['v王', rotate(senteKing)],
        ['^王', rotate(goteKing)],
        ...pieces.map(([from]): Placed => [`v${token}`, rotate(from)])
      ],
      'gote'
    )
    for (const [from, expected] of pieces) {
      expect(notate(p, rotate(from), rotate(to))).toBe(
        `△${destination(rotate(to))}${name}${expected}`
      )
    }
  })
})
