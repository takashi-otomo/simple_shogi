import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { App } from '../App'
import { HISTORY_STORAGE_KEY } from '../domain/history'
import { GUIDE } from './content'
import { SCENARIOS } from './scenarios'
import type { GuideTarget } from './types'

const shots = GUIDE.sections
  .flatMap((section) => section.steps)
  .flatMap((step) => (step.shot ? [step.shot] : []))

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
      const { game, history } = SCENARIOS[shot.scenario]()
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history))
      render(<App initialGame={game} />)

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
