/**
 * CPU を、USI に対応したほかの将棋ソフトと対局させて、勝率を出す（#205）。手元で測るときだけ使う。
 * 使い方: npx tsx scripts/cpu/versus.ts <ソフトの場所> <段階> <Skill Level> <組の数> [乱数の種] [1 手で調べる局面の数]
 * 1 組 = 同じ出だしから、先手と後手を入れ替えた 2 局。勝率は CPU の側から見た値。
 * ソフトの側の乱数は時刻で決まるので、同じ種でも結果は同じにならない。
 */
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { chooseMove, type Thinking } from '../../src/domain/cpu/chooseMove'
import { thinkingOf, type CpuLevel } from '../../src/domain/cpu/levels'
import { createGame, playMove, startGame, type Game } from '../../src/domain/game/game'
import { seededRandom, winRate, type MatchStats } from './match'
import { parseUsiMove, usiPosition } from './usi'

const MAX_PLIES = 256
const OPENING_PLIES = 8
const OPENING: Thinking = { depth: 1, quiescence: true, noise: 50 }
/** 返事がないときに、待つのをやめる時間 */
const REPLY_LIMIT_MS = 30_000

interface Engine {
  /** 命令を送り、決まった語で始まる行が返るのを待つ */
  ask(commands: readonly string[], until: string): Promise<string>
  quit(): void
}

function startEngine(path: string): Engine {
  const child = spawn(path, [], { stdio: ['pipe', 'pipe', 'inherit'] })
  let waiting: { until: string; done: (line: string) => void; fail: (e: Error) => void } | null =
    null
  const failAll = (error: Error) => waiting?.fail(error)
  child.on('error', failAll)
  child.on('exit', (code) => failAll(new Error(`ソフトが終わった: ${code}`)))
  createInterface({ input: child.stdout }).on('line', (line) => {
    if (line.split(' ')[0] === waiting?.until) waiting.done(line)
  })
  return {
    ask: (commands, until) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          child.kill()
          reject(new Error(`返事がない: ${commands.at(-1)}`))
        }, REPLY_LIMIT_MS)
        const settle = () => {
          clearTimeout(timer)
          waiting = null
        }
        waiting = {
          until,
          done: (line) => (settle(), resolve(line)),
          fail: (error) => (settle(), reject(error))
        }
        child.stdin.write(`${commands.join('\n')}\n`)
      }),
    quit: () => child.stdin.end('quit\n')
  }
}

function cpuStep(game: Game, random: () => number, thinking: Thinking): Game {
  const command = chooseMove(game.position, random, thinking, game)
  const result = command && playMove(game, command)
  if (!result?.ok) throw new Error('CPU が指せない手を選びました')
  return result.game
}

export interface VersusStats extends MatchStats {
  /** ソフトが投了した、またはこのアプリでは指せない手を返した対局の数（どちらも CPU の勝ち） */
  engineResigned: number
  engineIllegal: string[]
}

const now = () => performance.now()

export async function playVersus(
  path: string,
  thinking: Thinking,
  skill: number,
  pairs: number,
  seed: number,
  nodes: number
): Promise<VersusStats> {
  const random = seededRandom(seed)
  const stats: VersusStats = {
    games: 0,
    points: 0,
    draws: 0,
    plies: 0,
    slowest: { a: 0, b: 0 },
    thinkingMs: { a: 0, b: 0 },
    moves: { a: 0, b: 0 },
    engineResigned: 0,
    engineIllegal: []
  }
  const engine = startEngine(path)
  try {
    await engine.ask(['usi'], 'usiok')
    await engine.ask([`setoption name Skill_Level value ${skill}`, 'isready'], 'readyok')
    for (let pair = 0; pair < pairs; pair += 1) {
      let opening = startGame(createGame())
      while (opening.kifu.length < OPENING_PLIES && opening.status === 'playing') {
        opening = cpuStep(opening, random, OPENING)
      }
      for (const sideOfCpu of ['sente', 'gote'] as const) {
        await engine.ask(['usinewgame', 'isready'], 'readyok')
        let game = opening
        let engineLost = false
        while (!engineLost && game.status === 'playing' && game.kifu.length < MAX_PLIES) {
          const who = game.position.turn === sideOfCpu ? 'a' : 'b'
          const started = now()
          if (who === 'a') {
            game = cpuStep(game, random, thinking)
          } else {
            const reply = await engine.ask([usiPosition(game), `go nodes ${nodes}`], 'bestmove')
            const text = reply.split(' ')[1]
            const command = parseUsiMove(text)
            const result = command && playMove(game, command)
            if (result?.ok) game = result.game
            else {
              engineLost = true
              if (text === 'resign') stats.engineResigned += 1
              else stats.engineIllegal.push(`${usiPosition(game)} → ${text}`)
            }
          }
          const ms = now() - started
          stats.slowest[who] = Math.max(stats.slowest[who], ms)
          stats.thinkingMs[who] += ms
          stats.moves[who] += 1
        }
        const winner = engineLost
          ? sideOfCpu
          : game.status === 'finished'
            ? game.result.winner
            : null
        stats.games += 1
        stats.plies += game.kifu.length
        if (winner === null) stats.draws += 1
        stats.points += winner === null ? 0.5 : winner === sideOfCpu ? 1 : 0
      }
    }
  } finally {
    engine.quit()
  }
  return stats
}

if (/versus\.[cm]?[jt]s$/.test(process.argv[1] ?? '')) {
  const [path, level, skill, pairs, seed = '1', nodes = '100000'] = process.argv.slice(2)
  const stats = await playVersus(
    path,
    thinkingOf(Number(level) as CpuLevel),
    Number(skill),
    Number(pairs),
    Number(seed),
    Number(nodes)
  )
  console.log(
    JSON.stringify({ level: +level, skill: +skill, nodes: +nodes, ...winRate(stats), ...stats })
  )
}
