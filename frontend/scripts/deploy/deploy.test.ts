import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

describe('公開の設定', () => {
  it('index.html は、ほかのサイトから何も読み込まない（見た人の IP アドレスを伝えないため）', () => {
    expect(read('index.html')).not.toMatch(/(?:src|href)="(?:https?:)?\/\//)
  })

  it('使う太さの書体だけを、アプリに入れて配る', () => {
    const main = read('src/main.tsx')
    for (const weight of [400, 500, 700]) {
      expect(main).toContain(`@fontsource/zen-kaku-gothic-new/${weight}.css`)
    }
    for (const weight of [600, 700, 800]) {
      expect(main).toContain(`@fontsource/shippori-mincho-b1/${weight}.css`)
    }
  })

  it('書体の使用許諾を一緒に配る', () => {
    const licenses = read('public/licenses/fonts.txt')
    expect(licenses).toContain('SIL OPEN FONT LICENSE')
    for (const name of ['zen-kaku-gothic-new', 'shippori-mincho-b1']) {
      expect(licenses).toContain(read(`node_modules/@fontsource/${name}/LICENSE`).trim())
    }
  })

  it('案内役の動きに使った計算の使用許諾を一緒に配る', () => {
    const licenses = read('public/licenses/guide-avatar.txt')
    for (const source of [
      'https://github.com/mino-minomushi/NatuPy',
      'https://github.com/shinshin86/mesh-avatar-studio'
    ])
      expect(licenses).toContain(source)
    expect(licenses.match(/^Copyright \(c\) /gm)).toHaveLength(2)
    expect(licenses.match(/Permission is hereby granted/g)).toHaveLength(2)
  })

  it('3D の表示に使う three.js の使用許諾を一緒に配る', () => {
    expect(read('public/licenses/three.txt')).toContain(read('node_modules/three/LICENSE').trim())
  })

  it('通信先を自分のサイトと Google Analytics だけに限り、ほかのサイトに埋め込ませない', () => {
    const headers = read('public/_headers')
    const csp = /Content-Security-Policy: (.*)/.exec(headers)![1]
    const outside = new Set(csp.match(/https?:[^ ;]+/g))
    expect(outside).toEqual(
      new Set([
        'https://www.googletagmanager.com',
        'https://*.google-analytics.com',
        'https://*.google.com'
      ])
    )
    // CPU の読みの WebAssembly だけを許す。文字列から JavaScript を作って動かすことは許さない
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval' https://www.googletagmanager.com;")
    expect(csp.replace("'wasm-unsafe-eval'", '')).not.toMatch(/unsafe-|http:/)
    for (const rule of [
      "default-src 'none'",
      "media-src 'self' blob:;",
      "frame-ancestors 'none'"
    ]) {
      expect(csp).toContain(rule)
    }
  })

  it('HTTPS だけで開くことを、このドメインだけに 1 日覚えさせる', () => {
    const headers = read('public/_headers')
    // ほかのサブドメインは巻き込まない。ブラウザーの組み込みの一覧にも載せない
    expect(headers.match(/Strict-Transport-Security: .*/g)).toEqual([
      'Strict-Transport-Security: max-age=86400'
    ])
  })

  it('静的ファイルだけを配り、アドレスを付けるまで外から開けない', () => {
    const config = JSON.parse(read('wrangler.jsonc').replace(/^\s*\/\/.*$/gm, ''))
    expect(config).toMatchObject({
      assets: { directory: './dist' },
      workers_dev: false,
      preview_urls: false,
      observability: { enabled: false }
    })
    expect(config).not.toHaveProperty('main')
    expect(config).not.toHaveProperty('routes')
  })
})
