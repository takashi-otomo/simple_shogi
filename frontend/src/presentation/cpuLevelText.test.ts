import { describe, expect, it } from 'vitest'
import { CPU_LEVELS } from '../domain/cpu/levels'
import { cpuLevelText } from './cpuLevelText'

describe('cpuLevelText', () => {
  it('どのレベルにも、違う文がある', () => {
    expect(new Set(CPU_LEVELS.map(cpuLevelText)).size).toBe(CPU_LEVELS.length)
  })
})
