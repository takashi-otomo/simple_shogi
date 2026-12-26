import { render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MoveList } from './MoveList'

const ENTRIES = ['▲７六歩', '△３四歩', '▲２二角成']

function items() {
  return within(screen.getByRole('list', { name: '棋譜' })).getAllByRole('listitem')
}

describe('MoveList', () => {
  afterEach(() => {
    // jsdom にはないので、テストで足した分を取り除く
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
  })

  it('対局中で 0 件なら、駒の選び方を案内し、一覧は出さない', () => {
    render(<MoveList entries={[]} status="playing" />)

    expect(screen.getByText('まだ一手も指していません')).toBeInTheDocument()
    expect(screen.getByText('先手の駒を選ぶと、動かせるマスが表示されます')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('対局前は、駒を選ぶ案内ではなく「対局を始める」を案内する（リデザイン #98）', () => {
    render(<MoveList entries={[]} status="idle" />)

    expect(screen.getByText('対局はまだ始まっていません')).toBeInTheDocument()
    expect(screen.getByText('「対局を始める」を押すと、指せるようになります')).toBeInTheDocument()
    expect(
      screen.queryByText('先手の駒を選ぶと、動かせるマスが表示されます')
    ).not.toBeInTheDocument()
  })

  it('一手も指さずに終局したら、駒の選び方は案内しない', () => {
    render(<MoveList entries={[]} status="finished" />)

    expect(screen.getByText('まだ一手も指していません')).toBeInTheDocument()
    expect(
      screen.queryByText('先手の駒を選ぶと、動かせるマスが表示されます')
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText('「対局を始める」を押すと、指せるようになります')
    ).not.toBeInTheDocument()
  })

  it('手があれば番号と表記を順に並べる', () => {
    render(<MoveList entries={ENTRIES} status="playing" />)

    const rows = items()
    expect(rows).toHaveLength(3)
    ENTRIES.forEach((notation, i) => {
      expect(rows[i].textContent).toMatch(new RegExp(`^\\s*${i + 1}\\.?\\s*${notation}\\s*$`))
    })
    expect(screen.queryByText('まだ一手も指していません')).not.toBeInTheDocument()
  })

  it('最後の手だけに aria-current="true" が付く', () => {
    render(<MoveList entries={ENTRIES} status="playing" />)

    const rows = items()
    expect(rows[0]).not.toHaveAttribute('aria-current')
    expect(rows[1]).not.toHaveAttribute('aria-current')
    expect(rows[2]).toHaveAttribute('aria-current', 'true')
  })

  it('手が増えると aria-current が新しい最後の手に移る', () => {
    const { rerender } = render(<MoveList entries={ENTRIES.slice(0, 1)} status="playing" />)
    expect(items()[0]).toHaveAttribute('aria-current', 'true')

    rerender(<MoveList entries={ENTRIES.slice(0, 2)} status="playing" />)

    const rows = items()
    expect(rows[0]).not.toHaveAttribute('aria-current')
    expect(rows[1]).toHaveAttribute('aria-current', 'true')
  })

  it('更新時に最後の手を scrollIntoView する', () => {
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    const { rerender } = render(<MoveList entries={ENTRIES.slice(0, 2)} status="playing" />)
    scrollIntoView.mockClear()

    rerender(<MoveList entries={ENTRIES} status="playing" />)

    expect(scrollIntoView).toHaveBeenCalled()
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(items()[2])
  })

  it('scrollIntoView がない環境でも描画できる', () => {
    expect(() => render(<MoveList entries={ENTRIES} status="playing" />)).not.toThrow()
  })
})
