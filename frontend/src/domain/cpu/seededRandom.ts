/**
 * SEED と手数から決まる乱数。同じ対局の同じ手なら、だれがどこで計算しても同じ列になるので、
 * CPU の手を後から確かめられる。整数の計算だけを使い、端末によって結果が変わらないようにする。
 * @param ply 対局の始めから何手指した後か。手ごとに独立しているので、1 手だけを確かめられる
 */
export function seededRandom(seed: string, ply: number): () => number {
  let state = 0x811c9dc5
  for (const char of `${seed}:${ply}`) {
    state = Math.imul(state ^ char.charCodeAt(0), 0x01000193)
  }
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 0x1_0000_0000
  }
}
