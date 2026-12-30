import { describe, expect, it } from 'vitest'
import {
  FACE_SIZE,
  checkFaces,
  checkTurnaround,
  headsOf,
  viewsOf,
  wantsBalance
} from './check-balance'

const face = (scale: number) => ({ width: FACE_SIZE * scale, eyeToChin: FACE_SIZE * scale })

describe('ストーリーごとの有無', () => {
  it('写真のストーリーだけを検査し、アニメ調のこもれび町は検査しない', () => {
    expect(wantsBalance('girls-school')).toBe(true)
    expect(wantsBalance('apartment')).toBe(true)
    expect(wantsBalance('komorebi')).toBe(false)
  })

  it('知らない id や、id なしは止める', () => {
    expect(() => wantsBalance('nowhere')).toThrow('nowhere')
    expect(() => wantsBalance(undefined)).toThrow('なし')
  })
})

describe('写真の顔の大きさ', () => {
  it('ほかの人物とそろっていれば、何も出さない', () => {
    expect(checkFaces({ a: face(1), b: face(1.08), c: face(0.92) })).toEqual([])
  })

  it('1 割を超えて大きいと「直す」、小さいと「注意」', () => {
    expect(checkFaces({ big: face(1.13), small: face(0.82) })).toEqual([
      { level: '直す', text: 'big: 顔が標準より 13% 大きい' },
      { level: '注意', text: 'small: 顔が標準より 18% 小さい。余白を切り詰めるとそろう' }
    ])
  })
})

describe('三面図のつり合い', () => {
  const views = [
    { top: 100, foot: 900 },
    { top: 102, foot: 900 },
    { top: 100, foot: 901 }
  ]
  const marks = { headTop: [100, 100, 100], chin: [420, 420, 420] }

  it('絵の列から、離れた姿を 1 つずつ取り出す', () => {
    const rows = ['.#..##', '.#..##', '....##']
    const solid = (x: number, y: number) => rows[y][x] === '#'
    expect(viewsOf(6, 3, solid, 0)).toEqual([
      { top: 0, foot: 1 },
      { top: 0, foot: 2 }
    ])
  })

  it('背の高さと頭身が設計どおりなら、何も出さない', () => {
    expect(checkTurnaround('a', views, 2.5, marks)).toEqual([])
  })

  it('姿ごとの背の高さが 3% を超えて違うと「直す」', () => {
    const found = checkTurnaround('a', [{ top: 150, foot: 900 }, views[1], views[2]], 2.5, marks)
    expect(found[0]).toEqual({ level: '直す', text: 'a: 3 つの姿の背の高さが 6.4% 違う' })
  })

  it('頭の高さが姿ごとに違う、頭身が設計と違うと「直す」', () => {
    const found = checkTurnaround('a', views, 2.5, { ...marks, chin: [420, 500, 420] })
    expect(found.map(({ text }) => text)).toEqual([
      'a: 頭の高さが、姿ごとに 20.0% 違う',
      'a: 側面が 2.00 頭身（設計は 2.5）'
    ])
  })

  it('姿がつながって 3 つに分けられないときと、あごの印がないときは「注意」', () => {
    expect(checkTurnaround('a', views.slice(1), 2.5)).toEqual([
      { level: '注意', text: 'a: 姿を 3 つに分けられない（2 つ）。目で測る' },
      { level: '注意', text: 'a: 頭のてっぺんとあごの印がないので、頭身は測っていない' }
    ])
  })

  it('設定シートの「体つき」から頭身を読む', () => {
    expect(headsOf('| 体つき | 2.75 頭身。細身で |')).toBe(2.75)
    expect(headsOf('| 体つき | 身長は頭 7 つ分。 |')).toBe(7)
    expect(headsOf('| 体つき | 細身 |')).toBeUndefined()
  })
})
