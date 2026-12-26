import type { ReactNode } from 'react'
import type { CpuStyle } from '../domain/cpu/style'
import './CpuAvatar.css'

/*
 * 戦法ごとの相手の姿（キツネ・フクロウ・ツバメ・クマ）。単純な図形だけで描く。
 * 丸い地の色まで絵に含めるので、明るい配色でも暗い配色でも同じに見える
 */
const FACES: Readonly<Record<CpuStyle, ReactNode>> = {
  bougin: (
    <>
      <circle cx="16" cy="16" r="15" fill="#cfe3d4" />
      <path d="M6 4 L14 11 L7 17 Z M26 4 L18 11 L25 17 Z" fill="#d9682b" />
      <path d="M5 14 Q16 6 27 14 L16 29 Z" fill="#e8772e" />
      <path d="M5 14 L14 20 L16 29 Z M27 14 L18 20 L16 29 Z" fill="#fff6e8" />
      <circle cx="11.5" cy="15.5" r="1.7" fill="#2b2118" />
      <circle cx="20.5" cy="15.5" r="1.7" fill="#2b2118" />
      <circle cx="16" cy="27" r="2" fill="#2b2118" />
    </>
  ),
  yagura: (
    <>
      <circle cx="16" cy="16" r="15" fill="#d5d3ee" />
      <path d="M6 5 L14 9 L7 14 Z M26 5 L18 9 L25 14 Z" fill="#6b4a30" />
      <ellipse cx="16" cy="18" rx="11" ry="11.5" fill="#8a6342" />
      <circle cx="11.5" cy="15" r="5" fill="#f6ead2" />
      <circle cx="20.5" cy="15" r="5" fill="#f6ead2" />
      <circle cx="11.5" cy="15" r="2.2" fill="#2b2118" />
      <circle cx="20.5" cy="15" r="2.2" fill="#2b2118" />
      <path d="M13.5 19 L18.5 19 L16 24 Z" fill="#e0a320" />
    </>
  ),
  shikenbisha: (
    <>
      <circle cx="16" cy="16" r="15" fill="#bfe1f4" />
      <circle cx="16" cy="16" r="11" fill="#23365c" />
      <path d="M7 19 Q16 15 25 19 Q23 27 16 27 Q9 27 7 19 Z" fill="#fbf7ef" />
      <path d="M11 19 Q16 17 21 19 Q19 23 16 23 Q13 23 11 19 Z" fill="#c2432f" />
      <circle cx="11.5" cy="13" r="2.4" fill="#fbf7ef" />
      <circle cx="20.5" cy="13" r="2.4" fill="#fbf7ef" />
      <circle cx="11.8" cy="13.2" r="1.4" fill="#171310" />
      <circle cx="20.2" cy="13.2" r="1.4" fill="#171310" />
      <path d="M13.5 15.5 L18.5 15.5 L16 19 Z" fill="#e0a320" />
    </>
  ),
  'ibisha-anaguma': (
    <>
      <circle cx="16" cy="16" r="15" fill="#f3dfae" />
      <circle cx="8.5" cy="8.5" r="4.5" fill="#6e4628" />
      <circle cx="23.5" cy="8.5" r="4.5" fill="#6e4628" />
      <circle cx="8.5" cy="8.5" r="2" fill="#c99a6b" />
      <circle cx="23.5" cy="8.5" r="2" fill="#c99a6b" />
      <circle cx="16" cy="17.5" r="11" fill="#87582f" />
      <ellipse cx="16" cy="22" rx="6" ry="4.8" fill="#e6c59a" />
      <circle cx="11.5" cy="15.5" r="1.6" fill="#2b2118" />
      <circle cx="20.5" cy="15.5" r="1.6" fill="#2b2118" />
      <ellipse cx="16" cy="20" rx="2.4" ry="1.7" fill="#2b2118" />
    </>
  )
}

/** CPU の相手のアバター。飾りなので読み上げない。大きさは置く側の CSS で変える */
export function CpuAvatar({ character }: { character: CpuStyle }) {
  return (
    <svg className="cpu-avatar" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      {FACES[character]}
    </svg>
  )
}
