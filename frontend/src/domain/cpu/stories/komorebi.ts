/** 「こもれび町」の人物の、レベルとクセ。設定は docs/characters、口上は src/presentation/stories/komorebi.ts */
import type { CpuCharacter } from '../character'
import { defineMembers } from './defineMembers'

/** レベルの低い順。この順に並べて出す */
const BY_ID = defineMembers('komorebi', {
  fuuta: { level: 1, style: null, taste: 'pawn' },
  nodoka: { level: 1, style: null, taste: 'capture' },
  chikusa: { level: 1, style: null, taste: 'knight' },
  kakurou: { level: 2, style: null, taste: 'bishop' },
  kurumi: { level: 2, style: null, taste: 'drop' },
  seri: { level: 2, style: null, taste: 'rook' },
  nao: { level: 3, style: null, taste: 'rook' },
  iara: { level: 3, style: null, taste: 'knight' },
  takichi: { level: 3, style: null, taste: 'pawn' },
  ginta: { level: 4, style: 'bougin' },
  furiko: { level: 4, style: 'shikenbisha' },
  sylvie: { level: 5, style: 'gangi' },
  mimi: { level: 5, style: 'sangenbisha' },
  boan: { level: 6, style: 'hayakurigin' },
  kaname: { level: 6, style: 'mukaibisha' },
  daigo: { level: 7, style: 'gokigen-nakabisha' },
  ibuki: { level: 7, style: 'yagura' },
  miharu: { level: 8, style: 'migishikenbisha' },
  nadide: { level: 8, style: 'kakukoukan-shikenbisha' },
  kumakichi: { level: 9, style: 'ibisha-anaguma' },
  yomogi: { level: 9, style: 'shikenbisha-anaguma' },
  mizore: { level: 10, style: 'bougin' },
  ondrej: { level: 10, style: 'gangi' },
  kotetsu: { level: 11, style: 'hayakurigin' },
  tsumugi: { level: 11, style: 'sangenbisha' },
  maya: { level: 12, style: 'gokigen-nakabisha' },
  genzou: { level: 12, style: 'ibisha-anaguma' },
  killa: { level: 13, style: 'kakukoukan-shikenbisha' },
  ritsu: { level: 13, style: 'migishikenbisha' },
  hasune: { level: 14, style: 'mukaibisha' },
  towa: { level: 14, style: 'shikenbisha' },
  shino: { level: 15, style: 'yagura' },
  oto: { level: 16, style: 'sangenbisha' },
  ifeoma: { level: 17, style: 'hayakurigin' },
  yagura: { level: 18, style: 'yagura' },
  mujina: { level: 19, style: 'shikenbisha-anaguma' },
  chiyo: { level: 20, style: null, anyStyle: true }
})

export type KomorebiId = keyof typeof BY_ID

export const KOMOREBI_MEMBERS: readonly CpuCharacter[] = Object.values(BY_ID)

export const komorebiMember = (id: KomorebiId): CpuCharacter => BY_ID[id]
