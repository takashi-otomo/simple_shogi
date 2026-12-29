import { act, screen, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { createGameSession, gameSessionReducer, type GameSession } from './application/gameSession'
import type { CpuOpponent } from './domain/cpu/opponent'
import type { GameRecord } from './domain/record/types'
import { createLocalStorageGameRecordRepository } from './infrastructure/storage/localStorageGameRecordRepository'
import { makePosition, sq } from './test/fixtures'
import { memoryStorage } from './test/memoryStorage'
import { pickMode, setupDialog, startMode, switchMode } from './test/playMode'
import { renderApp } from './test/renderApp'
import { playingSession } from './test/sessions'

const HISTORY_KEY = 'shogi_game_history_v2'

const button = (name: string) => screen.getByRole('button', { name })
const dialog = (name: string) => screen.getByRole('dialog', { name })
const queryDialog = (name?: string) => screen.queryByRole('dialog', name ? { name } : undefined)

/** 盤のマス。アクセシブル名は「７七 先手の歩」、空きマスは「７六」 */
const cell = (name: string) =>
  within(screen.getByRole('grid', { name: '将棋盤' })).getByRole('button', { name })

const komadai = (name: '先手の持ち駒' | '後手の持ち駒') => screen.getByRole('region', { name })

const turnStatus = () => screen.getByRole('status')

const historyRegion = () => screen.getByRole('region', { name: '対局履歴' })
const kifuRows = () => within(screen.getByRole('list', { name: '棋譜' })).getAllByRole('listitem')

function storedHistory(): GameRecord[] {
  return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]') as GameRecord[]
}

async function clickInDialog(user: UserEvent, title: string, name: string) {
  await user.click(within(dialog(title)).getByRole('button', { name }))
}

/** 描画して開始ダイアログから対局を始める */
async function startGame(): Promise<UserEvent> {
  const user = userEvent.setup()
  renderApp()
  await startMode('human', user)
  return user
}

async function play(user: UserEvent, from: string, to: string) {
  await user.click(cell(from))
  await user.click(cell(to))
}

/** ▲７六歩 △３四歩 */
async function playOpening(user: UserEvent) {
  await play(user, '７七 先手の歩', '７六')
  await play(user, '３三 後手の歩', '３四')
}

/** ▲７六歩 △３四歩 ▲２二角成 △同銀 */
async function playBishopExchange(user: UserEvent) {
  await playOpening(user)
  await play(user, '８八 先手の角', '２二 後手の角')
  await clickInDialog(user, '成りますか？', '成る')
  await play(user, '３一 後手の銀', '２二 先手の馬')
}

function expectInitialPosition() {
  expect(cell('７七 先手の歩')).toBeInTheDocument()
  expect(cell('７六')).toBeInTheDocument()
  expect(cell('３三 後手の歩')).toBeInTheDocument()
  expect(cell('３四')).toBeInTheDocument()
  expect(cell('８八 先手の角')).toBeInTheDocument()
  expect(cell('２二 後手の角')).toBeInTheDocument()
}

/** ▲４八飛 △６二飛 ▲２八飛 △８二飛 を繰り返し、開始局面が 4 回目になる 1 手前まで指した状態 */
function beforeRepetition(): GameSession {
  const cycle = [
    ['28', '48'],
    ['82', '62'],
    ['48', '28'],
    ['62', '82']
  ]
  const moves = [...cycle, ...cycle, ...cycle].slice(0, -1)
  return moves.reduce(
    (state, [from, to]) =>
      gameSessionReducer(gameSessionReducer(state, { type: 'SELECT_SQUARE', square: sq(from) }), {
        type: 'SELECT_SQUARE',
        square: sq(to)
      }),
    gameSessionReducer(createGameSession(), { type: 'START' })
  )
}

