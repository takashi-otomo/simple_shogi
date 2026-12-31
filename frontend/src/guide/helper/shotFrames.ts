/** 図の中の位置（1440×900 の画像の画素） */
export interface ShotFrame {
  x: number
  y: number
  width: number
  height: number
}

/** 案内役が説明する図と、番号ごとの枠。画像の赤枠と同じ位置（helper-frames.test.ts で確かめる） */
export const SHOT_FRAMES: Readonly<Record<string, readonly ShotFrame[]>> = {
  'start-dialog': [
    { x: 401, y: 283, width: 638, height: 118 },
    { x: 401, y: 410, width: 315, height: 100 },
    { x: 724, y: 410, width: 315, height: 100 }
  ],
  'drop-select': [
    { x: 613, y: 795, width: 49, height: 42 },
    { x: 535, y: 459, width: 61, height: 68 }
  ]
}
