import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent
} from 'react'
import { flushSync } from 'react-dom'
import type { Selection } from '../application/gameSession'
import { sameSquare } from '../domain/shogi/square'
import type { HandPieceType, Square } from '../domain/shogi/types'
import { prefersReducedMotion } from './useArrival'

/** 離した駒が、マスの中央に収まるまでの時間。DragPiece.css の --settle-ms と同じにする */
export const SETTLE_MS = 120

/** 指せなかった駒が、元の場所へ戻る時間。DragPiece.css の --return-ms と同じにする */
export const RETURN_MS = 200

/** これより大きく動いたら、押したのではなく、ドラッグと見なす（px）。指は、押すだけでも少しずれる */
const MOUSE_SLOP = 4
const TOUCH_SLOP = 10

type DragSource = NonNullable<Selection>

interface Point {
  readonly x: number
  readonly y: number
}

export interface PieceDrag {
  readonly source: DragSource
  /** つかんだときの、駒の中心 */
  readonly origin: Point
  /** 指かペンでつかんだ */
  readonly touch: boolean
  /** held: 運んでいる、returning: 戻っている、settling: 行き先に収まっている、waiting: 行き先で、成るかを選ぶのを待っている */
  readonly phase: 'held' | 'returning' | 'settling' | 'waiting'
  /** 真下の、行けるマス */
  readonly over: Square | null
}

interface Press extends Point {
  readonly id: number
  readonly source: DragSource
  readonly element: Element
  readonly touch: boolean
}

const sameSource = (a: DragSource, b: DragSource) =>
  a.kind === 'square'
    ? b.kind === 'square' && sameSquare(a.square, b.square)
    : b.kind === 'hand' && a.pieceType === b.pieceType

const centerOf = (element: Element): Point => {
  const { x, y, width, height } = element.getBoundingClientRect()
  return { x: x + width / 2, y: y + height / 2 }
}

const squareOf = (element: Element | null): Square | null => {
  const code = element?.closest<HTMLElement>('[data-square]')?.dataset.square
  if (!code) return null
  const [row, col] = code.split('-').map(Number)
  return { row, col }
}

/** 押した要素が、つかめる駒なら、その場所 */
const pressedSource = (
  target: Element
): { source: DragSource; element: HTMLElement } | undefined => {
  const element = target.closest<HTMLElement>('[data-grabbable]')
  if (!element) return undefined
  const pieceType = element.dataset.pieceType as HandPieceType | undefined
  if (pieceType) return { source: { kind: 'hand', pieceType }, element }
  const square = squareOf(element)
  return square ? { source: { kind: 'square', square }, element } : undefined
}

export interface PieceDragOptions {
  selected: Selection
  /** 選んだ駒の、行けるマス */
  targets: readonly Square[]
  /** 自分が指せるか。指せなくなったら、つかんでいる駒は元へ戻る */
  enabled: boolean
  /** 成るかを選ぶのを待っているか */
  choosing: boolean
  animates: boolean
  /** つかんだ駒を選ぶ。もう選んであれば呼ばない */
  onGrab: (source: DragSource) => void
  /** 行けるマスに収まった */
  onDrop: (square: Square) => void
  /** 選ぶのをやめる */
  onCancel: () => void
}

/**
 * 盤の駒と持ち駒を、ドラッグで動かす（#588）。押して選ぶ操作と同じ選択を使い、指し手の判定は呼び出し側に任せる。
 * 駒が行き先に収まってから指すので、取られる駒・駒音・裏返しは、収まるのと同時に変わる。
 * 盤と持ち駒を囲む要素に areaProps を、ポインターに付いて動く駒に pieceRef を付ける。
 */
