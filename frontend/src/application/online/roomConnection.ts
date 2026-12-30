/** 部屋につなぎ続ける */
import type { OnlineRooms } from '../ports/onlineRooms'
import { keepLine, type LinkState } from './keepLine'
import { CLOSE, PROTOCOL_VERSION, type ClientMessage, type ServerMessage } from './protocol'

/** つなぎ直しても戻れない理由 */
export type StopReason = 'replaced' | 'version' | 'gone'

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
  const hello: ClientMessage = { type: 'hello', version: PROTOCOL_VERSION, seat }
  const line = keepLine<StopReason>({
    open: (handlers) => rooms.open(room, handlers),
    watchNetwork: rooms.watchNetwork,
    greeting: JSON.stringify(hello),
    isWelcome: (text) =>
      text.startsWith('{') && (JSON.parse(text) as ServerMessage).type === 'state',
    stops: STOPS,
    onText: (text) => on.message(JSON.parse(text) as ServerMessage),
    onLink: on.link,
    onStop: on.stop,
    onFail(failures, stop) {
      // 部屋がなくなっていても、つながらないとしか分からないので、ときどき確かめる
      if (failures % 3 !== 0) return
      rooms.find(room).then(
        (found) => {
          if (!found) stop('gone')
        },
        () => {}
      )
    }
  })
  return {
    send: (message) => line.send(JSON.stringify(message)),
    reopen: line.reopen,
    close: line.close
  }
}
