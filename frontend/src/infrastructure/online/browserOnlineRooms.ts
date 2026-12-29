/** ブラウザーから、対局の部屋のサーバーにつなぐ */
import { PROTOCOL_VERSION } from '../../application/online/protocol'
import {
  RoomError,
  type OnlineRooms,
  type RoomLine,
  type RoomLineHandlers,
  type RoomProblem,
  type RoomSeat
} from '../../application/ports/onlineRooms'

const SEAT_KEY = 'shogi-online-seat'
const API = '/api/rooms'
const TIMEOUT_MS = 10_000

const isSecret = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{32}$/.test(value)

/** 決まった番号以外の返事は、サーバーの不調とみなす。expected の番号なら null */
async function request<T>(path: string, expected: number, init?: RequestInit): Promise<T | null> {
  const response = await fetch(API + path, {
    ...init,
    signal: AbortSignal.timeout(TIMEOUT_MS)
  }).catch(() => {
    throw new RoomError('unreachable')
  })
  if (response.status === expected) return null
  // サーバーがない所では、画面のファイルが返ることがある
  const isJson = response.headers.get('Content-Type')?.includes('json')
  if (response.ok && isJson) return (await response.json()) as T
  const problems: Readonly<Record<number, RoomProblem>> = { 429: 'tooFast', 503: 'stopped' }
  throw new RoomError((isJson && problems[response.status]) || 'unreachable')
}

function connect(path: string, { onOpen, onText, onClose }: RoomLineHandlers): RoomLine {
  const socket = new WebSocket(location.origin.replace(/^http/, 'ws') + path)
  socket.onopen = onOpen
  socket.onmessage = ({ data }) => onText(String(data))
  socket.onclose = ({ code }) => onClose(code)
  return {
    send: (text) => socket.send(text),
    close: () => socket.close()
  }
}

const post = (body?: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })

export function createBrowserOnlineRooms(): OnlineRooms {
  return {
    async create(terms, side) {
      const seat = await request<RoomSeat>('', 0, post({ terms, side }))
      return { ...seat!, invites: { terms, side } }
    },
    find: (room) => request(`/${room}`, 404),
    async join(room) {
      const seat = await request<Omit<RoomSeat, 'room'>>(`/${room}/join`, 409, post())
      return seat && { ...seat, room }
    },
    open: (room, handlers) => connect(`${API}/${room}/socket`, handlers),
    openLobby: (handlers) => connect(`/api/match/socket?v=${PROTOCOL_VERSION}`, handlers),
    watchNetwork(listener) {
      const offline = () => listener(false)
      const online = () => listener(true)
      const shown = () => {
        if (document.visibilityState === 'visible') listener(true)
      }
      window.addEventListener('offline', offline)
      window.addEventListener('online', online)
      document.addEventListener('visibilitychange', shown)
      return () => {
        window.removeEventListener('offline', offline)
        window.removeEventListener('online', online)
        document.removeEventListener('visibilitychange', shown)
      }
    },
    loadSeat() {
      try {
        const saved = JSON.parse(localStorage.getItem(SEAT_KEY) ?? 'null') as RoomSeat | null
        const valid =
          isSecret(saved?.room) &&
          isSecret(saved.seat) &&
          (saved.player === 'sente' || saved.player === 'gote')
        return valid ? saved : null
      } catch {
        return null
      }
    },
    saveSeat(seat) {
      try {
        if (seat) localStorage.setItem(SEAT_KEY, JSON.stringify(seat))
        else localStorage.removeItem(SEAT_KEY)
      } catch {
        // 保存できなくても、開いている間は指せる
      }
    },
    linkTo: (room) => `${location.origin}${location.pathname}#room=${room}`,
    watchInvitation(listener) {
      const read = () => {
        const room = new URLSearchParams(location.hash.slice(1)).get('room')
        if (!isSecret(room)) return
        // 読み込み直したときに、もう一度招待として扱わない
        history.replaceState(null, '', location.pathname + location.search)
        listener(room)
      }
      read()
      window.addEventListener('hashchange', read)
      return () => window.removeEventListener('hashchange', read)
    },
    share:
      typeof navigator.share === 'function'
        ? async (link) => {
            // 共有の画面を閉じただけのときも失敗になる
            await navigator.share({ title: '将棋の招待', url: link }).catch(() => {})
          }
        : null
  }
}
