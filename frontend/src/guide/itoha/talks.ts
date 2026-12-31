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
      text: 'こんにちは、案内役のイトハです。対局の遊び方は、この画面で選べますよ。',
      yomi: 'こんにちわ、あんないやくのいとはです。たいきょくのあそびかたわ、このがめんでえらべますよ。'
    },
    points: [
      {
        pose: 'show',
        text: '「ストーリー」は、勝つと次の相手に会えます。初めてなら、ここがおすすめです。',
        yomi: 'すとーりーわ、かつと、つぎのあいてにあえます。はじめてなら、ここがおすすめです。',
        frame: { x: 401, y: 283, width: 638, height: 118 }
      },
      {
        pose: 'show',
        text: '「対 CPU 戦」では、ストーリーで勝った相手と何度でも指せます。練習にどうぞ。',
        yomi: 'たいしーぴーゆーせんでわ、すとーりーでかったあいてと、なんどでもさせます。れんしゅうにどうぞ。',
        frame: { x: 401, y: 410, width: 315, height: 100 }
      },
      {
        pose: 'point',
        text: '「対人戦」は、だれかと指したいときに。この 1 台を囲んで、2 人で楽しめますよ。',
        yomi: 'たいじんせんわ、だれかとさしたいときに。このいちだいおかこんで、ふたりでたのしめますよ。',
        frame: { x: 724, y: 410, width: 315, height: 100 }
      }
    ]
  },
  'drop-select': {
    greeting: {
      pose: 'think',
      text: '取った駒は、今度はあなたの味方です。盤に置くことを「打つ」といいますよ。',
      yomi: 'とったこまわ、こんどわあなたのみかたです。ばんにおくことお、うつといいますよ。'
    },
    points: [
      {
        pose: 'show',
        text: '自分の番に、「持ち駒」から打ちたい駒を押します。わたしは、角を選びました。',
        yomi: 'じぶんのばんに、もちごまからうちたいこまおおします。わたしわ、かくおえらびました。',
        frame: { x: 613, y: 795, width: 49, height: 42 }
      },
      {
        pose: 'point',
        text: '打てるマスには点が付くので、安心してくださいね。点を押せば、そこに打てます。',
        yomi: 'うてるますにわてんがつくので、あんしんしてくださいね。てんおおせば、そこにうてます。',
        frame: { x: 535, y: 459, width: 61, height: 68 }
      }
    ]
  }
}
