import { describe, expect, it } from 'vitest'
import { expiryText, invitationText, qrModules, sharePages } from './invitation'

const LINK = `https://example.com/#room=${'a'.repeat(32)}`
const AT = Date.parse('2026-12-31T09:05:59Z')

describe('招待を渡すときの文とリンク', () => {
  it('有効期限は、端末の時間帯によらず日本時間で書く。分は切り捨てる', () => {
    expect(expiryText(AT)).toBe('12月31日 18:05（日本時間）')
    expect(expiryText(Date.parse('2026-12-31T15:00:00Z'))).toBe('1月1日 0:00（日本時間）')
  })

  it('期限の分からない、前の版で作った招待では、長さを書く', () => {
    expect(expiryText(undefined)).toBe('リンクを作ってから 24 時間')
  })

  it('文には、リンクと有効期限が入る', () => {
    const text = invitationText(LINK, AT)
    expect(text).toContain(LINK)
    expect(text).toContain('有効期限: 12月31日 18:05（日本時間）')
  })

  it.each([true, false])('どの共有先にも、リンクと有効期限をちょうど 1 つずつ渡す', (phone) => {
    const pages = sharePages(LINK, AT, phone)
    expect(pages.map(({ name }) => name)).toEqual(['X', 'Threads', 'LINE'])
    for (const { href } of pages) {
      const url = new URL(href)
      // 部屋の番号は # の後ろにあるので、そのまま付けると共有先に届かない
      expect(url.hash).toBe('')
      const sent = [...url.searchParams.values()].join('\n')
      expect(sent.split(LINK)).toHaveLength(2)
      expect(sent.split('18:05')).toHaveLength(2)
    }
  })

  it('LINE は、アプリを開けるスマホと、PC とで開く先を分ける', () => {
    const line = (phone: boolean) => new URL(sharePages(LINK, AT, phone)[2].href).host
    expect(line(true)).toBe('line.me')
    expect(line(false)).toBe('social-plugins.line.me')
  })

  it('QR コードは正方形で、3 つの角に目印がある', () => {
    const modules = qrModules(LINK)
    const size = modules.length
    expect(modules.every((row) => row.length === size)).toBe(true)
    expect([modules[0][0], modules[0][size - 1], modules[size - 1][0]]).toEqual([true, true, true])
  })
})
