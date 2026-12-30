/**
 * SNS やチャットにアドレスを貼ったときに出る画像（public/link-preview.png）を、人物の絵から作る。
 * 人物の絵を直したら実行し直す（guide サービスで `npm run design:link-preview`）
 */
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const frontend = fileURLToPath(new URL('../../', import.meta.url))
const art = async (file: string) =>
  `data:image/webp;base64,${(await readFile(`${frontend}../design/characters/${file}.webp`)).toString('base64')}`

/** 人物の胸から上。x は中心、bottom は下端 */
const BACK = [
  { id: 'mimi', x: 304, width: 218, bottom: 168 },
  { id: 'fuuta', x: 968, width: 210, bottom: 168 }
]
const FRONT = [
  { id: 'ginta', x: 130, width: 246, bottom: -14 },
  { id: 'tsumugi', x: 350, width: 242, bottom: -24 },
  { id: 'hasune', x: 862, width: 232, bottom: -28 },
  { id: 'kotetsu', x: 1080, width: 240, bottom: -22 }
]
const row = async (people: typeof BACK) =>
  (
    await Promise.all(
      people.map(
        async ({ id, x, width, bottom }) =>
          `<img src="${await art(`${id}/bust`)}" style="width:${width}px;left:${x}px;bottom:${bottom}px;transform:translateX(-50%)">`
      )
    )
  ).join('')

const html = `<!doctype html><html lang="ja"><meta charset="utf-8"><style>
@import url('/shippori-mincho-b1/700.css');
@import url('/zen-kaku-gothic-new/700.css');
* { box-sizing: border-box; margin: 0 }
body { width: 1200px; height: 630px; overflow: hidden; position: relative; color: #fff; text-align: center;
  background: linear-gradient(#ffffff14 3px, transparent 3px) 36px 18px / 75px 75px, linear-gradient(90deg, #ffffff14 3px, transparent 3px) 36px 18px / 75px 75px, #27406b }
img, div { position: absolute }
h1 { font: 700 96px/1 'Shippori Mincho B1'; letter-spacing: .04em; padding-top: 42px }
p { font: 700 32px/1.5 'Zen Kaku Gothic New'; margin-top: 16px }
.desk { left: 0; right: 0; bottom: 0; height: 174px; background: linear-gradient(#1d3154, #182949); border-top: 14px solid #d9b47a; box-shadow: inset 0 3px 0 #5e4123, 0 -2px 0 #5e4123 }
.host { left: 390px; bottom: -9px; width: 432px; height: 432px; background: url(${await art('itoha/emotions')}) 100% 100% / 200% 200% }
</style><h1>シンプル将棋</h1><p>今日から、将棋をはじめよう。</p>
${await row(BACK)}<div class="desk"></div>${await row(FRONT)}<div class="host"></div></html>`

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
// 文字の形は、アプリと同じ @fontsource のファイルを使う
await page.route('http://fonts.test/**', async (route) => {
  const { pathname } = new URL(route.request().url())
  if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: html })
  await route.fulfill({ path: `${frontend}node_modules/@fontsource${pathname}` })
})
await page.goto('http://fonts.test/', { waitUntil: 'networkidle' })
await page.evaluate(() => document.fonts.ready.then(() => undefined))
const fonts = await page.evaluate(() =>
  ["700 96px 'Shippori Mincho B1'", "700 32px 'Zen Kaku Gothic New'"].every((f) =>
    document.fonts.check(f, '将棋')
  )
)
if (!fonts) throw new Error('文字の形を読めていない')
await page.screenshot({ path: `${frontend}public/link-preview.png` })
await browser.close()
