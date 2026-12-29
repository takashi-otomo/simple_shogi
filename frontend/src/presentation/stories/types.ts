/** ストーリーごとに変わる、画面の文と色 */
export interface CharacterText {
  readonly name: string
  /** 開始のダイアログで人物を選んだときのひとこと */
  readonly choice: string
  /** 対局の始めの名乗りと、戦法のひとこと */
  readonly greeting: string
  /** 何でも指す人物の名乗り。この対局の戦法の名前を入れる */
  readonly greetingWith?: (style: string) => string
  /** 結果のひとこと（CPU から見た勝ち・負け・引き分け）。指し手の良し悪しは言わない */
  readonly win: string
  readonly lose: string
  readonly draw: string
}

export interface StoryText<Id extends string = string> {
  readonly name: string
  /** ひとことの説明 */
  readonly description: string
  /** 本物の写真に見える絵のストーリーで、人物が架空であることを知らせる文 */
  readonly notice?: string
  /** 人物の絵の丸い地の色。ライトでもダークでも同じにする */
  readonly avatarBackground: string
  readonly characters: Readonly<Record<Id, CharacterText>>
}
