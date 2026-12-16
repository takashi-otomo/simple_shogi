import { describe, expect, it } from 'vitest'
import { GUIDE } from './content'
import { formatTimestamp, renderGuideMarkdown, renderTacticMarkdown } from './markdown'
import { tacticVideoFor } from './tactics/video'
import { GUIDE_TACTICS } from './tactics/content'
import type { Guide, GuideVideoTimeline } from './types'
import timelineJson from './videoTimeline.json'

const realTimeline = timelineJson as Record<string, GuideVideoTimeline>
const timeline: Record<string, GuideVideoTimeline> = {
  v: {
    durationSeconds: 70,
    chapters: [
      { title: '章', startSeconds: 0 },
      { title: '二つ目', startSeconds: 3.9 }
    ]
  }
}

const guide: Guide = {
  title: '題名',
  intro: 'はじめに',
  voice: {
    engine: 'voicevox',
    styleId: 14,
    speakerName: '冥鳴ひまり',
    styleName: 'ノーマル',
    speedScale: 1,
    intonationScale: 1.3,
    pitchScale: 0,
    volumeScale: 1,
    sfxVolume: 0.35
  },
  sections: [
    {
      id: 'first',
      title: '最初の章',
      intro: '章の説明',
      video: {
        id: 'v',
        title: '動画の題',
        scenario: 'playing',
        poster: 'a',
        chapters: [{ title: '章', steps: [{ action: { type: 'wait', seconds: 1 } }] }]
      },
      steps: [
        {
          title: '手順 A',
          body: ['段落 1', '段落 2'],
          shot: {
            id: 'a',
            scenario: 'playing',
            alt: '画像の説明',
            highlights: [
              { target: { css: '.x' }, label: 1, caption: '一つ目' },
              { target: { css: '.y' }, label: 2, caption: '二つ目' }
            ]
          }
        },
        { title: '手順 B', body: ['画像なし'] }
      ]
    }
  ]
}

describe('renderGuideMarkdown', () => {
  it('見出し・目次・本文・画像・凡例を出す', () => {
    expect(renderGuideMarkdown(guide, 'images', 'videos', timeline)).toBe(
      [
        '# 題名',
        'はじめに',
        '## 目次',
        '- [最初の章](#first)',
        '<a id="first"></a>',
        '## 最初の章',
        '章の説明',
        '[![▶ 動画で見る: 動画の題](images/a.png)](videos/v.mp4)\n▶ [動画で見る: 動画の題（MP4）](videos/v.mp4)',
        'チャプター: 0:00 章 ／ 0:03 二つ目',
        '### 手順 A',
        '段落 1',
        '段落 2',
        '![画像の説明](images/a.png)',
        '- ① 一つ目\n- ② 二つ目',
        '### 手順 B',
        '画像なし',
        '音声: VOICEVOX:冥鳴ひまり'
      ].join('\n\n') + '\n'
    )
  })

  it('すべての shot の画像を指定した場所で参照する', () => {
    const markdown = renderGuideMarkdown(GUIDE, './images', './videos')
    const shots = GUIDE.sections.flatMap((s) => s.steps).flatMap((s) => (s.shot ? [s.shot] : []))
    for (const shot of shots) expect(markdown).toContain(`(./images/${shot.id}.png)`)
  })

  it('すべての動画を、サムネイルと MP4 へのリンクで参照する', () => {
    const markdown = renderGuideMarkdown(GUIDE, './images', './videos')
    for (const { video } of GUIDE.sections) {
      if (!video) continue
      const line = realTimeline[video.id].chapters
        .map((c) => `${formatTimestamp(c.startSeconds)} ${c.title}`)
        .join(' ／ ')
      expect(markdown).toContain(`（MP4）](./videos/${video.id}.mp4)\n\nチャプター: ${line}\n`)
      expect(markdown).toContain(
        `[![▶ 動画で見る: ${video.title}](./images/${video.poster}.png)](./videos/${video.id}.mp4)`
      )
      expect(markdown).toContain(`▶ [動画で見る: ${video.title}（MP4）](./videos/${video.id}.mp4)`)
    }
  })
})

