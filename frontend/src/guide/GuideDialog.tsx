import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { GUIDE } from './content'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { GUIDE_TACTICS } from './tactics/content'
import { tacticVideo } from './tactics/video'
import { circledNumber, formatTimestamp } from './format'
import { VIDEO_TIMELINE } from './timeline'
import { GUIDE_IMAGE_URL_BASE, GUIDE_VIDEO_URL_BASE } from './config'
import type { GuideHelperRepository, GuideSpeed } from '../application/ports/guideHelper'
import { HelperDock } from './helper/HelperDock'
import { HelperPicture, TalkMark } from './helper/HelperPicture'
import { availableHelpers, findHelper, nextHelper, type Helper } from './helper/helpers'
import type { Achieved } from './helper/rewards'
import { HelperSettings } from './helper/HelperSettings'
import { SHOT_FRAMES } from './helper/shotFrames'
import { GREETING, helperTurn, type HelperTurn } from './helper/turns'
import type { GuideShot, GuideTactic, GuideHighlight, GuideVideo } from './types'
import { voiceCredit } from './steps'
import { KeptKifuDialog } from '../components/KeptKifuDialog'
import type { Beyond, KeptKifu } from '../domain/record/beyond'
import { Characters } from './Characters'
import { PieceMoveFigures } from './PieceMoveFigures'
import { CHARACTER_BLOCK_ID, CHARACTERS_SECTION } from './charactersSection'
import { guideSections } from './onlineSection'
import { Legal } from './Legal'
import { prefersReducedMotion } from '../hooks/useArrival'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { LEGAL_SECTIONS, sectionId } from './legalSections'
import type { Story } from '../domain/cpu/story'
import { storyProfiles } from '../presentation/stories/profiles'
import './GuideDialog.css'

/** 全身の案内役が、ダイアログの左の外に立てる画面（GuideDialog.css の guide-dialog--beside） */
const BESIDE_QUERY = '(min-width: 900px) and (min-height: 501px)'

export interface GuideDialogProps {
  open: boolean
  onClose: () => void
  /** 人物の章に出すストーリーと、勝った人物の id。紹介の文がないストーリーなら、章を出さない */
  people?: { story: Story; beaten: readonly string[]; beyond?: Beyond }
  /** 動きを付けるか。端末が動きを減らす設定なら、true でも付けない */
  animates?: boolean
  /** 使われ方を Google Analytics に送っているか。説明を事実に合わせる */
  sendsUsage?: boolean
  /** オンラインの対局ができる版か。サーバーに残す記録を説明する */
  playsOnline?: boolean
  /** 選んだ案内役の保存先。省くと、開くたびにイトハから始める */
  helperSetting?: GuideHelperRepository
  /** 達成した目標。案内役の中に、達成すると現れる人がいる */
  achieved?: Achieved
}

/** 戦法のまとまりと場面の、本文での id（目次から飛ぶ先） */
const tacticBlockId = (id: string) => `guide-tactic-${id}`
const sceneId = (id: string) => `guide-scene-${id}`

/** 凡例の 1 行。ポイントの説明があれば「① 対象：ポイント」 */
function legendText(h: GuideHighlight): string {
  return `${circledNumber(h.label)} ${h.caption}${h.point ? `：${h.point}` : ''}`
}

/** 戦法の場面: ①②とポイントを画像の前に置く（#72） */
function TacticShot({
  scene
}: {
  scene: { id: string; alt: string; highlights: GuideHighlight[] }
}) {
  return (
    <>
      <ul className="guide__legend guide__legend--points">
        {scene.highlights.map((h) => (
          <li key={h.label}>{legendText(h)}</li>
        ))}
      </ul>
      <figure className="guide__figure">
        <img
          className="guide__image"
          src={`${GUIDE_IMAGE_URL_BASE}/${scene.id}.png`}
          alt={scene.alt}
          loading="lazy"
        />
      </figure>
    </>
  )
}

function Shot({
  shot,
  helper,
  animates,
  resting,
  turn,
  onTurn
}: {
  shot: GuideShot
  helper: Helper
  animates: boolean
  resting: boolean
  turn: HelperTurn | null
  onTurn: (turn: HelperTurn) => void
}) {
  return (
    <HelperPicture
      shot={shot}
      frames={SHOT_FRAMES[shot.id]}
      animates={animates}
      lit={turn?.id === shot.id ? turn.at : GREETING}
      onPick={
        resting ? undefined : (at) => onTurn(helperTurn(helper, shot.id, at, { reveals: true }))
      }
    />
  )
}

