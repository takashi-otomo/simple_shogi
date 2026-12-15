import { describe, expect, it } from 'vitest'
import {
  badgeCandidates,
  layoutAnnotations,
  snapToWholeRows,
  type AnnotationFrame
} from './annotation-layout'

const viewport = { width: 1440, height: 900 }

/** 枠の外側（白い縁取り 2px を含む）の矩形 */
function outer(frame: AnnotationFrame) {
  return {
    left: frame.left - 2,
    top: frame.top - 2,
    right: frame.left + frame.width + 2,
    bottom: frame.top + frame.height + 2
  }
}

describe('layoutAnnotations', () => {
  it('離れた 2 つは余白 4px・丸数字は左上の角のまま', () => {
    const { frames, badges } = layoutAnnotations(
      [
        { x: 100, y: 100, width: 80, height: 30, label: 1 },
        { x: 400, y: 300, width: 80, height: 30, label: 2 }
      ],
      viewport
    )
    expect(frames[0]).toEqual({ label: 1, left: 96, top: 96, width: 88, height: 38 })
    expect(frames[1]).toEqual({ label: 2, left: 396, top: 296, width: 88, height: 38 })
    expect(badges[0]).toEqual({ label: 1, left: 83, top: 83, size: 26 })
    expect(badges[1]).toEqual({ label: 2, left: 383, top: 283, size: 26 })
  })

  it('隣り合う 2 つ（間 8px）は近い側の余白だけ詰め、枠の外側が 2px 以上離れる', () => {
    const { frames } = layoutAnnotations(
      [
        { x: 100, y: 100, width: 100, height: 30, label: 1 },
        { x: 208, y: 100, width: 100, height: 30, label: 2 }
      ],
      viewport
    )
    const a = outer(frames[0])
    const b = outer(frames[1])
    expect(b.left - a.right).toBeGreaterThanOrEqual(2)
    // 遠い側の余白は 4px のまま
    expect(frames[0].left).toBe(96)
    expect(frames[1].left + frames[1].width).toBe(312)
    // 上下の余白も 4px のまま
    expect(frames[0].top).toBe(96)
    expect(frames[0].height).toBe(38)
  })

  it('縦に隣り合う 2 つも、近い側の余白だけ詰める', () => {
    const { frames } = layoutAnnotations(
      [
        { x: 100, y: 100, width: 100, height: 30, label: 1 },
        { x: 100, y: 138, width: 100, height: 30, label: 2 }
      ],
      viewport
    )
    expect(outer(frames[1]).top - outer(frames[0]).bottom).toBeGreaterThanOrEqual(2)
    expect(frames[0].left).toBe(96)
    expect(frames[0].width).toBe(108)
  })

  it('①の左上の丸数字が②の枠にかかる配置では、①の丸数字が別の角へ移る（start-dialog の実寸）', () => {
    const { frames, badges } = layoutAnnotations(
      [
        { x: 798, y: 546, width: 118, height: 36, label: 1 },
        { x: 686, y: 546, width: 104, height: 36, label: 2 }
      ],
      viewport
    )
    expect(outer(frames[1]).right).toBeLessThanOrEqual(outer(frames[0]).left - 2)
    const badge = badges[0]
    // 左上ではなく右上の角（枠の右端に中心がある）
    expect(badge.left).toBeGreaterThan(frames[0].left + frames[0].width / 2)
    const second = outer(frames[1])
    const overlapsSecond =
      badge.left < second.right &&
      badge.left + badge.size > second.left &&
      badge.top < second.bottom &&
      badge.top + badge.size > second.top
    expect(overlapsSecond).toBe(false)
  })

  it('画面の左上の端にある要素でも、丸数字は画面の中（端から 2px）に収まる', () => {
    const { badges } = layoutAnnotations(
      [{ x: 0, y: 0, width: 50, height: 20, label: 1 }],
      viewport
    )
    expect(badges[0].left).toBeGreaterThanOrEqual(2)
    expect(badges[0].top).toBeGreaterThanOrEqual(2)
  })

  it('間が 3px しかない 2 つは、枠を要素の内側（5px まで）に下げて、枠の外側を 2px 以上離す', () => {
    const { frames } = layoutAnnotations(
      [
        { x: 100, y: 100, width: 100, height: 30, label: 1 },
        { x: 203, y: 100, width: 100, height: 30, label: 2 }
      ],
      viewport
    )
    expect(outer(frames[1]).left - outer(frames[0]).right).toBeGreaterThanOrEqual(2)
    // 内側に下がるのは 5px まで
    expect(frames[0].left + frames[0].width).toBeGreaterThanOrEqual(200 - 5)
    expect(frames[1].left).toBeLessThanOrEqual(203 + 5)
    // 遠い側の余白は既定の 4px のまま
    expect(frames[0].left).toBe(96)
    expect(frames[1].left + frames[1].width).toBe(307)
  })

  it('盤のマスのように斜めに接する 2 つ（間 1px）も、枠どうしが重ならない（move-select の実寸に近い例）', () => {
    const cells = [
      { x: 530, y: 545, width: 60, height: 60, label: 1 },
      { x: 591, y: 484, width: 60, height: 60, label: 2 }
    ]
    const { frames, badges } = layoutAnnotations(cells, viewport)
    const [a, b] = frames.map(outer)
    const apart =
      a.right + 2 <= b.left ||
      b.right + 2 <= a.left ||
      a.bottom + 2 <= b.top ||
      b.bottom + 2 <= a.top
    expect(apart).toBe(true)
    expect(badges).toHaveLength(2)
  })

  it('横に 3 つ並んだ真ん中は、4 つの角が両隣の枠にかかるので、丸数字を辺の中央に置く（resign-buttons の実寸に近い例）', () => {
    const buttons = [
      { x: 1032, y: 14, width: 74, height: 34, label: 1 },
      { x: 1116, y: 14, width: 62, height: 34, label: 2 },
      { x: 1186, y: 14, width: 146, height: 34, label: 3 }
    ]
    const { frames, badges } = layoutAnnotations(buttons, viewport)
    const middle = badges[1]
    const frame = frames[1]
    // 丸数字の中心が、真ん中の枠の左右の辺の間にある（角ではない）
    const center = middle.left + middle.size / 2
    expect(center).toBeGreaterThan(frame.left)
    expect(center).toBeLessThan(frame.left + frame.width)
    // どの丸数字も、自分以外の枠の外側と重ならない
    badges.forEach((badge, index) => {
      frames.forEach((other, otherIndex) => {
        if (otherIndex === index) return
        const o = outer(other)
        const hit =
          badge.left < o.right &&
          badge.left + badge.size > o.left &&
          badge.top < o.bottom &&
          badge.top + badge.size > o.top
        expect(hit).toBe(false)
      })
    })
  })

  it('文字の位置を渡すと、丸数字は文字にかからない置き場所を優先する', () => {
    // 左上の角に文字がある → 右上の角に置く
    const { badges } = layoutAnnotations(
      [{ x: 400, y: 300, width: 120, height: 40, label: 1 }],
      viewport,
      [{ left: 380, top: 285, right: 420, bottom: 305 }]
    )
    expect(badges[0].left + badges[0].size / 2).toBe(524)
    expect(badges[0].top + badges[0].size / 2).toBe(296)
  })

  it('どの置き場所も文字にかかるときは、重なりがいちばん小さい場所に置く（resign-buttons の実寸に近い例）', () => {
    const buttons = [
      { x: 1032, y: 14, width: 74, height: 34, label: 1 },
      { x: 1116, y: 14, width: 62, height: 34, label: 2 },
      { x: 1186, y: 14, width: 146, height: 34, label: 3 }
    ]
    // 真ん中のボタンの文字「投了」。上の辺の中央は大きくかかり、下の辺の中央は少しだけかかる
    const texts = [{ left: 1131, top: 20, right: 1163, bottom: 42 }]
    const { badges, frames } = layoutAnnotations(buttons, viewport, texts)
    const middle = badges[1]
    expect(middle.top + middle.size / 2).toBe(frames[1].top + frames[1].height)
  })

  it('文字を避けても、ほかの枠とは重ならない（重なりの回避が優先）', () => {
    // 画面全体が文字でも、丸数字は隣の枠にかからない場所に置く
    const items = [
      { x: 100, y: 100, width: 80, height: 30, label: 1 },
      { x: 188, y: 60, width: 80, height: 30, label: 2 }
    ]
    const { badges, frames } = layoutAnnotations(items, viewport, [
      { left: 0, top: 0, right: 1440, bottom: 900 }
    ])
    badges.forEach((badge, index) => {
      frames.forEach((other, otherIndex) => {
        if (otherIndex === index) return
        const o = outer(other)
        const hit =
          badge.left < o.right &&
          badge.left + badge.size > o.left &&
          badge.top < o.bottom &&
          badge.top + badge.size > o.top
        expect(hit).toBe(false)
      })
    })
  })

  it('要素どうしが重なっている場合もエラーにする', () => {
    expect(() =>
      layoutAnnotations(
        [
          { x: 100, y: 100, width: 100, height: 30, label: 1 },
          { x: 150, y: 110, width: 100, height: 30, label: 2 }
        ],
        viewport
      )
    ).toThrow(/番号 1.*番号 2/)
  })

  it('丸数字の置き場所がない場合はエラーにする', () => {
    // 角と辺の中央に置かれた別の要素に囲まれ、丸数字の候補がすべて塞がる
    expect(() =>
      layoutAnnotations(
        [
          { x: 100, y: 100, width: 40, height: 40, label: 1 },
          { x: 70, y: 70, width: 20, height: 20, label: 2 },
          { x: 150, y: 70, width: 20, height: 20, label: 3 },
          { x: 70, y: 150, width: 20, height: 20, label: 4 },
          { x: 150, y: 150, width: 20, height: 20, label: 5 },
          // 辺の中央も塞ぐ
          { x: 110, y: 70, width: 20, height: 20, label: 6 },
          { x: 110, y: 150, width: 20, height: 20, label: 7 },
          { x: 70, y: 110, width: 20, height: 20, label: 8 },
          { x: 150, y: 110, width: 20, height: 20, label: 9 }
        ],
        viewport
      )
    ).toThrow(/番号 1.*丸数字/)
  })
})

