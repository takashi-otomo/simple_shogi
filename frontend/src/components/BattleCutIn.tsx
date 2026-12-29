import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import type { BattleMood, CueKind } from '../application/battleMood'
import type { CpuCharacter } from '../domain/cpu/character'
import { ARRIVAL_MS, prefersReducedMotion } from '../hooks/useArrival'
import { useDismissOnInput } from '../hooks/useDismissOnInput'
import { cueImage, eyesOf } from '../presentation/sceneImages'
import { CUE_MS, CUE_WORDS } from '../presentation/scenes'
import './CharacterScene.css'
import './BattleCutIn.css'

export interface BattleCutInProps {
  character: CpuCharacter | null | undefined
  /** いまの手で出すカットイン。次の手では別のオブジェクトか null を渡す */
  cue: BattleMood['cue']
  /** 「動き あり」か */
  enabled: boolean
}

/** 対局中に、CPU の駒が着いてから盤の上に出すカットイン。盤を押すとその手を受けて消え、時計は止めない */
export function BattleCutIn({ character, cue, enabled }: BattleCutInProps) {
  const [playing, setPlaying] = useState<BattleMood['cue']>(null)
  const [done, setDone] = useState<BattleMood['cue']>(null)
  const image = character && cueImage(character)
  const waiting = cue !== null && cue !== done && enabled && !!image && !prefersReducedMotion()
  useDismissOnInput(
    waiting,
    useCallback(() => setDone(cue), [cue])
  )

  // 出さないときも「終わった」ことにする。後で「動き あり」にしたときに、出さないため
  useEffect(() => {
    if (!cue) return
    const start = setTimeout(() => setPlaying(cue), ARRIVAL_MS)
    const end = setTimeout(() => setDone(cue), ARRIVAL_MS + CUE_MS[cue.kind])
    return () => {
      clearTimeout(start)
      clearTimeout(end)
    }
  }, [cue])

  if (!waiting || playing !== cue) return null
  const [x, y] = eyesOf(character!)
  return (
    <div className="battle-cut-in" data-testid="battle-cut-in" aria-hidden="true">
      <div className="scene-stage">
        <Cue kind={cue.kind} image={image} x={x} y={y} photo={character!.story !== 'komorebi'} />
      </div>
    </div>
  )
}

interface CueProps {
  kind: CueKind
  image: string
  x: number
  y: number
  /** 写真はイラストより顔が小さく写っているので、大きく見せる */
  photo: boolean
}

function Cue({ kind, image, x, y, photo }: CueProps) {
  const style = {
    '--d': `${CUE_MS[kind]}ms`,
    '--x': `${-x * 100}%`,
    '--y': `${-y * 100}%`,
    '--zoom': photo ? 1.4 : 1
  }
  const face = <img src={image} alt="" />
  return (
    <div className={`scene cue--${kind}`} style={style as CSSProperties} data-cue={kind}>
      <i className="cue__dim" />
      {kind === 'check' && (
        <>
          <i className="cue__ring" />
          <b className="cue__stamp">{CUE_WORDS.check}</b>
          {face}
        </>
      )}
      {kind === 'decisive' && (
        <>
          <div className="cue__band">
            <i className="cue__lines" />
            {face}
          </div>
          <b className="scene__word">{CUE_WORDS.decisive}</b>
        </>
      )}
      {kind === 'mate' && (
        <>
          <div className="cue__slit">
            {face}
            <i className="cue__flash" />
          </div>
          <b className="scene__word">{CUE_WORDS.mate}</b>
        </>
      )}
    </div>
  )
}
