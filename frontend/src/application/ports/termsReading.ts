/** 利用規約とサイトポリシーの、どの版まで読んだか */
export interface TermsReadingRepository {
  /** 最後に読んだ版。まだ読んでいなければ null */
  load(): string | null
  save(version: string): void
}
