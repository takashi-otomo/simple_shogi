/**
 * 遊び方ガイドと、撮影用シナリオ（?scenario=）の E2E テスト。
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { GUIDE } from '../src/guide/content'
import { GUIDE_TACTICS } from '../src/guide/tactics/content'
import { TACTIC_MOVES } from '../src/guide/tactics/sequences'
import timeline from '../src/guide/videoTimeline.json' with { type: 'json' }
import type { ScenarioName } from '../src/guide/types'
import { cell, hand, kifu, modePicker, openFresh, pickMode, startGame } from './helpers'

const SECTION_TITLES = [
  '対局を始める',
  'スマートフォンで広く使う',
  'CPU と対局する',
  '駒を動かす',
  '駒ごとの動き方',
  '持ち駒を打つ',
  '成る',
  '王手と詰み',
  '待った・投了・やり直し',
  '利きを見る',
  '千日手',
  '棋譜と対局履歴',
  '詰将棋を解く'
]

type Box = { x: number; y: number; width: number; height: number }

const guide = (page: Page) => page.getByRole('dialog', { name: '遊び方' })
const openButton = (page: Page) => page.getByRole('button', { name: '遊び方', exact: true })

async function openGuide(page: Page): Promise<void> {
  await openButton(page).click()
  await expect(guide(page)).toBeVisible()
}

/** 対局を始めて ▲７七の歩を選んだ状態にする */
async function openWithSelection(page: Page): Promise<void> {
  await openFresh(page)
  await startGame(page)
  await cell(page, '７七').click()
  await expect(cell(page, '７七')).toHaveAttribute('data-state', 'selected')
}

/** 選択も手番もそのままで、続けて指せる */
async function expectSelectionKept(page: Page): Promise<void> {
  await expect(guide(page)).toBeHidden()
  await expect(cell(page, '７七')).toHaveAttribute('data-state', 'selected')
  await expect(cell(page, '７六')).toHaveAttribute('data-state', 'hint')
  await cell(page, '７六').click()
  expect(await kifu(page)).toEqual(['▲７六歩'])
}

