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
  // 図・番号の枠・その番号の凡例・凡例の全体
  const show = (picture: number, height: number, frame: number, line: number, legend = 60) =>
    scrollToShow(
      {
        picture: span(picture, height),
        frame: span(frame, 20),
        line: span(line, 20),
        legend: span(picture + height, legend)
      },
      view
    )

  it('図と凡例の全体が見えていれば、動かさない', () => {
    expect(show(110, 200, 150, 330)).toBe(0)
  })

  it('図が見えていても、凡例が下に隠れていれば、凡例まで見えるように動かす', () => {
    expect(show(180, 200, 220, 420)).toBe(54)
  })

  it('図が上に切れていれば、図の上の端まで戻す', () => {
    expect(show(60, 200, 90, 300)).toBe(-40)
  })

  it('全体が入らなければ、番号の枠と、その番号の凡例を見せる', () => {
    expect(show(90, 300, 280, 430)).toBe(64)
    expect(show(20, 300, 90, 330)).toBe(-24)
  })

  it('それも入らなければ、番号の枠を見せる', () => {
    expect(show(50, 500, 200, 740)).toBe(0)
    expect(show(50, 500, 420, 740)).toBe(54)
    expect(show(50, 500, 90, 740)).toBe(-24)
  })
})
