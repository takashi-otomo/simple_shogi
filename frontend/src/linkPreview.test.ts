import { describe, expect, it } from 'vitest'
import source from '../index.html?raw'
import image from '../public/link-preview.png?inline'

/** SNS やチャットにアドレスを貼ったときに出る、画像と説明。中身は index.html と public/link-preview.png */
const html = new DOMParser().parseFromString(source, 'text/html')
const meta = (name: string) =>
  html.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.getAttribute('content')
const SITE = 'https://shogi.motowo.net/'

describe('リンクを貼ったときの表示', () => {
  it('名前・説明・アドレスがそろっている', () => {
    expect(meta('og:title')).toBe(html.title)
    expect(meta('og:site_name')).toBe('シンプル将棋')
    expect(meta('og:type')).toBe('website')
    expect(meta('og:locale')).toBe('ja_JP')
    expect(meta('og:url')).toBe(SITE)
    expect(meta('og:description')).toBeTruthy()
    expect(meta('description')).toBe(meta('og:description'))
  })

  it('X では、大きい画像で出す', () => {
    expect(meta('twitter:card')).toBe('summary_large_image')
  })

  it('画像は https の完全なアドレスで指定し、実物の大きさが書いてある値と同じ', () => {
    expect(meta('og:image')).toBe(`${SITE}link-preview.png`)
    const png = atob(image.replace('data:image/png;base64,', ''))
    const number = (at: number) =>
      [0, 1, 2, 3].reduce((sum, i) => sum * 256 + png.charCodeAt(at + i), 0)
    expect([number(16), number(20)]).toEqual([1200, 630])
    expect([meta('og:image:width'), meta('og:image:height')]).toEqual(['1200', '630'])
    expect(meta('og:image:type')).toBe('image/png')
    expect(meta('og:image:alt')).toBeTruthy()
    // 重いと、画像を出さないサービスがある
    expect(png.length).toBeLessThan(600_000)
  })
})