/**
 * チャプターの開始時刻ちょうどに移ると、そこは前の字幕の終わりの時刻と同じなので、
 * ブラウザが前後 2 つの字幕を同時に出し続けてしまう。少し先に移して避ける
 */
const CHAPTER_SEEK_OFFSET_SECONDS = 0.01

/**
 * 動画を、はじめて再生するときに丸ごと読み込む。
 * 公開先（Cloudflare の静的ファイル配信）は動画の一部だけを返せない。そのまま渡すと、
 * Safari では再生できず、ほかのブラウザーでも途中のチャプターへ移れない
 */
function useWholeVideo(url: string) {
  const player = useRef<HTMLVideoElement>(null)
  const status = useRef<'none' | 'loading' | 'ready'>('none')
  const [loading, setLoading] = useState(false)
  const [started, setStarted] = useState(false)
  const blobUrl = useRef<string | null>(null)
  const closed = useRef(false)
  useEffect(() => {
    closed.current = false
    return () => {
      closed.current = true
      if (blobUrl.current) URL.revokeObjectURL(blobUrl.current)
      blobUrl.current = null
    }
  }, [])

  const playFrom = async (seconds: number) => {
    const element = player.current
    if (!element || status.current === 'loading') return
    setStarted(true)
    if (status.current === 'none') {
      status.current = 'loading'
      setLoading(true)
      element.pause()
      try {
        const response = await fetch(url)
        if (!response.ok) throw new Error(`動画を読み込めません: ${response.status}`)
        const blob = await response.blob()
        if (closed.current) return
        blobUrl.current = URL.createObjectURL(blob)
        element.src = blobUrl.current
      } catch {
        // 読み込めなければ、元のファイルをそのまま再生してみる
        if (closed.current) return
      }
      status.current = 'ready'
      setLoading(false)
    }
    element.currentTime = seconds
    // 自動再生が拒否されても、コントローラから再生できるので無視する
    element.play()?.catch(() => {})
  }

  const onPlay = () => {
    if (status.current === 'none') void playFrom(player.current?.currentTime ?? 0)
    else if (status.current === 'loading') player.current?.pause()
  }
  return { player, loading, started, playFrom, onPlay }
}

const PlayMark = () => (
  <svg className="guide__play" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M8 5.5v13l10.5-6.5z" />
  </svg>
)

/** 動画と案内役の違い。どちらも同じ画面を見せるので、はじめに使い分けを書く */
const GuideKinds = ({ resting }: { resting: boolean }) => (
  <ul className="guide__kinds" aria-label="動画と案内役の違い">
    <li>
      <PlayMark />
      <strong>動画</strong>
      <span>音声つき。操作の流れを通して見る</span>
    </li>
    <li>
      <TalkMark />
      <strong>案内役</strong>
      <span>{resting ? '休み中。左下の影を押すと戻る' : '音声なし。図の番号を順に説明する'}</span>
    </li>
  </ul>
)

