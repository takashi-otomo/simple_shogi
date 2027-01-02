import { Bone, Euler, Quaternion, Vector3, type Object3D } from 'three'

interface Rest {
  readonly turn: Quaternion
  readonly place: Vector3
}

/** モデルの中での、骨の位置と向き */
export interface Pose {
  readonly at: Vector3
  readonly turn: Quaternion
}

const isBone = (object: Object3D | null): object is Bone => object instanceof Bone

/** 骨の組。名前は VRM の人型で、髪・布・胸の骨は J_ で始まる。休めの姿勢では、どの骨も回っていない */
export class Skeleton {
  private readonly bones = new Map<string, Bone>()
  private readonly rests = new Map<Bone, Rest>()

  constructor(root: Object3D) {
    root.traverse((object) => {
      if (!isBone(object)) return
      this.bones.set(object.name, object)
      this.rests.set(object, {
        turn: object.quaternion.clone(),
        place: object.position.clone()
      })
    })
  }

  get names(): readonly string[] {
    return [...this.bones.keys()]
  }

  find(name: string): Bone | undefined {
    return this.bones.get(name)
  }

  get(name: string): Bone {
    const bone = this.bones.get(name)
    if (!bone) throw new Error(`骨がない: ${name}`)
    return bone
  }

  /** 親から見た、休めの位置 */
  placeOf(bone: Bone): Vector3 {
    return this.rests.get(bone)!.place
  }

  /** 休めの姿勢での、モデルの中の位置 */
  restPoint(bone: Bone): Vector3 {
    const point = new Vector3()
    for (let b: Object3D | null = bone; isBone(b); b = b.parent) point.add(this.placeOf(b))
    return point
  }

  /** 休めの姿勢に戻す */
  reset() {
    for (const [bone, { turn, place }] of this.rests) {
      bone.quaternion.copy(turn)
      bone.position.copy(place)
    }
  }

  /** いまの位置と向き */
  poseOf(bone: Bone): Pose {
    const at = new Vector3()
    const turn = new Quaternion()
    for (let b: Object3D | null = bone; isBone(b); b = b.parent) {
      at.applyQuaternion(b.quaternion).add(b.position)
      turn.premultiply(b.quaternion)
    }
    return { at, turn }
  }

  /** いまの向きに、回転（ラジアン）を足す。ない骨なら、何もしない */
  turn(name: string, x: number, y: number, z: number) {
    this.find(name)?.quaternion.multiply(turnBy(x, y, z))
  }
}

/** 前へ倒す・左へ回す・左へ傾ける、の順に回す（ラジアン） */
export const turnBy = (x: number, y = 0, z = 0) =>
  new Quaternion().setFromEuler(new Euler(x, y, z, 'YXZ'))

/** 縦の軸まわりの回転だけを取り出す */
export const yawOf = ({ y, w }: Quaternion) => new Quaternion(0, y, 0, w).normalize()
