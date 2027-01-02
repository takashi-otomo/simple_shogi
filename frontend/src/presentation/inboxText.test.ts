import { describe, expect, it } from 'vitest'
import type { Unlock } from '../domain/record/unlocks'
import { inboxItems } from './inboxText'

const release = { version: '1.4.0', date: '2027-01-05', sections: [] }
const master: Unlock = { id: 'unlock:komorebi:master', kind: 'master', story: 'komorebi' }
const beyond: Unlock = { id: 'unlock:komorebi:b21', kind: 'beyond', story: 'komorebi', level: 21 }
const at = (day: string, read = false) => ({ at: `${day}T12:00:00`, read })

describe('通知の一覧', () => {
  it('新しい順に並べ、時刻の分からないものは後ろに置く', () => {
    const memory = { [master.id]: { at: null, read: true }, [beyond.id]: at('2027-01-06') }
    const items = inboxItems(release, [master, beyond], memory)
    expect(items.map(({ title, date }) => [title, date])).toEqual([
      ['この先の相手が現れました', '2027年1月6日'],
      ['バージョン 1.4.0 に更新しました', '2027年1月5日'],
      ['達人に挑めます', null]
    ])
    expect(items.map(({ unread }) => unread)).toEqual([true, false, false])
  })

  it('この先の相手は、レベルだけを書く', () => {
    const [item] = inboxItems(release, [beyond], { [beyond.id]: at('2027-01-06') })
    expect(item.detail).toBe('こもれび町 レベル 21')
  })

  it('現れた案内役は、名前を書き、押すと「遊び方」を開く', () => {
    const helper = { id: 'helper:devil', kind: 'helper', name: 'だれか' } as const
    const [item] = inboxItems(release, [helper], { [helper.id]: at('2027-01-06') })
    expect(item).toMatchObject({
      label: '解放',
      title: '新しい案内役が現れました',
      detail: '「遊び方」で、だれかが案内します',
      opens: 'guide',
      unread: true
    })
  })
})
