import { start, stop } from '../../helper/loop'
import type { Engine } from '../loadEngine'
import { Camera, type ViewName, type Views } from './Camera'
import { FIGURE } from './figure'
import type { Gesture } from './gestures'
import { Motion } from './Motion'
import { Painter } from './Painter'
import { loadPictures, type Pictures } from './pictures'
import { Skeleton } from './Skeleton'
import { Skin } from './Skin'

export const preload = loadPictures

/** 絵を読み終えたら返す */
export const create = async (canvas: HTMLCanvasElement, views: Views): Promise<Engine> =>
  new Avatar(canvas, await loadPictures(), views)

/** 全身で動く案内役。命令を受け、見えている間だけ、1 コマずつ動かして描く */
export class Avatar implements Engine {
  onView?: (name: ViewName) => void
  onLift?: (lift: number) => void

  private readonly camera: Camera
  private readonly skeleton = new Skeleton(FIGURE)
  private readonly motion: Motion
  private readonly skin: Skin
  private painter: Painter | null
  private frozen = false
  private readonly observer: IntersectionObserver

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly pictures: Pictures,
    views: Views
  ) {
    this.resize()
    this.camera = new Camera(canvas, views)
    this.motion = new Motion(FIGURE, this.skeleton, this.camera, (view) => {
      this.camera.cut(view)
      this.skin.restart()
      this.onView?.(view)
    })
    this.skin = new Skin(FIGURE, pictures.mesh, this.skeleton)
    this.painter = Painter.create(canvas, FIGURE, pictures)
    this.observer = new IntersectionObserver((entries) => {
      if (entries.at(-1)?.isIntersecting) start(this)
      else stop(this)
    })
    this.observer.observe(canvas)
    canvas.addEventListener('webglcontextlost', this.onLost)
    canvas.addEventListener('webglcontextrestored', this.onRestored)
    this.tick(0)
  }

  destroy() {
    stop(this)
    this.observer.disconnect()
    this.canvas.removeEventListener('webglcontextlost', this.onLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored)
    this.painter?.destroy()
    this.painter = null
  }

  private readonly onLost = (event: Event) => {
    // 止めないと、戻ったときの知らせが来ない
    event.preventDefault()
    this.painter = null
  }

  private readonly onRestored = () => {
    this.painter = Painter.create(this.canvas, FIGURE, this.pictures)
  }

  act(name: Gesture) {
    if (!this.frozen) this.motion.act(name)
  }

  point(target: Element | null) {
    this.motion.point(target)
  }

  look(target: Element | null) {
    this.motion.target = target
  }

  speak(yomi: string, rate = 1) {
    this.motion.lips.speak(yomi, rate)
  }

  hush() {
    this.motion.lips.hush()
  }

  setViews(views: Views) {
    this.camera.views = views
  }

  cut(name: ViewName) {
    this.camera.cut(name)
  }

  enter(name: ViewName, { fresh }: { fresh: boolean }): Promise<void> {
    return new Promise((resolve) => {
      this.motion.enter(name, fresh, resolve)
      if (fresh) this.painter?.clear()
    })
  }

  leave() {
    this.motion.enter(null, false, () => {})
  }

  freeze() {
    this.frozen = true
    this.tick(0)
  }

  tick(dt: number) {
    const motion = this.frozen ? null : this.motion
    this.resize()
    if (motion) this.camera.step(dt)
    else this.camera.cut()
    motion?.step(dt)
    this.onLift?.(motion ? motion.hop + motion.ride : 0)
    this.skeleton.solve(motion?.channels ?? {})
    this.skin.update(dt, motion)
    if (this.canvas.width > 0) this.painter?.draw(this.skin.positions, this.camera.view, motion)
  }

  private resize() {
    const { canvas } = this
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    const width = Math.round(canvas.clientWidth * ratio)
    const height = Math.round(canvas.clientHeight * ratio)
    // 初期値の 300×150 のままにならないよう、幅と高さの両方を見る
    if (width > 0 && height > 0 && (canvas.width !== width || canvas.height !== height)) {
      canvas.width = width
      canvas.height = height
    }
  }
}
