/** ストーリーの対局の条件。縛りで決まり、利用者は選ばない */
import type { TimeControl } from '../clock/types'
import { challengeHandicap, type Challenge } from '../cpu/challenge'
import type { CpuLevel } from '../cpu/levels'
import type { Handicap } from '../shogi/handicap'

const NO_LIMIT: TimeControl = { mainSeconds: 0, byoyomiSeconds: 0 }
const QUICK_TIME: TimeControl = { mainSeconds: 0, byoyomiSeconds: 30, considerationCount: 3 }
/** 達人には、考慮時間がない */
const MASTER_TIME: TimeControl = { mainSeconds: 0, byoyomiSeconds: 30 }

export interface StoryTerms {
  readonly handicap: Handicap | null
  readonly timeControl: TimeControl
}

/** ストーリーの対局の条件。縛りがなければ、平手で時間制限なし */
export const storyTerms = (challenge: Challenge | null, level: CpuLevel): StoryTerms => ({
  handicap: challenge === 'handicap' || challenge === 'master' ? challengeHandicap(level) : null,
  timeControl: challenge === 'quick' ? QUICK_TIME : challenge === 'master' ? MASTER_TIME : NO_LIMIT
})
