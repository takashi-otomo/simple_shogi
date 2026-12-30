/** オンラインの対局の文言 */
import type { LinkState } from '../application/online/keepLine'
import type { StopReason } from '../application/online/roomConnection'
import type { SearchStop } from '../application/online/searchOpponent'
import type { ClaimResult, StoryProblem } from '../application/ports/storyReferee'
import type { RoomTerms } from '../application/online/protocol'
import type { SideChoice } from '../domain/settings/types'
import { handicapName } from '../domain/shogi/handicap'
import type { Player } from '../domain/shogi/types'
import { formatMainTime } from './format'

export const LINK_LABELS: Readonly<Record<LinkState, string>> = {
  connecting: '接続しています',
  online: '接続中',
  unstable: '通信が不安定',
  lost: '通信切れ'
}

export const PROBLEM_TEXTS = {
  unreachable: 'サーバーにつながりません。通信の状態を確かめて、もう一度押してください。',
  tooFast: '続けて招待を作りすぎています。1 分ほど待って、もう一度押してください。',
  stopped: 'オンラインの対局は、いま使えません。時間をおいて、もう一度押してください。',
  full: 'この招待は、もう使われています。新しい招待のリンクを送ってもらってください。',
  gone: 'この招待は見つかりません。作ってから 24 時間たったか、取りやめになっています。'
} as const

export const STORY_PROBLEM_TEXTS: Readonly<Record<StoryProblem, string>> = {
  unreachable: PROBLEM_TEXTS.unreachable,
  tooFast: '続けて対局を始めすぎています。1 分ほど待って、もう一度押してください。',
  stopped: 'ストーリーの対局は、いま始められません。時間をおいて、もう一度押してください。',
  outdated: 'アプリの内容が新しくなっています。ページを読み込み直してください。'
}

/** 勝ちをサーバーで確かめている様子。記録できたら、開いた相手を出すので、何も書かない */
export const PROOF_TEXTS: Readonly<Record<'checking' | ClaimResult, string | null>> = {
  checking: '勝ちを確かめています…',
  accepted: null,
  waiting:
    'サーバーにつながらないので、勝ちをまだ記録していません。つながったら、自動で記録します。',
  rejected: 'この勝ちは確かめられなかったので、ストーリーの進みには記録しませんでした。'
}

export const SEARCH_TEXTS: Readonly<Record<SearchStop, string>> = {
  unreachable: PROBLEM_TEXTS.unreachable,
  busy: 'いまは新しい対局を受け付けていません。時間をおいて、もう一度押してください。',
  version: '新しい版が出ています。ページを読み込み直してください。'
}

export const STOP_TEXTS: Readonly<Record<StopReason, string>> = {
  replaced: 'ほかの画面でこの対局を開いたので、ここでは指せません。',
  version: '新しい版が出ています。ページを読み込み直してください。',
  gone: 'この対局は、サーバーに残っていません。'
}

/** 運営が閉じている入口の説明 */
export function closedText({ match, invite }: { match: boolean; invite: boolean }): string {
  const name = match && invite ? 'オンラインの対局' : match ? '「相手を探す」' : '「リンクで招待」'
  return `${name}は、いま休止しています。`
}

/** 招待の条件を、見出しと値の組にする */
export function termsRows(
  { handicap, timeControl }: RoomTerms,
  side: { label: string; value: string }
): readonly (readonly [string, string])[] {
  const { mainSeconds, byoyomiSeconds, considerationCount = 0, counting } = timeControl
  const time = [
    mainSeconds > 0 && formatMainTime(mainSeconds),
    byoyomiSeconds > 0 && `秒読み ${byoyomiSeconds} 秒`,
    considerationCount > 0 && `考慮時間 ${considerationCount} 回`
  ].filter(Boolean)
  return [
    ['手合割', handicap ? handicapName(handicap) : '平手'],
    [side.label, side.value],
    ['持ち時間', time.join(' ＋ ') + (counting === 'stopwatch' ? '（1 分未満は切り捨て）' : '')]
  ]
}

/** 招待した側の、選んだ手番 */
export const wishedSide = (side: SideChoice, handicapped: boolean): string =>
  side === 'random' ? '振り駒' : sideText(side, handicapped)

/** 手番と、最初に指すか。駒落ちでは、駒を落とす上手（gote）が最初に指す */
export function sideText(player: Player, handicapped: boolean): string {
  const names = handicapped ? { sente: '下手', gote: '上手' } : { sente: '先手', gote: '後手' }
  const first = handicapped ? 'gote' : 'sente'
  return `${names[player]}（${player === first ? '最初に指します' : '相手から指します'}）`
}
