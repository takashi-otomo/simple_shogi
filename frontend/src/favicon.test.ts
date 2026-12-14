import { describe, expect, it } from 'vitest'
// Node の fs を使わず、Vite の ?raw と import.meta.glob で読む（アプリ用の型設定に Node の型がないため）
import html from '../index.html?raw'
import svg from '../public/favicon.svg?raw'

const publicSvgs = Object.keys(import.meta.glob('../public/*.svg'))

describe('favicon', () => {
  it('index.html が将棋の駒の SVG を favicon に指定している（Vite の初期アイコンではない）', () => {
    expect(html).toContain('<link rel="icon" type="image/svg+xml" href="/favicon.svg" />')
    expect(html).not.toContain('vite.svg')
  })

  it('favicon は駒の五角形と、毛筆の「王」を線で描く SVG である（端末のフォントに頼らない）', () => {
    expect(svg).toMatch(/^<svg[^>]+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)
    // 駒の形（上がとがった五角形）
    expect(svg).toMatch(/<polygon[^>]*>/)
    expect(svg).toContain('<title>王</title>')
    // 文字は <text> ではなく線（path）で描く。favicon の文字は端末のフォントで描かれ、毛筆にならないため
    expect(svg).not.toContain('<text')
    expect(svg).toMatch(/<path /)
  })

  it('「王」の字形の出典（Yuji のフォントと SIL Open Font License）を書いている', () => {
    expect(svg).toContain('Yuji')
    expect(svg).toContain('SIL Open Font License')
  })

  it('Vite の初期アイコンは残していない', () => {
    expect(publicSvgs).toEqual(['../public/favicon.svg'])
  })
})
