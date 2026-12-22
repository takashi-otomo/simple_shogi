/** 対局履歴の 1 ページの件数 */
export const PAGE_SIZE = 10

/** page は 1 始まり。範囲の外なら、最初か最後のページにする */
export function paginate<T>(
  items: readonly T[],
  page: number,
  pageSize: number = PAGE_SIZE
): { items: readonly T[]; page: number; totalPages: number } {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize))
  const current = Math.min(Math.max(page, 1), totalPages)
  const start = (current - 1) * pageSize
  return { items: items.slice(start, start + pageSize), page: current, totalPages }
}