test.describe('開閉', () => {
  test('案内役を交代すると名乗り、開き直しても同じ人がいる', async ({ page }) => {
    await openFresh(page)
    await modePicker(page).getByRole('button', { name: '閉じる', exact: true }).click()
    await openGuide(page)
    await guide(page).getByRole('button', { name: '案内役を京子さんに交代' }).click()
    await expect(guide(page).getByRole('group', { name: '京子さんの説明' })).toContainText(
      '宮内 京子です'
    )
    await guide(page).getByRole('button', { name: '閉じる', exact: true }).click()
    await openGuide(page)
    await expect(
      guide(page).getByRole('button', { name: '京子さんに説明してもらう' })
    ).toBeVisible()
  })

  for (const [size, viewport] of Object.entries({
    PC: { width: 1440, height: 900 },
    'スマホ（縦）': { width: 390, height: 664 },
    '狭いスマホ（縦）': { width: 360, height: 640 },
    'スマホ（横）': { width: 844, height: 390 }
  })) {
    test(`案内役の印は、手の来る所に重ならず、黙っても話しても動かない: ${size}`, async ({
      page
    }) => {
      await page.setViewportSize(viewport)
      await page.goto('/?scenario=playing')
      const menu = page.getByRole('button', { name: 'メニュー' })
      if (await menu.isVisible()) await menu.click()
      await openGuide(page)

      const dock = guide(page).locator('.helper-dock')
      const portrait = dock.locator('.helper-dock__portrait')
      const marks = ['change', 'settings', 'rest'].map((name) =>
        dock.locator(`.helper-dock__${name}`)
      )
      const boxes = (found: readonly Locator[]) =>
        Promise.all(found.map(async (each) => (await each.boundingBox())!))
      const overlaps = (a: Box, b: Box) =>
        Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 0.5 &&
        Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 0.5
      const inPortrait = async () => {
        const [base, ...found] = await boxes([portrait, ...marks])
        return found.map(({ x, y }) => [Math.round(x - base.x), Math.round(y - base.y)])
      }

      const silent = await inPortrait()
      await portrait.click()
      await expect(dock.locator('.helper-dock__bubble')).toBeVisible()
      await expect.poll(inPortrait).toEqual(silent)

      // 手は、絵の上から 4 割より下に来る
      const [base, ...circles] = await boxes([
        portrait,
        ...marks.map((each) => each.locator('svg'))
      ])
      const hands = { ...base, y: base.y + base.height * 0.4, height: base.height * 0.6 }
      for (const circle of circles) expect(overlaps(circle, hands)).toBe(false)
      // 歯車と電源は、絵の外に出す
      for (const circle of circles.slice(1)) expect(overlaps(circle, base)).toBe(false)

      const targets = await boxes([
        ...marks,
        ...(await dock.locator('.speech-controls button').all())
      ])
      for (const [at, target] of targets.entries()) {
        expect(target.width).toBeGreaterThanOrEqual(44)
        expect(target.height).toBeGreaterThanOrEqual(44)
        for (const other of targets.slice(at + 1)) expect(overlaps(target, other)).toBe(false)
      }
    })
  }

  test('休ませた案内役は影になり、開き直しても休んでいて、呼ぶと戻る', async ({ page }) => {
    await openFresh(page)
    await modePicker(page).getByRole('button', { name: '閉じる', exact: true }).click()
    await openGuide(page)
    await guide(page).getByRole('button', { name: '案内役を休ませる' }).click()
    await expect(guide(page).locator('.helper-dock canvas')).toHaveCount(0)
    await guide(page).getByRole('button', { name: '閉じる', exact: true }).click()
    await openGuide(page)
    await guide(page).getByRole('button', { name: '案内役を呼ぶ' }).click()
    await expect(guide(page).getByRole('group', { name: 'イトハの説明' })).toContainText(
      'イトハです'
    )
  })

  test('案内役の説明を止めて続けられ、文字の速さは開き直しても残る', async ({ page }) => {
    await openFresh(page)
    await modePicker(page).getByRole('button', { name: '閉じる', exact: true }).click()
    await openGuide(page)
    await guide(page).getByRole('button', { name: '案内役の設定' }).click()
    const settings = page.getByRole('dialog', { name: '案内役の設定' })
    await settings.getByRole('radio', { name: 'ゆっくり' }).check()
    await page.keyboard.press('Escape')
    await expect(settings).toBeHidden()
    await expect(guide(page)).toBeVisible()

    // 操作のボタンは、図が見えて、説明が始まってから出る
    await guide(page).locator('[data-helper-shot]').first().scrollIntoViewIfNeeded()
    await guide(page).getByRole('button', { name: '次へ', exact: true }).click()
    await guide(page).getByRole('button', { name: '止める' }).click()
    await guide(page).getByRole('button', { name: '続ける' }).click()
    await expect(guide(page).getByRole('button', { name: '止める' })).toBeVisible()

    await guide(page).getByRole('button', { name: '閉じる', exact: true }).click()
    await openGuide(page)
    await guide(page).getByRole('button', { name: '案内役の設定' }).click()
    await expect(settings.getByRole('radio', { name: 'ゆっくり' })).toBeChecked()
  })

  test('図の説明が済むと、次の図の題名を出して促し、吹き出しを押すと進む', async ({ page }) => {
    await openFresh(page)
    await modePicker(page).getByRole('button', { name: '閉じる', exact: true }).click()
    await openGuide(page)
    await guide(page).locator('[data-helper-shot]').first().scrollIntoViewIfNeeded()
    const bubble = guide(page).getByRole('group', { name: 'イトハの説明' })
    const next = guide(page).getByRole('button', { name: '次へ', exact: true })
    await expect(bubble).not.toContainText('次は')
    for (let i = 0; i < 3; i++) await next.click()
    await bubble.click()
    await expect(bubble).toContainText('次は遊び方を変える')
    await expect(next).toHaveAccessibleDescription('次は遊び方を変える')
    await bubble.click()
    await expect(bubble).toContainText('遊び方は、あとからでも変えられますよ。')
    await expect(bubble).not.toContainText('次は')
  })

  test('「閉じる」で閉じても駒の選択が残る', async ({ page }) => {
    await openWithSelection(page)
    await openGuide(page)
    await guide(page).getByRole('button', { name: '閉じる' }).click()
    await expectSelectionKept(page)
  })

  test('ダイアログの外を押して閉じても駒の選択が残る', async ({ page }) => {
    await openWithSelection(page)
    await openGuide(page)
    await page.mouse.click(4, 4)
    await expectSelectionKept(page)
  })

  test('Esc で閉じても駒の選択が残る', async ({ page }) => {
    await openWithSelection(page)
    await openGuide(page)
    await expect(guide(page).getByRole('button', { name: '閉じる' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expectSelectionKept(page)
  })

  test('本文を押した後に Esc で閉じても駒の選択が残る', async ({ page }) => {
    await openWithSelection(page)
    await openGuide(page)
    await guide(page).getByRole('heading', { name: '駒を動かす', level: 3 }).click()
    await page.keyboard.press('Escape')
    await expectSelectionKept(page)
  })

  test('見出し「遊び方」を押した後に Esc で閉じても駒の選択が残る', async ({ page }) => {
    await openWithSelection(page)
    await openGuide(page)
    await guide(page).getByRole('heading', { name: '遊び方', exact: true }).click()
    await page.keyboard.press('Escape')
    await expectSelectionKept(page)
  })

  test('対局前でも開閉でき、閉じた後に対局を始められる', async ({ page }) => {
    await openFresh(page)
    await modePicker(page).getByRole('button', { name: '閉じる', exact: true }).click()
    await openGuide(page)
    await page.keyboard.press('Escape')
    await expect(guide(page)).toBeHidden()
    await expect(page.getByRole('dialog')).toHaveCount(0)

    await page.getByRole('button', { name: '対局を始める' }).click()
    await startGame(page)
    await cell(page, '７七').click()
    await expect(cell(page, '７七')).toHaveAttribute('data-state', 'selected')
  })

  test('開き直すと先頭から表示する', async ({ page }) => {
    await openFresh(page)
    await startGame(page)
    await openGuide(page)
    await guide(page).getByRole('link', { name: '千日手' }).click()
    await guide(page).getByRole('button', { name: '閉じる' }).click()
    await openGuide(page)
    await expect
      .poll(() =>
        guide(page)
          .locator('.guide__body')
          .evaluate((el) => el.scrollTop)
      )
      .toBe(0)
  })
})

test.describe('目次と画像', () => {
  test.beforeEach(async ({ page }) => {
    await openFresh(page)
    await startGame(page)
    await openGuide(page)
  })

  test('目次に全セクションがそろっている', async ({ page }) => {
    const toc = guide(page).getByRole('navigation', { name: '目次' })
    // 上の層だけ（戦法と場面は、その下の層に入れ子で並ぶ）
    await expect(toc.locator(':scope > ul > li > a')).toHaveText([
      ...SECTION_TITLES,
      '戦法',
      '人物',
      '利用規約',
      'サイトポリシー（個人情報の扱い）'
    ])
    await expect(guide(page).getByRole('heading', { level: 3 })).toHaveText([
      ...SECTION_TITLES,
      '戦法',
      '人物',
      '利用規約',
      'サイトポリシー（個人情報の扱い）'
    ])
  })

  test('目次を押すと、そのセクションへスクロールする', async ({ page }) => {
    const toc = guide(page).getByRole('navigation', { name: '目次' })
    const body = guide(page).locator('.guide__body')
    // 下へ順にたどった後、先頭へ戻る
    for (const title of [
      ...SECTION_TITLES.slice(1),
      '戦法',
      '人物',
      '利用規約',
      'サイトポリシー（個人情報の扱い）',
      SECTION_TITLES[0]
    ]) {
      await toc.getByRole('link', { name: title, exact: true }).click()
      const heading = body.getByRole('heading', { name: title, exact: true, level: 3 })
      await expect(heading).toBeInViewport()
      // 見出しが本文の上端に来る（末尾のセクションは、下端までスクロールしていればよい）
      await expect
        .poll(() =>
          heading.evaluate((el) => {
            const scroller = el.closest('.guide__body')!
            const offset = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top
            const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1
            return Math.abs(offset) <= 4 || (atBottom && offset >= 0)
          })
        )
        .toBe(true)
    }
  })

  test('すべての画像が読み込まれ、代替テキストがある', async ({ page }) => {
    // 図を 1 枚ずつ見えるまで動かすので、CI の WebKit では 30 秒前後かかる
    test.slow()
    // 人物の顔は飾りなので、代替テキストがない
    const images = guide(page).locator('img:not(.cpu-avatar, .guide__place img)')
    // 枚数は内容定義から数える（手順を足しても直さなくてよいように）
    const shotCount = GUIDE.sections
      .flatMap((section) => section.steps)
      .filter((step) => step.shot).length
    await expect(images).toHaveCount(shotCount)
    // 「人物」の道場の絵は、外側の枠に名前を付けている
    const place = page.getByRole('img', { name: 'こもれび町の道場。壁に名札が並んでいる' })
    await place.scrollIntoViewIfNeeded()
    await expect
      .poll(() => place.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0)
    for (const image of await images.all()) {
      await image.scrollIntoViewIfNeeded()
      await expect(image).toHaveAttribute('alt', /\S/)
      await expect
        .poll(() => image.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth), {
          message: (await image.getAttribute('src')) ?? ''
        })
        .toBeGreaterThan(0)
    }
  })
})

test.describe('戦法の章', () => {
  test('戦法を選ぶと、その戦法の場面の画像だけが出る', async ({ page }) => {
    const bougin = GUIDE_TACTICS.find((t) => t.id === 'bougin')!
    await openFresh(page)
    await startGame(page)
    await openGuide(page)
    const section = guide(page).locator('section', {
      has: page.getByRole('heading', { level: 3, name: '戦法', exact: true })
    })
    await expect(section.locator('img')).toHaveCount(0)

    await section.getByRole('button', { name: new RegExp(`^${bougin.title}`) }).click()
    const images = section.locator('img')
    await expect(images).toHaveCount(bougin.scenes.length)
    for (const [i, scene] of bougin.scenes.entries()) {
      await expect(images.nth(i)).toHaveAttribute('src', `/guide/images/${scene.id}.png`)
      await expect(images.nth(i)).toHaveAttribute('alt', scene.alt)
    }
    await expect(section.getByRole('heading', { level: 4 })).toHaveText(
      bougin.scenes.map((scene) => scene.title)
    )
  })
})

test.describe('戦法を選んだときの移動と、一覧へ戻る導線', () => {
  test('一覧で戦法を押すと最初の場面へ移り、見出しが貼り付き、「戦法一覧へ戻る」で一覧に戻る', async ({
    page
  }) => {
    const bougin = GUIDE_TACTICS.find((t) => t.id === 'bougin')!
    await openFresh(page)
    await startGame(page)
    await openGuide(page)
    const body = guide(page).locator('.guide__body')
    const toc = guide(page).getByRole('navigation', { name: '目次' })
    const section = guide(page).locator('section', {
      has: page.getByRole('heading', { level: 3, name: '戦法', exact: true })
    })
    const card = section.getByRole('button', { name: new RegExp(`^${bougin.title}`) })
    await card.click()

    // 最初の場面が見え、目次では棒銀と最初の場面が選ばれる
    // 冒頭の説明動画が見える（#70。最初の場面は動画のすぐ下で、画面が低いと押し出される）
    await expect(guide(page).getByLabel(`${bougin.title}の流れ`, { exact: true })).toBeInViewport()
    await expect(
      toc.getByRole('list', { name: '戦法の目次' }).getByRole('link', { name: bougin.title })
    ).toHaveAttribute('aria-current', 'true')
    await expect(
      toc.getByRole('link', { name: bougin.scenes[0].title, exact: true })
    ).toHaveAttribute('aria-current', 'location')

    // 最後の場面までスクロールしても、見出しと戻るボタンは見えている
    const last = body.getByRole('heading', {
      level: 4,
      name: bougin.scenes.at(-1)!.title,
      exact: true
    })
    await last.scrollIntoViewIfNeeded()
    const back = body.getByRole('button', { name: '戦法一覧へ戻る' })
    await expect(back).toBeInViewport()
    await expect(
      toc.getByRole('list', { name: '戦法の目次' }).getByRole('link', { name: bougin.title })
    ).toHaveAttribute('aria-current', 'true')

    // 一覧に戻る
    await back.click()
    await expect(card).toBeInViewport()
    await expect(toc.getByRole('link', { name: '戦法', exact: true })).toHaveAttribute(
      'aria-current',
      'location'
    )
  })
})

test.describe('目次の戦法のツリー', () => {
  test('目次で戦法を選ぶと場面が並び、場面を押すとそこへスクロールして目次で選ばれる', async ({
    page
  }) => {
    const bougin = GUIDE_TACTICS.find((t) => t.id === 'bougin')!
    const scene = bougin.scenes[4]
    await openFresh(page)
    await startGame(page)
    await openGuide(page)
    const toc = guide(page).getByRole('navigation', { name: '目次' })
    const tree = toc.getByRole('list', { name: '戦法の目次' })
    await expect(tree.getByRole('link')).toHaveText(GUIDE_TACTICS.map((t) => t.title))

    await tree.getByRole('link', { name: bougin.title }).click()
    await expect(tree.getByRole('link', { name: bougin.title })).toHaveAttribute(
      'aria-expanded',
      'true'
    )
    const scenes = toc.getByRole('list', { name: `${bougin.title}の場面` })
    await expect(scenes.getByRole('link')).toHaveText(bougin.scenes.map((s) => s.title))

    const link = scenes.getByRole('link', { name: scene.title, exact: true })
    await link.click()
    const heading = guide(page)
      .locator('.guide__body')
      .getByRole('heading', { level: 4, name: scene.title, exact: true })
    await expect(heading).toBeInViewport()
    await expect(link).toHaveAttribute('aria-current', 'location')
  })
})

test.describe('操作動画', () => {
  const VIDEOS = [
    { id: 'start-and-move', title: '対局の始め方と駒の動かし方' },
    { id: 'drop-piece', title: '持ち駒の打ち方' },
    { id: 'promotion-choice', title: '成るかどうかの選び方' }
  ]

  test.beforeEach(async ({ page }) => {
    await openFresh(page)
    await startGame(page)
    await openGuide(page)
  })

  test('動画が 3 つあり、名前・動画ファイル・サムネイルが決まっている', async ({ page }) => {
    const videos = guide(page).locator('video')
    await expect(videos).toHaveCount(VIDEOS.length)
    for (const [index, { id, title }] of VIDEOS.entries()) {
      const video = videos.nth(index)
      await expect(video).toHaveAccessibleName(title)
      await expect(video).toHaveAttribute('src', `/guide/videos/${id}.mp4`)
      await expect(video).toHaveAttribute('poster', /^\/guide\/images\/[\w-]+\.png$/)
    }
  })

  test('映像は上に寄せ、下に操作バーのための帯を空ける（一時停止中の操作バーが焼き込んだ字幕にかからない）', async ({
    page
  }) => {
    const videos = guide(page).locator('video')
    for (let index = 0; index < VIDEOS.length; index++) {
      const video = videos.nth(index)
      await video.scrollIntoViewIfNeeded()
      const layout = await video.evaluate((el: HTMLVideoElement) => {
        const style = getComputedStyle(el)
        const border = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)
        const sides = parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth)
        const box = el.getBoundingClientRect()
        // 映像（1280×800）を要素の幅いっぱいに描いたときの高さ
        const frame = ((box.width - sides) * 800) / 1280
        return {
          band: box.height - border - frame,
          objectPosition: style.objectPosition,
          objectFit: style.objectFit
        }
      })
      expect(layout.objectFit).toBe('contain')
      expect(layout.objectPosition).toMatch(/^50% 0(%|px)$/)
      expect(layout.band).toBeGreaterThanOrEqual(56)
    }
  })

  for (const { id, title } of VIDEOS) {
    test(`動画「${title}」が読み込め、長さが 3〜40 秒`, async ({ page }) => {
      const video = guide(page).locator(`video[src="/guide/videos/${id}.mp4"]`)
      await video.scrollIntoViewIfNeeded()
      // preload="none" の動画は、WebKit では load() を呼ぶまで読み込まれない。
      // load() を呼んでから loadedmetadata を待つ（すでに読み込み済みなら readyState で判断する）
      const duration = await video.evaluate(
        (el: HTMLVideoElement) =>
          new Promise<number>((resolve, reject) => {
            const timer = setTimeout(
              () => reject(new Error('メタデータを読み込めませんでした')),
              20000
            )
            const done = () => {
              clearTimeout(timer)
              resolve(el.duration)
            }
            el.addEventListener('loadedmetadata', done, { once: true })
            el.addEventListener(
              'error',
              () => {
                clearTimeout(timer)
                reject(new Error(`動画を読み込めませんでした（code ${el.error?.code}）`))
              },
              { once: true }
            )
            el.load()
          })
      )
      expect(await video.evaluate((el: HTMLVideoElement) => el.readyState)).toBeGreaterThanOrEqual(
        1
      )
      expect(duration).toBeGreaterThanOrEqual(3)
      expect(duration).toBeLessThanOrEqual(40)
    })
  }

  for (const { id, title } of VIDEOS) {
    test(`動画「${title}」の字幕が読み込め、最初の字幕の文が空でない`, async ({ page }) => {
      const video = guide(page).locator(`video[src="/guide/videos/${id}.mp4"]`)
      await video.scrollIntoViewIfNeeded()
      const firstCueText = await video.evaluate(
        (el: HTMLVideoElement) =>
          new Promise<string>((resolve, reject) => {
            const track = Array.from(el.textTracks).find((t) => t.kind === 'subtitles')
            if (!track) {
              reject(new Error('字幕のトラックがありません'))
              return
            }
            const timer = setTimeout(() => reject(new Error('字幕を読み込めませんでした')), 20000)
            const check = () => {
              if (track.cues && track.cues.length > 0) {
                clearTimeout(timer)
                resolve((track.cues[0] as VTTCue).text)
                return true
              }
              return false
            }
            // mode が disabled のままだと、読み込まないブラウザがある
            track.mode = 'hidden'
            if (check()) return
            const element = el.querySelector('track[kind="subtitles"]')
            element?.addEventListener('load', check)
            const poll = setInterval(() => {
              if (check()) clearInterval(poll)
            }, 200)
            el.load()
          })
      )
      expect(firstCueText.trim()).not.toBe('')
    })

    test(`動画「${title}」のチャプターの一覧のボタンの数が、chapters.vtt のキューの数と同じ`, async ({
      page
    }) => {
      const response = await page.request.get(`/guide/videos/${id}.chapters.vtt`)
      expect(response.ok()).toBe(true)
      const cueCount = (await response.text()).split('\n').filter((l) => l.includes('-->')).length
      expect(cueCount).toBeGreaterThan(0)
      const buttons = guide(page)
        .getByRole('list', { name: `${title}のチャプター` })
        .getByRole('button')
      await expect(buttons).toHaveCount(cueCount)
    })

    test(`動画「${title}」の MP4 に AAC の音声が入っている`, async ({ page }) => {
      const response = await page.request.get(`/guide/videos/${id}.mp4`)
      expect(response.ok()).toBe(true)
      // AAC の音声トラックは、MP4 の中に「mp4a」の目印を持つ
      const body = await response.body()
      expect(body.includes(Buffer.from('mp4a'))).toBe(true)
    })
  }

  test('「遊び方」の末尾に、音声のクレジット「音声: VOICEVOX:冥鳴ひまり」が見える', async ({
    page
  }) => {
    const credit = guide(page).getByText('音声: VOICEVOX:冥鳴ひまり')
    await credit.scrollIntoViewIfNeeded()
    await expect(credit).toBeVisible()
  })

  test('2 つ目のチャプター「駒を動かす」を押すと、その開始位置へ移る', async ({ page }) => {
    const chapter = timeline['start-and-move'].chapters[1]
    // 押すと動画を丸ごと読み込み、src が blob: に変わるので、名前で探す
    const video = guide(page).locator('video[aria-label="対局の始め方と駒の動かし方"]')
    await video.scrollIntoViewIfNeeded()
    await guide(page)
      .getByRole('list', { name: '対局の始め方と駒の動かし方のチャプター' })
      .getByRole('button', { name: new RegExp(chapter.title) })
      .click()
    await expect
      .poll(async () => video.evaluate((el: HTMLVideoElement) => el.currentTime))
      .toBeGreaterThanOrEqual(chapter.startSeconds - 0.5)
    const current = await video.evaluate((el: HTMLVideoElement) => el.currentTime)
    expect(current).toBeLessThanOrEqual(chapter.startSeconds + 0.5)
  })

  test('チャプター「駒を動かす」を押すと、開始 + 0.01 秒付近に移る', async ({ page }) => {
    const chapter = timeline['start-and-move'].chapters[1]
    // 押すと動画を丸ごと読み込み、src が blob: に変わるので、名前で探す
    const video = guide(page).locator('video[aria-label="対局の始め方と駒の動かし方"]')
    await video.scrollIntoViewIfNeeded()
    await guide(page)
      .getByRole('list', { name: '対局の始め方と駒の動かし方のチャプター' })
      .getByRole('button', { name: new RegExp(chapter.title) })
      .click()
    await expect
      .poll(async () => video.evaluate((el: HTMLVideoElement) => el.currentTime))
      .toBeGreaterThanOrEqual(chapter.startSeconds + 0.01 - 0.05)
    const current = await video.evaluate((el: HTMLVideoElement) => el.currentTime)
    expect(current).toBeLessThanOrEqual(chapter.startSeconds + 0.5)
    // 字幕は動画に焼き込むので、動画の下に字幕の帯は出さない
    await expect(guide(page).locator('.guide__caption')).toHaveCount(0)
  })
})

