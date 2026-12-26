import type { CpuLevel } from '../domain/cpu/levels'

/** 段階ごとの、どんな相手かの説明。設定（levels.ts）を変えたら、docs/cpu-player.md の表と一緒に直す */
const TEXTS: Readonly<Record<CpuLevel, string>> = {
  1: '目の前の駒を取りたがる',
  2: '取れる駒は、ほぼ取る',
  3: '取り合いは分かるが、大駒も捨てる',
  4: '大駒は守るが、金銀を落とす',
  5: '歩の損くらいで済む',
  6: '駒の損得はほとんど間違えない',
  7: '相手の次の狙いに気づく',
  8: '3手詰を逃さず、避ける',
  9: '自分の次の狙いまで考える',
  10: 'いちばん先まで読む'
}

export const cpuLevelText = (level: CpuLevel): string => TEXTS[level]
