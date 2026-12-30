/** サーバーとの接続を保つ。自分の通信の状態を見分け、切れたらつなぎ直す。部屋と待合室の両方で使う */
import type { OnlineRooms, RoomLine, RoomLineHandlers } from '../ports/onlineRooms'
import { PING, PONG } from './protocol'

/** unstable: 合図の返事が遅い。lost: 切れて、つなぎ直している */
export type LinkState = 'connecting' | 'online' | 'unstable' | 'lost'

const PING_MS = 10_000
const SLOW_MS = 3_000
const LOST_MS = 10_000
const MAX_RETRY_MS = 5_000

export interface KeptLine {
  /** つながっていて送れたら true */
  send(text: string): boolean
  /** つなぎ直す */
  reopen(): void
  close(): void
}

export function keepLine<Stop>({
  open: openLine,
  watchNetwork,
  greeting,
  isWelcome,
  stops,
  onText,
  onLink,
  onStop,
  onFail
}: {
  open: (handlers: RoomLineHandlers) => RoomLine
  watchNetwork: OnlineRooms['watchNetwork']
  /** つながったら、はじめに送る */
  greeting: string
  /** 受け入れられたことを示す返事か。届くまでは、つながったとみなさない */
  isWelcome: (text: string) => boolean
  /** つなぎ直しても戻れない、切られた番号 */
  stops: Readonly<Record<number, Stop>>
  /** 合図の返事のほかが届いた */
  onText: (text: string) => void
  onLink: (state: LinkState) => void
  onStop: (reason: Stop) => void
  /** 続けて failures 回つながらなかった。やめるときは stop を呼ぶ */
  onFail: (failures: number, stop: (reason: Stop) => void) => void
}): KeptLine {
  let line: RoomLine | null = null
  let ready = false
  let link: LinkState = 'connecting'
  let failures = 0
  let closed = false
  let timers: ReturnType<typeof setTimeout>[] = []

  const clear = () => {
    timers.forEach(clearTimeout)
    timers = []
  }
  const after = (ms: number, action: () => void) => {
    timers.push(setTimeout(action, ms))
  }
  const show = (next: LinkState) => {
    if (next === link) return
    link = next
    onLink(next)
  }
  const hangUp = () => {
    clear()
    const old = line
    line = null
    ready = false
    old?.close()
  }
  const close = () => {
    if (closed) return
    closed = true
    hangUp()
    unwatch()
  }
  const stop = (reason: Stop) => {
    if (closed) return
    close()
    onStop(reason)
  }

  const ping = () => {
    clear()
    line?.send(PING)
    after(SLOW_MS, () => show('unstable'))
    after(LOST_MS, drop)
  }

  function drop() {
    hangUp()
    show('lost')
    failures++
    after(Math.min(MAX_RETRY_MS, 500 * 2 ** (failures - 1)), open)
    onFail(failures, (reason) => {
      if (!ready) stop(reason)
    })
  }

  function open() {
    if (closed) return
    hangUp()
    after(LOST_MS, drop)
    const current: RoomLine = openLine({
      onOpen() {
        if (line === current) current.send(greeting)
      },
      onText(text) {
        if (line !== current) return
        if (isWelcome(text)) {
          ready = true
          failures = 0
        }
        if (!ready) return
        // 何か届けば、つながっている
        clear()
        after(PING_MS, ping)
        show('online')
        if (text !== PONG) onText(text)
      },
      onClose(code) {
        if (line !== current) return
        if (code in stops) stop(stops[code])
        else drop()
      }
    })
    line = current
  }

  const unwatch = watchNetwork((reachable) => {
    if (!reachable) drop()
    else if (link === 'lost') open()
    else if (ready) ping()
  })
  open()

  return {
    send(text) {
      if (!ready || !line) return false
      line.send(text)
      return true
    },
    reopen: open,
    close
  }
}
