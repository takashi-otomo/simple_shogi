import type { Hidden } from '../../domain/cpu/cast'

/** 運営からのお知らせ */
export interface Notice {
  readonly id: string
  /** 本文。使える Markdown は noticeText.ts */
  readonly text: string
  /** 大事なお知らせ */
  readonly important: boolean
}

/** 運営が画面に伝えること */
export interface Bulletin {
  /** いま出すお知らせ。新しい順 */
  readonly notices: readonly Notice[]
  /** 新しく始められないオンラインの入口 */
  readonly closed: { readonly match: boolean; readonly invite: boolean }
  /** 一時的に外したストーリーと人物 */
  readonly hidden: Hidden
}

/** 運営が決めたことを読む窓口 */
export interface NoticeBoard {
  /** 前に読んだときの、外したもの。読み終わるまでと、読めないときに使う */
  lastHidden(): Hidden
  /** いまの内容。読めなければ null */
  load(): Promise<Bulletin | null>
}
