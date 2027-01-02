import { Bone } from 'three'
import { Skeleton } from './Skeleton'

type Place = readonly [number, number, number]

/** テスト用の骨の組。寸法は、ふつうの体格の人（m） */
export function testSkeleton(): Skeleton {
  const bones = new Map<string, Bone>()
  const add = (name: string, parent: string | null, place: Place) => {
    const bone = new Bone()
    bone.name = name
    bone.position.set(...place)
    bones.set(name, bone)
    if (parent) bones.get(parent)!.add(bone)
  }
  add('hips', null, [0, 0.965, 0])
  add('spine', 'hips', [0, 0.1, 0])
  add('chest', 'spine', [0, 0.1, 0])
  add('upperChest', 'chest', [0, 0.12, 0])
  add('neck', 'upperChest', [0, 0.115, 0])
  add('head', 'neck', [0, 0.066, 0])
  for (const [side, key, x] of [
    ['left', 'L', 1],
    ['right', 'R', -1]
  ] as const) {
    add(`${side}Shoulder`, 'upperChest', [x * 0.022, 0.078, 0])
    add(`${side}UpperArm`, `${side}Shoulder`, [x * 0.104, -0.03, 0])
    add(`${side}LowerArm`, `${side}UpperArm`, [x * 0.08, -0.19, 0])
    add(`${side}Hand`, `${side}LowerArm`, [x * 0.1, -0.18, 0.02])
    add(`${side}UpperLeg`, 'hips', [x * 0.09, -0.04, 0])
    add(`${side}LowerLeg`, `${side}UpperLeg`, [x * 0.015, -0.335, 0.012])
    add(`${side}Foot`, `${side}LowerLeg`, [x * 0.026, -0.42, -0.032])
    add(`${side}Toes`, `${side}Foot`, [0, -0.07, 0.1])
    add(`J_bust_${key}`, 'upperChest', [x * 0.06, -0.028, 0.043])
    add(`J_hair_${key}1`, 'head', [x * 0.1, 0.13, 0])
    for (const i of [2, 3, 4]) add(`J_hair_${key}${i}`, `J_hair_${key}${i - 1}`, [0, -0.045, 0])
  }
  const columns = 12
  for (let c = 0; c < columns; c++) {
    const angle = (c / columns) * 2 * Math.PI
    const [x, z] = [Math.sin(angle), Math.cos(angle)]
    add(`J_skirt${c}_1`, 'hips', [x * 0.11, 0.085, z * 0.1])
    for (const i of [2, 3, 4, 5])
      add(`J_skirt${c}_${i}`, `J_skirt${c}_${i - 1}`, [x * 0.035, -0.1, z * 0.035])
  }
  return new Skeleton(bones.get('hips')!)
}
