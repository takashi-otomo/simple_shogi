import { useEffect, useState } from 'react'
import type { CpuOpponent } from '../domain/cpu/opponent'
import { prefersReducedMotion } from '../hooks/useArrival'
import { CPU_CHARACTERS, greetingOf } from '../presentation/cpuCharacters'
import { CpuAvatar } from './CpuAvatar'
import './CpuCutIn.css'

/** 帯が出て消えるまでの時間。CpuCutIn.css のアニメーションと同じにする */
export const CUT_IN_MS = 1600

export interface CpuCutInProps {
  /** 始まったばかりの対局の相手。名乗らないときは null。次の対局では別のオブジェクトを渡す */
  cpu: CpuOpponent | null
  /** 「動き あり」か */
  enabled: boolean
}

/**
 * 対局の始めに、盤の上を横切る名乗りの帯。押しても下の盤に届き、時計も CPU も止めない。
 * 同じ名前を対局者の欄で読めるので、帯は読み上げない
 */
export function CpuCutIn({ cpu, enabled }: CpuCutInProps) {
  const [done, setDone] = useState<CpuOpponent | null>(null)

  // 出していないときも「終わった」ことにする。後で「動き あり」にしたときに、出さないため
  useEffect(() => {
    if (!cpu) return
    const timer = setTimeout(() => setDone(cpu), CUT_IN_MS)
    return () => clearTimeout(timer)
  }, [cpu])

  if (!cpu?.character || cpu === done || !enabled || prefersReducedMotion()) return null
  const { name } = CPU_CHARACTERS[cpu.character]
  return (
    <div className="cpu-cut-in" data-testid="cpu-cut-in" aria-hidden="true">
      <div className="cpu-cut-in__band">
        <CpuAvatar character={cpu.character} kind="full" />
        <p>
          <strong>{name}</strong>
          <span>{greetingOf(cpu.character, cpu.style)}</span>
        </p>
      </div>
    </div>
  )
}