describe('音声のクレジット', () => {
  it('文書の末尾に、空行を挟んで 1 行で出す', () => {
    const markdown = renderGuideMarkdown(guide, 'images', 'videos', timeline)
    expect(markdown.endsWith('\n\n音声: VOICEVOX:冥鳴ひまり\n')).toBe(true)
    expect(markdown.match(/^音声: /gm)).toHaveLength(1)
  })

  it('実際のガイドでも、末尾に出る', () => {
    expect(
      renderGuideMarkdown(GUIDE, 'images', 'videos').endsWith('\n\n音声: VOICEVOX:冥鳴ひまり\n')
    ).toBe(true)
  })
})

describe('formatTimestamp', () => {
  it.each([
    [0, '0:00'],
    [0.802, '0:00'],
    [3.085, '0:03'],
    [59.99, '0:59'],
    [65, '1:05']
  ])('%s 秒 → %s（秒は切り捨て）', (seconds, expected) => {
    expect(formatTimestamp(seconds)).toBe(expected)
  })
})

describe('戦法の Markdown', () => {
  const bougin = GUIDE_TACTICS.find((t) => t.id === 'bougin')!

  it('戦法ごとに、題・説明・各場面の本文と画像と凡例を出す', () => {
    // 注釈が 2 つ以上ある場面（内容が変わっても通るように、位置で決め打ちしない）
    const scene = bougin.scenes.find((s) => s.highlights.length >= 2)
    if (!scene) throw new Error('注釈が 2 つ以上ある場面がありません')
    const markdown = renderTacticMarkdown(bougin, '../img')
    expect(markdown.startsWith(`# ${bougin.title}\n\n${bougin.summary}\n\n`)).toBe(true)
    expect(markdown).toContain('[遊び方に戻る](../README.md)')
    // 説明 → ①②（ポイント付き）→ 画像 の順（#72）
    const legend = (i: number) => {
      const h = scene.highlights[i]
      return `- ${['①', '②'][i]} ${h.caption}${h.point ? `：${h.point}` : ''}`
    }
    expect(markdown).toContain(
      `### ${scene.title}\n\n${scene.body[0]}\n\n${legend(0)}\n${legend(1)}\n\n![${scene.alt}](../img/${scene.id}.png)`
    )
    for (const s of bougin.scenes) expect(markdown).toContain(`(../img/${s.id}.png)`)
    expect(markdown.endsWith('\n')).toBe(true)
  })

  it('動画を渡すと、説明の後・最初の場面の前に、サムネイルから MP4 へのリンクとチャプターを置く（#70）', () => {
    const video = tacticVideoFor('bougin')!
    const markdown = renderTacticMarkdown(bougin, '../img', {
      video,
      videoBase: '../vid',
      timeline: {
        [video.id]: {
          durationSeconds: 70,
          chapters: [
            { title: '飛車先の歩を突く', startSeconds: 0 },
            { title: '歩をもう一つ進める', startSeconds: 65 }
          ]
        }
      }
    })
    const link = `[![▶ 動画で見る: 棒銀の流れ](../img/${bougin.scenes[0].id}.png)](../vid/tactic-bougin.mp4)`
    expect(markdown).toContain(link)
    expect(markdown).toContain('チャプター: 0:00 飛車先の歩を突く ／ 1:05 歩をもう一つ進める')
    expect(markdown.indexOf(link)).toBeGreaterThan(markdown.indexOf(bougin.summary))
    expect(markdown.indexOf(link)).toBeLessThan(markdown.indexOf(`### ${bougin.scenes[0].title}`))
  })

  it('動画を渡さなければ、今までどおり動画のリンクは無い', () => {
    expect(renderTacticMarkdown(bougin, '../img')).not.toContain('動画で見る')
  })

  it('README に戦法の章を足し、各戦法の Markdown へリンクする（クレジットは末尾のまま）', () => {
    const markdown = renderGuideMarkdown(guide, 'images', 'videos', timeline, GUIDE_TACTICS)
    expect(markdown).toContain('- [戦法](#tactics)')
    expect(markdown).toContain('<a id="tactics"></a>\n\n## 戦法')
    expect(markdown).toContain(`- [${bougin.title}](tactics/bougin.md): ${bougin.summary}`)
    expect(markdown.endsWith('\n\n音声: VOICEVOX:冥鳴ひまり\n')).toBe(true)
  })

  it('戦法を渡さなければ、戦法の章は出ない', () => {
    expect(renderGuideMarkdown(guide, 'images', 'videos', timeline)).not.toContain('tactics')
  })
})