function Video({ video }: { video: GuideVideo }) {
  const timeline = VIDEO_TIMELINE[video.id]
  const chapters = timeline?.chapters ?? []
  const urlBase = `${GUIDE_VIDEO_URL_BASE}/${video.id}`
  const { player, loading, started, playFrom, onPlay } = useWholeVideo(`${urlBase}.mp4`)

  return (
    <figure className="guide__video">
      <figcaption className="guide__video-title">
        <span>▶ 動画（音声あり）</span>
        {video.title}
      </figcaption>
      <div className="guide__video-stage">
        <video
          className="guide__video-player"
          controls
          preload="none"
          playsInline
          ref={player}
          src={`${urlBase}.mp4`}
          poster={`${GUIDE_IMAGE_URL_BASE}/${video.poster}.png`}
          aria-label={video.title}
          onPlay={onPlay}
        >
          {/* 字幕は動画に焼き込んであるので、default にしない（二重に出さない）。
            スクリーンリーダーや、字幕を自分で選びたい利用者のために track 自体は残す */}
          <track kind="subtitles" srcLang="ja" label="日本語" src={`${urlBase}.ja.vtt`} />
          <track kind="chapters" srcLang="ja" src={`${urlBase}.chapters.vtt`} />
        </video>
        {/* 再生前の画像は、案内役が説明する図と同じなので、動画と分かる表紙をかぶせる */}
        {!started && (
          <button
            type="button"
            className="guide__video-cover"
            aria-label={`動画を見る: ${video.title}`}
            onClick={() => void playFrom(0)}
          >
            <PlayMark />
            <strong>動画を見る</strong>
            <span>音声・字幕つき{timeline && ` ${formatTimestamp(timeline.durationSeconds)}`}</span>
          </button>
        )}
      </div>
      {loading && (
        <p className="guide__video-loading" role="status">
          動画を読み込んでいます…
        </p>
      )}
      {chapters.length > 0 && (
        <ol className="guide__chapters" aria-label={`${video.title}のチャプター`}>
          {chapters.map((chapter) => (
            <li key={chapter.title}>
              <button
                type="button"
                onClick={() => void playFrom(chapter.startSeconds + CHAPTER_SEEK_OFFSET_SECONDS)}
              >
                {`${formatTimestamp(chapter.startSeconds)} ${chapter.title}`}
              </button>
            </li>
          ))}
        </ol>
      )}
    </figure>
  )
}

const TACTICS_SECTION = { id: 'tactics', title: '戦法' } as const

/**
 * 戦法の章。一覧から 1 つ選ぶと、その戦法の場面だけを描く（選んでいない戦法の画像は読み込まない）。
 * 選んだ戦法は目次のツリーでも開くので、選択の状態はダイアログが持つ
 */
