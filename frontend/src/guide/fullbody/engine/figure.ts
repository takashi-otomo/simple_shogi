import type { Figure } from './types'

/**
 * ナルの骨・部品・顔・揺れる所の数値。位置は、一辺 1536 の絵（腕と脚を広げた姿）の画素で、
 * 左右（L・R）は画面での左右。決めた経緯は docs/guide-character-motion/fullbody/README.md
 */
export const FIGURE: Figure = {
  size: 1536,
  cell: 6,
  blend: 12,
  stance: { shift: 17, tilt: 0.04, spine: 0.7, bob: 2.5 },
  pose: {
    armLU: -79,
    armRU: -79,
    armLF: 8,
    armRF: 8,
    handL: 0,
    handR: 0,
    footLR: -20,
    footRR: -20,
    footLX: 157,
    footRX: 157,
    footLY: 38,
    footRY: 38
  },
  bones: [
    {
      id: 'hips',
      a: [766, 800],
      b: [766, 710],
      r: 110,
      pivot: [766, 800],
      rot: [['rootR', 1]],
      tx: [['rootX', 1]],
      ty: [
        ['rootY', 1],
        ['hop', -1]
      ]
    },
    { id: 'spine', parent: 'hips', a: [766, 645], b: [766, 595], r: 60, rot: [['spineR', 1]] },
    { id: 'chest', parent: 'spine', a: [766, 560], b: [766, 450], r: 78, rot: [['chestR', 1]] },
    {
      id: 'neck',
      parent: 'chest',
      a: [766, 382],
      b: [766, 350],
      r: 18,
      pivot: [766, 386],
      rot: [['neckR', 1]]
    },
    {
      id: 'head',
      parent: 'neck',
      a: [766, 255],
      b: [766, 195],
      r: 100,
      pivot: [766, 342],
      rot: [['headR', 1]]
    },
    {
      id: 'braidL',
      parent: 'head',
      a: [688, 336],
      b: [688, 565],
      r: 38,
      pivot: [688, 336],
      rot: [
        ['headR', -0.75],
        ['neckR', -0.75],
        ['chestR', -0.75],
        ['spineR', -0.75],
        ['rootR', -0.75]
      ]
    },
    {
      id: 'braidR',
      parent: 'head',
      a: [844, 336],
      b: [844, 565],
      r: 38,
      pivot: [844, 336],
      rot: [
        ['headR', -0.75],
        ['neckR', -0.75],
        ['chestR', -0.75],
        ['spineR', -0.75],
        ['rootR', -0.75]
      ]
    },
    {
      id: 'shoulderL',
      parent: 'chest',
      a: [734, 392],
      b: [654, 412],
      seed: [
        [664, 386],
        [664, 468]
      ],
      r: 6,
      blend: 8,
      pivot: [734, 392],
      rot: [['shL', 1]]
    },
    {
      id: 'armL.upper',
      parent: 'shoulderL',
      a: [652, 427],
      b: [498, 429],
      seed: [
        [632, 427],
        [498, 429]
      ],
      r: 36,
      blend: 8,
      pivot: [652, 427],
      rot: [
        ['armLU', 1],
        ['shL', -1]
      ]
    },
    {
      id: 'armL.fore',
      parent: 'armL.upper',
      a: [498, 429],
      b: [308, 430],
      r: 28,
      rot: [['armLF', 1]]
    },
    { id: 'handL', parent: 'armL.fore', a: [308, 430], b: [192, 428], r: 32, rot: [['handL', 1]] },
    {
      id: 'shoulderR',
      parent: 'chest',
      a: [798, 392],
      b: [878, 412],
      seed: [
        [868, 386],
        [868, 468]
      ],
      r: 6,
      blend: 8,
      pivot: [798, 392],
      rot: [['shR', -1]]
    },
    {
      id: 'armR.upper',
      parent: 'shoulderR',
      a: [880, 427],
      b: [1034, 429],
      seed: [
        [900, 427],
        [1034, 429]
      ],
      r: 36,
      blend: 8,
      pivot: [880, 427],
      rot: [
        ['armRU', -1],
        ['shR', 1]
      ]
    },
    {
      id: 'armR.fore',
      parent: 'armR.upper',
      a: [1034, 429],
      b: [1224, 430],
      r: 28,
      rot: [['armRF', -1]]
    },
    {
      id: 'handR',
      parent: 'armR.fore',
      a: [1224, 430],
      b: [1340, 428],
      r: 32,
      rot: [['handR', -1]]
    },
    {
      id: 'footL',
      a: [537, 1275],
      b: [502, 1380],
      r: 46,
      pivot: [537, 1275],
      rot: [['footLR', 1]],
      tx: [['footLX', 1]],
      ty: [
        ['hop', -1],
        ['footLY', 1]
      ]
    },
    {
      id: 'footR',
      a: [995, 1275],
      b: [1030, 1380],
      r: 46,
      pivot: [995, 1275],
      rot: [['footRR', -1]],
      tx: [['footRX', -1]],
      ty: [
        ['hop', -1],
        ['footRY', 1]
      ]
    },
    { id: 'legL', parent: 'hips', aim: 'footL', a: [708, 810], b: [537, 1275], r: 34 },
    { id: 'legR', parent: 'hips', aim: 'footR', a: [824, 810], b: [995, 1275], r: 34 }
  ],
  parts: [
    { id: 'legL', img: 'legL', z: 1, bones: ['hips', 'legL', 'footL'] },
    { id: 'legR', img: 'legR', z: 1.1, bones: ['hips', 'legR', 'footR'] },
    {
      id: 'body',
      img: 'bodyB',
      z: 2,
      bones: ['hips', 'spine', 'chest', 'neck', 'head', 'shoulderL', 'shoulderR']
    },
    {
      id: 'upper',
      img: 'upperB',
      z: 3,
      bones: ['shoulderL', 'armL.upper', 'shoulderR', 'armR.upper']
    },
    { id: 'bust', img: 'bust', z: 4, bones: ['spine', 'chest'], follow: 'body' },
    {
      id: 'braid',
      img: 'braid',
      z: 5,
      bones: ['braidL', 'braidR'],
      joint: { part: 'hairFront', y: [314, 372] }
    },
    { id: 'skirt', img: 'skirt', z: 6, bones: ['hips', 'spine'], follow: 'body' },
    { id: 'fore', img: 'foreB', z: 7, bones: ['armL.fore', 'armR.fore'] },
    { id: 'hand', img: 'hand', z: 8, bones: ['handL', 'handR'], show: 'open' },
    { id: 'wrist', img: 'wrist', z: 7.1, bones: ['armL.fore', 'armR.fore'], show: 'open' },
    { id: 'wristRest', img: 'wristRest', z: 7.1, bones: ['armL.fore', 'armR.fore'], show: 'rest' },
    { id: 'handRest', img: 'handRest', z: 8, bones: ['handL', 'handR'], show: 'rest' },
    { id: 'hairBack', img: 'hairBack', z: 1.9, bones: ['head'] },
    { id: 'hairFront', img: 'hairFront', z: 2.3, bones: ['head'] },
    { id: 'hairAcc', img: 'hairAcc', z: 2.4, bones: ['head'], follow: 'hairFront' },
    { id: 'armcover', img: 'armcover', z: 7.05, bones: ['armL.fore', 'armR.fore'], follow: 'fore' }
  ],
  face: {
    part: 'body',
    center: [766, 252],
    radius: [74, 80],
    rect: [686, 200, 160, 142],
    feather: 3,
    turn: { yaw: 2.2, pitch: 2.2 },
    eyes: [
      [694, 230, 750, 282],
      [782, 230, 838, 282]
    ],
    painted: {
      eyes: { half: 'e_half', closed: 'e_blink', joy: 'e_joy' },
      mouthBox: [732, 288, 800, 334],
      mouths: { a: 'e_talk', i: 'e_blink', u: 'e_half', e: 'e_fun', o: 'e_half', joy: 'e_joy' }
    }
  },
  soft: [
    {
      part: 'braid',
      on: ['braidL'],
      bone: 'head',
      anchor: [688, 340],
      chain: [
        [688, 340],
        [686, 450],
        [692, 562]
      ],
      r: 32,
      k: 60,
      c: 5,
      gain: 0.8,
      max: 14
    },
    {
      part: 'braid',
      on: ['braidR'],
      bone: 'head',
      anchor: [844, 340],
      chain: [
        [844, 340],
        [846, 450],
        [840, 562]
      ],
      r: 32,
      k: 52,
      c: 4.6,
      gain: 0.8,
      max: 14
    },
    {
      part: 'skirt',
      on: ['hips', 'spine'],
      bone: 'hips',
      anchor: [766, 720],
      box: [556, 690, 976, 945],
      k: 55,
      c: 6,
      gain: 0.8,
      gainY: 0.6,
      max: 14
    },
    {
      part: 'skirt',
      on: ['hips'],
      bone: 'hips',
      anchor: [840, 688],
      chain: [
        [840, 688],
        [841, 712],
        [841, 742]
      ],
      r: 24,
      k: 46,
      c: 3.5,
      gain: 0.7,
      max: 9
    },
    {
      part: 'hairFront',
      on: ['head'],
      bone: 'head',
      anchor: [766, 200],
      box: [606, 196, 926, 404],
      k: 75,
      c: 7,
      gain: 0.55,
      gainY: 0.2,
      max: 6
    },
    {
      part: 'hairBack',
      on: ['head'],
      bone: 'head',
      anchor: [766, 200],
      box: [606, 196, 926, 404],
      k: 48,
      c: 5,
      gain: 0.45,
      gainY: 0.2,
      max: 6
    }
  ],
  sway: {
    adult: true,
    softness: 1.25,
    damping: 0.6,
    scale: 700,
    tips: { L: [839, 516], R: [693, 516] },
    origin: [766, 530],
    on: ['chest', 'spine'],
    part: 'bust'
  }
}
