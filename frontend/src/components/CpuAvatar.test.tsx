import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { STORIES } from '../domain/cpu/story'
import { CpuAvatar } from './CpuAvatar'

describe('CpuAvatar', () => {
  it.each(Object.values(STORIES).flatMap(({ members }) => members))(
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
})
