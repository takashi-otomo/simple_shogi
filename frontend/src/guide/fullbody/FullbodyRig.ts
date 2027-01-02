import type { HelperPose, HelperRig } from '../helper/types'
import {
  loadEngine,
  type Engine,
  type EngineModule,
  type Gesture,
  type ViewName
} from './loadEngine'
import { bustView, NARU_FRAMING, standView, type Layout } from './views'

const GESTURES: Record<HelperPose, Gesture> = {
  talk: 'nod',
  point: 'showR',
  show: 'showR',
  think: 'tilt',
  cheer: 'wave',
  joy: 'joy'
}

/** canvas と、その親（小さな枠）の、いまの大きさと位置 */
function layoutOf(canvas: HTMLCanvasElement): Layout {
  const box = canvas.parentElement!
  return {
    width: canvas.clientWidth || 1,
    height: canvas.clientHeight || 1,
    box: {
      x: -canvas.offsetLeft,
      y: -canvas.offsetTop,
      width: box.clientWidth || 1,
      height: box.clientHeight || 1
    }
  }
}

/** 影がいちばん小さくなる、床からの高さ（絵の px） */
const SHADOW_LIFT = 160

/** 全身で動く案内役。ふだんは枠の中のバストアップで、立つときは、床のせりから全身で飛び出す */
export class FullbodyRig implements HelperRig {
  private engine: Engine | null = null
  private destroyed = false
  private standing = false
  /** いま見せている（または、そこへ向かっている）姿 */
  private shown: ViewName | null = null
  /** せりから出ている途中の番号。出終えたら null */
  private entering: number | null = null
  private entries = 0
  private target: Element | null = null
  private pose: HelperPose | null = null
  private line: { yomi: string; rate: number } | null = null
  /** 足もとの影を描く枠。交代すると canvas が先に外れるので、覚えておく */
  private readonly box: HTMLElement

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly animates: boolean,
    load: () => Promise<Pick<EngineModule, 'create'>> = loadEngine,
    private readonly framing = NARU_FRAMING
  ) {
    this.box = canvas.parentElement!
    window.addEventListener('resize', this.fit)
    // 絵が読めなくても、せりふは出す
    void this.prepare(load).catch(() => {})
  }

  private views() {
    const layout = layoutOf(this.canvas)
    return { bust: bustView(layout, this.framing), stand: standView(layout, this.framing) }
  }

  stand(standing: boolean) {
    this.standing = standing
    this.fit()
    const view = standing ? 'stand' : 'bust'
    if (!this.engine || this.shown === view) return
    const fresh = this.shown === null
    this.shown = view
    if (this.animates && (standing || !fresh)) void this.enter(this.engine, view, fresh)
    else {
      this.engine.cut(view)
      this.show(view)
      this.floor(standing ? 'shadow' : null)
    }
  }

  /** 交代で消える。せりへ沈む */
  leave() {
    if (!this.engine || !this.animates) return
    this.entering = ++this.entries
    if (this.standing) this.floor('hole')
    this.engine.leave()
  }

  act(pose: HelperPose) {
    this.pose = pose
    // 床を抜ける間は、腕を広げない。着地してから行う
    if (!this.engine || !this.animates || this.entering !== null) return
    this.engine.point(null)
    if (pose === 'point' && this.standing && this.target) this.engine.point(this.target)
    else this.engine.act(GESTURES[pose])
  }

  look(target: Element | null) {
    this.target = target
    this.engine?.look(target)
  }

  speak(yomi: string, rate = 1) {
    this.line = { yomi, rate }
    this.engine?.speak(yomi, rate)
  }

  hush() {
    this.line = null
    this.engine?.hush()
  }

  destroy() {
    this.destroyed = true
    window.removeEventListener('resize', this.fit)
    this.engine?.destroy()
    this.engine = null
    this.floor(null)
    this.box.style.removeProperty('--lift')
  }

  private async prepare(load: () => Promise<Pick<EngineModule, 'create'>>) {
    const { create } = await load()
    // 片付けたあとの canvas は、次の案内役が使っていることがある
    if (this.destroyed) return
    this.begin(await create(this.canvas, this.views()))
  }

  /** 読み終わるまでの間に受けた指示を、まとめて行う */
  private begin(engine: Engine) {
    if (this.destroyed) return engine.destroy()
    this.engine = engine
    engine.onView = this.show
    engine.onLift = this.lift
    if (!this.animates) engine.freeze()
    this.stand(this.standing)
    engine.look(this.target)
    if (this.pose) this.act(this.pose)
    if (this.line) engine.speak(this.line.yomi, this.line.rate)
  }

  private async enter(engine: Engine, view: ViewName, fresh: boolean) {
    const entry = (this.entering = ++this.entries)
    this.floor('hole')
    await engine.enter(view, { fresh })
    if (this.entering !== entry || this.destroyed) return
    this.entering = null
    if (this.pose) this.act(this.pose)
  }

  /** 描く所を、枠の中だけにするか、全身の分まで広げるか（HelperDock.css） */
  private readonly show = (view: ViewName) => {
    this.canvas.dataset.view = view
    if (view === 'bust') this.floor(null)
  }

  /** 足もと。せりの穴か、影か */
  private floor(floor: 'hole' | 'shadow' | null) {
    if (floor) this.box.dataset.floor = floor
    else delete this.box.dataset.floor
  }

  /** 床を抜けたら、穴を影に替える。高く跳ぶほど、影を小さくする */
  private readonly lift = (lift: number) => {
    if (this.destroyed || this.canvas.dataset.view !== 'stand') return
    if (lift >= 0 && this.shown === 'stand') this.floor('shadow')
    const ratio = Math.min(1, Math.max(0, lift / SHADOW_LIFT))
    this.box.style.setProperty('--lift', ratio.toFixed(2))
  }

  /** 画面の大きさが変わったら、画角を測り直す */
  private readonly fit = () => {
    this.engine?.setViews(this.views())
  }
}
