/** CPU の人物の名前と口上（#244・#265）。設定は docs/characters。画面に出すだけで、記録・棋譜・履歴には入れない */
import { CPU_PROFILES, type CpuCharacterId } from '../domain/cpu/character'
import { cpuShortName, styleName, type CpuOpponent } from '../domain/cpu/opponent'
import type { Player } from '../domain/shogi/types'

export interface CpuCharacter {
  readonly name: string
  /** 開始のダイアログで人物を選んだときのひとこと */
  readonly choice: string
  /** 対局の始めの名乗りと、戦法のひとこと */
  readonly greeting: string
  /** 結果のひとこと（CPU から見た勝ち・負け・引き分け）。指し手の良し悪しは言わない */
  readonly win: string
  readonly lose: string
  readonly draw: string
}

export const CPU_CHARACTERS: Readonly<Record<CpuCharacterId, CpuCharacter>> = {
  ginta: {
    name: 'ギンタ',
    choice: '早く指そうよ！ 銀をどんどん前に出すぞ。',
    greeting: 'キツネのギンタだ！ 棒銀で、さっそく攻めるよ！',
    win: 'やった、ぼくの勝ち！ もう 1 局やろうよ！',
    lose: 'くーっ、負けた！ すぐにもう 1 局！',
    draw: '引き分けかあ。決着をつけたいな！'
  },
  yagura: {
    name: 'ヤグラ先生',
    choice: 'じっくり矢倉を組んで、お相手しましょう。',
    greeting: 'フクロウのヤグラです。矢倉で、ていねいに参ります。',
    win: '私の勝ちですね。お付き合いいただき、ありがとうございました。',
    lose: 'お見事です。私の負けですね。ありがとうございました。',
    draw: '引き分けですね。よい勝負をありがとうございました。'
  },
  furiko: {
    name: 'フリ子',
    choice: '飛車をひらりと振って、楽しく指すよ。',
    greeting: 'ツバメのフリ子だよ！ 四間飛車で、軽やかにいくね。',
    win: 'わたしの勝ちー！ 楽しかったね。',
    lose: 'あらら、負けちゃった！ おめでとう！',
    draw: '引き分けだね！ また飛んでくるよ。'
  },
  kumakichi: {
    name: 'クマ吉',
    choice: '穴熊にこもって、のんびり待つよ。',
    greeting: 'クマ吉だよ。穴熊で、のんびりいこうね。',
    win: 'ぼくの勝ちだね。ゆっくり休んで、また指そう。',
    lose: '負けちゃったなあ。きみは強いね。',
    draw: '引き分けだねえ。のんびり、もう 1 局どう？'
  }
}

/** 本来の段階と得意の戦法。「段階 7・矢倉」 */
export function profileText(id: CpuCharacterId): string {
  const { level, style } = CPU_PROFILES[id]
  return `段階 ${level}${style ? `・${styleName(style)}` : ''}`
}

/** 対局者の欄の「クマ吉（段階3）」。人物がいなければ「CPU 段階3」 */
export const cpuPlateName = (cpu: Pick<CpuOpponent, 'level' | 'character'>): string =>
  cpu.character ? `${CPU_CHARACTERS[cpu.character].name}（段階${cpu.level}）` : cpuShortName(cpu)

/** 結果のひとこと。人物がいなければ null */
export function cpuComment(
  { side, character }: Pick<CpuOpponent, 'side' | 'character'>,
  winner: Player | null
): string | null {
  if (!character) return null
  const { win, lose, draw } = CPU_CHARACTERS[character]
  if (winner === null) return draw
  return winner === side ? win : lose
}
