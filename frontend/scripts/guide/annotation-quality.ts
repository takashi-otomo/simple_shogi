/**
 * 注釈の検査の入口。検査の本体は checks/ の部品（1 つ 1 ファイル群、登録は checks/index.ts）。
 * 重なりなどの致命的な問題は layoutAnnotations が例外にして撮影を止めるので、ここでは扱わない
 */
export { runChecks, CHECKS, LEVEL_OVERRIDES } from './checks'
export type { TextBox } from './checks'