describe('snapToWholeRows', () => {
  const box = { x: 60, y: 400, width: 300, height: 480 }

  it('欄で下が切れた要素は、最後まで見えている行の下端にそろえる', () => {
    const rows = [
      { top: 400, bottom: 460 },
      { top: 460, bottom: 520 },
      { top: 860, bottom: 920 }
    ]
    expect(snapToWholeRows(box, true, rows)).toEqual({ ...box, height: 120 })
  })

  it('下が切れていなければ、そのまま', () => {
    expect(snapToWholeRows(box, false, [{ top: 400, bottom: 460 }])).toBe(box)
  })

  it('最後まで見えている行がなければ、そのまま', () => {
    expect(snapToWholeRows(box, true, [{ top: 400, bottom: 900 }])).toBe(box)
  })
})

describe('layoutAnnotations の adjust（手動調整）', () => {
  it('badge で丸数字の位置を名前で指定できる（自動なら左上の場所）', () => {
    const { badges, frames } = layoutAnnotations(
      [{ x: 400, y: 300, width: 120, height: 40, label: 1, adjust: { badge: 'bottom-right' } }],
      viewport
    )
    expect(badges[0].left + badges[0].size / 2).toBe(frames[0].left + frames[0].width)
    expect(badges[0].top + badges[0].size / 2).toBe(frames[0].top + frames[0].height)
  })

  it('指定した位置がほかの枠にかかるときは、置ける位置の名前を添えてエラーにする', () => {
    const items = [
      { x: 100, y: 100, width: 80, height: 30, label: 1, adjust: { badge: 'top-right' as const } },
      { x: 188, y: 60, width: 80, height: 30, label: 2 }
    ]
    expect(() => layoutAnnotations(items, viewport)).toThrow(
      /番号 1 の adjust\.badge 'top-right' はほかの枠か丸数字にかかります。置ける位置: 'top-left'/
    )
  })

  it('pad で書いた辺だけ余白を上書きし、書かない辺は自動のまま', () => {
    const { frames } = layoutAnnotations(
      [
        {
          x: 400,
          y: 300,
          width: 120,
          height: 40,
          label: 1,
          adjust: { pad: { bottom: -2, left: 10 } }
        }
      ],
      viewport
    )
    expect(frames[0]).toEqual({ label: 1, left: 390, top: 296, width: 134, height: 42 })
  })

  it('pad の上書きで隣の枠と 2px 離せなくなったら、エラーにする', () => {
    const items = [
      { x: 100, y: 100, width: 80, height: 30, label: 1, adjust: { pad: { right: 12 } } },
      { x: 196, y: 100, width: 80, height: 30, label: 2 }
    ]
    expect(() => layoutAnnotations(items, viewport)).toThrow(
      /番号 1 の adjust\.pad で、番号 2 の枠との間が 2px 未満になります/
    )
  })
})

describe('badgeCandidates', () => {
  it('8 つの置き場所を名前つきで、自動で試す順に返す', () => {
    const frame = { label: 1, left: 100, top: 200, width: 60, height: 40 }
    expect(badgeCandidates(frame)).toEqual([
      { name: 'top-left', x: 100, y: 200 },
      { name: 'top-right', x: 160, y: 200 },
      { name: 'bottom-left', x: 100, y: 240 },
      { name: 'bottom-right', x: 160, y: 240 },
      { name: 'top', x: 130, y: 200 },
      { name: 'bottom', x: 130, y: 240 },
      { name: 'left', x: 100, y: 220 },
      { name: 'right', x: 160, y: 220 }
    ])
  })
})
