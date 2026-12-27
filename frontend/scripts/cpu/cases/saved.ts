/** 保存した対局の結果を読む（副作用なし） */
import type { GameOutcome } from './types'

export interface Saved {
  readonly outcomes: readonly GameOutcome[]
  readonly ms: number
}

/** 途中で止まると、空や書きかけのファイルが残ることがある。読めないか局数が違えば null */
export function parseSaved(text: string, games: number): Saved | null {
  try {
    const saved = JSON.parse(text) as Partial<Saved> | null
    if (saved?.outcomes?.length !== games || typeof saved.ms !== 'number') return null
    return saved as Saved
  } catch {
    return null
  }
}
