import { describe, expect, it } from 'vitest'
import { GUIDE_CAMERA_MAX_ZOOM, GUIDE_CAMERA_MOVE_SECONDS } from '../../src/guide/config'
import {
  buildCameraFilter,
  CAMERA_DESIGN,
  cameraStateAt,
  checkCameraFraming,
  defaultZoom,
  type CameraRect,
  type TimelineCamera
} from './camera'

const MOVE = GUIDE_CAMERA_MOVE_SECONDS
const rect = (x: number, y: number, width: number, height: number): CameraRect => ({
  x,
  y,
  width,
  height
})
/** 中心 (640, 300) の 200×100 の対象 */
const target = rect(540, 250, 200, 100)

describe('defaultZoom', () => {
  it('小さい対象は上限（2 倍）にする', () => {
    expect(defaultZoom(rect(0, 0, 100, 50))).toBe(GUIDE_CAMERA_MAX_ZOOM)
  })

  it('画面いっぱいの対象は 1 倍にする', () => {
    expect(defaultZoom(rect(0, 0, 1280, 800))).toBe(1)
  })

  it('中間の対象は、幅と高さの小さいほうが画面の 6 割に収まる倍率にする', () => {
    // 幅 600 → 1280*0.6/600 = 1.28、高さ 300 → 800*0.6/300 = 1.6
    expect(defaultZoom(rect(0, 0, 600, 300))).toBeCloseTo(1.28, 6)
    // 高さが決め手: 幅 400 → 1.92、高さ 400 → 1.2
    expect(defaultZoom(rect(0, 0, 400, 400))).toBeCloseTo(1.2, 6)
  })
})

describe('cameraStateAt', () => {
  const cameras: TimelineCamera[] = [{ startMs: 1000, target, zoom: 2 }]

  it('最初は倍率 1 で全体を映す', () => {
    const state = cameraStateAt(cameras, 0)
    expect(state.zoom).toBe(1)
    expect(state.crop).toEqual(rect(0, 0, 1280, 800))
  })

  it('動き終わりで目標の倍率と中心になる', () => {
    const state = cameraStateAt(cameras, 1 + MOVE)
    expect(state.zoom).toBeCloseTo(2, 9)
    expect(state.crop.x + state.crop.width / 2).toBeCloseTo(640, 9)
    expect(state.crop.y + state.crop.height / 2).toBeCloseTo(300, 9)
    expect(state.crop.width).toBeCloseTo(640, 9)
    expect(state.crop.height).toBeCloseTo(400, 9)
    expect(cameraStateAt(cameras, 10).zoom).toBeCloseTo(2, 9)
  })

  it('動き始めと終わりで速さが 0（前後のごく近い時刻の差が非常に小さい）', () => {
    const h = 1e-4
    const startSpeed = Math.abs(cameraStateAt(cameras, 1 + h).zoom - cameraStateAt(cameras, 1).zoom)
    const endSpeed = Math.abs(
      cameraStateAt(cameras, 1 + MOVE).zoom - cameraStateAt(cameras, 1 + MOVE - h).zoom
    )
    // 速さが一定（1/1.2 ≒ 0.83 /秒 → 0.83e-4）より 2 桁以上小さい
    expect(startSpeed).toBeLessThan(1e-6)
    expect(endSpeed).toBeLessThan(1e-6)
    const midSpeed = Math.abs(
      cameraStateAt(cameras, 1 + MOVE / 2 + h).zoom - cameraStateAt(cameras, 1 + MOVE / 2).zoom
    )
    expect(midSpeed).toBeGreaterThan(1e-4)
  })

  it('途中で倍率が単調に増える', () => {
    let previous = 1
    for (let t = 1; t <= 1 + MOVE; t += 0.02) {
      const { zoom } = cameraStateAt(cameras, t)
      expect(zoom).toBeGreaterThanOrEqual(previous - 1e-12)
      previous = zoom
    }
  })

  it("'reset' で倍率 1・全体に戻る", () => {
    const withReset: TimelineCamera[] = [...cameras, { startMs: 4000, zoom: 1 }]
    const state = cameraStateAt(withReset, 4 + MOVE)
    expect(state.zoom).toBeCloseTo(1, 9)
    expect(state.crop.x).toBeCloseTo(0, 9)
    expect(state.crop.y).toBeCloseTo(0, 9)
  })

  it('画面の端に寄るときも、途中で止まったり急に動き出したりしない（#196）', () => {
    // 右下に寄る。拡大の中心（画面の同じ場所に映り続ける点）が、始めから終わりまで変わらない
    const cams: TimelineCamera[] = [
      { startMs: 0, target: rect(560, 420, 267, 294), zoom: 2, boardTop: 164 }
    ]
    const fixed = (t: number) => {
      const { crop } = cameraStateAt(cams, t)
      return [crop.x / (1280 - crop.width), crop.y / (800 - crop.height)]
    }
    const [x, y] = fixed(MOVE)
    for (let t = 0.05; t < MOVE; t += 0.05) {
      expect(fixed(t)[0]).toBeCloseTo(x, 6)
      expect(fixed(t)[1]).toBeCloseTo(y, 6)
    }
  })

  it('startMs が順不同でも、開始の順に扱う', () => {
    const a: TimelineCamera = { startMs: 1000, target, zoom: 2 }
    const b: TimelineCamera = { startMs: 4000, zoom: 1 }
    expect(cameraStateAt([b, a], 2.5)).toEqual(cameraStateAt([a, b], 2.5))
  })

  it('画面の端の対象でも、切り抜きが画面の外に出ない', () => {
    const corner: TimelineCamera[] = [{ startMs: 0, target: rect(0, 0, 100, 60), zoom: 2 }]
    const farCorner: TimelineCamera[] = [{ startMs: 0, target: rect(1180, 740, 100, 60), zoom: 2 }]
    for (const cams of [corner, farCorner]) {
      for (let t = 0; t <= 2; t += 0.05) {
        const { crop } = cameraStateAt(cams, t)
        expect(crop.x).toBeGreaterThanOrEqual(0)
        expect(crop.y).toBeGreaterThanOrEqual(0)
        expect(crop.x + crop.width).toBeLessThanOrEqual(1280 + 1e-9)
        expect(crop.y + crop.height).toBeLessThanOrEqual(800 + 1e-9)
      }
    }
    expect(cameraStateAt(corner, 2).crop.x).toBe(0)
    expect(cameraStateAt(farCorner, 2).crop.x).toBeCloseTo(640, 9)
  })
})

