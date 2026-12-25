import { describe, expect, it } from 'vitest'
import { buildScenario, tacticGame } from '../scenarios'
import type { GuideVideoStep } from '../types'
import { allGuideVideos } from '../videos'
import { GUIDE_TACTICS } from './content'
import { TACTIC_MOVES } from './sequences'
import { TACTIC_VIDEO_IDS, tacticVideo, tacticVideoFor } from './video'

const bougin = GUIDE_TACTICS.find((t) => t.id === 'bougin')!
const css = (step: GuideVideoStep): string =>
  step.action.type === 'click' && 'css' in step.action.target ? step.action.target.css : ''

describe('tacticVideo（戦法の定義から作る説明動画）', () => {
  const video = tacticVideo(bougin)

  it('初期配置から始まり、最初の場面の静止画をサムネイルにする', () => {
    expect(video.id).toBe('tactic-bougin')
    expect(video.title).toBe('棒銀の流れ')
    expect(video.scenario).toBe('tactic:bougin:0')
    expect(video.poster).toBe(bougin.scenes[0].id)
    expect(() => buildScenario(video.scenario)).not.toThrow()
  })

  it('チャプターは場面と 1 対 1 で、名前は場面の題', () => {
    expect(video.chapters.map((c) => c.title)).toEqual(bougin.scenes.map((s) => s.title))
  })

  it('指し終えてから、場面の本文を 1 文ずつ読み上げる（字幕が 2 行に収まるように）', () => {
    for (const [i, chapter] of video.chapters.entries()) {
      const spoken = chapter.steps.filter((s) => s.narration !== undefined)
      expect(spoken.every((s) => s.action.type === 'wait')).toBe(true)
      expect(spoken.map((s) => s.narration).join('')).toBe(bougin.scenes[i].body.join(''))
      expect(spoken.every((s) => /。$/.test(s.narration!))).toBe(true)
      const sentences = bougin.scenes[i].body
        .join('')
        .split(/(?<=。)/)
        .filter(Boolean)
      expect(spoken).toHaveLength(sentences.length)
      // 読み上げる手順は、最後のクリックより後に続けて並ぶ（指している途中で話さない）
      const start = chapter.steps.indexOf(spoken[0])
      const lastClick = chapter.steps.findLastIndex((s) => s.action.type === 'click')
      expect(start).toBeGreaterThan(lastClick)
      expect(chapter.steps.slice(start, start + spoken.length)).toEqual(spoken)
    }
  })

  it('前の場面からその場面までの指し手を、移動元・移動先の順にクリックする', () => {
    const first = video.chapters[0].steps.filter((s) => s.action.type === 'click').map(css)
    const moves = TACTIC_MOVES.bougin.slice(0, bougin.scenes[0].ply)
    // '2726' → ２七 → ２六
    expect(first.slice(0, 2)).toEqual([
      '.board [aria-label^="２七"]',
      '.board [aria-label^="２六"]'
    ])
    expect(first).toHaveLength(moves.length * 2)
  })

  it('クリックの数は、戦法の最後の場面までの手数の 2 倍（成りの選択と打つ手を足す）', () => {
    const lastPly = bougin.scenes.at(-1)!.ply
    const moves = TACTIC_MOVES.bougin.slice(0, lastPly)
    const promotions = moves.filter((m) => m.length === 5).length
    const clicks = video.chapters.flatMap((c) => c.steps).filter((s) => s.action.type === 'click')
    expect(clicks).toHaveLength(moves.length * 2 + promotions)
  })
})

