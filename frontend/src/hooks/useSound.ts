import { useCallback, useRef, useState } from 'react'
import type { SoundKind, SoundPlayer, SoundSettingRepository } from '../application/ports/sound'

export interface UseSound {
  enabled: boolean
  setEnabled: (enabled: boolean) => void
  play: (kind: SoundKind) => void
}

/** 音の切り替えと再生。設定は setting に保存し、切っている間は player を呼ばない */
export function useSound(player: SoundPlayer, setting: SoundSettingRepository): UseSound {
  const [enabled, setEnabledState] = useState(() => setting.load())
  const enabledRef = useRef(enabled)

  const setEnabled = useCallback(
    (value: boolean) => {
      enabledRef.current = value
      setEnabledState(value)
      setting.save(value)
    },
    [setting]
  )

  const play = useCallback(
    (kind: SoundKind) => {
      if (enabledRef.current) player.play(kind)
    },
    [player]
  )

  return { enabled, setEnabled, play }
}
