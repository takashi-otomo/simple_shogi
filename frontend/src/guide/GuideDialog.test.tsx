import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GUIDE } from './content'
import { GuideDialog } from './GuideDialog'
import { formatTimestamp } from './markdown'
import type { GuideVideoTimeline } from './types'
import timelineJson from './videoTimeline.json'

const timeline = timelineJson as Record<string, GuideVideoTimeline>

const steps = GUIDE.sections.flatMap((s) => s.steps)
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
    const links = within(screen.getByRole('navigation', { name: '目次' })).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(GUIDE.sections.map((s) => s.title))
    for (const [i, section] of GUIDE.sections.entries()) {
      const heading = within(dialog).getByRole('heading', { level: 3, name: section.title })
      expect(links[i]).toHaveAttribute('href', `#${heading.closest('section')!.id}`)
    }
    expect(within(dialog).getAllByRole('heading', { level: 4 })).toHaveLength(steps.length)
  })

  it('本文の末尾に、音声のクレジットを出す', () => {
    render(<GuideDialog open onClose={vi.fn()} />)
    const credit = screen.getByText('音声: VOICEVOX:冥鳴ひまり')
    expect(credit).toHaveClass('guide__credit')
    const body = credit.closest('.guide__body')!
    expect(body.lastElementChild).toBe(credit)
  })

  it('画像は代替テキスト付きで、番号付きの凡例を添える', () => {
    render(<GuideDialog open onClose={vi.fn()} />)
    for (const shot of shots) {
      const image = screen.getByRole('img', { name: shot.alt })
      expect(image).toHaveAttribute('src', `/guide/images/${shot.id}.png`)
      const legend = image.closest('figure')!
      for (const h of shot.highlights) expect(legend).toHaveTextContent(h.caption)
    }
    expect(screen.getByText(/^① 対局を始める$/)).toBeInTheDocument()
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
      expect(element.closest('figure')).toHaveTextContent(`▶ 動画: ${video.title}`)
    }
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
      expect(subtitles).toHaveAttribute('default')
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

  it('チャプターのボタンを押すと、その時刻に移して再生する', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    render(<GuideDialog open onClose={vi.fn()} />)
    const video = GUIDE.sections.find((s) => s.id === 'start')!.video!
    const chapter = timeline[video.id].chapters[1]
    const list = screen.getByRole('list', { name: `${video.title}のチャプター` })
    await userEvent.setup().click(within(list).getAllByRole('button')[1])
    expect((screen.getByLabelText(video.title) as HTMLVideoElement).currentTime).toBe(
      chapter.startSeconds
    )
    expect(play).toHaveBeenCalledTimes(1)
    play.mockRestore()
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
})
