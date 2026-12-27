/** CPU の人物の名前と口上（#244・#265）。設定は docs/characters。画面に出すだけで、記録・棋譜・履歴には入れない */
import { CPU_PROFILES, type CpuCharacterId } from '../domain/cpu/character'
import { cpuShortName, styleName, type CpuOpponent } from '../domain/cpu/opponent'
import type { CpuTaste } from '../domain/cpu/taste'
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
  fuuta: {
    name: 'フウタ',
    choice: '歩って、どこまで行けるの？ いっしょに指そうよ！',
    greeting: 'フウタだよ！ 歩といっしょに、まっすぐ進むよ！',
    win: 'フウタの勝ちだよ！ ねえねえ、もう 1 回する？',
    lose: '負けちゃったよ。どうしてそんなに強いの？',
    draw: '引き分けなの？ じゃあ、おそろいだよ！'
  },
  nodoka: {
    name: 'ノドカ',
    choice: '駒をいっぱい取りたいんだな。おなかもすいたんだな。',
    greeting: '子ブタのノドカなんだな。うちと指そうなんだな。',
    win: 'うちの勝ちなんだな！ おいしいパンで、ひと休みするんだな。',
    lose: '負けたんだな。でも、パンを食べたら元気なんだな。',
    draw: '引き分けなんだな。パンも半分こするんだな。'
  },
  kakurou: {
    name: 'カクロウ',
    choice: '角がどこから飛び出すか、お楽しみだぜ。へへっ。',
    greeting: 'カクロウだぜ！ びっくりさせてやるぜ、へへっ。',
    win: 'へへっ、おいらの勝ちだぜ！ また遊ぼうぜ。',
    lose: 'うわっ、びっくりしたぜ！ おいらの負けだ。',
    draw: '引き分けだぜ。こいつは、おいらもびっくりだ。'
  },
  kurumi: {
    name: 'クルミ',
    choice: '駒台はすっきりさせたいでしょ！ さあ、始めるでしょ！',
    greeting: 'リスのクルミよ！ 持ち駒は、しまい込まずに使うでしょ！',
    win: 'あたしの勝ちでしょ！ さあ、駒を片付けて、もう 1 局！',
    lose: '負けたでしょ……。気を取り直して、また数え直すでしょ！',
    draw: '引き分け！ 数がぴったり合ったみたいでしょ！'
  },
  nao: {
    name: 'ナオ',
    choice: '飛車でまっすぐ行くぞ！ 準備はいいか？',
    greeting: 'ナオだぜ！ まっすぐ行くぞ！',
    win: 'あたいの勝ちだぜ！ 熱い勝負だったな！',
    lose: 'くうっ、負けたぜ！ でも、気持ちよく走れた！',
    draw: '引き分けだぜ！ 次も、まっすぐ行くぞ！'
  },
  iara: {
    name: 'イアラ',
    choice: '桂馬がはねたがってる。舟に乗る気分で、どうぞ！',
    greeting: 'イアラだ！ 今日の風なら、桂馬がよくはねる。',
    win: 'わたしの勝ちだ！ いい風が吹いた。',
    lose: 'わたしの負けだ。雨のち晴れ、また指そう！',
    draw: '引き分けだ！ 池のまんなかで、ひと休み。'
  },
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

/** 好きな手のクセを、一覧に出す短い言葉にしたもの */
const TASTE_TEXT: Readonly<Record<CpuTaste, string>> = {
  pawn: '歩が好き',
  capture: '駒取り好き',
  bishop: '角が好き',
  drop: '持ち駒好き',
  rook: '飛車が好き',
  knight: '桂馬が好き'
}

/** 本来の段階と、得意の戦法か好きな手。「段階 7・矢倉」「段階 1・歩が好き」 */
export function profileText(id: CpuCharacterId): string {
  const { level, style, taste } = CPU_PROFILES[id]
  const habit = style ? styleName(style) : taste && TASTE_TEXT[taste]
  return `段階 ${level}${habit ? `・${habit}` : ''}`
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
