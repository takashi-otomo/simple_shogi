import { describe, expect, it } from 'vitest'
import { parseSquare } from '../domain/shogi/square'
import { ONE_MOVE_PROBLEMS } from '../domain/tsume/problems'
import type { TsumeProblem } from '../domain/tsume/types'
import {
  countHints,
  createTsumeSession,
  currentHint,
  totalHints,
  pendingReply,
  shownRefutation,
  tsumeSessionReducer,
  type TsumeSession,
  type TsumeSessionAction
} from './tsumeSession'

const GOLD: TsumeProblem = {
  id: 'gold',
  attackers: ['pawn 53'],
  defenders: ['king 51'],
  hand: ['gold'],
  solution: ['gold*52'],
  level: 1
}
/** 銀が成れば詰む。成らないと詰まない */
const PROMOTE: TsumeProblem = {
  id: 'promote',
  attackers: ['bishop+ 44', 'silver 33'],
  defenders: ['king 21'],
  hand: [],
  solution: ['3322+'],
  level: 2
}

const START = 1000
const reduce = (session: TsumeSession, action: TsumeSessionAction, now = START) =>
  tsumeSessionReducer(session, action, now)
/** 問題を開いて「始める」を押した状態 */
const started = (problem: TsumeProblem) => reduce(createTsumeSession(problem), { type: 'START' })

const square = (session: TsumeSession, code: string) =>
  reduce(session, { type: 'SELECT_SQUARE', square: parseSquare(code) })
const dropGold = (session: TsumeSession, code: string) =>
  square(reduce(session, { type: 'SELECT_HAND', pieceType: 'gold' }), code)

describe('tsumeSession（1 手詰）', () => {
  it('問題の局面から始まり、先手の駒を選ぶと移動先が出る', () => {
    const session = started(PROMOTE)
    expect(session.status).toBe('solving')
    expect(square(session, '33').play.legalTargets).toContainEqual(parseSquare('22'))
  })

  it('詰む手を指すと正解になる', () => {
    const session = dropGold(started(GOLD), '52')
    expect(session.status).toBe('correct')
    expect(session.play.game.kifu.map(({ notation }) => notation)).toEqual(['▲５二金打'])
  })

  it('詰まない手を指すと不正解になり、それ以上は指せない', () => {
    const wrong = dropGold(started(GOLD), '41')
    expect(wrong.status).toBe('incorrect')
    expect(square(wrong, '51')).toBe(wrong)
  })

  it('指せないマスを押しても、答えに数えない', () => {
    expect(dropGold(started(GOLD), '51').status).toBe('solving')
  })

  it('成りを選べる手は、選ぶまで答えに数えない', () => {
    const pending = square(square(started(PROMOTE), '33'), '22')
    expect(pending.status).toBe('solving')
    expect(pending.play.pendingPromotion).not.toBeNull()
    const choose = (promote: boolean) =>
      reduce(pending, { type: 'CHOOSE_PROMOTION', promote }).status
    expect(choose(true)).toBe('correct')
    expect(choose(false)).toBe('incorrect')
  })

  it('もう一度で同じ問題の初めに戻り、問題を選ぶとその問題の初めになる', () => {
    const wrong = dropGold(started(GOLD), '41')
    expect(reduce(wrong, { type: 'RETRY' })).toEqual(started(GOLD))
    expect(reduce(wrong, { type: 'OPEN', problem: PROMOTE })).toEqual(createTsumeSession(PROMOTE))
  })
})

/** 歩を成り捨てて玉を呼び出し、頭に銀を打つ */
const THREE: TsumeProblem = {
  id: 'three',
  attackers: ['rook+ 42', 'pawn 22'],
  defenders: ['king 11'],
  hand: ['silver'],
  solution: ['2221', '1121', 'silver*12'],
  level: 2
}

