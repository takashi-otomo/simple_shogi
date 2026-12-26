import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createWebAudioSoundPlayer } from './webAudioSoundPlayer'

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
})

describe('createWebAudioSoundPlayer', () => {
  it.each(['move', 'check', 'tenSeconds', 'countdown', 'consideration'] as const)(
    '%s: play で音を鳴らす',
    (kind) => {
      createWebAudioSoundPlayer().play(kind)
      expect(start).toHaveBeenCalled()
    }
  )

  it('check は move と違う音（2 音）', () => {
    createWebAudioSoundPlayer().play('check')
    expect(start).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['tenSeconds', 2],
    ['countdown', 1],
    ['consideration', 2]
  ] as const)('時計の音 %s は %i 音', (kind, count) => {
    createWebAudioSoundPlayer().play(kind)
    expect(start).toHaveBeenCalledTimes(count)
  })

  it('AudioContext は最初の play まで作らず、使い回す', () => {
    const player = createWebAudioSoundPlayer()
    expect(created).toBe(0)
    player.play('move')
    player.play('move')
    expect(created).toBe(1)
  })

  it('suspended なら resume する', () => {
    state = 'suspended'
    createWebAudioSoundPlayer().play('move')
    expect(resume).toHaveBeenCalled()
  })

  it('resume が失敗しても例外を投げない', async () => {
    state = 'suspended'
    resume.mockImplementationOnce(() => Promise.reject(new Error('x')))
    expect(() => createWebAudioSoundPlayer().play('move')).not.toThrow()
    await Promise.resolve()
    expect(start).toHaveBeenCalled()
  })

  it('AudioContext が無くても落ちない', () => {
    vi.stubGlobal('AudioContext', undefined)
    expect(() => createWebAudioSoundPlayer().play('move')).not.toThrow()
  })
})
