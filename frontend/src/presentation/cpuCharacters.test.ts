import { describe, expect, it } from 'vitest'
import { KOMOREBI_MEMBERS, komorebiMember } from '../domain/cpu/stories/komorebi'
import { STORIES } from '../domain/cpu/story'
import {
  characterText,
  cpuComment,
  cpuPlateName,
  greetingOf,
  profileText,
  storyProgressText
} from './cpuCharacters'

describe('CPU の相手の文言', () => {
  it('どの人物にも、名前と文がすべてある', () => {
    for (const member of Object.values(STORIES).flatMap(({ members }) => members)) {
      const { name, choice, greeting, win, lose, draw } = characterText(member)
      for (const text of [name, choice, greeting, win, lose, draw]) expect(text).toBeTruthy()
    }
    expect(KOMOREBI_MEMBERS.map((member) => characterText(member).name)).toEqual([
      'フウタ',
      'ノドカ',
      'チクサ',
      'カクロウ',
      'クルミ',
      'セリ',
      'ナオ',
      'イアラ',
      'タキチ',
      'ギンタ',
      'フリ子',
      'シルヴィ',
      'ミミ',
      'ボーアン',
      'カナメ',
      'ダイゴ',
      'イブキ',
      'ミハル',
      'ナディデ',
      'クマ吉',
      'ヨモギ',
      'ミゾレ',
      'オンドレイ',
      'コテツ',
      'ツムギ',
      'マヤ',
      'ゲンゾウ',
      'キリャ',
      'リツ',
      'ハスネ',
      'トワ',
      'シノ',
      'オト',
      'イフェオマ',
      'ヤグラ先生',
      'ムジナ',
      '千代'
    ])
  })

  it('一覧には、レベルと、得意の戦法か好きな手を出す', () => {
    expect(profileText(komorebiMember('yagura'))).toBe('レベル 18・矢倉')
    expect(profileText(komorebiMember('fuuta'))).toBe('レベル 1・歩が好き')
    expect(profileText(komorebiMember('chiyo'))).toBe('レベル 20・何でも指す')
  })

  it('千代は、この対局の戦法を名乗りで告げる', () => {
    expect(greetingOf(komorebiMember('chiyo'), 'yagura')).toBe(
      'ツルの千代です。今日は矢倉で、お相手いたしますよ。'
    )
    expect(greetingOf(komorebiMember('chiyo'), null)).toBe(
      characterText(komorebiMember('chiyo')).greeting
    )
    expect(greetingOf(komorebiMember('ginta'), 'bougin')).toBe(
      characterText(komorebiMember('ginta')).greeting
    )
  })

  it('対局者の欄の名前は「名前（レベル N）」。人物がいなければ「CPU レベル N」', () => {
    expect(cpuPlateName({ level: 3, character: komorebiMember('kumakichi') })).toBe(
      'クマ吉（レベル 3）'
    )
    expect(cpuPlateName({ level: 3, character: null })).toBe('CPU レベル 3')
  })

  it('結果のひとことは、CPU から見た勝ち・負け・引き分けで変える', () => {
    const cpu = { side: 'gote', character: komorebiMember('ginta') } as const
    const { win, lose, draw } = characterText(komorebiMember('ginta'))
    expect(cpuComment(cpu, 'gote')).toBe(win)
    expect(cpuComment(cpu, 'sente')).toBe(lose)
    expect(cpuComment(cpu, null)).toBe(draw)
  })

  it('ストーリーの進みを、人数で出す', () => {
    const { members } = STORIES['girls-school']
    const ids = members.map(({ id }) => id)
    expect(storyProgressText({ members }, [])).toBe('レベル 1〜20・20 人・これから')
    expect(storyProgressText({ members }, ids.slice(0, 3))).toBe(
      'レベル 1〜20・20 人のうち 3 人に勝ちました'
    )
    expect(storyProgressText({ members }, ids)).toBe('レベル 1〜20・20 人の全員に勝ちました')
  })
})
