/**
 * ルールと反則を、実際の画面操作で確認する E2E テスト。
 * 局面はすべて初期局面からクリックで指して作る。
 * 手順は「７七-７六」（移動）、末尾の「+」は成る、「=」は成らない、「*角５五」は駒打ち。
 */
import { expect, test, type Page } from '@playwright/test'
import {
  cell,
  cellState,
  drop,
  hand,
  hintedSquares,
  kifu,
  move,
  openFresh,
  startGame
} from './helpers'

/** 初期局面から手順を順に指す */
async function play(page: Page, moves: string): Promise<void> {
  const history = page.getByRole('list', { name: '棋譜' }).getByRole('listitem')
  for (const [i, m] of moves.trim().split(/\s+/).entries()) {
    if (m.startsWith('*')) {
      await drop(page, i % 2 === 0 ? 'sente' : 'gote', m[1], m.slice(2))
    } else {
      const suffix = m.slice(5)
      await move(page, m.slice(0, 2), m.slice(3, 5), suffix === '' ? undefined : suffix === '+')
    }
    // 指せなかった手があれば、その場で失敗させる
    await expect(history, `${i + 1}番目の手 ${m}`).toHaveCount(i + 1)
  }
}

/** 「６八 ７七」のような空白区切りのマス名を、hintedSquares と比べられる形にする */
function squares(names: string): string[] {
  return names.split(/\s+/).filter(Boolean).sort()
}

/** 駒が置かれていないマスの一覧 */
async function emptySquares(page: Page): Promise<string[]> {
  const names = await page
    .locator('.board-cell')
    .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') ?? ''))
  return names.filter((name) => !name.includes(' ')).sort()
}

/** 指定した側の盤上の駒をすべて順に選び、動かせる駒とその移動先を集める */
async function movablePieces(
  page: Page,
  owner: '先手' | '後手'
): Promise<Record<string, string[]>> {
  const labels = await page
    .locator('.board-cell')
    .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') ?? ''))
  const result: Record<string, string[]> = {}
  for (const label of labels) {
    const [square, piece] = label.split(' ')
    if (!piece?.startsWith(owner)) continue
    await cell(page, square).click()
    const targets = await hintedSquares(page)
    if (targets.length > 0) result[square] = targets
  }
  await page.keyboard.press('Escape')
  return result
}

/** 角を交換して、互いに角を持つ（次は先手番） */
const BISHOP_EXCHANGE = '７七-７六 ３三-３四 ８八-２二+ ３一-２二'

/** △９五角打 で先手の王に王手がかかる（次は先手番） */
const BISHOP_CHECK = `${BISHOP_EXCHANGE} ３九-４八 *角９五`

/**
 * 後手の玉を１一に追い込み、１三の成香で１二を支える（次は先手番）。
 * １二は空きで、ここに打つと王手になり、後手は王で取れず逃げ場もない。
 * 先手の持ち駒は歩・香・角。
 */
const CORNERED_KING =
  '７七-７六 ３三-３四 １七-１六 １三-１四 １六-１五 １四-１五 １九-１五 ２二-８八+ ７九-８八 ５一-４二 ' +
  '９七-９六 ４二-３二 ９六-９五 ３二-２二 ８八-７七 １一-１二 ７七-８八 ２二-１一 ８八-７七 ３一-２二 ' +
  '７七-８八 １二-１三 １五-１三+ ８三-８四'

test.beforeEach(async ({ page }) => {
  await openFresh(page)
  await startGame(page)
})

