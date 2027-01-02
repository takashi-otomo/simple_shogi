/** 絵の中の範囲 [左, 上, 幅, 高さ] */
export type View = readonly [number, number, number, number]

/** 描く所の大きさと、その中にある小さな枠の場所（CSS の px） */
export interface Layout {
  width: number
  height: number
  box: { x: number; y: number; width: number; height: number }
}

/** 絵（1536 × 1536）の中の、体の中心と足もと */
const CENTER = 766
export const FEET = 1500
/** 全身のときに映す高さ。頭の上は、跳ぶ分（172）をあける */
const STAND_HEIGHT = 1640
/** バストアップで、枠に映す範囲の上の端と幅 */
const BUST = { top: 62, width: 330 }

/** 枠の中にバストアップが収まる画角。枠の外は clip-path で隠す */
export function bustView({ width, height, box }: Layout): View {
  const scale = BUST.width / box.width
  return [
    CENTER - (box.x + box.width / 2) * scale,
    BUST.top - box.y * scale,
    width * scale,
    height * scale
  ]
}

/** 足もとを下の端に、体の中心を枠の中心にそろえた、全身の画角 */
export function standView({ width, height, box }: Layout): View {
  const scale = STAND_HEIGHT / height
  return [
    CENTER - (box.x + box.width / 2) * scale,
    FEET - STAND_HEIGHT,
    width * scale,
    STAND_HEIGHT
  ]
}
