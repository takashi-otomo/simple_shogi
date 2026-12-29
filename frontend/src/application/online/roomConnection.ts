/** 部屋につなぎ続ける。自分の通信の状態を見分け、切れたらつなぎ直す */
import type { OnlineRooms, RoomLine } from '../ports/onlineRooms'
import {
  CLOSE,
  PING,
  PONG,
  PROTOCOL_VERSION,
  type ClientMessage,
  type ServerMessage
} from './protocol'

/** unstable: 合図の返事が遅い。lost: 切れて、つなぎ直している */
export type LinkState = 'connecting' | 'online' | 'unstable' | 'lost'

/** つなぎ直しても戻れない理由 */
export type StopReason = 'replaced' | 'version' | 'gone'

const PING_MS = 10_000
const SLOW_MS = 3_000
const LOST_MS = 10_000
const MAX_RETRY_MS = 5_000

const STOPS: Readonly<Record<number, StopReason>> = {
  [CLOSE.replaced]: 'replaced',
  [CLOSE.version]: 'version',
  [CLOSE.wrongSeat]: 'gone',
  [CLOSE.gone]: 'gone'
}

export interface RoomConnection {
  /** つながっていて送れたら true */
  send(message: ClientMessage): boolean
  /** つなぎ直して、いまの局面をもらい直す */
  reopen(): void
  close(): void
}

export function connectRoom(
  rooms: Pick<OnlineRooms, 'open' | 'find' | 'watchNetwork'>,
  { room, seat }: { room: string; seat: string },
  on: {
    message(message: ServerMessage): void
    link(state: LinkState): void
    stop(reason: StopReason): void
  }
): RoomConnection {
  let line: RoomLine | null = null
  /** 部屋から、いまの局面が届いたか */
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
    on.link(next)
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
  const stop = (reason: StopReason) => {
    if (closed) return
    close()
    on.stop(reason)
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
    // 部屋がなくなっていても、つながらないとしか分からないので、ときどき確かめる
    if (failures % 3 !== 0) return
    rooms.find(room).then(
      (found) => {
        if (!found && !ready) stop('gone')
      },
      () => {}
    )
  }

  function open() {
    if (closed) return
    hangUp()
    after(LOST_MS, drop)
    const current: RoomLine = rooms.open(room, {
      onOpen() {
        if (line !== current) return
        const hello: ClientMessage = { type: 'hello', version: PROTOCOL_VERSION, seat }
        current.send(JSON.stringify(hello))
      },
      onText(text) {
        if (line !== current) return
        const message = text === PONG ? null : (JSON.parse(text) as ServerMessage)
        if (message?.type === 'state') {
          ready = true
          failures = 0
        }
        if (!ready) return
        // 何か届けば、つながっている
        clear()
        after(PING_MS, ping)
        show('online')
        if (message) on.message(message)
      },
      onClose(code) {
        if (line !== current) return
        const reason = STOPS[code]
        if (reason) stop(reason)
        else drop()
      }
    })
    line = current
  }

  const unwatch = rooms.watchNetwork((reachable) => {
    if (!reachable) drop()
    else if (link === 'lost') open()
    else if (ready) ping()
  })
  open()

  return {
    send(message) {
      if (!ready || !line) return false
      line.send(JSON.stringify(message))
      return true
    },
    reopen: open,
    close
  }
}
