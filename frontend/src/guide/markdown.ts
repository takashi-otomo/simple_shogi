import type { Guide, GuideStep } from './types'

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

/** ガイドを Markdown にする。画像は imageBase/<shot の id>.png を参照する */
export function renderGuideMarkdown(guide: Guide, imageBase: string): string {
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
      ...section.steps.flatMap((step) => stepBlocks(step, imageBase))
    ])
  ]
  return `${blocks.join('\n\n')}\n`
}
