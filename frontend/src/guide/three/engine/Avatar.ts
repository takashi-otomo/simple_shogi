import { PerspectiveCamera, Scene, WebGLRenderer, type Group, type Mesh } from 'three'
import { start, stop } from '../../helper/loop'
import { Camera, type ViewName, type Views } from '../../fullbody/engine/Camera'
import type { Gesture } from '../../fullbody/engine/gestures'
import type { Engine } from '../../fullbody/loadEngine'
import type { Person } from '../people'
import type { ModelFiles } from '../models'
import { applyMorphs, loadModel, meshesOf } from './model'
import { Performer } from './Performer'
import { METER } from './scale'
import { Skeleton } from './Skeleton'

/** 人物からカメラまで（m）。離すほど、遠近が弱くなり、絵に近づく */
const DISTANCE = 6.6
const [NEAR, FAR] = [0.1, 40]
/** 動きを減らすとき、この長さだけ進めた姿で止める（秒） */
const SETTLED = 1.5

export const preload = loadModel

/** モデルを読み終えたら返す */
export const create = async (
  person: Person,
  files: ModelFiles,
  canvas: HTMLCanvasElement,
  views: Views
): Promise<Engine> => new Avatar(canvas, person, await loadModel(files), views)

/** 3D の案内役。命令を受け、見えている間だけ、1 コマずつ動かして描く */
class Avatar implements Engine {
  onView?: (name: ViewName) => void
  onLift?: (lift: number) => void

  private readonly camera: Camera
  private readonly skeleton: Skeleton
  private readonly performer: Performer
  private readonly meshes: readonly Mesh[]
  private readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly lens = new PerspectiveCamera()
  private frozen = false
  /** 止めているときに、描き直しが要るか */
  private stale = true
  private readonly observer: IntersectionObserver

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly person: Person,
    private readonly model: Group,
    views: Views
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
    this.resize()
    this.camera = new Camera(canvas, views)
    this.meshes = meshesOf(model)
    // 骨で動くので、休めの姿勢の大きさでは、見えているかを決められない
    for (const mesh of this.meshes) mesh.frustumCulled = false
    this.skeleton = new Skeleton(model)
    this.performer = new Performer(this.skeleton, this.camera, person, (view) => {
      this.camera.cut(view)
      this.onView?.(view)
    })
    this.scene.add(model)
    this.observer = new IntersectionObserver((entries) => {
      if (entries.at(-1)?.isIntersecting) start(this)
      else stop(this)
    })
    this.observer.observe(canvas)
  }

  destroy() {
    stop(this)
    this.observer.disconnect()
    // モデルは、次に出すときにも使う。休めの姿勢に戻して残し、描く所だけを返す
    this.scene.remove(this.model)
    this.skeleton.reset()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }

  act(name: Gesture) {
    if (!this.frozen) this.performer.act(name)
  }

  point(target: Element | null) {
    this.performer.point(target)
  }

  look(target: Element | null) {
    this.performer.target = target
  }

  speak(yomi: string, rate = 1) {
    this.performer.lips.speak(yomi, rate)
  }

  hush() {
    this.performer.lips.hush()
  }

  setViews(views: Views) {
    this.camera.views = views
    this.stale = true
  }

  cut(name: ViewName) {
    this.camera.cut(name)
    this.stale = true
  }

  enter(name: ViewName, { fresh }: { fresh: boolean }): Promise<void> {
    return new Promise((resolve) => this.performer.enter(name, fresh, resolve))
  }

  leave() {
    this.performer.enter(null, false, () => {})
  }

  freeze() {
    for (let time = 0; time < SETTLED; time += 1 / 60) this.performer.step(1 / 60)
    applyMorphs(this.meshes, { smile: 1 })
    this.frozen = true
    this.stale = true
  }

  tick(dt: number) {
    const resized = this.resize()
    if (this.frozen) {
      if (!resized && !this.stale) return
      this.stale = false
      this.camera.cut()
    } else {
      const { performer } = this
      this.camera.step(dt)
      performer.step(dt)
      applyMorphs(this.meshes, performer.morphs)
      this.model.position.y = performer.ride
      this.onLift?.((performer.ride + performer.air) * METER)
    }
    this.aim()
    this.renderer.render(this.scene, this.lens)
  }

  /** 画角の範囲が、ちょうど canvas に入るように映す。目の高さを、遠近の中心にする */
  private aim() {
    const [left, top, width, height] = this.camera.view.map((value) => value / METER)
    const eye = this.camera.name === 'bust' ? this.person.eye : 1
    const scale = NEAR / DISTANCE
    this.lens.position.set(0, eye, DISTANCE)
    this.lens.projectionMatrix.makePerspective(
      left * scale,
      (left + width) * scale,
      (-top - eye) * scale,
      (-top - height - eye) * scale,
      NEAR,
      FAR
    )
    this.lens.projectionMatrixInverse.copy(this.lens.projectionMatrix).invert()
  }

  /** 描く所の大きさが変わったら、画素の数を合わせる */
  private resize(): boolean {
    const { canvas, renderer } = this
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    const width = Math.round(canvas.clientWidth * ratio)
    const height = Math.round(canvas.clientHeight * ratio)
    if (!width || !height || (canvas.width === width && canvas.height === height)) return false
    renderer.setSize(width, height, false)
    return true
  }
}
