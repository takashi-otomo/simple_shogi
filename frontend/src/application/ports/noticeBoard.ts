/** 運営からのお知らせを読む窓口 */
export interface Notice {
  readonly id: string
  /** 本文。Markdown の太字・リンク・箇条書き・改行を使える（noticeText.ts） */
  readonly text: string
  /** 大事なお知らせ */
  readonly important: boolean
}

export interface NoticeBoard {
  /** いま出すお知らせを、新しい順に返す。読めなければ空 */
  load(): Promise<readonly Notice[]>
}
