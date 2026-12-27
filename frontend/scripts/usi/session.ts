/**
 * USI のソフトとしての受け答え（#263）。将棋所などの画面から来る命令を 1 行ずつ受け取る。
 * 決まりの説明は docs/usi-protocol.md
 */
import type { CpuChoice } from '../../src/application/ports/cpuPlayer'
import type { PlayerClockLimit } from '../../src/domain/clock/types'
import { CPU_LEVELS, type CpuLevel } from '../../src/domain/cpu/levels'
import type { Reading } from '../../src/domain/cpu/chooseMove'
import { MATE_SCORE } from '../../src/domain/cpu/search'
import { availableStyles, CPU_STYLES, type CpuStyle } from '../../src/domain/cpu/style'
import {
  createGame,
  createGameFrom,
  playMove,
  startGame,
  type Game
} from '../../src/domain/game/game'
import { HANDICAPS, handicapPosition } from '../../src/domain/shogi/handicap'
import { positionKey } from '../../src/domain/shogi/repetition'
import { parseSfen } from '../cpu/sfen'
import { parseUsiMove, toUsiMove } from '../cpu/usi'

const DEFAULT_LEVEL: CpuLevel = 5
/** 設定 Style で、戦法のクセを付けないときの値 */
const NO_STYLE = 'none'

export interface ThinkRequest {
  readonly game: Game
  readonly level: CpuLevel
  readonly style: CpuStyle | null
  /** 手番の側の残り時間。時間制限がなければ null */
  readonly limit: PlayerClockLimit | null
}

export interface ThinkReply {
  readonly choice: CpuChoice | null
  /** 選んだ手の読みと、かかった時間（ミリ秒）。手を選ばなければ null */
  readonly reading: (Reading & { readonly ms: number }) | null
}

interface Thinking {
  readonly reply: Promise<ThinkReply>
  /** 読むのをやめさせる。reply は、その時の手で終わる */
  stop(): void
}

interface Ports {
  /** 画面へ 1 行を返す */
  send(line: string): void
  /** 人が読む記録。画面への返事には混ぜない */
  note(line: string): void
  think(request: ThinkRequest): Thinking
}

/** 平手か駒落ちの始めの局面なら、その対局にする。ほかは、途中の局面から始める */
function gameFromSfen(sfen: string): Game {
  const position = parseSfen(sfen)
  const key = positionKey(position)
  const handicap = [null, ...HANDICAPS].find((h) => positionKey(handicapPosition(h)) === key)
  return handicap === undefined ? createGameFrom(position) : startGame(createGame(handicap))
}

/** 始めの局面と、そこからの手順を、いまの局面にする。読めなければ理由を投げる */
function readPosition(words: readonly string[]): Game {
  const [kind] = words
  if (kind !== 'startpos' && kind !== 'sfen') throw new Error(`読めない局面: ${kind}`)
  const start = words.includes('moves') ? words.indexOf('moves') : words.length
  const begun =
    kind === 'sfen' ? gameFromSfen(words.slice(1, start).join(' ')) : startGame(createGame())
  const [moves, ...codes] = kind === 'sfen' ? words.slice(start) : words.slice(1)
  if (moves !== undefined && moves !== 'moves') throw new Error(`読めない局面: ${moves}`)
  return codes.reduce((game, code) => {
    const command = parseUsiMove(code)
    const next = command && playMove(game, command)
    if (!next?.ok) throw new Error(`指せない手: ${code}`)
    return next.game
  }, begun)
}

/** この対局で使える戦法か。途中の局面から始めたときは、駒組みの手順が合わないので使わない */
function usableStyle({ handicap, position, positionHistory }: Game, style: CpuStyle | null) {
  const isFromStart = positionHistory[0] === positionKey(handicapPosition(handicap))
  if (!style || !isFromStart) return null
  return availableStyles(handicap, position.turn).includes(style) ? style : null
}

/** 途中の読みを伝える 1 行。形勢は歩 1 枚 = 100、詰みは手数（負けなら負の数）で書く */
function infoLine({ depth, nodes, score, line, ms }: NonNullable<ThinkReply['reading']>): string {
  const plies = MATE_SCORE - Math.abs(score)
  const value =
    plies < MATE_SCORE / 2 ? `mate ${score > 0 ? plies : -plies}` : `cp ${Math.round(score)}`
  const pv = line.map(toUsiMove).join(' ')
  return `info depth ${depth} nodes ${nodes} time ${ms} score ${value} pv ${pv}`
}