describe('tsumeSession（3 手詰）', () => {
  /** 一段目へ進む歩は必ず成るので、成りの選択は挟まない */
  const promotePawn = () => square(square(started(THREE), '22'), '21')
  const replied = () => reduce(promotePawn(), { type: 'REPLY' })
  const notations = (session: TsumeSession) =>
    session.play.game.kifu.map(({ notation }) => notation)

  it('正解の初手を指すと、相手が応じる手を待つ', () => {
    const session = promotePawn()
    expect(session.status).toBe('solving')
    expect(notations(session)).toHaveLength(1)
    expect(pendingReply(session)).toEqual({
      kind: 'move',
      from: parseSquare('11'),
      to: parseSquare('21'),
      promote: undefined
    })
  })

  it('相手が応じるまでは、相手の駒も自分の駒も動かせない', () => {
    const session = promotePawn()
    expect(square(session, '11')).toBe(session)
    expect(reduce(session, { type: 'SELECT_HAND', pieceType: 'silver' })).toBe(session)
  })

  it('相手が応じると、続けて指せる', () => {
    const session = replied()
    expect(notations(session)).toHaveLength(2)
    expect(session.play.game.position.turn).toBe('sente')
    expect(session.play.selection).toBeNull()
    expect(pendingReply(session)).toBeNull()
  })

  it('相手の番でなければ、応じる操作が届いても何もしない', () => {
    const before = started(THREE)
    expect(reduce(before, { type: 'REPLY' })).toBe(before)
    const after = replied()
    expect(reduce(after, { type: 'REPLY' })).toBe(after)
  })

  it('3 手目で詰ませると正解になる', () => {
    const last = reduce(replied(), { type: 'SELECT_HAND', pieceType: 'silver' })
    expect(square(last, '12').status).toBe('correct')
  })

  it('初手が違えば、相手は応じずに不正解になる', () => {
    const first = reduce(started(THREE), {
      type: 'SELECT_HAND',
      pieceType: 'silver'
    })
    const wrong = square(first, '12')
    expect(wrong.status).toBe('incorrect')
    expect(notations(wrong)).toHaveLength(1)
    expect(pendingReply(wrong)).toBeNull()
  })

  it('3 手目で詰まなければ不正解になる', () => {
    const last = reduce(replied(), { type: 'SELECT_HAND', pieceType: 'silver' })
    expect(square(last, '99').status).toBe('incorrect')
  })

  it('もう一度で、相手が応じる前の初めの局面に戻る', () => {
    expect(reduce(replied(), { type: 'RETRY' })).toEqual(started(THREE))
    expect(reduce(promotePawn(), { type: 'RETRY' })).toEqual(started(THREE))
  })
})

describe('tsumeSession（詰まない王手への受け）', () => {
  const [first] = ONE_MOVE_PROBLEMS

  it('受けを待つあいだも不正解のままで、応じると受けた手が分かる', () => {
    const wrong = dropGold(started(first), '32')
    expect(wrong.status).toBe('incorrect')
    expect(shownRefutation(wrong)).toBeNull()
    expect(pendingReply(wrong)).not.toBeNull()

    const refuted = reduce(wrong, { type: 'REPLY' })
    expect(refuted.status).toBe('incorrect')
    expect(shownRefutation(refuted)).toEqual({
      kind: 'capture',
      to: parseSquare('32'),
      notation: '△同玉'
    })
    expect(pendingReply(refuted)).toBeNull()
    expect(square(refuted, '23')).toBe(refuted)
    expect(reduce(refuted, { type: 'RETRY' })).toEqual(started(first))
  })

  it('王手でない手と、詰んだときは、受けない', () => {
    const quiet = dropGold(started(first), '99')
    expect(quiet.status).toBe('incorrect')
    expect(reduce(quiet, { type: 'REPLY' })).toBe(quiet)
    const solved = dropGold(started(first), '22')
    expect(solved.status).toBe('correct')
    expect(pendingReply(solved)).toBeNull()
    expect(shownRefutation(solved)).toBeNull()
  })
})

