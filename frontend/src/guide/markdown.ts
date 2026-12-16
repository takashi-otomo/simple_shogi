import {
  voiceCredit,
  type Guide,
  type GuideStep,
  type GuideTactic,
  type GuideVideo,
  type GuideVideoTimeline
} from './types'
import timelineJson from './videoTimeline.json'

/** 録画したときのチャプターの時刻（動画の id ごと） */
export const VIDEO_TIMELINE = timelineJson as Record<string, GuideVideoTimeline>

/** 秒 → m:ss（秒は切り捨て） */
export function formatTimestamp(seconds: number): string {
  const whole = Math.floor(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

/** 1 → ①（20 まで） */
export function circledNumber(n: number): string {
  return String.fromCodePoint(0x2460 + n - 1)
}

function stepBlocks({ title, body, shot }: GuideStep, imageBase: string): string[] {
  const blocks = [`### ${title}`, ...body]
  if (shot) {
    blocks.push(
      `![${shot.alt}](${imageBase}/${shot.id}.png)`,
      shot.highlights.map((h) => `- ${circledNumber(h.label)} ${h.caption}`).join('\n')
    )
  }
  return blocks
}

/** サムネイル付きのリンクと文字のリンク（GitHub は MP4 を埋め込み再生しないため） */
function videoBlocks(
  video: GuideVideo,
  imageBase: string,
  videoBase: string,
  timeline: Record<string, GuideVideoTimeline>
): string[] {
  const url = `${videoBase}/${video.id}.mp4`
  const chapters = timeline[video.id]?.chapters ?? []
  return [
    [
      `[![▶ 動画で見る: ${video.title}](${imageBase}/${video.poster}.png)](${url})`,
      `▶ [動画で見る: ${video.title}（MP4）](${url})`
    ].join('\n'),
    ...(chapters.length > 0
      ? [
          `チャプター: ${chapters.map((c) => `${formatTimestamp(c.startSeconds)} ${c.title}`).join(' ／ ')}`
        ]
      : [])
  ]
}

const TACTICS_ID = 'tactics'
const TACTICS_TITLE = '戦法'

/** README（docs/manual）から見た、戦法の Markdown の場所 */
export const tacticFile = (tactic: GuideTactic): string => `tactics/${tactic.id}.md`

/**
 * 戦法 1 つを Markdown にする（docs/manual/tactics/<id>.md）。画像は imageBase/<場面の id>.png。
 * 説明動画（#70）を渡すと、説明の後・最初の場面の前にサムネイルのリンクとチャプターを置く
 */
export function renderTacticMarkdown(
  tactic: GuideTactic,
  imageBase: string,
  video?: { video: GuideVideo; videoBase: string; timeline: Record<string, GuideVideoTimeline> }
): string {
  const blocks = [
    `# ${tactic.title}`,
    tactic.summary,
    '[遊び方に戻る](../README.md)',
    ...(video ? videoBlocks(video.video, imageBase, video.videoBase, video.timeline) : []),
    ...tactic.scenes.flatMap((scene) => [
      `### ${scene.title}`,
      ...scene.body,
      scene.highlights
        .map((h) => `- ${circledNumber(h.label)} ${h.caption}${h.point ? `：${h.point}` : ''}`)
        .join('\n'),
      `![${scene.alt}](${imageBase}/${scene.id}.png)`
    ])
  ]
  return `${blocks.join('\n\n')}\n`
}

/**
 * ガイドを Markdown にする。画像は imageBase/<shot の id>.png、
 * 動画は videoBase/<動画の id>.mp4 を参照する
 */
export function renderGuideMarkdown(
  guide: Guide,
  imageBase: string,
  videoBase: string,
  timeline: Record<string, GuideVideoTimeline> = VIDEO_TIMELINE,
  tactics: GuideTactic[] = []
): string {
  const blocks = [
    `# ${guide.title}`,
    guide.intro,
    '## 目次',
    [
      ...guide.sections.map((s) => `- [${s.title}](#${s.id})`),
      ...(tactics.length > 0 ? [`- [${TACTICS_TITLE}](#${TACTICS_ID})`] : [])
    ].join('\n'),
    ...guide.sections.flatMap((section) => [
      // 見出しから作られるアンカーは表示先によって違うため、id を明示する
      `<a id="${section.id}"></a>`,
      `## ${section.title}`,
      ...(section.intro ? [section.intro] : []),
      ...(section.video ? videoBlocks(section.video, imageBase, videoBase, timeline) : []),
      ...section.steps.flatMap((step) => stepBlocks(step, imageBase))
    ]),
    ...(tactics.length > 0
      ? [
          `<a id="${TACTICS_ID}"></a>`,
          `## ${TACTICS_TITLE}`,
          tactics.map((t) => `- [${t.title}](${tacticFile(t)}): ${t.summary}`).join('\n')
        ]
      : []),
    `音声: ${voiceCredit(guide.voice)}`
  ]
  return `${blocks.join('\n\n')}\n`
}
