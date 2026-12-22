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

describe('defaultZoom: 盤の上端があるとき（字幕を盤の上に重ねる。#99）', () => {
  it('盤の下の方に寄るときは、対象の下端（と余白）が画面に映る倍率に抑える', () => {
    // 盤の上端 160、対象は下の方（y=640〜700）。上限なしなら 2 倍だが、盤の上端を保つと下にはみ出す
    const target = rect(900, 640, 60, 60)
    const zoom = defaultZoom(target, 160)
    expect(zoom).toBeLessThan(GUIDE_CAMERA_MAX_ZOOM)
    const shownBottom = (700 + 800 * 0.05 - 160 * (1 - 1 / zoom)) * zoom
    expect(shownBottom).toBeLessThanOrEqual(800 + 1e-6)
  })

  it('対象が盤の上の方なら、上限に掛からず今までと同じ', () => {
    const target = rect(900, 200, 60, 60)
    expect(defaultZoom(target, 160)).toBe(defaultZoom(target))
  })
})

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

  it('最初は倍率 1・中心 (640, 400)・全体を映す', () => {
    const state = cameraStateAt(cameras, 0)
    expect(state.zoom).toBe(1)
    expect(state.centerX).toBe(640)
    expect(state.centerY).toBe(400)
    expect(state.crop).toEqual(rect(0, 0, 1280, 800))
  })

  it('動き終わりで目標の倍率と中心になる', () => {
    const state = cameraStateAt(cameras, 1 + MOVE)
    expect(state.zoom).toBeCloseTo(2, 9)
    expect(state.centerX).toBeCloseTo(640, 9)
    expect(state.centerY).toBeCloseTo(300, 9)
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
    // 速さが一定（1/0.8 ≒ 1.25 /秒 → 1.25e-4）より 2 桁以上小さい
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

  it("'reset' で倍率 1・中心 (640, 400) に戻る", () => {
    const withReset: TimelineCamera[] = [...cameras, { startMs: 4000, zoom: 1 }]
    const state = cameraStateAt(withReset, 4 + MOVE)
    expect(state.zoom).toBeCloseTo(1, 9)
    expect(state.centerX).toBeCloseTo(640, 9)
    expect(state.centerY).toBeCloseTo(400, 9)
    expect(state.crop.y).toBeCloseTo(0, 9)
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
      /^fps=25,scale=iw\*4:ih\*4:flags=bicubic,zoompan=z='.+':x='.+':y='.+':d=1:s=1280x800:fps=25$/
    )
  })

  it('カメラ 1 つ: 開始時刻・動きの秒数・倍率・中心が式に入り、zoompan の入力時刻 it を使う', () => {
    const filter = buildCameraFilter([{ startMs: 1500, target, zoom: 2 }])
    expect(filter).toContain('it')
    expect(filter).toContain('1.500')
    expect(filter).toContain('0.800')
    expect(filter).toContain('cos(PI*')
    expect(filter).toContain('clip(')
    // 倍率の差 2 - 1 = 1、中心 y の差 300 - 400 = -100（広げた分 ×4 は x・y の式側）
    expect(filter).toContain('1.000*')
    expect(filter).toContain('-100.000')
  })

  it('カメラ 2 つ: 2 つの開始時刻が式に入り、2 つめは直前との差を使う', () => {
    const filter = buildCameraFilter([
      { startMs: 1000, target, zoom: 2 },
      { startMs: 4000, zoom: 1 }
    ])
    expect(filter).toContain('1.000')
    expect(filter).toContain('4.000')
    // 2 つめ（reset）の倍率の差は 1 - 2 = -1
    expect(filter).toContain('-1.000')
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
    expect(hits[0]).toContain('1.00')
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

describe('盤の上端を字幕より下に保つ（boardTop。字幕を盤の上に重ねる。#99）', () => {
  // 盤の上端 164、7七の歩（中心 542, 456.5）に 1.5 倍で寄る。字幕は盤の上端のすぐ上に置かれる
  const pawn = rect(518, 430, 48, 53)
  const withBoard: TimelineCamera[] = [
    { startMs: 1000, target: pawn, zoom: 1.5, boardTop: 164 },
    { startMs: 5000, zoom: 1 }
  ]
  const settled = 1 + MOVE + 0.5
  /** 盤の上端を記録していないカメラ */
  const withoutBoard = (): TimelineCamera[] =>
    withBoard.map((camera) => ({
      startMs: camera.startMs,
      target: camera.target,
      zoom: camera.zoom
    }))

  it('寄ったとき、切り抜きの上端を「盤の上端 ×（1 − 1/倍率）」以下にし、拡大した盤の上端が元の位置に来る', () => {
    const { crop, zoom } = cameraStateAt(withBoard, settled)
    expect(zoom).toBeCloseTo(1.5, 6)
    expect(crop.y).toBeCloseTo(164 * (1 - 1 / 1.5), 6)
    expect((164 - crop.y) * (1280 / crop.width)).toBeCloseTo(164, 6)
  })

  it('動いている途中も、拡大した盤の上端が元の位置より上に出ない', () => {
    for (let t = 1; t <= 1 + MOVE; t += 0.04) {
      const { crop } = cameraStateAt(withBoard, t)
      expect((164 - crop.y) * (1280 / crop.width)).toBeGreaterThanOrEqual(164 - 1e-6)
    }
  })

  it('boardTop がなければ、これまでどおり対象を中心にする', () => {
    const plain = withoutBoard()
    expect(cameraStateAt(plain, settled).crop.y).toBeCloseTo(456.5 - 800 / 1.5 / 2, 6)
  })

  it('FFmpeg の式にも同じ上限が入り、boardTop がなければ入らない', () => {
    expect(buildCameraFilter(withBoard)).toContain('min(')
    expect(buildCameraFilter(withBoard)).toContain(String((164 * 4).toFixed(3)))
    expect(buildCameraFilter(withoutBoard())).not.toContain('min(')
  })

  it('検査も同じ切り抜きで行う（対象は画面の中に映り、字幕にもかからない）', () => {
    expect(
      checkCameraFraming(withBoard, { durationSeconds: 8, telops: [], captionBottom: 156 })
    ).toEqual([])
  })
})

describe('CAMERA_DESIGN', () => {
  it('計算方法の版を持つ（計算を変えたら上げ、カメラのある動画を作り直す）', () => {
    expect(CAMERA_DESIGN.version).toBe(4)
  })
})
