import type { ViewName, Views } from './engine/Camera'
import type { Gesture } from './engine/gestures'

export type { Gesture, ViewName, Views }

/** 全身を動かす仕組み（engine/Avatar.ts） */
export interface Engine {
  act(name: Gesture): void
  /** 手で指す先。null でやめる */
  point(target: Element | null): void
  look(target: Element | null): void
  speak(yomi: string, rate?: number): void
  hush(): void
  /** 画面の大きさが変わったときの、画角の測り直し */
  setViews(views: Views): void
  /** すぐに画角を替える */
  cut(name: ViewName): void
  /** せりから出る。出終えたら（全身なら、着地して立ったら）解決する。fresh なら、先に沈まない */
  enter(name: ViewName, options: { fresh: boolean }): Promise<void>
  /** せりへ沈む */
  leave(): void
  /** 床の下で、画角が替わったとき */
  onView?: (name: ViewName) => void
  /** 1 コマごとの、床からの高さ（絵の px。床の下なら負） */
  onLift?: (lift: number) => void
  /** 動きを減らす: 立ち姿で止める */
  freeze(): void
  destroy(): void
}

export interface EngineModule {
  preload(): Promise<unknown>
  /** 絵を読み終えたら返す */
  create(canvas: HTMLCanvasElement, views: Views): Promise<Engine>
}

/** 仕組みと絵は大きいので、使うときに読む */
export const loadEngine = (): Promise<EngineModule> => import('./engine/Avatar')

export const preloadEngine = async () => (await loadEngine()).preload()

/** 絵は、公開用の組み立てでだけ差し込む。このリポジトリには入れない */
export const hasPictures = () => Object.keys(import.meta.glob('./parts/corners.json')).length > 0
