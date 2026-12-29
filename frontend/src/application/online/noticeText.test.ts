import { describe, expect, it } from 'vitest'
import { readNoticeText } from './noticeText'

const text = (value: string) => ({ kind: 'text', text: value })

describe('お知らせの本文の Markdown', () => {
  it('太字とリンクを読む', () => {
    expect(readNoticeText('**1 月 10 日**は、[くわしく](https://example.com/a)')).toEqual([
      {
        kind: 'text',
        lines: [
          [
            { kind: 'bold', text: '1 月 10 日' },
            text('は、'),
            { kind: 'link', text: 'くわしく', href: 'https://example.com/a' }
          ]
        ]
      }
    ])
  })

  it('改行・空行・箇条書きで分ける', () => {
    expect(readNoticeText('一行目\n二行目\n\n次の段落\n- 直した所\n* 足した所')).toEqual([
      { kind: 'text', lines: [[text('一行目')], [text('二行目')]] },
      { kind: 'text', lines: [[text('次の段落')]] },
      { kind: 'list', lines: [[text('直した所')], [text('足した所')]] }
    ])
  })

  it.each([
    '<b>太字</b>',
    '<img src=x onerror=alert(1)>',
    '[押す](javascript:alert(1))',
    '[押す](http://example.com)',
    '2 * 3 * 4 と **閉じていない'
  ])('タグ・https でないリンク・途中の記号は、文字のまま出す: %s', (value) => {
    expect(readNoticeText(value)).toEqual([{ kind: 'text', lines: [[text(value)]] }])
  })
})
