/** 印を、縮めてから少し行き過ぎて戻す（オーバーシュート）。shift は、行き過ぎるときに寄せる向き（px）。続けて押されたら、前の動きをやめて始め直す */
export function pop(
  mark: SVGSVGElement | null,
  { delay = 0, shift = [0, 0] }: { delay?: number; shift?: readonly [number, number] } = {}
) {
  mark?.getAnimations?.().forEach((running) => running.cancel())
  return mark?.animate?.(
    {
      transform: ['scale(0.7)', `translate(${shift[0]}px, ${shift[1]}px) scale(1.25)`, 'none'],
      offset: [0, 0.55, 1]
    },
    { duration: 400, delay, easing: 'ease-out' }
  )
}
