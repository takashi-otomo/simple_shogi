import type { GuideHelperId } from '../application/ports/guideHelper'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
  type MockInstance
} from 'vitest'
import { GUIDE } from './content'
import { GUIDE_TACTICS } from './tactics/content'
import { GuideDialog } from './GuideDialog'
import { formatTimestamp } from './format'
import type { GuideVideoTimeline } from './types'
import timelineJson from './videoTimeline.json'

vi.mock('./fullbody/loadEngine', async (original) => ({
  ...(await original<typeof import('./fullbody/loadEngine')>()),
  hasPictures: () => true
}))
// モデルは公開用の組み立てでだけ差し込むので、手元にあってもなくても同じ結果にする
vi.mock('./three/models', () => ({
  modelFiles: (id: string) =>
    ['witch', 'devil'].includes(id) ? { 'model.gltf': `/${id}.gltf` } : undefined
}))

const timeline = timelineJson as Record<string, GuideVideoTimeline>

const steps = GUIDE.sections.flatMap((s) => s.steps)

/** 目次の上の層（章と「戦法」）のリンク。戦法と場面は、その下の層に入れ子で並ぶ */
const topLinks = () =>
  Array.from(
    screen
      .getByRole('navigation', { name: '目次' })
      .querySelectorAll<HTMLAnchorElement>(':scope > ul > li > a')
  )
const shots = steps.flatMap((s) => (s.shot ? [s.shot] : []))

