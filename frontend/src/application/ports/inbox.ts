/** 届いた通知の id ごとの、届いた時刻と、読んだか */
export type InboxMemory = Readonly<
  Record<
    string,
    {
      /** ISO 8601。いつ届いたか分からなければ null */
      readonly at: string | null
      readonly read: boolean
    }
  >
>

export interface InboxRepository {
  /** まだ保存していない、または壊れていて読めなければ null */
  load(): InboxMemory | null
  save(memory: InboxMemory): void
}
