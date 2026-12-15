/**
 * 撮影・録画を並列に動かすための部品。
 * 静止画は既定で並列、動画は時刻のずれを避けるため既定で 1 本ずつ（README の「並列の撮影と録画」）
 */

export type Settled<T> = { ok: true; value: T } | { ok: false; error: unknown }

/**
 * items を最大 limit 件ずつ同時に処理する。結果は items と同じ順で返す。
 * 1 件が失敗してもほかは止めず、失敗はその位置に { ok: false } で返す
 */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<Settled<R>[]> {
  const results: Settled<R>[] = new Array<Settled<R>>(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const index = next++
      try {
        results[index] = { ok: true, value: await fn(items[index], index) }
      } catch (error) {
        results[index] = { ok: false, error }
      }
    }
  }
  const workers = Math.max(1, Math.min(limit, items.length))
  await Promise.all(Array.from({ length: workers }, worker))
  return results
}

/** 同時に動かす数を決める。引数（--concurrency）> 環境変数 > 既定 の順 */
export function resolveConcurrency(options: {
  cli?: string
  env?: string
  envName?: string
  fallback: number
}): number {
  const parse = (value: string, source: string) => {
    const n = Number(value)
    if (!Number.isInteger(n) || n < 1) {
      throw new Error(`${source} は 1 以上の整数で指定してください: ${value}`)
    }
    return n
  }
  if (options.cli !== undefined && options.cli !== '') return parse(options.cli, '--concurrency')
  if (options.env !== undefined && options.env !== '') {
    return parse(options.env, options.envName ?? '環境変数')
  }
  return options.fallback
}
