import { useMemo } from 'react'
import { replayMoveCodes } from '../domain/game/replay'
import type { KeptKifu } from '../domain/record/beyond'
import { ReplayView } from './ReplayDialog'

/** 預かった棋譜を、初めの局面から並べる（デザイン 21i・M4b） */
export function KeptKifuDialog({
  kifu: { title, firstPly, start, moves, hasGap },
  onClose,
  animatesMoves
}: {
  kifu: KeptKifu
  onClose: () => void
  animatesMoves?: boolean
}) {
  const replay = useMemo(() => replayMoveCodes(moves, null, start), [moves, start])
  return (
    <ReplayView
      replay={replay}
      title={title}
      summary={`${firstPly}〜${firstPly + moves.length - 1} 手目`}
      initialStep={0}
      firstPly={firstPly}
      hasGap={hasGap}
      onClose={onClose}
      animatesMoves={animatesMoves}
    />
  )
}
