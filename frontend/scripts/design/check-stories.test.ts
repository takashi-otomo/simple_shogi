import { describe, expect, it } from 'vitest'
import type { CpuLevel } from '../../src/domain/cpu/levels'
import {
  checkApp,
  checkRoster,
  checkStory,
  emptyLevels,
  parseMember,
  parseRelations,
  type Story
} from './check-stories'

const sheet = (id: string, name: string, kana: string, level: number, links: string) =>
  parseMember(
    id,
    `# ${name}（\`${id}\`）

## 1. 基本

| 項目 | 内容 |
|---|---|
| 名前・読み | ${name}（${kana}） |
| 性別・年齢 | 女性、20 歳 |

## 2. 将棋

| 項目 | 内容 |
|---|---|
| レベル | ${level} |

## 4. つながり

${links}

## 5. 口上
`
  )

const text = (value: string, size: number, weight = 700) =>
  `<text x="1" y="1" font-size="${size}" font-weight="${weight}">${value}</text>`
const person = (name: string, level: number) =>
  text(name, 21) + text('大学', 14, 500) + text(`20 歳・レベル ${level}`, 14, 500)

const story = (over: Partial<Story> = {}): Story => ({
  members: [
    sheet('ao', '青木 あお', 'あおき あお', 1, '- 赤井 べに: 毎週指す'),
    sheet('beni', '赤井 べに', 'あかい べに', 2, '- 青木 あお（レベル 1）: 毎週指す')
  ],
  doc: `| 1 | [青木 あお（あおき あお）](x/ao.md) | 大学 |
| 2 | [赤井 べに（あかい べに）](x/beni.md) | 大学 |

### 関係の一覧

| 線の名前 | 人物 | どんな関係か |
|---|---|---|
| 将棋仲間 | あお・べに | 毎週指す |
`,
  diagram: person('あお', 1) + person('べに', 2) + text('将棋仲間', 17),
  ...over
})

describe('checkStory', () => {
  it('そろっていれば、直す所はない', () => {
    expect(checkStory(story())).toEqual([])
  })

  it('一覧とシートのレベル・名前の違いを見つける', () => {
    const doc = story().doc.replace(
      '| 1 | [青木 あお（あおき あお）]',
      '| 3 | [青木 あお（あおき あを）]'
    )
    expect(checkStory(story({ doc })).join()).toMatch(
      /ao: 一覧のレベルが違う.*ao: 一覧の名前と読みが違う/
    )
  })

  it('一覧にいるのに、シートを読めなかった人物を見つける', () => {
    const doc = story().doc.replace(
      '\n\n###',
      '\n| 3 | [白井 き（しらい き）](x/ki.md) | 大学 |\n\n###'
    )
    expect(checkStory(story({ doc }))).toEqual([
      'ki: 一覧にいるのに、シートがないか、「性別」の欄がない'
    ])
  })

  it('片側のシートにしかない関係を見つける', () => {
    const [ao, beni] = story().members
    const members = [{ ...ao, links: '' }, beni]
    expect(checkStory(story({ members }))).toEqual([
      'ao: 「将棋仲間」の相手（べに）が「つながり」にない'
    ])
  })

  it('一覧にない関係を見つける', () => {
    const doc = story().doc.replace('| 将棋仲間 | あお・べに | 毎週指す |\n', '')
    expect(checkStory(story({ doc, diagram: person('あお', 1) + person('べに', 2) }))).toContain(
      'ao: 「つながり」のべにが、関係の一覧にない'
    )
  })

  it('意味の分からない線の名前を見つける', () => {
    const swap = (value: string) => value.replace('将棋仲間', '夜の丼と朝の新聞')
    const { doc, diagram } = story()
    expect(checkStory(story({ doc: swap(doc), diagram: swap(diagram) }))).toEqual([
      '関係: 「夜の丼と朝の新聞」に、関係の種類が分かる言葉がない'
    ])
  })

  it('長すぎる線の名前を見つける', () => {
    const swap = (value: string) => value.replace('将棋仲間', '毎週日曜日に縁側で指す将棋仲間')
    const { doc, diagram } = story()
    expect(checkStory(story({ doc: swap(doc), diagram: swap(diagram) })).join()).toContain('長い')
  })

  it('相関図の、線の名前・年齢・レベル・人物の違いを見つける', () => {
    const errors = checkStory(
      story({ diagram: person('あお', 1).replace('20 歳', '21 歳') + text('旧友', 17) })
    )
    expect(errors).toEqual([
      'ao: 相関図の年齢が違う（シート 20）',
      'beni: 相関図にいない',
      '相関図: 「将棋仲間」の線がない',
      '相関図: 「旧友」が、関係の一覧にない'
    ])
  })

  it('文の中の「名前（レベル N）」の違いを見つける', () => {
    const [ao, beni] = story().members
    const members = [ao, { ...beni, text: beni.text.replace('レベル 1）', 'レベル 9）') }]
    expect(checkStory(story({ members }))).toEqual([
      'beni: あおのレベルが 9 と書いてある（正しくは 1）'
    ])
  })
})

