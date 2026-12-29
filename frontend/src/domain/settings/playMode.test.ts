import { describe, expect, it } from 'vitest'
import { needsWin, playModeOf, withPlayMode, type PlayMode } from './playMode'
import { DEFAULT_SETTINGS } from './settings'

const MODES: readonly PlayMode[] = ['story', 'cpu', 'human', 'watch']

describe('遊び方', () => {
  it.each(MODES)('%s を選ぶと、その遊び方になり、ほかの選択は残る', (play) => {
    const settings = { ...DEFAULT_SETTINGS, handicap: 'two' } as const
    const chosen = withPlayMode(settings, play)
    expect(playModeOf(chosen)).toBe(play)
    expect(chosen).toMatchObject({ handicap: 'two', cpu: settings.cpu, watch: settings.watch })
  })

  it('対 CPU 戦と観戦だけ、先にストーリーで勝つ必要がある', () => {
    expect(MODES.filter(needsWin)).toEqual(['cpu', 'watch'])
  })
})
