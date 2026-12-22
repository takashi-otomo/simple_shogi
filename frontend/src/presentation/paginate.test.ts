import { describe, expect, it } from 'vitest'
import { PAGE_SIZE, paginate } from './paginate'

describe('定数', () => {
  it('ページ件数', () => {
    expect(PAGE_SIZE).toBe(10)
  })
})

describe('paginate', () => {
  const items = Array.from({ length: 25 }, (_, i) => i + 1)

  it('page は 1 始まりで、既定の件数は 10', () => {
    expect(paginate(items, 1)).toEqual({
      items: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      page: 1,
      totalPages: 3
    })
    expect(paginate(items, 2).items).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
  })

  it('最終ページは端数だけ', () => {
    expect(paginate(items, 3)).toEqual({ items: [21, 22, 23, 24, 25], page: 3, totalPages: 3 })
  })

  it('ちょうど割り切れるときは余分なページを作らない', () => {
    expect(paginate(items.slice(0, 20), 2).totalPages).toBe(2)
  })

  it.each([0, -3])('page %i は 1 ページ目に丸める', (page) => {
    const result = paginate(items, page)
    expect(result.page).toBe(1)
    expect(result.items[0]).toBe(1)
  })

  it('大きすぎる page は最終ページに丸める', () => {
    expect(paginate(items, 99)).toEqual({ items: [21, 22, 23, 24, 25], page: 3, totalPages: 3 })
  })

  it('0 件でも totalPages は 1', () => {
    expect(paginate([], 1)).toEqual({ items: [], page: 1, totalPages: 1 })
    expect(paginate([], 5)).toEqual({ items: [], page: 1, totalPages: 1 })
  })

  it('pageSize を指定できる', () => {
    expect(paginate(items, 2, 7)).toEqual({
      items: [8, 9, 10, 11, 12, 13, 14],
      page: 2,
      totalPages: 4
    })
  })

  it('引数の配列を変更しない', () => {
    const source = [1, 2, 3]
    paginate(source, 1, 2)
    expect(source).toEqual([1, 2, 3])
  })
})
