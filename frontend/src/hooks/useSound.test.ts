import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SOUND_STORAGE_KEY } from '../domain/sound'
import { useSound } from './useSound'

const start = vi.fn()
const resume = vi.fn(() => Promise.resolve())
let created = 0
let state = 'running'

function node() {
  return {
    connect: vi.fn(),
    start,
    stop: vi.fn(),
    frequency: { value: 0 },
    Q: { value: 0 },
    gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    getChannelData: () => new Float32Array(10)
  }
}

class MockAudioContext {
  currentTime = 0
  sampleRate = 100
  destination = {}
  get state() {
    return state
  }
  resume = resume
  constructor() {
    created++
  }
  createBuffer = () => node()
  createBufferSource = () => node()
  createBiquadFilter = () => node()
  createGain = () => node()
  createOscillator = () => node()
}

beforeEach(() => {
  start.mockClear()
  resume.mockClear()
  created = 0
  state = 'running'
  vi.stubGlobal('AudioContext', MockAudioContext)
})
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('useSound', () => {
  it('既定は音あり', () => {
    const { result } = renderHook(() => useSound())
    expect(result.current.enabled).toBe(true)
  })

  it.each(['move', 'check'] as const)('%s: play で音を鳴らす', (kind) => {
    const { result } = renderHook(() => useSound())
    act(() => result.current.play(kind))
    expect(start).toHaveBeenCalled()
  })

  it('check は move と違う音（2 音）', () => {
    const { result } = renderHook(() => useSound())
    act(() => result.current.play('check'))
    expect(start).toHaveBeenCalledTimes(2)
  })

  it('AudioContext は最初の play まで作らず、使い回す', () => {
    const { result } = renderHook(() => useSound())
    expect(created).toBe(0)
    act(() => result.current.play('move'))
    act(() => result.current.play('move'))
    expect(created).toBe(1)
  })

  it('suspended なら resume する', () => {
    state = 'suspended'
    const { result } = renderHook(() => useSound())
    act(() => result.current.play('move'))
    expect(resume).toHaveBeenCalled()
  })

  it('enabled が false なら鳴らさない', () => {
    const { result } = renderHook(() => useSound())
    act(() => result.current.setEnabled(false))
    act(() => result.current.play('move'))
    expect(start).not.toHaveBeenCalled()
    expect(created).toBe(0)
  })

  it('設定を保存し、次回に復元する', () => {
    const first = renderHook(() => useSound())
    act(() => first.result.current.setEnabled(false))
    expect(localStorage.getItem(SOUND_STORAGE_KEY)).toBe('false')
    const second = renderHook(() => useSound())
    expect(second.result.current.enabled).toBe(false)
  })

  it('AudioContext が無くても落ちない', () => {
    vi.stubGlobal('AudioContext', undefined)
    const { result } = renderHook(() => useSound())
    expect(() => act(() => result.current.play('move'))).not.toThrow()
  })
})
