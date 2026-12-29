import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HISTORY_STORAGE_KEY } from '../infrastructure/storage/localStorageGameRecordRepository'
import { SETTINGS_STORAGE_KEY } from '../infrastructure/storage/localStorageGameSettingsRepository'
import { createLocalStorageStoryProgressRepository } from '../infrastructure/storage/localStorageStoryProgressRepository'
import { renderApp } from '../test/renderApp'
import { GUIDE } from './content'
import { allGuideShots } from './shots'
import { buildScenario } from './scenarios'
import type { GuideTarget } from './types'

const shots = allGuideShots()

// 撮影と同じく「動きを減らす」設定にする（詰みの結果が、間を置かずに出る）
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
})
afterEach(() => {
  vi.unstubAllGlobals()
})

/** 撮影スクリプトと同じ指定で、画面の要素を探す */
function find(target: GuideTarget): Element[] {
  return 'css' in target
    ? [...document.querySelectorAll(target.css)]
    : screen.queryAllByRole(target.role, { name: target.name })
}

describe('ガイドの操作対象と注釈対象', () => {
  it.each(shots.map((shot) => [shot.id, shot] as const))(
    '%s: どの対象も画面上の 1 つの要素に定まる',
    async (_, shot) => {
      const user = userEvent.setup()
      const { session, history, settings, wins } = buildScenario(shot.scenario)
      if (wins) createLocalStorageStoryProgressRepository().save(wins)
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history))
      if (settings) localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
      renderApp({ initialSession: session })

      for (const action of shot.actions ?? []) {
        if (action.type === 'press') {
          await user.keyboard(`{${action.key}}`)
          continue
        }
        const elements = find(action.target)
        expect(elements, JSON.stringify(action.target)).toHaveLength(1)
        await user.click(elements[0])
      }
      for (const { target } of shot.highlights) {
        expect(find(target), JSON.stringify(target)).toHaveLength(1)
      }
    }
  )
})

const videos = GUIDE.sections.flatMap((section) => (section.video ? [section.video] : []))

/** 動画の操作をすべて実行する。各操作の対象がその時点で 1 つに定まることも確かめる */
async function playVideo(video: (typeof videos)[number]) {
  const user = userEvent.setup()
  const { session, history } = buildScenario(video.scenario)
  localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history))
  renderApp({ initialSession: session })

  for (const { action } of video.chapters.flatMap((chapter) => chapter.steps)) {
    if (action.type === 'wait') continue
    if (action.type === 'press') {
      await user.keyboard(`{${action.key}}`)
      continue
    }
    const elements = find(action.target)
    expect(elements, JSON.stringify(action.target)).toHaveLength(1)
    await user.click(elements[0])
  }
}

describe('ガイドの動画の操作対象', () => {
  it.each(videos.map((video) => [video.id, video] as const))(
    '%s: どの操作の対象も、その時点で画面上の 1 つの要素に定まる',
    async (_, video) => {
      await playVideo(video)
    }
  )

  const byId = (id: string) => videos.find((video) => video.id === id)!

  it('start-and-move: 棋譜が ▲７六歩 △３四歩 になる', async () => {
    await playVideo(byId('start-and-move'))
    const moves = within(screen.getByRole('list', { name: '棋譜' })).getAllByRole('listitem')
    expect(moves.map((m) => m.textContent)).toEqual([
      expect.stringContaining('▲７六歩'),
      expect.stringContaining('△３四歩')
    ])
  })

  it('drop-piece: ５五に先手の角が打たれる', async () => {
    await playVideo(byId('drop-piece'))
    expect(screen.getByRole('button', { name: '５五 先手の角' })).toBeInTheDocument()
  })

  it('promotion-choice: ２二に先手の馬ができる', async () => {
    await playVideo(byId('promotion-choice'))
    expect(screen.getByRole('button', { name: '２二 先手の馬' })).toBeInTheDocument()
  })
})
