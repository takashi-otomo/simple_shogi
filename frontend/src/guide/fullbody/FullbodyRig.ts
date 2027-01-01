import type { HelperPose, HelperRig } from '../helper/types'
import { loadEngine, type Engine, type EngineModule, type Gesture } from './engine'
import { bustView, standView, type Layout } from './views'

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

const viewsOf = (canvas: HTMLCanvasElement) => {
  const layout = layoutOf(canvas)
  return { bust: bustView(layout), stand: standView(layout) }
}

/** 全身で動く案内役。ふだんは枠の中のバストアップで、立つと全身になる */
export class FullbodyRig implements HelperRig {
  private engine: Engine | null = null
  private destroyed = false
  private standing = false
  private target: Element | null = null
  private pose: HelperPose | null = null
  private yomi: string | null = null

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly animates: boolean,
    load: () => Promise<Pick<EngineModule, 'create'>> = loadEngine
  ) {
    window.addEventListener('resize', this.fit)
    // 絵が読めなくても、せりふは出す
    void this.prepare(load).catch(() => {})
  }

  stand(standing: boolean) {
    this.standing = standing
    this.fit()
    this.engine?.setView(standing ? 'stand' : 'bust', !this.animates)
  }

  act(pose: HelperPose) {
    this.pose = pose
    if (!this.engine || !this.animates) return
    this.engine.point(null)
    if (pose === 'point' && this.standing && this.target) this.engine.point(this.target)
    else this.engine.act(GESTURES[pose])
  }

  look(target: Element | null) {
    this.target = target
    this.engine?.look(target)
  }

  speak(yomi: string) {
    this.yomi = yomi
    this.engine?.speak(yomi)
  }

  hush() {
    this.yomi = null
    this.engine?.hush()
  }

  destroy() {
    this.destroyed = true
    window.removeEventListener('resize', this.fit)
    this.engine?.destroy()
    this.engine = null
  }

  private async prepare(load: () => Promise<Pick<EngineModule, 'create'>>) {
    const { create } = await load()
    // 片付けたあとの canvas は、次の案内役が使っていることがある
    if (this.destroyed) return
    this.begin(await create(this.canvas, viewsOf(this.canvas)))
  }

  /** 読み終わるまでの間に受けた指示を、まとめて行う */
  private begin(engine: Engine) {
    if (this.destroyed) return engine.destroy()
    this.engine = engine
    if (!this.animates) engine.setStill(true)
    this.stand(this.standing)
    engine.look(this.target)
    if (this.pose) this.act(this.pose)
    if (this.yomi) engine.speak(this.yomi)
  }

  /** 画面の大きさが変わったら、画角を測り直す */
  private readonly fit = () => {
    if (this.engine) Object.assign(this.engine.av.views, viewsOf(this.canvas))
  }
}
