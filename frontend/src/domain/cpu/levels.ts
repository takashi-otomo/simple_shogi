/** CPU の難易度。数字が大きいほど強い。強さの測り方と結果は docs/cpu-player.md */
import type { Thinking } from './chooseMove'

export type CpuLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10

export const CPU_LEVELS: readonly CpuLevel[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

/** 段階ごとの考え方。隣り合う段階を対局させて決めた */
const THINKING: Readonly<Record<CpuLevel, Thinking>> = {
  // 1 手だけ読み、取り返されることに気づかない
  1: { depth: 1, quiescence: false, noise: 2000 },
  2: { depth: 1, quiescence: false, noise: 700 },
  // 駒の取り合いを読む
  3: { depth: 1, quiescence: true, noise: 2500, maxNodes: 5_000 },
  4: { depth: 1, quiescence: true, noise: 1200, maxNodes: 5_000 },
  5: { depth: 1, quiescence: true, noise: 500, maxNodes: 5_000 },
  6: { depth: 1, quiescence: true, noise: 80, maxNodes: 5_000 },
  // 相手の返し手まで読む
  7: { depth: 2, quiescence: true, noise: 150, maxNodes: 10_000 },
  8: {
    depth: 2,
    quiescence: true,
    noise: 20,
    maxNodes: 10_000,
    mate: { plies: 3, maxNodes: 1_000 }
  },
  9: {
    depth: 3,
    quiescence: true,
    noise: 20,
    maxNodes: 20_000,
    mate: { plies: 3, maxNodes: 2_000 }
  },
  10: {
    depth: 5,
    quiescence: true,
    noise: 10,
    maxNodes: 60_000,
    mate: { plies: 5, maxNodes: 4_000 }
  }
}

export const thinkingOf = (level: CpuLevel): Thinking => THINKING[level]
