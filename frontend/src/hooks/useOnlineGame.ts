import { useEffect, useEffectEvent, useRef, useState, type Dispatch } from 'react'
import { isAhead, type GameSession, type GameSessionAction } from '../application/gameSession'
import {
  countTap,
  NO_OPERATIONS,
  reportOperations,
  type Tap
} from '../application/online/operations'
import type { RoomTerms, ServerMessage } from '../application/online/protocol'
import type { LinkState } from '../application/online/keepLine'
import {
  connectRoom,
  type RoomConnection,
  type StopReason
} from '../application/online/roomConnection'
import { searchOpponent, type SearchStop } from '../application/online/searchOpponent'
import { receive, type ServedGame } from '../application/online/servedGame'
import {
  RoomError,
  type OnlineRooms,
  type RoomProblem,
  type RoomSeat
} from '../application/ports/onlineRooms'
import { encodeMove } from '../domain/shogi/moveCode'
import type { SideChoice } from '../domain/settings/types'
import type { Player } from '../domain/shogi/types'
import { screenKind } from './useCompactLayout'

/** 開いた招待のリンク。terms が null の間は、部屋を確かめている */
export interface Invitation {
  readonly room: string
  readonly terms: RoomTerms | null
  readonly free: Player | null
  readonly problem: RoomProblem | 'full' | 'gone' | null
}

/** 相手の番がこれより長引いたら、つながっているかをときどきたずねる */
const CHECK_PEER_MS = 30_000

const problemOf = (error: unknown): RoomProblem =>
  error instanceof RoomError ? error.problem : 'unreachable'

