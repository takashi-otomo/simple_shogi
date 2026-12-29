/** 遊び方に出す、人物の紹介（#472）。まだ開いていない相手の名前は、どこにも出さない */

/** 人物の設定シートから写した、紹介の文 */
export interface CharacterProfile {
  readonly fullName: string
  readonly reading: string
  readonly age: string
  readonly work: string
  readonly personality: string
  /** 将棋を始めたきっかけ */
  readonly origin: string
  readonly likes: string
  readonly dislikes: string
}

/** 線の名前と、つながる人の id。「to」がある向きの付いた関係では、from が左の人 */
export interface Relation {
  readonly label: string
  readonly from: string
  readonly to: readonly string[]
  /** 3 人以上の、向きのない関係。だれから見ても、残りの全員とつながる */
  readonly mutual?: true
}

export interface StoryProfiles<Id extends string = string> {
  /** 舞台の説明 */
  readonly setting: string
  readonly characters: Readonly<Record<Id, CharacterProfile>>
  readonly relations: readonly Relation[]
  /** work の見出し。学生が多いストーリーでは「立場」 */
  readonly workTerm: '仕事' | '立場'
  /**
   * 舞台と紹介の文に、ほかの人の名前が出るか。false なら伏せ字にしない。
   * 「ここ」「のあ」のような名前が、ふつうの文（「対局のあと」）に重なるため
   */
  readonly namesInText: boolean
}

export const UNKNOWN_NAME = '？？？'

/** 文の中の、まだ開いていない人の名前を「？？？」にする。長い名前から先に替える */
export function hideNames(text: string, hidden: readonly string[]): string {
  return [...hidden]
    .sort((a, b) => b.length - a.length)
    .reduce((result, name) => result.replaceAll(name, UNKNOWN_NAME), text)
}

/** id の人のつながり。相手は id で返し、名前を出すかは画面で決める */
export function relationsOf(
  relations: readonly Relation[],
  id: string
): readonly { label: string; others: readonly string[] }[] {
  return relations.flatMap(({ label, from, to, mutual }) => {
    if (mutual && to.includes(id))
      return [{ label, others: [from, ...to].filter((other) => other !== id) }]
    if (from === id) return [{ label, others: to }]
    return to.includes(id) ? [{ label, others: [from] }] : []
  })
}
