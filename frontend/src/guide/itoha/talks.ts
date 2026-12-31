/** イトハの姿。もとの絵は design/characters/itoha/ */
export type ItohaPose = 'talk' | 'point' | 'show' | 'think' | 'cheer' | 'joy'

export interface ItohaLine {
  pose: ItohaPose
  text: string
  /** 口を動かすための読み。助詞は聞こえるとおり（は→わ、を→お）に書く */
  yomi: string
}

/** 図の中の位置（1440×900 の画像の画素） */
export interface ShotFrame {
  x: number
  y: number
  width: number
  height: number
}

export interface ItohaTalk {
  greeting: ItohaLine
  /** 図の番号の順に並べる。frame は、画像の赤枠と同じ位置（itoha-frames.test.ts で確かめる） */
  points: (ItohaLine & { frame: ShotFrame })[]
}

/** 図の id ごとの、イトハの説明 */
export const ITOHA_TALKS: Record<string, ItohaTalk> = {
  'start-dialog': {
    greeting: {
      pose: 'cheer',
      text: '案内役のイトハです。まずは、遊び方を選ぶところから見ていきましょう。',
      yomi: 'あんないやくのいとはです。まずわ、あそびかたおえらぶところから、みていきましょう。'
    },
    points: [
      {
        pose: 'show',
        text: '「ストーリー」では、ひとりずつ順番に対局します。迷ったら、ここからどうぞ。',
        yomi: 'すとーりーでわ、ひとりずつじゅんばんにたいきょくします。まよったら、ここからどうぞ。',
        frame: { x: 401, y: 283, width: 638, height: 118 }
      },
      {
        pose: 'show',
        text: '「対 CPU 戦」は、勝った相手と何度でも指せます。',
        yomi: 'たいしーぴーゆーせんわ、かったあいてと、なんどでもさせます。',
        frame: { x: 401, y: 410, width: 315, height: 100 }
      },
      {
        pose: 'point',
        text: '「対人戦」は、1 台を 2 人で使います。',
        yomi: 'たいじんせんわ、いちだいおふたりでつかいます。',
        frame: { x: 724, y: 410, width: 315, height: 100 }
      }
    ]
  },
  'drop-select': {
    greeting: {
      pose: 'think',
      text: '取った駒は、自分の駒として使えます。どこに打つか、考えてみましょう。',
      yomi: 'とったこまわ、じぶんのこまとしてつかえます。どこにうつか、かんがえてみましょう。'
    },
    points: [
      {
        pose: 'show',
        text: 'まず、駒台の駒を押します。',
        yomi: 'まず、こまだいのこまおおします。',
        frame: { x: 613, y: 795, width: 49, height: 42 }
      },
      {
        pose: 'point',
        text: '点の付いたマスを押すと、そこに打てます。',
        yomi: 'てんのついたますおおすと、そこにうてます。',
        frame: { x: 535, y: 459, width: 61, height: 68 }
      }
    ]
  }
}
