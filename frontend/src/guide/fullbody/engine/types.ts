export type Point = readonly [number, number]
/** [左, 上, 幅, 高さ] */
export type Rect = readonly [number, number, number, number]
/** [左, 上, 右, 下] */
export type Edges = readonly [number, number, number, number]
export type Side = 'L' | 'R'

/** 身ぶりで動かす角度。腕は、外へ上げる向きを正にする */
export const ANGLES = [
  'rootR',
  'spineR',
  'chestR',
  'neckR',
  'headR',
  'armLU',
  'armLF',
  'handL',
  'armRU',
  'armRF',
  'handR'
] as const
export type Angle = (typeof ANGLES)[number]

/** 身ぶりで動かす値。角度のほかは、腰の位置・顔の向き・前かがみ */
export const CONTROLS = [...ANGLES, 'rootX', 'rootY', 'yaw', 'pitch', 'bow'] as const
export type Control = (typeof CONTROLS)[number]

/** 骨に伝える値。身ぶりの値に、肩・足・跳ねた高さを足したもの */
export type Channel =
  Control | 'shL' | 'shR' | 'hop' | 'footLX' | 'footLY' | 'footLR' | 'footRX' | 'footRY' | 'footRR'
export type Channels = Partial<Record<Channel, number>>

/** 値に、決まった割合を掛けて足す */
type Mix = readonly (readonly [Channel, number])[]

export interface Bone {
  readonly id: string
  readonly parent?: string
  /** 脚: 先を、この骨（足）の先に合わせて、向きと長さを変える */
  readonly aim?: string
  readonly a: Point
  readonly b: Point
  /** 網の重みを決めるときの線。省けば a から b */
  readonly seed?: readonly Point[]
  /** 骨が受け持つ太さ */
  readonly r: number
  /** となりの骨との境目をなじませる幅 */
  readonly blend?: number
  /** 回る軸。省けば a */
  readonly pivot?: Point
  readonly rot?: Mix
  readonly tx?: Mix
  readonly ty?: Mix
}

export interface Part {
  readonly id: string
  readonly img: string
  /** 小さいほど奥 */
  readonly z: number
  /** 付いていく骨 */
  readonly bones: readonly string[]
  /** このパーツと、ひとつの網のように動く */
  readonly follow?: string
  /** 上の端を、このパーツの動きにそろえる（三つ編みのつけ根） */
  readonly joint?: { readonly part: string; readonly y: Point }
  /** 手を開いているとき・下ろしているときだけ描く */
  readonly show?: 'open' | 'rest'
}

/** 付け根の動きを、ばねで遅れて追う所（髪・裾）。範囲は、折れ線（chain と太さ r）か四角（box） */
export type Soft = {
  readonly part: string
  readonly on: readonly string[]
  readonly bone: string
  readonly anchor: Point
  /** ばねの硬さと、揺れの止まりやすさ */
  readonly k: number
  readonly c: number
  readonly gain: number
  readonly gainY?: number
  /** 横の揺れの上限 */
  readonly max: number
} & (
  | { readonly chain: readonly Point[]; readonly r: number; readonly box?: undefined }
  | { readonly box: Edges; readonly chain?: undefined }
)

export const MOUTHS = ['a', 'i', 'u', 'e', 'o', 'joy'] as const
export type Mouth = (typeof MOUTHS)[number]
export type Eyes = 'half' | 'closed' | 'joy'

export interface Face {
  /** 顔を描いたパーツ */
  readonly part: string
  readonly center: Point
  readonly radius: Point
  /** 目と口を描き直す範囲 */
  readonly rect: Rect
  /** 差し替える絵のふちをぼかす幅 */
  readonly feather: number
  /** 顔の向きの効き具合 */
  readonly turn: { readonly yaw: number; readonly pitch: number }
  readonly eyes: readonly Edges[]
  readonly painted: {
    readonly eyes: Readonly<Record<Eyes, string>>
    readonly mouthBox: Edges
    readonly mouths: Readonly<Record<Mouth, string>>
  }
}

/** 胸のやわらかい部分 */
export interface SwayFigure {
  readonly adult: true
  readonly softness: number
  readonly damping: number
  /** 1 m が、絵の何画素か */
  readonly scale: number
  readonly tips: Readonly<Record<Side, Point>>
  readonly origin: Point
  readonly on: readonly string[]
  readonly part: string
}

export interface Figure {
  /** 元の絵の一辺 */
  readonly size: number
  /** 網の目の大きさ */
  readonly cell: number
  readonly blend: number
  /** 体重移動。腰の横の動き・傾き・背骨で打ち消す割合・沈む深さ */
  readonly stance: {
    readonly shift: number
    readonly tilt: number
    readonly spine: number
    readonly bob: number
  }
  /** 広げた姿から、立ち姿へ戻す分。角度は度 */
  readonly pose: Readonly<Channels>
  readonly bones: readonly Bone[]
  readonly parts: readonly Part[]
  readonly face: Face
  readonly soft: readonly Soft[]
  readonly sway: SwayFigure
}
