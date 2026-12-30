/**
 * アプリの人物の名前を、既存の作品・実在の人・商標と重ならないか調べ終えているかを確かめる。
 * 調べ方と、重なりに数えるものは docs/character-sheets/adding.md の「名前の確認」。
 * 記録に、重なった相手の名前は書かない（公開の場所のため。相手は利用者に直接伝える）
 */
import records from './name-checks.json'

/** web: 言葉の検索 / encyclopedia: 事典の完全一致（npm run names:search） / trademark: 商標の検索 */
const SOURCES = ['web', 'encyclopedia', 'trademark'] as const

export interface NameCheck {
  fullName: string
  /** 画面に出す呼び名 */
  callName: string
  checkedOn: string
  sources: string[]
  /** found: 利用者が決める重なりがある */
  result: string
  /** 重なりを知ったうえで、利用者がこの名前に決めた日 */
  decidedOn?: string
}

export const NAME_CHECKS: Readonly<Record<string, NameCheck>> = records

/** この検査を作ったときに、すでにアプリにいて、利用者の決定を待っていた人物。**足さない。** 決まったら外す */
export const UNDECIDED_WHEN_ADDED: readonly string[] = [
  'kumakichi',
  'yuzu',
  'mimi',
  'anu',
  'sylvie',
  'mujina',
  'ilona'
]

export function checkNames(
  /** フルネームは、人物の紹介があるストーリーだけで分かる */
  characters: readonly { id: string; name: string; fullName?: string }[],
  checks: Readonly<Record<string, NameCheck>>,
  undecided: readonly string[]
) {
  return characters.flatMap(({ id, name, fullName }) => {
    const check = checks[id]
    if (!check) return [`${id}: 名前を調べた記録がない`]
    const errors: string[] = []
    const pairs = [
      [check.callName, name],
      [check.fullName, fullName ?? check.fullName]
    ]
    for (const [checked, now] of pairs)
      if (checked !== now)
        errors.push(`${id}: 調べた名前（${checked}）と、いまの名前（${now}）が違う。調べ直す`)
    const missing = SOURCES.filter((source) => !check.sources.includes(source))
    if (missing.length) errors.push(`${id}: まだ調べていない所がある（${missing.join('・')}）`)
    const waiting = check.result !== 'none' && !check.decidedOn
    if (waiting && !undecided.includes(id))
      errors.push(`${id}: 名前の重なりがあるのに、利用者の決定がない。返事があるまで入れない`)
    if (!waiting && undecided.includes(id)) errors.push(`${id}: 決まったので、待ちの一覧から外す`)
    return errors
  })
}
