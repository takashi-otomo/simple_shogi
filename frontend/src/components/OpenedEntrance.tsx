import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { CpuCharacter } from '../domain/cpu/character'
import { prefersReducedMotion } from '../hooks/useArrival'
import { useDismissOnInput } from '../hooks/useDismissOnInput'
import { hasBody, hasScene, hasViews, sceneImage } from '../presentation/sceneImages'
import { entranceScene, SCENE_MS, type EntranceScene, type SceneKind } from '../presentation/scenes'
import { CharacterScene } from './CharacterScene'
import './OpenedEntrance.css'

/** 勝ちの結果を見せてから、演出を始めるまでの間 */
export const ENTRANCE_DELAY_MS = 900

/** 直前に出した登場。続けて同じものを出さない */
let last: EntranceScene | null = null

export interface OpenedEntranceProps {
  /** 人に負けて、立ち去る相手 */
  leaving?: CpuCharacter | null
  /** 新しく開いた、次の相手 */
  opened: CpuCharacter | null
  enabled: boolean
  /** 0 以上 1 未満の乱数 */
  random: () => number
}

type Step = { readonly character: CpuCharacter; readonly kind: SceneKind }

/** 絵がある分だけ、立ち去る・登場するの順に並べる */
function stepsOf({ leaving, opened, random }: OpenedEntranceProps): readonly Step[] {
  const steps: Step[] = []
  if (leaving && hasBody(leaving)) steps.push({ character: leaving, kind: 'leave' })
  if (opened && hasScene(opened)) {
    const kind = entranceScene(opened, hasViews(opened), random(), last)
    steps.push({ character: opened, kind })
  }
  return steps
}

/**
 * 人が勝ったときに、結果のダイアログの手前で 1 回だけ見せる演出。負けた相手が立ち去り、次の相手が開いていれば登場する。
 * 押すと今の演出を飛ばし、下のボタンはそのまま押せる
 */
export function OpenedEntrance(props: OpenedEntranceProps) {
  const [steps] = useState(() => stepsOf(props))
  /** いま見せている順番。始まる前は -1 */
  const [index, setIndex] = useState(-1)
  const active = props.enabled && index < steps.length && !prefersReducedMotion()
  useDismissOnInput(
    active,
    // 始まる前に押したら、もう結果を読み終えているので、何も出さない
    useCallback(() => setIndex((now) => (now < 0 ? steps.length : now + 1)), [steps])
  )

  useEffect(() => {
    if (!active) return
    if (index < 0) {
      // 始まってから絵を待たないよう、先に読み込む
      for (const { character, kind } of steps)
        new Image().src = sceneImage(character, kind === 'leave' ? 'body-front' : 'front')!
    } else if (steps[index].kind !== 'leave') last = steps[index].kind as EntranceScene
    const wait = index < 0 ? ENTRANCE_DELAY_MS : SCENE_MS[steps[index].kind]
    const timer = setTimeout(() => setIndex(index + 1), wait)
    return () => clearTimeout(timer)
  }, [active, index, steps])

  if (!active || index < 0) return null
  const { character, kind } = steps[index]
  return createPortal(
    <div className="opened-entrance" data-testid="opened-entrance">
      <div className="scene-stage">
        <CharacterScene key={kind} character={character} kind={kind} />
      </div>
    </div>,
    document.body
  )
}
