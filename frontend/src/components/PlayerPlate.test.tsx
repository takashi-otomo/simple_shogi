import { render, screen } from '@testing-library/react'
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

  it.each([true, false])('data-active=%s を持つ', (active) => {
    const { container } = renderPlate({ active })
    expect(container.querySelector('[data-active]')).toHaveAttribute('data-active', String(active))
  })
})
