/** テスト用の、対局の部屋。届く通知は、テストから送る */
import { act } from '@testing-library/react'
import type {
  OnlineRooms,
  RoomLine,
  RoomLineHandlers,
  RoomSeat
} from '../application/ports/onlineRooms'
import { UNSPENT } from '../domain/clock/timeControl'
import type {
  ClientMessage,
  ClockView,
  LobbyMessage,
  ServerMessage
} from '../application/online/protocol'

export const ROOM = 'a'.repeat(32)
export const TERMS = { timeControl: { mainSeconds: 600, byoyomiSeconds: 30 }, handicap: null }
export const CLOCK: ClockView = { spent: { sente: UNSPENT, gote: UNSPENT }, thinkMs: 0 }

export function stateOf(
  you: 'sente' | 'gote',
  more: Partial<Extract<ServerMessage, { type: 'state' }>> = {}
): ServerMessage {
  return {
    type: 'state',
    you,
    status: 'playing',
    terms: TERMS,
    moves: [],
    clock: CLOCK,
    online: { sente: true, gote: true },
    ending: null,
    ...more
  }
}

export function createFakeRooms(first: { seat?: RoomSeat | null; invited?: string } = {}) {
  let saved = first.seat ?? null
  let network: (reachable: boolean) => void = () => {}
  const lines: { handlers: RoomLineHandlers; sent: string[]; closed: boolean }[] = []
  const last = () => lines[lines.length - 1]

  const openLine = (handlers: RoomLineHandlers): RoomLine => {
    const line = { handlers, sent: [] as string[], closed: false }
    lines.push(line)
    return {
      send: (text) => void line.sent.push(text),
      close: () => {
        line.closed = true
      }
    }
  }

  const rooms: OnlineRooms = {
    create: async (terms, side) => ({
      room: ROOM,
      seat: 'b'.repeat(32),
      player: side === 'gote' ? 'gote' : 'sente',
      invites: { terms, side, expiresAt: Date.parse('2026-12-31T09:05:00Z') }
    }),
    find: async () => ({ terms: TERMS, free: 'gote' }),
    join: async (room) => ({ room, seat: 'c'.repeat(32), player: 'gote' }),
    open: (_room, handlers) => openLine(handlers),
    openLobby: openLine,
    watchNetwork(listener) {
      network = listener
      return () => {
        network = () => {}
      }
    },
    loadSeat: () => saved,
    saveSeat: (seat) => {
      saved = seat
    },
    linkTo: (room) => `https://example.com/#room=${room}`,
    watchInvitation(listener) {
      if (first.invited) listener(first.invited)
      return () => {}
    }
  }
  return {
    rooms,
    lines,
    /** いまの接続で送られた通知。合図は除く */
    sent: () =>
      last()
        .sent.filter((text) => text !== 'ping')
        .map((text) => JSON.parse(text) as ClientMessage),
    connect: () => act(() => last().handlers.onOpen()),
    receive: (message: ServerMessage | LobbyMessage | 'pong') =>
      act(() => last().handlers.onText(message === 'pong' ? message : JSON.stringify(message))),
    hangUp: (code = 1006) => act(() => last().handlers.onClose(code)),
    network: (reachable: boolean) => act(() => network(reachable)),
    seat: () => saved
  }
}
