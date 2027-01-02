/** CPU の難易度。数字が大きいほど強い。強さの測り方と結果は docs/cpu-player.md */
import type { Thinking } from './chooseMove'

export type StoryLevel =
  1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20
export type CpuLevel = StoryLevel | 21 | 22 | 23 | 24

/** ストーリーの 20 段階。目標と、縛りの進みの数え方もこの範囲 */
export const CPU_LEVELS: readonly StoryLevel[] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20
]
/** その先の段階。24 は、最後の相手のためだけにある（考え方は 23 と同じ） */
export const HIGHER_LEVELS: readonly CpuLevel[] = [21, 22, 23]
/** 最後の相手のレベル */
export const LAST_LEVEL = 24
export const ALL_LEVELS: readonly CpuLevel[] = [...CPU_LEVELS, ...HIGHER_LEVELS]

/** 遠くまで読む考え方（deep/）。強さは、調べる局面の数だけで決める */
export const deepThinking = (maxNodes: number): Thinking => ({
  depth: 40,
  quiescence: true,
  maxNodes,
  deep: true,
  mate: { plies: 7, maxNodes: Math.ceil(maxNodes / 4) }
})

/** 段階ごとの考え方。隣り合う段階を対局させて決めた */
const THINKING: Readonly<Record<CpuLevel, Thinking>> = {
  // 1 手だけ読み、取り返されることに気づかない
  1: { depth: 1, quiescence: false, noise: 2000 },
  2: { depth: 1, quiescence: false, noise: 700 },
  // 駒の取り合いを読む
  3: { depth: 1, quiescence: true, noise: 1350, maxNodes: 5_000 },
  4: { depth: 1, quiescence: true, noise: 850, maxNodes: 5_000 },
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
  },
  // 遠くまで読む探索に替え、1 手で調べる局面の数を約 2 倍ずつ増やす
  11: deepThinking(2_000),
  12: deepThinking(4_000),
  13: deepThinking(8_000),
  14: deepThinking(16_000),
  15: deepThinking(32_000),
  16: deepThinking(64_000),
  17: deepThinking(125_000),
  18: deepThinking(250_000),
  19: deepThinking(500_000),
  20: deepThinking(1_000_000),
  // 1 つ下のレベルに、60 局ずつで 72〜75% 勝つ（docs/cpu-player.md）
  21: deepThinking(2_000_000),
  22: deepThinking(4_000_000),
  23: deepThinking(8_000_000),
  // いちばん強い 23 と同じ。専用の考え方は、測って見送った（docs/cpu-player.md）
  24: deepThinking(8_000_000)
}

/** 長く考えるときに、読む深さに足す手数と、調べる局面の数にかける倍率 */
const LONGER = { depth: 1, nodes: 8 }

/** 時間に余裕があるときの考え方。難しい局面だけ、もっと深く読む。段階 11 からは変えない */
export function longThinkingOf(level: CpuLevel): Thinking {
  const thinking = THINKING[level]
  if (thinking.deep) return thinking
  return {
    ...thinking,
    longer: {
      depth: thinking.depth + LONGER.depth,
      maxNodes: thinking.maxNodes && thinking.maxNodes * LONGER.nodes
    }
  }
}

export const thinkingOf = (level: CpuLevel): Thinking => THINKING[level]
