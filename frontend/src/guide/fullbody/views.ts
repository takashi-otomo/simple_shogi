/** 絵の中の範囲 [左, 上, 幅, 高さ] */
export type View = readonly [number, number, number, number]

/** 描く所の大きさと、その中にある小さな枠の場所（CSS の px） */
export interface Layout {
  width: number
  height: number
  box: { x: number; y: number; width: number; height: number }
}

/** 案内役の、どこを映すか。単位は絵の px */
export interface Framing {
  /** 体の中心と足もと */
  center: number
  feet: number
  /** 全身のときに映す高さ */
  height: number
  /** バストアップで、枠に映す範囲の上の端と幅 */
  bust: { top: number; width: number }
}

/** ナルの絵（1536 × 1536）。頭の上は、跳ぶ分（172）をあける */
export const NARU_FRAMING: Framing = {
  center: 766,
  feet: 1500,
  height: 1640,
  bust: { top: 62, width: 330 }
}

/** 枠の中にバストアップが収まる画角。枠の外は clip-path で隠す */
export function bustView({ width, height, box }: Layout, { center, bust }: Framing): View {
  const scale = bust.width / box.width
  return [
    center - (box.x + box.width / 2) * scale,
    bust.top - box.y * scale,
    width * scale,
    height * scale
  ]
}

/** 足もとを下の端に、体の中心を枠の中心にそろえた、全身の画角 */
export function standView({ width, height, box }: Layout, framing: Framing): View {
  const scale = framing.height / height
  return [
    framing.center - (box.x + box.width / 2) * scale,
    framing.feet - framing.height,
    width * scale,
    framing.height
  ]
}
