/**
 * 戦法ガイドの指し手。戦法ごとに、初手からの指し手を 1 本の列で書く。
 * 書き方は撮影用のシナリオ（src/guide/scenarios.ts）と同じ:
 *   '2726' = ２七から２六へ、末尾の '+' は成る、'=' は成らない、'bishop*55' は持ち駒を打つ。
 * 先手から交互に指す。場面は「この列の何手目まで指した局面か」で表す
 */
export type TacticId =
  | 'bougin'
  | 'yagura'
  | 'kakugawari'
  | 'aigakari'
  | 'yokofudori'
  | 'shikenbisha'
  | 'sangenbisha'
  | 'gokigen-nakabisha'
  | 'mukaibisha'
  | 'ibisha-anaguma'

export const TACTIC_MOVES: Record<TacticId, readonly string[]> = {
  // 原始棒銀の出だし（最初の 7 手は試作で使うので変えない）
  bougin: ['2726', '8384', '2625', '8485', '3938', '4132', '3827'],
  yagura: [],
  kakugawari: [],
  aigakari: [],
  yokofudori: [],
  shikenbisha: [],
  sangenbisha: [],
  'gokigen-nakabisha': [],
  mukaibisha: [],
  'ibisha-anaguma': []
}
