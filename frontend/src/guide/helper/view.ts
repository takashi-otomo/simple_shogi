type Span = Pick<DOMRect, 'top' | 'bottom' | 'height'>

/** 図が、本文の枠にどれだけ見えているか（0〜1）。枠より大きい図は、枠を埋めていれば 1 */
export function visibleRatio(picture: Span, view: Span): number {
  const shown = Math.min(picture.bottom, view.bottom) - Math.max(picture.top, view.top)
  return Math.max(0, shown) / Math.max(1, Math.min(picture.height, view.height))
}

/** 番号の枠を強調する線と、下の段の影の分の余白 */
const MARGIN = 14

/**
 * 説明している所を見せるために、本文を動かす量（+ で下へ）。見えていれば 0。
 * 図と凡例の全体、番号の枠からその番号の凡例まで、番号の枠だけ、の順に、入るものを見せる
 */
export function scrollToShow(
  { picture, frame, line, legend }: Record<'picture' | 'frame' | 'line' | 'legend', Span>,
  view: Span
): number {
  const ranges = [
    [picture.top, legend.bottom + MARGIN],
    [frame.top - MARGIN, line.bottom + MARGIN],
    [frame.top - MARGIN, frame.bottom + MARGIN]
  ]
  const [top, bottom] = ranges.find(([from, to]) => to - from <= view.height) ?? ranges[2]
  const above = top - view.top
  if (above < 0) return above
  return Math.max(0, Math.min(above, bottom - view.bottom))
}
