import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { STORIES } from '../domain/cpu/story'
import { CpuAvatar } from './CpuAvatar'

describe('CpuAvatar', () => {
  it.each(STORIES.komorebi.members)(
    '$story の $id の絵が 2 種類あり、読み上げない',
    (character) => {
      for (const kind of ['full', 'face'] as const) {
        const { container } = render(<CpuAvatar character={character} kind={kind} />)
        const image = container.querySelector('img')!
        expect(image.getAttribute('src')).toContain(`${character.id}-${kind}`)
        expect(image).toHaveAttribute('aria-hidden', 'true')
      }
    }
  )

  it('絵がない人物は、ストーリーの色の丸に、名前の 1 文字目を出す', () => {
    const shizuho = STORIES['girls-school'].members.find(({ id }) => id === 'shizuho')!
    const { container } = render(<CpuAvatar character={shizuho} />)
    const avatar = container.firstElementChild!
    expect(avatar).toHaveTextContent(/^静$/)
    expect(avatar).toHaveAttribute('aria-hidden', 'true')
    expect(avatar).toHaveStyle({ background: '#c9d3df' })
  })
})
