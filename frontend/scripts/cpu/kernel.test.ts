import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { chooseMove, type Reading, type Thinking } from '../../src/domain/cpu/chooseMove'
import { kernelFor, setDeepKernel } from '../../src/domain/cpu/deep/kernel'
import { findMateDeep } from '../../src/domain/cpu/deep/mate'
import { searchDeep } from '../../src/domain/cpu/deep/search'
import { applyCommand, listLegalMoves } from '../../src/domain/cpu/legalMoves'
import { deepThinking } from '../../src/domain/cpu/levels'
import type { SearchLimits } from '../../src/domain/cpu/search'
import { createGame, playMove, startGame, type Game } from '../../src/domain/game/game'
import { TSUME_PROBLEMS } from '../../src/domain/tsume/problems'
import { tsumePosition } from '../../src/domain/tsume/tsume'
import { loadDeepKernel } from '../../src/infrastructure/cpu/deepKernel'
import { hand, makePosition } from '../../src/test/fixtures'
import { installKernelFromFile } from './kernel'
import { seededRandom } from './match'

const SOURCES = join(import.meta.dirname, '../../wasm')

afterEach(() => setDeepKernel(null))

/** 同じことを、TypeScript の版と WebAssembly の版で行う */
function both<T>(run: () => T): readonly [T, T] {
  setDeepKernel(null)
  const script = run()
  installKernelFromFile()
  const wasm = run()
  setDeepKernel(null)
  return [script, wasm]
}

/** 時間切れかを何回たずねたかも数える。サーバーは、この回数で読むのをやめた所を確かめる */
function counted(stopAt = Infinity) {
  let count = 0
  return {
    isTimeUp: () => {
      count += 1
      return count >= stopAt
    },
    count: () => count
  }
}

/** 決まった乱数で指した対局を、every 手ごとに切り出す */
function games(seed: number, plies: number, every: number, thinking: Thinking): Game[] {
  const random = seededRandom(seed)
  const found: Game[] = []
  let game = startGame(createGame())
  while (game.status === 'playing' && game.kifu.length <= plies) {
    if (game.kifu.length % every === 0) found.push(game)
    const command = chooseMove(game.position, random, thinking, game)
    const played = command && playMove(game, command)
    if (!played?.ok) break
    game = played.game
  }
  return found
}
const QUICK: Thinking = { depth: 1, quiescence: false, noise: 700 }
const SAMPLES = [1, 2, 3].flatMap((seed) => games(seed, 120, 12, QUICK))

it('WebAssembly は、いまのソースから作ってある（違えば npm run wasm:build）', () => {
  const source = readFileSync(join(SOURCES, 'deep_search.rs'))
  const built = readFileSync(join(SOURCES, 'deep_search.sha256'), 'utf8').trim()
  expect(createHash('sha256').update(source).digest('hex')).toBe(built)
})

