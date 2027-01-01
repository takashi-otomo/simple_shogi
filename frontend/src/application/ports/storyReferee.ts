import type { StoryTicket, StoryWinReport, TicketRequest } from '../online/storyProof'
import type { Beyonds } from '../../domain/record/beyond'
import type { StoryId } from '../../domain/cpu/character'

/**
 * 始められなかった理由。
 * - unreachable: つながらない
 * - tooFast: 続けて頼みすぎている
 * - stopped: サーバーが受け付けていない
 * - outdated: 画面の版か、開いている相手が、サーバーと違う
 */
export type StoryProblem = 'unreachable' | 'tooFast' | 'stopped' | 'outdated'

export class StoryError extends Error {
  readonly problem: StoryProblem

  constructor(problem: StoryProblem) {
    super(problem)
    this.problem = problem
  }
}

/** 勝ちを送った結果。waiting は、つながらないので、あとで送り直す */
export type ClaimResult = 'accepted' | 'rejected' | 'waiting'

/** ストーリーの勝ちを確かめるサーバー。確かめ終わった進みは、storyProgress から読む */
export interface StoryReferee {
  /** 対局の券をもらう。もらえなければ、StoryError で失敗する */
  begin(request: Omit<TicketRequest, 'cpu' | 'proof'>): Promise<StoryTicket>
  /** レベル 20 の先の相手の、いまの様子。変わったときだけ、新しいものを返す */
  beyonds(): Beyonds
  claim(story: StoryId, ticket: StoryTicket, report: StoryWinReport): Promise<ClaimResult>
  /** 送れていない勝ちと、この先の相手の確かめを、いまと、つながったときに送る。変わったら知らせる。戻り値で止める */
  watch(onChange: () => void): () => void
}
