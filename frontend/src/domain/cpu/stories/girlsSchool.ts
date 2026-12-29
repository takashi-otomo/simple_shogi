/** 「澄浜女子高校の文化祭」の人物の、レベルとクセ。設定は docs/stories/girls-school、口上は src/presentation/stories/girlsSchool.ts */
import { defineMembers } from './defineMembers'

/** レベルの低い順。この順に並べて出す */
const BY_ID = defineMembers('girls-school', {
  temari: { level: 1, style: null, taste: 'drop' },
  mahiro: { level: 1, style: null, taste: 'capture' },
  koko: { level: 1, style: null, taste: 'knight' },
  takuma: { level: 2, style: null, taste: 'pawn' },
  tsugumi: { level: 2, style: null, taste: 'bishop' },
  hana: { level: 2, style: null, taste: 'pawn' },
  aoba: { level: 3, style: null, taste: 'rook' },
  minori: { level: 3, style: null, taste: 'rook' },
  noa: { level: 3, style: null, taste: 'drop' },
  shizuho: { level: 4, style: 'yagura' },
  ichika: { level: 4, style: 'gokigen-nakabisha' },
  teppei: { level: 5, style: 'bougin' },
  wataru: { level: 5, style: 'shikenbisha' },
  ruri: { level: 6, style: 'kakukoukan-shikenbisha' },
  anu: { level: 6, style: 'sangenbisha' },
  sumire: { level: 7, style: 'gangi' },
  chikage: { level: 7, style: 'migishikenbisha' },
  lin: { level: 8, style: 'sangenbisha' },
  fuyuko: { level: 8, style: 'ibisha-anaguma' },
  youko: { level: 9, style: 'gokigen-nakabisha' },
  ayame: { level: 9, style: 'hayakurigin' },
  hiroka: { level: 10, style: 'ibisha-anaguma' },
  sosuke: { level: 10, style: 'mukaibisha' },
  saya: { level: 11, style: 'hayakurigin' },
  natsume: { level: 11, style: 'shikenbisha-anaguma' },
  tomoka: { level: 12, style: 'migishikenbisha' },
  shiori: { level: 12, style: 'yagura' },
  minato: { level: 13, style: 'shikenbisha' },
  fumino: { level: 13, style: 'kakukoukan-shikenbisha' },
  uta: { level: 14, style: 'mukaibisha' },
  kanae: { level: 14, style: 'gangi' },
  yuzu: { level: 15, style: 'shikenbisha-anaguma' },
  reina: { level: 16, style: 'yagura' },
  kimie: { level: 17, style: 'kakukoukan-shikenbisha' },
  yuri: { level: 18, style: 'bougin' },
  suyon: { level: 19, style: 'gangi' },
  nagi: { level: 20, style: null, anyStyle: true }
})

export type GirlsSchoolId = keyof typeof BY_ID

export const GIRLS_SCHOOL_MEMBERS = Object.values(BY_ID)
