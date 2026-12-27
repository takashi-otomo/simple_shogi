import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { analyzeGame } from '../application/analyzeGame'
import type { PositionAnalyst } from '../application/ports/positionAnalyst'
import { ANALYSIS_VERSION, type GameAnalysis } from '../domain/cpu/analysis'
import type { Position } from '../domain/shogi/types'

export type AnalysisState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'running'; readonly done: number }
  | { readonly kind: 'failed' }

/** 対局の形勢を調べる。start で始め（startsNow なら最初から始める）、stop か画面を閉じたときに止める */
export function useGameAnalysis(
  positions: readonly Position[],
  analyst: PositionAnalyst,
  onDone: (analysis: GameAnalysis) => void,
  startsNow = false
): { state: AnalysisState; start(): void; stop(): void } {
  const [state, setState] = useState<AnalysisState>(
    startsNow ? { kind: 'running', done: 0 } : { kind: 'idle' }
  )
  const running = useRef<AbortController | null>(null)

  const stop = useCallback(() => {
    running.current?.abort()
    running.current = null
    setState({ kind: 'idle' })
  }, [])

  const run = () => {
    running.current?.abort()
    const controller = new AbortController()
    running.current = controller
    analyzeGame(positions, analyst, controller.signal, (done) =>
      setState({ kind: 'running', done })
    ).then(
      (evaluations) => {
        setState({ kind: 'idle' })
        onDone({ version: ANALYSIS_VERSION, evaluations })
      },
      () => {
        if (!controller.signal.aborted) setState({ kind: 'failed' })
      }
    )
  }

  const start = () => {
    setState({ kind: 'running', done: 0 })
    run()
  }

  const runNow = useEffectEvent(() => {
    if (startsNow) run()
  })
  useEffect(() => {
    runNow()
    return () => running.current?.abort()
  }, [])

  return { state, start, stop }
}
