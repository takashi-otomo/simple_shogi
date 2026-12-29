import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { CpuCharacter } from '../domain/cpu/character'
import { prefersReducedMotion } from '../hooks/useArrival'
import { useDismissOnInput } from '../hooks/useDismissOnInput'
import { hasScene, hasViews, sceneImage } from '../presentation/sceneImages'
import { entranceScene, SCENE_MS, type EntranceScene } from '../presentation/scenes'
import { CharacterScene } from './CharacterScene'
import './OpenedEntrance.css'

/** 勝ちの結果を見せてから、登場を始めるまでの間 */
export const ENTRANCE_DELAY_MS = 900

/** 直前に出した登場。続けて同じものを出さない */
let last: EntranceScene | null = null

export interface OpenedEntranceProps {
  character: CpuCharacter
  enabled: boolean
  /** 0 以上 1 未満の乱数 */
  random: () => number
}

/** 次の相手が開いたときに、結果のダイアログの手前で 1 回だけ見せる登場。押すと消え、下のボタンはそのまま押せる */
export function OpenedEntrance({ character, enabled, random }: OpenedEntranceProps) {
  const [kind] = useState(() => entranceScene(character, hasViews(character), random(), last))
  const [phase, setPhase] = useState<'before' | 'playing' | 'done'>('before')
  const active = enabled && hasScene(character) && !prefersReducedMotion()
  useDismissOnInput(
    active && phase !== 'done',
    useCallback(() => setPhase('done'), [])
  )

  useEffect(() => {
    if (!active || phase === 'done') return
    if (phase === 'before') {
      // 始まってから絵を待たないよう、先に読み込む
      new Image().src = sceneImage(character, 'front')!
      last = kind
    }
    const timer = setTimeout(
      () => setPhase(phase === 'before' ? 'playing' : 'done'),
      phase === 'before' ? ENTRANCE_DELAY_MS : SCENE_MS[kind]
    )
    return () => clearTimeout(timer)
  }, [active, phase, kind, character])

  if (!active || phase !== 'playing') return null
  return createPortal(
    <div className="opened-entrance" data-testid="opened-entrance">
      <div className="scene-stage">
        <CharacterScene character={character} kind={kind} />
      </div>
    </div>,
    document.body
  )
}