describe('GuideDialog', () => {
  const listeners: ((event: KeyboardEvent) => void)[] = []
  afterEach(() => {
    for (const listener of listeners.splice(0)) document.removeEventListener('keydown', listener)
  })

  it('open でなければ何も描画しない', () => {
    const { container } = render(<GuideDialog open={false} onClose={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('「遊び方」ダイアログに、目次と各セクション・ステップを表示する', () => {
    render(<GuideDialog open onClose={vi.fn()} />)
    const dialog = screen.getByRole('dialog', { name: '遊び方' })
    const links = topLinks()
    expect(links.map((link) => link.textContent)).toEqual([
      ...GUIDE.sections.map((s) => s.title),
      '戦法',
      '利用規約',
      'サイトポリシー（個人情報の扱い）'
    ])
    for (const [i, section] of GUIDE.sections.entries()) {
      const heading = within(dialog).getByRole('heading', { level: 3, name: section.title })
      expect(links[i]).toHaveAttribute('href', `#${heading.closest('section')!.id}`)
    }
    // 利用規約とサイトポリシーの小見出しは、手順ではないので除く
    const stepHeadings = within(dialog)
      .getAllByRole('heading', { level: 4 })
      .filter((heading) => !heading.closest('.guide__privacy'))
    expect(stepHeadings).toHaveLength(steps.length)
  })

  it('オンラインの版でだけ、離れた人と対局する章を、CPU との対局の次に出す', () => {
    const { rerender } = render(<GuideDialog open onClose={vi.fn()} />)
    const titles = () => topLinks().map((link) => link.textContent)
    expect(titles()).not.toContain('離れた人と対局する')
    rerender(<GuideDialog open onClose={vi.fn()} playsOnline />)
    expect(titles()[titles().indexOf('離れた人と対局する') - 1]).toBe('CPU と対局する')
    expect(screen.getByRole('heading', { level: 4, name: '相手を探す' })).toBeInTheDocument()
  })

  describe('目次の連動', () => {
    /** 本文の上端を 100 として、各セクションの上端を並べた位置に見せかける */
    function placeSections(tops: number[]) {
      const body = document.querySelector('.guide__body') as HTMLElement
      body.getBoundingClientRect = () => ({ top: 100, bottom: 700 }) as DOMRect
      const sections = Array.from(body.querySelectorAll('section'))
      sections.forEach((section, i) => {
        section.getBoundingClientRect = () => ({ top: tops[i] }) as DOMRect
      })
      return body
    }
    const current = () =>
      within(screen.getByRole('navigation', { name: '目次' }))
        .getAllByRole('link')
        .filter((link) => link.getAttribute('aria-current') === 'location')
        .map((link) => link.textContent)

    it('開いた直後は、最初のセクションが目次で選ばれている', () => {
      render(<GuideDialog open onClose={vi.fn()} />)
      expect(current()).toEqual([GUIDE.sections[0].title])
    })

    it('本文をスクロールすると、本文の上端を過ぎた最後のセクションが目次で選ばれる', () => {
      render(<GuideDialog open onClose={vi.fn()} />)
      const tops = GUIDE.sections.map((_, i) => 100 + (i - 1) * 500 - 50)
      // 2 つ目のセクションの上端が本文の上端より少し上にある
      const body = placeSections(tops)
      fireEvent.scroll(body)
      expect(current()).toEqual([GUIDE.sections[1].title])
    })

    it('本文の一番下までスクロールすると、最後のセクションが選ばれる', () => {
      render(<GuideDialog open onClose={vi.fn()} />)
      const body = placeSections(GUIDE.sections.map((_, i) => 100 + i * 2000))
      Object.defineProperty(body, 'scrollHeight', { configurable: true, value: 5000 })
      Object.defineProperty(body, 'clientHeight', { configurable: true, value: 600 })
      body.scrollTop = 4400
      fireEvent.scroll(body)
      expect(current()).toEqual(['サイトポリシー（個人情報の扱い）'])
    })

    it('目次の項目を押すと、すぐにその項目が選ばれる', async () => {
      render(<GuideDialog open onClose={vi.fn()} />)
      const nav = screen.getByRole('navigation', { name: '目次' })
      await userEvent.click(within(nav).getByRole('link', { name: GUIDE.sections[2].title }))
      expect(current()).toEqual([GUIDE.sections[2].title])
    })
  })

  it('本文の末尾に、音声のクレジットを出す', () => {
    render(<GuideDialog open onClose={vi.fn()} />)
    const credit = screen.getByText('音声: VOICEVOX:冥鳴ひまり')
    expect(credit).toHaveClass('guide__credit')
    const body = credit.closest('.guide__body')!
    expect(body.lastElementChild).toBe(credit)
  })

  it('使われ方を送るときは、送るもの・送らないもの・止め方を説明する', () => {
    render(<GuideDialog open onClose={vi.fn()} sendsUsage />)
    const note = screen.getByRole('heading', {
      name: 'サイトポリシー（個人情報の扱い）'
    }).parentElement!
    expect(note).not.toHaveTextContent('個人情報を集めません')
    expect(note).toHaveTextContent('Google Analytics で使われ方を調べています')
    expect(note).toHaveTextContent('IP アドレスも Google に届きます')
    expect(note).toHaveTextContent('入力した名前と棋譜は Google に送りません')
    for (const name of ['Google での情報の扱い', '送らないようにする（Google のアドオン）']) {
      expect(within(note).getByRole('link', { name })).toBeInTheDocument()
    }
  })

  it('送らないときは、個人情報を集めないことと、配信のために処理される情報を説明する', () => {
    render(<GuideDialog open onClose={vi.fn()} />)
    const note = screen.getByRole('heading', {
      name: 'サイトポリシー（個人情報の扱い）'
    }).parentElement!
    expect(note).toHaveTextContent('運営者は、個人情報を集めません')
    expect(note).toHaveTextContent('このブラウザーの中だけに保存')
    expect(note).toHaveTextContent('Cloudflare が IP アドレスなどを処理します')
    expect(screen.getByRole('link', { name: '書体の使用許諾' })).toHaveAttribute(
      'href',
      '/licenses/fonts.txt'
    )
  })

  it('オンラインの対局ができる版だけ、サーバーに残す記録を説明する', () => {
    const { rerender } = render(<GuideDialog open onClose={vi.fn()} />)
    const note = () =>
      screen.getByRole('heading', { name: 'サイトポリシー（個人情報の扱い）' }).parentElement!
    expect(note()).not.toHaveTextContent('サーバーに残し')
    rerender(<GuideDialog open onClose={vi.fn()} playsOnline />)
    expect(screen.getByRole('link', { name: 'QR コードの部品の使用許諾' })).toHaveAttribute(
      'href',
      '/licenses/qrcode-generator.txt'
    )
    expect(note()).toHaveTextContent('棋譜、考慮時間、相手が見つかるまでの時間')
    expect(note()).toHaveTextContent('画面の種類、操作の回数と速さ')
    expect(note()).toHaveTextContent('だれが指したかは残しません')
    expect(note()).toHaveTextContent('サーバーに残し、運営が使う Notion にも写します')
    expect(note()).toHaveTextContent('記録は 180 日で消します')
  })

  it('全身で動く案内役がいる版だけ、動きに使った計算の使用許諾を出す', () => {
    const link = () => screen.queryByRole('link', { name: '案内役の動きの使用許諾' })
    render(<GuideDialog open onClose={vi.fn()} />)
    expect(link()).toBeNull()
    cleanup()
    vi.stubEnv('VITE_GUIDE_NARU', 'on')
    render(<GuideDialog open onClose={vi.fn()} />)
    expect(link()).toHaveAttribute('href', '/licenses/guide-avatar.txt')
    vi.unstubAllEnvs()
  })

  it('3D の案内役がいる版だけ、表示に使う部品の使用許諾を出す', () => {
    const link = () => screen.queryByRole('link', { name: '3D の表示に使う部品の使用許諾' })
    render(<GuideDialog open onClose={vi.fn()} />)
    expect(link()).toBeNull()
    cleanup()
    vi.stubEnv('VITE_GUIDE_3D', 'on')
    render(<GuideDialog open onClose={vi.fn()} />)
    expect(link()).toHaveAttribute('href', '/licenses/three.txt')
    vi.unstubAllEnvs()
  })

  it('選んでいた案内役の条件をまだ満たしていなければ、イトハが出る', () => {
    vi.stubEnv('VITE_GUIDE_3D', 'on')
    const helperSetting = {
      load: () => 'devil' as const,
      save: vi.fn(),
      loadSpeed: () => 'normal' as const,
      saveSpeed: vi.fn(),
      loadResting: () => false,
      saveResting: vi.fn()
    }
    const props = { open: true, onClose: vi.fn(), animates: false, helperSetting }
    render(<GuideDialog {...props} />)
    expect(screen.getByRole('button', { name: '案内役を京子さんに交代' })).toBeInTheDocument()
    cleanup()
    const achieved = {
      'win-level-10': { achievedAt: '2027-01-02T00:00:00Z', usedUndo: false }
    }
    render(<GuideDialog {...props} achieved={achieved} />)
    // こあくまは最後の人なので、次はイトハに戻る
    expect(screen.getByRole('button', { name: '案内役をイトハに交代' })).toBeInTheDocument()
    vi.unstubAllEnvs()
  })

  it('駒ごとの動き方を、名前と説明の付いた図で出す', () => {
    render(<GuideDialog open onClose={vi.fn()} />)
    const knight = screen.getByRole('img', {
      name: '桂馬（けいま）の動き方の図: 2 マス前の、1 つ左か 1 つ右'
    })
    expect(knight.querySelectorAll('.piece-moves__dot')).toHaveLength(2)
    expect(knight.closest('li')).toHaveTextContent('桂馬（けいま）2 マス前の、1 つ左か 1 つ右')
  })

  it('画像は代替テキスト付きで、番号付きの凡例を添える', () => {
    render(<GuideDialog open onClose={vi.fn()} />)
    for (const shot of shots) {
      const image = screen.getByRole('img', { name: shot.alt })
      expect(image).toHaveAttribute('src', `/guide/images/${shot.id}.png`)
      const legend = image.closest('figure')!
      for (const h of shot.highlights) expect(legend).toHaveTextContent(h.caption)
    }
    expect(screen.getByText(/^① 次の相手に挑む$/)).toBeInTheDocument()
  })

  it('案内役は、戦法のほかの章の、すべての図を説明する', () => {
    render(<GuideDialog open onClose={vi.fn()} />)
    const pictures = [...document.querySelectorAll('[data-helper-shot]')]
    const shots = GUIDE.sections.flatMap(({ steps }) => steps.flatMap(({ shot }) => shot ?? []))
    expect(pictures.map((p) => p.getAttribute('data-helper-shot'))).toEqual(
      shots.map(({ id }) => id)
    )
  })

  it('動画と案内役の違いを、本文の先頭に書く', () => {
    render(<GuideDialog open onClose={vi.fn()} />)
    const [video, helper] = within(
      screen.getByRole('list', { name: '動画と案内役の違い' })
    ).getAllByRole('listitem')
    expect(video).toHaveTextContent('動画音声つき。操作の流れを通して見る')
    expect(helper).toHaveTextContent('案内役音声なし。図の番号を順に説明する')
  })

  it('交代した案内役を覚え、次に開いたときも、その人がいる', () => {
    let saved: GuideHelperId = 'itoha'
    const helperSetting = {
      load: () => saved,
      save: (id: GuideHelperId) => void (saved = id),
      loadResting: () => false,
      saveResting: () => {},
      loadSpeed: () => 'normal' as const,
      saveSpeed: () => {}
    }
    const { unmount } = render(
      <GuideDialog open onClose={() => {}} animates={false} helperSetting={helperSetting} />
    )
    fireEvent.click(screen.getByRole('button', { name: '案内役を京子さんに交代' }))
    expect(screen.getByRole('group', { name: '京子さんの説明' })).toHaveTextContent('宮内 京子です')
    expect(saved).toBe('kyoko')
    unmount()
    render(<GuideDialog open onClose={() => {}} animates={false} helperSetting={helperSetting} />)
    expect(screen.getByRole('button', { name: '京子さんに説明してもらう' })).toBeInTheDocument()
  })

  it('歯車から文字の速さを選ぶと、すぐに覚え、見本を出す。Esc では、設定だけを閉じる', () => {
    const saveSpeed = vi.fn()
    const onClose = vi.fn()
    const helperSetting = {
      load: () => 'itoha' as const,
      save: () => {},
      loadResting: () => false,
      saveResting: () => {},
      loadSpeed: () => 'slow' as const,
      saveSpeed
    }
    render(<GuideDialog open onClose={onClose} helperSetting={helperSetting} />)
    fireEvent.click(screen.getByRole('button', { name: '案内役の設定' }))
    const dialog = screen.getByRole('dialog', { name: '案内役の設定' })
    expect(within(dialog).getByRole('radio', { name: 'ゆっくり' })).toBeChecked()
    fireEvent.click(within(dialog).getByRole('radio', { name: '一度に出す' }))
    expect(saveSpeed).toHaveBeenCalledWith('instant')
    expect(within(dialog).getByTestId('speed-sample')).toHaveTextContent(
      '駒を選んで、動かしてみよう。'
    )
    fireEvent.keyDown(within(dialog).getByRole('radio', { name: '一度に出す' }), { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: '案内役の設定' })).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('休ませた案内役は、図の説明も印もやめて影になる。次に開いても休んでいて、呼ぶと戻る', () => {
    let resting = false
    const helperSetting = {
      load: () => 'itoha' as const,
      save: () => {},
      loadResting: () => resting,
      saveResting: (next: boolean) => void (resting = next),
      loadSpeed: () => 'normal' as const,
      saveSpeed: () => {}
    }
    const guide = () => (
      <GuideDialog open onClose={() => {}} animates={false} helperSetting={helperSetting} />
    )
    const { unmount } = render(guide())
    const legends = () => screen.queryAllByTitle('案内役が説明します')
    expect(legends()).toHaveLength(88)
    fireEvent.click(screen.getByRole('button', { name: '案内役を休ませる' }))
    expect(resting).toBe(true)
    expect(legends()).toHaveLength(0)
    expect(screen.getByRole('list', { name: '動画と案内役の違い' })).toHaveTextContent(
      '案内役休み中。左下の影を押すと戻る'
    )
    unmount()
    render(guide())
    expect(legends()).toHaveLength(0)
    fireEvent.click(screen.getByText('案内役を呼ぶ'))
    expect(resting).toBe(false)
    expect(legends()).toHaveLength(88)
    expect(screen.getByRole('group', { name: 'イトハの説明' })).toHaveTextContent('イトハです')
  })

  it('「閉じる」は、案内役の操作と取り違えないよう、段の中ではなく、題名のすぐ後に 1 つだけ置く', () => {
    render(<GuideDialog open onClose={vi.fn()} />)
    const close = screen.getByRole('button', { name: '閉じる' })
    expect(close.closest('.dialog__actions')).toBeNull()
    expect(screen.getByRole('heading', { name: '遊び方' }).nextElementSibling).toBe(close)
    expect(close).toHaveFocus()
  })

  it('案内役のイトハは下の段に 1 人だけいて、図の凡例を押すと、その番号を説明する', () => {
    render(<GuideDialog open onClose={vi.fn()} />)
    const itoha = screen.getByRole('button', { name: 'イトハに説明してもらう' })
    expect(itoha.closest('.dialog__actions')).not.toBeNull()
    expect(screen.queryByRole('group', { name: 'イトハの説明' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^② 勝った相手と対局する/ }))
    expect(screen.getByRole('group', { name: 'イトハの説明' })).toHaveTextContent('対 CPU 戦')
  })

  it('話している図の見出しだけを強調し、次の図へ移ると、見出しの強調も移る', () => {
    render(<GuideDialog open onClose={vi.fn()} />)
    const talking = () =>
      [...document.querySelectorAll('.guide__step[data-talking="true"] h4')].map(
        (title) => title.textContent
      )
    const titles = GUIDE.sections.flatMap(({ steps }) =>
      steps.flatMap(({ title, shot }) => (shot ? [title] : []))
    )
    expect(talking()).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: /^③ 2 人で指す/ }))
    expect(talking()).toEqual([titles[0]])
    // 印は飾りなので、見出しの名前は変えない
    expect(screen.getByRole('heading', { name: titles[0] })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '次へ' }))
    expect(talking()).toEqual([titles[1]])
    fireEvent.click(screen.getByRole('button', { name: 'イトハの説明を閉じる' }))
    expect(talking()).toEqual([])
  })

  it('動画が 3 つあり、src・poster・アクセシブル名が正しい', () => {
    render(<GuideDialog open onClose={vi.fn()} />)
    const videos = GUIDE.sections.flatMap((s) => (s.video ? [s.video] : []))
    expect(videos).toHaveLength(3)
    for (const video of videos) {
      const element = screen.getByLabelText(video.title)
      expect(element.tagName).toBe('VIDEO')
      expect(element).toHaveAttribute('src', `/guide/videos/${video.id}.mp4`)
      expect(element).toHaveAttribute('poster', `/guide/images/${video.poster}.png`)
      expect(element).toHaveAttribute('controls')
      expect(element).toHaveAttribute('preload', 'none')
      // 図と取り違えないよう、映像より前に「動画」と書く
      const heading = within(element.closest('figure')!).getByText('▶ 動画（音声あり）')
      expect(heading.parentElement).toHaveTextContent(video.title)
      expect(heading.compareDocumentPosition(element)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    }
  })

  it('再生するまでは、図と取り違えないように、長さを書いた表紙を動画にかぶせる', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('mp4'))
    )
    URL.createObjectURL = vi.fn(() => 'blob:whole')
    URL.revokeObjectURL = vi.fn()
    render(<GuideDialog open onClose={vi.fn()} />)
    const { id, title } = GUIDE.sections[0].video!
    const cover = screen.getByRole('button', { name: `動画を見る: ${title}` })
    expect(cover).toHaveTextContent(
      `動画を見る音声・字幕つき ${formatTimestamp(timeline[id].durationSeconds)}`
    )
    fireEvent.click(cover)
    expect(cover).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText(title)).toHaveAttribute('src', 'blob:whole'))
    vi.unstubAllGlobals()
  })

  it('各動画に、日本語の字幕とチャプターの track がある', () => {
    render(<GuideDialog open onClose={vi.fn()} />)
    for (const { video } of GUIDE.sections) {
      if (!video) continue
      const element = screen.getByLabelText(video.title)
      const subtitles = element.querySelector('track[kind="subtitles"]')
      expect(subtitles).toHaveAttribute('src', `/guide/videos/${video.id}.ja.vtt`)
      expect(subtitles).toHaveAttribute('srclang', 'ja')
      expect(subtitles).toHaveAttribute('label', '日本語')
      const chapters = element.querySelector('track[kind="chapters"]')
      expect(chapters).toHaveAttribute('src', `/guide/videos/${video.id}.chapters.vtt`)
      expect(chapters).toHaveAttribute('srclang', 'ja')
    }
  })

  it('チャプターのボタンの文と数が videoTimeline.json と一致する', () => {
    render(<GuideDialog open onClose={vi.fn()} />)
    for (const { video } of GUIDE.sections) {
      if (!video) continue
      const list = screen.getByRole('list', { name: `${video.title}のチャプター` })
      const buttons = within(list).getAllByRole('button')
      expect(buttons.map((b) => b.textContent)).toEqual(
        timeline[video.id].chapters.map((c) => `${formatTimestamp(c.startSeconds)} ${c.title}`)
      )
    }
  })

  describe('動画の読み込み', () => {
    const video = GUIDE.sections.find((s) => s.id === 'start')!.video!
    const chapters = timeline[video.id].chapters
    const player = () => screen.getByLabelText(video.title) as HTMLVideoElement
    const chapterButton = (index: number) =>
      within(screen.getByRole('list', { name: `${video.title}のチャプター` })).getAllByRole(
        'button'
      )[index]
    let play: MockInstance<() => Promise<void>>
    let fetchVideo: Mock

    beforeEach(() => {
      play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
      vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue(undefined)
      fetchVideo = vi.fn(async () => new Response('mp4'))
      vi.stubGlobal('fetch', fetchVideo)
      URL.createObjectURL = vi.fn(() => 'blob:whole')
      URL.revokeObjectURL = vi.fn()
    })
    afterEach(() => vi.unstubAllGlobals())

    // 公開先は動画の一部だけを返せないので、Safari で再生できず、ほかでも途中へ移れないため
    it('再生を押すと、動画を丸ごと読み込んでから再生する', async () => {
      let arrive: (response: Response) => void = () => {}
      fetchVideo.mockReturnValue(new Promise<Response>((resolve) => (arrive = resolve)))
      render(<GuideDialog open onClose={vi.fn()} />)
      expect(fetchVideo).not.toHaveBeenCalled()
      fireEvent.play(player())
      expect(await screen.findByText('動画を読み込んでいます…')).toBeInTheDocument()
      expect(play).not.toHaveBeenCalled()
      arrive(new Response('mp4'))
      await waitFor(() => expect(play).toHaveBeenCalledTimes(1))
      expect(player()).toHaveAttribute('src', 'blob:whole')
      // 再生を始めた後に、次の描画で消える
      await waitFor(() => expect(screen.queryByText('動画を読み込んでいます…')).toBeNull())
      fireEvent.play(player())
      expect(fetchVideo).toHaveBeenCalledExactlyOnceWith(`/guide/videos/${video.id}.mp4`)
    })

    it('チャプターのボタンを押すと、開始時刻の少し先に移して再生する', async () => {
      const user = userEvent.setup()
      render(<GuideDialog open onClose={vi.fn()} />)
      for (const [n, index] of [1, 0].entries()) {
        await user.click(chapterButton(index))
        await waitFor(() => expect(play).toHaveBeenCalledTimes(n + 1))
        // 開始時刻ちょうどだと前の字幕の終わりと重なり、2 つの字幕が同時に出るため
        expect(player().currentTime).toBeCloseTo(chapters[index].startSeconds + 0.01, 5)
      }
      expect(fetchVideo).toHaveBeenCalledTimes(1)
    })

    it('丸ごと読み込めないときは、元のファイルをそのまま再生する', async () => {
      fetchVideo.mockResolvedValue(new Response('', { status: 404 }))
      render(<GuideDialog open onClose={vi.fn()} />)
      fireEvent.play(player())
      await waitFor(() => expect(play).toHaveBeenCalledTimes(1))
      expect(player()).toHaveAttribute('src', `/guide/videos/${video.id}.mp4`)
    })

    it('閉じたら、読み込んだ動画を手放す', async () => {
      const { unmount } = render(<GuideDialog open onClose={vi.fn()} />)
      fireEvent.play(player())
      await waitFor(() => expect(play).toHaveBeenCalledTimes(1))
      unmount()
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:whole')
    })
  })

  it('字幕の track は default ではなく（焼き込んだ字幕と二重に出さない）、動画の下に字幕の帯がない', () => {
    render(<GuideDialog open onClose={vi.fn()} />)
    for (const { video } of GUIDE.sections) {
      if (!video) continue
      const element = screen.getByLabelText(video.title)
      const subtitles = element.querySelector('track[kind="subtitles"]')
      expect(subtitles).toBeInTheDocument()
      expect(subtitles).not.toHaveAttribute('default')
      expect(element.closest('figure')!.querySelector('.guide__caption')).toBeNull()
    }
  })

  it('再生が拒否されても、エラーにならない', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new Error('x'))
    render(<GuideDialog open onClose={vi.fn()} />)
    await userEvent.setup().click(screen.getAllByRole('button', { name: /^0:\d\d / })[0])
    expect(play).toHaveBeenCalled()
    play.mockRestore()
  })

  it('「閉じる」で onClose を呼ぶ', async () => {
    const onClose = vi.fn()
    render(<GuideDialog open onClose={onClose} />)
    await userEvent.setup().click(screen.getByRole('button', { name: '閉じる' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('ダイアログの外を押すと onClose を呼ぶ', async () => {
    const onClose = vi.fn()
    render(<GuideDialog open onClose={onClose} />)
    const scrim = screen.getByRole('dialog').parentElement as HTMLElement
    await userEvent.setup().click(scrim)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('全身の案内役が外に立っている間は、外を押しても閉じない。休ませたら閉じる', async () => {
    vi.stubEnv('VITE_GUIDE_NARU', 'on')
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('min-width: 900px'),
      addEventListener: () => {},
      removeEventListener: () => {}
    }))
    const onClose = vi.fn()
    const helperSetting = {
      load: () => 'naru' as const,
      save: () => {},
      loadResting: () => false,
      saveResting: () => {},
      loadSpeed: () => 'normal' as const,
      saveSpeed: () => {}
    }
    render(<GuideDialog open onClose={onClose} animates={false} helperSetting={helperSetting} />)
    const scrim = screen.getByRole('dialog').parentElement as HTMLElement
    const user = userEvent.setup()
    await user.click(scrim)
    expect(onClose).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: '案内役を休ませる' }))
    await user.click(scrim)
    expect(onClose).toHaveBeenCalledOnce()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('本文を押しても閉じない', async () => {
    const onClose = vi.fn()
    render(<GuideDialog open onClose={onClose} />)
    await userEvent.setup().click(screen.getByText(GUIDE.intro))
    expect(onClose).not.toHaveBeenCalled()
  })

  it('Esc で閉じ、背後の画面には Esc を伝えない', async () => {
    const onClose = vi.fn()
    const behind = vi.fn()
    listeners.push(behind)
    document.addEventListener('keydown', behind)
    render(<GuideDialog open onClose={onClose} />)
    await userEvent.setup().keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(behind).not.toHaveBeenCalled()
  })

  describe('戦法の章', () => {
    const bougin = GUIDE_TACTICS.find((t) => t.id === 'bougin')!
    const yagura = GUIDE_TACTICS.find((t) => t.id === 'yagura')!
    const nav = () => screen.getByRole('navigation', { name: '目次' })
    const tacticLink = (title: string) =>
      within(within(nav()).getByRole('list', { name: '戦法の目次' })).getByRole('link', {
        name: title
      })

    describe('戦法を選んだときの移動と、一覧へ戻る導線', () => {
      const tacticsSection = () =>
        screen.getByRole('heading', { level: 3, name: '戦法' }).closest('section')!
      const card = (title: string) =>
        within(tacticsSection()).getByRole('button', { name: new RegExp(`^${title}`) })
      const scrolled = () => {
        const calls: Element[] = []
        Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
          calls.push(this)
        })
        return calls
      }

      it('一覧で戦法を押すと、その戦法の最初の場面へ移り、目次で戦法と最初の場面が選ばれる', async () => {
        const calls = scrolled()
        const user = userEvent.setup()
        render(<GuideDialog open onClose={vi.fn()} />)
        await user.click(card(bougin.title))
        // 戦法のまとまり（貼り付く見出し＋最初の場面）へスクロールする
        expect(calls.at(-1)?.id).toBe(`guide-tactic-${bougin.id}`)
        const first = within(nav()).getByRole('link', { name: bougin.scenes[0].title })
        expect(first).toHaveAttribute('aria-current', 'location')
        // 戦法も、今いる場所の親として選ばれる
        expect(tacticLink(bougin.title)).toHaveAttribute('aria-current', 'true')
      })

      it('目次で戦法を押しても、最初の場面へ移り、戦法と最初の場面が選ばれる', async () => {
        const calls = scrolled()
        const user = userEvent.setup()
        render(<GuideDialog open onClose={vi.fn()} />)
        await user.click(tacticLink(bougin.title))
        expect(calls.at(-1)?.id).toBe(`guide-tactic-${bougin.id}`)
        expect(within(nav()).getByRole('link', { name: bougin.scenes[0].title })).toHaveAttribute(
          'aria-current',
          'location'
        )
        expect(tacticLink(bougin.title)).toHaveAttribute('aria-current', 'true')
      })

      it('場面を押しても、目次の戦法は選ばれたまま', async () => {
        scrolled()
        const user = userEvent.setup()
        render(<GuideDialog open onClose={vi.fn()} />)
        await user.click(card(bougin.title))
        await user.click(within(nav()).getByRole('link', { name: bougin.scenes[3].title }))
        expect(tacticLink(bougin.title)).toHaveAttribute('aria-current', 'true')
        expect(tacticLink(yagura.title)).not.toHaveAttribute('aria-current')
      })

      it('場面は、説明 → ①②とポイント → 画像 の順に並ぶ（#72）', async () => {
        scrolled()
        const user = userEvent.setup()
        render(<GuideDialog open onClose={vi.fn()} />)
        await user.click(card(bougin.title))
        const scene = bougin.scenes.find((s) => s.highlights.some((h) => h.point))!
        const el = document.getElementById(`guide-scene-${scene.id}`)!
        const legend = within(el).getByRole('list')
        const img = within(el).getByRole('img')
        const body = within(el).getByText(scene.body[0])
        expect(body.compareDocumentPosition(legend) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(legend.compareDocumentPosition(img) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        const h = scene.highlights.find((x) => x.point)!
        expect(within(legend).getByText(new RegExp(h.point!))).toBeInTheDocument()
      })

      it('動画のある戦法（棒銀）は、見出しの下・最初の場面の前に動画とチャプターの一覧を置く', async () => {
        scrolled()
        const user = userEvent.setup()
        render(<GuideDialog open onClose={vi.fn()} />)
        await user.click(card(bougin.title))
        const block = document.querySelector(`#guide-tactic-${bougin.id}`) as HTMLElement
        const video = within(block).getByLabelText('棒銀の流れ', { selector: 'video' })
        expect(video).toHaveAttribute('src', expect.stringContaining('tactic-bougin.mp4'))
        expect(video).toHaveAttribute(
          'poster',
          expect.stringContaining(`${bougin.scenes[0].id}.png`)
        )
        const firstScene = document.getElementById(`guide-scene-${bougin.scenes[0].id}`)!
        // 動画は最初の場面より前にある
        expect(
          video.compareDocumentPosition(firstScene) & Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy()
      })

      it('選んだ戦法の見出しに、戦法名・説明・「戦法一覧へ戻る」がある', async () => {
        scrolled()
        const user = userEvent.setup()
        render(<GuideDialog open onClose={vi.fn()} />)
        await user.click(card(bougin.title))
        const header = document.querySelector(`#guide-tactic-${bougin.id} .guide__tactic-header`)
        expect(header).not.toBeNull()
        expect(header).toHaveTextContent(bougin.title)
        expect(header).toHaveTextContent(bougin.summary)
        expect(
          within(header as HTMLElement).getByRole('button', { name: '戦法一覧へ戻る' })
        ).toBeInTheDocument()
      })

      it('「戦法一覧へ戻る」を押すと、戦法の章の一覧へ移り、目次で「戦法」が選ばれる', async () => {
        const calls = scrolled()
        const user = userEvent.setup()
        render(<GuideDialog open onClose={vi.fn()} />)
        await user.click(card(bougin.title))
        await user.click(screen.getByRole('button', { name: '戦法一覧へ戻る' }))
        expect(calls.at(-1)?.id).toBe('guide-tactics')
        expect(within(nav()).getByRole('link', { name: '戦法' })).toHaveAttribute(
          'aria-current',
          'location'
        )
      })
    })

    describe('目次のツリー', () => {
      it('目次の「戦法」の下に、戦法が並ぶ（2 層目）。最初はどれも閉じている', () => {
        render(<GuideDialog open onClose={vi.fn()} />)
        const list = within(nav()).getByRole('list', { name: '戦法の目次' })
        const links = within(list).getAllByRole('link')
        expect(links.map((link) => link.textContent)).toEqual(GUIDE_TACTICS.map((t) => t.title))
        for (const link of links) expect(link).toHaveAttribute('aria-expanded', 'false')
        expect(within(nav()).queryByRole('list', { name: /の場面$/ })).not.toBeInTheDocument()
      })

      it('目次で戦法を押すと、その戦法が開いて場面が 3 層目に並び、本文にもその場面が出る', async () => {
        const user = userEvent.setup()
        render(<GuideDialog open onClose={vi.fn()} />)
        await user.click(tacticLink(bougin.title))

        expect(tacticLink(bougin.title)).toHaveAttribute('aria-expanded', 'true')
        const scenes = within(nav()).getByRole('list', { name: `${bougin.title}の場面` })
        const links = within(scenes).getAllByRole('link')
        expect(links.map((link) => link.textContent)).toEqual(bougin.scenes.map((s) => s.title))
        // 場面のリンクの行き先が、本文の場面にある
        for (const link of links) {
          const target = document.querySelector(link.getAttribute('href')!)
          expect(target).not.toBeNull()
          expect(
            within(target as HTMLElement).getByRole('heading', { level: 4 })
          ).toHaveTextContent(link.textContent!)
        }
        const section = screen.getByRole('heading', { level: 3, name: '戦法' }).closest('section')!
        expect(
          within(section).getByRole('button', { name: new RegExp(`^${bougin.title}`) })
        ).toHaveAttribute('aria-pressed', 'true')
        expect(within(section).getAllByRole('img')).toHaveLength(bougin.scenes.length)
      })

      it('別の戦法を選ぶと、前の戦法は閉じる', async () => {
        const user = userEvent.setup()
        render(<GuideDialog open onClose={vi.fn()} />)
        await user.click(tacticLink(bougin.title))
        await user.click(tacticLink(yagura.title))

        expect(tacticLink(bougin.title)).toHaveAttribute('aria-expanded', 'false')
        expect(tacticLink(yagura.title)).toHaveAttribute('aria-expanded', 'true')
        expect(
          within(nav()).queryByRole('list', { name: `${bougin.title}の場面` })
        ).not.toBeInTheDocument()
        expect(
          within(nav()).getByRole('list', { name: `${yagura.title}の場面` })
        ).toBeInTheDocument()
      })

      it('本文の一覧で戦法を選んでも、目次の戦法が開く', async () => {
        const user = userEvent.setup()
        render(<GuideDialog open onClose={vi.fn()} />)
        const section = screen.getByRole('heading', { level: 3, name: '戦法' }).closest('section')!
        await user.click(
          within(section).getByRole('button', { name: new RegExp(`^${bougin.title}`) })
        )
        expect(tacticLink(bougin.title)).toHaveAttribute('aria-expanded', 'true')
        expect(
          within(nav()).getByRole('list', { name: `${bougin.title}の場面` })
        ).toBeInTheDocument()
      })

      it('本文をスクロールすると、今見ている場面が目次で選ばれる', async () => {
        const user = userEvent.setup()
        render(<GuideDialog open onClose={vi.fn()} />)
        await user.click(tacticLink(bougin.title))
        const body = document.querySelector('.guide__body') as HTMLElement
        body.getBoundingClientRect = () => ({ top: 100, bottom: 700 }) as DOMRect
        // 章と戦法のまとまりは上に過ぎ、3 つ目の場面の上端が本文の上端の少し下にある
        for (const element of body.querySelectorAll<HTMLElement>('[id]')) {
          element.getBoundingClientRect = () => ({ top: -1000 }) as DOMRect
        }
        bougin.scenes.forEach((scene, i) => {
          const element = document.getElementById(`guide-scene-${scene.id}`)!
          element.getBoundingClientRect = () => ({ top: 110 + (i - 2) * 600 }) as DOMRect
        })
        // 利用規約とサイトポリシーの章は、まだ下にある
        for (const id of ['guide-terms', 'guide-privacy']) {
          document.getElementById(id)!.getBoundingClientRect = () => ({ top: 5000 }) as DOMRect
        }
        fireEvent.wheel(body)
        fireEvent.scroll(body)
        const current = within(nav())
          .getAllByRole('link')
          .filter((link) => link.getAttribute('aria-current') === 'location')
          .map((link) => link.textContent)
        expect(current).toEqual([bougin.scenes[2].title])
      })
    })

    it('戦法の一覧が出て、選ぶまでは場面の画像を読み込まない', () => {
      render(<GuideDialog open onClose={vi.fn()} />)
      const section = screen.getByRole('heading', { level: 3, name: '戦法' }).closest('section')!
      expect(
        within(section).getByRole('button', { name: new RegExp(`^${bougin.title}`) })
      ).toHaveAttribute('aria-pressed', 'false')
      expect(section.querySelectorAll('img')).toHaveLength(0)
    })

    it('戦法を選ぶと、その戦法の場面だけを描く', async () => {
      const user = userEvent.setup()
      render(<GuideDialog open onClose={vi.fn()} />)
      const section = screen.getByRole('heading', { level: 3, name: '戦法' }).closest('section')!
      await user.click(
        within(section).getByRole('button', { name: new RegExp(`^${bougin.title}`) })
      )

      expect(
        within(section).getByRole('button', { name: new RegExp(`^${bougin.title}`) })
      ).toHaveAttribute('aria-pressed', 'true')
      const images = within(section).getAllByRole('img')
      expect(images.map((img) => img.getAttribute('src'))).toEqual(
        bougin.scenes.map((scene) => `/guide/images/${scene.id}.png`)
      )
      expect(
        within(section)
          .getAllByRole('heading', { level: 4 })
          .map((h) => h.textContent)
      ).toEqual(bougin.scenes.map((scene) => scene.title))
      for (const scene of bougin.scenes) {
        expect(within(section).getByAltText(scene.alt)).toBeInTheDocument()
      }
    })

    it('目次の「戦法」を押すと選ばれる', async () => {
      const user = userEvent.setup()
      render(<GuideDialog open onClose={vi.fn()} />)
      const link = within(screen.getByRole('navigation', { name: '目次' })).getByRole('link', {
        name: '戦法'
      })
      await user.click(link)
      expect(link).toHaveAttribute('aria-current', 'location')
    })
  })
})