export function usePieceDrag({
  selected,
  targets,
  enabled,
  choosing,
  animates,
  onGrab,
  onDrop,
  onCancel
}: PieceDragOptions) {
  const [drag, setDrag] = useState<PieceDrag | null>(null)
  const pieceRef = useRef<HTMLSpanElement>(null)
  const pressRef = useRef<Press | null>(null)
  const pointRef = useRef<Point>({ x: 0, y: 0 })
  /** ドラッグの後に届くクリックを、押す操作にしない */
  const ignoresClickRef = useRef(false)
  const moves = () => animates && !prefersReducedMotion()

  // 時間切れ・待った・相手の手などで、つかんでいる駒を選んでいない状態になったら、運ぶのをやめる
  if (drag && drag.phase !== 'returning') {
    const holds =
      drag.phase === 'waiting'
        ? choosing
        : enabled && selected !== null && sameSource(drag.source, selected)
    if (!holds) {
      setDrag(
        drag.phase !== 'waiting' && moves() ? { ...drag, phase: 'returning', over: null } : null
      )
    }
  }

  const place = ({ x, y }: Point) => {
    pieceRef.current?.style.setProperty('--x', `${x}px`)
    pieceRef.current?.style.setProperty('--y', `${y}px`)
  }

  useLayoutEffect(() => {
    if (!drag) return
    if (drag.phase === 'held') return place(pointRef.current)
    if (drag.phase === 'returning') return place(drag.origin)
    const { row, col } = drag.over!
    const target = document.querySelector(`[data-square="${row}-${col}"] .board-cell`)
    if (target) place(centerOf(target))
  }, [drag])

  const play = (held: PieceDrag) => {
    setDrag({ ...held, phase: 'waiting' })
    onDrop(held.over!)
  }
  const settled = useEffectEvent(play)

  const phase = drag?.phase
  useEffect(() => {
    if (phase !== 'returning' && phase !== 'settling') return
    const timer = setTimeout(
      () => {
        if (phase === 'settling' && drag) settled(drag)
        else setDrag(null)
      },
      phase === 'settling' ? SETTLE_MS : RETURN_MS
    )
    return () => clearTimeout(timer)
  }, [drag, phase])

  /** 真下の、行けるマス */
  const targetAt = ({ x, y }: Point) => {
    const square = squareOf(document.elementFromPoint(x, y))
    return (square && targets.find((target) => sameSquare(target, square))) ?? null
  }

  const giveBack = (held: PieceDrag) =>
    setDrag(moves() ? { ...held, phase: 'returning', over: null } : null)

  const grab = (press: Press) => {
    try {
      // つかんだ要素が描き直されても、指の動きを受け取り続ける
      press.element.closest('.app__game')?.setPointerCapture(press.id)
    } catch {
      // もう離れている
    }
    // すぐに離されても、行けるマスで判定できるように、先に反映する
    flushSync(() => {
      if (!selected || !sameSource(press.source, selected)) onGrab(press.source)
      setDrag({
        source: press.source,
        origin: centerOf(press.element),
        touch: press.touch,
        phase: 'held',
        over: null
      })
    })
  }

  const follow = useEffectEvent((point: Point) => {
    if (drag?.phase !== 'held') return
    place(point)
    const over = targetAt(point)
    const unchanged = over && drag.over ? sameSquare(over, drag.over) : over === drag.over
    if (!unchanged) setDrag({ ...drag, over })
  })

  const handleMove = useEffectEvent((event: PointerEvent) => {
    const press = pressRef.current
    if (!press || press.id !== event.pointerId) return
    const point = { x: event.clientX, y: event.clientY }
    pointRef.current = point
    if (!ignoresClickRef.current) {
      const distance = Math.hypot(point.x - press.x, point.y - press.y)
      if (distance <= (press.touch ? TOUCH_SLOP : MOUSE_SLOP)) return
      if (!enabled) {
        pressRef.current = null
        return
      }
      ignoresClickRef.current = true
      grab(press)
    }
    follow(point)
  })

  const handleEnd = useEffectEvent((event: PointerEvent) => {
    if (pressRef.current?.id !== event.pointerId) return
    pressRef.current = null
    // クリックは、離した直後に届く
    setTimeout(() => void (ignoresClickRef.current = false))
    if (drag?.phase !== 'held') return
    const point = { x: event.clientX, y: event.clientY }
    const over = event.type === 'pointerup' ? targetAt(point) : null
    if (over) {
      if (moves()) setDrag({ ...drag, over, phase: 'settling' })
      else play({ ...drag, over })
      return
    }
    giveBack(drag)
    // 盤の中で離したら、続けて行き先を押せるように、選んだままにする
    const inside = event.type === 'pointerup' && document.elementFromPoint(point.x, point.y)
    if (!squareOf(inside || null)) onCancel()
  })

  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape' || drag?.phase !== 'held') return
    giveBack(drag)
    onCancel()
  })

  useEffect(() => {
    const move = (event: PointerEvent) => handleMove(event)
    const end = (event: PointerEvent) => handleEnd(event)
    const keyDown = (event: KeyboardEvent) => handleKeyDown(event)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    window.addEventListener('keydown', keyDown)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      window.removeEventListener('keydown', keyDown)
    }
  }, [])

  const areaProps = {
    onPointerDown: (event: ReactPointerEvent) => {
      // 2 本目の指や、収まる途中の操作で、運んでいる駒を離さない
      if (!event.isPrimary || event.button !== 0 || drag?.phase === 'settling') return
      ignoresClickRef.current = false
      const pressed = pressedSource(event.target as Element)
      pressRef.current = pressed
        ? {
            ...pressed,
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            touch: event.pointerType !== 'mouse'
          }
        : null
    },
    onClickCapture: (event: MouseEvent) => {
      if (ignoresClickRef.current || drag?.phase === 'settling') event.stopPropagation()
    }
  }

  return { drag, areaProps, pieceRef }
}
