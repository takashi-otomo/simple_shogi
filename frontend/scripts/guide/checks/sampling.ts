/** 層 6: 人による抜き出し。警告のない画像から、種で決まる無作為な順に一部を選ぶ */
import { createHash } from 'node:crypto'

/** 抜き出す最低枚数と割合 */
export const SAMPLE_MIN = 5
export const SAMPLE_RATIO = 0.1

/** max(5, 1 割を切り上げ)。画像が少なければ全部 */
export function sampleCount(total: number): number {
  return Math.min(total, Math.max(SAMPLE_MIN, Math.ceil(total * SAMPLE_RATIO)))
}

/** 種の文字列から、決まった乱数の列を作る（mulberry32） */
function seededRandom(seed: string): () => number {
  let state = createHash('sha256').update(seed).digest().readUInt32LE(0)
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 同じ種なら、入力の並びによらず同じ結果を返す */
export function sampleForReview(ids: string[], seed: string): string[] {
  const pool = [...new Set(ids)].sort()
  const random = seededRandom(seed)
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return pool.slice(0, sampleCount(pool.length))
}
