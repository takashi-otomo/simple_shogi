/** 「古いアパートの将棋大会」の人物の、レベルとクセ。設定は docs/stories/apartment、口上は src/presentation/stories/apartment.ts */
import { defineMembers } from './defineMembers'

/** レベルの低い順。この順に並べて出す */
const BY_ID = defineMembers('apartment', {
  mayu: { level: 1, style: null, taste: 'capture' },
  kohei: { level: 2, style: null, taste: 'pawn' },
  misao: { level: 3, style: null, taste: 'rook' },
  hatsue: { level: 4, style: 'bougin' },
  mine: { level: 5, style: 'sangenbisha' },
  yoriko: { level: 6, style: 'shikenbisha' },
  fumi: { level: 7, style: 'gangi' },
  kayo: { level: 8, style: 'mukaibisha' },
  kengo: { level: 9, style: 'kakukoukan-shikenbisha' },
  akiko: { level: 10, style: 'ibisha-anaguma' },
  reiko: { level: 11, style: 'hayakurigin' },
  shunsuke: { level: 12, style: 'migishikenbisha' },
  miyabi: { level: 13, style: 'gokigen-nakabisha' },
  ilona: { level: 14, style: 'shikenbisha-anaguma' },
  sumie: { level: 15, style: 'yagura' },
  saeko: { level: 16, style: 'hayakurigin' },
  shiho: { level: 17, style: 'yagura' },
  ikuyo: { level: 18, style: 'bougin' },
  yaichi: { level: 19, style: 'gangi' },
  izumi: { level: 20, style: null, anyStyle: true }
})

export type ApartmentId = keyof typeof BY_ID

export const APARTMENT_MEMBERS = Object.values(BY_ID)
