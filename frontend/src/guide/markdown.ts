import { voiceCredit, type Guide, GuideStep, GuideVideo, GuideVideoTimeline } from './types'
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

/**
 * ガイドを Markdown にする。画像は imageBase/<shot の id>.png、
 * 動画は videoBase/<動画の id>.mp4 を参照する
 */
export function renderGuideMarkdown(
  guide: Guide,
  imageBase: string,
  videoBase: string,
  timeline: Record<string, GuideVideoTimeline> = VIDEO_TIMELINE
): string {
  const blocks = [
    `# ${guide.title}`,
    guide.intro,
    '## 目次',
    guide.sections.map((s) => `- [${s.title}](#${s.id})`).join('\n'),
    ...guide.sections.flatMap((section) => [
      // 見出しから作られるアンカーは表示先によって違うため、id を明示する
      `<a id="${section.id}"></a>`,
      `## ${section.title}`,
      ...(section.intro ? [section.intro] : []),
      ...(section.video ? videoBlocks(section.video, imageBase, videoBase, timeline) : []),
      ...section.steps.flatMap((step) => stepBlocks(step, imageBase))
    ]),
    `音声: ${voiceCredit(guide.voice)}`
  ]
  return `${blocks.join('\n\n')}\n`
}
