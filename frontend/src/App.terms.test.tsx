import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TermsDialog } from './components/TermsDialog'
import {
  createLocalStorageTermsReadingRepository,
  TERMS_STORAGE_KEY
} from './infrastructure/storage/localStorageTermsReadingRepository'
import { TERMS_ARTICLES, TERMS_VERSION } from './presentation/terms'
import { createFakeRooms, ROOM, stateOf } from './test/fakeRooms'
import { renderApp } from './test/renderApp'
import { render } from '@testing-library/react'

const FIRST = 'はじめにお読みください'
const CHANGED = '利用規約が変わりました'
const stored = createLocalStorageTermsReadingRepository
const agree = async (button: string) => {
  await userEvent.click(screen.getByRole('checkbox', { name: '読んで、同意します' }))
  await userEvent.click(screen.getByRole('button', { name: button }))
}

describe('利用規約とサイトポリシーを読んでもらう画面（#524）', () => {
  afterEach(() => localStorage.clear())

  it('はじめて開いたときに全文を出し、同意するまで閉じない。次からは出さない', async () => {
    const { unmount } = renderApp({ services: { terms: stored() } })
    const dialog = screen.getByRole('dialog', { name: FIRST })
    for (const { title } of TERMS_ARTICLES) expect(dialog).toHaveTextContent(title)
    expect(dialog).toHaveTextContent('サイトポリシー（個人情報の扱い）')
    await userEvent.keyboard('{Escape}')
    expect(dialog).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '始める' })).toBeDisabled()

    await agree('始める')
    expect(screen.queryByRole('dialog', { name: FIRST })).toBeNull()
    expect(screen.getByRole('dialog', { name: '遊び方を選ぶ' })).toBeVisible()
    expect(localStorage.getItem(TERMS_STORAGE_KEY)).toBe(TERMS_VERSION)

    unmount()
    renderApp({ services: { terms: stored() } })
    expect(screen.queryByRole('dialog', { name: FIRST })).toBeNull()
  })

  it('前の版を読んだ人には、変わったことを知らせる', async () => {
    localStorage.setItem(TERMS_STORAGE_KEY, '2020-01-01')
    renderApp({ services: { terms: stored() } })
    expect(screen.getByRole('dialog', { name: CHANGED })).toBeVisible()
    await agree('続ける')
    expect(screen.queryByRole('dialog', { name: CHANGED })).toBeNull()
  })

  it('変わった点を、本文より先に出す', () => {
    render(
      <TermsDialog
        updated
        changes={['禁止することを足しました']}
        sendsUsage
        playsOnline
        onAgree={vi.fn()}
      />
    )
    expect(screen.getByRole('region', { name: '規約の本文' }).firstElementChild).toHaveTextContent(
      '変わった点禁止することを足しました'
    )
  })

  it('サーバーに残す人数の合計は、サーバーのある版のサイトポリシーだけに書く', () => {
    const text =
      /進んだ人数の合計だけを、サーバーに残します。だれが、いつ進んだかは残しません.*詰将棋を解いた人数.*だれが、いつ解いたかは残しません/
    const { rerender } = render(<TermsDialog updated sendsUsage playsOnline onAgree={vi.fn()} />)
    expect(screen.getByRole('region', { name: '規約の本文' })).toHaveTextContent(text)
    rerender(<TermsDialog updated sendsUsage playsOnline={false} onAgree={vi.fn()} />)
    expect(screen.getByRole('region', { name: '規約の本文' })).not.toHaveTextContent(text)
  })

  it('変わった点は、読んだ版より後の分だけを出す', () => {
    const story = /ストーリーで、それぞれのレベルや縛りまで進んだ人数/
    const tsume = /詰将棋を解いた人数と/
    localStorage.setItem(TERMS_STORAGE_KEY, '2026-12-30')
    const { unmount } = renderApp({ services: { terms: stored() } })
    const changes = () => screen.getByRole('heading', { name: '変わった点' }).parentElement
    expect(changes()).toHaveTextContent(tsume)
    expect(changes()).not.toHaveTextContent(story)
    unmount()
    localStorage.setItem(TERMS_STORAGE_KEY, '2026-12-29')
    renderApp({ services: { terms: stored() } })
    expect(changes()).toHaveTextContent(tsume)
    expect(changes()).toHaveTextContent(story)
  })

  it('続きから指しているオンラインの対局では、終わるまで待つ', async () => {
    localStorage.setItem(TERMS_STORAGE_KEY, '2020-01-01')
    const fake = createFakeRooms({ seat: { room: ROOM, seat: 'b'.repeat(32), player: 'sente' } })
    renderApp({ services: { online: fake.rooms, terms: stored() } })
    fake.connect()
    fake.receive(stateOf('sente'))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: CHANGED })).toBeNull())
  })

  it('サーバーのない版では出さず、保存できないブラウザーでも先へ進める', async () => {
    const { unmount } = renderApp()
    expect(screen.queryByRole('dialog', { name: FIRST })).toBeNull()
    unmount()
    const fail = () => {
      throw new Error()
    }
    const broken = { getItem: fail, setItem: fail } as unknown as Storage
    renderApp({ services: { terms: stored(broken) } })
    await agree('始める')
    expect(screen.queryByRole('dialog', { name: FIRST })).toBeNull()
  })
})