/** オンラインの対局。部屋につなぎ、届いた手を対局に反映し、自分の手を送る */
export function useOnlineGame({
  rooms,
  session,
  dispatch,
  onStart
}: {
  /** 使えない版では null */
  rooms: OnlineRooms | null
  session: GameSession
  dispatch: Dispatch<GameSessionAction>
  /** 2 人がそろって対局が始まるとき（開き直して続きから指すときも）に呼ぶ */
  onStart: (start: { terms: RoomTerms; you: Player }) => void
}) {
  const [seat, setSeat] = useState<RoomSeat | null>(() => rooms?.loadSeat() ?? null)
  const [served, setServed] = useState<ServedGame | null>(null)
  const [link, setLink] = useState<LinkState>('connecting')
  const [stopped, setStopped] = useState<StopReason | null>(null)
  const [invitation, setInvitation] = useState<Invitation | null>(null)
  const [problem, setProblem] = useState<RoomProblem | null>(null)
  const [busy, setBusy] = useState(false)
  /** 相手を探し始めた時刻。探していなければ null */
  const [searchSince, setSearchSince] = useState<number | null>(null)
  const [searchProblem, setSearchProblem] = useState<SearchStop | null>(null)

  const connection = useRef<RoomConnection | null>(null)
  /** 描画を待たずに次の通知を重ねるため、最新の対局を持つ */
  const latest = useRef<ServedGame | null>(null)
  /** 手が断られたので、次に届く局面に合わせ直す */
  const rejected = useRef(false)
  /** 投了を送った。届く前に切れたら、つなぎ直して送り直す */
  const resigning = useRef(false)
  /** この対局での操作の数 */
  const operations = useRef(NO_OPERATIONS)

  const takeSeat = (next: RoomSeat | null) => {
    rooms?.saveSeat(next)
    latest.current = null
    rejected.current = false
    resigning.current = false
    operations.current = NO_OPERATIONS
    setServed(null)
    setStopped(null)
    setLink('connecting')
    setSeat(next)
  }

  /** 指した手が、まだ部屋に届いていなければ送る */
  const sendMove = () => {
    const now = latest.current
    const { game, online } = session
    if (!now || !online || !isAhead(game, now.game, now.you)) return
    connection.current?.send({
      type: 'move',
      ply: now.game.kifu.length,
      code: encodeMove(game.kifu[now.game.kifu.length].move)
    })
  }

  const handleMessage = useEffectEvent((message: ServerMessage) => {
    const before = latest.current
    if (message.type === 'rejected') {
      if (message.reason !== 'notAbandoned') rejected.current = true
      return
    }
    const next = receive(before, message, Date.now())
    if (!next) return connection.current?.reopen()
    latest.current = next
    setServed(next)
    if (message.type === 'presence' || next.game.status === 'idle') return

    const starts = !before || before.game.status === 'idle'
    if (starts) onStart({ terms: next.terms, you: next.you })
    const force = starts || (message.type === 'state' && rejected.current)
    dispatch({
      type: 'SYNC',
      game: next.game,
      online: { you: next.you, clock: next.clock },
      force,
      furigoma:
        starts &&
        next.game.kifu.length === 0 &&
        next.terms.handicap === null &&
        (seat?.matched || seat?.invites?.side === 'random')
    })
    if (next.game.status === 'finished') {
      // 続きはないので、開き直しても戻らない
      rooms?.saveSeat(null)
      connection.current?.send({
        type: 'operations',
        ...reportOperations(operations.current, screenKind())
      })
      connection.current?.close()
      return
    }
    if (message.type !== 'state') return
    rejected.current = false
    if (!force) sendMove()
    if (resigning.current) connection.current?.send({ type: 'resign' })
  })

  const handleStop = useEffectEvent((reason: StopReason) => {
    // ほかの画面で開いたときは、その画面が席を使っている
    if (reason === 'gone') rooms?.saveSeat(null)
    setStopped(reason)
  })

  useEffect(() => {
    if (!rooms || !seat) return
    const opened = connectRoom(rooms, seat, {
      message: handleMessage,
      link: setLink,
      stop: handleStop
    })
    connection.current = opened
    return () => {
      opened.close()
      connection.current = null
    }
  }, [rooms, seat])

  const handleMatched = useEffectEvent((matched: RoomSeat) => {
    setSearchSince(null)
    takeSeat({ ...matched, matched: true })
  })
  const searching = searchSince !== null
  useEffect(() => {
    if (!rooms || !searching) return
    return searchOpponent(rooms, {
      matched: handleMatched,
      link: setLink,
      stop: (reason) => {
        setSearchSince(null)
        setSearchProblem(reason)
      }
    })
  }, [rooms, searching])

  const { game } = session
  const sendLatest = useEffectEvent(sendMove)
  useEffect(() => sendLatest(), [game])

  const playing = served?.game.status === 'playing'
  const peerTurn = playing && served.game.position.turn !== served.you
  useEffect(() => {
    if (!peerTurn) return
    const timer = setInterval(() => connection.current?.send({ type: 'checkPeer' }), CHECK_PEER_MS)
    return () => clearInterval(timer)
  }, [peerTurn, game])

  const lookAt = (room: string) => {
    if (!rooms || seat?.room === room) return
    const asked = { room, terms: null, free: null, problem: null }
    setInvitation(asked)
    rooms.find(room).then(
      (found) =>
        setInvitation({
          ...asked,
          terms: found?.terms ?? null,
          free: found?.free ?? null,
          problem: found ? (found.free ? null : 'full') : 'gone'
        }),
      (error) => setInvitation({ ...asked, problem: problemOf(error) })
    )
  }
  const lookAtOpened = useEffectEvent(lookAt)
  useEffect(() => rooms?.watchInvitation((room) => lookAtOpened(room)), [rooms])

  return {
    available: rooms !== null,
    /** 招待を作っているか、席に着こうとしている */
    busy,
    /** 招待を作れなかった理由 */
    problem,
    invitation,
    /** 部屋にいて、まだ始まっていない */
    waiting:
      seat && (!served || served.game.status === 'idle')
        ? {
            invites: seat.invites ?? null,
            link: rooms?.linkTo(seat.room) ?? '',
            share: rooms?.share ?? null
          }
        : null,
    link,
    stopped: playing || !served || served.game.status === 'idle' ? stopped : null,
    /** 対局中だけ */
    peerOfflineSince: playing ? served.peerOfflineSince : null,
    /** 相手の番が始まった時刻。自分の番なら null */
    peerTurnSince: peerTurn ? served.clock.receivedAt - served.clock.thinkMs : null,
    playing,

    async invite(terms: RoomTerms, side: SideChoice) {
      if (!rooms || busy) return
      setBusy(true)
      setProblem(null)
      try {
        takeSeat(await rooms.create(terms, side))
      } catch (error) {
        setProblem(problemOf(error))
      }
      setBusy(false)
    },
    clearProblem: () => {
      setProblem(null)
      setSearchProblem(null)
    },
    searchSince,
    /** 探すのをやめた理由 */
    searchProblem,
    search() {
      setSearchProblem(null)
      setLink('connecting')
      setSearchSince(Date.now())
    },
    stopSearch: () => setSearchSince(null),
    async accept() {
      if (!rooms || !invitation || busy) return
      setBusy(true)
      try {
        const joined = await rooms.join(invitation.room)
        if (joined) takeSeat(joined)
        setInvitation(joined ? null : { ...invitation, problem: 'full' })
      } catch (error) {
        setInvitation({ ...invitation, problem: problemOf(error) })
      }
      setBusy(false)
    },
    retry: () => invitation && lookAt(invitation.room),
    decline: () => setInvitation(null),
    /** 盤か持ち駒を押した。操作の数を数えるだけで、駒は動かさない */
    noteTap(tap: Tap) {
      const now = latest.current
      if (!now) return
      const turnMs = Date.now() - now.clock.receivedAt + now.clock.thinkMs
      operations.current = countTap(operations.current, session, tap, turnMs)
    },
    resign() {
      resigning.current = true
      connection.current?.send({ type: 'resign' })
    },
    claim: () => connection.current?.send({ type: 'claimAbandoned' }),
    /** 部屋を離れる。対局中なら投了、始まる前なら招待を取りやめる */
    leave() {
      if (!seat) return
      if (served?.game.status !== 'finished') {
        connection.current?.send({ type: playing ? 'resign' : 'cancel' })
      }
      takeSeat(null)
    }
  }
}

export type OnlineGame = ReturnType<typeof useOnlineGame>
