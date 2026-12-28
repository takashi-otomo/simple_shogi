import { describe, expect, it } from 'vitest'
import { checkCharacters, parseSheet, type Sheet } from './check-characters'

const sheetText = `# アオ（ネコ）

## 基本

| | |
|---|---|
| id | \`ao\` |
| フルネーム | 青木 アオ |
| 読み | あおき あお（呼び名は「あお」） |
| 性別 | 女 |
| 姿 | ネコ |
| 年齢（人間換算） | 20 歳ほど |
| 出身 | この町 |
| 仕事 | 本屋 |
| 話し方 | わたし |

## 将棋

| | |
|---|---|
| 本来のレベル | 4（説明）。対局の前に変えられる |
| 得意戦法 | 棒銀 |
| 主に指すこと | 銀を出す |
| 弱点 | 反撃 |
| 始めたきっかけ | 本で読んだ |

## 人となり

| | |
|---|---|
| 好きなもの | 本 |
| 苦手なもの | 雨 |
| くせ | うなずく |
| 夢 | 本を書く |
| 秘密 | 昼寝が好き |

## つながり

- **ライバル**: [ベニ](beni.md)

## 見た目

## 口上

| 場面 | 文 |
|---|---|
| 相手に選んだとき | こんにちは。 |
| 対局の始め | アオです。 |
| 勝ったとき | 勝ちました。 |
| 負けたとき | 負けました。 |
| 引き分け | 引き分けです。 |
`
const listRow = (s: Sheet) =>
  `| ${s.fields['本来のレベル'][0]} | [${s.name}](characters/${s.file}.md) | ${s.fields['フルネーム']}<br>${s.fields['読み'].split('（')[0]} | ${s.form} | ${s.fields['性別']} | ${parseInt(s.fields['年齢（人間換算）'])} | 棒銀 | 本屋 |`

const ao = () => parseSheet('ao', sheetText)
const beni = () =>
  parseSheet(
    'beni',
    sheetText
      .replace('`ao`', '`beni`')
      .replaceAll('アオ', 'ベニ')
      .replace('あおき あお（呼び名は「あお」）', 'あおき べに（呼び名は「べに」）')
      .replace('[ベニ](beni.md)', '[アオ](ao.md)')
  )
const check = (sheets: Sheet[], list = sheets.map(listRow).join('\n')) =>
  checkCharacters(sheets, list).errors

describe('人物の設定シートの検査', () => {
  it('そろっているシートには何も言わない', () => {
    expect(check([ao(), beni()])).toEqual([])
  })

  it('欄の抜けと、ひらがなでない読みを見つける', () => {
    const sheet = ao()
    delete sheet.fields['弱点']
    sheet.fields['読み'] = '青木 アオ'
    const errors = check([sheet, beni()], [ao(), beni()].map(listRow).join('\n'))
    expect(errors).toContain('ao: 「弱点」の欄がない')
    expect(errors.some((e) => e.includes('ひらがな'))).toBe(true)
  })

  it('片方のシートにしかない関係を見つける', () => {
    const sheet = beni()
    sheet.relations = []
    expect(check([ao(), sheet])).toContain('ao: ベニとの「ライバル」が、相手のシートにない')
  })

  it('関係は 3 つまで。学校は数えない', () => {
    const sheet = ao()
    const extra = { kind: '仲間', to: 'beni', name: 'ベニ' }
    sheet.relations.push(extra, extra, { ...extra, kind: '学校' })
    expect(check([sheet, beni()]).some((e) => e.includes('3 つまで'))).toBe(false)
    sheet.relations.push(extra)
    expect(check([sheet, beni()])).toContain('ao: 関係が 4 つある（3 つまで）')
  })

  it('関係のない人物の名前が、秘密や口上に出ていたら見つける', () => {
    const a = ao()
    const b = beni()
    a.relations = []
    b.relations = []
    a.body = a.body.replace('昼寝が好き', 'ベニに見抜かれている')
    expect(check([a, b])).toEqual(['ao: 関係のない人物「ベニ」の名前が、設定か口上にある'])
  })

  it('人間の人物に残った、動物の体の言葉を見つける', () => {
    const sheet = ao()
    sheet.form = '人間'
    sheet.body = sheet.body.replace('うなずく', 'しっぽが揺れる')
    expect(check([sheet, beni()])).toContain('ao: 人間の人物に「しっぽ」がある')
  })

  it('一覧との食い違いと、同じ呼び名を見つける', () => {
    const list = [ao(), beni()].map(listRow).join('\n').replace('| 20 |', '| 21 |')
    expect(check([ao(), beni()], list)).toContain(
      'ao: 一覧の「年齢」がシートと違う（一覧 21、シート 20）'
    )
    expect(check([ao(), beni()], listRow(ao()))).toContain('beni: 一覧に行がない')
    const twin = beni()
    twin.name = 'アオ'
    expect(check([ao(), twin]).some((e) => e.includes('同じ呼び名'))).toBe(true)
  })

  it('絵の節の重複と、登録したのに残った「まだない」を見つける', () => {
    const text = sheetText.replace(
      '## 見た目\n',
      '## 見た目\n\n### 絵\n\nまだない。\n\n### 絵（追加）\n\n![三面図](../../design/characters/ao/turnaround.webp)\n'
    )
    const errors = check([parseSheet('ao', text), beni()])
    expect(errors).toContain('ao: 「### 絵」が 2 つある')
    expect(errors).toContain('ao: 絵があるのに「まだない」と書いてある')
  })

  it('年齢の欄は、動物だけ「人間換算」と書く', () => {
    const human = sheetText
      .replace('（ネコ）', '（人間）')
      .replace('| 姿 | ネコ |', '| 姿 | 人間 |')
    const list = [ao(), beni()].map(listRow).join('\n').replace('| ネコ |', '| 人間 |')
    expect(check([parseSheet('ao', human), beni()], list)).toEqual(['ao: 「年齢」の欄がない'])
    const fixed = human.replace('年齢（人間換算）', '年齢')
    expect(check([parseSheet('ao', fixed), beni()], list)).toEqual([])
  })

  it('男女の割合は、エラーではなく注意として知らせる', () => {
    const result = checkCharacters([ao(), beni()], [ao(), beni()].map(listRow).join('\n'))
    expect(result.warnings.some((w) => w.includes('女性の割合'))).toBe(true)
  })
})