describe('App（統合テスト）', { timeout: 20000 }, () => {
  describe('画面の構成', () => {
    it('盤の左右に記録を置き、「棋譜」と「対局履歴」を同時に表示する（タブで切り替えない）', async () => {
      const user = userEvent.setup()
      renderApp()
      await clickInDialog(user, '遊び方を選ぶ', '閉じる')
      expect(screen.getByRole('region', { name: '棋譜' })).toBeInTheDocument()
      expect(historyRegion()).toBeInTheDocument()
      expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    })

    it('中央の列は後手の帯・状態の行・盤・先手の帯、右の列は棋譜・対局履歴の順に並ぶ（リデザイン #99）', async () => {
      const user = userEvent.setup()
      const { container } = renderApp()
      await clickInDialog(user, '遊び方を選ぶ', '閉じる')
      const game = container.querySelector('.app__game')
      const records = container.querySelector('.app__records')
      expect(game).not.toBeNull()
      expect(records).not.toBeNull()
      const regions = (el: Element) =>
        Array.from(el.querySelectorAll('section[aria-label], section[aria-labelledby]')).map(
          (section) =>
            section.getAttribute('aria-label') ?? section.querySelector('h2')?.textContent
        )
      expect(regions(game!)).toEqual(['後手の持ち駒', '先手の持ち駒'])
      expect(regions(records!)).toEqual(['棋譜', '対局履歴'])
      // 手番の表示は盤のすぐ上（後手の帯と盤の間）
      const children = Array.from(game!.children).map((el) => el.className)
      expect(children.findIndex((c) => c.includes('app__status'))).toBe(1)
      expect(within(game as HTMLElement).getByRole('status')).toHaveTextContent('対局前です')
    })

    it('対局履歴は、対局中は閉じ、対局前と終局後は開いている。見出しのボタンで開け閉めできる', async () => {
      const user = userEvent.setup()
      renderApp()
      await clickInDialog(user, '遊び方を選ぶ', '閉じる')
      const toggle = () =>
        within(historyRegion()).getByRole('button', { name: /対局履歴を(開く|閉じる)/ })
      expect(toggle()).toHaveAttribute('aria-expanded', 'true')

      await user.click(button('対局を始める'))
      await startMode('human', user)
      expect(toggle()).toHaveAttribute('aria-expanded', 'false')
      expect(
        within(historyRegion()).queryByText('まだ対局の記録がありません')
      ).not.toBeInTheDocument()

      await user.click(toggle())
      expect(toggle()).toHaveAttribute('aria-expanded', 'true')
      expect(within(historyRegion()).getByText('まだ対局の記録がありません')).toBeInTheDocument()
    })
  })

  describe('対局の開始', () => {
    it('起動直後に「遊び方を選ぶ」が開き、選んで「対局を始める」と対局が始まる', async () => {
      const user = userEvent.setup()
      renderApp()

      expect(dialog('遊び方を選ぶ')).toBeInTheDocument()

      await startMode('human', user)

      expect(queryDialog()).not.toBeInTheDocument()
      expect(turnStatus()).toHaveTextContent('先手の番です')
      expect(turnStatus()).toHaveTextContent('1手目')
      expectInitialPosition()
    })

    it('閉じると盤は反応せず、ヘッダーの「対局を始める」から選び直せる', async () => {
      const user = userEvent.setup()
      renderApp()

      await clickInDialog(user, '遊び方を選ぶ', '閉じる')

      expect(queryDialog()).not.toBeInTheDocument()
      expect(turnStatus()).toHaveTextContent('対局前です')

      await user.click(cell('７七 先手の歩'))
      expect(cell('７七 先手の歩')).toHaveAttribute('data-state', 'piece')
      expect(cell('７六')).toHaveAttribute('data-state', 'empty')
      await user.click(cell('７六'))
      expect(cell('７七 先手の歩')).toBeInTheDocument()

      await user.click(button('対局を始める'))
      await startMode('human', user)

      expect(queryDialog()).not.toBeInTheDocument()
      expect(turnStatus()).toHaveTextContent('先手の番です')
      expect(turnStatus()).toHaveTextContent('1手目')

      await play(user, '７七 先手の歩', '７六')
      expect(cell('７六 先手の歩')).toBeInTheDocument()
    })
  })

  describe('指し手と棋譜', () => {
    it('▲７六歩 △３四歩が棋譜に残り、手番表示が3手目になる', async () => {
      const user = await startGame()

      await playOpening(user)

      expect(cell('７六 先手の歩')).toBeInTheDocument()
      expect(cell('３四 後手の歩')).toBeInTheDocument()
      expect(kifuRows()).toHaveLength(2)
      expect(kifuRows()[0]).toHaveTextContent('▲７六歩')
      expect(kifuRows()[1]).toHaveTextContent('△３四歩')
      expect(turnStatus()).toHaveTextContent('先手の番です')
      expect(turnStatus()).toHaveTextContent('3手目')
    })

    it('角を成って取ると持ち駒になり、△同銀で取り返せる', async () => {
      const user = await startGame()
      await playOpening(user)

      await play(user, '８八 先手の角', '２二 後手の角')
      expect(dialog('成りますか？')).toBeInTheDocument()
      await clickInDialog(user, '成りますか？', '成る')

      expect(queryDialog()).not.toBeInTheDocument()
      expect(cell('２二 先手の馬')).toBeInTheDocument()
      expect(kifuRows()[2]).toHaveTextContent('▲２二角成')
      expect(
        within(komadai('先手の持ち駒')).getByRole('button', { name: '角 1枚' })
      ).toBeInTheDocument()

      await play(user, '３一 後手の銀', '２二 先手の馬')

      expect(cell('２二 後手の銀')).toBeInTheDocument()
      expect(kifuRows()).toHaveLength(4)
      expect(kifuRows()[3]).toHaveTextContent('△同銀')
      expect(
        within(komadai('後手の持ち駒')).getByRole('button', { name: '角 1枚' })
      ).toBeInTheDocument()
    })

    it('持ち駒の角を空きマスに打つと、棋譜に「打」で残る', async () => {
      const user = await startGame()
      await playBishopExchange(user)

      await user.click(within(komadai('先手の持ち駒')).getByRole('button', { name: '角 1枚' }))
      await user.click(cell('５五'))

      expect(cell('５五 先手の角')).toBeInTheDocument()
      expect(kifuRows()).toHaveLength(5)
      expect(kifuRows()[4]).toHaveTextContent('▲５五角打')
      expect(within(komadai('先手の持ち駒')).getByText('なし')).toBeInTheDocument()
      expect(turnStatus()).toHaveTextContent('後手の番です')
      expect(turnStatus()).toHaveTextContent('6手目')
    })
  })

  describe('棋譜の書き出しと対局の再生', () => {
    it('指す前は棋譜の書き出しを押せず、1手指すと押せる', async () => {
      const user = await startGame()
      expect(button('棋譜をコピー')).toBeDisabled()
      expect(button('棋譜を保存')).toBeDisabled()
      await play(user, '７七 先手の歩', '７六')
      expect(button('棋譜をコピー')).toBeEnabled()
    })

    it('棋譜をコピーすると、KIF の文字列がクリップボードに入る', async () => {
      const user = await startGame()
      const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
      await playOpening(user)
      await user.click(button('棋譜をコピー'))
      expect(writeText).toHaveBeenCalledTimes(1)
      const kif = writeText.mock.calls[0][0]
      expect(kif).toContain('手合割：平手')
      expect(kif).toContain('   1 ７六歩(77)')
      expect(kif).toContain('   2 ３四歩(33)')
      expect(await screen.findByText('コピーしました')).toBeInTheDocument()
    })

    it('終局した対局を対局履歴から再生し、1手ずつ戻せる', async () => {
      const user = await startGame()
      await playOpening(user)
      await user.click(button('投了'))
      await clickInDialog(user, '先手が投了しますか？', '投了する')
      await user.click(within(dialog('後手の勝ち')).getByRole('button', { name: '盤面を見る' }))

      await user.click(within(historyRegion()).getByRole('button', { name: /の対局を再生$/ }))
      const replay = dialog('対局の再生')
      expect(replay).toHaveTextContent('2手目 △３四歩')
      await user.click(within(replay).getByRole('button', { name: '1手戻る' }))
      expect(replay).toHaveTextContent('1手目 ▲７六歩')
      expect(within(replay).getByRole('button', { name: '棋譜をコピー' })).toBeEnabled()

      await user.click(within(replay).getByRole('button', { name: '閉じる' }))
      expect(queryDialog('対局の再生')).not.toBeInTheDocument()
      // 再生は対局の局面を変えない
      expect(cell('７六 先手の歩')).toBeInTheDocument()
    })
  })

  describe('投了', () => {
    it('確認して投了すると結果ダイアログが出て、対局履歴に1件保存される', async () => {
      const user = await startGame()
      await playOpening(user)

      await user.click(button('投了'))
      await clickInDialog(user, '先手が投了しますか？', '投了する')

      const result = dialog('後手の勝ち')
      expect(result).toHaveTextContent('先手が投了しました。結果を対局履歴に保存しました。')

      await user.click(within(result).getByRole('button', { name: '盤面を見る' }))

      expect(queryDialog()).not.toBeInTheDocument()
      expect(button('新しい対局を始める')).toBeEnabled()
      expect(button('投了')).toBeDisabled()
      expect(cell('７六 先手の歩')).toBeInTheDocument()

      const panel = historyRegion()
      expect(panel).toHaveTextContent('これまでの1局')
      expect(within(panel).getAllByText('後手の勝ち（投了）')).toHaveLength(1)

      const records = storedHistory()
      expect(records).toHaveLength(1)
      expect(records[0]).toMatchObject({ winner: 'gote', endReason: 'resign', totalMoves: 2 })
      // 再生と棋譜の書き出しのために、指し手の列も保存する
      expect(records[0].moves).toEqual(['7776', '3334'])
    })

    it('StrictModeでも、終局した対局は1件だけ保存される', async () => {
      const user = userEvent.setup()
      renderApp({}, { reactStrictMode: true })
      await startMode('human', user)

      await user.click(button('投了'))
      await clickInDialog(user, '先手が投了しますか？', '投了する')

      expect(storedHistory()).toHaveLength(1)
    })
  })

  describe('途中の局面から', () => {
    const playingFrom = (opts: Parameters<typeof makePosition>[0]): GameSession =>
      playingSession(makePosition(opts))

    afterEach(() => {
      vi.useRealTimers()
    })

    it('行き所のない歩は確認なしで成り、通知が5秒で消える', async () => {
      // Testing Library は Vitest の fake timers を認識しないので、時間は自動でも進める
      vi.useFakeTimers({ shouldAdvanceTime: true })
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      renderApp({
        initialSession: playingFrom({
          rows: [
            '・ ・ ・ ・ ・ ・ v王 ・ ・',
            '^歩 ・ ・ ・ ・ ・ ・ ・ ・',
            '・ ・ ・ ・ ・ ・ ・ ・ ・',
            '・ ・ ・ ・ ・ ・ ・ ・ ・',
            '・ ・ ・ ・ ・ ・ ・ ・ ・',
            '・ ・ ・ ・ ・ ・ ・ ・ ・',
            '・ ・ ・ ・ ・ ・ ・ ・ ・',
            '・ ・ ・ ・ ・ ・ ・ ・ ・',
            '・ ・ ・ ・ ^王 ・ ・ ・ ・'
          ]
        })
      })
      expect(queryDialog()).not.toBeInTheDocument()

      await play(user, '９二 先手の歩', '９一')

      expect(queryDialog()).not.toBeInTheDocument()
      expect(cell('９一 先手のと')).toBeInTheDocument()
      expect(kifuRows()[0]).toHaveTextContent('▲９一歩成')
      const toast = screen.getByText('自動で成りました').closest('[role="status"]')
      expect(toast).toHaveTextContent(
        '歩は一段目では動けないため、成りを選ばずに「と」になりました（▲９一歩成）。'
      )

      act(() => {
        vi.advanceTimersByTime(5000)
      })

      expect(screen.queryByText('自動で成りました')).not.toBeInTheDocument()
    })

    it('結果から「この一手」を見返せる。閉じると終局の盤に戻り、履歴からは調べ直さない', async () => {
      const user = userEvent.setup()
      const scores = [0, 0, 900]
      const analyze = vi.fn(() => Promise.resolve({ score: scores.shift()! }))
      renderApp({ services: { analyst: { analyze } } })
      await startMode('human', user)
      await playOpening(user)
      await user.click(button('投了'))
      await clickInDialog(user, '先手が投了しますか？', '投了する')
      await clickInDialog(user, '後手の勝ち', 'この一手を見る')

      const replay = dialog('対局の再生')
      expect(await within(replay).findByText('2手目で形勢が大きく動きました')).toBeInTheDocument()
      expect(storedHistory()[0].analysis?.evaluations).toHaveLength(3)
      await user.click(within(replay).getByRole('button', { name: '閉じる' }))
      expect(queryDialog()).not.toBeInTheDocument()

      await user.click(within(historyRegion()).getByRole('button', { name: /再生/ }))
      expect(screen.queryByText('2手目で形勢が大きく動きました')).not.toBeInTheDocument()
      expect(analyze).toHaveBeenCalledTimes(3)
    })

    it('1 手も指さずに終わったら「この一手を見る」を出さない', async () => {
      const user = await startGame()
      await user.click(button('投了'))
      await clickInDialog(user, '先手が投了しますか？', '投了する')
      expect(
        within(dialog('後手の勝ち')).queryByRole('button', { name: 'この一手を見る' })
      ).not.toBeInTheDocument()
    })

    it('頭金で詰ますと結果ダイアログが出て、詰みとして保存される', async () => {
      const user = userEvent.setup()
      renderApp({
        initialSession: playingFrom({
          rows: [
            '・ ・ ・ ・ v王 ・ ・ ・ ・',
            '・ ・ ・ ・ ・ ・ ・ ・ ・',
            '・ ・ ・ ・ ^歩 ・ ・ ・ ・',
            '・ ・ ・ ・ ・ ・ ・ ・ ・',
            '・ ・ ・ ・ ・ ・ ・ ・ ・',
            '・ ・ ・ ・ ・ ・ ・ ・ ・',
            '・ ・ ・ ・ ・ ・ ・ ・ ・',
            '・ ・ ・ ・ ・ ・ ・ ・ ・',
            '・ ・ ・ ・ ^王 ・ ・ ・ ・'
          ],
          senteHand: { gold: 1 }
        })
      })

      await user.click(within(komadai('先手の持ち駒')).getByRole('button', { name: '金 1枚' }))
      await user.click(cell('５二'))

      // 詰んだ形を見せてから出す。記録は、待たずに保存する
      expect(queryDialog()).not.toBeInTheDocument()
      expect(storedHistory()).toHaveLength(1)
      expect(cell('５一 後手の玉').querySelector('.board-cell__flash')).not.toBeNull()

      const result = await screen.findByRole('dialog', { name: '先手の勝ち' }, { timeout: 2000 })
      expect(result).toHaveTextContent('後手の玉が詰みました。結果を対局履歴に保存しました。')
      await user.click(within(result).getByRole('button', { name: '盤面を見る' }))

      expect(queryDialog()).not.toBeInTheDocument()
      expect(cell('５一 後手の玉')).toHaveAttribute('data-state', 'check')
      expect(turnStatus()).toHaveTextContent('先手の勝ちで終わりました')
      const records = storedHistory()
      expect(records).toHaveLength(1)
      expect(records[0]).toMatchObject({ winner: 'sente', endReason: 'checkmate', totalMoves: 1 })
      expect(Number.isNaN(Date.parse(records[0].startedAt))).toBe(false)
    })
  })

  describe('直前の手の印', () => {
    const marked = () =>
      ['from', 'to'].map((v) =>
        document.querySelector(`.board [data-last="${v}"]`)?.getAttribute('aria-label')
      )

    it('指した手の行き先と元のマスに印が付き、待ったで 1 つ前の手の印に戻る', async () => {
      const user = await startGame()
      expect(marked()).toEqual([undefined, undefined])

      await playOpening(user)
      expect(marked()).toEqual(['３三', '３四 後手の歩'])

      await user.click(button('待った'))
      expect(marked()).toEqual(['７七', '７六 先手の歩'])
    })
  })

  describe('千日手', () => {
    it('同じ局面が4回現れると引き分けのダイアログが出て、対局履歴に1件保存される', async () => {
      const user = userEvent.setup()
      renderApp({ initialSession: beforeRepetition() }, { reactStrictMode: true })
      expect(queryDialog()).not.toBeInTheDocument()

      await play(user, '６二 後手の飛', '８二')

      const result = dialog('引き分け')
      expect(result).toHaveTextContent('千日手で引き分けになりました。')
      await user.click(within(result).getByRole('button', { name: '盤面を見る' }))

      expect(queryDialog()).not.toBeInTheDocument()
      expect(within(historyRegion()).getAllByText('引き分け（千日手）')).toHaveLength(1)
      const records = storedHistory()
      expect(records).toHaveLength(1)
      expect(records[0]).toMatchObject({ winner: null, endReason: 'repetition', totalMoves: 12 })
    })
  })

  describe('待った', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    it('1手指して「待った」を押すと、確認なしで初期局面・棋譜0手・先手の番に戻る', async () => {
      const user = await startGame()
      await play(user, '７七 先手の歩', '７六')

      await user.click(button('待った'))

      expect(queryDialog()).not.toBeInTheDocument()
      expectInitialPosition()
      expect(screen.queryByRole('list', { name: '棋譜' })).not.toBeInTheDocument()
      expect(screen.getByRole('region', { name: '棋譜' })).toHaveTextContent('0手')
      expect(turnStatus()).toHaveTextContent('先手の番です')
      expect(turnStatus()).toHaveTextContent('1手目')
      expect(button('待った')).toBeDisabled()
    })

    it('駒を取った手を待ったすると、駒台の駒が消えて取られた駒が盤に戻る', async () => {
      const user = await startGame()
      await playOpening(user)
      await play(user, '８八 先手の角', '２二 後手の角')
      await clickInDialog(user, '成りますか？', '成る')
      expect(within(komadai('先手の持ち駒')).queryByText('なし')).not.toBeInTheDocument()

      await user.click(button('待った'))

      expect(within(komadai('先手の持ち駒')).getByText('なし')).toBeInTheDocument()
      expect(cell('８八 先手の角')).toBeInTheDocument()
      expect(cell('２二 後手の角')).toBeInTheDocument()
      expect(kifuRows()).toHaveLength(2)
      expect(turnStatus()).toHaveTextContent('先手の番です')
      expect(turnStatus()).toHaveTextContent('3手目')
    })

    it('開始前と、1手も指していない対局中は無効', async () => {
      const user = userEvent.setup()
      renderApp()
      await clickInDialog(user, '遊び方を選ぶ', '閉じる')
      expect(button('待った')).toBeDisabled()

      await user.click(button('対局を始める'))
      await startMode('human', user)
      expect(button('待った')).toBeDisabled()

      await play(user, '７七 先手の歩', '７六')
      expect(button('待った')).toBeEnabled()
    })

    it('終局後は無効', async () => {
      const user = await startGame()
      await playOpening(user)

      await user.click(button('投了'))
      await clickInDialog(user, '先手が投了しますか？', '投了する')
      await clickInDialog(user, '後手の勝ち', '盤面を見る')

      expect(button('待った')).toBeDisabled()
    })

    it('待ったの後も時計は止まらず、戻った手番の「この手」は0から数え直す', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      const { container } = renderApp()
      await startMode('human', user)
      const sente = () => container.querySelector('.player-band--sente .player-plate')

      act(() => {
        vi.advanceTimersByTime(65_000)
      })
      await play(user, '７七 先手の歩', '７六')
      act(() => {
        vi.advanceTimersByTime(7000)
      })
      await user.click(button('待った'))

      expect(sente()).toHaveTextContent('この手 0:00')
      act(() => {
        vi.advanceTimersByTime(3000)
      })
      // 表示の更新は開始時刻から 1 秒ごとなので、切り捨てで 1 秒遅れて見えることがある
      expect(sente()).toHaveTextContent(/この手 0:0[23]/)
    })
  })

  describe('初めからやり直す', () => {
    it('確認してやり直すと初期配置と空の棋譜に戻り、開始ダイアログが開く', async () => {
      const user = await startGame()
      await playOpening(user)

      await user.click(button('初めからやり直す'))
      await clickInDialog(user, '初めからやり直しますか？', 'やり直す')

      expect(dialog('対人戦')).toBeInTheDocument()
      expect(queryDialog('初めからやり直しますか？')).not.toBeInTheDocument()
      expectInitialPosition()
      expect(screen.queryByRole('list', { name: '棋譜' })).not.toBeInTheDocument()
      expect(screen.getByText('対局はまだ始まっていません')).toBeInTheDocument()
      expect(turnStatus()).toHaveTextContent('対局前です')
      expect(storedHistory()).toHaveLength(0)
    })
  })

  describe('キーボード操作', () => {
    it('ダイアログが開いていないとき、Escで駒の選択を解除する', async () => {
      const user = await startGame()

      await user.click(cell('７七 先手の歩'))
      expect(cell('７七 先手の歩')).toHaveAttribute('data-state', 'selected')
      expect(cell('７六')).toHaveAttribute('data-state', 'hint')

      await user.keyboard('{Escape}')

      expect(cell('７七 先手の歩')).toHaveAttribute('data-state', 'piece')
      expect(cell('７六')).toHaveAttribute('data-state', 'empty')
    })

    it('遊び方の見出しを押してから Esc で閉じても、駒の選択は解除しない', async () => {
      const user = await startGame()
      await user.click(cell('７七 先手の歩'))
      await user.click(button('遊び方'))
      // フォーカスできない見出しを押すと、フォーカスはダイアログの外（body）に移る
      await user.click(screen.getByRole('heading', { name: '遊び方', level: 2 }))

      await user.keyboard('{Escape}')

      expect(queryDialog('遊び方')).not.toBeInTheDocument()
      expect(cell('７七 先手の歩')).toHaveAttribute('data-state', 'selected')
    })
  })

  describe('詰将棋モード', () => {
    it('対局中に切り替えると、確かめてから対局を打ち切り、同じ場所の盤で解ける', async () => {
      const user = await startGame()
      await playOpening(user)
      await switchMode('tsume', user)
      await clickInDialog(user, '今の対局を終了しますか？', '終了して切り替える')

      await clickInDialog(user, '1手詰 第1問', '始める')
      expect(screen.getAllByRole('grid', { name: '将棋盤' })).toHaveLength(1)
      expect(screen.queryByRole('region', { name: '棋譜' })).not.toBeInTheDocument()
      await user.click(button('金 1枚'))
      await user.click(cell('２二'))
      expect(turnStatus()).toHaveTextContent('正解！')
      // 打ち切った対局は記録に残さない
      expect(storedHistory()).toEqual([])
    })

    it('対局のモードを選び直すと、新しい対局を始められる', async () => {
      const user = await startGame()
      await playOpening(user)
      await switchMode('tsume', user)
      await clickInDialog(user, '今の対局を終了しますか？', '終了して切り替える')
      await clickInDialog(user, '1手詰 第1問', 'キャンセル')
      await switchMode('human', user)
      await clickInDialog(user, '対人戦', '対局を始める')

      expect(cell('７七 先手の歩')).toBeInTheDocument()
      await play(user, '７七 先手の歩', '７六')
      expect(kifuRows()).toHaveLength(1)
    })

    it('終局した対局の記録は、切り替えても残る', async () => {
      const user = await startGame()
      await playOpening(user)
      await user.click(button('投了'))
      await clickInDialog(user, '先手が投了しますか？', '投了する')
      await clickInDialog(user, '後手の勝ち', '盤面を見る')
      await switchMode('tsume', user)
      await clickInDialog(user, '1手詰 第1問', 'キャンセル')
      await switchMode('human', user)
      expect(storedHistory()).toHaveLength(1)
    })
  })

  describe('遊び方', () => {
    it.each([
      [
        '対局前',
        async () => {
          const user = userEvent.setup()
          renderApp()
          await clickInDialog(user, '遊び方を選ぶ', '閉じる')
          return user
        }
      ],
      ['対局中', startGame],
      [
        '終局後',
        async () => {
          const user = await startGame()
          await user.click(button('投了'))
          await clickInDialog(user, '先手が投了しますか？', '投了する')
          await clickInDialog(user, '後手の勝ち', '盤面を見る')
          return user
        }
      ]
    ] as const)(
      '%s: ガイドを開き、「閉じる」で閉じるとボタンにフォーカスが戻る',
      async (_, prepare) => {
        const user = await prepare()
        expect(queryDialog()).not.toBeInTheDocument()

        await user.click(button('遊び方'))
        expect(dialog('遊び方')).toBeInTheDocument()

        await clickInDialog(user, '遊び方', '閉じる')
        expect(queryDialog()).not.toBeInTheDocument()
        expect(button('遊び方')).toHaveFocus()
      }
    )
  })

  describe('対局の終わりと外部の機能', () => {
    it('StrictMode でも、終局した対局を保存先に足すのは 1 回だけ', async () => {
      const records = createLocalStorageGameRecordRepository(memoryStorage())
      const add = vi.spyOn(records, 'add')
      const user = userEvent.setup()
      renderApp({ services: { records } }, { reactStrictMode: true })
      await startMode('human', user)
      await user.click(button('投了'))
      await clickInDialog(user, '先手が投了しますか？', '投了する')
      expect(add).toHaveBeenCalledTimes(1)
    })

    it('指すと駒音を 1 回鳴らし、待ったでは鳴らさない', async () => {
      const playSound = vi.fn()
      const user = userEvent.setup()
      renderApp({ services: { soundPlayer: { play: playSound } } })
      await startMode('human', user)
      expect(playSound).not.toHaveBeenCalled()
      await play(user, '７七 先手の歩', '７六')
      expect(playSound).toHaveBeenCalledExactlyOnceWith('move')
      await user.click(button('待った'))
      expect(playSound).toHaveBeenCalledTimes(1)
    })

    it('対局中と再生のどちらからも、同じ形のファイル名で棋譜を保存する', async () => {
      const save = vi.fn()
      const user = userEvent.setup()
      renderApp({
        services: { fileSaver: { save }, clock: { now: () => new Date(2026, 11, 22, 10, 0, 0) } }
      })
      await startMode('human', user)
      await play(user, '７七 先手の歩', '７六')
      await user.click(button('棋譜を保存'))
      expect(save).toHaveBeenLastCalledWith(
        'shogi_20261222_1000.kifu',
        expect.stringMatching(/ {3}1 ７六歩\(77\)$/)
      )
      await user.click(button('投了'))
      await clickInDialog(user, '後手が投了しますか？', '投了する')
      await clickInDialog(user, '先手の勝ち', '盤面を見る')
      await user.click(within(historyRegion()).getByRole('button', { name: /再生/ }))
      await user.click(within(queryDialog()!).getByRole('button', { name: '棋譜を保存' }))
      expect(save).toHaveBeenCalledTimes(2)
      expect(save).toHaveBeenLastCalledWith(
        'shogi_20261222_1000.kifu',
        expect.stringMatching(/ {3}2 投了\nまで1手で先手の勝ち$/)
      )
    })
  })

  describe('対局履歴の削除', () => {
    // formatRecordDate はローカル時刻で表示するため、ローカル時刻から ISO 文字列を作る
    const record = (id: string, day: number, overrides: Partial<GameRecord> = {}): GameRecord => ({
      id,
      startedAt: new Date(2026, 11, day, 21, 38).toISOString(),
      endedAt: new Date(2026, 11, day, 21, 48).toISOString(),
      winner: 'sente',
      endReason: 'checkmate',
      totalMoves: 80,
      elapsedSeconds: 600,
      senteSeconds: 300,
      goteSeconds: 300,
      ...overrides
    })

    async function openHistory(): Promise<UserEvent> {
      localStorage.setItem(
        HISTORY_KEY,
        JSON.stringify([
          record('game_2', 10),
          record('game_1', 9, { winner: 'gote', endReason: 'resign' })
        ])
      )
      const user = userEvent.setup()
      renderApp()
      await clickInDialog(user, '遊び方を選ぶ', '閉じる')
      return user
    }

    it('行の削除ボタンから確認して、その1件を削除する', async () => {
      const user = await openHistory()
      expect(historyRegion()).toHaveTextContent('これまでの2局')

      await user.click(button('12月10日 21:38 の対局を削除'))
      expect(dialog('この対局を削除しますか？')).toHaveTextContent(
        '12月10日 21:38 の対局（先手の勝ち・詰み）を履歴から削除します。'
      )
      await clickInDialog(user, 'この対局を削除しますか？', '削除する')

      expect(queryDialog()).not.toBeInTheDocument()
      expect(historyRegion()).toHaveTextContent('これまでの1局')
      expect(
        screen.queryByRole('button', { name: '12月10日 21:38 の対局を削除' })
      ).not.toBeInTheDocument()
      expect(button('12月9日 21:38 の対局を削除')).toBeInTheDocument()
      expect(storedHistory().map((r) => r.id)).toEqual(['game_1'])
    })

    it.each([
      [{ winner: null, endReason: 'repetition' }, '引き分け・千日手'],
      [{ winner: 'sente', endReason: 'perpetualCheck' }, '先手の勝ち・連続王手の千日手']
    ] as const)('削除の確認文に結果を入れる（%o）', async (overrides, result) => {
      localStorage.setItem(HISTORY_KEY, JSON.stringify([record('game_1', 10, overrides)]))
      const user = userEvent.setup()
      renderApp()
      await clickInDialog(user, '遊び方を選ぶ', '閉じる')

      await user.click(button('12月10日 21:38 の対局を削除'))

      expect(dialog('この対局を削除しますか？')).toHaveTextContent(
        `12月10日 21:38 の対局（${result}）を履歴から削除します。`
      )
    })

    it('「履歴をすべて削除」から確認して、すべて削除する', async () => {
      const user = await openHistory()

      await user.click(button('履歴をすべて削除'))
      await clickInDialog(user, '対局履歴をすべて削除しますか？', 'すべて削除する')

      expect(queryDialog()).not.toBeInTheDocument()
      expect(screen.getByText('まだ対局の記録がありません')).toBeInTheDocument()
      expect(storedHistory()).toHaveLength(0)
    })
  })

  describe('対局の設定・時間切れ・音（フェーズ 2）', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    async function startWithSettings(user: UserEvent, opts: { sente?: string; main?: string }) {
      await pickMode('human', user)
      const dialog = setupDialog('human')
      if (opts.sente) await user.type(within(dialog).getByLabelText('先手の名前'), opts.sente)
      if (opts.main) await user.selectOptions(within(dialog).getByLabelText('持ち時間'), opts.main)
      await user.click(within(dialog).getByRole('button', { name: '対局を始める' }))
    }

    it('選んだ設定はブラウザに保存され、次に開いたときの初期値になる', async () => {
      const user = userEvent.setup()
      const { unmount } = renderApp()
      await startWithSettings(user, { sente: '山田', main: '600' })
      expect(JSON.parse(localStorage.getItem('shogi_game_settings_v1') ?? '{}')).toMatchObject({
        players: { sente: '山田', gote: '' },
        timeControl: { mainSeconds: 600, byoyomiSeconds: 0 }
      })
      // 対局者の欄に名前、大きい数字は残り時間
      const plate = document.querySelector('.player-band--sente .player-plate')
      expect(plate).toHaveTextContent('山田')
      expect(plate).toHaveTextContent('10:00')
      unmount()

      renderApp()
      await pickMode('human', user)
      const dialog = setupDialog('human')
      expect(within(dialog).getByLabelText('先手の名前')).toHaveValue('山田')
      expect(within(dialog).getByLabelText('持ち時間')).toHaveValue('600')
    })

    it('切れ負けで持ち時間を使い切ると終局し、時間切れとして記録される', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      renderApp()
      await startWithSettings(user, { sente: '山田', main: '300' })

      act(() => {
        vi.advanceTimersByTime(301_000)
      })

      const result = await screen.findByRole('dialog', { name: '後手の勝ち' })
      expect(result).toHaveTextContent('先手（山田）の持ち時間が切れました。')
      expect(storedHistory()).toHaveLength(1)
      expect(storedHistory()[0]).toMatchObject({
        winner: 'gote',
        endReason: 'timeout',
        players: { sente: '山田', gote: '' },
        timeControl: { mainSeconds: 300, byoyomiSeconds: 0 }
      })
    })

    it('ヘッダーの「音」で音のあり・なしを切り替え、設定を保存する', async () => {
      const user = await startGame()
      const toggle = screen.getByRole('button', { name: '音' })
      expect(toggle).toHaveAttribute('aria-pressed', 'true')
      await user.click(toggle)
      expect(toggle).toHaveAttribute('aria-pressed', 'false')
      expect(localStorage.getItem('shogi_sound_v1')).toBe('false')
    })

    it('ヘッダーの「利き」で盤の利きの表示を切り替え、詰将棋にも引き継ぎ、設定を保存する', async () => {
      const user = await startGame()
      const toggle = screen.getByRole('button', { name: '利き' })
      expect(toggle).toHaveAttribute('aria-pressed', 'false')
      expect(screen.getByRole('button', { name: '５八' })).toBeInTheDocument()

      await user.click(toggle)
      expect(toggle).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByRole('button', { name: '５八 先手の利き4' })).toBeInTheDocument()
      expect(localStorage.getItem('shogi_attack_display_v1')).toBe('true')

      await switchMode('tsume', user)
      await clickInDialog(user, '今の対局を終了しますか？', '終了して切り替える')
      // 始めるまでは駒が出ないので、利きも出ない
      expect(screen.getByRole('button', { name: '２二' })).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: '始める' }))
      expect(screen.getByRole('button', { name: '２二 先手の利き1、後手の利き1' })).toBeVisible()
    })
  })
})

