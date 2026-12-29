import { useCallback, useEffect, useMemo, useState } from 'react'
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

/** 絵があれば、立ち去る */
const leaveStep = (leaving: CpuCharacter | null | undefined): readonly Step[] =>
  leaving && hasBody(leaving) ? [{ character: leaving, kind: 'leave' }] : []

/** 絵があれば、登場する */
const entranceStep = (opened: CpuCharacter | null, random: () => number): readonly Step[] =>
  opened && hasScene(opened)
    ? [{ character: opened, kind: entranceScene(opened, hasViews(opened), random(), last) }]
    : []

/**
 * 人が勝ったときに、結果のダイアログの手前で 1 回だけ見せる演出。負けた相手が立ち去り、次の相手が開いていれば登場する。
 * 勝ちをサーバーで確かめる版では、次の相手が後から届くので、届いてから続ける。
 * 押すと今の演出を飛ばし、下のボタンはそのまま押せる
 */
export function OpenedEntrance(props: OpenedEntranceProps) {
  const { opened, random } = props
  const [leaves] = useState(() => leaveStep(props.leaving))
  const [entrance, setEntrance] = useState(() => ({ opened, steps: entranceStep(opened, random) }))
  if (entrance.opened !== opened) setEntrance({ opened, steps: entranceStep(opened, random) })
  const steps = useMemo(() => [...leaves, ...entrance.steps], [leaves, entrance])
  /** いま見せている順番。始まる前は -1 */
  const [index, setIndex] = useState(-1)
  const active = props.enabled && index < steps.length && !prefersReducedMotion()
  useDismissOnInput(
    active,
    // 始まる前に押したら、もう結果を読み終えているので、何も出さない
    useCallback(() => setIndex((now) => (now < 0 ? Infinity : now + 1)), [])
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
