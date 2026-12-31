import { scrollToShow, visibleRatio } from './view'

const span = (top: number, height: number) => ({ top, height, bottom: top + height })
const view = span(100, 300)

describe('visibleRatio', () => {
  it('図の見えている割合を返す', () => {
    expect(visibleRatio(span(150, 200), view)).toBe(1)
    expect(visibleRatio(span(300, 200), view)).toBe(0.5)
    expect(visibleRatio(span(500, 200), view)).toBe(0)
  })

  it('枠より大きい図は、枠を埋めていれば 1 とする', () => {
    expect(visibleRatio(span(50, 500), view)).toBe(1)
  })
})

describe('scrollToShow', () => {
  it('図の全体が見えていれば、動かさない', () => {
    expect(scrollToShow(span(150, 200), span(200, 20), view)).toBe(0)
  })

  it('図が上か下に切れていれば、全体が見えるまで動かす', () => {
    expect(scrollToShow(span(60, 200), span(200, 20), view)).toBe(-40)
    expect(scrollToShow(span(250, 200), span(300, 20), view)).toBe(50)
  })

  it('図が枠より大きければ、番号の枠が見えるだけ動かす', () => {
    expect(scrollToShow(span(50, 500), span(200, 20), view)).toBe(0)
    expect(scrollToShow(span(50, 500), span(420, 40), view)).toBe(74)
    expect(scrollToShow(span(50, 500), span(90, 40), view)).toBe(-24)
  })
})
