import { describe, expect, it } from 'vitest'
import { parseRelations, profileOf } from './profiles'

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
