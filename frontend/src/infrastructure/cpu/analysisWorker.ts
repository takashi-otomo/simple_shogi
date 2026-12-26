/** Web Worker の中で動く、形勢の計算。1 つの局面に 1 つの答えを返す */
import { analyzePosition } from '../../domain/cpu/analysis'
import type { Position } from '../../domain/shogi/types'

self.onmessage = ({ data }: MessageEvent<Position>) => {
  self.postMessage(analyzePosition(data))
}
