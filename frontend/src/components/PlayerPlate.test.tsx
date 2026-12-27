import { render, screen } from '@testing-library/react'
import type { PlayerClockLimit } from '../domain/clock/types'
import { PlayerPlate, type PlayerPlateProps } from './PlayerPlate'

const renderPlate = (props: Partial<PlayerPlateProps> = {}) =>
  render(<PlayerPlate owner="sente" active={false} totalSeconds={0} thinkSeconds={0} {...props} />)

describe('PlayerPlate', () => {
  it('先手は「▲ 先手」を表示する', () => {
    const { container } = renderPlate()
    expect(container).toHaveTextContent(/▲\s*先手/)
    expect(container).not.toHaveTextContent('後手')
  })

  it('後手は「△ 後手」を表示する', () => {
    const { container } = renderPlate({ owner: 'gote' })
    expect(container).toHaveTextContent(/△\s*後手/)
    expect(container).not.toHaveTextContent('先手')
  })

  it.each([
    [0, '0:00'],
    [9, '0:09'],
    [272, '4:32'],
    [3600, '1:00:00']
  ])('使用時間 %i 秒は %s と表示する', (totalSeconds, text) => {
    const { container } = renderPlate({ totalSeconds })
    expect(container).toHaveTextContent(text)
  })

  it('active のときは「指す番」と「この手 m:ss」を表示する', () => {
    const { container } = renderPlate({ active: true, totalSeconds: 272, thinkSeconds: 65 })
    expect(screen.getByText('指す番')).toBeInTheDocument()
    expect(container).toHaveTextContent(/この手\s*1:05/)
    expect(container).toHaveTextContent('4:32')
  })

  it('active でないときは「指す番」も「この手」も表示しない', () => {
    const { container } = renderPlate({ active: false, totalSeconds: 272, thinkSeconds: 65 })
    expect(screen.queryByText('指す番')).not.toBeInTheDocument()
    expect(container).not.toHaveTextContent('この手')
    expect(container).not.toHaveTextContent('1:05')
  })

  it('「この手」は名前と同じ行（見出しの行）に出し、欄の高さを変えない', () => {
    const { container } = renderPlate({ active: true, thinkSeconds: 65 })
    const head = container.querySelector('.player-plate__head')!
    expect(head).toHaveTextContent(/この手\s*1:05/)
    expect(head).toHaveTextContent('指す番')
    expect(container.querySelector('.player-plate > .player-plate__think')).toBeNull()
  })

  it.each([true, false])('data-active=%s を持つ', (active) => {
    const { container } = renderPlate({ active })
    expect(container.querySelector('[data-active]')).toHaveAttribute('data-active', String(active))
  })

  describe('名前', () => {
    it('name を表示する（先手・後手の文字は出さない）', () => {
      const { container } = renderPlate({ name: '山田' })
      expect(container).toHaveTextContent(/▲\s*山田/)
      expect(container).not.toHaveTextContent('先手')
    })

    it('長い名前は省略記号で切る設定にし、全文を title に持つ', () => {
      const name = 'あ'.repeat(20)
      const { container } = renderPlate({ name })
      expect(container.querySelector('.player-plate__name')).toHaveAttribute('title', name)
      expect(container.querySelector('.player-plate__label')).toHaveTextContent(name)
    })
  })

  describe('持ち時間あり', () => {
    const limit = (overrides: Partial<PlayerClockLimit> = {}): PlayerClockLimit => ({
      mainLeft: 272,
      byoyomiLeft: null,
      inByoyomi: false,
      ...overrides
    })
    const total = (container: HTMLElement) => container.querySelector('.player-plate__total')

    it('大きい数字は残り時間で、使った合計は出さない', () => {
      const { container } = renderPlate({ totalSeconds: 100, limit: limit() })
      expect(total(container)).toHaveTextContent('4:32')
      expect(container).not.toHaveTextContent('1:40')
    })

    it('秒読みのある設定では、秒読みに入る前も「秒読み 30秒」を添える', () => {
      const { container } = renderPlate({ limit: limit({ byoyomiLeft: 30 }) })
      expect(total(container)).toHaveTextContent('4:32')
      expect(container).toHaveTextContent('秒読み 30秒')
    })

    it('秒読みに入ったら秒読みの残りを大きく出す', () => {
      const { container } = renderPlate({
        limit: limit({ mainLeft: 0, byoyomiLeft: 28, inByoyomi: true })
      })
      expect(total(container)).toHaveTextContent('28')
      expect(container).toHaveTextContent('秒読み')
      expect(container).not.toHaveTextContent('0:00')
    })

    it('手番で残り 10 秒以下なら警告する', () => {
      const { container } = renderPlate({ active: true, limit: limit({ mainLeft: 10 }) })
      expect(container.querySelector('.player-plate')).toHaveAttribute('data-low-time', 'true')
    })

    it('秒読み中も 10 秒以下で警告する', () => {
      const { container } = renderPlate({
        active: true,
        limit: limit({ mainLeft: 0, byoyomiLeft: 9, inByoyomi: true })
      })
      expect(container.querySelector('.player-plate')).toHaveAttribute('data-low-time', 'true')
    })

    it('残りが 11 秒以上なら警告しない', () => {
      const { container } = renderPlate({ active: true, limit: limit({ mainLeft: 11 }) })
      expect(container.querySelector('.player-plate')).toHaveAttribute('data-low-time', 'false')
    })

    it('手番でなければ残りが少なくても警告しない', () => {
      const { container } = renderPlate({ active: false, limit: limit({ mainLeft: 3 }) })
      expect(container.querySelector('.player-plate')).toHaveAttribute('data-low-time', 'false')
    })

    it('秒読みがある設定で持ち時間が少なくても、秒読みに入るまでは警告しない', () => {
      const { container } = renderPlate({
        active: true,
        limit: limit({ mainLeft: 5, byoyomiLeft: 30 })
      })
      expect(container.querySelector('.player-plate')).toHaveAttribute('data-low-time', 'false')
    })

    it('考慮時間が残っていれば、秒読みの残りが少なくても警告せず、残りの回数を出す', () => {
      const { container } = renderPlate({
        active: true,
        limit: limit({
          mainLeft: 0,
          byoyomiLeft: 8,
          inByoyomi: true,
          consideration: { left: 10, active: false }
        })
      })
      expect(container).toHaveTextContent('秒読み残り8秒考慮時間 あと 10回')
      expect(container).not.toHaveTextContent('残り10秒以下')
    })

    it('最後の考慮時間を使っているときは、残りが少なければ警告する', () => {
      const { container } = renderPlate({
        active: true,
        limit: limit({
          mainLeft: 0,
          byoyomiLeft: 8,
          inByoyomi: true,
          consideration: { left: 0, active: true }
        })
      })
      expect(container).toHaveTextContent('考慮時間8秒あと 0回残り10秒以下')
    })

    it('手番で残り 5 秒以下なら、数字を大きく見せる印を付ける', () => {
      const plate = (props: Partial<PlayerPlateProps>) =>
        renderPlate(props).container.querySelector('.player-plate')
      expect(plate({ active: true, limit: limit({ mainLeft: 5 }) })).toHaveAttribute(
        'data-countdown',
        'true'
      )
      expect(plate({ active: true, limit: limit({ mainLeft: 6 }) })).not.toHaveAttribute(
        'data-countdown'
      )
      expect(plate({ active: false, limit: limit({ mainLeft: 5 }) })).not.toHaveAttribute(
        'data-countdown'
      )
    })

    it('考慮時間の回数は、手番の側だけ読み上げの対象にする', () => {
      const inByoyomi = limit({
        mainLeft: 0,
        byoyomiLeft: 50,
        inByoyomi: true,
        consideration: { left: 2, active: true }
      })
      renderPlate({ active: true, limit: inByoyomi })
      expect(screen.getByText('あと 2回')).toHaveAttribute('aria-live', 'polite')
    })

    it('limit が無いときは data-low-time を持たない', () => {
      const { container } = renderPlate({ active: true })
      expect(container.querySelector('.player-plate')).not.toHaveAttribute('data-low-time')
    })
  })

  describe('時計のラベル（リデザイン #99、デザイン CX-007）', () => {
    const lim = (o: Partial<PlayerClockLimit> = {}): PlayerClockLimit => ({
      mainLeft: 300,
      byoyomiLeft: null,
      inByoyomi: false,
      ...o
    })

    it('持ち時間がなければ、大きい数字に「消費時間」を添える', () => {
      renderPlate({ totalSeconds: 100 })
      expect(screen.getByText('消費時間')).toBeInTheDocument()
    })

    it('持ち時間があれば「残り時間」を添える', () => {
      renderPlate({ limit: lim() })
      expect(screen.getByText('残り時間')).toBeInTheDocument()
      expect(screen.queryByText('消費時間')).not.toBeInTheDocument()
    })

    it('秒読みに入ったら「秒読み残り」を添える', () => {
      renderPlate({ limit: lim({ mainLeft: 0, byoyomiLeft: 28, inByoyomi: true }) })
      expect(screen.getByText('秒読み残り')).toBeInTheDocument()
    })

    it('手番で残り 10 秒以下なら、色だけでなく「残り10秒以下」の文字でも示す', () => {
      renderPlate({ active: true, limit: lim({ mainLeft: 8 }) })
      expect(screen.getByText('残り10秒以下')).toBeInTheDocument()
    })

    it('相手の番なら、残りが少なくても「残り10秒以下」は出さない', () => {
      renderPlate({ active: false, limit: lim({ mainLeft: 8 }) })
      expect(screen.queryByText('残り10秒以下')).not.toBeInTheDocument()
    })
  })
})
