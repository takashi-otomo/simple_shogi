import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { InboxMemory } from './application/ports/inbox'
import { STORIES } from './domain/cpu/story'
import { INBOX_STORAGE_KEY } from './infrastructure/storage/localStorageInboxRepository'
import { createLocalStorageStoryProgressRepository } from './infrastructure/storage/localStorageStoryProgressRepository'
import { APP_VERSION, RELEASES } from './presentation/releaseNotes'
import { fakeBoard } from './test/bulletin'
import { renderApp } from './test/renderApp'
import { saveWinsUpTo } from './test/storyProgress'

const UPDATED = `バージョン ${APP_VERSION} に更新しました`
const inbox = () => screen.getByRole('dialog', { name: '通知' })
const notes = () => screen.getByRole('dialog', { name: 'リリースノート' })
const entry = () => screen.queryByRole('button', { name: '未読の通知を開く' })
const press = (name: string | RegExp, within_ = screen as Pick<typeof screen, 'getByRole'>) =>
  userEvent.click(within_.getByRole('button', { name }))
const remember = (memory: InboxMemory) =>
  localStorage.setItem(INBOX_STORAGE_KEY, JSON.stringify(memory))
const RELEASE_READ = { [`release:${APP_VERSION}`]: { at: null, read: true } }

describe('通知とリリースノート', () => {
  afterEach(() => localStorage.clear())

  it('はじめて使う人には未読を出さず、ヘッダーのベルから、いつでも版とリリースノートを見られる', async () => {
    renderApp()
    expect(entry()).toBeNull()
    await press('閉じる')
    await press('通知を開く')
    expect(inbox()).toHaveTextContent(`バージョン ${APP_VERSION}`)
    await press(/^リリースノート/, within(inbox()))
    expect(screen.queryByRole('dialog', { name: '通知' })).toBeNull()
    for (const { version } of RELEASES) expect(notes()).toHaveTextContent(`バージョン ${version}`)
    expect(within(notes()).getByText('使用中').closest('details')).toHaveAttribute('open')
    expect(within(notes()).getAllByRole('group')).toHaveLength(RELEASES.length)
    await press('通知に戻る')
    expect(inbox()).toBeVisible()
  })

  it('前から使っている人には、更新を未読で知らせる。「すべて既読にする」を押すまで残り、押すと次に開いても出ない', async () => {
    saveWinsUpTo(3)
    const { unmount } = renderApp()
    // Enter ですぐに始められるように、はじめに選ぶのはストーリーのまま
    expect(document.activeElement).toHaveAttribute('data-mode', 'story')
    await userEvent.click(entry()!)
    const update = within(inbox()).getByRole('button', { name: new RegExp(UPDATED) })
    expect(update).toHaveTextContent('未読')
    // 閉じただけでは、読んだことにしない。開く前の画面に戻る
    await press('閉じる', within(inbox()))
    expect(screen.getByRole('dialog', { name: '遊び方を選ぶ' })).toBeVisible()
    await userEvent.click(entry()!)
    expect(inbox()).toHaveTextContent('未読')

    await press('すべて既読にする', within(inbox()))
    expect(inbox()).not.toHaveTextContent('未読')
    // 押すものがなくなるので、ボタンを消し、次に押す所を選んでおく
    expect(screen.queryByRole('button', { name: 'すべて既読にする' })).toBeNull()
    expect(within(inbox()).getByRole('button', { name: '閉じる' })).toHaveFocus()
    await press('閉じる', within(inbox()))
    expect(entry()).toBeNull()

    unmount()
    renderApp()
    expect(entry()).toBeNull()
    await press('閉じる')
    await press('通知を開く')
    expect(inbox()).toHaveTextContent(UPDATED)
    expect(inbox()).not.toHaveTextContent('未読')
  })

  it('更新の知らせを押すと、リリースノートを開く', async () => {
    saveWinsUpTo(3)
    renderApp()
    await userEvent.click(entry()!)
    await press(new RegExp(UPDATED), within(inbox()))
    expect(notes()).toBeVisible()
    expect(entry()).toBeNull()
  })

  it('新しく開いたものを知らせ、押すと、そのストーリーの設定を開く', async () => {
    remember(RELEASE_READ)
    createLocalStorageStoryProgressRepository().save({
      'girls-school': STORIES['girls-school'].members.map(({ id }) => id)
    })
    renderApp()
    await userEvent.click(entry()!)
    await press(/早指しと駒落ちに挑めます.*澄浜女子高校の文化祭/, within(inbox()))
    expect(screen.queryByRole('dialog', { name: '通知' })).toBeNull()
    const start = screen.getByRole('dialog', { name: 'ストーリー' })
    expect(start).toHaveTextContent('澄浜女子高校の文化祭')
  })

  it('1 件を押して開いても、ほかの知らせは未読のまま残る', async () => {
    remember({})
    saveWinsUpTo()
    renderApp()
    await userEvent.click(entry()!)
    await press(new RegExp(UPDATED), within(inbox()))
    await press('通知に戻る')
    const row = (name: RegExp) => within(inbox()).getByRole('button', { name })
    expect(row(new RegExp(UPDATED))).not.toHaveTextContent('未読')
    expect(row(/早指しと駒落ちに挑めます/)).toHaveTextContent('未読')
  })

  it('運営からのお知らせも一覧に並べる。遊び方を選ぶ画面でいつも見えるので、未読にはしない', async () => {
    const notices = [{ id: 'a', text: '**10 日**に止めます', important: true }]
    renderApp({ services: { notices: fakeBoard({ notices }) } })
    expect(await screen.findByText('大事なお知らせ')).toBeVisible()
    expect(entry()).toBeNull()
    await press('閉じる')
    await press('通知を開く')
    expect(inbox()).toHaveTextContent('大事なお知らせ')
    expect(within(inbox()).getByText('10 日').tagName).toBe('B')
  })
})