describe('parseMember', () => {
  it('名前の欄に原語のつづりがあれば、読みの欄から取る', () => {
    const { fullName } = parseMember(
      'lin',
      '# リン・グエン（`lin`）\n| 名前 | リン・グエン（Linh） |\n| 読み | りん ぐえん |\n'
    )
    expect(fullName).toBe('リン・グエン（りん ぐえん）')
  })

  it('「○○が名前、△△が名字」と書いてあれば、名前が先の人として読む', () => {
    const { name, surname, fullName } = parseMember(
      'anu',
      '# アヌ・コルホネン（`anu`）\n| 名前・読み | アヌ・コルホネン（あぬ こるほねん）。アヌが名前、コルホネンが名字 |\n'
    )
    expect([name, surname, fullName]).toEqual([
      'アヌ',
      'コルホネン',
      'アヌ・コルホネン（あぬ こるほねん）'
    ])
  })
})

describe('parseRelations', () => {
  it('「→」は左の人物と右の全員、「・」は全員どうしを結ぶ', () => {
    const table = (people: string) =>
      `### 関係の一覧\n\n| 線の名前 | 人物 | どんな関係か |\n|---|---|---|\n| 仲間 | ${people} | x |\n`
    expect(parseRelations(table('A → B・C'))[0].pairs).toEqual([
      ['A', 'B'],
      ['A', 'C']
    ])
    expect(parseRelations(table('A・B・C'))[0].pairs).toHaveLength(3)
  })
})

describe('checkRoster', () => {
  const members = story().members
  const roster = '| Lv | S |\n|---|---|\n| 1 | あお、**木村 みどり** |\n| 2 | べに |\n'
  const counts = [2, 1]

  it('そろっていれば、直す所はない', () => {
    expect(checkRoster(members, roster, 'S', counts)).toEqual([])
  })

  it('人数・レベル・名前の重なりの違いを見つける', () => {
    const broken = '| Lv | S |\n|---|---|\n| 1 | べに、**木村 べに** |\n| 2 | あお、**森 きい** |\n'
    expect(checkRoster(members, broken, 'S', counts)).toEqual([
      '名簿: レベル 2 が 2 人（決まりは 1 人）',
      '名簿: 「べに」が 2 人いる',
      'ao: 名簿のレベルが違う（名簿 2、シート 1）',
      'beni: 名簿のレベルが違う（名簿 1、シート 2）'
    ])
  })

  it('シートができた人物が、太字のまま残っていれば知らせる', () => {
    const bold = roster.replace('あお', '**青木 あお**')
    expect(checkRoster(members, bold, 'S', counts)).toEqual([
      'ao: シートがあるのに、名簿で新しい人物（太字）のまま'
    ])
  })
})

describe('checkApp', () => {
  const lines = {
    name: 'あお',
    choice: '選んだね！',
    greeting: '青木あおです。',
    win: '勝ち。',
    lose: '負け。',
    draw: '引き分け。'
  }
  const member = sheet('ao', '青木 あお', 'あおき あお', 4, '棒銀')
  member.text += '選んだね！　青木あおです。 勝ち。 負け。 引き分け。'
  const app = { story: 'apartment', id: 'ao', level: 4, style: 'bougin' } as const

  it('レベル・戦法・口上が同じなら、何も言わない', () => {
    expect(checkApp([member], [app], () => lines)).toEqual([])
  })

  it('レベル・戦法・口上の違いと、片方にしかいない人物を見つける', () => {
    const wrong = { ...app, level: 5, style: 'yagura' } as const
    expect(checkApp([member], [wrong], () => ({ ...lines, win: 'やった。' }))).toEqual([
      'ao: アプリのレベルが違う（アプリ 5、シート 4）',
      'ao: アプリの戦法「矢倉」がシートにない',
      'ao: アプリの口上がシートと違う「やった。」'
    ])
    expect(checkApp([member], [], () => lines)).toEqual(['ao: シートがあるのに、アプリにいない'])
    const draft = { ...member, text: `${member.text}\n**まだアプリにいない。**` }
    expect(checkApp([draft], [], () => lines)).toEqual([])
    expect(checkApp([], [app], () => lines)).toEqual(['ao: アプリにいるのに、シートがない'])
  })
})

it('emptyLevels は、人物がいないレベルを返す', () => {
  const levels = Array.from({ length: 18 }, (_, i) => ({ level: (i + 1) as CpuLevel }))
  expect(emptyLevels(levels)).toEqual([19, 20])
})