test.describe('駒打ち', () => {
  test('持ち駒を選ぶと打てるマス（すべての空きマス）が示され、そこに打てる', async ({ page }) => {
    await play(page, BISHOP_EXCHANGE)
    const empty = await emptySquares(page)

    await hand(page, 'sente', '角').click()
    await expect(hand(page, 'sente', '角')).toHaveAttribute('aria-pressed', 'true')
    expect(await hintedSquares(page)).toEqual(empty)

    await cell(page, '５五').click()
    await expect(cell(page, '５五')).toHaveAccessibleName('５五 先手の角')
    // 持ち駒の枠は固定なので消えず、0 枚になって押せなくなる（#109）
    await expect(hand(page, 'sente', '角')).toHaveAccessibleName('角 0枚')
    await expect(hand(page, 'sente', '角')).toBeDisabled()
    expect((await kifu(page)).at(-1)).toBe('▲５五角打')
  })

  test('駒のあるマスには打てない', async ({ page }) => {
    await play(page, BISHOP_EXCHANGE)

    for (const [square, label] of [
      ['２七', '２七 先手の歩'],
      ['２二', '２二 後手の銀']
    ]) {
      await hand(page, 'sente', '角').click()
      expect(await hintedSquares(page)).not.toContain(square)
      await cell(page, square).click()
      await expect(cell(page, square)).toHaveAccessibleName(label)
      await expect(hand(page, 'sente', '角')).toBeVisible()
      expect(await kifu(page)).toHaveLength(4)
      await page.keyboard.press('Escape')
    }
  })
})

test.describe('二歩', () => {
  test('自分の歩がある筋は、すべてのマスが打ち先の候補にならない', async ({ page }) => {
    // 飛車先を交換して歩を持つ。先手の歩がないのは２筋だけになる
    await play(
      page,
      '２七-２六 ８三-８四 ２六-２五 ８四-８五 ２五-２四 ２三-２四 ２八-２四 *歩２三 ２四-２八 ４一-３二'
    )

    await hand(page, 'sente', '歩').click()
    expect(await hintedSquares(page)).toEqual(squares('２四 ２五 ２六 ２七'))

    // 歩のある筋の空きマスを押しても打てない
    await cell(page, '５五').click()
    await expect(cell(page, '５五')).toHaveAccessibleName('５五')
    await expect(hand(page, 'sente', '歩')).toBeVisible()
    expect(await kifu(page)).toHaveLength(10)
  })
})

test.describe('行き所のない駒になる段', () => {
  test('歩と香は一段目に打てない', async ({ page }) => {
    await play(page, `${CORNERED_KING} *角１二 ８四-８五 １二-２一+ １一-２一`)

    // １一・１二が空き、１筋に先手の歩はない
    await hand(page, 'sente', '歩').click()
    expect(await hintedSquares(page)).toEqual(squares('１二 １四 １五 １六 １七 １八 １九'))

    await hand(page, 'sente', '香').click()
    const lance = await hintedSquares(page)
    const empty = await emptySquares(page)
    expect(empty).toEqual(expect.arrayContaining(['１一', '３一', '５一']))
    expect(lance).toEqual(empty.filter((square) => !square.endsWith('一')))
  })

  test('桂は一段目と二段目に打てない', async ({ page }) => {
    await play(page, `${CORNERED_KING} *角１二 ８四-８五 １二-２一+ １一-２一`)

    const empty = await emptySquares(page)
    expect(empty).toEqual(expect.arrayContaining(['１一', '１二', '３一', '３二']))

    await hand(page, 'sente', '桂').click()
    expect(await hintedSquares(page)).toEqual(
      empty.filter((square) => !square.endsWith('一') && !square.endsWith('二'))
    )
  })
})

test.describe('打ち歩詰め', () => {
  test('歩を打って詰ませるマスは、打ち先の候補にならない', async ({ page }) => {
    await play(page, CORNERED_KING)
    await expect(cell(page, '１二')).toHaveAccessibleName('１二')

    await hand(page, 'sente', '歩').click()
    expect(await hintedSquares(page)).toEqual(squares('１四 １五 １六 １七 １八 １九'))
    await cell(page, '１二').click()
    await expect(cell(page, '１二')).toHaveAccessibleName('１二')
    await expect(hand(page, 'sente', '歩')).toBeVisible()
    expect(await kifu(page)).toHaveLength(24)
  })

  test('同じマスでも、歩でなければ打って詰ませられる', async ({ page }) => {
    await play(page, CORNERED_KING)

    await hand(page, 'sente', '香').click()
    expect(await hintedSquares(page)).toContain('１二')
    await cell(page, '１二').click()

    const dialog = page.getByRole('dialog', { name: '先手の勝ち' })
    await expect(dialog).toContainText('後手の玉が詰みました。')
  })
})

