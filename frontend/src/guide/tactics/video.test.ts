import { describe, expect, it } from 'vitest'
import { buildScenario, tacticGame } from '../scenarios'
import type { GuideTarget, GuideVideo, GuideVideoStep } from '../types'
import { allGuideVideos } from '../videos'
import { GUIDE_TACTICS } from './content'
import { TACTIC_MOVES } from './sequences'
import { tacticVideo } from './video'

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

describe('カメラと赤枠（説明している手と、その周りに寄る。#196）', () => {
  const spokenOf = (steps: GuideVideoStep[]) => steps.filter((s) => s.narration !== undefined)
  const squaresOf = (target: GuideTarget | undefined): string[] =>
    target && 'css' in target ? (target.css.match(/[１-９][一二三四五六七八九]/g) ?? []) : []
  const file = (name: string) => '１２３４５６７８９'.indexOf(name[0])
  const rank = (name: string) => '一二三四五六七八九'.indexOf(name[1])
  /** 動画の手順を順にたどり、手順ごとの、寄っている範囲の隅（全体なら空）を返す */
  const played = (video: GuideVideo) => {
    let corners: string[] = []
    return video.chapters.flatMap((c) =>
      c.steps.map((step) => {
        if (step.camera === 'reset') corners = []
        else if (step.camera) corners = squaresOf(step.camera.target)
        return { step, corners }
      })
    )
  }
  const inside = (name: string, [a, b]: string[]) =>
    file(name) <= file(a) && file(name) >= file(b) && rank(name) >= rank(a) && rank(name) <= rank(b)
  const all = GUIDE_TACTICS.map(tacticVideo)

  it('寄るときはいつも 5×5 マスに 2 倍で寄る', () => {
    for (const { step, corners } of all.flatMap(played)) {
      if (step.camera === undefined || step.camera === 'reset') continue
      expect(step.camera.zoom).toBe(2)
      expect([file(corners[0]) - file(corners[1]), rank(corners[1]) - rank(corners[0])]).toEqual([
        4, 4
      ])
    }
  })

  it('読み上げる間は必ず赤枠があり、囲うマスは寄っている範囲の中にある', () => {
    for (const { step, corners } of all.flatMap(played)) {
      expect(step.marks !== undefined).toBe(step.narration !== undefined)
      if (corners.length === 0) continue
      for (const name of squaresOf(step.marks)) expect(inside(name, corners)).toBe(true)
    }
  })

  it('文で触れたマスを囲い、文が別のマスの話に移れば赤枠とカメラも移る', () => {
    // 「相手は３三に銀を上げて…」「銀を１五に出して、２四を攻める…」
    const scene = tacticVideo(bougin).chapters[6]
    const [first, second] = spokenOf(scene.steps)
    expect(squaresOf(first.marks)).toEqual(['３三'])
    expect(squaresOf(second.marks)).toEqual(['１五', '２四'])
    expect(second.camera).toBeDefined()
  })

  it('マスの名前がない文では、文に出てくる駒を囲う。離れていれば先に出てくる駒に寄る', () => {
    const { chapters } = tacticVideo(bougin)
    // 「棒銀は、飛車の前の歩を突く…」「この歩が攻めの通り道に…」
    const opening = spokenOf(chapters[0].steps).map((s) => squaresOf(s.marks))
    expect(opening).toEqual([['２八', '２六'], ['２六']])
    // 「相手が歩を打って飛車を追いました。」「飛車を２八に引いて…」
    const last = spokenOf(chapters.at(-1)!.steps).map((s) => squaresOf(s.marks))
    expect(last).toEqual([['２三'], ['２八']])
  })

  it('「飛車から遠く」「玉に近い」のような、場所を比べる相手の駒は囲わない', () => {
    const { chapters } = tacticVideo(GUIDE_TACTICS.find((t) => t.id === 'aifuribisha')!)
    const marksOf = (text: string) =>
      squaresOf(chapters.flatMap((c) => c.steps).find((s) => s.narration?.startsWith(text))?.marks)
    expect(marksOf('飛車から遠く')).toEqual(['２八'])
    expect(marksOf('後手の玉に近い')).not.toContain('８二')
  })

  it('「先手は飛車を…」のように指す側を言う文では、相手の飛車でなく、その側の飛車を囲う', () => {
    const marksOf = (id: string, text: string) => {
      const { chapters } = tacticVideo(GUIDE_TACTICS.find((t) => t.id === id)!)
      return squaresOf(
        chapters.flatMap((c) => c.steps).find((s) => s.narration?.startsWith(text))?.marks
      )
    }
    expect(marksOf('hidari-mino', '先手は飛車を動かさず')).toEqual(['２八'])
    expect(marksOf('ibisha-anaguma', '先手は居飛車のまま')).toEqual(['２八'])
  })

  it('マスも駒の名前もない文では、赤枠もカメラも前の文のまま', () => {
    // 「右側の銀を３八に動かします。」「ここから２筋へ向かいます。」
    const [first, second] = spokenOf(tacticVideo(bougin).chapters[2].steps)
    expect(squaresOf(first.marks)).toEqual(['３八'])
    expect(second.marks).toEqual(first.marks)
    expect(second.camera).toBeUndefined()
  })

  it('場面の最後の手は寄ってから指し、それより前の手は全体を映して指す', () => {
    const video = tacticVideo(bougin)
    const clicks = played(video).filter(({ step }) => step.action.type === 'click')
    // 2 つ目の場面（２五歩）: 後手の手は全体、先手の手は寄って指す
    expect(clicks.slice(2, 4).every((c) => c.corners.length === 0)).toBe(true)
    expect(clicks.slice(4, 6).every((c) => c.corners.length === 2)).toBe(true)
  })

  it('持ち駒だけの話は、全体を映して持ち駒を囲う', () => {
    const steps = all.flatMap(played)
    const hands = steps.filter(({ step }) => {
      const marks = step.marks
      return marks && 'css' in marks && marks.css.includes('持ち駒')
    })
    expect(hands.length).toBeGreaterThan(0)
    expect(hands.every((h) => h.corners.length === 0)).toBe(true)
  })

  it('動画の最後は全体に戻り、赤枠も消えている', () => {
    for (const video of all) {
      const last = played(video).at(-1)!
      expect(last.corners).toEqual([])
      expect(last.step.marks).toBeUndefined()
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
  it('遊び方の動画に続けて、全部の戦法の動画が一覧の順に並ぶ。id は重ならない', () => {
    const ids = allGuideVideos().map((v) => v.id)
    expect(ids).toContain('start-and-move')
    expect(ids.slice(-GUIDE_TACTICS.length)).toEqual(GUIDE_TACTICS.map((t) => `tactic-${t.id}`))
    expect(new Set(ids).size).toBe(ids.length)
  })
})
