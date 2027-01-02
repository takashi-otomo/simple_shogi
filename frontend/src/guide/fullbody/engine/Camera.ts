import { lag } from '../../helper/motion'
import type { View } from '../views'
import type { Point } from './types'

export type ViewName = 'bust' | 'stand'
export type Views = Readonly<Record<ViewName, View>>

/** 画角が移り変わる速さ（秒） */
const PAN = 0.16

/** 絵のどこを映すか。画面の位置と、絵の位置を行き来する */
export class Camera {
  name: ViewName = 'bust'
  view: View

  constructor(
    private readonly canvas: HTMLCanvasElement,
    public views: Views
  ) {
    this.view = this.goal()
  }

  /** すぐに、決めた画角にする */
  cut(name = this.name) {
    this.name = name
    this.view = this.goal()
  }

  step(dt: number) {
    const goal = this.goal()
    const near = (i: 0 | 1 | 2 | 3) => lag(this.view[i], goal[i], dt, PAN)
    this.view = [near(0), near(1), near(2), near(3)]
  }

  /** 決めた範囲を、canvas の縦横の比に合わせて広げる。頭の上はそろえる */
  private goal(): View {
    const [x, y, w, h] = this.views[this.name]
    const aspect = this.canvas.width / this.canvas.height || 1
    const width = Math.max(w, h * aspect)
    return [x - (width - w) / 2, y, width, width / aspect]
  }

  toPicture([x, y]: Point): Point {
    const frame = this.canvas.getBoundingClientRect()
    const [left, top, width, height] = this.view
    return [
      left + ((x - frame.left) / frame.width) * width,
      top + ((y - frame.top) / frame.height) * height
    ]
  }

  /** 絵の点から、画面の上の点への向き（長さは、canvas の幅の 8 割で 1） */
  directionTo([x, y]: Point, [px, py]: Point): Point {
    const frame = this.canvas.getBoundingClientRect()
    const [left, top, width, height] = this.view
    const dx = x - (frame.left + ((px - left) / width) * frame.width)
    const dy = y - (frame.top + ((py - top) / height) * frame.height)
    const angle = Math.atan2(dy, dx)
    const far = Math.min(1, Math.hypot(dx, dy) / (frame.width * 0.8))
    return [Math.cos(angle) * far, Math.sin(angle) * far]
  }
}

export function centerOf(target: Element): Point {
  const box = target.getBoundingClientRect()
  return [box.left + box.width / 2, box.top + box.height / 2]
}
