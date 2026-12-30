/**
 * 深く読む探索。同じ局面を 2 度読まない表と、見込みの薄い手を浅く読む工夫で、遠くまで読む。
 * 読み方の説明は docs/cpu-player.md。返す形は ../search.ts の search と同じ
 */
import { applyCommand, listLegalMoves, sameCommand } from '../legalMoves'
import {
  LimitReached,
  MATE_SCORE,
  TIME_CHECK_INTERVAL,
  repetitionScore,
  type Past,
  type SearchLimits,
  type SearchResult
} from '../search'
import type { Position } from '../../shogi/types'
import {
  CELLS,
  DIRECTIONS,
  DeepBoard,
  KNIGHT,
  SLIDES,
  STEPS,
  dropOf,
  encodeCommand,
  fromOf,
  isPromotion,
  toOf
} from './board'
import { EXCHANGE, PROMOTION_GAIN, evaluateDeep, termsOf } from './evaluate'
import { exchangeGain as exchangeGainInOrder } from './exchange'
import { kernelFor, type KernelSearch } from './kernel'
import { SearchMemory, TABLE_SIZE } from './memory'
import type { DeepTrial } from './trials'

const MAX_PLY = 64
/** 1 局面の手の数の上限（593）より大きい数 */
const MOVES_PER_PLY = 600
const moveBuffer = new Int32Array((MAX_PLY + 2) * MOVES_PER_PLY)
const orderBuffer = new Int32Array((MAX_PLY + 2) * MOVES_PER_PLY)
/** 実際に読んだ静かな手の、history の位置 */
const triedBuffer = new Int32Array((MAX_PLY + 2) * MOVES_PER_PLY)

/** 読んだ局面の表を渡されなかったときに使う。手番ごとに消す。場所を取るので、使うときに作る */
let sharedMemory: SearchMemory | undefined
/** WebAssembly の版に任せるときの、使わない表 */
const NO_MEMORY = new SearchMemory(0)
/** 表に入れる点の種類 */
const EXACT = 1
const LOWER = 2
const UPPER = 3

/** 王手をかけ続けて千日手になる側の点。詰みとは区別する */
const PERPETUAL = 30_000
/** これまでの対局で、同じ局面を探す手数 */
const MAX_HISTORY = 64

export const REDUCTIONS = Array.from({ length: 64 }, (_, depth) =>
  Array.from({ length: 64 }, (_, index) =>
    depth && index ? Math.trunc(0.6 + (Math.log(depth) * Math.log(index)) / 2) : 0
  )
)

/** 静かな手を試す順の点を覚える表。駒と先のマスで引く */
const history = new Int32Array(33 * CELLS)
const HISTORY_LIMIT = 1 << 14

const own: number[] = []
const other: number[] = []

/** move で始まる取り合いの損得。取り返しは、いつやめてもよい */
function exchangeGainAtOnce(board: DeepBoard, move: number): number {
  const { cells, turn } = board
  const to = toOf(move)
  const from = fromOf(move)
  const drop = dropOf(move)
  const target = Math.abs(cells[to])
  let mover = drop || Math.abs(cells[from])
  let gain = target ? EXCHANGE[target] : 0
  if (isPromotion(move)) {
    gain += PROMOTION_GAIN[mover]
    mover += 8
  }
  collectAttackers(board, to, from)
  const mine = turn === 1 ? own : other
  const theirs = turn === 1 ? other : own
  mine.sort((a, b) => EXCHANGE[a] - EXCHANGE[b])
  theirs.sort((a, b) => EXCHANGE[a] - EXCHANGE[b])
  return gain - recapture(theirs, 0, mine, 0, EXCHANGE[mover])
}

/** 取れば value を得る側の、得の大きさ（取らなければ 0） */
function recapture(
  side: readonly number[],
  i: number,
  rival: readonly number[],
  j: number,
  value: number
): number {
  if (i >= side.length) return 0
  return Math.max(0, value - recapture(rival, j, side, i + 1, EXCHANGE[side[i]]))
}

