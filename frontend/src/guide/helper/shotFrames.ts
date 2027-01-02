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
  'start-header': [
    { x: 176, y: 13, width: 91, height: 38 },
    { x: 603, y: 12, width: 125, height: 41 },
    { x: 201, y: 142, width: 127, height: 39 }
  ],
  'start-settings': [
    { x: 421, y: 315, width: 597, height: 89 },
    { x: 421, y: 411, width: 597, height: 88 },
    { x: 421, y: 582, width: 597, height: 26 }
  ],
  handicap: [
    { x: 212, y: 78, width: 299, height: 58 },
    { x: 201, y: 143, width: 178, height: 38 }
  ],
  'time-control': [
    { x: 212, y: 788, width: 299, height: 58 },
    { x: 212, y: 78, width: 299, height: 59 }
  ],
  'timeout-result': [
    { x: 520, y: 294, width: 399, height: 64 },
    { x: 520, y: 367, width: 399, height: 52 }
  ],
  'sound-toggle': [{ x: 1235, y: 10, width: 84, height: 43 }],
  'helper-controls': [
    { x: 1081, y: 825, width: 137, height: 49 },
    { x: 277, y: 841, width: 49, height: 46 },
    { x: 277, y: 777, width: 49, height: 45 }
  ],
  'helper-speed': [{ x: 577, y: 349, width: 285, height: 131 }],
  'cpu-settings': [
    { x: 421, y: 326, width: 597, height: 76 },
    { x: 422, y: 409, width: 597, height: 63 }
  ],
  'cpu-story': [
    { x: 424, y: 358, width: 591, height: 101 },
    { x: 424, y: 466, width: 591, height: 101 }
  ],
  'cpu-open': [
    { x: 424, y: 111, width: 114, height: 149 },
    { x: 547, y: 111, width: 113, height: 149 },
    { x: 424, y: 411, width: 114, height: 132 },
    { x: 547, y: 411, width: 113, height: 132 }
  ],
  'cpu-free': [
    { x: 421, y: 329, width: 597, height: 76 },
    { x: 422, y: 412, width: 597, height: 63 }
  ],
  'cpu-game': [
    { x: 212, y: 78, width: 299, height: 58 },
    { x: 212, y: 788, width: 299, height: 58 },
    { x: 201, y: 143, width: 178, height: 38 }
  ],
  'move-select': [
    { x: 360, y: 648, width: 57, height: 69 },
    { x: 424, y: 585, width: 57, height: 69 },
    { x: 705, y: 269, width: 64, height: 69 }
  ],
  'move-done': [
    { x: 201, y: 142, width: 179, height: 39 },
    { x: 945, y: 72, width: 293, height: 620 },
    { x: 212, y: 788, width: 299, height: 58 }
  ],
  'drop-select': [
    { x: 613, y: 795, width: 49, height: 42 },
    { x: 535, y: 459, width: 61, height: 68 }
  ],
  'promotion-dialog': [
    { x: 725, y: 418, width: 194, height: 146 },
    { x: 520, y: 418, width: 196, height: 146 }
  ],
  'promotion-forced': [
    { x: 705, y: 206, width: 64, height: 69 },
    { x: 945, y: 768, width: 293, height: 123 }
  ],
  'check-warning': [
    { x: 201, y: 142, width: 206, height: 39 },
    { x: 533, y: 711, width: 63, height: 70 },
    { x: 302, y: 458, width: 64, height: 70 }
  ],
  'checkmate-result': [
    { x: 520, y: 417, width: 399, height: 81 },
    { x: 594, y: 507, width: 111, height: 40 },
    { x: 638, y: 554, width: 165, height: 40 }
  ],
  'checkmate-board': [
    { x: 533, y: 269, width: 63, height: 62 },
    { x: 533, y: 338, width: 63, height: 61 },
    { x: 561, y: 12, width: 167, height: 41 }
  ],
  'undo-done': [
    { x: 729, y: 12, width: 83, height: 41 },
    { x: 945, y: 72, width: 293, height: 620 }
  ],
  'resign-buttons': [
    { x: 729, y: 12, width: 79, height: 41 },
    { x: 817, y: 12, width: 62, height: 41 },
    { x: 888, y: 12, width: 148, height: 41 }
  ],
  'resign-confirm': [
    { x: 827, y: 483, width: 92, height: 43 },
    { x: 696, y: 483, width: 122, height: 43 }
  ],
  'reset-confirm': [
    { x: 827, y: 483, width: 92, height: 43 },
    { x: 710, y: 483, width: 108, height: 43 }
  ],
  'attack-display': [
    { x: 1053, y: 10, width: 98, height: 43 },
    { x: 707, y: 269, width: 62, height: 68 }
  ],
  'repetition-result': [{ x: 496, y: 270, width: 447, height: 359 }],
  'history-list': [
    { x: 945, y: 72, width: 293, height: 265 },
    { x: 960, y: 441, width: 265, height: 94 },
    { x: 958, y: 542, width: 267, height: 55 }
  ],
  'kifu-export': [
    { x: 958, y: 650, width: 98, height: 35 },
    { x: 1065, y: 650, width: 84, height: 35 }
  ],
  'replay-dialog': [
    { x: 126, y: 824, width: 725, height: 35 },
    { x: 869, y: 367, width: 445, height: 443 },
    { x: 1103, y: 817, width: 199, height: 33 }
  ],
  'replay-situation': [{ x: 868, y: 102, width: 447, height: 217 }],
  'history-delete': [
    { x: 1174, y: 549, width: 51, height: 37 },
    { x: 1114, y: 720, width: 111, height: 32 }
  ],
  'tsume-start': [
    { x: 520, y: 408, width: 399, height: 114 },
    { x: 836, y: 531, width: 83, height: 43 }
  ],
  'tsume-problem': [
    { x: 659, y: 793, width: 51, height: 45 },
    { x: 705, y: 206, width: 64, height: 69 },
    { x: 338, y: 796, width: 68, height: 43 },
    { x: 958, y: 311, width: 125, height: 43 }
  ],
  'tsume-correct': [
    { x: 201, y: 142, width: 527, height: 39 },
    { x: 1092, y: 432, width: 133, height: 51 }
  ],
  'tsume-list': [
    { x: 418, y: 153, width: 225, height: 64 },
    { x: 418, y: 226, width: 605, height: 59 },
    { x: 416, y: 294, width: 607, height: 299 }
  ]
}
