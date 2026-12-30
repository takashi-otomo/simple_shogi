import { describe, expect, it } from 'vitest'
import { festivalProfileOf, parseRelations, profileOf } from './profiles'

const names = new Map([
  ['ナオ', 'nao'],
  ['カクロウ', 'kakurou'],
  ['ミミ', 'mimi']
])
const table = (...rows: string[]) =>
  `### 関係の一覧\n\n| 線の名前 | 人物 | どんな関係か |\n|---|---|---|\n${rows.join('\n')}\n`

describe('人物の紹介の書き出し', () => {
  it('関係の一覧を読み、「なぞ」は載せない', () => {
    const text = table(
      '| 姉と弟 | ナオ → カクロウ | ナオが姉 |',
      '| 担任 | ミミ → ナオ・カクロウ | 先生 |',
      '| 昔の友だち（なぞ） | ナオ・ミミ | ひみつ |'
    )
    expect(parseRelations(text, names)).toEqual([
      { label: '姉と弟', from: 'nao', to: ['kakurou'] },
      { label: '担任', from: 'mimi', to: ['nao', 'kakurou'] }
    ])
  })

  it('3 人以上の、向きのない関係は、全員がつながる印を付ける', () => {
    const text = table('| 仲良し | ナオ・カクロウ・ミミ | 3 人組 |')
    expect(parseRelations(text, names)).toEqual([
      { label: '仲良し', from: 'nao', to: ['kakurou', 'mimi'], mutual: true }
    ])
  })

  it.each([
    ['名前・読み', '戸波 静穂（となみ しずほ）'],
    ['読み', 'となみ しずほ']
  ])('文化祭のシートを読む（%s）', (key, reading) => {
    const sheet = `# 戸波 静穂（\`shizuho\`）

| 項目 | 内容 |
|---|---|
| ${key} | ${reading} |
| 性別・年齢 | 女、16 歳 |
| 立場 | 2 年生 |
| ひとこと | 段取りが好き |
| 始めたきっかけ | 待ち時間 |
| 好きなもの | 栗 |
| 苦手なもの | わさび |
| 小さな秘密 | 言えないこと |

## 6. 見た目

| 好きなもの | 読まない |
`
    expect(festivalProfileOf('shizuho', sheet)).toEqual({
      fullName: '戸波 静穂',
      reading: 'となみ しずほ',
      age: '16 歳',
      work: '2 年生',
      personality: '段取りが好き。',
      origin: '待ち時間',
      likes: '栗',
      dislikes: 'わさび'
    })
    expect(() => festivalProfileOf('shizuho', sheet.replace('立場', '仕事'))).toThrow('立場')
  })

  it('関係の一覧に知らない名前があれば止める', () => {
    expect(() => parseRelations(table('| 姉と弟 | ナオ → だれか | 姉 |'), names)).toThrow('だれか')
  })

  it('年齢の「アプリでは」の決まりを使い、秘密は書き出さない', () => {
    const sheet = `# ナオ（人間）

まっすぐで熱い。

## 基本

| | |
|---|---|
| フルネーム | 橋詰 ナオ |
| 読み | はしづめ なお（呼び名は「なお」） |
| 年齢 | 23 歳ほど。**アプリでは「ひみつ」と出す** |
| 仕事 | 配達 |

## 将棋

| 始めたきっかけ | ひと目ぼれ |

## 人となり

| 好きなもの | 坂道 |
| 苦手なもの | 曲がり角 |
| 秘密 | 言えないこと |
`
    expect(profileOf('nao', sheet)).toEqual({
      fullName: '橋詰 ナオ',
      reading: 'はしづめ なお',
      age: 'ひみつ',
      work: '配達',
      personality: 'まっすぐで熱い。',
      origin: 'ひと目ぼれ',
      likes: '坂道',
      dislikes: '曲がり角'
    })
  })
})
