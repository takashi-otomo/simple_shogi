import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { GUIDE } from './content'
import { useRef } from 'react'
import { circledNumber, formatTimestamp, VIDEO_TIMELINE } from './markdown'
import {
  GUIDE_IMAGE_URL_BASE,
  GUIDE_VIDEO_URL_BASE,
  type GuideShot,
  voiceCredit,
  type GuideVideo
} from './types'
import './GuideDialog.css'

export interface GuideDialogProps {
  open: boolean
  onClose: () => void
}

const sectionId = (id: string) => `guide-${id}`

function Shot({ shot }: { shot: GuideShot }) {
  return (
    <figure className="guide__figure">
      <img
        className="guide__image"
        src={`${GUIDE_IMAGE_URL_BASE}/${shot.id}.png`}
        alt={shot.alt}
        loading="lazy"
      />
      <figcaption>
        <ul className="guide__legend">
          {shot.highlights.map((h) => (
            <li key={h.label}>{`${circledNumber(h.label)} ${h.caption}`}</li>
          ))}
        </ul>
      </figcaption>
    </figure>
  )
}

function Video({ video }: { video: GuideVideo }) {
  const player = useRef<HTMLVideoElement>(null)
  const chapters = VIDEO_TIMELINE[video.id]?.chapters ?? []
  const urlBase = `${GUIDE_VIDEO_URL_BASE}/${video.id}`

  const seek = (startSeconds: number) => {
    const element = player.current
    if (!element) return
    element.currentTime = startSeconds
    // 自動再生が拒否されても、コントローラから再生できるので無視する
    element.play()?.catch(() => {})
  }

  return (
    <figure className="guide__video">
      <video
        className="guide__video-player"
        controls
        preload="none"
        playsInline
        ref={player}
        src={`${urlBase}.mp4`}
        poster={`${GUIDE_IMAGE_URL_BASE}/${video.poster}.png`}
        aria-label={video.title}
      >
        <track kind="subtitles" srcLang="ja" label="日本語" src={`${urlBase}.ja.vtt`} default />
        <track kind="chapters" srcLang="ja" src={`${urlBase}.chapters.vtt`} />
      </video>
      {chapters.length > 0 && (
        <ol className="guide__chapters" aria-label={`${video.title}のチャプター`}>
          {chapters.map((chapter) => (
            <li key={chapter.title}>
              <button type="button" onClick={() => seek(chapter.startSeconds)}>
                {`${formatTimestamp(chapter.startSeconds)} ${chapter.title}`}
              </button>
            </li>
          ))}
        </ol>
      )}
      <figcaption>{`▶ 動画: ${video.title}`}</figcaption>
    </figure>
  )
}

/** アプリ内の「遊び方」 */
export function GuideDialog({ open, onClose }: GuideDialogProps) {
  if (!open) return null

  return (
    // 背後の画面も Esc を受け取る（駒の選択解除）ので、ここで止めて閉じるだけにする
    <div
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        onClose()
      }}
    >
      <Dialog
        open
        title="遊び方"
        message={GUIDE.intro}
        className="guide-dialog"
        onClose={onClose}
        actions={<Button onClick={onClose}>閉じる</Button>}
      >
        <div className="guide">
          <nav className="guide__toc" aria-label="目次">
            <ul>
              {GUIDE.sections.map((section) => (
                <li key={section.id}>
                  <a href={`#${sectionId(section.id)}`}>{section.title}</a>
                </li>
              ))}
            </ul>
          </nav>
          {/* キーボードでもスクロールできるようにする */}
          <div className="guide__body" tabIndex={0}>
            {GUIDE.sections.map((section) => (
              <section key={section.id} id={sectionId(section.id)} className="guide__section">
                <h3 className="guide__section-title">{section.title}</h3>
                {section.intro && <p>{section.intro}</p>}
                {section.video && <Video video={section.video} />}
                {section.steps.map((step) => (
                  <div key={step.title} className="guide__step">
                    <h4>{step.title}</h4>
                    {step.body.map((paragraph) => (
                      <p key={paragraph}>{paragraph}</p>
                    ))}
                    {step.shot && <Shot shot={step.shot} />}
                  </div>
                ))}
              </section>
            ))}
            <p className="guide__credit">音声: {voiceCredit(GUIDE.voice)}</p>
          </div>
        </div>
      </Dialog>
    </div>
  )
}
