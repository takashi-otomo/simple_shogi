import { describe, expect, it } from 'vitest'
import { GUIDE } from './content'
import { renderGuideMarkdown } from './markdown'
import type { Guide } from './types'

const guide: Guide = {
  title: '題名',
  intro: 'はじめに',
  sections: [
    {
      id: 'first',
      title: '最初の章',
      intro: '章の説明',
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
    expect(renderGuideMarkdown(guide, 'images')).toBe(
      [
        '# 題名',
        'はじめに',
        '## 目次',
        '- [最初の章](#first)',
        '<a id="first"></a>',
        '## 最初の章',
        '章の説明',
        '### 手順 A',
        '段落 1',
        '段落 2',
        '![画像の説明](images/a.png)',
        '- ① 一つ目\n- ② 二つ目',
        '### 手順 B',
        '画像なし'
      ].join('\n\n') + '\n'
    )
  })

  it('すべての shot の画像を指定した場所で参照する', () => {
    const markdown = renderGuideMarkdown(GUIDE, './images')
    const shots = GUIDE.sections.flatMap((s) => s.steps).flatMap((s) => (s.shot ? [s.shot] : []))
    for (const shot of shots) expect(markdown).toContain(`(./images/${shot.id}.png)`)
  })
})
