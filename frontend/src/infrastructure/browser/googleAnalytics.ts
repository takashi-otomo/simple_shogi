import type { UsageReporter } from '../../application/ports/usage'

type Gtag = (...args: unknown[]) => void

declare global {
  interface Window {
    dataLayer?: unknown[]
  }
}

/**
 * Google Analytics（GA4）に、使われ方を送る。測定 ID がなければ、何も読み込まず、何も送らない。
 * 広告向けの機能は使わない。Cookie は、このアプリのアドレスだけに限る
 */
export function createGoogleAnalytics(
  measurementId: string | undefined,
  page: Window = window
): UsageReporter {
  if (!measurementId) return { enabled: false, report: () => {} }

  const layer = (page.dataLayer ??= [])
  // Google のタグは、配列ではなく arguments で積まれたものだけを読む
  const gtag: Gtag = function () {
    // eslint-disable-next-line prefer-rest-params
    layer.push(arguments)
  }
  gtag('set', {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    cookie_domain: 'none',
    // 「?」から後ろは送らない
    page_location: page.location.origin + page.location.pathname
  })
  gtag('js', new Date())
  gtag('config', measurementId)

  const script = page.document.createElement('script')
  script.async = true
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`
  page.document.head.append(script)

  return { enabled: true, report: ({ name, params }) => gtag('event', name, params) }
}
