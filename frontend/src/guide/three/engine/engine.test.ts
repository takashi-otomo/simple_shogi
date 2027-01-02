import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import type { Camera } from '../../fullbody/engine/Camera'
import { armTurns, REST_ARM, SIDES } from './arms'
import { MOVES, type MoveName } from './gestures'
import { Mover } from './Mover'
import { Performer } from './Performer'
import { Postures } from './postures'
import type { Skeleton } from './Skeleton'
import { Skirt } from './Skirt'
import { Sway } from './Sway'
import { testSkeleton } from './testSkeleton'

const STEP = 1 / 60
const names = Object.keys(MOVES) as MoveName[]
const at = (skeleton: Skeleton, name: string) => skeleton.poseOf(skeleton.get(name)).at
const restAt = (skeleton: Skeleton, name: string) => skeleton.restPoint(skeleton.get(name))

/** 動きを通して行い、1 コマごとに調べる */
function play(name: MoveName, check: (skeleton: Skeleton, seconds: number, air: number) => void) {
  const skeleton = testSkeleton()
  const mover = new Mover(skeleton)
  for (let t = 0; t <= mover.secondsOf(name); t += STEP) {
    skeleton.reset()
    mover.apply(name, t, 1)
    check(skeleton, t, mover.airOf(name, t))
  }
}

describe('姿勢のつなぎ', () => {
  it.each(names)('%s: 立ち姿で終わる。床から跳び出す動きのほかは、立ち姿で始まる', (name) => {
    const postures = new Postures(MOVES[name])
    const times = name.startsWith('leap') ? [postures.seconds] : [0, postures.seconds]
    for (const time of times) {
      const { hip, foot, heel } = postures.at(time)
      for (const value of [...hip, ...foot, heel]) expect(value).toBeCloseTo(0, 6)
    }
  })

  it.each(names)('%s: どこにも飛びがない', (name) => {
    const postures = new Postures(MOVES[name])
    let before = postures.at(0)
    for (let t = 0; t <= postures.seconds; t += 1 / 240) {
      const now = postures.at(t)
      for (const side of ['left', 'right'] as const)
        for (const i of [0, 1])
          // 1/240 秒に 6 度まで（1440 度/秒）
          expect(Math.abs(now[side].upper[i] - before[side].upper[i])).toBeLessThan(6)
      before = now
    }
  })
})

describe('体の動き', () => {
  it.each(names)('%s: 床に着いている間は、足が床にもぐらず、宙にも浮かない', (name) => {
    play(name, (skeleton, _, air) => {
      for (const { side } of SIDES) {
        const toes = at(skeleton, `${side}Toes`).y - restAt(skeleton, `${side}Toes`).y
        expect(toes).toBeGreaterThan(air - 0.01)
      }
      if (air > 0) return
      const lowest = Math.min(...SIDES.map(({ side }) => at(skeleton, `${side}Toes`).y))
      expect(lowest - restAt(skeleton, 'leftToes').y).toBeLessThan(0.01)
    })
  })

  it('跳ぶ高さは、重力どおりの放物線になる', () => {
    const mover = new Mover(testSkeleton())
    const [[start, speed]] = MOVES.leap.hops!
    const top = start + speed / 9.8
    expect(mover.airOf('leap', top)).toBeCloseTo(speed ** 2 / (2 * 9.8), 2)
    expect(mover.airOf('leap', start)).toBe(0)
  })

  it('骨の長さは、どの動きでも変わらない', () => {
    play('joy', (skeleton) => {
      for (const { side } of SIDES) {
        const arm = at(skeleton, `${side}UpperArm`).distanceTo(at(skeleton, `${side}LowerArm`))
        expect(arm).toBeCloseTo(skeleton.placeOf(skeleton.get(`${side}LowerArm`)).length(), 6)
      }
    })
  })
})

