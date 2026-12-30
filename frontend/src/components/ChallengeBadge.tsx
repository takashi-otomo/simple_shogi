/** 縛りで勝った印のバッジ（形の元は design/badges/） */
import type { ReactNode } from 'react'
import { CHALLENGES, type Challenge } from '../domain/cpu/challenge'
import { CHALLENGE_NAMES } from '../presentation/challengeText'
import './ChallengeBadge.css'

const SHAPES: Readonly<Record<Challenge, ReactNode>> = {
  quick: (
    <>
      <circle cx="24" cy="24" r="23" fill="#b8352a" stroke="#fff" strokeWidth="2" />
      <g fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="24" cy="27" r="11.5" />
        <path d="M20 9.5H28M24 10V15M34 16L36.5 13.5M24 20.5V27L29 30" />
      </g>
    </>
  ),
  handicap: (
    <>
      <circle cx="24" cy="24" r="23" fill="#1f6b45" stroke="#fff" strokeWidth="2" />
      <path d="M24 7.5L33 12L37 32H11L15 12Z" fill="#fff" />
      <path
        d="M24 13.5V24M18.6 20.2L24 25.8L29.4 20.2"
        fill="none"
        stroke="#1f6b45"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14 38.5H34"
        stroke="#fff"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeDasharray="4 5.6"
      />
    </>
  ),
  master: (
    <>
      <circle cx="24" cy="24" r="23" fill="#8a5c0c" stroke="#fff" strokeWidth="2" />
      <path d="M24 37L6.5 22A23 23 0 0 1 41.5 22Z" fill="#fff" />
      <path d="M24 36L15 16.5M24 36V14M24 36L33 16.5" stroke="#8a5c0c" strokeWidth="2.4" />
      <circle cx="24" cy="36.5" r="3.4" fill="#fff" />
    </>
  )
}

/** バッジの絵。飾りなので読み上げない */
export function ChallengeBadge({ challenge }: { challenge: Challenge }) {
  return (
    <svg className="challenge-badge" viewBox="0 0 48 48" aria-hidden="true">
      {SHAPES[challenge]}
    </svg>
  )
}

/** バッジの並び。まだないものは点線の丸 */
export function BadgeSlots({ worn }: { worn: readonly Challenge[] }) {
  const names = worn.map((challenge) => CHALLENGE_NAMES[challenge]).join('と')
  return (
    <span className="badge-slots" role="img" aria-label={names ? `${names}のバッジ` : 'バッジなし'}>
      {CHALLENGES.map((challenge) =>
        worn.includes(challenge) ? (
          <ChallengeBadge key={challenge} challenge={challenge} />
        ) : (
          <span key={challenge} className="badge-slots__empty" />
        )
      )}
    </span>
  )
}