test.describe('王手されているとき', () => {
  test('持ち駒は王手を防げるマスにだけ打てる', async ({ page }) => {
    await play(page, BISHOP_CHECK)
    await expect(page.getByText('王手されています')).toBeVisible()

    await hand(page, 'sente', '角').click()
    expect(await hintedSquares(page)).toEqual(squares('６八 ７七 ８六'))

    await cell(page, '５五').click()
    await expect(cell(page, '５五')).toHaveAccessibleName('５五')
    expect(await kifu(page)).toHaveLength(6)
  })

  test('王手を解除しない手は、どの駒の移動先にも出ない', async ({ page }) => {
    await play(page, BISHOP_CHECK)

    // 王が逃げる手と、８六・７七・６八に合駒する手だけが残る
    expect(await movablePieces(page, '先手')).toEqual({
      '５九': ['５八'],
      '６九': ['６八'],
      '７九': ['６八'],
      '８七': ['８六'],
      '８九': ['７七']
    })

    // 候補でない手を指そうとしても指せない
    await cell(page, '２七').click()
    await cell(page, '２六').click()
    await expect(cell(page, '２七')).toHaveAccessibleName('２七 先手の歩')
    expect(await kifu(page)).toHaveLength(6)
  })
})

test.describe('ピン（王との間にいる駒）', () => {
  test('王手になる方向へは動かせず、利きの線上にだけ動かせる', async ({ page }) => {
    await play(page, `${BISHOP_CHECK} *角７七 １三-１四`)

    await cell(page, '７七').click()
    expect(await hintedSquares(page)).toEqual(squares('６八 ８六 ９五'))
    expect(await cellState(page, '９五')).toBe('capture')

    // 利きの線から外れる８八へは動かせない
    await cell(page, '８八').click()
    await expect(cell(page, '７七')).toHaveAccessibleName('７七 先手の角')
    expect(await kifu(page)).toHaveLength(8)
  })

  test('利きの線上に動けない駒は、まったく動かせない', async ({ page }) => {
    await play(page, `${BISHOP_EXCHANGE} ３九-４八 *角９五 ８九-７七 １三-１四`)

    await cell(page, '７七').click()
    expect(await cellState(page, '７七')).toBe('selected')
    expect(await hintedSquares(page)).toEqual([])
  })
})

test.describe('手番でない側の操作', () => {
  test('後手番では、先手の駒と持ち駒を操作できない', async ({ page }) => {
    await play(page, `${BISHOP_EXCHANGE} ９七-９六`)

    await expect(hand(page, 'sente', '角')).toBeDisabled()
    await expect(hand(page, 'gote', '角')).toBeEnabled()

    await cell(page, '２七').click()
    expect(await cellState(page, '２七')).toBe('piece')
    expect(await hintedSquares(page)).toEqual([])
    await cell(page, '２六').click()
    await expect(cell(page, '２七')).toHaveAccessibleName('２七 先手の歩')
    expect(await kifu(page)).toHaveLength(5)
  })

  test('先手番では、後手の駒と持ち駒を操作できない', async ({ page }) => {
    await play(page, BISHOP_EXCHANGE)

    await expect(hand(page, 'gote', '角')).toBeDisabled()
    await cell(page, '８三').click()
    expect(await cellState(page, '８三')).toBe('piece')
    expect(await hintedSquares(page)).toEqual([])
  })
})

