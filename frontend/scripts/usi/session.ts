/**
 * USI のソフトとしての受け答え（#263）。将棋所などの画面から来る命令を 1 行ずつ受け取る。
 * 決まりの説明は docs/usi-protocol.md
 */
import type { CpuChoice } from '../../src/application/ports/cpuPlayer'
import type { PlayerClockLimit } from '../../src/domain/clock/types'
import { CPU_LEVELS, type CpuLevel } from '../../src/domain/cpu/levels'
import { createGame, playMove, startGame, type Game } from '../../src/domain/game/game'
import { parseUsiMove, toUsiMove } from '../cpu/usi'

const DEFAULT_LEVEL: CpuLevel = 5

export interface ThinkRequest {
  readonly game: Game
  readonly level: CpuLevel
  /** 手番の側の残り時間。時間制限がなければ null */
  readonly limit: PlayerClockLimit | null
}

interface Thinking {
  readonly choice: Promise<CpuChoice | null>
  /** 読むのをやめさせる。choice は、その時の手で終わる */
  stop(): void
}

interface Ports {
  /** 画面へ 1 行を返す */
  send(line: string): void
  /** 人が読む記録。画面への返事には混ぜない */
  note(line: string): void
  think(request: ThinkRequest): Thinking
}

/** 平手の開始からの手順を、局面にする。読めなければ理由を投げる */
function readPosition([kind, moves, ...codes]: readonly string[]): Game {
  if (kind !== 'startpos') throw new Error('平手の開始からの手順だけを読める')
  if (moves !== undefined && moves !== 'moves') throw new Error(`読めない局面: ${moves}`)
  return codes.reduce((game, code) => {
    const command = parseUsiMove(code)
    const next = command && playMove(game, command)
    if (!next?.ok) throw new Error(`指せない手: ${code}`)
    return next.game
  }, startGame(createGame()))
}

/** go の後の「名前 数字」から、手番の側の残り時間を出す */
function readLimit(words: readonly string[], turn: 'sente' | 'gote'): PlayerClockLimit | null {
  const seconds = (name: string): number => {
    const value = Number(words[words.indexOf(name) + 1])
    return words.includes(name) && value > 0 ? value / 1000 : 0
  }
  const mainLeft = seconds(turn === 'sente' ? 'btime' : 'wtime')
  const byoyomi = seconds('byoyomi')
  if (mainLeft === 0 && byoyomi === 0) return null
  return { mainLeft, byoyomiLeft: byoyomi || null, inByoyomi: mainLeft === 0 }
}

/** 命令を 1 行ずつ渡す関数を作る */
export function createSession({ send, note, think }: Ports): (line: string) => void {
  let level = DEFAULT_LEVEL
  /** 読めない局面を受け取ったら null */
  let game: Game | null = startGame(createGame())
  /** 考えている途中の手番。対局が終わったら捨てて、答えを返さない */
  let current: { stop(): void } | null = null

  const go = (words: readonly string[]) => {
    if (words[0] === 'mate') return send('checkmate notimplemented')
    if (current) return note('考えている途中の go は無視する')
    if (!game || game.status === 'finished') return send('bestmove resign')

    const { choice, stop } = think({ game, level, limit: readLimit(words, game.position.turn) })
    let release = () => {}
    // go infinite では、stop が来るまで手を返さない決まり
    const released = words.includes('infinite')
      ? new Promise<void>((resolve) => (release = resolve))
      : Promise.resolve()
    const turn = { stop: () => (stop(), release()) }
    current = turn
    const finish = (answer: string) => {
      if (current !== turn) return
      current = null
      send(`bestmove ${answer}`)
    }
    Promise.all([choice, released]).then(
      ([answer]) => finish(!answer || answer === 'resign' ? 'resign' : toUsiMove(answer)),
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
        return send('usiok')
      case 'isready':
        return send('readyok')
      case 'setoption': {
        const [, name, , value] = words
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