/** シナリオごとに、再現されているはずの画面を確かめる */
const SCENARIO_CHECKS: Record<ScenarioName, (page: Page) => Promise<void>> = {
  start: async (page) => {
    await expect(modePicker(page)).toBeVisible()
  },
  playing: async (page) => {
    expect(await kifu(page)).toEqual(['▲７六歩', '△３四歩'])
  },
  'select-piece': async (page) => {
    await expect(cell(page, '８八')).toHaveAttribute('data-state', 'selected')
  },
  'drop-ready': async (page) => {
    await expect(hand(page, 'sente', '角')).toHaveAttribute('aria-pressed', 'false')
    await expect(hand(page, 'sente', '角')).toBeEnabled()
  },
  drop: async (page) => {
    await expect(hand(page, 'sente', '角')).toHaveAttribute('aria-pressed', 'true')
  },
  check: async (page) => {
    await expect(page.getByText('王手されています')).toBeVisible()
    await expect(cell(page, '５九')).toHaveAttribute('data-state', 'check')
  },
  promotion: async (page) => {
    await expect(page.getByRole('dialog', { name: '成りますか？' })).toBeVisible()
  },
  'forced-promotion': async (page) => {
    await expect(cell(page, '２一')).toHaveAccessibleName('２一 先手のと')
    await expect(page.getByText('自動で成りました')).toBeVisible()
  },
  checkmate: async (page) => {
    await expect(page.getByRole('dialog', { name: '先手の勝ち' })).toContainText(
      '後手の玉が詰みました'
    )
  },
  'resign-confirm': async (page) => {
    await page.getByRole('button', { name: '投了', exact: true }).click()
    await expect(page.getByRole('dialog', { name: '先手が投了しますか？' })).toBeVisible()
  },
  repetition: async (page) => {
    await expect(page.getByRole('dialog', { name: '引き分け' })).toContainText('千日手')
  },
  history: async (page) => {
    // 対局中なので対局履歴は閉じている。ガイドの撮影と同じく、開いてから確かめる（リデザイン #99）
    await page.getByRole('button', { name: '対局履歴を開く' }).click()
    await expect(page.getByRole('heading', { name: 'これまでの12局' })).toBeVisible()
  },
  handicap: async (page) => {
    await expect(page.getByText('上手の番です')).toBeVisible()
    await expect(cell(page, '８二')).toHaveAccessibleName('８二')
  },
  'start-settings': async (page) => {
    const dialog = await pickMode(page, '対人戦')
    await expect(dialog.getByLabel('先手の名前')).toHaveValue('山田')
    await expect(dialog.getByLabel('持ち時間')).toHaveValue('600')
  },
  'cpu-settings': async (page) => {
    const dialog = await pickMode(page, 'ストーリー')
    await expect(dialog.getByTestId('cpu-profile')).toContainText('レベル 4・棒銀・平手')
  },
  'cpu-free': async (page) => {
    const dialog = await pickMode(page, '対 CPU 戦')
    await expect(dialog.getByTestId('cpu-profile')).toContainText('レベル 4・棒銀')
  },
  'cpu-game': async (page) => {
    await expect(page.getByText('ギンタ（レベル 4）')).toBeVisible()
    await expect(page.getByText('後手の番です')).toBeVisible()
  },
  timed: async (page) => {
    const sente = page.locator('.player-band--sente .player-plate')
    await expect(sente).toContainText('山田')
    await expect(sente).toContainText('秒読み')
  },
  timeout: async (page) => {
    await expect(page.getByRole('dialog', { name: '後手（佐藤）の勝ち' })).toContainText(
      '先手（山田）の持ち時間が切れました。'
    )
  }
}

function collectErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  return errors
}

test.describe('撮影用シナリオ', () => {
  for (const [name, check] of Object.entries(SCENARIO_CHECKS)) {
    test(`?scenario=${name} がエラーなく開く`, async ({ page }) => {
      const errors = collectErrors(page)
      await page.goto(`/?scenario=${name}`)
      await expect(page.locator('.board').getByRole('button')).toHaveCount(81)
      await check(page)
      expect(errors).toEqual([])
    })
  }

  test('?scenario=tactic:bougin:7 で棒銀の 7 手目までの局面になる', async ({ page }) => {
    const errors = collectErrors(page)
    await page.goto('/?scenario=tactic:bougin:7')
    await expect(page.locator('.board').getByRole('button')).toHaveCount(81)
    await expect(cell(page, '２七')).toHaveAccessibleName('２七 先手の銀')
    await expect(cell(page, '３九')).toHaveAccessibleName('３九')
    expect(await kifu(page)).toHaveLength(7)
    expect(errors).toEqual([])
  })

  for (const name of [
    'unknown',
    '',
    'toString',
    '__proto__',
    // 棒銀の指し手の列を超える手数
    `tactic:bougin:${TACTIC_MOVES.bougin.length + 1}`,
    'tactic:bougin:-1'
  ]) {
    test(`不明なシナリオ名「${name}」では通常の画面になる`, async ({ page }) => {
      const errors = collectErrors(page)
      await page.goto(`/?scenario=${name}`)
      await expect(modePicker(page)).toBeVisible()
      await expect(page.getByText('まだ対局の記録がありません')).toBeVisible()
      await expect(cell(page, '７七')).toHaveAccessibleName('７七 先手の歩')
      expect(errors).toEqual([])
    })
  }
})

test.describe('人物の紹介', () => {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 664 },
    { width: 750, height: 342 }
  ]) {
    test(`${viewport.width}×${viewport.height}: 選ぶと紹介へ移り、一覧へ戻れる`, async ({
      page
    }) => {
      await openFresh(page)
      await startGame(page)
      await openGuide(page)
      await page.setViewportSize(viewport)
      const toc = guide(page).getByRole('navigation', { name: '目次' })
      await toc.getByRole('link', { name: '人物', exact: true }).click()
      const list = guide(page).getByRole('list', { name: '人物の一覧' })
      // はじめは 1 人目だけが開いている
      await expect(list.getByRole('button')).toHaveCount(1)
      const card = list.getByRole('button', { name: /フウタ/ })
      await card.click()
      const profile = guide(page).getByRole('group', { name: 'フウタの紹介' })
      await expect(profile.getByRole('heading', { name: 'フウタ' })).toBeInViewport()
      await expect(profile).toContainText('育ての親と子：？？？')
      await profile.getByRole('button', { name: '人物一覧へ戻る' }).click()
      await expect(card).toBeFocused()
      await expect(card).toBeInViewport()
      const body = guide(page).locator('.guide__body')
      expect(await body.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
    })
  }
})
