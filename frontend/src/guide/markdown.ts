import type { Guide, GuideStep, GuideVideo } from './types'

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
function videoBlocks(video: GuideVideo, imageBase: string, videoBase: string): string[] {
  const url = `${videoBase}/${video.id}.mp4`
  return [
    [
      `[![▶ 動画で見る: ${video.title}](${imageBase}/${video.poster}.png)](${url})`,
      `▶ [動画で見る: ${video.title}（MP4）](${url})`
    ].join('\n')
  ]
}

/**
 * ガイドを Markdown にする。画像は imageBase/<shot の id>.png、
 * 動画は videoBase/<動画の id>.mp4 を参照する
 */
export function renderGuideMarkdown(guide: Guide, imageBase: string, videoBase: string): string {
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
      ...(section.video ? videoBlocks(section.video, imageBase, videoBase) : []),
      ...section.steps.flatMap((step) => stepBlocks(step, imageBase))
    ])
  ]
  return `${blocks.join('\n\n')}\n`
}