describe('buildCameraFilter', () => {
  it('fps・scale・zoompan・出力の大きさを持つ形になる', () => {
    const filter = buildCameraFilter([{ startMs: 1000, target, zoom: 2 }])
    expect(filter).toMatch(
      /^fps=25,scale=iw\*4:ih\*4:flags=bicubic,format=yuv444p,zoompan=z='.+':x='.+':y='.+':d=1:s=1280x800:fps=25$/
    )
  })

  it('式を計算すると、検査に使う cameraStateAt と同じ範囲になる', () => {
    const cams: TimelineCamera[] = [
      { startMs: 1000, target: rect(560, 420, 267, 294), zoom: 2, boardTop: 164 },
      { startMs: 3000, target: rect(300, 164, 267, 294), zoom: 2, boardTop: 164 },
      { startMs: 5000, zoom: 1 }
    ]
    const [, z, x, y] = buildCameraFilter(cams).match(/z='(.+)':x='(.+)':y='(.+)':d=/)!
    const evaluate = (expression: string, it: number): number =>
      new Function('it', 'clip', 'pow', 'cos', 'PI', `return ${expression}`)(
        it,
        (v: number, min: number, max: number) => Math.min(Math.max(v, min), max),
        Math.pow,
        Math.cos,
        Math.PI
      )
    for (let t = 0; t < 7; t += 0.1) {
      const { zoom, crop } = cameraStateAt(cams, t)
      expect(evaluate(z, t)).toBeCloseTo(zoom, 3)
      expect(evaluate(x, t)).toBeCloseTo(crop.x * 4, 1)
      expect(evaluate(y, t)).toBeCloseTo(crop.y * 4, 1)
    }
  })

  it('式はシングルクォートで囲まれ、引数に使う文字として安全（改行・二重引用符なし）', () => {
    const filter = buildCameraFilter([{ startMs: 0, target, zoom: 1.5 }])
    expect(filter.match(/'/g)?.length).toBe(6)
    expect(filter).not.toMatch(/[\n"]/)
  })
})

describe('checkCameraFraming', () => {
  // 字幕は盤の上に重ねるので、字幕の下端（captionBottom）より上に対象がかかると報告する
  const options = { durationSeconds: 10, telops: [], captionBottom: 110 }
  const good: TimelineCamera[] = [
    { startMs: 1000, target, zoom: 2 },
    { startMs: 5000, zoom: 1 }
  ]

  it('問題がなければ空', () => {
    expect(checkCameraFraming(good, options)).toEqual([])
  })

  it('開始の間隔が動きの秒数より短ければ、何秒かを書いて報告する', () => {
    const problems = checkCameraFraming(
      [
        { startMs: 1000, target, zoom: 2 },
        { startMs: 1500, zoom: 1 }
      ],
      options
    )
    expect(problems.some((p) => p.includes('1.50') && p.includes('重なり'))).toBe(true)
  })

  it('動き終わりが動画の長さを超えれば報告する', () => {
    const problems = checkCameraFraming([{ startMs: 9500, zoom: 1 }], options)
    expect(problems.some((p) => p.includes('9.50') && p.includes('動画の長さ'))).toBe(true)
  })

  it('倍率が範囲外なら報告する', () => {
    const tooBig = checkCameraFraming([{ startMs: 1000, target, zoom: 3 }, good[1]], options)
    expect(tooBig.some((p) => p.includes('倍率') && p.includes('3'))).toBe(true)
    const tooSmall = checkCameraFraming([{ startMs: 1000, target, zoom: 0.5 }, good[1]], options)
    expect(tooSmall.some((p) => p.includes('倍率') && p.includes('0.5'))).toBe(true)
  })

  it('対象がないのに倍率が 1 でなければ報告する', () => {
    const problems = checkCameraFraming([{ startMs: 1000, zoom: 1.5 }], options)
    expect(problems.some((p) => p.includes('対象') && p.includes('1.00'))).toBe(true)
  })

  it('対象が字幕の場所にかかれば、最初の時刻を 1 回だけ報告する', () => {
    // 倍率 1 では、y 50〜150 の対象が字幕の下端 110px より上にかかる
    const high = rect(500, 50, 200, 100)
    const problems = checkCameraFraming(
      [
        { startMs: 1000, target: high, zoom: 1 },
        { startMs: 5000, zoom: 1 }
      ],
      options
    )
    const hits = problems.filter((p) => p.includes('字幕'))
    expect(hits).toHaveLength(1)
    // 動き終わった時刻（1 秒 + 1.2 秒）の、次のコマで見つける
    expect(hits[0]).toMatch(/^2\.2\d 秒/)
  })

  it('字幕の下端は盤の上端から決まる値で判定する（下端より下なら通り、渡さなければ調べない）', () => {
    // 対象は y 400〜500。倍率 1 のまま映る
    const mid = rect(500, 400, 200, 100)
    const cameras: TimelineCamera[] = [
      { startMs: 1000, target: mid, zoom: 1 },
      { startMs: 5000, zoom: 1 }
    ]
    expect(checkCameraFraming(cameras, { ...options, captionBottom: 400 })).toEqual([])
    const problems = checkCameraFraming(cameras, { ...options, captionBottom: 401 })
    expect(problems.filter((p) => p.includes('字幕の下端（401px）'))).toHaveLength(1)
    expect(checkCameraFraming(cameras, { durationSeconds: 10, telops: [] })).toEqual([])
  })

  it('対象が画面の外にはみ出せば報告する（寄ったとき画面の端に切れる）', () => {
    // 倍率 2、対象は左端: 切り抜きは x=0 で中心が動かず、対象が画面の左半分に収まるはみ出しはない。
    // 幅の大きい対象を倍率 2 に指定すると、画面の外に出る
    const wide = rect(100, 200, 900, 100)
    const problems = checkCameraFraming(
      [
        { startMs: 1000, target: wide, zoom: 2 },
        { startMs: 5000, zoom: 1 }
      ],
      options
    )
    expect(problems.some((p) => p.includes('はみ出'))).toBe(true)
  })

  it('表示中のテロップと重なれば報告する。区間の外なら報告しない', () => {
    const telopRect = rect(400, 340, 480, 60)
    const overlapping = checkCameraFraming(good, {
      durationSeconds: 10,
      telops: [{ rect: telopRect, startSeconds: 2, endSeconds: 4 }]
    })
    expect(overlapping.some((p) => p.includes('テロップ'))).toBe(true)
    const outside = checkCameraFraming(good, {
      durationSeconds: 10,
      telops: [{ rect: telopRect, startSeconds: 5.5, endSeconds: 9 }]
    })
    // 5 秒から全体に戻る（対象なしのカメラ）ので、テロップとは比べない
    expect(outside.filter((p) => p.includes('テロップ'))).toEqual([])
  })

  it('最後の時刻で倍率が 1 でなければ、reset を促して報告する', () => {
    const problems = checkCameraFraming([good[0]], options)
    expect(problems.some((p) => p.includes('reset'))).toBe(true)
  })
})

describe('対象を字幕の下の場所の中央に映す（boardTop。#196）', () => {
  // 盤の上端 164 → 字幕の下端 156。場所の中央は (156 + 800) / 2 = 478。5×5 マスは 267×294
  const options = { durationSeconds: 9, telops: [], captionBottom: 156 }
  const area = (y: number): CameraRect => rect(400, y, 267, 294)
  const to = (y: number): TimelineCamera[] => [
    { startMs: 1000, target: area(y), zoom: 2, boardTop: 164 },
    { startMs: 5000, zoom: 1 }
  ]

  it('盤の中ほどの対象は、中心が 478px の高さに来る', () => {
    const { crop } = cameraStateAt(to(300), 3)
    expect((300 + 147 - crop.y) * 2).toBeCloseTo(478, 6)
  })

  it('盤のいちばん上（164〜）でも下（〜692）でも、2 倍で対象の全体が字幕の下に映る', () => {
    for (const y of [164, 398]) expect(checkCameraFraming(to(y), options)).toEqual([])
  })

  it('寄ったまま別の対象へ動ける（動いているあいだは、次の対象が画面の外でもよい）', () => {
    const pan = [...to(164).slice(0, 1), { ...to(398)[0], startMs: 3000 }, to(398)[1]]
    expect(checkCameraFraming(pan, options)).toEqual([])
  })
})

describe('CAMERA_DESIGN', () => {
  it('計算方法の版を持つ（計算を変えたら上げ、カメラのある動画を作り直す）', () => {
    expect(CAMERA_DESIGN.version).toBe(6)
  })
})
