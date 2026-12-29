import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import type { SoundKind } from '../application/ports/sound'
import type { CpuOpponent } from '../domain/cpu/opponent'
import { prefersReducedMotion } from '../hooks/useArrival'
import { useDismissOnInput } from '../hooks/useDismissOnInput'
import { characterText, greetingOf } from '../presentation/cpuCharacters'
import { hasScene, hasViews, sceneImage } from '../presentation/sceneImages'
import { SCENE_MS, startScene, typing } from '../presentation/scenes'
import { CharacterScene } from './CharacterScene'
import { CpuAvatar } from './CpuAvatar'
import './CpuCutIn.css'

export interface CpuCutInProps {
  /** 始まったばかりの対局の相手。名乗らないときは null。次の対局では別のオブジェクトを渡す */
  cpu: CpuOpponent | null
  /** 「動き あり」か */
  enabled: boolean
  playSound?: (kind: SoundKind) => void
}

/** 演出と、1 文字ずつ出す名乗り。絵がない人物は、名乗りだけにする */
function introOf(cpu: CpuOpponent | null) {
  if (!cpu?.character) return null
  const { character } = cpu
  const scene = hasScene(character) ? startScene(character, hasViews(character)) : null
  const from = scene ? SCENE_MS[scene] : 0
  const { chars, total } = typing(greetingOf(character, cpu.style))
  return { character, scene, from, chars, until: from + total }
}

/**
 * 対局の始めに、盤の上に出す演出と名乗り。盤を押すとその手を受けて消え、時計も CPU も止めない。
 * 同じ名前を対局者の欄で読めるので、読み上げない
 */
export function CpuCutIn({ cpu, enabled, playSound }: CpuCutInProps) {
  const [done, setDone] = useState<CpuOpponent | null>(null)
  const intro = useMemo(() => introOf(cpu), [cpu])
  const shown = intro !== null && cpu !== done && enabled && !prefersReducedMotion()
  useDismissOnInput(
    shown,
    useCallback(() => setDone(cpu), [cpu])
  )

  // 出していないときも「終わった」ことにする。後で「動き あり」にしたときに、出さないため
  useEffect(() => {
    if (!intro) return
    const timer = setTimeout(() => setDone(cpu), intro.until)
    return () => clearTimeout(timer)
  }, [cpu, intro])

  useEffect(() => {
    if (!shown || !intro || !playSound) return
    const timers = intro.chars
      .filter(({ char }, index) => index % 2 === 0 && !/[\s、。！？…]/.test(char))
      .map(({ at }) => setTimeout(() => playSound('letter'), intro.from + at))
    return () => timers.forEach(clearTimeout)
  }, [shown, intro, playSound])

  if (!shown) return null
  const { character, scene, from, chars } = intro
  const image = sceneImage(character, 'front')
  return (
    <div className="cpu-cut-in" data-testid="cpu-cut-in" aria-hidden="true">
      <div className="scene-stage" style={{ '--from': `${from}ms` } as CSSProperties}>
        <div className="cpu-cut-in__greeting">
          {image ? <img src={image} alt="" /> : <CpuAvatar character={character} kind="full" />}
          <p>
            <strong>{characterText(character).name}</strong>
            <span>
              {chars.map(({ char, at }, index) => (
                <i key={index} style={{ animationDelay: `${from + at}ms` }}>
                  {char}
                </i>
              ))}
            </span>
          </p>
        </div>
        {scene && (
          <div className="cpu-cut-in__scene">
            <CharacterScene character={character} kind={scene} />
          </div>
        )}
      </div>
    </div>
  )
}
