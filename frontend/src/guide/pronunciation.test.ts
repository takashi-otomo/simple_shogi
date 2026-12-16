import { describe, expect, it } from 'vitest'
import { GUIDE } from './content'
import { GUIDE_TACTICS } from './tactics/content'
import { allGuideVideos } from './videos'
import { accentOf, applyPronunciation, PRONUNCIATION } from './pronunciation'

const narrations = GUIDE.sections.flatMap((section) =>
  (section.video?.chapters ?? []).flatMap((chapter) =>
    chapter.steps.flatMap((step) => ('narration' in step && step.narration ? [step.narration] : []))
  )
)

describe('applyPronunciation', () => {
  it('「▲」「△」は読まない', () => {
    expect(applyPronunciation('▲7六歩と△3四歩')).toBe('7六歩と3四歩')
  })

  it('「成る」は「なる」と読む', () => {
    expect(applyPronunciation('「成る」を押します')).toBe('「なる」を押します')
    expect(applyPronunciation('成ります')).toBe('なります')
  })

  it('マスの名前は、将棋の読み方（筋と段を 1 字ずつ）で読む。筋の 1 音の数字（２・５）は伸ばす。ひらがなだと数や助詞に読まれるのでカタカナ', () => {
    expect(applyPronunciation('２五')).toBe('ニーゴ')
    expect(applyPronunciation('５五')).toBe('ゴーゴ')
    expect(applyPronunciation('３二')).toBe('サンニ')
    expect(applyPronunciation('銀を２五へ進めます。')).toBe('銀をニーゴへ進めます。')
    expect(applyPronunciation('７六')).toBe('ナナロク')
    expect(applyPronunciation('４八')).toBe('ヨンハチ')
    expect(applyPronunciation('９九')).toBe('キュウキュウ')
    expect(applyPronunciation('１一')).toBe('イチイチ')
  })

  it('81 マスすべてに読みがある', () => {
    const files = '１２３４５６７８９'
    const ranks = '一二三四五六七八九'
    for (const f of files)
      for (const r of ranks) {
        expect(applyPronunciation(`${f}${r}`)).toMatch(/^[ァ-ンー]+$/)
      }
  })

  it('駒の名前の読み違いを直す（エンジンでの検査 npm run guide:readings で見つけたもの）', () => {
    expect(applyPronunciation('桂')).toBe('けい')
    expect(applyPronunciation('桂馬')).toBe('けいま')
    expect(applyPronunciation('成桂')).toBe('なりけい')
    expect(applyPronunciation('香')).toBe('きょう')
    expect(applyPronunciation('香車')).toBe('きょうしゃ')
    expect(applyPronunciation('成香')).toBe('なりきょう')
    expect(applyPronunciation('角行')).toBe('かくぎょう')
    expect(applyPronunciation('歩兵')).toBe('ふひょう')
    expect(applyPronunciation('龍馬')).toBe('りゅうま')
    expect(applyPronunciation('竜馬')).toBe('りゅうま')
    expect(applyPronunciation('圭')).toBe('なりけい')
    expect(applyPronunciation('杏')).toBe('なりきょう')
    // 「全」は置き換えない（「安全」が崩れる）
    expect(applyPronunciation('安全に進みます。')).toBe('安全に進みます。')
  })

  it('ガイドの文（動画の字幕と戦法の本文）で、駒を 1 字の「全」と書かない（「成銀」と書く）', () => {
    const texts = [
      ...allGuideVideos().flatMap((v) =>
        v.chapters.flatMap((c) => c.steps.map((s) => s.narration ?? ''))
      ),
      ...GUIDE_TACTICS.flatMap((t) => t.scenes.flatMap((s) => [s.title, ...s.body]))
    ]
    for (const text of texts)
      expect(text, text).not.toMatch(/(^|[のでがを先後手])全($|[をがのでに])/)
  })

  it('「N筋」は筋の数字を 1 字で読む（２筋は「ニスジ」。「ふたすじ」ではない。伸ばさない）', () => {
    expect(applyPronunciation('銀を２筋に進めます。')).toBe('銀をニスジに進めます。')
    expect(applyPronunciation('８筋')).toBe('ハチスジ')
    expect(applyPronunciation('５筋')).toBe('ゴスジ')
  })

  it('数え方の音の変わり（1 手＝いって、1 件＝いっけん、10 件、100 件）', () => {
    expect(applyPronunciation('直前の 1 手を取り消します。')).toBe('直前の イッテを取り消します。')
    expect(applyPronunciation('その 1 件を消します。')).toBe('その イッケンを消します。')
    expect(applyPronunciation('10 件ずつ')).toBe('ジュッケンずつ')
    expect(applyPronunciation('100 件まで')).toBe('ヒャッケンまで')
  })

  it('「玉」は「ぎょく」と読む', () => {
    expect(applyPronunciation('玉を囲います。')).toBe('ぎょくを囲います。')
  })

  it('マスの読みで始まる句は、最初の音を高くする（アクセント 1）', () => {
    expect(accentOf('ニイゴエ', 4)).toBe(1)
    expect(accentOf('ゴオゴニ', 4)).toBe(1)
    expect(accentOf('ナナロクニ', 0)).toBe(1)
    expect(accentOf('キュウキュウ', 3)).toBe(1)
    // マスの読みで始まらない句は、エンジンのまま
    expect(accentOf('ススメマス', 4)).toBe(4)
    expect(accentOf('ギンオ', 1)).toBe(1)
  })

  it('置き換えの対象がない文はそのまま返す', () => {
    expect(applyPronunciation('駒を動かします')).toBe('駒を動かします')
  })

  it('配列の順に置き換える（長い語を先に置く）', () => {
    const index = (from: string) => PRONUNCIATION.findIndex(([f]) => f === from)
    for (const [i, [from]] of PRONUNCIATION.entries()) {
      for (const [j, [other]] of PRONUNCIATION.entries()) {
        if (i !== j && other.includes(from) && other !== from) {
          expect(index(other)).toBeLessThan(index(from))
        }
      }
    }
  })

  it('すべての動画の narration に適用しても、「▲」「△」が残らず、空にならない', () => {
    expect(narrations.length).toBeGreaterThan(0)
    for (const text of narrations) {
      const spoken = applyPronunciation(text)
      expect(spoken).not.toMatch(/[▲△]/)
      expect(spoken.trim()).not.toBe('')
    }
  })
})