test.describe('千日手', () => {
  test('同じ局面が4回現れたら引き分けになる（12手目まで終局しない）', async ({ page }) => {
    const cycle = '２八-４八 ８二-６二 ４八-２八 ６二-８二'
    const result = page.getByRole('dialog', { name: '引き分け' })

    await play(page, `${cycle} ${cycle} ２八-４八 ８二-６二 ４八-２八`)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByText('後手の番です')).toBeVisible()

    await move(page, '６二', '８二')
    await expect(result).toContainText('同じ局面が4回現れたため、千日手で引き分けになりました。')
    await expect(result).toContainText('12手')
    await expect(page.getByText('千日手で引き分けになりました', { exact: true })).toBeVisible()
    await result.getByRole('button', { name: '盤面を見る' }).click()
    await expect(page.getByRole('region', { name: '対局履歴' })).toContainText('引き分け（千日手）')
  })

  test('連続王手の千日手は、王手をかけ続けた側の反則負けになる', async ({ page }) => {
    // ▲３三角成の王手の局面から、△６二王 ▲４四馬 △５一王 ▲３三馬 を 3 回繰り返す。
    // 同じ局面は 3・7・11・15 手目に現れ、その間の先手の手はすべて王手
    const setup = '７七-７六 ５三-５四 ８八-３三+'
    const cycle = '５一-６二 ３三-４四 ６二-５一 ４四-３三'

    await play(page, `${setup} ${cycle} ${cycle} ５一-６二 ３三-４四 ６二-５一`)
    await expect(page.getByRole('dialog')).toHaveCount(0)

    await move(page, '４四', '３三')
    const result = page.getByRole('dialog', { name: '後手の勝ち' })
    await expect(result).toContainText('先手が連続王手の千日手を指したため、反則負けになりました。')
    await expect(result).toContainText('15手')
    await result.getByRole('button', { name: '盤面を見る' }).click()
    await expect(page.getByRole('region', { name: '対局履歴' })).toContainText(
      '後手の勝ち（連続王手の千日手）'
    )
  })
})

test.describe('成り', () => {
  const promotionDialog = (page: Page) => page.getByRole('dialog', { name: '成りますか？' })

  /** ３三に打った角（成っていない角が敵陣の中にある状態。次は先手番） */
  const BISHOP_IN_ZONE = `${BISHOP_EXCHANGE} ９七-９六 ５一-６二 *角３三 ９三-９四`

  test('敵陣に出入りしない移動では、成りの確認が出ない', async ({ page }) => {
    await move(page, '７七', '７六')
    await expect(promotionDialog(page)).toHaveCount(0)
    expect(await kifu(page)).toEqual(['▲７六歩'])
  })

  test('敵陣に打っただけでは、成りの確認が出ない', async ({ page }) => {
    await play(page, BISHOP_IN_ZONE)
    await expect(cell(page, '３三')).toHaveAccessibleName('３三 先手の角')
    await expect(promotionDialog(page)).toHaveCount(0)
  })

  test('敵陣から出る移動では成りの確認が出て、「成る」を選ぶと馬になる', async ({ page }) => {
    await play(page, BISHOP_IN_ZONE)

    await move(page, '３三', '２四')
    await expect(promotionDialog(page)).toBeVisible()
    await promotionDialog(page).getByRole('button', { name: '成る', exact: true }).click()
    await expect(cell(page, '２四')).toHaveAccessibleName('２四 先手の馬')
    expect((await kifu(page)).at(-1)).toBe('▲２四角成')
  })

  test('敵陣から出る移動で「成らない」を選ぶと角のまま', async ({ page }) => {
    await play(page, BISHOP_IN_ZONE)

    await move(page, '３三', '２四', false)
    await expect(cell(page, '２四')).toHaveAccessibleName('２四 先手の角')
    expect((await kifu(page)).at(-1)).toBe('▲２四角不成')
  })

  test('敵陣から出るときの確認の文言は、移動先に「敵陣に入る」と書かない', async ({ page }) => {
    await play(page, BISHOP_IN_ZONE)

    await move(page, '３三', '２四')
    await expect(promotionDialog(page)).toBeVisible()
    // ２四は敵陣ではない
    await expect(promotionDialog(page)).not.toContainText('敵陣（２四）に入ります')
  })
})
