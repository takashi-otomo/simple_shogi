import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CLOSE, type ServerMessage } from './application/online/protocol'
import type { InvitationSender } from './application/ports/invitationSender'
import { RoomError } from './application/ports/onlineRooms'
import { fakeBoard } from './test/bulletin'
import { CLOCK, createFakeRooms, ROOM, stateOf } from './test/fakeRooms'
import { setupDialog } from './test/playMode'
import { renderApp } from './test/renderApp'

const SEAT = { room: ROOM, seat: 'b'.repeat(32), player: 'sente' } as const
const moved = (ply: number, code: string): ServerMessage => ({
  type: 'moved',
  ply,
  code,
  clock: CLOCK
})
const click = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole('button', { name }))
const cell = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}( |$)`) })

async function openInvite(fake = createFakeRooms()) {
  renderApp({ services: { online: fake.rooms } })
  await click(/^対人戦/)
  await userEvent.click(screen.getByRole('radio', { name: 'リンクで招待' }))
  return fake
}

/** 席に着いている状態から開き、対局を始める */
function resume(you: 'sente' | 'gote', more?: Parameters<typeof stateOf>[1]) {
  const fake = createFakeRooms({ seat: { ...SEAT, player: you } })
  renderApp({ services: { online: fake.rooms } })
  fake.connect()
  fake.receive(stateOf(you, more))
  return fake
}

describe('オンラインの対局', () => {
  it('サーバーのない版では、招待を選べない', async () => {
    renderApp({ services: { online: null } })
    await click(/^対人戦/)
    expect(screen.queryByRole('radio', { name: 'リンクで招待' })).toBeNull()
  })

  it('「対人戦」の説明で、離れた人とも指せることを伝える。サーバーのない版では、1 台で指すと伝える', async () => {
    const { unmount } = renderApp({ services: { online: createFakeRooms().rooms } })
    expect(await screen.findByRole('button', { name: /^対人戦/ })).toHaveTextContent(
      '近くの人とも、離れた人とも指せる'
    )
    unmount()
    renderApp({ services: { online: null } })
    expect(await screen.findByRole('button', { name: /^対人戦/ })).toHaveTextContent(
      'この 1 台で 2 人で指す'
    )
  })

  it('招待を作ってリンクを見せ、相手が来たら始まる', async () => {
    const fake = await openInvite()
    expect(screen.getByLabelText('持ち時間', { selector: 'select' })).toHaveValue('600')
    await click('招待のリンクを作る')
    const dialog = await screen.findByRole('dialog', { name: '相手を待っています' })
    expect(within(dialog).getByLabelText('招待のリンク')).toHaveValue(
      `https://example.com/#room=${ROOM}`
    )
    expect(dialog).toHaveTextContent('10分 ＋ 秒読み 30 秒')
    fake.connect()
    fake.receive(stateOf('sente', { status: 'waiting' }))
    expect(dialog).toHaveTextContent('接続中')

    fake.receive(stateOf('sente'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText('あなたの番です')).toBeInTheDocument()
    expect(screen.getByText('あなたは先手です。あなたから指します。')).toBeInTheDocument()
  })

  describe('招待を渡す', () => {
    const image = new Blob(['png'], { type: 'image/png' })
    async function waitForPeer(more: Partial<InvitationSender> = {}) {
      const fake = createFakeRooms()
      const sender = {
        onPhone: false,
        draw: vi.fn(async () => image),
        save: vi.fn(),
        copy: vi.fn(async () => {}),
        share: null,
        ...more
      }
      renderApp({ services: { online: fake.rooms, invitations: sender } })
      await click(/^対人戦/)
      await userEvent.click(screen.getByRole('radio', { name: 'リンクで招待' }))
      await click('招待のリンクを作る')
      const dialog = await screen.findByRole('dialog', { name: '相手を待っています' })
      await waitFor(() =>
        expect(within(dialog).getByRole('button', { name: 'QR コードを保存' })).toBeEnabled()
      )
      return { dialog, sender }
    }

    it('QR コードと有効期限を出し、同じ内容の画像を保存できる', async () => {
      const { dialog, sender } = await waitForPeer()
      expect(within(dialog).getByRole('img', { name: '招待の QR コード' })).toBeInTheDocument()
      expect(dialog).toHaveTextContent('12月31日 18:05（日本時間）')
      const card = vi.mocked(sender.draw).mock.calls[0][0]
      expect(card.lines.join()).toContain('12月31日 18:05（日本時間）')
      expect(card.link).toBe(`https://example.com/#room=${ROOM}`)
      await click('QR コードを保存')
      expect(sender.save).toHaveBeenCalledWith(image)
    })

    it.each(['X', 'Threads', 'LINE'])('%s に、リンクで共有できる', async (name) => {
      const { dialog, sender } = await waitForPeer()
      const link = within(dialog).getByRole('link', { name: new RegExp(`^${name}`) })
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noopener noreferrer')
      await userEvent.click(link)
      expect(sender.copy).toHaveBeenCalledWith(image)
      expect(await within(dialog).findByText(/貼り付けられます/)).toBeInTheDocument()
    })

    it('画像をコピーできなければ、保存を案内する', async () => {
      const { dialog } = await waitForPeer({ copy: () => Promise.reject(new Error('denied')) })
      await userEvent.click(within(dialog).getByRole('link', { name: /^X/ }))
      expect(await within(dialog).findByText(/「QR コードを保存」で保存して/)).toBeInTheDocument()
    })

    it('スマホの「共有する」は、文と画像を一緒に渡す', async () => {
      const share = vi.fn(async () => {})
      await waitForPeer({ onPhone: true, share })
      await click('共有する')
      expect(share).toHaveBeenCalledWith(expect.stringContaining('12月31日 18:05'), image)
      expect(share).toHaveBeenCalledWith(expect.stringContaining(`#room=${ROOM}`), image)
    })
  })

  it('時間制限なしは選べない', async () => {
    await openInvite()
    await userEvent.selectOptions(screen.getByLabelText('秒読み'), '0')
    const main = screen.getByLabelText('持ち時間', { selector: 'select' })
    expect(within(main).queryByRole('option', { name: 'なし' })).toBeNull()
  })

  it('サーバーにつながらなければ、設定を残して理由を出す', async () => {
    const fake = createFakeRooms()
    fake.rooms.create = async () => {
      throw new RoomError('unreachable')
    }
    await openInvite(fake)
    await userEvent.selectOptions(screen.getByLabelText('あなたの手番'), 'gote')
    await click('招待のリンクを作る')
    expect(await screen.findByRole('alert')).toHaveTextContent('サーバーにつながりません')
    expect(screen.getByLabelText('あなたの手番')).toHaveValue('gote')
  })

  it('招待をやめると、部屋に知らせて設定に戻る', async () => {
    const fake = await openInvite()
    await click('招待のリンクを作る')
    await screen.findByRole('dialog', { name: '相手を待っています' })
    fake.connect()
    fake.receive(stateOf('sente', { status: 'waiting' }))
    await click('招待をやめる')
    expect(fake.sent().at(-1)).toEqual({ type: 'cancel' })
    expect(fake.seat()).toBeNull()
    expect(screen.getByRole('dialog', { name: '対人戦' })).toBeInTheDocument()
  })

  it('招待のリンクを開くと、条件を見てから始められる', async () => {
    const fake = createFakeRooms({ invited: ROOM })
    renderApp({ services: { online: fake.rooms } })
    const dialog = await screen.findByRole('dialog', { name: '対局に招待されています' })
    await waitFor(() => expect(dialog).toHaveTextContent('後手（相手から指します）'))
    await userEvent.click(within(dialog).getByRole('button', { name: '対局を始める' }))
    await waitFor(() => expect(fake.lines.length).toBeGreaterThan(0))
    fake.connect()
    fake.receive(stateOf('gote'))
    expect(screen.getByText('相手の番です')).toBeInTheDocument()
  })

  it.each([
    [null, 'この招待は見つかりません'],
    [
      {
        terms: { timeControl: { mainSeconds: 0, byoyomiSeconds: 30 }, handicap: null },
        free: null
      },
      'もう使われています'
    ]
  ])('使えない招待では、理由を出す', async (found, text) => {
    const fake = createFakeRooms({ invited: ROOM })
    fake.rooms.find = async () => found
    renderApp({ services: { online: fake.rooms } })
    expect(await screen.findByRole('alert')).toHaveTextContent(text)
    const dialog = screen.getByRole('dialog', { name: '対局に招待されています' })
    expect(within(dialog).queryByRole('button', { name: '対局を始める' })).toBeNull()
  })

  it('自分の手を送り、相手の手を盤に出す。相手の番には指せない', async () => {
    const fake = resume('sente')
    await userEvent.click(cell('７七'))
    await userEvent.click(cell('７六'))
    expect(fake.sent().at(-1)).toEqual({ type: 'move', ply: 0, code: '7776' })
    expect(screen.getByText('相手の番です')).toBeInTheDocument()
    await userEvent.click(cell('３三'))
    await userEvent.click(cell('３四'))
    expect(cell('３四')).toHaveAccessibleName('３四')

    fake.receive(moved(0, '7776'))
    fake.receive(moved(1, '3334'))
    expect(cell('３四')).toHaveAccessibleName('３四 後手の歩')
    expect(fake.sent().filter(({ type }) => type === 'move')).toHaveLength(1)
  })

  it('後手なら、自分の駒を手前に置く', () => {
    resume('gote', { moves: ['7776'] })
    expect(screen.getAllByRole('region', { name: /持ち駒/ }).at(-1)).toHaveAccessibleName(
      '後手の持ち駒'
    )
  })

  it('届かなかった手は、つなぎ直したときに送り直す', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const fake = resume('sente')
    await userEvent.click(cell('７七'))
    await userEvent.click(cell('７六'))
    fake.hangUp()
    expect(screen.getByRole('alert')).toHaveTextContent('通信が切れました')
    act(() => void vi.advanceTimersByTime(600))
    fake.connect()
    fake.receive(stateOf('sente'))
    expect(fake.sent().at(-1)).toEqual({ type: 'move', ply: 0, code: '7776' })
    expect(cell('７六')).toHaveAccessibleName('７六 先手の歩')
    vi.useRealTimers()
  })

  it('通信が切れている間は指せない', async () => {
    const fake = resume('sente')
    fake.network(false)
    expect(screen.getByText('通信切れ')).toBeInTheDocument()
    await userEvent.click(cell('７七'))
    await userEvent.click(cell('７六'))
    expect(cell('７七')).toHaveAccessibleName('７七 先手の歩')
  })

  it('断られた手は、元に戻す', async () => {
    const fake = resume('sente')
    await userEvent.click(cell('７七'))
    await userEvent.click(cell('７六'))
    fake.receive({ type: 'rejected', reason: 'illegal' })
    fake.receive(stateOf('sente'))
    expect(cell('７七')).toHaveAccessibleName('７七 先手の歩')
  })

  it('手番の相手が 3 分つながらなければ、勝ちにできる', async () => {
    const fake = resume('sente', { moves: ['7776'], clock: { ...CLOCK, thinkMs: 200_000 } })
    fake.receive({ type: 'presence', player: 'gote', online: false, offlineMs: 60_000 })
    expect(screen.getByText(/相手の通信が切れています/)).toHaveTextContent('1:00')
    expect(screen.getByRole('button', { name: '勝ちにする' })).toBeDisabled()
    fake.receive({ type: 'presence', player: 'gote', online: true, offlineMs: 0 })
    fake.receive({ type: 'presence', player: 'gote', online: false, offlineMs: 181_000 })
    await click('勝ちにする')
    expect(fake.sent().at(-1)).toEqual({ type: 'claimAbandoned' })

    fake.receive({ type: 'ended', ending: { reason: 'abandoned', winner: 'sente' } })
    const result = await screen.findByRole('dialog', { name: 'あなたの勝ち' })
    expect(result).toHaveTextContent('相手の通信が切れたままでした。')
    expect(fake.seat()).toBeNull()
  })

  it('投了は部屋に送り、結果が届いてから終わる。履歴にも残る', async () => {
    const fake = resume('gote', { moves: ['7776'] })
    await click('投了')
    await click('投了する')
    expect(fake.sent().at(-1)).toEqual({ type: 'resign' })
    expect(screen.queryByRole('dialog')).toBeNull()
    fake.receive({ type: 'ended', ending: { reason: 'resign', winner: 'sente' } })
    expect(await screen.findByRole('dialog', { name: '相手の勝ち' })).toHaveTextContent(
      'あなたが投了しました。'
    )
    expect(JSON.parse(localStorage.getItem('shogi_game_history_v2')!)).toHaveLength(1)
  })

  it('終局したら、操作の数だけを 1 度送る', async () => {
    const fake = resume('sente', { moves: ['7776', '3334'] })
    // 指せない所 → ２七の歩を選ぶ → ６七の歩に選び直す
    await userEvent.click(cell('５五'))
    await userEvent.click(cell('２七'))
    await userEvent.click(cell('６七'))
    fake.receive({ type: 'ended', ending: { reason: 'resign', winner: 'sente' } })
    const reports = fake.sent().filter(({ type }) => type === 'operations')
    expect(reports).toEqual([
      {
        type: 'operations',
        screen: 'pc',
        reselects: 1,
        misses: 1,
        firstTouchMs: expect.any(Number)
      }
    ])
  })

  it('対局中は、待ったとやり直しができない', () => {
    resume('sente', { moves: ['7776', '3334'] })
    expect(screen.getByRole('button', { name: '待った' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '初めからやり直す' })).toBeDisabled()
  })

  it('ほかの画面で開いたら、ここでは指せないと知らせる', () => {
    const fake = resume('sente')
    fake.hangUp(CLOSE.replaced)
    expect(screen.getByRole('alert')).toHaveTextContent('ほかの画面')
    expect(fake.seat()).not.toBeNull()
  })

  it('残り時間は、サーバーの時計に合わせる', () => {
    resume('sente', { clock: { ...CLOCK, thinkMs: 90_000 } })
    expect(screen.getByText(/^8:(30|29)$/)).toBeInTheDocument()
  })

  async function openSearch() {
    const fake = createFakeRooms()
    renderApp({ services: { online: fake.rooms } })
    await click(/^対人戦/)
    await userEvent.click(screen.getByRole('radio', { name: '相手を探す' }))
    await click('相手を探す')
    return fake
  }

  it('相手を探すと、見つかったらすぐに始まる', async () => {
    const fake = await openSearch()
    const dialog = screen.getByRole('dialog', { name: '相手を探しています' })
    expect(dialog).toHaveTextContent('10分 ＋ 秒読み 30 秒')
    fake.connect()
    fake.receive('pong')
    expect(dialog).toHaveTextContent('接続中')
    fake.receive({ type: 'matched', ...SEAT, player: 'gote' })
    expect(fake.lines).toHaveLength(2)
    fake.connect()
    fake.receive(stateOf('gote'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText('あなたは後手です。相手から指します。')).toBeInTheDocument()
  })

  it('1 分見つからなければ、招待と CPU 戦もすすめる', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const fake = await openSearch()
    expect(screen.queryByRole('button', { name: '友だちを招待' })).toBeNull()
    fake.connect()
    fake.receive('pong')
    act(() => void vi.advanceTimersByTime(8_000))
    for (let i = 0; i < 6; i++) {
      act(() => void vi.advanceTimersByTime(10_000))
      fake.receive('pong')
    }
    expect(screen.getByRole('dialog')).toHaveTextContent('まだ見つかっていません。')
    await click('友だちを招待')
    expect(fake.lines[0].closed).toBe(true)
    expect(screen.getByRole('radio', { name: 'リンクで招待' })).toBeChecked()
    vi.useRealTimers()
  })

  it('探すのをやめると設定に戻り、断られたら理由を出す', async () => {
    const fake = await openSearch()
    await click('やめる')
    expect(fake.lines[0].closed).toBe(true)
    expect(screen.getByRole('radio', { name: '相手を探す' })).toBeChecked()
    await click('相手を探す')
    fake.hangUp(CLOSE.tooMany)
    expect(screen.getByRole('alert')).toHaveTextContent('いまは新しい対局を受け付けていません')
  })

  it('運営が終わらせた対局は、勝敗なしで終わる', async () => {
    const fake = resume('sente', { moves: ['7776'] })
    fake.receive({ type: 'ended', ending: { reason: 'stopped', winner: null } })
    const result = await screen.findByRole('dialog', { name: '勝敗なし' })
    expect(result).toHaveTextContent('運営が対局を終了しました。結果を対局履歴に保存しました。')
  })

  it('閉じている入口だけ選べず、理由が出る', async () => {
    const notices = fakeBoard({ closed: { match: true, invite: false } })
    renderApp({ services: { online: createFakeRooms().rooms, notices } })
    await click(/^対人戦/)
    expect(await screen.findByText('「相手を探す」は、いま休止しています。')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: '相手を探す' })).toBeDisabled()
    await userEvent.click(screen.getByRole('radio', { name: 'リンクで招待' }))
    expect(screen.getByRole('button', { name: '招待のリンクを作る' })).toBeEnabled()
  })

  it('選んだあとに閉じたら、押せなくなる。この端末では指せる', async () => {
    let close = () => {}
    const { load, ...board } = fakeBoard({ closed: { match: true, invite: true } })
    const told = new Promise<void>((resolve) => (close = resolve))
    const notices = { ...board, load: () => told.then(load) }
    renderApp({ services: { online: createFakeRooms().rooms, notices } })
    await click(/^対人戦/)
    await userEvent.click(screen.getByRole('radio', { name: '相手を探す' }))
    close()
    expect(await screen.findByText('オンラインの対局は、いま休止しています。')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '相手を探す' })).toBeDisabled()
    await userEvent.click(screen.getByRole('radio', { name: 'この端末で交代' }))
    expect(within(setupDialog('human')).getByRole('button', { name: '対局を始める' })).toBeEnabled()
  })

  it('お知らせを、遊び方を選ぶ画面に文字のまま出す', async () => {
    const text = '<b>新しい</b>ストーリーを足しました。'
    const notices = fakeBoard({ notices: [{ id: 'a', text, important: true }] })
    renderApp({ services: { notices } })
    const list = await screen.findByRole('list', { name: '運営からのお知らせ' })
    expect(list).toHaveTextContent(`大事なお知らせ${text}`)
  })
})