describe('tsumeSession（時間）', () => {
  it('始めるまでは指せず、時間も計らない', () => {
    const opened = createTsumeSession(GOLD)
    expect(opened.startedAt).toBeNull()
    expect(reduce(opened, { type: 'SELECT_HAND', pieceType: 'gold' })).toBe(opened)
  })

  it('始めてから詰むまでの時間を残す', () => {
    const selected = reduce(started(GOLD), { type: 'SELECT_HAND', pieceType: 'gold' })
    const solved = reduce(
      selected,
      { type: 'SELECT_SQUARE', square: parseSquare('52') },
      START + 3400
    )
    expect(solved.solvedMs).toBe(3400)
  })

  it('不正解では時間を止めず、もう一度でも計り直さない', () => {
    const wrong = dropGold(started(GOLD), '41')
    expect(wrong.solvedMs).toBeNull()
    const retried = reduce(wrong, { type: 'RETRY' }, START + 9000)
    expect(retried.startedAt).toBe(START)
    // 解いている途中に「始める」がもう一度届いても、計り直さない
    expect(reduce(retried, { type: 'START' }, START + 9000)).toBe(retried)
  })

  it('PC の時計が戻されても、負の時間にしない', () => {
    const selected = reduce(started(GOLD), { type: 'SELECT_HAND', pieceType: 'gold' })
    const at = { type: 'SELECT_SQUARE', square: parseSquare('52') } as const
    expect(reduce(selected, at, 0).solvedMs).toBe(0)
  })
})

describe('tsumeSession（ヒント）', () => {
  const hint = (session: TsumeSession) => reduce(session, { type: 'HINT' })

  it('押すまでは出さず、1 回目で動かす駒、2 回目で行き先まで出す', () => {
    const before = started(GOLD)
    expect(currentHint(before)).toBeNull()
    const first = hint(before)
    expect(currentHint(first)).toMatchObject({ stage: 1, command: { kind: 'drop' } })
    const second = hint(first)
    expect(currentHint(second)).toMatchObject({ stage: 2, notation: '▲５二金打' })
    expect(countHints(second)).toBe(2)
    // 2 段階で終わり。それ以上は増えない
    expect(hint(second)).toBe(second)
  })

  it('成る手では、成ることまで出す', () => {
    expect(currentHint(hint(hint(started(PROMOTE))))?.notation).toBe('▲２二銀成')
  })

  it('選んでいる駒は、ヒントを見ても変わらない', () => {
    const selected = square(started(PROMOTE), '33')
    expect(hint(selected).play).toBe(selected.play)
  })

  it('手数が長いほどヒントは増え、手ごとに 1 段階目から数える', () => {
    expect(totalHints(GOLD)).toBe(2)
    expect(totalHints(THREE)).toBe(4)
    expect(totalHints({ ...GOLD, solution: Array<string>(13).fill('gold*52') })).toBe(14)

    const played = square(square(hint(started(THREE)), '22'), '21')
    // 相手が応じているあいだは出さない
    expect(currentHint(played)).toBeNull()
    expect(hint(played)).toBe(played)
    const replied = reduce(played, { type: 'REPLY' })
    expect(currentHint(replied)).toBeNull()
    const last = hint(hint(replied))
    expect(currentHint(last)?.notation).toBe('▲１二銀打')
    expect(countHints(last)).toBe(3)
  })

  it('もう一度では数を残してヒントを隠し、同じヒントを見直しても増やさない', () => {
    const wrong = dropGold(hint(started(GOLD)), '41')
    expect(hint(wrong)).toBe(wrong)
    const retried = reduce(wrong, { type: 'RETRY' })
    expect(currentHint(retried)).toBeNull()
    expect(countHints(retried)).toBe(1)
    expect(countHints(hint(retried))).toBe(1)
    expect(countHints(hint(hint(retried)))).toBe(2)
  })

  it('始める前は見られず、問題を開き直すと 0 から数える', () => {
    const opened = createTsumeSession(GOLD)
    expect(hint(opened)).toBe(opened)
    const reopened = reduce(hint(started(GOLD)), { type: 'OPEN', problem: GOLD })
    expect(countHints(reopened)).toBe(0)
  })
})