describe('CPU との対局の見え方', () => {
  const render = (cpuSide: 'sente' | 'gote') => {
    const cpu: CpuOpponent = { side: cpuSide, level: 3, style: 'bougin' }
    // CPU の思考は動かさない
    const services = { cpu: { choose: () => new Promise<never>(() => {}) } }
    renderApp({
      initialSession: gameSessionReducer(createGameSession(), { type: 'START', cpu }),
      services
    })
  }
  const isAbove = (a: HTMLElement, b: HTMLElement) =>
    Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
  const corner = () =>
    within(screen.getByRole('grid', { name: '将棋盤' })).getAllByRole('button')[0]

  it('自分が後手なら、後手の駒台と盤の向きが手前になる', () => {
    render('sente')
    expect(corner()).toHaveAccessibleName('１九 先手の香')
    expect(isAbove(komadai('先手の持ち駒'), komadai('後手の持ち駒'))).toBe(true)
  })

  it('自分が先手なら、いままでと同じ向き', () => {
    render('gote')
    expect(corner()).toHaveAccessibleName('９一 後手の香')
    expect(isAbove(komadai('後手の持ち駒'), komadai('先手の持ち駒'))).toBe(true)
  })

  it('CPU の番に投了しても、投了するのは自分と案内する', async () => {
    render('sente')
    const user = userEvent.setup()
    await user.click(button('投了'))
    expect(dialog('後手が投了しますか？')).toBeInTheDocument()
  })
})