function Tactics({
  tactics,
  selectedId,
  onSelect,
  onBack
}: {
  tactics: GuideTactic[]
  selectedId: string | null
  onSelect: (id: string) => void
  onBack: () => void
}) {
  const selected = tactics.find((t) => t.id === selectedId)
  // 説明動画は、見出しの下・場面の前に置く（#70）
  const selectedVideo = selected ? tacticVideo(selected) : undefined
  return (
    <>
      <ul className="guide__tactics" aria-label="戦法の一覧">
        {tactics.map((tactic) => (
          <li key={tactic.id}>
            <button
              type="button"
              className="guide__tactic"
              aria-pressed={tactic.id === selectedId}
              onClick={() => onSelect(tactic.id)}
            >
              <strong>{tactic.title}</strong>
              <span>{tactic.summary}</span>
            </button>
          </li>
        ))}
      </ul>
      {selected && (
        <div id={tacticBlockId(selected.id)} className="guide__tactic-block">
          {/* 場面を読んでいる間も、戦法名と一覧へ戻る導線が見えるように上に貼り付ける */}
          <div className="guide__tactic-header">
            <div className="guide__tactic-header-row">
              <strong>{selected.title}</strong>
              <Button size="sm" onClick={onBack}>
                戦法一覧へ戻る
              </Button>
            </div>
            <p>{selected.summary}</p>
          </div>
          {selectedVideo && <Video video={selectedVideo} />}
          {selected.scenes.map((scene) => (
            <div key={scene.id} id={sceneId(scene.id)} className="guide__step">
              <h4>{scene.title}</h4>
              {scene.body.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
              <TacticShot scene={scene} />
            </div>
          ))}
        </div>
      )}
    </>
  )
}

/** セクションの上端が、本文の上端からこの距離（px）以内に入ったら「今見ているセクション」とする */
const ACTIVE_SECTION_OFFSET_PX = 24

/**
 * 本文のスクロールに合わせて、今見ているセクションの id を返す。
 * 目次で押したセクションは、利用者が自分でスクロールし直すまで選んだままにする
 * （本文の最後のほうのセクションは、上端まで来ないことがあるため）
 */
function useActiveSection(body: RefObject<HTMLDivElement | null>, ids: string[]) {
  const [active, setActive] = useState(ids[0])
  const pinned = useRef<string | null>(null)

  useEffect(() => {
    const element = body.current
    if (!element) return
    const update = () => {
      if (pinned.current) return
      const atBottom = element.scrollTop + element.clientHeight >= element.scrollHeight - 2
      if (atBottom && element.scrollHeight > element.clientHeight) {
        setActive(ids[ids.length - 1])
        return
      }
      const header = element.querySelector<HTMLElement>('.guide__tactic-header')
      const limit =
        element.getBoundingClientRect().top +
        ACTIVE_SECTION_OFFSET_PX +
        (header?.getBoundingClientRect().height ?? 0)
      let next = ids[0]
      for (const id of ids) {
        const section = element.querySelector<HTMLElement>(`#${id}`)
        if (section && section.getBoundingClientRect().top <= limit) next = id
      }
      setActive(next)
    }
    const unpin = () => {
      pinned.current = null
    }
    element.addEventListener('scroll', update)
    for (const type of ['wheel', 'touchmove', 'keydown'] as const) {
      element.addEventListener(type, unpin)
    }
    return () => {
      element.removeEventListener('scroll', update)
      for (const type of ['wheel', 'touchmove', 'keydown'] as const) {
        element.removeEventListener(type, unpin)
      }
    }
  }, [body, ids])

  const choose = (id: string) => {
    pinned.current = id
    setActive(id)
  }
  return [active, choose] as const
}

/** アプリ内の「遊び方」 */
export function GuideDialog({ open, ...props }: GuideDialogProps) {
  if (!open) return null
  return <GuideDialogContent {...props} />
}

const NO_ACHIEVEMENTS: Achieved = {}

function GuideDialogContent({
  onClose,
  people,
  animates = true,
  sendsUsage = false,
  playsOnline = false,
  helperSetting,
  achieved = NO_ACHIEVEMENTS
}: Omit<GuideDialogProps, 'open'>) {
  const body = useRef<HTMLDivElement>(null)
  const [moves] = useState(() => animates && !prefersReducedMotion())
  const [turn, setTurn] = useState<HelperTurn | null>(null)
  const helpers = useMemo(() => availableHelpers(achieved), [achieved])
  const [helper, setHelper] = useState(() => findHelper(helpers, helperSetting?.load()))
  const changeHelper = (next: Helper) => {
    setHelper(next)
    helperSetting?.save(next.id)
  }
  const [resting, setResting] = useState(() => helperSetting?.loadResting() ?? false)
  const restHelper = (next: boolean) => {
    setResting(next)
    helperSetting?.saveResting(next)
  }
  const [speed, setSpeed] = useState(() => helperSetting?.loadSpeed() ?? 'normal')
  const changeSpeed = (next: GuideSpeed) => {
    setSpeed(next)
    helperSetting?.saveSpeed(next)
  }
  const [settingUp, setSettingUp] = useState(false)
  // 全身の案内役は、左に立つ幅があれば、目次に重ならないよう、ダイアログの外に立つ
  const beside = useMediaQuery(BESIDE_QUERY) && helper.stands === true
  const profiles = people && storyProfiles(people.story.id)
  const hasCharacters = profiles !== undefined
  const sections = useMemo(() => guideSections(playsOnline), [playsOnline])
  const stops = useMemo(
    () =>
      sections.flatMap(({ steps }) =>
        steps.flatMap(({ shot, title }) => (shot ? { id: shot.id, title } : []))
      ),
    [sections]
  )
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null)
  const [selectedTacticId, setSelectedTacticId] = useState<string | null>(null)
  const [kifu, setKifu] = useState<KeptKifu | null>(null)
  const selectedTactic = GUIDE_TACTICS.find((t) => t.id === selectedTacticId)
  // 本文に出ている順（章 → 戦法の章 → 選んだ戦法 → その場面 → 人物の章 → 選んだ人 → 利用規約とサイトポリシーの章）。今見ている位置の判定に使う
  const ids = useMemo(
    () => [
      ...[...sections, TACTICS_SECTION].map((section) => sectionId(section.id)),
      ...(selectedTactic
        ? [
            tacticBlockId(selectedTactic.id),
            ...selectedTactic.scenes.map((scene) => sceneId(scene.id))
          ]
        : []),
      ...(hasCharacters ? [sectionId(CHARACTERS_SECTION.id)] : []),
      ...(selectedCharacterId ? [CHARACTER_BLOCK_ID] : []),
      ...LEGAL_SECTIONS.map(({ id }) => sectionId(id))
    ],
    [sections, selectedTactic, hasCharacters, selectedCharacterId]
  )
  const [active, choose] = useActiveSection(body, ids)
  // 目次で戦法を選んだら、本文に場面が描かれてから、そのまとまりへスクロールする
  const scrollTarget = useRef<string | null>(null)
  useEffect(() => {
    if (!scrollTarget.current) return
    document.getElementById(scrollTarget.current)?.scrollIntoView?.()
    scrollTarget.current = null
  }, [selectedTacticId])

  /** 戦法を選ぶ。描いたあと戦法のまとまり（貼り付く見出し＋最初の場面）へ移り、最初の場面を選ぶ */
  const selectTactic = (id: string) => {
    const tactic = GUIDE_TACTICS.find((t) => t.id === id)
    if (!tactic) return
    if (id === selectedTacticId) {
      // もう描かれているので、すぐにスクロールする
      document.getElementById(tacticBlockId(id))?.scrollIntoView?.()
    } else {
      scrollTarget.current = tacticBlockId(id)
    }
    setSelectedTacticId(id)
    choose(sceneId(tactic.scenes[0].id))
  }

  /** 戦法の章の一覧へ戻る（選んだ戦法は開いたまま） */
  const backToTactics = () => {
    document.getElementById(sectionId(TACTICS_SECTION.id))?.scrollIntoView?.()
    choose(sectionId(TACTICS_SECTION.id))
  }

  /** 目次の戦法が、今いる場所（戦法のまとまりか、その場面）の親か */
  const isInTactic = (tactic: GuideTactic) =>
    tactic.id === selectedTacticId &&
    (active === tacticBlockId(tactic.id) ||
      tactic.scenes.some((scene) => active === sceneId(scene.id)))

  return (
    <>
      {/* 背後の画面も Esc を受け取る（駒の選択解除）ので、ここで止めて閉じるだけにする */}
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
          className={beside ? 'guide-dialog guide-dialog--beside' : 'guide-dialog'}
          onClose={onClose}
          // 外に立つ案内役を押そうとして外れたときに、閉じないようにする
          closeOnBackdrop={!beside || resting}
          closeInCorner
          actions={
            <HelperDock
              helper={helper}
              other={nextHelper(helpers, helper)}
              onChange={changeHelper}
              beside={beside}
              resting={resting}
              onRest={restHelper}
              body={body}
              stops={stops}
              animates={moves}
              speed={speed}
              held={settingUp}
              onSettings={() => setSettingUp(true)}
              turn={turn}
              onTurn={setTurn}
            />
          }
        >
          <div className="guide">
            <nav className="guide__toc" aria-label="目次">
              <ul>
                {sections.map((section) => (
                  <li key={section.id}>
                    <a
                      href={`#${sectionId(section.id)}`}
                      aria-current={active === sectionId(section.id) ? 'location' : undefined}
                      onClick={() => choose(sectionId(section.id))}
                    >
                      {section.title}
                    </a>
                  </li>
                ))}
                <li>
                  <a
                    href={`#${sectionId(TACTICS_SECTION.id)}`}
                    aria-current={active === sectionId(TACTICS_SECTION.id) ? 'location' : undefined}
                    onClick={() => choose(sectionId(TACTICS_SECTION.id))}
                  >
                    {TACTICS_SECTION.title}
                  </a>
                  {/* 2 層目: 戦法。3 層目: 選んだ戦法の場面（開くのは選んだ戦法だけ） */}
                  <ul className="guide__toc-tree" aria-label="戦法の目次">
                    {GUIDE_TACTICS.map((tactic) => {
                      const expanded = tactic.id === selectedTacticId
                      return (
                        <li key={tactic.id}>
                          <a
                            className="guide__toc-branch"
                            href={`#${tacticBlockId(tactic.id)}`}
                            aria-expanded={expanded}
                            aria-current={isInTactic(tactic) ? 'true' : undefined}
                            onClick={(event) => {
                              // 行き先は選んだ後に描かれるので、描いてからスクロールする
                              event.preventDefault()
                              selectTactic(tactic.id)
                            }}
                          >
                            {tactic.title}
                          </a>
                          {expanded && (
                            <ul className="guide__toc-tree" aria-label={`${tactic.title}の場面`}>
                              {tactic.scenes.map((scene) => (
                                <li key={scene.id}>
                                  <a
                                    href={`#${sceneId(scene.id)}`}
                                    aria-current={
                                      active === sceneId(scene.id) ? 'location' : undefined
                                    }
                                    onClick={() => choose(sceneId(scene.id))}
                                  >
                                    {scene.title}
                                  </a>
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                </li>
                {hasCharacters && (
                  <li>
                    <a
                      href={`#${sectionId(CHARACTERS_SECTION.id)}`}
                      aria-current={
                        active === sectionId(CHARACTERS_SECTION.id) || active === CHARACTER_BLOCK_ID
                          ? 'location'
                          : undefined
                      }
                      onClick={() => choose(sectionId(CHARACTERS_SECTION.id))}
                    >
                      {CHARACTERS_SECTION.title}
                    </a>
                  </li>
                )}
                {LEGAL_SECTIONS.map(({ id, title }) => (
                  <li key={id}>
                    <a
                      href={`#${sectionId(id)}`}
                      aria-current={active === sectionId(id) ? 'location' : undefined}
                      onClick={() => choose(sectionId(id))}
                    >
                      {title}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
            {/* キーボードでもスクロールできるようにする */}
            <div className="guide__body" tabIndex={0} ref={body}>
              <GuideKinds resting={resting} />
              {sections.map((section) => (
                <section key={section.id} id={sectionId(section.id)} className="guide__section">
                  <h3 className="guide__section-title">{section.title}</h3>
                  {section.intro && <p>{section.intro}</p>}
                  {section.video && <Video video={section.video} />}
                  {section.steps.map((step) => (
                    <div
                      key={step.title}
                      className="guide__step"
                      data-talking={turn?.id != null && turn.id === step.shot?.id}
                      data-animates={moves}
                    >
                      <h4>
                        {step.title}
                        {turn?.id != null && turn.id === step.shot?.id && <TalkMark />}
                      </h4>
                      {step.body.map((paragraph) => (
                        <p key={paragraph}>{paragraph}</p>
                      ))}
                      {step.moves && <PieceMoveFigures moves={step.moves} />}
                      {step.shot && (
                        <Shot
                          helper={helper}
                          shot={step.shot}
                          animates={moves}
                          resting={resting}
                          turn={turn}
                          onTurn={setTurn}
                        />
                      )}
                    </div>
                  ))}
                </section>
              ))}
              <section id={sectionId(TACTICS_SECTION.id)} className="guide__section">
                <h3 className="guide__section-title">{TACTICS_SECTION.title}</h3>
                <Tactics
                  tactics={GUIDE_TACTICS}
                  selectedId={selectedTacticId}
                  onSelect={selectTactic}
                  onBack={backToTactics}
                />
              </section>
              {people && profiles && (
                <section id={sectionId(CHARACTERS_SECTION.id)} className="guide__section">
                  <h3 className="guide__section-title">{CHARACTERS_SECTION.title}</h3>
                  <Characters
                    {...people}
                    profiles={profiles}
                    selectedId={selectedCharacterId}
                    onSelect={(id) => {
                      setSelectedCharacterId(id)
                      choose(CHARACTER_BLOCK_ID)
                    }}
                    onPlay={setKifu}
                  />
                </section>
              )}
              <Legal sendsUsage={sendsUsage} playsOnline={playsOnline} />
              <p className="guide__credit">
                <a href="/licenses/fonts.txt" target="_blank" rel="noreferrer">
                  書体の使用許諾
                </a>
                {playsOnline && (
                  <a href="/licenses/qrcode-generator.txt" target="_blank" rel="noreferrer">
                    QR コードの部品の使用許諾
                  </a>
                )}
                {helpers.some(({ stands }) => stands) && (
                  <a href="/licenses/guide-avatar.txt" target="_blank" rel="noreferrer">
                    案内役の動きの使用許諾
                  </a>
                )}
                {helpers.some(({ heavy }) => heavy) && (
                  <a href="/licenses/three.txt" target="_blank" rel="noreferrer">
                    3D の表示に使う部品の使用許諾
                  </a>
                )}
                音声: {voiceCredit(GUIDE.voice)}
              </p>
            </div>
          </div>
        </Dialog>
      </div>
      {/* Esc で、遊び方まで閉じないように、外に置く */}
      {settingUp && (
        <HelperSettings
          speed={speed}
          onSpeed={changeSpeed}
          animates={moves}
          onClose={() => setSettingUp(false)}
        />
      )}
      {kifu && <KeptKifuDialog kifu={kifu} onClose={() => setKifu(null)} animatesMoves={moves} />}
    </>
  )
}
