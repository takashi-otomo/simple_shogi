import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { figureFiles, figureHtml, figureSize } from './render-figures'

const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 640"><title>図</title></svg>'

describe('文書の図の書き出し', () => {
  it('大きさは SVG の viewBox から決める', () => {
    expect(figureSize(svg)).toEqual({ width: 1200, height: 640 })
  })

  it('viewBox のないものはエラーにする', () => {
    expect(() => figureSize('<div></div>')).toThrow(/viewBox/)
  })

  it('アプリと同じ書体を読み込み、背景なしのページに置く', () => {
    const html = figureHtml(svg)
    expect(html).toContain('Zen+Kaku+Gothic+New')
    expect(html).toContain('Shippori+Mincho+B1')
    expect(html).toContain('background: transparent')
    expect(html).toContain('<title>図</title>')
  })

  it('どのフォルダーの SVG も自動で見つける（図を足すときにコードを直さなくてよい）', async () => {
    const root = await mkdtemp(join(tmpdir(), 'figures-'))
    try {
      for (const file of ['b/two.svg', 'a/one.svg', 'a/one.png']) {
        await mkdir(join(root, file, '..'), { recursive: true })
        await writeFile(join(root, file), svg)
      }
      expect(await figureFiles(root)).toEqual(['a/one.svg', 'b/two.svg'])
    } finally {
      await rm(root, { recursive: true })
    }
  })
})
