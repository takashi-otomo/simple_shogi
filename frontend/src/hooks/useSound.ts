import { useCallback, useRef, useState } from 'react'
import {
  getAudioContextClass,
  loadSoundEnabled,
  saveSoundEnabled,
  synthesize,
  type SoundKind
} from '../domain/sound'

export interface UseSound {
  enabled: boolean
  setEnabled: (enabled: boolean) => void
  play: (kind: SoundKind) => void
}

/** 駒音・王手の音を Web Audio で合成して鳴らす。設定は localStorage に保存する */
export function useSound(): UseSound {
  const [enabled, setEnabledState] = useState(loadSoundEnabled)
  const enabledRef = useRef(enabled)
  const ctxRef = useRef<AudioContext | null>(null)

  const setEnabled = useCallback((value: boolean) => {
    enabledRef.current = value
    setEnabledState(value)
    saveSoundEnabled(value)
  }, [])

  const play = useCallback((kind: SoundKind) => {
    if (!enabledRef.current) return
    try {
      if (!ctxRef.current) {
        const Ctor = getAudioContextClass()
        if (!Ctor) return
        // ブラウザは利用者の操作の前に音を出させないので、最初の play のときに作る
        ctxRef.current = new Ctor()
      }
      const ctx = ctxRef.current
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
      synthesize(ctx, kind)
    } catch {
      // 音が出せなくても対局は続ける
    }
  }, [])

  return { enabled, setEnabled, play }
}