describe('TypeScript の版と WebAssembly の版が、まったく同じ答えになる', () => {
  const search = (game: Game, limits: Partial<SearchLimits>, stopAt?: number) => {
    const time = counted(stopAt)
    const result = searchDeep(
      game.position,
      { depth: 40, quiescence: true, isTimeUp: time.isTimeUp, ...limits },
      game
    )
    return { result, asked: time.count() }
  }

  it('対局の途中の局面で、手・点・深さ・局面の数が同じ', () => {
    expect(SAMPLES.length).toBeGreaterThan(20)
    for (const game of SAMPLES) {
      const [script, wasm] = both(() => search(game, { maxNodes: 6_000, margin: 60 }))
      expect(wasm, `${game.kifu.length} 手目`).toEqual(script)
    }
  }, 60_000)

  it('長く読んでも同じ', () => {
    const [script, wasm] = both(() => search(SAMPLES[4], { maxNodes: 150_000 }))
    expect(wasm).toEqual(script)
  }, 60_000)

  it('時間切れでやめる所と、調べない手があるときも同じ', () => {
    for (const game of SAMPLES.slice(0, 12)) {
      const exclude = listLegalMoves(game.position).slice(0, 5)
      for (const stopAt of [1, 7, 40]) {
        const [script, wasm] = both(() => search(game, { maxNodes: 6_000, exclude }, stopAt))
        expect(wasm).toEqual(script)
      }
    }
  }, 60_000)

  it('同じ局面を繰り返した対局でも同じ', () => {
    const start = startGame(createGame())
    const cycle = [
      { from: { row: 8, col: 3 }, to: { row: 7, col: 3 } },
      { from: { row: 0, col: 3 }, to: { row: 1, col: 3 } },
      { from: { row: 7, col: 3 }, to: { row: 8, col: 3 } },
      { from: { row: 1, col: 3 }, to: { row: 0, col: 3 } }
    ]
    let game = start
    for (const move of [...cycle, ...cycle, ...cycle.slice(0, 3)]) {
      const played = playMove(game, { kind: 'move', ...move })
      if (!played.ok) throw new Error(played.reason)
      game = played.game
      const [script, wasm] = both(() => search(game, { maxNodes: 6_000, margin: 200 }))
      expect(wasm).toEqual(script)
    }
  }, 60_000)

  it('詰将棋で、手順と局面の数が同じ', () => {
    for (const problem of TSUME_PROBLEMS) {
      const position = tsumePosition(problem)
      for (const [plies, stopAt] of [
        [3, Infinity],
        [7, Infinity],
        [7, 9]
      ]) {
        const [script, wasm] = both(() => {
          const { isTimeUp, count } = counted(stopAt)
          const result = findMateDeep(position, { plies, maxNodes: 20_000, isTimeUp })
          const hint = result.kind === 'mate' ? result.line[0] : listLegalMoves(position)[0]
          const hinted = findMateDeep(position, { plies, maxNodes: 20_000 }, hint)
          return { result, hinted, asked: count() }
        })
        expect(wasm, problem.id).toEqual(script)
      }
    }
  }, 60_000)

  it('対局の途中の局面で、詰みの読みが同じ', () => {
    for (const { position } of SAMPLES) {
      for (const command of [null, ...listLegalMoves(position).slice(0, 8)]) {
        const next = command ? applyCommand(position, command) : position
        const [script, wasm] = both(() => findMateDeep(next, { plies: 5, maxNodes: 2_000 }))
        expect(wasm).toEqual(script)
      }
    }
  }, 60_000)

  it('詰み探しで、覚えられる数の上限を超えても同じ', () => {
    const empty = '・ ・ ・ ・ ・ ・ ・ ・ ・'
    const position = makePosition({
      rows: [
        empty,
        empty,
        '・ ・ ・ ・ v王 ・ ・ ・ ・',
        ...Array<string>(5).fill(empty),
        '^王 ・ ・ ・ ・ ・ ・ ・ ・'
      ],
      senteHand: hand({ rook: 1, bishop: 1, knight: 1 }),
      goteHand: hand({ pawn: 3, gold: 2, silver: 1 })
    })
    const [script, wasm] = both(() => findMateDeep(position, { plies: 13, maxNodes: 5_000_000 }))
    // 上限がなければ 287 万局面で終わる。覚えられない分だけ、同じ局面を読み直して増える
    expect(script.nodes).toBe(3_104_041)
    expect(wasm).toEqual(script)
  }, 60_000)

  it('手を選ぶ所まで通して、同じ対局になる', () => {
    const [script, wasm] = both(() => {
      const readings: Reading[] = []
      const thinking = { ...deepThinking(2_000), onRead: (r: Reading) => readings.push(r) }
      const [last] = games(5, 60, 60, thinking).slice(-1)
      return { kifu: last.kifu.map(({ move }) => move), readings }
    })
    expect(script.kifu.length).toBeGreaterThan(30)
    expect(wasm).toEqual(script)
  }, 60_000)
})

it('試している変更は、WebAssembly の版が組み込まれていても効く', () => {
  const limits: SearchLimits = { depth: 40, quiescence: true, maxNodes: 6_000, trials: ['place'] }
  const [script, wasm] = both(() => searchDeep(SAMPLES[5].position, limits))
  expect(wasm).toEqual(script)
})

describe('WebAssembly を取ってくる', () => {
  const limits: SearchLimits = { depth: 1, quiescence: true }
  const file = () => readFileSync(join(SOURCES, '../src/infrastructure/cpu/deepSearch.wasm'))

  afterEach(() => vi.unstubAllGlobals())

  it('取ってこられたら、WebAssembly の版に替える', async () => {
    vi.stubGlobal('fetch', async () => new Response(file()))
    await loadDeepKernel()
    expect(kernelFor(limits)).not.toBeNull()
  })

  it.each([
    ['つながらない', () => Promise.reject(new Error('offline'))],
    ['見つからない', async () => new Response('', { status: 404 })],
    ['中身が壊れている', async () => new Response('<!doctype html>')]
  ])('%s ときは、TypeScript の版のまま動く', async (_, answer) => {
    vi.stubGlobal('fetch', answer)
    await loadDeepKernel()
    expect(kernelFor(limits)).toBeNull()
  })
})
