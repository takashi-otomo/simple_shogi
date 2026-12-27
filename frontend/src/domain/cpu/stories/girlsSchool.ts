/** 「女子高校の文化祭」の人物の、レベルとクセ。設定は docs/stories/girls-school、口上は src/presentation/stories/girlsSchool.ts */
import { defineMembers } from './defineMembers'

/** レベルの低い順。この順に並べて出す */
const BY_ID = defineMembers('girls-school', {
  temari: { level: 1, style: null, taste: 'drop' },
  takuma: { level: 2, style: null, taste: 'pawn' },
  aoba: { level: 3, style: null, taste: 'rook' },
  shizuho: { level: 4, style: 'yagura' },
  teppei: { level: 5, style: 'bougin' },
  ruri: { level: 6, style: 'kakukoukan-shikenbisha' },
  sumire: { level: 7, style: 'gangi' },
  lin: { level: 8, style: 'sangenbisha' },
  youko: { level: 9, style: 'gokigen-nakabisha' },
  hiroka: { level: 10, style: 'ibisha-anaguma' },
  saya: { level: 11, style: 'hayakurigin' },
  tomoka: { level: 12, style: 'migishikenbisha' },
  minato: { level: 13, style: 'shikenbisha' },
  uta: { level: 14, style: 'mukaibisha' },
  yuzu: { level: 15, style: 'shikenbisha-anaguma' },
  reina: { level: 16, style: 'yagura' },
  kimie: { level: 17, style: 'kakukoukan-shikenbisha' },
  yuri: { level: 18, style: 'bougin' },
  suyon: { level: 19, style: 'gangi' },
  nagi: { level: 20, style: null, anyStyle: true }
})

export type GirlsSchoolId = keyof typeof BY_ID

export const GIRLS_SCHOOL_MEMBERS = Object.values(BY_ID)
