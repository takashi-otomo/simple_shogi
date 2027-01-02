import { Quaternion, Vector3 } from 'three'
import { RAD } from '../../fullbody/engine/geometry'
import type { Skeleton } from './Skeleton'

/**
 * 腕の向き。角度は度で、[上げる, 前へ] の順に書く。
 * 上げる: 0 = 真下、90 = 水平、180 = 真上。前へ: 0 = 真横、90 = 正面、90 を超えると内側
 */
export interface Arm {
  readonly upper: readonly [number, number]
  readonly fore: readonly [number, number]
  /** 手のひらの回し */
  readonly twist: number
  /** 指の曲げ（0〜1）。人差し指だけは別にできる */
  readonly curl: number
  readonly index: number
}

export const REST_ARM: Arm = { upper: [20, 20], fore: [16, 50], twist: 0, curl: 0.25, index: 0.25 }

/** 人物の左手は、向かって右にある */
export const SIDES = [
  { side: 'left', sign: 1 },
  { side: 'right', sign: -1 }
] as const
export type SideName = (typeof SIDES)[number]['side']

/** 付け根から先へ、指の節ごとの曲がる角度（度） */
const KNUCKLES = { Proximal: 60, Intermediate: 70, Distal: 45 }

/** 肩甲上腕リズム: 腕を 30 度より上げると、肩も一緒に上がる（度） */
function shoulderLift(raise: number): number {
  const over = raise - 30
  return Math.min(24, 0.17 * 0.5 * (over + Math.sqrt(over * over + 120)))
}

const direction = ([raise, forward]: Arm['upper'], sign: number) =>
  new Vector3(
    sign * Math.sin(raise * RAD) * Math.cos(forward * RAD),
    -Math.cos(raise * RAD),
    Math.sin(raise * RAD) * Math.sin(forward * RAD)
  )

/** base の向きから、休めで rest を向く骨を、ひねりを最小にして to へ向け、to のまわりに twist だけ回す */
const aim = (base: Quaternion, rest: Vector3, to: Vector3, twist: number) =>
  new Quaternion()
    .setFromAxisAngle(to, twist)
    .multiply(
      new Quaternion().setFromUnitVectors(rest.clone().normalize().applyQuaternion(base), to)
    )
    .multiply(base)

/**
 * 肩から指先までの、親から見た向き。ひねりは、二の腕・前腕・手に分ける。
 * chest は胸の骨の向き、shrug は息などで肩だけが上がる分（ラジアン）
 */
export function armTurns(
  skeleton: Skeleton,
  chest: Quaternion,
  { side, sign }: (typeof SIDES)[number],
  { upper, fore, twist, curl, index }: Arm,
  shrug = 0
): Map<string, Quaternion> {
  const shoulder = new Quaternion().setFromAxisAngle(
    new Vector3(0, 0, 1),
    sign * (shoulderLift(upper[0]) * RAD + shrug)
  )
  const turned = -sign * twist * RAD
  const shoulderTurn = chest.clone().multiply(shoulder)
  const toElbow = direction(upper, sign).applyQuaternion(chest)
  const toHand = direction(fore, sign).applyQuaternion(chest)
  const placeOf = (name: string) => skeleton.placeOf(skeleton.get(side + name))
  const upperTurn = aim(shoulderTurn, placeOf('LowerArm'), toElbow, turned * 0.25)
  const foreTurn = aim(upperTurn, placeOf('Hand'), toHand, turned * 0.4)
  const handTurn = new Quaternion().setFromAxisAngle(toHand, turned * 0.35).multiply(foreTurn)
  const inside = (parent: Quaternion, turn: Quaternion) => parent.clone().invert().multiply(turn)
  const turns = new Map([
    [`${side}Shoulder`, shoulder],
    [`${side}UpperArm`, inside(shoulderTurn, upperTurn)],
    [`${side}LowerArm`, inside(upperTurn, foreTurn)],
    [`${side}Hand`, inside(foreTurn, handTurn)]
  ])
  for (const finger of ['Index', 'Middle', 'Ring', 'Little'])
    for (const [knuckle, angle] of Object.entries(KNUCKLES)) {
      const bend = (finger === 'Index' ? index : curl) * angle * RAD
      turns.set(
        side + finger + knuckle,
        new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -sign * bend)
      )
    }
  return turns
}
