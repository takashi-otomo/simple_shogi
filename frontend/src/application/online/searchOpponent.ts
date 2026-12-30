/** 待合室で、相手が見つかるのを待つ */
import type { OnlineRooms, RoomSeat } from '../ports/onlineRooms'
import { keepLine, type LinkState } from './keepLine'
import { CLOSE, PING, PONG, type LobbyMessage } from './protocol'

/** busy: 入りすぎか、いまは新しい対局を受け付けていない */
export type SearchStop = 'version' | 'busy' | 'unreachable'

const STOPS: Readonly<Record<number, SearchStop>> = {
  [CLOSE.version]: 'version',
  [CLOSE.tooMany]: 'busy'
}

/** 続けてこれだけつながらなければ、探すのをやめる */
const MAX_FAILURES = 4

/** 返り値で、探すのをやめる */
export function searchOpponent(
  rooms: Pick<OnlineRooms, 'openLobby' | 'watchNetwork'>,
  on: {
    matched(seat: RoomSeat): void
    link(state: LinkState): void
    stop(reason: SearchStop): void
  }
): () => void {
  const line = keepLine<SearchStop>({
    open: rooms.openLobby,
    watchNetwork: rooms.watchNetwork,
    greeting: PING,
    // 合図の返事より先に、相手が見つかることもある
    isWelcome: (text) => text === PONG || text.startsWith('{'),
    stops: STOPS,
    onText(text) {
      const { room, seat, player } = JSON.parse(text) as LobbyMessage
      // 接続が閉じるのは待たない
      line.close()
      on.matched({ room, seat, player })
    },
    onLink: on.link,
    onStop: on.stop,
    onFail(failures, stop) {
      if (failures >= MAX_FAILURES) stop('unreachable')
    }
  })
  return line.close
}
