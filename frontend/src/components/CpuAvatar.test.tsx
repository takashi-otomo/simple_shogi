import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CPU_CHARACTER_IDS } from '../domain/cpu/character'
import { CpuAvatar } from './CpuAvatar'

describe('CpuAvatar', () => {
  it.each(CPU_CHARACTER_IDS)('%s の絵が 2 種類あり、読み上げない', (id) => {
    for (const kind of ['full', 'face'] as const) {
      const { container } = render(<CpuAvatar character={id} kind={kind} />)
      const image = container.querySelector('img')!
      expect(image.getAttribute('src')).toContain(`${id}-${kind}`)
      expect(image).toHaveAttribute('aria-hidden', 'true')
    }
  })
})