describe('腕と肩', () => {
  const elbowFor = (raise: number, side: (typeof SIDES)[number]) => {
    const skeleton = testSkeleton()
    const arm = { ...REST_ARM, upper: [raise, 0] as const }
    const chest = skeleton.poseOf(skeleton.get('upperChest')).turn
    for (const [bone, turn] of armTurns(skeleton, chest, side, arm))
      skeleton.find(bone)?.quaternion.copy(turn)
    const shoulder = at(skeleton, `${side.side}UpperArm`)
    return {
      toElbow: at(skeleton, `${side.side}LowerArm`).sub(shoulder).normalize(),
      lifted: shoulder.y - restAt(skeleton, `${side.side}UpperArm`).y
    }
  }

  it.each(SIDES)('$side: 書いた角度のとおりに上がる', (side) => {
    for (const raise of [10, 60, 120, 170]) {
      const { toElbow } = elbowFor(raise, side)
      const down = (toElbow.angleTo(new Vector3(0, -1, 0)) * 180) / Math.PI
      expect(down).toBeCloseTo(raise, 3)
      expect(Math.sign(toElbow.x)).toBe(side.sign)
    }
  })

  it.each(SIDES)('$side: 腕を高く上げるほど、肩も上がる。下ろしていれば上がらない', (side) => {
    const [low, middle, high] = [10, 90, 170].map((raise) => elbowFor(raise, side).lifted)
    expect(low).toBeLessThan(0.004)
    expect(middle).toBeGreaterThan(low)
    expect(high).toBeGreaterThan(middle)
    expect(high).toBeLessThan(0.06)
  })
})

describe('揺れ', () => {
  it('立ち止まっていれば、胸は休めの所で静まる', () => {
    const skeleton = testSkeleton()
    const sway = new Sway(skeleton)
    const bust = skeleton.get('J_bust_L')
    for (let t = 0; t < 4; t += STEP) {
      skeleton.reset()
      sway.step(STEP)
    }
    expect(bust.position.distanceTo(skeleton.placeOf(bust))).toBeLessThan(0.0005)
  })

  it('跳ぶと胸が遅れて動き、左右で同じだけ動く', () => {
    const skeleton = testSkeleton()
    const mover = new Mover(skeleton)
    const sway = new Sway(skeleton)
    let most = 0
    for (let t = 0; t < mover.secondsOf('leap'); t += STEP) {
      skeleton.reset()
      mover.apply('leap', t, 1)
      sway.step(STEP)
      const [left, right] = ['J_bust_L', 'J_bust_R'].map((name) => {
        const bone = skeleton.get(name)
        return bone.position.distanceTo(skeleton.placeOf(bone))
      })
      most = Math.max(most, left, right)
    }
    expect(most).toBeGreaterThan(0.003)
    expect(most).toBeLessThan(0.06)
  })

  it('立ち止まっていれば、スカートは元の形のまま', () => {
    const skeleton = testSkeleton()
    const skirt = new Skirt(skeleton)
    for (let t = 0; t < 2; t += STEP) {
      skeleton.reset()
      skirt.step(STEP)
    }
    for (const name of skeleton.names.filter((each) => each.startsWith('J_skirt')))
      expect(at(skeleton, name).distanceTo(restAt(skeleton, name))).toBeLessThan(0.01)
  })
})

describe('案内の動き', () => {
  /** 画角だけを持つ、描かないカメラ */
  const cameraOf = (name: 'stand' | 'bust') =>
    ({ name, toPicture: () => [400, -900], directionTo: () => [0.5, 0] }) as unknown as Camera

  const performerOf = (view: 'stand' | 'bust') => {
    const skeleton = testSkeleton()
    const person = { eye: 1.52, short: false }
    return { skeleton, performer: new Performer(skeleton, cameraOf(view), person, () => {}) }
  }
  const run = (performer: Performer, seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      performer.step(STEP)
      each?.()
    }
  }

  it('話す間だけ口が動く', () => {
    const { performer } = performerOf('bust')
    const open = () =>
      Math.max(...['aa', 'ih', 'ou', 'ee', 'oh'].map((vowel) => performer.morphs[vowel]))
    let most = 0
    performer.lips.speak('こんにちわ。', 1)
    run(performer, 1, () => (most = Math.max(most, open())))
    expect(most).toBeGreaterThan(0.3)
    performer.lips.hush()
    run(performer, 1)
    expect(open()).toBeLessThan(0.05)
  })

  it('沈んでいる間に画角を替え、出終えたら知らせる', () => {
    const { performer } = performerOf('stand')
    let done = false
    performer.enter('stand', true, () => (done = true))
    expect(performer.ride).toBeLessThan(-1)
    run(performer, 1.5)
    expect(done).toBe(true)
    expect(performer.ride).toBe(0)
  })

  it('身ぶりのあと、腕は下ろした所へ戻る', () => {
    const { skeleton, performer } = performerOf('stand')
    const hand = () => at(skeleton, 'leftHand').y
    run(performer, 1)
    const resting = hand()
    performer.act('showR')
    let highest = -Infinity
    run(performer, 8, () => (highest = Math.max(highest, hand())))
    expect(highest).toBeGreaterThan(resting + 0.1)
    expect(hand()).toBeCloseTo(resting, 1)
  })
})
