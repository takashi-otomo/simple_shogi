import { describe, expect, it } from 'vitest'
import { LOGO_PNG_SIZE, logoHtml } from './render-logo'

const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><title>王</title></svg>'

describe('logoHtml', () => {
  it('favicon の SVG を、指定の大きさで背景なしのページに置く', () => {
    const html = logoHtml(svg, 256)
    expect(html).toContain('<svg width="256" height="256" xmlns=')
    expect(html).toContain('background: transparent')
    expect(html).toContain('<title>王</title>')
  })

  it('SVG でないものはエラーにする', () => {
    expect(() => logoHtml('<div></div>', 256)).toThrow(/SVG/)
  })

  it('Pencil 用の PNG は 256px 四方（表示 34px を 2 倍で書き出しても粗くならない）', () => {
    expect(LOGO_PNG_SIZE).toBe(256)
  })
})
