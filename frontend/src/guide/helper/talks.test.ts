import { describe, expect, it } from 'vitest'
import { GUIDE } from '../content'
import { NARU_HELLO, NARU_NAME, NARU_TALKS } from '../fullbody/talks'
import { DEVIL_NAME, WITCH_NAME } from '../three/names'
import { DEVIL_HELLO, DEVIL_TALKS } from '../three/talks/devil'
import { WITCH_HELLO, WITCH_TALKS } from '../three/talks/witch'
import { HELPERS } from './helpers'
import { SHOT_FRAMES } from './shotFrames'

const shots = GUIDE.sections.flatMap((s) => s.steps.flatMap((step) => step.shot ?? []))

const helpers = [
  ...Object.values(HELPERS),
  { name: NARU_NAME, hello: NARU_HELLO, talks: NARU_TALKS },
  { name: WITCH_NAME, hello: WITCH_HELLO, talks: WITCH_TALKS },
  { name: DEVIL_NAME, hello: DEVIL_HELLO, talks: DEVIL_TALKS }
]

describe.each(helpers)('$name のせりふ', ({ name, hello, talks }) => {
  const lines = [hello, ...Object.values(talks).flatMap((t) => [t.greeting, ...t.points])]

  it('戦法のほかの、すべての図に付ける', () => {
    expect(Object.keys(talks)).toEqual(shots.map(({ id }) => id))
    expect(Object.keys(SHOT_FRAMES)).toEqual(Object.keys(talks))
  })

  it.each(Object.entries(talks))('%s: 図の番号ごとに、せりふが 1 つある', (id, talk) => {
    const shot = shots.find((s) => s.id === id)
    expect(shot).toBeDefined()
    expect(talk.points).toHaveLength(shot!.highlights.length)
    expect(SHOT_FRAMES[id]).toHaveLength(shot!.highlights.length)
  })

  it.each(lines)('読みは、ひらがなと句読点だけで書く: $text', ({ text, yomi }) => {
    expect(yomi).toMatch(/^[ぁ-んー、。]+$/)
    // 文の切れ目がそろっていれば、口と文字が大きくずれない
    expect(yomi.match(/。/g)?.length).toBe(text.match(/。|？(?= |$)/g)?.length)
  })

  it('幅 360px のスマホの吹き出し（1 行 13 字）で 3 行に収まる長さにする', () => {
    const width = (text: string) =>
      [...text].reduce((sum, char) => sum + (/[ -~]/.test(char) ? 0.5 : 1), 0)
    const texts = lines.map(({ text }) => text)
    expect(texts.filter((text) => width(text) > 13 * 3)).toEqual([])
  })

  it('名乗りで、自分の名前を言う', () => {
    expect(hello.text).toContain(name.replace('さん', ''))
  })
})

it('案内役どうしで、同じ文を使わない', () => {
  const texts = helpers.flatMap(({ hello, talks }) => [
    hello.text,
    ...Object.values(talks).flatMap((t) => [t.greeting.text, ...t.points.map(({ text }) => text)])
  ])
  expect(texts.filter((text, i) => texts.indexOf(text) !== i)).toEqual([])
})
