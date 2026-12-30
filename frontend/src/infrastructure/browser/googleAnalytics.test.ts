import { afterEach, describe, expect, it } from 'vitest'
import { createGoogleAnalytics } from './googleAnalytics'

const tags = () => [...document.head.querySelectorAll<HTMLScriptElement>('script')]
const sent = () => (window.dataLayer ?? []).map((item) => Array.from(item as ArrayLike<unknown>))

describe('createGoogleAnalytics', () => {
  afterEach(() => {
    tags().forEach((tag) => tag.remove())
    delete window.dataLayer
    window.history.replaceState(null, '', '/')
  })

  it.each([undefined, ''])('測定 ID がなければ（%j）、何も読み込まず、何も送らない', (id) => {
    const usage = createGoogleAnalytics(id)
    usage.report({ name: 'guide_open', params: {} })
    expect(usage.enabled).toBe(false)
    expect(tags()).toEqual([])
    expect(window.dataLayer).toBeUndefined()
  })

  it('測定 ID があれば、広告向けの機能を切って読み込み、出来事を送る', () => {
    window.history.replaceState(null, '', '/?name=yamada')
    const usage = createGoogleAnalytics('G-TEST')
    usage.report({ name: 'mode_select', params: { play_mode: 'story' } })
    expect(usage.enabled).toBe(true)
    expect(tags().map(({ src }) => src)).toEqual([
      'https://www.googletagmanager.com/gtag/js?id=G-TEST'
    ])
    expect(sent()).toEqual([
      [
        'set',
        {
          allow_google_signals: false,
          allow_ad_personalization_signals: false,
          cookie_domain: 'none',
          page_location: `${window.location.origin}/`
        }
      ],
      ['js', expect.any(Date)],
      ['config', 'G-TEST'],
      ['event', 'mode_select', { play_mode: 'story' }]
    ])
  })
})