describe('カメラ（指している間は全体、読み上げる間は赤枠の対象に寄る）', () => {
  const video = tacticVideo(bougin)

  const firstSpoken = (steps: GuideVideoStep[]) => steps.find((s) => s.narration !== undefined)!

  it('読み上げの最初の手順で、場面の赤枠の対象をまとめた範囲に寄る', () => {
    for (const [i, chapter] of video.chapters.entries()) {
      const last = firstSpoken(chapter.steps)
      const scene = bougin.scenes[i]
      if (scene.highlights.length === 0) {
        expect(last.camera).toBeUndefined()
        continue
      }
      expect(last.camera).not.toBe('reset')
      const target = last.camera !== 'reset' && last.camera ? last.camera.target : undefined
      expect(target && 'css' in target ? target.css.split(', ') : []).toHaveLength(
        scene.highlights.length
      )
    }
  })

  it('後手の持ち駒には寄らない（盤の上に重ねる字幕の下になるため）。盤のマスには寄る', () => {
    for (const tactic of GUIDE_TACTICS) {
      for (const chapter of tacticVideo(tactic).chapters) {
        const { camera } = firstSpoken(chapter.steps)
        const target = camera !== undefined && camera !== 'reset' ? camera.target : undefined
        if (target && 'css' in target) expect(target.css).not.toContain('後手の持ち駒')
      }
    }
    const kakugawari = tacticVideo(GUIDE_TACTICS.find((t) => t.id === 'kakugawari')!)
    const camera = firstSpoken(kakugawari.chapters[2].steps).camera
    expect(camera).toMatchObject({ target: { css: expect.stringContaining('２二') } })
  })

  it('次の場面の最初の手で全体に引く。最初の場面は全体から始まるので引かない', () => {
    expect(video.chapters[0].steps[0].camera).toBeUndefined()
    for (const [i, chapter] of video.chapters.entries()) {
      if (i === 0 || chapter.steps[0].narration !== undefined) continue
      const zoomedBefore = firstSpoken(video.chapters[i - 1].steps).camera !== undefined
      expect(chapter.steps[0].camera).toBe(zoomedBefore ? 'reset' : undefined)
    }
  })

  it('動画の最後は全体に引いて終わる', () => {
    expect(video.chapters.at(-1)!.steps.at(-1)!.camera).toBe('reset')
  })

  it('カメラが動くのは、場面の最初の手と、読み上げの最初の手順だけ（最後の引きを除く）', () => {
    for (const chapter of video.chapters) {
      const start = chapter.steps.indexOf(firstSpoken(chapter.steps))
      const end = chapter === video.chapters.at(-1) ? chapter.steps.length - 1 : -1
      const others = chapter.steps.filter((_, j) => j !== 0 && j !== start && j !== end)
      expect(others.every((s) => s.camera === undefined)).toBe(true)
    }
  })
})

describe('指し手の種類ごとのクリック', () => {
  it('成る・成らないは確認の画面のボタンを押す', () => {
    const tactic = GUIDE_TACTICS.find((t) =>
      TACTIC_MOVES[t.id].slice(0, t.scenes.at(-1)!.ply).some((m) => m.endsWith('+'))
    )!
    const steps = tacticVideo(tactic).chapters.flatMap((c) => c.steps)
    const promote = steps.find(
      (s) =>
        s.action.type === 'click' && 'role' in s.action.target && s.action.target.name === '成る'
    )
    expect(promote).toBeDefined()
  })

  it('持ち駒を打つ手は、手番の側の駒台の駒を押してからマスを押す', () => {
    const tactic = GUIDE_TACTICS.find((t) =>
      TACTIC_MOVES[t.id].slice(0, t.scenes.at(-1)!.ply).some((m) => m.includes('*'))
    )
    if (!tactic) return
    const steps = tacticVideo(tactic)
      .chapters.flatMap((c) => c.steps)
      .map(css)
    const i = steps.findIndex((s) => s.includes('の持ち駒"] [aria-label^='))
    expect(i).toBeGreaterThanOrEqual(0)
    expect(steps[i + 1]).toMatch(/^\.board \[aria-label\^="/)
  })
})

describe('tacticGame は 0 手目（初期配置）も作れる', () => {
  it('0 手目は対局を始めただけの局面', () => {
    expect(tacticGame(TACTIC_MOVES.bougin, 0).game.kifu).toHaveLength(0)
  })
})

describe('動画の一覧', () => {
  it('戦法の一覧の順に並ぶ。まだ無い戦法には動画が無い', () => {
    const order = GUIDE_TACTICS.map((t) => t.id)
    expect(TACTIC_VIDEO_IDS).toEqual(order.filter((id) => TACTIC_VIDEO_IDS.includes(id)))
    expect(tacticVideoFor('bougin')?.id).toBe('tactic-bougin')
    expect(tacticVideoFor('onigoroshi')).toBeUndefined()
  })

  it('遊び方の動画に続けて、戦法の動画が並ぶ。id は重ならない', () => {
    const ids = allGuideVideos().map((v) => v.id)
    expect(ids).toContain('start-and-move')
    expect(ids.slice(-TACTIC_VIDEO_IDS.length)).toEqual(
      TACTIC_VIDEO_IDS.map((id) => `tactic-${id}`)
    )
    expect(new Set(ids).size).toBe(ids.length)
  })
})
