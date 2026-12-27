/** 「こもれび町」の人物の、レベルとクセ。設定は docs/characters、口上は src/presentation/stories/komorebi.ts */
import type { CpuCharacter } from '../character'
import { defineMembers } from './defineMembers'

/** レベルの低い順。この順に並べて出す */
const BY_ID = defineMembers('komorebi', {
  fuuta: { level: 1, style: null, taste: 'pawn' },
  nodoka: { level: 1, style: null, taste: 'capture' },
  kakurou: { level: 2, style: null, taste: 'bishop' },
  kurumi: { level: 2, style: null, taste: 'drop' },
  nao: { level: 3, style: null, taste: 'rook' },
  iara: { level: 3, style: null, taste: 'knight' },
  ginta: { level: 4, style: 'bougin' },
  furiko: { level: 4, style: 'shikenbisha' },
  sylvie: { level: 5, style: 'gangi' },
  mimi: { level: 5, style: 'sangenbisha' },
  boan: { level: 6, style: 'hayakurigin' },
  kaname: { level: 6, style: 'mukaibisha' },
  yagura: { level: 7, style: 'yagura' },
  daigo: { level: 7, style: 'gokigen-nakabisha' },
  miharu: { level: 8, style: 'migishikenbisha' },
  nadide: { level: 8, style: 'kakukoukan-shikenbisha' },
  kumakichi: { level: 9, style: 'ibisha-anaguma' },
  mujina: { level: 9, style: 'shikenbisha-anaguma' },
  chiyo: { level: 10, style: null, anyStyle: true }
})

export type KomorebiId = keyof typeof BY_ID

export const KOMOREBI_MEMBERS: readonly CpuCharacter[] = Object.values(BY_ID)

export const komorebiMember = (id: KomorebiId): CpuCharacter => BY_ID[id]