/** go の後の「名前 数字」から、手番の側の残り時間を出す */
function readLimit(words: readonly string[], turn: 'sente' | 'gote'): PlayerClockLimit | null {
  const seconds = (name: string): number => {
    const value = Number(words[words.indexOf(name) + 1])
    return words.includes(name) && value > 0 ? value / 1000 : 0
  }
  const mainLeft = seconds(turn === 'sente' ? 'btime' : 'wtime')
  // 1 手ごとに足す時間は、btime・wtime に入っていない。秒読みと同時には来ない
  const byoyomi = seconds('byoyomi') || seconds(turn === 'sente' ? 'binc' : 'winc')
  if (mainLeft === 0 && byoyomi === 0) return null
  return { mainLeft, byoyomiLeft: byoyomi || null, inByoyomi: mainLeft === 0 }
}

/** 命令を 1 行ずつ渡す関数を作る */
export function createSession({ send, note, think }: Ports): (line: string) => void {
  let level = DEFAULT_LEVEL
  let style: CpuStyle | null = null
  /** 読めない局面を受け取ったら null */
  let game: Game | null = startGame(createGame())
  /** 考えている途中の手番。対局が終わったら捨てて、答えを返さない */
  let current: { stop(): void } | null = null

  const go = (words: readonly string[]) => {
    if (words[0] === 'mate') return send('checkmate notimplemented')
    if (current) return note('考えている途中の go は無視する')
    if (!game || game.status === 'finished') return send('bestmove resign')

    const { reply, stop } = think({
      game,
      level,
      style: usableStyle(game, style),
      limit: readLimit(words, game.position.turn)
    })
    let release = () => {}
    // go infinite では、stop が来るまで手を返さない決まり
    const released = words.includes('infinite')
      ? new Promise<void>((resolve) => (release = resolve))
      : Promise.resolve()
    const turn = { stop: () => (stop(), release()) }
    current = turn
    const finish = (answer: string, reading: ThinkReply['reading'] = null) => {
      if (current !== turn) return
      current = null
      if (reading) send(infoLine(reading))
      send(`bestmove ${answer}`)
    }
    Promise.all([reply, released]).then(
      ([{ choice, reading }]) =>
        finish(!choice || choice === 'resign' ? 'resign' : toUsiMove(choice), reading),
      (error: Error) => {
        note(`考えられない: ${error.message}`)
        finish('resign')
      }
    )
  }

  const abandon = () => {
    current?.stop()
    current = null
  }

  return (line) => {
    const [command, ...words] = line.trim().split(/\s+/)
    switch (command) {
      case 'usi':
        send('id name simple_shogi CPU')
        send('id author simple_shogi')
        send(
          `option name Level type spin default ${DEFAULT_LEVEL} min ${CPU_LEVELS[0]} max ${CPU_LEVELS.at(-1)}`
        )
        send(
          `option name Style type combo default ${NO_STYLE}${[NO_STYLE, ...CPU_STYLES].map((name) => ` var ${name}`).join('')}`
        )
        return send('usiok')
      case 'isready':
        return send('readyok')
      case 'setoption': {
        const [, name, , value] = words
        if (name === 'Style') {
          const picked = CPU_STYLES.find((candidate) => candidate === value)
          if (!picked && value !== NO_STYLE) return note(`ない戦法: ${value}`)
          style = picked ?? null
          return
        }
        if (name !== 'Level') return
        const chosen = CPU_LEVELS.find((candidate) => candidate === Number(value))
        if (!chosen) return note(`ない段階: ${value}`)
        level = chosen
        return
      }
      case 'position':
        try {
          game = readPosition(words)
        } catch (error) {
          game = null
          note((error as Error).message)
        }
        return
      case 'go':
        return go(words)
      case 'stop':
        return current?.stop()
      case 'usinewgame':
      case 'gameover':
      case 'quit':
        return abandon()
    }
  }
}
