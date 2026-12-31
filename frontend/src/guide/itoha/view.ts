type Span = Pick<DOMRect, 'top' | 'bottom' | 'height'>

/** 図が、本文の枠にどれだけ見えているか（0〜1）。枠より大きい図は、枠を埋めていれば 1 */
export function visibleRatio(picture: Span, view: Span): number {
  const shown = Math.min(picture.bottom, view.bottom) - Math.max(picture.top, view.top)
  return Math.max(0, shown) / Math.max(1, Math.min(picture.height, view.height))
}

/** 番号の枠を強調する線の太さの分の余白 */
const MARGIN = 14

/**
 * 説明している所を見せるために、本文を動かす量（+ で下へ）。見えていれば 0。
 * 図の全体が入るなら図を、入らないなら番号の枠を見せる
 */
export function scrollToShow(picture: Span, frame: Span, view: Span): number {
  const whole = picture.height <= view.height
  const above = whole ? picture.top - view.top : frame.top - view.top - MARGIN
  const below = whole ? picture.bottom - view.bottom : frame.bottom - view.bottom + MARGIN
  if (above < 0) return above
  return below > 0 ? Math.min(above, below) : 0
}