/** sq に利く駒を、先手は own、後手は other に集める。後ろから利く飛び道具も入れる */
function collectAttackers({ cells }: DeepBoard, sq: number, except: number): void {
  own.length = 0
  other.length = 0
  for (let d = 0; d < 8; d += 1) {
    const step = DIRECTIONS[d]
    const back = 1 << (7 - d)
    let at = sq + step
    let near = true
    while (cells[at] !== 99) {
      const code = cells[at]
      if (code !== 0 && at !== except) {
        const reach = near ? STEPS[code + 16] | SLIDES[code + 16] : SLIDES[code + 16]
        if (!(reach & back)) break
        if (code > 0) own.push(code)
        else other.push(-code)
      }
      near = false
      at += step
    }
  }
  for (const side of [1, -1]) {
    const behind = sq + 22 * side
    for (const at of [behind - 1, behind + 1]) {
      if (at !== except && cells[at] === KNIGHT * side) (side === 1 ? own : other).push(KNIGHT)
    }
  }
}

export function searchDeep(position: Position, limits: SearchLimits, past?: Past): SearchResult {
  const margin = limits.margin ?? 0
  const board = new DeepBoard(position)
  const tries = (trial: DeepTrial): boolean => limits.trials?.includes(trial) ?? false
  const allowsOneReturn = tries('repetition')
  const punishesOnlyTried = tries('history')
  const terms = termsOf(limits.trials ?? [])
  const exchangeGain = tries('exchange') ? exchangeGainInOrder : exchangeGainAtOnce
  const kernel = kernelFor(limits)
  let nodes = 0
  let isLate = false
  let canStop = false
  let maxDepth = 1
  const killers = new Int32Array((MAX_PLY + 2) * 2)
  const table = kernel ? NO_MEMORY : (limits.memory ?? (sharedMemory ??= new SearchMemory()))
  const carries = tries('carry') && limits.memory !== undefined
  if (carries && !limits.continues) table.now += 1
  else if (!kernel && !(limits.continues && (carries || tries('retry')))) table.clear()
  const { now } = table
  /** 千日手で点が決まった回数。増えていれば、その間に読んだ局面の点は手順で変わりうる */
  let cycles = 0
  history.fill(0)

  /** 対局の始めから、いま読んでいる局面までの、見分ける値と王手の有無。偶数番目と奇数番目で手番が違う */
  const lows: number[] = []
  const highs: number[] = []
  const checks: boolean[] = []
  if (past) {
    const replay = new DeepBoard(position)
    for (const entry of past.kifu.slice(-MAX_HISTORY).reverse()) {
      replay.takeBack(entry.move)
      lows.unshift(replay.low)
      highs.unshift(replay.high)
      checks.unshift(replay.isChecked(replay.turn))
    }
  }
  const rootIndex = lows.length

  function countNode(): void {
    nodes += 1
    if (nodes % TIME_CHECK_INTERVAL === 1 && limits.isTimeUp?.()) isLate = true
    if (canStop && (isLate || nodes > (limits.maxNodes ?? Infinity))) throw new LimitReached()
  }

  /** 同じ局面に戻ったときの、手番側の点。戻っていなければ null */
  function cycleScore(index: number, inCheck: boolean): number | null {
    let mine = true
    let theirs = inCheck
    let returns = 0
    for (let i = index - 2; i >= 0; i -= 2) {
      mine = mine && checks[i + 1]
      if (i + 2 !== index) theirs = theirs && checks[i + 2]
      if (lows[i] !== board.low || highs[i] !== board.high) continue
      returns += 1
      // 対局で 1 度出ただけの局面なら、どちらも次から手を変えられる
      if (allowsOneReturn && i < rootIndex && returns === 1) continue
      if (theirs && !mine) return PERPETUAL
      if (mine && !theirs) return -PERPETUAL
      return 0
    }
    return null
  }

  function remember(ply: number, inCheck: boolean): void {
    lows[rootIndex + ply] = board.low
    highs[rootIndex + ply] = board.high
    checks[rootIndex + ply] = inCheck
  }

  /** 点の高い手を start の位置へ持ってくる */
  function selectBest(start: number, end: number): number {
    let best = start
    for (let i = start + 1; i < end; i += 1) if (orderBuffer[i] > orderBuffer[best]) best = i
    const move = moveBuffer[best]
    moveBuffer[best] = moveBuffer[start]
    moveBuffer[start] = move
    const order = orderBuffer[best]
    orderBuffer[best] = orderBuffer[start]
    orderBuffer[start] = order
    return move
  }

  const historyKey = (move: number): number =>
    ((dropOf(move) || Math.abs(board.cells[fromOf(move)])) * board.turn + 16) * CELLS + toOf(move)

  /** 指せる手の数。2 つ見つかれば、そこで数えるのをやめる */
  function countReplies(start: number, end: number, ply: number): number {
    let count = 0
    for (let i = start; i < end && count < 2; i += 1) {
      const move = moveBuffer[i]
      board.make(move)
      if (!board.wasIllegal(move, moveBuffer, (ply + 1) * MOVES_PER_PLY)) count += 1
      board.unmake(move)
    }
    return count
  }

  /** 駒の取り合いが終わるまで読む */
  function quiesce(alphaStart: number, beta: number, ply: number, inCheck: boolean): number {
    countNode()
    if (ply >= MAX_PLY) return evaluateDeep(board, terms)
    let alpha = alphaStart
    let best = -(MATE_SCORE - ply)
    let stand = 0
    if (!inCheck) {
      stand = evaluateDeep(board, terms)
      if (stand >= beta) return stand
      best = stand
      if (stand > alpha) alpha = stand
    }
    const start = ply * MOVES_PER_PLY
    const end = board.generate(moveBuffer, start, inCheck ? 'useful' : 'captures')
    for (let i = start; i < end; i += 1) {
      const move = moveBuffer[i]
      const target = Math.abs(board.cells[toOf(move)])
      const mover = Math.abs(board.cells[fromOf(move)])
      orderBuffer[i] = target
        ? EXCHANGE[target] * 8 - EXCHANGE[mover] / 8
        : isPromotion(move)
          ? PROMOTION_GAIN[mover]
          : inCheck
            ? history[historyKey(move)] - 100_000
            : 0
    }
    for (let i = start; i < end; i += 1) {
      const move = selectBest(i, end)
      if (!inCheck) {
        const gain =
          EXCHANGE[Math.abs(board.cells[toOf(move)])] +
          (isPromotion(move) ? PROMOTION_GAIN[Math.abs(board.cells[fromOf(move)])] : 0)
        // 取っても届かない手と、取り返されて損をする手は読まない
        if (stand + gain + 150 <= alpha) continue
        if (exchangeGain(board, move) < 0) continue
      }
      const check = board.givesCheck(move)
      board.make(move)
      if (board.wasIllegal(move, moveBuffer, (ply + 1) * MOVES_PER_PLY)) {
        board.unmake(move)
        continue
      }
      const score = -quiesce(-beta, -alpha, ply + 1, check)
      board.unmake(move)
      if (score > best) {
        best = score
        if (score > alpha) alpha = score
        if (alpha >= beta) break
      }
    }
    return best
  }

  function negamax(
    depth: number,
    alphaStart: number,
    betaStart: number,
    ply: number,
    inCheck: boolean,
    canPass: boolean
  ): number {
    const cycle = cycleScore(rootIndex + ply, inCheck)
    if (cycle !== null) {
      cycles += 1
      return cycle
    }
    if (depth <= 0) return quiesce(alphaStart, betaStart, ply, inCheck)
    countNode()
    if (ply >= MAX_PLY) return evaluateDeep(board, terms)
    remember(ply, inCheck)
    // すでに見つけた詰みより短くならないなら、読まない
    let alpha = Math.max(alphaStart, -(MATE_SCORE - ply))
    const beta = Math.min(betaStart, MATE_SCORE - ply - 1)
    if (alpha >= beta) return alpha

    const isPv = beta - alpha > 1
    const slot = board.low & (TABLE_SIZE - 1)
    const cyclesBefore = cycles
    let tableBest = 0
    if (table.kind[slot] && table.high[slot] === board.high) {
      tableBest = table.move[slot]
      const isUsable = table.age[slot] === now || table.byCycle[slot] === 0
      if (!isPv && isUsable && table.depth[slot] >= depth) {
        let score = table.score[slot]
        if (score > MATE_SCORE / 2) score -= ply
        else if (score < -MATE_SCORE / 2) score += ply
        const kind = table.kind[slot]
        if (kind === EXACT || (kind === LOWER ? score >= beta : score <= alpha)) {
          cycles += table.byCycle[slot]
          return score
        }
      }
    }

    const stand = inCheck ? -Infinity : evaluateDeep(board, terms)
    if (!isPv && !inCheck && Math.abs(beta) < MATE_SCORE / 2) {
      // 十分に勝っているので、浅い読みでは覆らない
      if (depth <= 4 && stand - 130 * depth >= beta) return stand
      // 1 手パスしても勝っているなら、指せばもっとよい
      if (canPass && depth >= 3 && stand >= beta) {
        board.switchTurn()
        const reduced = depth - 3 - Math.trunc(depth / 4)
        const score = -negamax(reduced, -beta, -beta + 1, ply + 1, false, false)
        board.switchTurn()
        if (score >= beta) return score > MATE_SCORE / 2 ? beta : score
      }
    }

    const start = ply * MOVES_PER_PLY
    const end = board.generate(moveBuffer, start, 'useful')
    for (let i = start; i < end; i += 1) {
      const move = moveBuffer[i]
      const target = Math.abs(board.cells[toOf(move)])
      if (move === tableBest) orderBuffer[i] = 1 << 30
      else if (target || isPromotion(move)) {
        const gain = exchangeGain(board, move)
        orderBuffer[i] = gain >= 0 ? 1_000_000 + gain : gain - 100_000
      } else if (move === killers[ply * 2]) orderBuffer[i] = 900_000
      else if (move === killers[ply * 2 + 1]) orderBuffer[i] = 800_000
      else orderBuffer[i] = history[historyKey(move)]
    }

    const hasOneReply = inCheck && countReplies(start, end, ply) === 1
    let best = -Infinity
    let bestMove = 0
    let searched = 0
    let triedEnd = start
    for (let i = start; i < end; i += 1) {
      const move = selectBest(i, end)
      const isQuiet = board.cells[toOf(move)] === 0 && !isPromotion(move)
      const check = board.givesCheck(move)
      const canSkip = searched > 0 && !inCheck && !check && best > -MATE_SCORE / 2
      if (canSkip && isQuiet && !isPv && depth <= 4) {
        if (searched >= 6 + depth * depth * 3) continue
        if (stand + 120 + 130 * depth <= alpha) continue
      }
      if (canSkip && depth <= 3 && orderBuffer[i] < -100_000) continue
      // ただで取られる所へ打つ・動かす手は、浅い読みでは試さない
      if (canSkip && isQuiet && depth <= 3 && exchangeGain(board, move) < 0) continue
      const key = historyKey(move)
      const extendsCheck = check && exchangeGain(board, move) >= 0
      board.make(move)
      if (board.wasIllegal(move, moveBuffer, (ply + 1) * MOVES_PER_PLY)) {
        board.unmake(move)
        continue
      }
      searched += 1
      const next = depth - 1 + ((extendsCheck || hasOneReply) && ply < maxDepth * 2 ? 1 : 0)
      let score: number
      if (searched === 1) {
        score = -negamax(next, -beta, -alpha, ply + 1, check, true)
      } else {
        let reduction = 0
        if (depth >= 3 && searched > 3 && isQuiet && !check) {
          reduction = REDUCTIONS[Math.min(63, depth)][Math.min(63, searched)]
          if (isPv || inCheck) reduction -= 1
          if (orderBuffer[i] >= 800_000 || history[key] > HISTORY_LIMIT / 4) reduction -= 1
          reduction = Math.max(0, Math.min(reduction, next - 1))
        }
        score = -negamax(next - reduction, -alpha - 1, -alpha, ply + 1, check, true)
        if (score > alpha && reduction > 0) {
          score = -negamax(next, -alpha - 1, -alpha, ply + 1, check, true)
        }
        if (score > alpha && score < beta) {
          score = -negamax(next, -beta, -alpha, ply + 1, check, true)
        }
      }
      board.unmake(move)
      if (score > best) {
        best = score
        bestMove = move
        if (score > alpha) alpha = score
        if (alpha >= beta) {
          if (isQuiet) {
            if (killers[ply * 2] !== move) {
              killers[ply * 2 + 1] = killers[ply * 2]
              killers[ply * 2] = move
            }
            const bonus = Math.min(1200, depth * depth * 16)
            reward(key, bonus)
            for (let j = start; j < triedEnd; j += 1) reward(triedBuffer[j], -bonus)
            for (let j = start; !punishesOnlyTried && j < i; j += 1) {
              const tried = moveBuffer[j]
              if (board.cells[toOf(tried)] === 0 && !isPromotion(tried)) {
                reward(historyKey(tried), -bonus)
              }
            }
          }
          break
        }
      }
      if (punishesOnlyTried && isQuiet) {
        triedBuffer[triedEnd] = key
        triedEnd += 1
      }
    }
    if (searched === 0) return -(MATE_SCORE - ply)

    // この手番で読んだ、別の局面の深い読みは残す
    const isKept =
      carries &&
      table.kind[slot] !== 0 &&
      table.age[slot] === now &&
      table.high[slot] !== board.high &&
      table.depth[slot] > depth
    if (isKept) return best
    table.high[slot] = board.high
    table.move[slot] = bestMove
    table.depth[slot] = depth
    table.age[slot] = now
    table.byCycle[slot] = cycles > cyclesBefore ? 1 : 0
    table.kind[slot] = best >= beta ? LOWER : best > alphaStart ? EXACT : UPPER
    table.score[slot] =
      best > MATE_SCORE / 2 ? best + ply : best < -MATE_SCORE / 2 ? best - ply : best
    return best
  }

  function reward(key: number, bonus: number): void {
    history[key] += bonus - Math.trunc((history[key] * Math.abs(bonus)) / HISTORY_LIMIT)
  }

  interface Root {
    readonly command: SearchResult['candidates'][number]['command']
    readonly move: number
    readonly check: boolean
    readonly fixed: number | null
    score: number
  }
  const roots: Root[] = listLegalMoves(position)
    .filter((command) => !limits.exclude?.some((excluded) => sameCommand(excluded, command)))
    .map((command) => {
      const move = encodeCommand(command)
      return {
        command,
        move,
        check: board.givesCheck(move),
        fixed: past
          ? repetitionScore(applyCommand(position, command), command, position, past)
          : null,
        score: exchangeGain(board, move)
      }
    })
    .sort((a, b) => b.score - a.score)
  if (roots.length === 0) return { candidates: [], depth: 0, nodes }

  remember(0, board.isChecked(board.turn))
  /** 最初の手の先を読む部分。WebAssembly の版が使えれば、そちらに任せる。答えはどちらも同じ */
  const reader: KernelSearch = kernel?.search(
    board,
    { lows, highs, checks, rootIndex },
    limits
  ) ?? {
    make: (move) => board.make(move),
    unmake: (move) => board.unmake(move),
    setDepth: (depth) => {
      maxDepth = depth
    },
    allowStop: () => {
      canStop = true
    },
    read: (depth, alpha, beta, inCheck) => negamax(depth, alpha, beta, 1, inCheck, true),
    isLate: () => isLate,
    nodes: () => nodes
  }
  let finished = 0
  /** 読み終えた手。深さの途中でやめたときも、先頭の手を読み終えていれば使う */
  let ranked: Root[] = roots
  let reading: Root[] = []
  try {
    for (let depth = 1; depth <= Math.min(limits.depth, MAX_PLY - 8); depth += 1) {
      reader.setDepth(depth)
      reading = []
      let best = -Infinity
      for (const [index, root] of ranked.entries()) {
        const alpha = Math.max(-MATE_SCORE, best - margin - 1)
        let score = root.fixed
        if (score === null) {
          reader.make(root.move)
          const next = depth - 1
          // -0 を残さないよう、0 から引く
          const read = (d: number, high: number) => 0 - reader.read(d, -high, -alpha, root.check)
          if (index === 0) score = read(next, MATE_SCORE)
          else {
            const isQuiet = dropOf(root.move) !== 0 || root.score < best - 200
            const reduction = index > 6 && depth >= 4 && isQuiet && !root.check ? 1 : 0
            score = read(next - reduction, alpha + 1)
            if (score > alpha) score = read(next, MATE_SCORE)
          }
          reader.unmake(root.move)
        }
        best = Math.max(best, score)
        reading.push({ ...root, score })
      }
      ranked = [...reading].sort((a, b) => b.score - a.score)
      finished = depth
      reader.allowStop()
      // 詰みが見つかったら、それ以上深く読んでも結果は変わらない
      if (reader.isLate() || Math.abs(best) > MATE_SCORE / 2) break
    }
  } catch (error) {
    if (!(error instanceof LimitReached)) throw error
    if (reading.length > 0) ranked = [...reading].sort((a, b) => b.score - a.score)
  }
  return {
    candidates: ranked
      .filter(({ score }) => score >= ranked[0].score - margin)
      .map(({ command, score }) => ({ command, score })),
    depth: finished,
    nodes: reader.nodes()
  }
}
